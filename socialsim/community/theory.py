import itertools
import random
from collections import Counter

import numpy as np
import pandas as pd

from .attitude import membership_at


def association(x, y):
    frame = pd.DataFrame({'x':x,'y':y}).dropna()
    if len(frame)<3:
        return None, 'fewer_than_3_valid_observations'
    if frame.x.nunique()<2 or frame.y.nunique()<2:
        return None, 'constant_variable'
    return float(frame.x.corr(frame.y)), None


def theory_tables(data, config, memberships, events, trajectories, interactions):
    items = config['focus_items'] or data.items
    steps = sorted(trajectories.step.unique())
    lookup = trajectories.set_index(['step','user_id','item_name']).score.to_dict()
    observations = []
    categories = [('comparison_type',v) for v in ('上行比较','相似经历','下行比较')]+[('support_type',v) for v in ('信息支持','情感支持','工具性支持')]
    for start, end in zip(steps,steps[1:]):
        assignment = membership_at(memberships,start)
        for uid in data.users:
            viewed = [r for r in events if r['user_id']==uid and r['content_source']=='viewed' and start<r['step']<=end]
            for dim, category in categories:
                labeled = [r for r in viewed if r[dim]]
                count = sum(r[dim]==category for r in labeled)
                exposure = count/len(viewed) if viewed and len(labeled)==len(viewed) else np.nan
                for item in items:
                    before, after = lookup.get((start,uid,item),np.nan), lookup.get((end,uid,item),np.nan)
                    observations.append(dict(step=int(end),interval_start=int(start),user_id=uid,community_id=assignment.get(uid,'unassigned'),item_name=item,
                        dimension=dim,category=category,n_viewed=len(viewed),n_labeled=len(labeled),category_count=count,exposure=exposure,among_labeled_ratio=count/len(labeled) if labeled else np.nan,
                        observed_lower_bound=count/len(viewed) if viewed else np.nan,
                        label_coverage=len(labeled)/len(viewed) if viewed else np.nan,score_before=before,score_after=after,score_change=after-before))
    obs = pd.DataFrame(observations,columns=['step','interval_start','user_id','community_id','item_name','dimension','category','n_viewed','n_labeled','category_count','exposure','among_labeled_ratio','observed_lower_bound','label_coverage','score_before','score_after','score_change'])
    summaries, strata, community_links = [], [], []
    for key,g in obs.groupby(['step','interval_start','community_id','item_name','dimension','category'],sort=True):
        step,start,cid,item,dim,category = key
        paired = g.dropna(subset=['exposure','score_change'])
        corr, reason = association(paired.exposure,paired.score_change)
        summaries.append(dict(step=step,interval_start=start,community_id=cid,item_name=item,dimension=dim,category=category,n_users=len(paired),
            mean_exposure=paired.exposure.mean(),event_exposure_ratio=g.category_count.sum()/g.n_viewed.sum() if g.n_viewed.sum() and g.n_labeled.sum()==g.n_viewed.sum() else np.nan,
            event_among_labeled_ratio=g.category_count.sum()/g.n_labeled.sum() if g.n_labeled.sum() else np.nan,
            mean_score_change=paired.score_change.mean(),association=corr,reason=reason,n_viewed=int(g.n_viewed.sum()),n_labeled=int(g.n_labeled.sum()),
            mean_label_coverage=g.label_coverage.mean()))
        if not paired.empty:
            median = paired.exposure.median()
            for label, subset in [('zero',paired[paired.exposure==0]),('positive',paired[paired.exposure>0]),('low',paired[paired.exposure<=median]),('high',paired[paired.exposure>median])]:
                strata.append(dict(step=step,community_id=cid,item_name=item,dimension=dim,category=category,stratum=label,threshold=median,
                                   n_users=len(subset),mean_exposure=subset.exposure.mean(),mean_score_change=subset.score_change.mean()))
    summary = pd.DataFrame(summaries)
    if not summary.empty:
        for key,g in summary[summary.community_id!='unassigned'].groupby(['step','item_name','dimension','category']):
            corr, reason = association(g.mean_exposure,g.mean_score_change)
            community_links.append(dict(step=key[0],item_name=key[1],dimension=key[2],category=key[3],n_communities=int(g.mean_exposure.notna().sum()),association=corr,reason=reason))
    def subset(dim, rename):
        if summary.empty:
            return pd.DataFrame(columns=['step','community_id','item_name','n_users','association'])
        return summary[summary.dimension==dim].rename(columns=rename)
    comparison = subset('comparison_type', {'mean_exposure':'mean_comparison_exposure','category':'comparison_type'})
    if not comparison.empty:
        comparison['mean_upward_exposure'] = comparison.mean_comparison_exposure.where(comparison.comparison_type=='上行比较')
    support = subset('support_type', {'mean_exposure':'mean_support_exposure','category':'support_type'})
    convergence, pair_rows = convergence_tables(data,config,memberships,trajectories,interactions)
    return dict(social_comparison=comparison,social_support=support,theory_user_intervals=obs,
                exposure_strata=pd.DataFrame(strata),community_associations=pd.DataFrame(community_links),
                opinion_convergence=convergence,opinion_pairs=pair_rows)


def sample_pairs(users, maximum, seed):
    count = len(users)*(len(users)-1)//2
    if count <= maximum:
        return list(itertools.combinations(sorted(users),2)), 'all_pairs', count
    rng, pairs = random.Random(seed), set()
    users = sorted(users)
    while len(pairs)<maximum:
        pairs.add(tuple(sorted(rng.sample(users,2))))
    return sorted(pairs), 'uniform_user_pairs_without_replacement', count


def convergence_tables(data, config, memberships, trajectories, interactions):
    items = config['focus_items'] or data.items
    steps = sorted(trajectories.step.unique())
    base = steps[0]
    lookup = trajectories.set_index(['step','user_id','item_name']).score.to_dict()
    pairs, method, candidate_count = sample_pairs(data.users,config['max_pairs'],config['seed'])
    summaries, details = [], []
    for step in steps:
        assignment = membership_at(memberships,step)
        window = Counter()
        for r in interactions:
            if max(base,step-config['interaction_window'])<r['step']<=step:
                window[tuple(sorted((r['sender'],r['receiver'])))] += r['weight']
        frequent = sorted(pair for pair,w in window.items() if w>=config['high_interaction_threshold'])
        if len(frequent)>config['max_pairs']:
            frequent = sorted(random.Random(config['seed']+int(step)).sample(frequent,config['max_pairs']))
        for item in items:
            buckets = {'within_community':[], 'cross_community':[], 'high_interaction':[]}
            for pair_type, candidates in [('network_pairs',pairs),('high_interaction',frequent)]:
                for a,b in candidates:
                    ca,cb = assignment.get(a,'unassigned'),assignment.get(b,'unassigned')
                    kind = pair_type if pair_type=='high_interaction' else ('within_community' if ca==cb else 'cross_community')
                    if kind!='high_interaction' and 'unassigned' in (ca,cb):
                        continue
                    x,y = lookup.get((step,a,item),np.nan),lookup.get((step,b,item),np.nan)
                    before = abs(lookup.get((base,a,item),np.nan)-lookup.get((base,b,item),np.nan))
                    if pd.isna(x) or pd.isna(y):
                        continue
                    row = dict(step=int(step),item_name=item,pair_type=kind,user_a=a,user_b=b,distance=abs(x-y),baseline_distance=before,
                               delta_distance=abs(x-y)-before,interaction_weight=window.get((a,b),0),baseline_step=int(base))
                    details.append(row)
                    buckets[kind].append(row)
            for kind, rows in buckets.items():
                frame = pd.DataFrame(rows)
                corr, reason = association([r['interaction_weight'] for r in rows],[r['delta_distance'] for r in rows])
                summaries.append(dict(step=int(step),item_name=item,pair_type=kind,n_pairs=len(rows),
                    mean_distance=frame.distance.mean() if rows else None,delta_distance=frame.delta_distance.mean() if rows else None,
                    n_paired=sum(pd.notna(r['delta_distance']) for r in rows),association=corr,reason=reason,
                    sample_method=method if kind!='high_interaction' else 'window_interacting_pairs',candidate_pairs=candidate_count if kind!='high_interaction' else len(window),baseline_step=int(base)))
    return pd.DataFrame(summaries),pd.DataFrame(details)
