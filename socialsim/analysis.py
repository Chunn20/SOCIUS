from pathlib import Path
import re
from textwrap import fill

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import pandas as pd
from matplotlib import font_manager

from .core import read_json, read_jsonl, require
from .simulation import export_logs


def assessment_tables(records, levels, users, n):
    df = pd.DataFrame(records)
    df['score'] = pd.to_numeric(df['score'], errors='coerce')
    baseline = df[df.step == 0][['user_id', 'item_name', 'score']].rename(columns={'score': 'baseline_score'})
    df = df.merge(baseline, on=['user_id', 'item_name'], how='left', validate='many_to_one')
    df['delta_from_baseline'] = df.score - df.baseline_score
    if users is not None:
        initial = pd.DataFrame([dict(user_id=u['user_id'], item_name=k, initial_item_score=v) for u in users for k, v in u['initial_item_scores'].items()])
        df = df.merge(initial, on=['user_id', 'item_name'], how='left', validate='many_to_one')
    final = df[df.step > 0].sort_values('step').groupby(['user_id','item_name']).tail(1)[['user_id', 'item_name', 'delta_from_baseline']].rename(columns={'delta_from_baseline': 'final_delta_from_baseline'})
    df = df.merge(final, on=['user_id', 'item_name'], how='left', validate='many_to_one')
    rows = []
    for (step, item), g in df.groupby(['step', 'item_name'], sort=True):
        valid = g.score.dropna()
        row = dict(step=step, item_name=item, valid_count=len(valid), coverage=len(valid)/n, mean_score=valid.mean(), std_score=valid.std(),
                   mean_delta=g.delta_from_baseline.mean(), std_delta=g.delta_from_baseline.std(), paired_count=int(g.delta_from_baseline.notna().sum()))
        for v in levels[item]:
            row[f'count_{v}'] = int((valid == v).sum())
            row[f'proportion_{v}'] = float((valid == v).mean()) if len(valid) else float('nan')
        rows.append(row)
    return df, pd.DataFrame(rows)


def analyze(root, plot_users=None, plot_items=None):
    root = Path(root)
    export_logs(root)
    config = read_json(root / 'config.json')
    users = read_jsonl(root / 'initialization/users.jsonl')
    independent=(root/'initialization/assessment_scale.json').exists()
    specifications = read_json(root/('initialization/assessment_scale.json' if independent else 'initialization/scale.json'))['items']
    levels = {i['name']: sorted(map(int,i['score'])) for i in specifications}
    n = sum(bool(u.get('scenario_state')) for u in users) if config.get('assessment_target_only') else len(users)
    records = read_jsonl(root / 'simulation/assessments.jsonl')
    require(records, '尚无已提交的基线测评')
    df, aggregate = assessment_tables(records,levels,None if independent else users,n)
    extra_tables = {}
    plot_df, plot_aggregate = df, aggregate
    supplemental = read_jsonl(root/'simulation/supplemental_assessments.jsonl')
    if supplemental:
        extra_items = read_json(root/'initialization/supplemental_scale.json')['items']
        require(not set(levels)&{i['name'] for i in extra_items}, '两套测评的条目名称重复')
        extra_levels = {i['name']: sorted(map(int,i['score'])) for i in extra_items}
        extra_df, extra_aggregate = assessment_tables(supplemental,extra_levels,users,n)
        extra_tables = dict(supplemental_individual_scores=extra_df,supplemental_aggregate_by_item=extra_aggregate)
        plot_df = pd.concat([df,extra_df],ignore_index=True)
        plot_aggregate = pd.concat([aggregate,extra_aggregate],ignore_index=True)
        levels.update(extra_levels)
        specifications = specifications + extra_items
    labels = {i['name']:str(i.get('item_id') or i.get('source_field') or i['name']) for i in specifications}
    aliases = {}
    for item in specifications:
        for key in (item['name'],labels[item['name']]):
            require(key not in aliases or aliases[key]==item['name'], '绘图条目名称或ID冲突: '+key)
            aliases[key] = item['name']
    requested = plot_items or config.get('plot_items') or list(df.item_name.unique())[:3]
    require(set(requested)<=set(aliases), '未知绘图条目（请填写完整条目名或题目ID）: '+str(set(requested)-set(aliases)))
    items = list(dict.fromkeys(aliases[key] for key in requested))
    require(set(items)<=set(plot_df.item_name), '指定条目暂无已提交测评记录')
    file_ids = {item:re.sub(r'[^\w.-]+','_',labels[item]).strip('._') for item in items}
    require(all(file_ids.values()) and len(set(file_ids.values()))==len(items) and 'all_items' not in file_ids.values(), '绘图条目ID为空、文件名冲突或使用了保留ID all_items')
    actions = pd.DataFrame(read_jsonl(root / 'simulation/actions.jsonl'))
    inputs = read_jsonl(root / 'simulation/inputs.jsonl')
    exposures = read_jsonl(root / 'simulation/exposures.jsonl')
    relation_changes = read_jsonl(root / 'simulation/relations.jsonl')
    snapshots = sorted((root / 'snapshots').glob('[0-9]*'))
    completed = read_json(snapshots[-1] / 'state.json')['step']
    summary = dict(run_id=config.get('run_id') or root.name, n_users=len(users), n_assessment_targets=n, completed_steps=completed, requested_steps=config['n_steps'],
                   recommendation_exposures=len(exposures), recommendation_browsed=sum(r['browsed'] for r in exposures),
                   all_messages_browsed=sum(r['browsed'] for r in inputs), assessment_rows=len(df),
                   valid_assessments=int(df.score.notna().sum()), assessment_coverage=float(df.score.notna().mean()),
                   total_interactions=0, rejected_actions=0, follow_changes=len(relation_changes))
    by_step = []
    for step in range(1, completed + 1):
        row = {'step': step}
        for kind in ('like', 'comment', 'repost', 'post', 'reply', 'dm', 'follow', 'unfollow'):
            count = int(((actions.step == step) & (actions.action == kind) & (actions.status == 'executed')).sum()) if not actions.empty else 0
            row[kind] = count
            summary[kind] = summary.get(kind, 0) + count
        row['exposures'] = sum(r['step'] == step for r in exposures)
        row['browsed'] = sum(r['step'] == step and r['browsed'] for r in exposures)
        row['average_interactions_per_user'] = sum(row[k] for k in ('like', 'comment', 'repost', 'post', 'reply', 'dm', 'follow', 'unfollow')) / len(users)
        by_step.append(row)
    if not actions.empty:
        summary['total_interactions'] = int((actions.status == 'executed').sum())
        summary['rejected_actions'] = int((actions.status != 'executed').sum())
    summary['average_interactions_per_user'] = summary['total_interactions'] / len(users)
    overall, steps = pd.DataFrame([summary]), pd.DataFrame(by_step)
    metrics = root / 'metrics'
    metrics.mkdir(exist_ok=True)
    mapping = pd.DataFrame([dict(figure_prefix=file_ids[item],item_name=item,item_id=labels[item]) for item in items])
    tables = {'individual_scores': df, 'aggregate_by_item': aggregate, 'summary_overall': overall, 'activity_by_step': steps, 'plot_items': mapping, **extra_tables}
    for name, table in tables.items():
        table.to_csv(metrics / f'{name}.csv', index=False, encoding='utf-8-sig')
    figures = root / 'figures'
    figures.mkdir(exist_ok=True)
    # 优先使用系统中文字体，避免中文标签不可读。
    fonts = {f.name for f in font_manager.fontManager.ttflist}
    chinese = next((f for f in (
        'Noto Sans CJK SC', 'Noto Sans CJK JP', 'WenQuanYi Zen Hei',
        'Microsoft YaHei', 'SimHei', 'PingFang SC', 'Hiragino Sans GB',
        'Heiti SC', 'Heiti TC', 'STHeiti', 'Songti SC', 'SimSun', 'Arial Unicode MS',
    ) if f in fonts), None)
    if chinese:
        plt.rcParams['font.family'] = chinese
    plt.rcParams['axes.unicode_minus'] = False
    chosen_users = plot_users or config.get('plot_users') or [users[0]['user_id']]
    def finish(fig, ax, title, filename):
        ax.set(title=fill(title,36), xlabel='Step', ylabel='Original score')
        selected = levels[title] if title in levels else [v for name in items for v in levels[name]]
        ax.set_ylim(min(selected)-.2,max(selected)+.2)
        ax.set_xticks(sorted(plot_df[plot_df.item_name.isin([title] if title in levels else items)].step.unique()))
        ax.grid(alpha=.2)
        if filename=='all_items_mean':
            ax.legend(fontsize=8,loc='upper left',bbox_to_anchor=(1.02,1))
        else:ax.legend(fontsize=8)
        fig.tight_layout()
        for ext in ('png', 'pdf'):
            fig.savefig(figures / f'{filename}.{ext}', dpi=160)
        plt.close(fig)
    for idx, uid in enumerate(chosen_users):
        fig, ax = plt.subplots(figsize=(9, 5))
        for item in items:
            g = plot_df[(plot_df.user_id == uid) & (plot_df.item_name == item)].sort_values('step')
            ax.plot(g.step, g.score, marker='o', label=labels[item])
        finish(fig, ax, uid, f'user_{idx+1}')
    fig, ax = plt.subplots(figsize=(9, 5))
    for idx,item in enumerate(items):
        g = plot_aggregate[plot_aggregate.item_name==item].sort_values('step')
        ax.plot(g.step,g.mean_score,marker='o',label=labels[item],color=plt.get_cmap('tab20')(idx%20),linestyle=('-','--',':')[(idx//20)%3])
    finish(fig,ax,'Selected items: mean scores','all_items_mean')
    for item in items:
        g = plot_aggregate[plot_aggregate.item_name == item].sort_values('step')
        fig, ax = plt.subplots(figsize=(9, 5))
        ax.plot(g.step, g.mean_score, marker='o', label='Mean ± SD')
        ax.fill_between(g.step.to_numpy(dtype=float), (g.mean_score-g.std_score).to_numpy(dtype=float), (g.mean_score+g.std_score).to_numpy(dtype=float), alpha=.2)
        if len(g)==1 and g.std_score.notna().any():
            ax.errorbar(g.step,g.mean_score,yerr=g.std_score,fmt='none',capsize=4)
        finish(fig, ax, item, f'{file_ids[item]}_mean')
        fig, ax = plt.subplots(figsize=(9, 5))
        for uid in chosen_users:
            u = plot_df[(plot_df.user_id == uid) & (plot_df.item_name == item)].sort_values('step')
            ax.plot(u.step, u.score, marker='o', label=uid)
        finish(fig, ax, item, f'{file_ids[item]}_users')
        fig, ax = plt.subplots(figsize=(9, 5))
        bottom = [0.] * len(g)
        for score in levels[item]:
            values = g[f'proportion_{score}'].fillna(0).to_numpy()
            ax.bar([str(v) for v in g.step], values, bottom=bottom, label=str(score))
            bottom = [a+b for a, b in zip(bottom, values)]
        ax.set(title=fill(item,36), xlabel='Step', ylabel='Proportion among valid assessments', ylim=(0, 1))
        ax.legend()
        fig.tight_layout()
        fig.savefig(figures / f'{file_ids[item]}_distribution.png', dpi=160)
        plt.close(fig)
    print(f'Analysis saved: {metrics}', flush=True)
