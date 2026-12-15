import math
import re

from .core import agent_context, require, ScaleLoader

ACTIONS = ['like', 'comment', 'repost', 'post', 'reply', 'dm', 'follow', 'unfollow']


class Recommender:
    def __init__(self, config, llm):
        self.c, self.llm = config, llm

    async def recommend(self, user, pool, graph, step):
        def rank(post):
            tokens = set(re.findall(r'[\u4e00-\u9fff]{2}|[a-zA-Z]+', user['profile'] + user['short_term_memory']))
            interest = sum(t in post['text'] + post['topic'] for t in tokens) / max(1, len(tokens))
            return (self.c['popularity_weight'] * math.log1p(post['likes'] + post['comment_count'] + post['reposts'])
                    + self.c['recency_weight'] / (1 + max(0, step - post['created_step']))
                    + self.c['interest_weight'] * interest
                    + self.c['social_weight'] * (post['author_id'] in graph.following(user['user_id'])))
        excluded = set(user.get('recommended_post_ids', []))
        candidates = sorted((p for p in pool.posts.values() if p['author_id'] != user['user_id'] and p['post_id'] not in excluded and (p['post_id'] not in self.c.get('intervention_post_ids',[]) or user.get('scenario_state'))),
                            key=lambda p: (-rank(p), p['post_id']))[:self.c['candidate_count']]
        n = min(self.c['recommendation_count'], len(candidates))
        if self.c['recommendation'] == 'llm' and n:
            def check(data):
                ids = data['post_ids']
                require(isinstance(ids, list) and len(ids) == n and len(set(ids)) == n, '推荐数量或去重错误')
                require(set(ids) <= {p['post_id'] for p in candidates}, '推荐不在候选池中')
                return ids
            ids = await self.llm.ask('simulation', '依据用户画像和近期记忆选择并排序候选内容。返回 {"post_ids":[ID,...]}。',
                {'user': agent_context(user), 'candidates': candidates, 'friends': graph.friends(user['user_id']), 'count': n}, check, 'recommend:' + user['user_id'])
            by_id = {p['post_id']: p for p in candidates}
            candidates = [by_id[i] for i in ids]
        return [dict(post=p, strategy=self.c['recommendation'], source='following' if p['author_id'] in graph.following(user['user_id']) else 'content_pool', rank=i+1)
                for i, p in enumerate(candidates[:n])]


class AgentPolicy:
    def __init__(self, llm):
        self.llm = llm

    async def decide(self, user, queue, graph):
        def check(data):
            require(isinstance(data.get('browsed'), list) and set(data['browsed']) <= {m['message_id'] for m in queue}, '浏览 ID 非法')
            require(isinstance(data.get('actions'), list), '动作必须为列表')
            for a in data['actions']:
                require(a.get('action') in ACTIONS, '未知动作')
                require(isinstance(a.get('text', ''), str), '动作文本类型非法')
            return data
        return await self.llm.ask('simulation', '''扮演画像中的个体，依据记忆、关系和输入队列决定浏览及互动。可不互动，勿为实验刻意改变观点。
返回 {"browsed":[实际浏览的 message_id],"actions":[{"action":"动作英文名","target_id":"目标ID","source_message_id":"触发消息ID","text":"生成正文"}]}。
朋友表示双向关注；互关自动成为朋友，任一方取关后解除朋友关系。系统通知必须浏览。推荐和互动可跳过；跳过的正文不可用于互动或后续记忆。
动作：like/comment/repost 目标为已浏览 post_id；reply 目标为已浏览 comment_id；dm 目标为已浏览消息发送者或已有关注/粉丝用户；follow/unfollow 目标为已浏览发送者或已有关系用户；post 不需目标。
非主动发帖的动作提供 source_message_id；基于已有关系的 dm/follow/unfollow 可留空。只能对已浏览目标互动。中文正文自然，不虚构线下事件。''',
            {'user': agent_context(user), 'queue': queue, 'valid_user_ids': sorted(graph.users), 'following': graph.following(user['user_id']), 'followers': graph.followers(user['user_id']), 'friends': graph.friends(user['user_id'])},
            check, 'decision:' + user['user_id'])


class MemoryManager:
    def __init__(self, llm, config):
        self.llm, self.c = llm, config

    async def update(self, user, observed, actions, step):
        old = agent_context(user)
        def short_check(data):
            text = data['memory']
            require(isinstance(text, str) and len(text) <= self.c['short_memory_chars'], '短期记忆长度错误')
            return text
        short = await self.llm.ask('simulation', '总结并选择性保留影响后续认知和行动的信息，更新短期记忆。只使用实际浏览材料与自身执行成功的动作，不虚构。返回 {"memory":"..."}。',
            {'user': old, 'observed': observed, 'executed_actions': actions, 'max_chars': self.c['short_memory_chars']}, short_check, 'short_memory:' + user['user_id'])
        user['short_term_memory'] = short
        rows = [dict(user_id=user['user_id'], step=step, kind='short', input=old, observed=observed, actions=actions, memory=short)]
        if step % self.c['memory_interval'] == 0:
            inputs = agent_context(user)
            def long_check(data):
                require(isinstance(data.get('reflection'), str), '缺少反思')
                require(isinstance(data.get('memory'), str) and len(data['memory']) <= self.c['long_memory_chars'], '长期记忆长度错误')
                return data
            result = await self.llm.ask('simulation', '综合已有记忆反思相对持久的关注、认知及可能变化的态度，不简单拼接。返回 {"reflection":"反思","memory":"更新后的长期记忆"}。',
                {'user': inputs, 'max_chars': self.c['long_memory_chars']}, long_check, 'reflection:' + user['user_id'])
            user['long_term_memory'] = result['memory']
            rows.append(dict(user_id=user['user_id'], step=step, kind='long', input=inputs, **result))
        return rows


class Assessment:
    def __init__(self, llm, scale, run_id):
        self.llm, self.scale, self.run_id = llm, scale, run_id

    async def evaluate(self, user, step):
        timepoint = 'T0' if step == 0 else 'T1'
        active = ScaleLoader(dict(self.scale.data, items=[i for i in self.scale.data['items'] if timepoint in i.get('timepoints',['T0','T1'])]))
        def check(data):
            aliases = {key:i['name'] for i in active.data['items'] for key in (i['name'],i.get('item_id',i['name']))}
            scores = data['scores']
            require(isinstance(scores,dict) and set(scores)<=set(aliases), '测评返回未知条目')
            normalized = {aliases[key]:value for key,value in scores.items()}
            require(len(normalized)==len(scores), '同一条目重复返回ID和名称')
            active.scores(normalized, nullable=True)
            reasons=data.get('reasons',{})
            require(isinstance(reasons,dict), '测评依据必须为对象')
            return dict(scores=normalized,reasons={aliases.get(key,key):value for key,value in reasons.items()})
        result = await self.llm.ask('assessment', '''独立评估当前个体每个条目，严格从各条目score提供的原始整数选项中选择，不改变量尺，不预设变化。
条目提供item_id时，返回scores/reasons的键使用item_id；否则使用完整name。
返回 {"scores":{条目键:该条目允许的整数或null},"reasons":{条目键:"不超过20字的依据"}}。
依据画像、当前记忆、已发生的自身互动。实际行为类条目缺乏观察证据时返回null；不要把态度当成实际行为。不得编造经历。''',
            {'state': agent_context(user), 'own_actions': user['history'], 'items': active.data['items']}, check, f'assess:{step}:' + user['user_id'])
        return [dict(run_id=self.run_id, user_id=user['user_id'], step=step, item_name=i['name'], score=result['scores'][i['name']],
                     score_description=i['score'].get(str(result['scores'][i['name']])), reason=result.get('reasons', {}).get(i['name']),
                     model=self.llm.config['assessment_model']) for i in active.data['items']]
