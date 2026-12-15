import hashlib
from functools import lru_cache
from pathlib import Path

import pandas as pd

from ..core import read_json, read_jsonl, require


class RunData:
    def __init__(self, root):
        self.root = Path(root)
        self.run_id = self.root.name
        self.config = read_json(self.root / 'config.json')
        self.scale = read_json(self.root / 'initialization/scale.json')
        self.initial = read_json(self.root / 'initialization/state.json')
        self.users = sorted(self.initial['users'])
        self.items = [i['name'] for i in self.scale['items']]
        self.commits = {int(p.name): p for p in sorted((self.root / 'snapshots').glob('[0-9]*')) if p.is_dir()}
        self.last_step = max(self.commits, default=0)
        self.actions = self.rows('actions')
        self.inputs = self.rows('inputs')
        self.exposures = self.rows('exposures')
        self.posts = {p['post_id']: p for p in self.initial['posts'].values()}
        self.posts.update({p['post_id']: p for p in self.rows('posts')})
        self.comments = dict(self.initial.get('comments', {}))
        self.comments.update({p['comment_id']: p for p in self.rows('comments')})
        self.messages = {m['message_id']: m for m in self.rows('messages')}
        rows = self.rows('assessments')
        require(rows, '没有已完成的独立量表测评')
        scores = pd.DataFrame(rows)
        require(not scores.duplicated(['user_id', 'step', 'item_name']).any(), '测评记录重复')
        require(set(scores.user_id) <= set(self.users) and set(scores.item_name) <= set(self.items), '测评用户/条目与初始化不匹配')
        domains={i['name']:set(map(int,i['score'])) for i in self.scale['items']}
        require(all(pd.isna(r.score) or (type(r.score) in (int,float) and r.score in domains[r.item_name]) for r in scores.itertuples()), '测评分值不在条目原始选项中')
        self.assessment_steps = sorted(set(scores.step.unique().tolist()) | {0})
        index = pd.MultiIndex.from_product([self.assessment_steps, self.users, self.items], names=['step', 'user_id', 'item_name'])
        self.scores = scores.set_index(['step', 'user_id', 'item_name'])[['score']].reindex(index).reset_index()
        self.scores['score'] = pd.to_numeric(self.scores.score, errors='coerce')
        identity = {'users': self.initial['users'], 'posts': self.initial['posts'], 'comments': self.initial.get('comments', {})}
        import json
        self.pool_id = hashlib.sha256(json.dumps(identity, ensure_ascii=False, sort_keys=True).encode()).hexdigest()

    def rows(self, name):
        if self.commits:
            result = []
            for step, folder in self.commits.items():
                path = folder / f'{name}.jsonl'
                if path.exists():
                    result.extend(dict(r, step=step) for r in read_jsonl(path))
            return result
        path = self.root / 'simulation' / f'{name}.jsonl'
        rows = read_jsonl(path) if path.exists() else []
        if rows:
            self.last_step = max(self.last_step, max(r['step'] for r in rows))
        return rows

    @lru_cache(maxsize=4)
    def state(self, step):
        keys = [s for s in self.commits if s <= step]
        return read_json(self.commits[max(keys)] / 'state.json') if keys else self.initial

    def interactions(self, weights):
        seen, rows = set(), []
        for a in self.actions:
            eid = a.get('event_id', a.get('record_id'))
            if eid in seen or a.get('status') != 'executed' or a['action'] not in weights:
                continue
            seen.add(eid)
            kind, target = a['action'], a.get('target_id')
            if kind == 'dm':
                receiver = target
            elif kind == 'reply':
                receiver = self.comments.get(target, {}).get('author_id')
            else:
                receiver = self.posts.get(target, {}).get('author_id')
            if receiver in self.users and receiver != a['user_id']:
                rows.append(dict(event_id=eid, step=a['step'], sender=a['user_id'], receiver=receiver,
                                 action=kind, weight=weights[kind]))
        return rows
