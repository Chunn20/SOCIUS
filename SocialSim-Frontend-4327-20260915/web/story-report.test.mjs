import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStoryMarkdown,buildStoryHTML,buildTalkTrack} from './story-report.js';
import {runStory} from './story-engine.js';

function fixture() {
  const population=[
    {id:'p01',name:'林晓',group:'low',groupLabel:'资源较少组'},
    {id:'p06',name:'陈屿',group:'mid',groupLabel:'资源中等组'},
    {id:'p38',name:'许宁',group:'high',groupLabel:'资源较多组'}
  ];
  return {version:'test-1',runId:'story-fixture',title:'已存日志演示',params:{seed:9,recommendation:.6,humanSlots:1,interventionDay:6},
    population,representativeIds:population.map(person=>person.id),events:[{day:2,title:'一条虚构消息',content:'情境内容',channel:'社区',kind:'pressure'}],
    scenarios:[['baseline','常规信息服务',-1],['ai','AI信息支持',0],['collab','人智协同支持',1]].map(([id,name,direction])=>({
      id,name,summary:{meanControl:999,meanEmotion:999,lowControlCount:999,totalServed:999,uniqueServed:999},
      frames:Array.from({length:15},(_,day)=>({day,meanControl:999,meanEmotion:999,lowControlCount:999,
        helpCount:day?2:0,servedCount:day&&id!=='baseline'?1:0,humanServedCount:day&&id==='collab'?1:0,waitingCount:day?1:0,
        agents:population.map((person,index)=>({id:person.id,control:50+index*5+Math.max(0,day-5)*direction,emotion:30-direction*Math.max(0,day-5),
          memory:day,action:'查看可用资源',appraisal:'先核对来源再作判断',exposure:{title:'保存的消息标题',channel:'社区',valence:-1},
          peer:{id:'peer',name:'同伴',text:'一起核查信息',impact:.2},
          support:{kind:day&&index===0&&id!=='baseline'?(id==='collab'?'human':'ai'):'none',text:'保存的支持文字',effect:direction},
          delta:{control:day>5?direction:0,emotion:day>5?-direction:0}}))
      }))
    }))};
}

test('ten-section exports recompute frames and preserve the input',()=>{
  const snapshot=fixture(),original=JSON.stringify(snapshot);
  const md=buildStoryMarkdown(snapshot),html=buildStoryHTML(snapshot);
  assert.equal(JSON.stringify(snapshot),original);
  assert.equal((md.match(/^## \d+\./gm)||[]).length,10);
  assert.equal((html.match(/<section>/g)||[]).length,10);
  assert.ok(md.includes('人智协同支持具有最高的平均掌控感评分 64 分'));
  assert.ok(md.includes('第 6 个虚构日达到1分的演示阈值'));
  assert.ok(!md.includes('999'));
  assert.ok(md.includes('调查比例没有用于校准'));
  assert.ok(md.includes('不是实时') || md.includes('没有实时调用远程大模型'));
  assert.ok(md.includes('https://www.rmlt.com.cn/2026/0430/750016.shtml'));
});

test('no prewritten winner: changed frames reverse ranking, and equal frames tie',()=>{
  const reversed=fixture();
  reversed.scenarios[0].frames.at(-1).agents.forEach(agent=>agent.control=90);
  assert.ok(buildStoryMarkdown(reversed).includes('常规信息服务具有最高的平均掌控感评分 90 分'));
  const tied=fixture();
  tied.scenarios.forEach(scenario=>scenario.frames.forEach(frame=>frame.agents.forEach(agent=>agent.control=50)));
  const md=buildStoryMarkdown(tied);
  assert.ok(md.includes('常规信息服务、AI信息支持、人智协同支持并列'));
  assert.ok(md.includes('尚未达到1分的演示阈值'));
});

test('missing last values or different last dates prevent ranking and never become zero',()=>{
  const snapshot=fixture();snapshot.scenarios[2].frames.at(-1).agents[0].control=null;
  let md=buildStoryMarkdown(snapshot);
  assert.ok(md.includes('末日、人物记录或评分未齐，暂不排列方案'));
  assert.ok(md.includes('未提供'));
  assert.ok(!md.includes('人智协同支持具有最高'));
  const different=fixture();different.scenarios[0].frames.pop();
  assert.ok(buildStoryMarkdown(different).includes('暂不排列方案'));
  const empty=buildStoryMarkdown({});
  assert.equal((empty.match(/^## \d+\./gm)||[]).length,10);
  assert.ok(!/NaN|undefined/.test(empty));
});

test('all snapshot strings are escaped in HTML and support text comes from saved logs',()=>{
  const snapshot=fixture();snapshot.title='<script>bad()</script>';
  snapshot.population[0].name='<img src=x onerror=bad()>';
  snapshot.scenarios[2].frames[6].agents[0].appraisal='<script>saved()</script>';
  snapshot.scenarios[2].frames[6].agents[0].support.text='日六人工回应原句';
  const html=buildStoryHTML(snapshot);
  assert.ok(!/<script>|<img src=x/.test(html));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('日六人工回应原句'));
  assert.ok(html.includes('合成人物'));
});

test('service totals count response person-times, unique receivers and terminal queues separately',()=>{
  const md=buildStoryMarkdown(fixture());
  assert.ok(md.includes('| 人智协同支持 | 14 | 1 | 1 |'));
  assert.ok(md.includes('等待人数是日末队列存量'));
  assert.ok(md.includes('AI错误建议也可能被计为一次回应'));
});

test('talk track has six saved-log acts, speaks score directions correctly and supports empty snapshots',()=>{
  const snapshot=fixture(),track=buildTalkTrack(snapshot);
  assert.deepEqual(track.map(act=>act.day),[0,2,4,6,9,14]);
  assert.ok(track.every(act=>act.title&&act.text));
  const full=track.map(act=>act.text).join('');
  assert.ok(full.includes('保存的消息标题'));
  assert.ok(full.includes('一起核查信息'));
  assert.ok(full.includes('压力分数越高则表示压力越大'));
  assert.ok(full.includes('没有实时远程大模型聊天'));
  assert.ok(full.includes('人智协同支持具有最高'));
  assert.ok(!/NaN|undefined/.test(buildTalkTrack({}).map(act=>act.text).join('')));
});

test('real story engine exports agree with the saved 60-person, 14-day execution',()=>{
  const snapshot=runStory();
  assert.equal(snapshot.population.length,60);
  assert.ok(snapshot.scenarios.every(scenario=>scenario.frames.length===15));
  assert.ok(snapshot.provenance.scales.emotion.includes('压力'));
  const md=buildStoryMarkdown(snapshot),talk=buildTalkTrack(snapshot);
  const computed=snapshot.scenarios.map(scenario=>({name:scenario.name,
    mean:scenario.frames.at(-1).agents.reduce((sum,agent)=>sum+agent.control,0)/60}));
  const maximum=Math.max(...computed.map(item=>item.mean));
  const winner=computed.find(item=>Math.abs(item.mean-maximum)<1e-7);
  assert.ok(md.includes(`${winner.name}具有最高的平均掌控感评分`));
  for(const scenario of snapshot.scenarios){
    const total=scenario.frames.reduce((sum,frame)=>sum+frame.servedCount,0);
    const unique=new Set(scenario.frames.flatMap(frame=>frame.agents.filter(agent=>['human','ai','ai-misleading'].includes(agent.support.kind)).map(agent=>agent.id))).size;
    assert.ok(md.includes(`| ${scenario.name} | ${total} | ${unique} | ${scenario.frames.at(-1).waitingCount} |`));
  }
  const representative=snapshot.population.find(person=>person.id===snapshot.representativeIds[0]);
  const log=snapshot.scenarios.find(scenario=>scenario.id==='collab').frames[2].agents.find(agent=>agent.id===representative.id);
  assert.ok(talk.find(act=>act.day===2).text.includes(log.exposure.title));
  assert.ok(talk.find(act=>act.day===2).text.includes(`压力为 ${new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1}).format(log.emotion)} 分`));
  const divergence=snapshot.scenarios[0].frames.find(frame=>{
    const means=snapshot.scenarios.map(scenario=>scenario.frames[frame.day].agents.reduce((sum,agent)=>sum+agent.control,0)/60);
    return Math.max(...means)-Math.min(...means)>=1-1e-7;
  });
  if(divergence)assert.ok(md.includes(`第 ${divergence.day} 个虚构日达到1分的演示阈值`));
  const speechLength=talk.reduce((sum,act)=>sum+act.text.length,0);
  assert.ok(speechLength>=550&&speechLength<=850,`Talk track length: ${speechLength}`);
});
