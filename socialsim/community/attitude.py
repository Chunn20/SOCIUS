import numpy as np
import pandas as pd


def membership_at(memberships, step):
    times = [r['step'] for r in memberships if r['step'] <= step]
    if not times:
        return {}
    latest = max(times)
    return {r['user_id']: r['community_id'] for r in memberships if r['step'] == latest}


def attitude_tables(data, config, memberships):
    domains={i['name']: sorted(map(int,i['score'])) for i in data.scale['items']} if hasattr(data,'scale') else {i:[1,2,3,4,5] for i in data.scores.item_name.unique()}
    start = max(config['start_step'], config['community_reference_step'])
    end = data.last_step if config['end_step'] is None else min(data.last_step, config['end_step'])
    scores = data.scores[data.scores.step.between(start, end)].copy()
    if scores.empty:
        raise ValueError('分析范围内没有测评；请检查参考时间步和时间范围')
    baseline_step = int(scores.step.min())
    scores['community_id'] = [membership_at(memberships, t).get(u, 'unassigned') for t, u in zip(scores.step, scores.user_id)]
    baseline = scores[scores.step == baseline_step][['user_id', 'item_name', 'score']].rename(columns={'score': 'baseline_score'})
    scores = scores.merge(baseline, on=['user_id', 'item_name'], validate='many_to_one')
    scores['delta_score'] = scores.score - scores.baseline_score
    scores['baseline_step'] = baseline_step
    periods = scores.step.nunique()
    valid_counts = scores.groupby(['user_id', 'item_name']).score.transform('count')
    scores['balanced_panel'] = valid_counts == periods
    def aggregate(frame, panel):
        rows = []
        for (step, cid, item), group in frame.groupby(['step', 'community_id', 'item_name'], sort=True):
            values = group.score.dropna()
            n = len(values)
            domain=domains[item]; low,high=domain[0],domain[-1]
            row = dict(step=int(step), community_id=cid, item_name=item, panel=panel, n_total=len(group), n_valid=n,
                       mean=values.mean(), std=values.std(), median=values.median(), within_variance=values.var(ddof=0),
                       coverage=n/len(group), paired_delta_mean=group.delta_score.mean(), paired_n=int(group.delta_score.notna().sum()),
                       extreme_ratio=float(values.isin([low,high]).mean()) if n and len(domain)>2 else np.nan,
                       extremity=float((values-(low+high)/2).abs().mean()/((high-low)/2)) if n and len(domain)>2 else np.nan, baseline_step=baseline_step)
            for v in domain:
                row[f'count_{v}'] = int((values == v).sum())
                row[f'proportion_{v}'] = (values == v).mean() if n else np.nan
            rows.append(row)
        result = pd.DataFrame(rows)
        if result.empty:
            return result
        base = result[result.step == baseline_step][['community_id','item_name','mean','within_variance']].rename(columns={'mean':'baseline_mean','within_variance':'baseline_variance'})
        result = result.merge(base, on=['community_id','item_name'], how='left', validate='many_to_one')
        result['delta_mean'] = result['mean']-result.baseline_mean
        result['delta_variance'] = result.within_variance-result.baseline_variance
        last = result.sort_values('step').groupby(['community_id','item_name']).tail(1)[['community_id','item_name','mean','delta_mean']].rename(columns={'mean':'final_mean','delta_mean':'final_delta'})
        return result.merge(last,on=['community_id','item_name'],validate='many_to_one')
    groups = aggregate(scores, 'available')
    balanced = aggregate(scores[scores.balanced_panel], 'balanced')
    inter = []
    for (step, item), g in groups.groupby(['step','item_name']):
        g = g[(g.community_id != 'unassigned') & (g.n_valid >= 2)]
        n = int(g.n_valid.sum())
        reason = 'insufficient_communities_or_samples' if len(g)<2 else None
        b = w = ratio = np.nan
        if not reason:
            mean = np.average(g['mean'], weights=g.n_valid)
            b = float(np.average((g['mean']-mean)**2, weights=g.n_valid))
            w = float(np.average(g.within_variance, weights=g.n_valid))
            if b+w > 0:
                ratio = b/(b+w)
            else:
                reason = 'zero_total_variance'
        domain=domains[item]; low,high=domain[0],domain[-1]
        overall = scores[(scores.step==step)&(scores.item_name==item)].score.dropna()
        inter.append(dict(step=int(step),item_name=item,n_communities=len(g),n_valid=n,between_variance=b,within_variance=w,
            variance_ratio=ratio,reason=reason,extreme_ratio=overall.isin([low,high]).mean() if len(overall) and len(domain)>2 else np.nan,
            extremity=(overall-(low+high)/2).abs().mean()/((high-low)/2) if len(overall) and len(domain)>2 else np.nan,n_extreme_valid=len(overall),baseline_step=baseline_step))
    inter = pd.DataFrame(inter)
    base = inter[inter.step==baseline_step].set_index('item_name')
    for name in ('between_variance','within_variance','variance_ratio','extreme_ratio','extremity'):
        inter['delta_'+name] = inter[name]-inter.item_name.map(base[name])
    return {'user_attitude_trajectories': scores, 'community_attitudes': groups,
            'balanced_community_attitudes': balanced, 'intercommunity_metrics': inter}
