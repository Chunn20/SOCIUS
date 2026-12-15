import json,tempfile
visit('home')
click('runs')
p.wait_for_selector('#runfiles')
initial={'users':{'user1':{'user_id':'user1','demographic':{},'initial_item_scores':{'Example':3},'profile':'QA synthetic only','role':'测试成员'}},'posts':{},'comments':{},'edges':[],'step':0}
assessment={'run_id':'qa','step':0,'user_id':'user1','item_name':'Example','score':3,'record_id':'0:assessments:0'}
config={'n_steps':1,'n_users':1,'seed':42}
with tempfile.TemporaryDirectory() as folder:
    run=Path(folder)/'synthetic'
    for path,obj in [('config.json',config),('initialization/scale.json',{'demographic':{},'items':[{'name':'Example','score':{str(i):str(i) for i in range(1,6)}}]}),('initialization/state.json',initial),('snapshots/000000/state.json',initial),('snapshots/000000/assessments.jsonl',assessment)]:
        f=run/path
        f.parent.mkdir(parents=True,exist_ok=True)
        f.write_text(json.dumps(obj))
    # The local Playwright build did not preserve folder hierarchy. Recreate
    # the FileList supplied by the folder picker, including all relative paths.
    p.locator('#runfiles').evaluate("""(input,files)=>{
        const data=new DataTransfer()
        for(const [path,text] of files){
            const f=new File([text],path.split('/').at(-1))
            Object.defineProperty(f,'webkitRelativePath',{value:path})
            data.items.add(f)
        }
        input.files=data.files
        input.dispatchEvent(new Event('change',{bubbles:true}))
    }""",[[str(f.relative_to(folder)),f.read_text()] for f in run.rglob('*') if f.is_file()])
    p.wait_for_function("!!document.querySelector('.source.imported') || document.body.innerText.includes('无法完成操作')")
    assert p.locator('.source.imported').count(),p.inner_text('dialog')
    p.wait_for_selector('.source.imported')
    assert 'QA synthetic only' in p.inner_text('.inspector')
    click('tab:score')
    assert 'Example' in p.inner_text('.inside')
    print('Imported synthetic directory passed')
    # Exercise the existing Python reader against only this temporary run.
    sys.path.insert(0,str(root.parent))
    from socialsim.platform import RunService
    service=RunService(root.parent,root/'web',results=folder)
    record=service.view(next(iter(service.records())))
    assert record['completedSteps']==0 and record['frames'][0]['assessments']==[assessment]
    print('RunService read temporary committed baseline')
frame={k:[] for k in 'posts comments inputs exposures actions memories relations messages'.split()}
r=dict(record,id='syntheticQA',status='running',label='QA fixture')
p.route('**/api/v1/runs',lambda route:route.fulfill(json=[dict(r,frames=[])]))
p.route('**/api/v1/runs/syntheticQA',lambda route:route.fulfill(json=r))
click('runs')
click('remote:0')
p.wait_for_selector('.source.remote')
click('follow')
r['frames'].append(dict(frame,state=dict(initial,step=1),step=1,assessments=[]))
r['status']='completed'
p.wait_for_function("document.querySelector('#timeline').value==='1'",timeout=8500)
click('time:0')
assert 't1' not in p.inner_text('.inside')
print('Mocked remote read, follow and seek passed')
click('runs')
click('fixture')
p.wait_for_selector('.source.demo')
p.reload()
p.wait_for_selector('.source.demo')
# One sibling has no baseline yet, another has advanced. Retain all columns.
from copy import deepcopy
siblings=[]
for idx,group in enumerate(['none','early','late']):
    x=deepcopy(r)
    x.update(id='qa_'+group,experimentId='qa_timing',groupId=group,status='running',completedSteps=0)
    x['frames']=x['frames'][:[1,2,0][idx]]
    siblings.append(x)
    p.route('**/api/v1/runs/'+x['id'],lambda route,request,x=x:route.fulfill(json=x))
p.route('**/api/v1/runs',lambda route:route.fulfill(json=[dict(x,frames=[]) for x in siblings]))
click('runs')
click('remote:1')
click('view:parallel')
assert p.locator('.parallel section').count()==3
assert p.locator('.parallel section>.empty').count()==2
click('follow')
for x in siblings:
    x['frames']=deepcopy(r['frames'])
    x['status']='completed'
p.wait_for_function("document.querySelectorAll('.parallel section>.empty').length===0", timeout=8500)
click('go:analysis')
assert '尚无快照' not in p.inner_text('.paper')
print('Asynchronous groups and late baseline passed')
click('go:studio')
click('runs')
click('fixture')

