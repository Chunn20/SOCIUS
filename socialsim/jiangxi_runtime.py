"""Isolated Jiangxi workflow; the existing main CLI and measurement path stay unchanged."""
import copy
import random
import time
from pathlib import Path

from .agents import ACTIONS, Assessment, AgentPolicy as BaseAgentPolicy, MemoryManager, Recommender
from .announcements import (broadcast_messages, publish_announcements, validate_announcement_config,
                            validate_announcement_state, validate_assessment_steps)
from .content import ContentPool, ContentSource, initial_graph, seed_influencer_posts
from .core import ScaleLoader, SocialGraph, agent_context, read_json, read_jsonl, require, visible_post_for_agent, write_json, write_jsonl
from .initialization import UserSynthesizer, import_users as generate_users, sample_users
from .interactions import InteractionEngine
from .progress import gather_progress, progress
from .simulation import SimulationEngine as BaseSimulationEngine, TABLES, export_logs, restore_recommendation_history

def validate(c):
    from .announcements import validate_announcement_config, validate_assessment_steps
    validate_announcement_config(c)
    validate_assessment_steps(c)
    for key in ('n_users', 'memory_interval', 'eval_interval', 'concurrency', 'max_tokens', 'short_memory_chars', 'long_memory_chars', 'candidate_count'):
        require(type(c[key]) is int and c[key] > 0, f'{key} 必须为正整数')
    for key in ('n_steps', 'n_posts', 'recommendation_count', 'retries'):
        require(type(c[key]) is int and c[key] >= 0, f'{key} 必须为非负整数')
    require(c.get('user_import_mode', 'generate_profile') in {'generate_profile', 'preserve_profile'}, 'user_import_mode 非法')
    imported_profiles = c.get('user_import_mode') == 'preserve_profile'
    require(not imported_profiles or bool(c.get('users_path')), 'preserve_profile需要users_path')
    require(type(c.get('n_influencers', 2)) is int and (c.get('n_influencers', 2) > 0 or ((c.get('initial_state') or imported_profiles) and c.get('n_influencers') == 0)), 'n_influencers 必须为正整数，或在复用用户模式下为0')
    require(type(c.get('n_friend_pairs', 0)) is int and c.get('n_friend_pairs', 0) >= 0, 'n_friend_pairs 必须为非负整数')
    require(c.get('network_initialization','original') in {'original','randomized'}, 'network_initialization 非法')
    for key in ('enable_agent_interaction','enable_relation_updates','show_likes'):
        require(type(c.get(key,True)) is bool, key+' 必须为布尔值')
    require(c['recommendation'] in {'baseline', 'llm'}, '推荐策略非法')
    require(0 <= c['follow_probability'] <= 1 and c['age_min'] <= c['age_max'], '关注概率或年龄范围非法')
    require(c['profile_chars'] >= 40 and c['timeout'] > 0, '长度或超时非法')


class AgentPolicy(BaseAgentPolicy):
    async def decide(self, user, queue, graph):
        def check(data):
            require(isinstance(data.get('browsed'), list) and set(data['browsed']) <= {m['message_id'] for m in queue}, '浏览 ID 非法')
            required = {m['message_id'] for m in queue if m.get('source') == 'announcement' and m.get('require_read') is True}
            require(required <= set(data['browsed']), '必须阅读标记require_read的广播；无需互动或改变观点')
            require(isinstance(data.get('actions'), list), '动作必须为列表')
            for a in data['actions']:
                require(a.get('action') in ACTIONS, '未知动作')
                require(isinstance(a.get('text', ''), str), '动作文本类型非法')
            return data
        broadcast_rule = ('\n队列中source=announcement且require_read=true的广播必须列入browsed；这只要求阅读，不要求互动、认同或改变观点。'
                          if any(m.get('source') == 'announcement' and m.get('require_read') is True for m in queue) else '')
        return await self.llm.ask('simulation', '''扮演画像中的个体，依据记忆、关系和输入队列决定浏览及互动。可不互动，勿为实验刻意改变观点。
返回 {"browsed":[实际浏览的 message_id],"actions":[{"action":"动作英文名","target_id":"目标ID","source_message_id":"触发消息ID","text":"生成正文"}]}。
朋友表示双向关注；互关自动成为朋友，任一方取关后解除朋友关系。系统通知必须浏览。推荐和互动可跳过；跳过的正文不可用于互动或后续记忆。
动作：like/comment/repost 目标为已浏览 post_id；reply 目标为已浏览 comment_id；dm 目标为已浏览消息发送者或已有关注/粉丝用户；follow/unfollow 目标为已浏览发送者或已有关系用户；post 不需目标。
非主动发帖的动作提供 source_message_id；基于已有关系的 dm/follow/unfollow 可留空。只能对已浏览目标互动。中文正文自然，不虚构线下事件。对本次事件只能依据已浏览材料和已有记忆，不凭背景知识补写尚未获知的新进展。''' + broadcast_rule,
            {'user': agent_context(user), 'queue': queue, 'valid_user_ids': sorted(graph.users), 'following': graph.following(user['user_id']), 'followers': graph.followers(user['user_id']), 'friends': graph.friends(user['user_id'])},
            check, 'decision:' + user['user_id'])


async def import_users(path, llm, scale, config):
    if config.get('user_import_mode') != 'preserve_profile':
        return await generate_users(path, llm, scale, config)
    rows = read_jsonl(path)
    for user in rows:
        scale.user(user)
        require(not user.get('scenario_state') or (user['scenario_state'].get('injection_time') == 'before_T0'
                and isinstance(user['scenario_state'].get('event_text'), str)), '只支持before_T0的场景设定')
    rows = sample_users(rows, config['n_users'], config['seed'])
    require(not config.get('profiles_path'), '直接保留画像模式不使用另一份profiles_path缓存')
    preserved = {}
    for original in rows:
        user = dict(original)
        require(isinstance(user.get('profile'), str) and user['profile'].strip(), '导入画像为空')
        require(user.get('role', '普通青年') in {'普通青年', '意见领袖'}, '导入角色非法')
        scenario = user.get('scenario_state')
        user.update(role=user.get('role', '普通青年'),
                    short_term_memory=('实验初始情境：'+scenario['event_text']) if scenario else '',
                    long_term_memory='', history=[], recommended_post_ids=[])
        preserved[user['user_id']] = user
    require(sum(u['role'] == '意见领袖' for u in preserved.values()) == config.get('n_influencers', 0),
            '保留画像模式的n_influencers必须与实际导入角色数一致')
    progress(f'直接保留 {len(preserved)} 份已审阅自然语言画像，不重新生成或分配角色')
    return preserved


async def initialize(config, llm, output):
    progress(f'初始化开始: {Path(output).name}')
    scale = ScaleLoader.load(config['scale_path'])
    users = await import_users(config['users_path'],llm,scale,config) if config.get('users_path') else await UserSynthesizer(llm, scale, config).generate()
    pool = (await gather_progress('准备初始内容', [ContentSource.initialize(config,llm)]))[0]
    if config.get('generate_influencer_posts',True):
        await seed_influencer_posts(users, pool, llm, config)
    progress('构建初始社交关系')
    graph = initial_graph(users, config)
    state = dict(step=0, users=users, posts=pool.posts, comments=pool.comments, edges=graph.dump(), friends=graph.friend_pairs(), pending={}, messages={})
    root = Path(output) / 'initialization'
    write_json(root / 'scale.json', scale.data)
    if config.get('supplemental_scale_path'):
        write_json(root / 'supplemental_scale.json', ScaleLoader.load(config['supplemental_scale_path']).data)
    write_jsonl(root / 'users.jsonl', users.values())
    write_jsonl(root / 'initial_posts.jsonl', pool.posts.values())
    write_jsonl(root / 'initial_comments.jsonl', pool.comments.values())
    write_jsonl(root / 'initial_relations.jsonl', [{'from': a, 'to': b, 'relation': graph.relation(a, b)} for a, b in graph.dump()])
    write_jsonl(root / 'initial_friends.jsonl', [{'user_a': a, 'user_b': b, 'relation': '朋友'} for a, b in graph.friend_pairs()])
    write_json(root / 'config.json', dict(config, scale_sha256=scale.fingerprint))
    write_json(root / 'state.json', state)
    progress(f'初始化完成: {len(users)} 用户，{len(pool.posts)} 帖子，{len(graph.edges)} 关注边，{len(graph.friend_pairs())} 朋友对')
    return state


class SimulationEngine(BaseSimulationEngine):
    def __init__(self, config, llm, output):
        self.c, self.llm, self.root = config, llm, Path(output)
        self.announcement_schedule = validate_announcement_config(config)
        self.assessment_steps = validate_assessment_steps(config)
        self.run_id = config.get('run_id') or self.root.name
        self.scale = ScaleLoader.load(self.root / 'initialization/scale.json')
        self.assessment = Assessment(llm, self.scale, self.run_id)
        extra = self.root / 'initialization/supplemental_scale.json'
        self.supplemental = Assessment(llm,ScaleLoader.load(extra),self.run_id) if extra.exists() else None
        self.policy = AgentPolicy(llm)
        self.recommender = Recommender(config, llm)
        self.memory = MemoryManager(llm, config)


    async def measure(self, users, step):
        selected = [u for u in users.values() if not self.c.get('assessment_target_only') or u.get('scenario_state')]
        require(selected, '没有符合测评条件的用户')
        tasks = [self.assessment.evaluate(u,step) for u in selected]
        if self.supplemental:
            tasks += [self.supplemental.evaluate(u,step) for u in selected]
        batches = await gather_progress(f'第{step}步 测评任务（每人每套量表一次）',tasks)
        n = len(selected)
        return dict(assessments=[r for batch in batches[:n] for r in batch], supplemental_assessments=[r for batch in batches[n:] for r in batch])

    async def run(self):
        saved = sorted((self.root / 'snapshots').glob('[0-9]*'))
        state = read_json(saved[-1] / 'state.json' if saved else self.root / 'initialization/state.json')
        validate_announcement_state(self.announcement_schedule, state)
        restore_recommendation_history(state, saved)
        state['friends'] = SocialGraph(state['users'], state['edges']).friend_pairs()
        progress(f'{self.root.name}: 已保存 {state["step"]}/{self.c["n_steps"]} 步')
        if not saved:
            self.commit(0, state, await self.measure(state['users'],0))
            print('Committed step 0 baseline', flush=True)
        for step in range(state['step'] + 1, self.c['n_steps'] + 1):
            started = time.monotonic()
            stage = f'第{step}/{self.c["n_steps"]}步'
            progress(stage+' 开始')
            state = copy.deepcopy(state)
            pool = ContentPool(state['posts'], state['comments'])
            due = await publish_announcements(self.announcement_schedule, state, pool, step)
            broadcast_ids = {entry['post']['post_id'] for entry in due}
            # Broadcast delivery is additional to the regular recommendation quota.
            recommendation_pool = (ContentPool({pid: post for pid, post in pool.posts.items()
                                                 if pid not in broadcast_ids}, pool.comments) if due else pool)
            graph = SocialGraph(state['users'], state['edges'])
            snapshot_graph = SocialGraph(state['users'], state['edges'])
            users = state['users']
            order = sorted(users)
            random.Random(self.c['seed'] + step).shuffle(order)
            recs = await gather_progress(stage+' 推荐', (self.recommender.recommend(users[uid], recommendation_pool, graph, step) for uid in order))
            queues, recommendations = {}, dict(zip(order, recs))
            for uid in order:
                queue = [dict(message_id=f'system_{step}_{uid}', type='system', sender_id='system', text=f'模拟第{step}步，请按自身情况浏览并自主决定是否互动。', allowed_actions=[])]
                for event in state['pending'].get(uid, []):
                    msg = copy.deepcopy(event)
                    if msg.get('post_id') in pool.posts:
                        msg['post'] = visible_post_for_agent(pool.posts[msg['post_id']], self.c)
                    queue.append(msg)
                queue.extend(broadcast_messages(due, pool, uid, step, self.c))
                for rec in recommendations[uid]:
                    post = rec['post']
                    queue.append(dict(message_id=f'rec_{step}_{uid}_{post["post_id"]}', type='recommended_content',
                         sender_id=post['author_id'], post_id=post['post_id'], text=post['text'], post=visible_post_for_agent(post, self.c),
                         comments=[copy.deepcopy(c) for c in sorted(pool.comments.values(), key=lambda c: c['comment_id']) if c['post_id'] == post['post_id']],
                         rank=rec['rank'], strategy=rec['strategy'], source=rec['source'], allowed_actions=['like', 'comment', 'repost', 'follow', 'dm']))
                for msg in queue:
                    msg['relation'] = graph.relation(uid, msg['sender_id'])
                users[uid]['recommended_post_ids'] = sorted(set(users[uid]['recommended_post_ids']) | broadcast_ids | {r['post']['post_id'] for r in recommendations[uid]})
                queues[uid] = queue
            # 所有决策均在任何环境变更之前完成。
            decisions = await gather_progress(stage+' Agent决策', (self.policy.decide(users[uid], queues[uid], snapshot_graph) for uid in order))
            logs = {name: [] for name in TABLES}
            pending, seen, executed = {}, {}, {}
            executor = InteractionEngine(pool, graph, users, state['messages'], self.llm, self.c)
            executor.snapshot_graph = snapshot_graph
            outcomes = await executor.execute_all(order, decisions, queues, step, pending)
            for uid, (observed, actions) in zip(order, outcomes):
                seen[uid] = observed
                executed[uid] = [a for a in actions if a['status'] == 'executed']
                users[uid]['history'].extend(executed[uid])
                logs['actions'].extend(actions)
                read = {m['message_id'] for m in observed}
                for msg in queues[uid]:
                    logs['inputs'].append(dict(user_id=uid, message=msg, browsed=msg['message_id'] in read))
                    if msg['type'] == 'recommended_content':
                        exposure = dict(user_id=uid, message_id=msg['message_id'], post_id=msg['post_id'], rank=msg['rank'],
                                        strategy=msg['strategy'], source=msg['source'], exposed=True, browsed=msg['message_id'] in read)
                        if msg.get('source') == 'announcement':
                            exposure.update(announcement_id=msg['announcement_id'], delivered=True, require_read=msg['require_read'])
                        logs['exposures'].append(exposure)
            memories = await gather_progress(stage+' 记忆更新', (self.memory.update(users[uid], seen[uid], executed[uid], step) for uid in order))
            logs['memories'] = [r for batch in memories for r in batch]
            if (step in self.assessment_steps if self.assessment_steps is not None else step % self.c['eval_interval'] == 0):
                logs.update(await self.measure(users,step))
            logs['posts'] = [p for p in pool.posts.values() if p['created_step'] == step]
            logs['comments'] = [p for p in pool.comments.values() if p['created_step'] == step]
            logs['messages'] = [p for p in state['messages'].values() if p['step'] == step]
            logs['relations'] = [dict(from_user=a, to_user=b, change='follow' if (a, b) in graph.edges else 'unfollow',
                                      previous_relation=snapshot_graph.relation(a, b), relation=graph.relation(a, b))
                                 for a, b in sorted(graph.edges ^ snapshot_graph.edges)]
            pending = {uid: sorted(events, key=lambda e: e['message_id']) for uid, events in pending.items()}
            state.update(step=step, posts=pool.posts, comments=pool.comments, edges=graph.dump(), friends=graph.friend_pairs(), pending=pending)
            progress(stage+' 保存快照')
            self.commit(step, state, logs)
            print(f'Committed step {step}/{self.c["n_steps"]}: {len(logs["actions"])} actions，耗时 {time.monotonic()-started:.1f}s', flush=True)
        progress('导出模拟日志')
        export_logs(self.root)
        progress(f'{self.root.name}: 模拟完成，已保存 {state["step"]}/{self.c["n_steps"]} 步')
