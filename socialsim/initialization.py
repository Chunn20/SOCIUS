import random
from pathlib import Path

from .content import ContentSource, initial_graph, seed_influencer_posts
from .core import ScaleLoader, require, write_json, write_jsonl, read_jsonl
from .progress import gather_progress, progress


class ProfileGenerator:
    def __init__(self, llm, scale, config):
        self.llm, self.scale, self.config = llm, scale, config

    async def generate(self, user):
        def check(data):
            text = data['profile']
            require(isinstance(text, str) and 40 <= len(text) <= self.config['profile_chars'], 'Profile 长度无效')
            require(not any(w in text for w in ('Likert', '量表', '分值', '问卷')), 'Profile 不应复述问卷')
            if user['role'] == '意见领袖':
                require('博主' in text or '意见领袖' in text, '领袖画像须体现博主身份')
            return text
        return await self.llm.ask('synthesis', '''把结构化属性与评分综合为自然连贯中文个体画像，返回 {"profile":"..."}。
融合背景、处境、价值倾向、关注议题和行为特点，不机械逐项罗列。不出现分值、量表或问卷术语。null表示问卷不适用或缺失，不补造对应经历或评分。保留各条目的原始量尺和语义方向，允许矛盾，不虚构既往事件、经历或社交关系。role为意见领袖时必须写明博主或意见领袖身份，描述表达和议题关注方式，不编造具体粉丝数字。''',
            {'user': user, 'items': self.scale.data['items'], 'max_chars': self.config['profile_chars']}, check, 'profile:' + user['user_id'])


class UserSynthesizer:
    def __init__(self, llm, scale, config):
        self.llm, self.scale, self.config = llm, scale, config

    async def generate(self):
        rng = random.Random(self.config['seed'])
        leaders = set(random.Random(self.config['seed']).sample(range(self.config['n_users']), min(self.config['n_influencers'], self.config['n_users'])))
        ages = [rng.randint(self.config['age_min'], self.config['age_max']) for _ in range(self.config['n_users'])]
        if '年龄' in self.scale.data['demographic']:
            spec = self.scale.data['demographic']['年龄']
            require(spec.get('min', 0) <= min(ages) <= max(ages) <= spec.get('max', 120), '配置年龄超出量表范围')
        profiles = ProfileGenerator(self.llm, self.scale, self.config)

        async def generate_one(index):
            uid, age = f'user_{index+1:04d}', ages[index]
            def check(data):
                self.scale.user(data)
                if '年龄' in data['demographic']:
                    require(data['demographic']['年龄'] == age, '年龄不符合抽样要求')
                return data
            user = await self.llm.ask('synthesis', '''生成一名现实合理、有个体差异的虚构青年用户。返回 {"demographic":{全部人口字段},"initial_item_scores":{全部条目名:该条目score允许的整数或适用的null}}。
遵守字段类型、枚举、边界及每个分值的语义。人口属性应合理，观点可相关也可矛盾，不制造单一刻板人格，避免评分全为3。按指定年龄生成，结合本次随机种子独立构思。''',
                {'scale': self.scale.data, 'user_id': uid, 'age': age, 'seed': self.config['seed'] + index}, check, 'users:' + uid)
            user.update(user_id=uid, role='意见领袖' if index in leaders else '普通青年')
            profile = await profiles.generate(user)
            user.update(profile=profile, short_term_memory='', long_term_memory='', history=[], recommended_post_ids=[])
            return user

        users = await gather_progress('生成用户与画像', (generate_one(i) for i in range(self.config['n_users'])))
        return {u['user_id']: u for u in users}


def sample_users(rows,n_users,seed):
    require(rows and len({u['user_id'] for u in rows}) == len(rows), '导入用户为空或ID重复')
    require(all(isinstance(u['user_id'],str) and u['user_id'].strip() for u in rows),'用户ID必须为非空字符串')
    require(type(n_users) is int and 0 < n_users <= len(rows),'n_users 必须为正整数且不超过 users_path 的用户总数（无放回采样）')
    if n_users==len(rows):return rows
    target=sorted((u for u in rows if u.get('scenario_state')),key=lambda u:u['user_id'])
    normal=sorted((u for u in rows if not u.get('scenario_state')),key=lambda u:u['user_id'])
    n_target=(n_users*len(target)+len(rows)//2)//len(rows)
    if target and normal and n_users>=2:
        n_target=max(1,min(n_users-1,n_target))
    rng=random.Random(seed)
    chosen=rng.sample(target,n_target)+rng.sample(normal,n_users-n_target)
    return sorted(chosen,key=lambda u:u['user_id'])


async def import_users(path, llm, scale, config):
    rows = read_jsonl(path)
    for user in rows:
        scale.user(user)
        require(isinstance(user['user_id'], str) and user['user_id'].strip(), '用户ID必须为非空字符串')
        scenario = user.get('scenario_state')
        if scenario is not None:
            require(scenario.get('injection_time') == 'before_T0' and isinstance(scenario.get('event_text'), str), '只支持before_T0的场景设定')
    total=len(rows)
    rows=sample_users(rows,config['n_users'],config['seed'])
    targets=sum(bool(u.get('scenario_state')) for u in rows)
    progress(f'用户分层采样: {len(rows)}/{total}，背景用户 {len(rows)-targets}，困境用户 {targets}')
    leaders = set(random.Random(config['seed']).sample(sorted(u['user_id'] for u in rows), min(config['n_influencers'],len(rows))))
    cache = {u['user_id']:u for u in read_jsonl(config['profiles_path'])} if config.get('profiles_path') else {}
    if cache:
        require(set(cache)=={u['user_id'] for u in rows},'共享画像缓存与本次抽样用户不一致，请更换 run_id 或 profiles_path')
    for user in rows:
        if cache:
            require(user['user_id'] in cache, '共享画像缓存缺少用户')
            original = cache[user['user_id']]
            require(all(original[k]==user[k] for k in ('demographic','initial_item_scores')), '共享画像与用户属性不一致')
            require(isinstance(original.get('profile'),str) and original['profile'].strip(), '共享画像为空')
    generator = ProfileGenerator(llm,scale,config)
    async def one(user):
        user = dict(user)
        user['role'] = '意见领袖' if user['user_id'] in leaders else '普通青年'
        background = {k:v for k,v in user.items() if k != 'scenario_state'}
        if cache:
            require(cache[user['user_id']]['role']==user['role'], '共享画像角色与当前seed不一致')
        profile = cache[user['user_id']]['profile'] if cache else await generator.generate(background)
        scenario = user.get('scenario_state')
        user.update(profile=profile,short_term_memory=('实验初始情境：'+scenario['event_text']) if scenario else '',
                    long_term_memory='',history=[],recommended_post_ids=[])
        return user
    users = await gather_progress('复用用户画像' if cache else '生成用户画像', (one(user) for user in rows))
    return {u['user_id']:u for u in users}


async def initialize(config, llm, output):
    progress(f'初始化开始: {Path(output).name}')
    from .questionnaire import load_question_bank
    questions=load_question_bank(config.get('assessment_scale_path'))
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
    write_json(root / 'assessment_scale.json', questions.data)
    write_jsonl(root / 'users.jsonl', users.values())
    write_jsonl(root / 'initial_posts.jsonl', pool.posts.values())
    write_jsonl(root / 'initial_comments.jsonl', pool.comments.values())
    write_jsonl(root / 'initial_relations.jsonl', [{'from': a, 'to': b, 'relation': graph.relation(a, b)} for a, b in graph.dump()])
    write_jsonl(root / 'initial_friends.jsonl', [{'user_a': a, 'user_b': b, 'relation': '朋友'} for a, b in graph.friend_pairs()])
    write_json(root / 'config.json', dict(config, scale_sha256=scale.fingerprint))
    write_json(root / 'state.json', state)
    progress(f'初始化完成: {len(users)} 用户，{len(pool.posts)} 帖子，{len(graph.edges)} 关注边，{len(graph.friend_pairs())} 朋友对')
    return state
