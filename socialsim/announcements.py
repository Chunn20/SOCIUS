"""Validated one-time broadcasts introduced only at their scheduled step."""
import copy
import hashlib
import json

from .content import CODES, coding
from .core import require, visible_post_for_agent


POST_FIELDS = ('post_id', 'author_id', 'text', *CODES)
RESERVED_POST_FIELDS = {'created_step', 'likes', 'comment_count', 'reposts',
                        'liked_by', 'reposted_by', 'announcement_id', 'comments',
                        'self', 'llm', 'step', 'codes'}


def validate_announcement_config(config):
    """Return a detached, deterministic schedule; omitted schedules stay empty."""
    schedule = config.get('announcement_schedule', [])
    require(isinstance(schedule, list), 'announcement_schedule 必须为列表')
    total_steps = config['n_steps']
    require(type(total_steps) is int and total_steps >= 0, 'n_steps 必须为非负整数')
    result, ids, post_ids = [], set(), set()
    for entry in schedule:
        require(isinstance(entry, dict), '广播排期必须为对象')
        require(set(entry) <= {'announcement_id', 'step', 'post', 'delivery', 'require_read'}, '广播排期包含未知字段')
        aid, step = entry.get('announcement_id'), entry.get('step')
        require(isinstance(aid, str) and aid.strip() and aid == aid.strip(), 'announcement_id 必须为非空且无首尾空白的字符串')
        require(aid not in ids, 'announcement_id 重复：' + aid)
        require(type(step) is int and 1 <= step <= total_steps, '广播step必须为1到n_steps之间的整数')
        require(entry.get('delivery', 'all') == 'all', '广播delivery目前只支持all')
        require(type(entry.get('require_read', False)) is bool, '广播require_read必须为布尔值')
        post = entry.get('post')
        require(isinstance(post, dict), '广播post必须为对象')
        require(all(isinstance(post.get(k), str) and post[k].strip() for k in POST_FIELDS), '广播帖子须提供有效ID、作者、正文与全部五个编码字段')
        require(all(isinstance(k, str) for k in post), '广播帖子字段名须为字符串')
        require(not RESERVED_POST_FIELDS.intersection(post), '广播帖子不得预设运行字段、时间步、互动计数或评论')
        coding(post)
        require(post['post_id'] not in post_ids, '广播post_id重复：' + post['post_id'])
        normalized = dict(announcement_id=aid, step=step, post=copy.deepcopy(post),
                          delivery='all', require_read=entry.get('require_read', False))
        # Metadata is allowed, but must remain losslessly JSON serializable.
        try:
            json.dumps(normalized, ensure_ascii=False, sort_keys=True, allow_nan=False)
        except (TypeError, ValueError) as exc:
            raise ValueError('广播排期包含不可序列化的数据') from exc
        result.append(normalized)
        ids.add(aid)
        post_ids.add(post['post_id'])
    return sorted(result, key=lambda entry: (entry['step'], entry['announcement_id']))


def validate_assessment_steps(config):
    """None keeps interval assessment; explicit lists must retain the T0 baseline."""
    steps = config.get('assessment_steps')
    if steps is None:
        return None
    require(isinstance(steps, list) and steps, 'assessment_steps 必须为空值或含0的非空整数列表')
    require(all(type(step) is int and 0 <= step <= config['n_steps'] for step in steps),
            'assessment_steps须为0到n_steps之间的整数')
    require(len(steps) == len(set(steps)) and 0 in steps, 'assessment_steps不得重复且必须包含0基线')
    return sorted(steps)


def schedule_signature(entry):
    return hashlib.sha256(json.dumps(entry, ensure_ascii=False, sort_keys=True,
                                     separators=(',', ':'), allow_nan=False).encode('utf-8')).hexdigest()


def validate_announcement_state(schedule, state):
    """Reject leaked initial posts and schedule changes after committed delivery."""
    deliveries = state.get('announcement_deliveries', {})
    require(isinstance(deliveries, dict), 'announcement_deliveries状态无效')
    by_id = {entry['announcement_id']: entry for entry in schedule}
    require(set(deliveries) <= set(by_id), '已发布广播不在当前排期中，不能更改已完成的排期')
    for entry in schedule:
        aid, pid = entry['announcement_id'], entry['post']['post_id']
        require(pid not in state['comments'], '广播post_id与已有评论ID冲突：' + pid)
        if entry['step'] <= state['step']:
            expected = dict(announcement_id=aid, step=entry['step'], post_id=pid,
                            recipient_user_ids=sorted(state['users']), schedule_sha256=schedule_signature(entry))
            require(deliveries.get(aid) == expected, '已完成步骤缺少匹配的广播送达记录：' + aid)
            post = state['posts'].get(pid)
            require(isinstance(post, dict) and post.get('created_step') == entry['step']
                    and post.get('announcement_id') == aid
                    and all(post.get(k) == v for k, v in entry['post'].items()),
                    '已发布广播帖子与排期不一致：' + aid)
        else:
            require(aid not in deliveries and pid not in state['posts'],
                    '广播在排期之前已存在于初始或恢复状态：' + aid)


async def publish_announcements(schedule, state, pool, step):
    """Insert fully encoded posts without model calls; the step commit persists delivery."""
    due = [entry for entry in schedule if entry['step'] == step]
    for entry in due:
        aid, post = entry['announcement_id'], entry['post']
        require(aid not in state.get('announcement_deliveries', {}), '广播已经送达，拒绝重复发布：' + aid)
        require(post['post_id'] not in pool.posts and post['post_id'] not in pool.comments,
                '广播post_id与运行内容冲突：' + post['post_id'])
        extra = {k: copy.deepcopy(v) for k, v in post.items() if k not in POST_FIELDS}
        await pool.add_post(None, post['post_id'], post['author_id'], post['text'], step,
                            coding(post), announcement_id=aid, **extra)
        state.setdefault('announcement_deliveries', {})[aid] = dict(
            announcement_id=aid, step=step, post_id=post['post_id'],
            recipient_user_ids=sorted(state['users']), schedule_sha256=schedule_signature(entry))
    return due


def broadcast_messages(due, pool, user_id, step, config=None):
    return [dict(message_id=f'announcement_{step}_{entry["announcement_id"]}_{user_id}',
                 type='recommended_content', sender_id=entry['post']['author_id'],
                 post_id=entry['post']['post_id'], text=entry['post']['text'],
                 post=visible_post_for_agent(pool.posts[entry['post']['post_id']], config), comments=[], rank=0,
                 strategy='broadcast', source='announcement', announcement_id=entry['announcement_id'],
                 require_read=entry['require_read'], allowed_actions=['like', 'comment', 'repost', 'follow', 'dm'])
            for entry in due]
