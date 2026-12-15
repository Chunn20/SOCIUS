from collections import Counter

import pandas as pd

from ..core import read_jsonl
from .attitude import membership_at

DIMENSIONS = ('topic','emotion','comparison_type','support_type')


def content_events(data, config, memberships):
    cache = {}
    if config['annotation_cache']:
        cache = {r['content_id']: r for r in read_jsonl(config['annotation_cache']) if r.get('run_id', data.run_id)==data.run_id}
    events = []
    def add(uid, step, source, kind, cid, text, labels, event_id, browsed=None):
        if uid not in data.users or step < config['community_reference_step']:
            return
        annotations = cache.get(kind+':'+str(cid), {})
        row = dict(user_id=uid, step=step, content_source=source, content_id=kind+':'+str(cid), source_event_id=event_id,
                   community_id=membership_at(memberships,step).get(uid,'unassigned'), text=text, browsed=browsed)
        for key in DIMENSIONS:
            row[key] = annotations.get(key, labels.get(key))
        events.append(row)
    for post in data.posts.values():
        add(post['author_id'], post['created_step'], 'authored', 'post', post['post_id'], post['text'], post, post['post_id'])
    for comment in data.comments.values():
        add(comment['author_id'], comment['created_step'], 'authored', 'comment', comment['comment_id'], comment['text'], comment, comment['comment_id'])
    # 推荐与浏览从同一输入记录提取，避免同时使用exposures重复计数。
    seen = set()
    for entry in data.inputs:
        msg = entry['message']
        key = (entry['user_id'], entry['step'], msg['message_id'])
        if key in seen or msg['type']=='system':
            continue
        seen.add(key)
        if msg.get('comment_id'):
            kind, cid = 'comment', msg['comment_id']
            labels = data.comments.get(cid,{})
        elif msg['message_id'] in data.messages:
            kind, cid = 'message', msg['message_id']
            labels = data.messages[cid]
        elif msg.get('post_id'):
            kind, cid = 'post', msg['post_id']
            labels = data.posts.get(cid,{})
        else:
            kind, cid, labels = 'message', msg['message_id'], {}
        source = 'recommended' if msg['type']=='recommended_content' else 'received_interaction'
        add(entry['user_id'],entry['step'],source,kind,cid,msg.get('text',''),labels,msg['message_id'],entry['browsed'])
        if entry['browsed']:
            add(entry['user_id'],entry['step'],'viewed',kind,cid,msg.get('text',''),labels,msg['message_id'],True)
    if not data.inputs:
        for entry in data.exposures:
            p = data.posts.get(entry['post_id'],{})
            add(entry['user_id'],entry['step'],'recommended','post',entry['post_id'],p.get('text',''),p,entry.get('message_id'),entry['browsed'])
            if entry['browsed']:
                add(entry['user_id'],entry['step'],'viewed','post',entry['post_id'],p.get('text',''),p,entry.get('message_id'),True)
    return events


def content_tables(data, config, memberships):
    events = content_events(data, config, memberships)
    rows, user_rows = [], []
    steps = sorted(set(r['step'] for r in memberships) | set(data.assessment_steps))
    for step in steps:
        if step < max(config['community_reference_step'],config['start_step']) or (config['end_step'] is not None and step>config['end_step']):
            continue
        assignment = membership_at(memberships, step)
        window = [dict(r, community_id=assignment.get(r['user_id'],'unassigned')) for r in events if max(config['community_reference_step']-1,step-config['content_window']) < r['step'] <= step]
        for cid in sorted(set(assignment.values())):
            for source in ('authored','recommended','viewed','received_interaction','received_read'):
                selected = [r for r in window if r['community_id']==cid and (r['content_source']==source or (source=='received_read' and r['content_source']=='received_interaction' and r['browsed']))]
                for dim in DIMENSIONS:
                    counts = Counter(r[dim] or 'unlabeled' for r in selected)
                    for category, count in counts.items():
                        rows.append(dict(step=step,community_id=cid,content_source=source,dimension=dim,category=category,count=count,
                                         proportion=count/len(selected),n_events=len(selected),window_start=max(config['community_reference_step'],step-config['content_window']+1)))
                emotions = [r['emotion'] for r in selected if r['emotion']]
                for sign in ('positive','negative'):
                    count = sum(e in config['emotion_'+sign] for e in emotions)
                    rows.append(dict(step=step,community_id=cid,content_source=source,dimension='emotion_sign',category=sign,count=count,
                        proportion=count/len(emotions) if emotions else None,n_events=len(selected),label_coverage=len(emotions)/len(selected) if selected else None))
        for uid in data.users:
            viewed = [r for r in window if r['user_id']==uid and r['content_source']=='viewed']
            row = dict(step=step,user_id=uid,community_id=assignment.get(uid,'unassigned'),n_viewed=len(viewed))
            for dim, categories in [('comparison_type',['上行比较','相似经历','下行比较']),('support_type',['信息支持','情感支持','工具性支持'])]:
                labeled = [r for r in viewed if r[dim]]
                row[dim+'_coverage'] = len(labeled)/len(viewed) if viewed else None
                for category in categories:
                    row[category] = sum(r[dim]==category for r in labeled)/len(viewed) if viewed and len(labeled)==len(viewed) else None
            user_rows.append(row)
    return events, pd.DataFrame(rows), pd.DataFrame(user_rows)
