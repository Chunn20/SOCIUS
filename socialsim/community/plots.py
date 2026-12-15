import math
import random
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
import pandas as pd


def configure_fonts():
    fonts = {f.name for f in font_manager.fontManager.ttflist}
    for name in ('Noto Sans CJK JP','Noto Sans CJK SC','WenQuanYi Zen Hei','PingFang SC','Hiragino Sans GB','Arial Unicode MS','Heiti TC'):
        if name in fonts:
            plt.rcParams['font.family'] = name
            break
    plt.rcParams['axes.unicode_minus'] = False


def save(fig, path):
    fig.tight_layout()
    for ext in ('png','pdf'):
        fig.savefig(str(path)+'.'+ext,dpi=160,bbox_inches='tight')
    plt.close(fig)


def plot_analysis(root,data,config,tables,graphs,memberships):
    configure_fonts()
    folder = Path(root)/'figures'; folder.mkdir(exist_ok=True)
    step = min(graphs)
    graph = graphs[step]
    if graph.vcount()>config['max_plot_nodes']:
        indices = sorted(random.Random(config['seed']).sample(range(graph.vcount()),config['max_plot_nodes']))
        graph = graph.induced_subgraph(indices)
    from .attitude import membership_at
    assignment = membership_at(memberships,step)
    labels = sorted(set(assignment.values()))
    colors = {cid:plt.get_cmap('tab20')(i%20) for i,cid in enumerate(labels)}
    layout = graph.layout_fruchterman_reingold(seed=[[math.cos(i),math.sin(i)] for i in range(graph.vcount())]) if graph.vcount() else []
    fig,ax = plt.subplots(figsize=(8,6))
    for edge in graph.es:
        x,y=layout[edge.source],layout[edge.target]
        ax.plot([x[0],y[0]],[x[1],y[1]],color='gray',alpha=.25,lw=.6)
    for cid in labels:
        ids=[i for i,v in enumerate(graph.vs) if assignment.get(v['name'])==cid]
        if ids:
            ax.scatter([layout[i][0] for i in ids],[layout[i][1] for i in ids],s=25,color=colors[cid],label=cid)
    ax.set_title(f'{data.run_id}: {config["community_mode"]}, step={step}')
    ax.axis('off');ax.legend(fontsize=7)
    save(fig,folder/'community_network')
    items = config['plot_items'] or config['focus_items'] or data.items[:3]
    all_attitudes=tables['community_attitudes']
    for index,item in enumerate(items):
        frame=all_attitudes[(all_attitudes.item_name==item)&(all_attitudes.community_id!='unassigned')]
        if config['community_ids']:
            frame=frame[frame.community_id.isin(config['community_ids'])]
        for field,filename,ylabel in [('mean','community_attitude_trends','Original score'),('within_variance','within_community_variance','Population variance')]:
            fig,ax=plt.subplots(figsize=(9,5))
            for cid,g in frame.groupby('community_id'):
                ax.plot(g.step,g[field],marker='o',label=cid)
            ax.set(title=item,xlabel='Step',ylabel=ylabel)
            if field=='mean':
                spec=next(i for i in data.scale['items'] if i['name']==item)
                keys=sorted(spec['score'],key=int)
                ax.set_ylim(int(keys[0])-.2,int(keys[-1])+.2)
                ax.set_title(item+'\n'+keys[0]+': '+spec['score'][keys[0]]+'; '+keys[-1]+': '+spec['score'][keys[-1]],fontsize=9)
            if not frame.empty: ax.legend()
            ax.grid(alpha=.2);save(fig,folder/f'{filename}_{index+1}')
        g=tables['intercommunity_metrics'];g=g[g.item_name==item]
        fig,axes=plt.subplots(3,1,figsize=(8,8),sharex=True)
        for ax,field in zip(axes,['between_variance','within_variance','variance_ratio']):
            ax.plot(g.step,g[field],marker='o');ax.set_ylabel(field);ax.grid(alpha=.2)
        axes[0].set_title(item);axes[-1].set_xlabel('Step');save(fig,folder/f'between_community_variance_{index+1}')
    content=tables['community_content']
    if not content.empty:
        for dimension in ('topic','emotion','comparison_type','support_type'):
            g=content[(content.dimension==dimension)&(content.content_source=='viewed')]
            fig,ax=plt.subplots(figsize=(10,5))
            if not g.empty:
                g=g[g.step==g.step.max()]
                g.pivot_table(index='community_id',columns='category',values='proportion',aggfunc='sum').plot.bar(stacked=True,ax=ax)
            ax.set(title=dimension+' (viewed)',ylabel='Event proportion');save(fig,folder/f'community_content_distribution_{dimension}')


def plot_comparison(folder,frame,items=None):
    configure_fonts()
    if frame.empty: return
    items = items or [v for v in frame.item_name.unique() if v!='__content__'][:3]
    selected = frame[frame.item_name.isin(items) & frame.metric.isin(['within_variance','delta_between_variance','variance_ratio','delta_extreme_ratio','interacting_distance_change'])]
    for index,((item,metric),g) in enumerate(selected.groupby(['item_name','metric'])):
        fig,ax=plt.subplots(figsize=(9,5))
        ax.bar(g.experiment_group,g['mean'],yerr=g['std'].fillna(0),capsize=4)
        ax.set(title=f'{item}: {metric}',ylabel=metric)
        ax.tick_params(axis='x',rotation=20)
        save(fig,Path(folder)/f'experiment_comparison_{index+1}')
