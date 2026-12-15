import argparse
from pathlib import Path

from ..core import read_json,require

DEFAULTS=Path(__file__).resolve().parents[2]/'configs/community.json'


def parser():
    p=argparse.ArgumentParser(description='Offline community analysis and controlled experiment comparison')
    p.add_argument('command',choices=['analyze','compare'])
    p.add_argument('--config');p.add_argument('--run-dir');p.add_argument('--runs-dir');p.add_argument('--runs',nargs='+')
    p.add_argument('--output-dir');p.add_argument('--manifest')
    defaults=read_json(DEFAULTS)
    for key,value in defaults.items():
        arg='--'+key.replace('_','-')
        if key in ('interaction_weights',):continue
        if isinstance(value,list):p.add_argument(arg,nargs='+')
        elif type(value) is int:p.add_argument(arg,type=int)
        elif type(value) is float:p.add_argument(arg,type=float)
        elif key=='end_step':p.add_argument(arg,type=int)
        else:p.add_argument(arg)
    return p


def main():
    args=parser().parse_args()
    c=read_json(DEFAULTS)
    if args.config:
        override=read_json(args.config);require(set(override)<=set(c),'圈层配置含未知字段');c.update(override)
    for key,value in vars(args).items():
        if key in c and value is not None:c[key]=value
    require(c['community_mode'] in {'fixed','dynamic'},'community_mode 非法')
    require(c['network_type'] in {'relation','interaction','combined'},'network_type 非法')
    require(c['algorithm'] in {'leiden','louvain'},'algorithm 非法')
    for key in ('community_interval','interaction_window','content_window','min_community_size','max_pairs','max_plot_nodes'):
        require(type(c[key]) is int and c[key]>0,key+' 必须为正整数')
    require(c['community_reference_step']>=0 and c['start_step']>=0,'时间步必须非负')
    require(c['end_step'] is None or c['end_step']>=c['start_step'],'时间范围非法')
    require(c['alpha']>=0 and c['beta']>=0 and c['resolution']>0,'权重/resolution非法')
    require(0<=c['jaccard_threshold']<=1,'Jaccard阈值非法')
    require(set(c['interaction_weights'])<={'like','comment','reply','dm','repost'},'直接互动类型非法')
    require(all(v>=0 for v in c['interaction_weights'].values()),'互动权重必须非负')
    if args.command=='analyze':
        require(args.run_dir,'analyze 需要 --run-dir')
        from .pipeline import analyze
        analyze(args.run_dir,c,args.output_dir)
    else:
        runs=args.runs or ([str(p) for p in sorted(Path(args.runs_dir).iterdir()) if (p/'initialization/state.json').exists() and (p/'snapshots').exists()] if args.runs_dir else [])
        require(runs and args.output_dir,'compare 需要 --runs 或 --runs-dir，以及 --output-dir')
        from .comparison import ExperimentComparator
        ExperimentComparator().compare(runs,c,args.output_dir,args.manifest)


if __name__=='__main__':
    try:main()
    except (ValueError,OSError) as exc:raise SystemExit(str(exc)) from None
