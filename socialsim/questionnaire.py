"""Load independent assessment questions, never inferred from profile metrics."""
from .core import read_json, ScaleLoader, require

def question_scale(bank):
    items=[]
    for dim in bank['dynamic_dimensions']:
        for item in dim['items']:
            items.append(dict(name=item['id']+' '+item['text'],score=bank['scales'][dim['scale']],item_id=item['id'],dimension=dim['id'],timepoints=dim['timepoints']))
    for section in ('dynamic_single_items','baseline_only_items'):
        for item in bank[section]:
            items.append(dict(name=item['id']+' '+item['name'],score=item['score'],item_id=item['id'],dimension=item['id'],timepoints=item['timepoints']))
    return dict(demographic={},items=items,metadata=dict(source_name=bank['name'],validated_scale=False,measurement=bank['measurement'],scoring=bank['scoring']))


def load_question_bank(path):
    require(path, '请通过 assessment_scale_path 指定独立测评题库')
    bank=read_json(path)
    data=question_scale(bank) if 'dynamic_dimensions' in bank else dict(bank,demographic=bank.get('demographic',{}))
    scale=ScaleLoader.from_data(data)
    for item in scale.data['items']:
        points=item.get('timepoints',['T0','T1'])
        require(isinstance(points,list) and points and all(p in ('T0','T1') for p in points), '题目timepoints须为非空T0/T1列表')
    return scale
