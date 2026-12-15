from .core import require
from .progress import gather_progress


class InteractionEngine:
    def __init__(self, pool, graph, users, messages, llm, config=None):
        self.config = config or {}
        self.pool, self.graph, self.users, self.messages, self.llm = pool, graph, users, messages, llm

    async def execute_all(self, order, decisions, queues, step, pending):
        return await gather_progress(f'第{step}步 用户动作执行（含帖子编码）',
                                     (self.execute(uid, decision, queues[uid], step, pending)
                                      for uid, decision in zip(order, decisions)))

    async def execute(self, uid, decision, queue, step, pending):
        browsed = set(decision['browsed']) | {m['message_id'] for m in queue if m['type'] == 'system'}
        observed = [m for m in queue if m['message_id'] in browsed]
        visible_posts = {m['post_id'] for m in observed if m.get('post_id')}
        visible_comments = {c['comment_id'] for m in observed for c in m.get('comments', [])}
        visible_comments |= {m['comment_id'] for m in observed if m.get('comment_id')}
        base_graph = getattr(self, 'snapshot_graph', self.graph)
        visible_users = {m.get('sender_id') for m in observed} | set(base_graph.following(uid)) | set(base_graph.followers(uid))
        rows = []
        def send(to, record):
            if to in self.users and to != uid:
                pending.setdefault(to, []).append(record)
        for index, action in enumerate(decision['actions']):
            eid = f'event_{step}_{uid}_{index}'
            row = dict(action, event_id=eid, user_id=uid, step=step, status='rejected')
            kind, target, text = action['action'], action.get('target_id'), action.get('text', '')
            try:
                require(kind == 'post' or self.config.get('enable_agent_interaction', True), '此实验关闭Agent间互动')
                require(kind not in {'follow','unfollow'} or self.config.get('enable_relation_updates', True), '此实验关闭关系更新')
                source = action.get('source_message_id')
                if kind != 'post':
                    require(not source or source in browsed, '触发消息尚未浏览')
                if kind in {'like', 'comment', 'repost'}:
                    require(target in visible_posts and target in self.pool.posts, '帖子尚未浏览或不存在')
                    post = self.pool.posts[target]
                    if kind == 'like':
                        require(uid not in post['liked_by'], '不能重复点赞')
                        post['liked_by'].append(uid)
                        post['likes'] += 1
                    elif kind == 'repost':
                        require(uid not in post['reposted_by'], '不能重复转发')
                        post['reposted_by'].append(uid)
                        post['reposts'] += 1
                        for follower in base_graph.followers(uid):
                            send(follower, dict(message_id=eid + '_' + follower, type='interaction', sender_id=uid,
                                                post_id=target, text=post['text'], event_id=eid, allowed_actions=['like', 'comment', 'repost']))
                    else:
                        require(bool(text.strip()), '评论不能为空')
                        comment = self.pool.add_comment(eid + '_comment', target, uid, text, step)
                        comment['author_type'] = self.users[uid].get('role', '普通青年')
                        row['created_id'] = comment['comment_id']
                    send(post['author_id'], dict(message_id=eid, type='interaction' if kind == 'comment' else 'system', sender_id=uid,
                         post_id=target if kind == 'comment' else None, comment_id=row.get('created_id'),
                         text=text if kind == 'comment' else f'{uid} 执行 {kind}', event_id=eid, allowed_actions=['reply'] if kind == 'comment' else []))
                elif kind == 'reply':
                    require(target in visible_comments and target in self.pool.comments, '父评论尚未浏览')
                    require(bool(text.strip()), '回复不能为空')
                    parent = self.pool.comments[target]
                    comment = self.pool.add_comment(eid + '_comment', parent['post_id'], uid, text, step, target)
                    comment['author_type'] = self.users[uid].get('role', '普通青年')
                    row['created_id'] = comment['comment_id']
                    send(parent['author_id'], dict(message_id=eid, type='interaction', sender_id=uid, comment_id=comment['comment_id'],
                         post_id=parent['post_id'], text=text, event_id=eid, allowed_actions=['reply']))
                elif kind == 'post':
                    require(bool(text.strip()), '发帖不能为空')
                    post = await self.pool.add_post(self.llm, eid + '_post', uid, text, step)
                    post['author_type'] = self.users[uid].get('role', '普通青年')
                    row['created_id'] = post['post_id']
                elif kind in {'dm', 'follow', 'unfollow'}:
                    require(target in self.users and target != uid and target in visible_users, '目标不是可接触的模拟用户')
                    if kind == 'dm':
                        require(bool(text.strip()), '私信不能为空')
                        self.messages[eid] = dict(message_id=eid, sender_id=uid, receiver_id=target, text=text, step=step)
                    elif kind == 'follow':
                        require(target not in self.graph.following(uid), '已关注')
                        self.graph.follow(uid, target)
                    else:
                        self.graph.unfollow(uid, target)
                    send(target, dict(message_id=eid, type='interaction' if kind == 'dm' else 'system', sender_id=uid,
                                      text=text if kind == 'dm' else f'{uid} 执行 {kind}', event_id=eid, allowed_actions=['dm'] if kind == 'dm' else []))
                row['status'] = 'executed'
            except ValueError as exc:
                row['reason'] = str(exc)
            rows.append(row)
        return observed, rows
