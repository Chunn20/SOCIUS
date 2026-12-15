from pathlib import Path
import importlib.metadata
import sys

import pandas as pd

from ..core import write_json, write_jsonl, require
from .data import RunData
from .network import memberships
from .attitude import attitude_tables
from .content import content_tables
from .theory import theory_tables
from .plots import plot_analysis


def analyze(run_dir, config, output=None):
    data = RunData(run_dir)
    require(config['community_reference_step'] <= data.last_step,'圈层参考步超出已完成模拟')
    require(set(config['focus_items']+config['plot_items'])<=set(data.items),'指定条目不在量表中')
    output = Path(output) if output else data.root/'community_analysis'/config['community_mode']
    forbidden = [data.root, data.root/'initialization',data.root/'snapshots',data.root/'simulation',data.root/'metrics',data.root/'figures']
    require(output.resolve()!=data.root.resolve() and all(not output.resolve().is_relative_to(p.resolve()) for p in forbidden[1:]),'输出不能覆盖原始模拟数据')
    output.mkdir(parents=True,exist_ok=True)
    (output/'tables').mkdir(exist_ok=True)
    interactions = data.interactions(config['interaction_weights'])
    member_rows,structure,alignment,migrations,graphs=memberships(data,config,interactions)
    tables=attitude_tables(data,config,member_rows)
    events,content,user_exposure=content_tables(data,config,member_rows)
    tables.update(community_membership=pd.DataFrame(member_rows),community_structure=pd.DataFrame(structure),
                  community_content=content,user_exposures=user_exposure,community_migrations=pd.DataFrame(migrations),direct_interactions=pd.DataFrame(interactions))
    tables.update(theory_tables(data,config,member_rows,events,tables['user_attitude_trajectories'],interactions))
    schemas = {
        'community_migrations':['step','user_id','previous_community','community_id'],
        'direct_interactions':['event_id','step','sender','receiver','action','weight'],
        'social_comparison':['step','community_id','item_name','comparison_type','n_users','mean_upward_exposure','mean_comparison_exposure','mean_score_change','association','reason'],
        'social_support':['step','community_id','item_name','support_type','n_users','mean_support_exposure','mean_score_change','association','reason'],
        'exposure_strata':['step','community_id','item_name','dimension','category','stratum','n_users','mean_exposure','mean_score_change'],
        'community_associations':['step','item_name','dimension','category','n_communities','association','reason'],
        'opinion_pairs':['step','item_name','pair_type','user_a','user_b','distance','baseline_distance','delta_distance','interaction_weight'],
    }
    for name, columns in schemas.items():
        if tables[name].empty:
            tables[name] = tables[name].reindex(columns=columns)
    for name,frame in tables.items():
        frame=frame.copy()
        frame.insert(0,'run_id',data.run_id)
        frame.to_csv(output/'tables'/f'{name}.csv',index=False,encoding='utf-8-sig')
    write_jsonl(output/'tables/community_alignment.jsonl',[dict(r,run_id=data.run_id) for r in alignment])
    # pandas负责把NaN转换成JSON null。
    frame=tables['user_attitude_trajectories'].assign(run_id=data.run_id)
    frame.to_json(output/'tables/user_attitude_trajectories.jsonl',orient='records',lines=True,force_ascii=False)
    write_jsonl(output/'tables/content_events.jsonl',[dict(r,run_id=data.run_id) for r in events])
    write_json(output/'config.json',config)
    missing = {dim:sum(not r.get(dim) for r in events if r['content_source']=='viewed') for dim in ('topic','emotion','comparison_type','support_type')}
    summary=dict(run_id=data.run_id,community_mode=config['community_mode'],last_completed_step=data.last_step,
        reference_step=config['community_reference_step'],baseline_assessment_step=int(tables['user_attitude_trajectories'].step.min()),
        pool_id=data.pool_id,scale_id=data.config.get('scale_sha256'),n_users=len(data.users),missing_viewed_labels=missing,
        warnings=['社区结构指标不等于稳定性或理论验证。','相关性不能区分同质性选择和社会影响。','未知语义标签不视为无支持；实际曝光比例需窗口内完整标注，否则为空；另报有标签样本比例及覆盖率。',
                  '动态社区均值受成员变化影响；请结合平衡面板、迁移与匹配质量。'],
        classification='saved_labels_and_optional_external_cache_only',edge_symmetrization='sum(w_ij,w_ji)',
        python=sys.version,versions={name:importlib.metadata.version(name) for name in ('pandas','numpy','igraph','leidenalg','matplotlib','scipy')},
        sources=[str(p) for p in data.commits.values()])
    write_json(output/'summary.json',summary)
    plot_analysis(output,data,config,tables,graphs,member_rows)
    print(f'Community analysis: {output}',flush=True)
    return data,tables,output
