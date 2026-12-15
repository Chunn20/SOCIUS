from pathlib import Path
import hashlib
import json

import numpy as np
import pandas as pd
from scipy.stats import t

from ..core import read_json, require, write_json
from .pipeline import analyze
from .plots import plot_comparison


def experiment_group(config):
    direct=config.get('enable_agent_interaction',True)
    relation=config.get('enable_relation_updates',True)
    randomized=config.get('network_initialization','original')=='randomized'
    if not direct and not relation and not randomized: return 'no_interaction'
    if direct and relation and randomized: return 'randomized_network'
    if direct and relation and not randomized: return 'full'
    return 'mixed_controls'


class ExperimentComparator:
    def compare(self,runs,config,output,manifest=None):
        output=Path(output)
        for root in runs:
            root=Path(root).resolve()
            require(output.resolve()!=root and all(not output.resolve().is_relative_to(root/name) for name in ('initialization','snapshots','simulation','metrics','figures')), '比较结果不能覆盖原始模拟数据')
        output.mkdir(parents=True,exist_ok=True)
        records,provenance=[],[]
        manifests={r['run_id']:r for r in read_json(manifest)} if manifest else {}
        signatures=set()
        for root in runs:
            data,tables,folder=analyze(root,config)
            signatures.add(hashlib.sha256(json.dumps(data.scale['items'],ensure_ascii=False,sort_keys=True).encode()).hexdigest())
            meta=manifests.get(data.run_id,{})
            group=meta.get('experiment_group',experiment_group(data.config))
            # 按相同用户池/seed/最终测评时间配对；不把Agent当作独立实验。
            seed=meta.get('seed',data.config['seed'])
            pool=meta.get('initialization_id',data.pool_id)
            end=int(tables['intercommunity_metrics'].step.max())
            provenance.append(dict(run_id=data.run_id,experiment_group=group,seed=seed,pool_id=pool,final_step=end,analysis_dir=str(folder),recommendation=data.config.get('recommendation'),
                assessment_model=data.config.get('assessment_model') or data.config.get('simulation_model'),
                simulation_model=data.config.get('simulation_model'),memory_interval=data.config.get('memory_interval'),
                eval_interval=data.config.get('eval_interval'),network_seed=data.config.get('network_seed'),
                enable_agent_interaction=data.config.get('enable_agent_interaction',True),enable_relation_updates=data.config.get('enable_relation_updates',True)))
            def add(item,metric,value):
                records.append(dict(run_id=data.run_id,experiment_group=group,seed=seed,pool_id=pool,final_step=end,item_name=item,metric=metric,value=value))
            inter=tables['intercommunity_metrics']
            for _,r in inter[inter.step==end].iterrows():
                for metric in ('between_variance','within_variance','variance_ratio','delta_between_variance','delta_within_variance','delta_variance_ratio','delta_extreme_ratio'):
                    add(r.item_name,metric,r[metric])
            attitude=tables['community_attitudes']
            for item,g in attitude[(attitude.step==end)&(attitude.community_id!='unassigned')].groupby('item_name'):
                valid=g[g.n_valid>0]
                add(item,'delta_community_variance',np.average(valid.delta_variance,weights=valid.n_valid) if len(valid) else np.nan)
            for table,field,category in [('social_comparison','mean_comparison_exposure','comparison_type'),('social_support','mean_support_exposure','support_type')]:
                frame=tables[table]
                if field not in frame: continue
                for (item,kind),g in frame.groupby(['item_name',category]):
                    valid=g[(g.n_users>0)&g[field].notna()]
                    add(item,field+':'+kind,np.average(valid[field],weights=valid.n_users) if len(valid) else np.nan)
            distances=tables['opinion_convergence']
            for _,r in distances[(distances.step==end)&(distances.pair_type=='high_interaction')].iterrows():
                add(r.item_name,'interacting_distance_change',r.delta_distance)
            content=tables['community_content']
            for category,g in content[(content.dimension=='emotion')&(content.content_source=='viewed')].groupby('category'):
                g=g[g.step==g.step.max()]
                add('__content__','viewed_emotion:'+category,g['count'].sum()/g.n_events.sum() if g.n_events.sum() else np.nan)
        require(len(signatures)<=1,'跨量表实验不能合并；请分别比较')
        raw=pd.DataFrame(records)
        require(not raw.empty,'没有可比较的结果')
        units=raw.groupby(['experiment_group','seed','pool_id','final_step','item_name','metric'],dropna=False).value.mean().reset_index()
        result=[]
        for key,g in units.groupby(['experiment_group','final_step','item_name','metric']):
            values=g.value.dropna();n=len(values);std=values.std()
            half=float(t.ppf(.975,n-1)*std/np.sqrt(n)) if n>1 else np.nan
            result.append(dict(experiment_group=key[0],final_step=key[1],item_name=key[2],metric=key[3],n_runs=n,
                               mean=values.mean(),std=std,ci_lower=values.mean()-half,ci_upper=values.mean()+half,
                               n_raw_runs=raw[(raw.experiment_group==key[0])&(raw.final_step==key[1])&(raw.item_name==key[2])&(raw.metric==key[3])].run_id.nunique()))
        result=pd.DataFrame(result)
        pairs=[]
        for (seed,pool,end,item,metric),g in units.groupby(['seed','pool_id','final_step','item_name','metric']):
            baseline=g[g.experiment_group=='full'].value
            if baseline.empty:continue
            for _,row in g[g.experiment_group!='full'].iterrows():
                pairs.append(dict(seed=seed,pool_id=pool,final_step=end,item_name=item,metric=metric,experiment_group=row.experiment_group,delta_vs_full=row.value-baseline.iloc[0]))
        for name,frame in [('experiment_comparison',result),('run_metrics',raw),('independent_units',units),('paired_comparison',pd.DataFrame(pairs,columns=['seed','pool_id','final_step','item_name','metric','experiment_group','delta_vs_full'])),('run_manifest',pd.DataFrame(provenance))]:
            frame.to_csv(output/f'{name}.csv',index=False,encoding='utf-8-sig')
        write_json(output/'config.json',config)
        plot_comparison(output,result,config['plot_items'] or config['focus_items'])
        print(f'Experiment comparison: {output}',flush=True)
        return result
