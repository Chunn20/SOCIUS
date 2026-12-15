import csv
import json
import random
from pathlib import Path

from .core import SocialGraph, read_jsonl, require
from .progress import gather_progress, progress

CODES = ('topic', 'emotion', 'comparison_type', 'support_type', 'author_type')
CODE_TASK = '''为网络帖子编码，返回 {"topic":主题,"emotion":情绪,"comparison_type":比较类型,"support_type":支持类型,"author_type":发布者类型}。
主题如求职失败、成功就业、薪资待遇、职业发展，也可按实际内容新增；情绪如焦虑、失望、鼓励、中性；比较类型为上行比较/相似经历/下行比较/无；支持类型为信息支持/情感支持/工具性支持/无；发布者类型如普通青年/招聘机构/意见领袖。仅依据文本。'''


def coding(data):
    require(all(isinstance(data.get(k), str) and data[k].strip() for k in CODES), '内容编码字段缺失')
    require(data['comparison_type'] in {'上行比较', '相似经历', '下行比较', '无'}, '比较类型非法')
    require(data['support_type'] in {'信息支持', '情感支持', '工具性支持', '无'}, '支持类型非法')
    return {k: data[k] for k in CODES}


class ContentPool:
    def __init__(self, posts=None, comments=None):
        self.posts = posts or {}
        self.comments = comments or {}

    async def encode(self, llm, text):
        return await llm.ask('simulation', CODE_TASK, {'text': text}, coding, 'content_encoding')

    async def add_post(self, llm, post_id, author_id, text, step, codes=None, **extra):
        require(post_id not in self.posts, '帖子 ID 重复')
        require(isinstance(text, str) and text.strip(), '帖子不能为空')
        codes = codes or await self.encode(llm, text)
        require(post_id not in self.posts, '帖子 ID 重复')
        post = dict(post_id=post_id, author_id=author_id, text=text, created_step=step,
                    likes=0, comment_count=0, reposts=0, liked_by=[], reposted_by=[],
                    **codes, **extra)
        self.posts[post_id] = post
        return post

    def add_comment(self, comment_id, post_id, author_id, text, step, parent_id=None):
        require(comment_id not in self.comments and post_id in self.posts, '评论引用非法')
        require(parent_id is None or (parent_id in self.comments and self.comments[parent_id]['post_id'] == post_id), '父评论非法')
        require(isinstance(text, str) and text.strip(), '评论不能为空')
        comment = dict(comment_id=comment_id, post_id=post_id, parent_id=parent_id, author_id=author_id,
                       text=text, created_step=step)
        self.comments[comment_id] = comment
        self.posts[post_id]['comment_count'] += 1
        return comment


class ContentSource:
    @staticmethod
    async def initialize(config, llm):
        pool = ContentPool()
        path = config.get('content_path')
        if path:
            if Path(path).suffix.lower() == '.csv':
                with open(path, encoding='utf-8-sig', newline='') as f:
                    rows = list(csv.DictReader(f))
            else:
                rows = read_jsonl(path)
            rows = [{config['content_fields'].get(k, k): v for k, v in row.items()} for row in rows]
        else:
            async def generate_one(index):
                def check(data):
                    require(isinstance(data.get('text'), str) and data['text'].strip(), '帖子为空')
                    coding(data)
                    return data
                return await llm.ask('synthesis', '生成一条有独立观点的虚构中文网络帖子，返回包含text正文和五个编码字段的JSON对象。' + CODE_TASK,
                    {'topic': config['topic'], 'seed': config['seed'] + index}, check, f'initial_post:{index+1}')
            rows = await gather_progress('生成初始帖子', (generate_one(i) for i in range(config['n_posts'])))
        # 扁平评论记录使用 kind=comment；嵌套 comments 也可导入。
        posts = [r for r in rows if r.get('kind') != 'comment']
        comments = [r for r in rows if r.get('kind') == 'comment']
        progress(f'导入初始帖子: 0/{len(posts)}')
        for i, row in enumerate(posts):
            pid = str(row.get('post_id') or f'seed_{i+1:05d}')
            supplied = {k:row[k] for k in CODES if row.get(k) is not None}
            codes = supplied if all(row.get(k) for k in CODES) else {**await pool.encode(llm,row['text']), **supplied}
            codes = coding(codes)
            await pool.add_post(llm, pid, str(row.get('author_id') or f'external_{i+1}'), row['text'], 0, codes)
            nested = row.get('comments', [])
            if isinstance(nested, str):
                nested = json.loads(nested) if nested else []
            comments.extend(dict(c, post_id=pid) for c in nested)
            if i==0 or i+1==len(posts) or (i+1) % max(1,len(posts)//20)==0:
                progress(f'导入初始帖子: {i+1}/{len(posts)}')
        # 要求父评论出现在子评论之前，避免无效或循环评论树。
        for i, row in enumerate(comments):
            pool.add_comment(str(row.get('comment_id') or f'seed_comment_{i+1:05d}'), str(row['post_id']),
                                   str(row.get('author_id') or 'external'), row['text'], 0, row.get('parent_id') or None)
        return pool


def initial_graph(users, config):
    rng = random.Random(config['seed'])
    ids = sorted(users)
    graph = SocialGraph(ids, [(a, b) for a in ids for b in ids if a != b and rng.random() < config['follow_probability']])
    leaders = [uid for uid in ids if users[uid].get('role') == '意见领袖']
    for uid in ids:
        if leaders and uid not in leaders:
            graph.follow(uid, rng.choice(leaders))
    candidates = [(a, b) for i, a in enumerate(ids) for b in ids[i+1:] if graph.relation(a, b) != '朋友']
    for a, b in rng.sample(candidates, min(config.get('n_friend_pairs', 0), len(candidates))):
        graph.follow(a, b)
        graph.follow(b, a)
    return graph


async def seed_influencer_posts(users, pool, llm, config):
    async def generate_one(uid, user):
        def check(data):
            require(isinstance(data.get('text'), str) and data['text'].strip(), '领袖初始帖不能为空')
            coding(data)
            return data
        row = await llm.ask('synthesis', '根据博主画像撰写一条自然中文初始帖子，体现其关注与表达方式，不虚构具体经历。返回包含text和五个编码字段的JSON。' + CODE_TASK,
                            {'profile': user['profile'], 'topic': config['topic']}, check, 'influencer_post:' + uid)
        codes = coding(row)
        codes['author_type'] = '意见领袖'
        await pool.add_post(llm, 'influencer_' + uid, uid, row['text'], 0, codes)
    await gather_progress('生成领袖初始帖', (generate_one(uid, user) for uid, user in users.items() if user.get('role') == '意见领袖'))
