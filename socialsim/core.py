import copy
import hashlib
import json
import math
from dataclasses import dataclass
from pathlib import Path


def visible_post_for_agent(post, config=None):
    """Return a detached post copy applying platform visibility cues without mutating internal state."""
    snap = copy.deepcopy(post)
    if isinstance(config, dict) and config.get('show_likes', True) is False:
        snap.pop('likes', None)
        snap.pop('liked_by', None)
    return snap


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    tmp.replace(path)


def write_jsonl(path, rows):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(''.join(json.dumps(r, ensure_ascii=False, allow_nan=False) + '\n' for r in rows), encoding='utf-8')


def read_jsonl(path):
    return [json.loads(line) for line in Path(path).read_text(encoding='utf-8').splitlines() if line.strip()]


def require(condition, message):
    if not condition:
        raise ValueError(message)


@dataclass
class ScaleLoader:
    data: dict

    @classmethod
    def load(cls, path):
        return cls.from_data(read_json(path))

    @classmethod
    def from_data(cls, data):
        require(isinstance(data.get('demographic'), dict), '量表缺少 demographic')
        require(isinstance(data.get('items'), list) and data['items'], '量表缺少 items')
        names = [i['name'] for i in data['items']]
        require(len(names) == len(set(names)), 'item 名称重复')
        for i in data['items']:
            require(isinstance(i.get('score'), dict) and len(i['score']) >= 2, '条目须提供至少两个评分选项')
            require(all(k.lstrip('-').isdigit() and str(int(k)) == k for k in i['score']), '评分选项须为整数字符串')
        for spec in data['demographic'].values():
            require(spec['type'] in {'categorical', 'integer', 'number', 'string'}, '未知人口属性类型')
        return cls(data)

    @property
    def fingerprint(self):
        return hashlib.sha256(json.dumps(self.data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()

    def scores(self, scores, nullable=False):
        require(isinstance(scores, dict), '评分必须为对象')
        require(set(scores) == {i['name'] for i in self.data['items']}, '评分条目不完整或多余')
        for item in self.data['items']:
            value = scores[item['name']]
            require((value is None and (nullable or item.get('nullable', False))) or
                    (type(value) is int and str(value) in item['score']), f"{item['name']}: 评分须属于条目原始选项")
        return scores

    def user(self, user):
        demo = user['demographic']
        require(set(demo) == set(self.data['demographic']), '人口属性不完整')
        for name, spec in self.data['demographic'].items():
            value, kind = demo[name], spec['type']
            if value is None and spec.get('nullable', False):
                continue
            if kind == 'categorical':
                require(value in spec['options'], f'{name}: 非法选项')
            elif kind in {'integer', 'number'}:
                require(type(value) in ({int} if kind == 'integer' else {int, float}), f'{name}: 必须为数值')
                require(math.isfinite(value) and spec.get('min', -math.inf) <= value <= spec.get('max', math.inf), f'{name}: 超出范围')
            else:
                require(isinstance(value, str) or (value is None and 'null' in spec.get('description', '')), f'{name}: 必须为文字')
        self.scores(user['initial_item_scores'])
        return user


class SocialGraph:
    def __init__(self, users, edges=()):
        self.users = set(users)
        self.edges = set()
        for a, b in edges:
            self.follow(a, b)

    def follow(self, a, b):
        require(a in self.users and b in self.users and a != b, '非法关注对象')
        self.edges.add((a, b))

    def unfollow(self, a, b):
        require((a, b) in self.edges, '尚未关注')
        self.edges.remove((a, b))

    def following(self, a):
        return sorted(b for x, b in self.edges if x == a)

    def followers(self, a):
        return sorted(x for x, b in self.edges if b == a)

    def friends(self, a):
        return sorted(set(self.following(a)) & set(self.followers(a)))

    def friend_pairs(self):
        return [[a, b] for a, b in sorted(self.edges) if a < b and (b, a) in self.edges]

    def relation(self, a, b):
        if (a, b) in self.edges and (b, a) in self.edges:
            return '朋友'
        if (a, b) in self.edges:
            return '关注'
        return '粉丝' if (b, a) in self.edges else '无'

    def dump(self):
        return [list(e) for e in sorted(self.edges)]


def validate_run_id(value):
    require(isinstance(value,str) and value.strip() and value not in {'.','..'} and '/' not in value and '\\' not in value, 'run_id 必须为非空目录名，不能包含路径分隔符')
    return value


def agent_context(user):
    # 原始数值只存在于初始化档案，永不进入行为、推荐或测评上下文。
    context = dict({k: user[k] for k in ('user_id', 'profile', 'short_term_memory', 'long_term_memory')}, role=user.get('role', '普通青年'))
    if user.get('scenario_state'):
        context['initial_situation'] = user['scenario_state']['event_text']
    return context
