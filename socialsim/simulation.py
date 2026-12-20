import copy
import random
import shutil
import time
from pathlib import Path

from .agents import AgentPolicy, Assessment, MemoryManager, Recommender
from .content import ContentPool
from .core import ScaleLoader, SocialGraph, read_json, read_jsonl, require, visible_post_for_agent, write_json, write_jsonl
from .interactions import InteractionEngine
from .progress import gather_progress, progress

TABLES = ('actions', 'exposures', 'posts', 'comments', 'messages', 'relations', 'memories', 'assessments', 'inputs', 'supplemental_assessments')


def export_logs(root):
    root = Path(root)
    commits = sorted((root / 'snapshots').glob('[0-9]*'))
    for name in TABLES:
        rows = []
        for folder in commits:
            path = folder / (name + '.jsonl')
            if path.exists():
                rows.extend(read_jsonl(path))
        write_jsonl(root / 'simulation' / (name + '.jsonl'), rows)


def restore_recommendation_history(state, commits):
    history = {uid: set(u.get('recommended_post_ids', [])) for uid, u in state['users'].items()}
    for folder in commits:
        for row in read_jsonl(folder / 'exposures.jsonl'):
            history[row['user_id']].add(row['post_id'])
    for uid, ids in history.items():
        state['users'][uid]['recommended_post_ids'] = sorted(ids)


class SimulationEngine:
    def __init__(self, config, llm, output):
        self.c, self.llm, self.root = config, llm, Path(output)
        self.run_id = config.get('run_id') or self.root.name
        require(config.get('assessment_scale_path') and (self.root/'initialization/assessment_scale.json').exists(), '该实验没有独立测评题库，请用指定 assessment_scale_path 的新实验运行')
        self.scale = ScaleLoader.load(self.root / 'initialization/assessment_scale.json')
        self.assessment = Assessment(llm, self.scale, self.run_id)
        self.policy = AgentPolicy(llm)
        self.recommender = Recommender(config, llm)
        self.memory = MemoryManager(llm, config)

    def commit(self, step, state, logs):
        parent = self.root / 'snapshots'
        parent.mkdir(exist_ok=True)
        target = parent / f'{step:06d}'
        require(not target.exists(), '时间步已经提交，禁止覆盖')
        temp = parent / '.pending'
        if temp.exists():
            shutil.rmtree(temp)
        temp.mkdir()
        write_json(temp / 'state.json', state)
        for name in TABLES:
            # 每行都有 run_id、时间步与可追踪的记录 ID。
            rows = [dict(r, run_id=self.run_id, step=step, record_id=f'{step}:{name}:{i}') for i, r in enumerate(logs.get(name, []))]
            write_jsonl(temp / (name + '.jsonl'), rows)
        temp.rename(target)

    async def measure(self, users, step):
        selected = [u for u in users.values() if not self.c.get('assessment_target_only') or u.get('scenario_state')]
        require(selected, '没有符合测评条件的用户')
        tasks = [self.assessment.evaluate(u,step) for u in selected]
        batches = await gather_progress(f'第{step}步 测评任务（每人每套量表一次）',tasks)
        return dict(assessments=[r for batch in batches for r in batch])

    async def run(self):
        saved = sorted((self.root / 'snapshots').glob('[0-9]*'))
        state = read_json(saved[-1] / 'state.json' if saved else self.root / 'initialization/state.json')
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
            graph = SocialGraph(state['users'], state['edges'])
            snapshot_graph = SocialGraph(state['users'], state['edges'])
            users = state['users']
            order = sorted(users)
            random.Random(self.c['seed'] + step).shuffle(order)
            recs = await gather_progress(stage+' 推荐', (self.recommender.recommend(users[uid], pool, graph, step) for uid in order))
            queues, recommendations = {}, dict(zip(order, recs))
            for uid in order:
                queue = [dict(message_id=f'system_{step}_{uid}', type='system', sender_id='system', text=f'模拟第{step}步，请按自身情况浏览并自主决定是否互动。', allowed_actions=[])]
                for event in state['pending'].get(uid, []):
                    msg = copy.deepcopy(event)
                    if msg.get('post_id') in pool.posts:
                        msg['post'] = visible_post_for_agent(pool.posts[msg['post_id']], self.c)
                    queue.append(msg)
                for rec in recommendations[uid]:
                    post = rec['post']
                    queue.append(dict(message_id=f'rec_{step}_{uid}_{post["post_id"]}', type='recommended_content',
                         sender_id=post['author_id'], post_id=post['post_id'], text=post['text'], post=visible_post_for_agent(post, self.c),
                         comments=[copy.deepcopy(c) for c in sorted(pool.comments.values(), key=lambda c: c['comment_id']) if c['post_id'] == post['post_id']],
                         rank=rec['rank'], strategy=rec['strategy'], source=rec['source'], allowed_actions=['like', 'comment', 'repost', 'follow', 'dm']))
                for msg in queue:
                    msg['relation'] = graph.relation(uid, msg['sender_id'])
                users[uid]['recommended_post_ids'] = sorted(set(users[uid]['recommended_post_ids']) | {r['post']['post_id'] for r in recommendations[uid]})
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
                        logs['exposures'].append(dict(user_id=uid, message_id=msg['message_id'], post_id=msg['post_id'], rank=msg['rank'],
                            strategy=msg['strategy'], source=msg['source'], exposed=True, browsed=msg['message_id'] in read))
            memories = await gather_progress(stage+' 记忆更新', (self.memory.update(users[uid], seen[uid], executed[uid], step) for uid in order))
            logs['memories'] = [r for batch in memories for r in batch]
            if step % self.c['eval_interval'] == 0 or step == self.c['n_steps']:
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
