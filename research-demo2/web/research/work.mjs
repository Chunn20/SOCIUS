import {btn,ib,tabs,icon,logo,source,e,download,pages,empty,dot} from './ui.mjs'
import {csv} from '../socialsim/ui.mjs'
import {store,create,methods,samples,pilot,parseDataset,report} from './projects.mjs'
import {at,stats,measures,validate} from './frames.mjs'
import {analysis,evidence,noRun} from './analysis.mjs'
import {groupLabel} from './studio.mjs'
export {store}
const navs=Object.entries(pages)
const action=(page,label='继续',cls='btn primary')=>btn('go:'+page,label,'arrow',cls)
const field=(label,name,v,area=false,place='')=>`<label class="field">${label}${area?`<textarea data-field="${name}" placeholder="${place}" rows="3">${e(v)}</textarea>`:`<input data-field="${name}" placeholder="${place}" value="${e(v)}">`}</label>`
const date=d=>new Date(d).toLocaleDateString('zh-CN',{month:'short',day:'numeric',year:'numeric'})
function brand(){
 // Original editorial graphic, representing a field of voices, not observations.
 let lines='',dots=''
 for(let i=0;i<46;i++){
   let d=''
   for(let j=0;j<91;j++){
     const u=i/45,t=j/90,z=t*5.6+u*3.6
     const x=53+672*t+68*Math.cos(z+2)-100*u*Math.sin(t*6)
     const y=280+190*Math.cos(t*5.9+1.5+u)+120*Math.sin(z*1.6)*Math.sin(u*3.14)+180*(u-.5)
     d+=(j?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)
     if((i*29+j*7)%61===0)dots+=`<circle cx="${x}" cy="${y}" r="${1.4+i%4}" fill="${i%2?'#c1e9dd':'white'}"/>`
   }
   lines+=`<path d="${d}" stroke="${i%4===0?'#c6dadc':'#8fa7aa'}" stroke-opacity="${.24+.36*i/46}" stroke-width=".85" fill="none"/>`
 }
 return `<div class="brand"><header class="spread">${logo}<div class="row gap"><a href="index.html">旧版平台</a>${action('home','进入工作台')}</div></header>
 <main><div class="heroCopy"><div class="eyebrow">QINGJING　/　RESEARCH　2.0</div><h1>青境<span>Research</span></h1>
 <h2>数字社会研究工作空间</h2><p>AI-powered Social Research Workspace</p>
 <div class="row gap">${action('home','进入工作台')}${btn('example','探索江西案例','studio','btn')}</div></div>
 <svg class="wave" viewBox="-40 -40 870 700" aria-hidden="true">${lines}${dots}</svg></main>
 <footer class="spread"><span>数字平台与在线社区研究</span><span>${methods.join('　　 / 　　')}</span></footer></div>`
}
function home(s,p){
 return `<div class="welcome"><div class="eyebrow">Research workspace</div><h1>今天想研究什么？</h1>
 <div class="prompt"><textarea rows="2" id="idea" placeholder="从一个研究问题开始，例如，通报时机会改变社区讨论吗？">${e(s.idea)}</textarea><div class="spread"><small>${icon('book')}　保存在此浏览器</small>${btn('new','创建研究项目','plus','btn primary')}</div></div></div>
 <div class="spread"><h2>当前研究</h2>${btn('edit','编辑项目','edit','link')}</div>
 <section class="current"><div class="grow"><div class="row wrap">${s.runs.length?source(s.runs[0].mode):'<small>本地项目</small>'}<small class="cut">${e(p.platform)}</small></div><h2>${e(p.title)}</h2><p>${e(p.question||'尚未填写研究问题')}</p>
 <div class="row gap wrap">${s.runs.length?btn('go:studio','打开模拟控制室','studio','btn primary'):action('questions','探索问题')}${action('design','研究设计','link')}</div></div>
 <div class="methodList"><h4>研究方法</h4>${methods.map((name,i)=>`<button class="row" data-do="method:${i}">${icon(['book','list','data','design','network'][i])}${name}<span class="grow"></span>${p.methods.includes(name)?icon('check'):icon('plus')}</button>`).join('')}</div></section>
 ${p.attachedRun?`<div class="spread line"><small class="cut">关联运行　${e(p.runIds.join(' / '))}</small>${btn('runs',s.runs.length?'切换记录':'重新打开记录','folder','link')}</div>`:''}
 <div class="workflow">${navs.slice(1).map(([a,[l,i]],idx)=>`<button data-do="go:${a}"><small>0${idx+1}</small>${icon(i)}${l}</button>`).join('')}</div>
 <div class="spread section"><h2>最近项目</h2>${btn('runs','已有实验','layers','link')}</div>
 ${store.list().map(pr=>`<button class="row recent" data-do="project:${pr.id}">${icon('folder')}<b class="cut grow">${e(pr.title)}</b><small>${pr.methods.length} 种方法</small><small>${date(pr.updated)}</small>${icon('arrow')}</button>`).join('')}`
}
function questions(p){
 return `<div class="spread"><h1>研究问题探索</h1>${action('design','研究设计')}</div>
 <section class="section stack">${field('当前研究问题','question',p.question,true,'你希望解释哪种现象？')}
 ${field('理论框架','framework',p.framework,true,'核心概念、机制与可检验的预期')}
 <div class="spread"><h3>备选问题</h3>${btn('addQuestion','新增问题','plus')}</div>
 ${p.questions.map((q,i)=>`<div class="spread candidate"><p>${e(q)}</p><div class="row">${ib('changeQuestion:'+i,'编辑候选问题','edit')}${btn('choose:'+i,p.question===q?'当前问题':'设为主问题',p.question===q?'check':'arrow','link')}</div></div>`).join('')||empty('可新增候选问题，或打开研究助手获取预设线索。')}</section>`
}
const stages=['问题与方法','对象与环境','实验条件','测量与复核']
function design(s,p){
 let stage=s.stage||0
 const c=s.draftConfig||p.config
 const main=[
 `${field('研究问题','question',p.question,true)}<h3>选择研究方法 · 可多选</h3><div>${methods.map((m,i)=>`<label class="row choice"><input type="checkbox" data-method="${i}" ${p.methods.includes(m)?'checked':''}><b>${m}</b><span class="grow"></span><small>${['访谈提纲预测试','问卷材料预测试','数据导入与描述统计','设计原型 · 暂无招募与随机分派','逐步快照与实验比较'][i]}</small></label>`).join('')}</div>`,
 `${field('研究对象与抽样','sample',p.sample,true)}${field('平台环境与互动规则','platform',p.platform,true)}${field('数据来源与使用限制','sources',p.sources,true)}`,
 `${field('实验条件与干预方式（设计笔记）','conditions',p.conditions,true)}${p.example?`<h3>江西合成回放参数</h3><div class="numbers">${[['n','模拟人数'],['steps','总步数'],['early','早期发布步'],['late','晚期发布步']].map(([k,l])=>`<label class="field">${l}<input type="number" data-config="${k}" value="${e(c[k])}"></label>`).join('')}</div>
 <details><summary>高级参数</summary><label class="field">规则种子<input data-config="seed" type="number" value="${e(c.seed)}"></label></details><small>参数单独应用到本地合成快照。文本笔记不会改变规则或后端运行。</small>${btn('applyConfig','更新合成回放','check','btn primary')}`:`<small>在线实验为设计原型。真实模拟参数和付费提交保留在原版平台。</small>${btn('legacy','打开原版配置','up')}`}`,
 `${field('主指标、测量时点与对照口径','measure',p.measure,true)}${field('研究者笔记','notes',p.notes,true)}<p class="muted">${p.example?'合成示例在 t0、发布前后及末期记录独立测评示意值。':'研究设计保存为本地草稿，不向模型发送材料。'}</p>
 <div class="row wrap">${action('pilot','预测试材料')}${action('studio','模拟控制室','btn')}${action('data','导入数据','btn')}</div>`][stage]
 return `<h1>研究设计</h1><div class="stages">${stages.map((x,i)=>btn('stage:'+i,'0'+(i+1)+'　'+x,'',stage===i?'on':'')).join('')}</div>
 <div class="designGrid"><div class="stack">${main}<div class="spread">${stage?btn('stage:'+(stage-1),'上一步','back'):'<span></span>'}${stage<3?btn('stage:'+(stage+1),'下一步','arrow','btn primary'):''}</div></div>
 <aside class="summary"><h3>设计摘要</h3>${[['主问题',p.question],['方法',p.methods.join(' · ')],['对象',p.sample],['环境',p.platform],['条件',p.conditions],['指标',p.measure]].map(([k,v])=>`<small>${k}</small><p data-summary="${k}">${e(v||'待定义')}</p>`).join('')}${p.example?`<small id="presetLabel">合成预设 · ${s.draftConfig?"尚未应用":p.attachedRun?"未载入":"已应用"}</small><p id="planned">${e(c.n)} 人 × ${e(c.steps)} 步　t${e(c.early)} / t${e(c.late)}</p>`:''}</aside></div>`
}
function pilotPage(s,p){
 const k=s.kind||0,r=p.pilots.find(x=>x.kind===k)
 return `<div class="spread"><h1>材料预测试</h1><span class="source">本地规则 · 未接入模型</span></div>
 <p class="context">${e(p.question||'尚未定义研究问题')}</p>
 ${tabs('kind',[['0','访谈提纲','book'],['1','问卷题项','list']],String(k))}
 <div class="designGrid section"><div><div class="spread"><h3>${methods[k]}材料</h3>${btn('sample','追加示例','plus','link')}</div><textarea class="material" data-field="material" placeholder="每行一个问题">${e(p.materials[k])}</textarea>
 <div class="spread"><small>检查重复、诱导措辞、复合问题等</small>${btn('pilot','运行预测试','pilot','btn primary')}</div></div>
 <aside class="summary"><h3>最近一次检查</h3>${r?`<small>${date(r.time)} · ${r.items.length} 题 · ${r.text===p.materials[k]?'当前材料':'历史版本'}</small>${r.items.map((x,i)=>`<p class="section"><b>${i+1}. ${e(x.line)}</b></p><p>${e(x.hints.join('。')||'未触发检查规则')}</p>`).join('')}`:empty('等待首次预测试')}</aside></div>
 <div class="spread section">${btn('history','查看历史记录（'+p.pilots.length+'）','clock','link')}${action('data','研究数据','btn')}</div>`
}
function dataPage(p){
 const d=p.dataset
 return `<div class="spread"><h1>研究数据</h1><label class="btn primary">${icon('upload')} 导入 CSV / JSON<input type="file" hidden id="dataset" accept=".csv,.json"></label></div>
 <p class="context">仅读取本机文件。首行作为列名，JSON 使用对象数组。保存统计与前 20 行预览，请先脱敏。</p>
 ${!d?`<section class="dropzone"><div>${icon('data')}<h2>查看数据质量</h2><p>选择 CSV 或 JSON，检查每列的分布范围和缺失值。</p><div class="row">${btn('browse','选择文件','upload','btn primary')}${btn('sampleTable','使用合成样表','list')}</div></div></section>`:`<div class="spread"><h2>${e(d.name)}</h2><small>${d.n} 行　·　${d.headers.length} 列</small></div><h3 class="section">字段统计</h3><div class="scroll tablebox"><table><thead><tr>${['变量','有效','缺失','不同值','均值','最小值','最大值'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${d.summary.map(col=>'<tr>'+Object.values(col).map(x=>'<td>'+e(x??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
 <h3 class="section">数据预览</h3><div class="scroll tablebox"><table><thead><tr>${d.headers.map(x=>'<th>'+e(x)+'</th>').join('')}</tr></thead><tbody>${d.preview.map(row=>'<tr>'+row.map(x=>'<td>'+e(x??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`}
 <div class="spread section">${btn('runs','导入模拟运行目录','folder')}${action('report','前往研究报告')}</div>`
}
function reportPage(p){
 return `<div class="spread wrap"><h1>研究报告</h1><div class="row">${btn('generate','生成新草稿','plus','btn primary')}${btn('export','导出 Markdown','download','btn',p.reports.length?'':'disabled')}</div></div>
 <p class="context">使用当前项目、预测试、导入统计和观察截止步生成 Markdown。旧版本保留，正文可编辑。</p>
 ${p.reports.length?`<select aria-label="报告版本" id="version">${p.reports.map((r,i)=>`<option value="${i}" ${i===p.version?'selected':''}>第 ${p.reports.length-i} 版 · ${date(r.time)}</option>`).join('')}</select>
 <textarea class="document" data-field="document" aria-label="Markdown 正文">${e(p.reports[p.version||0].text)}</textarea>`:`<div class="draftPreview"><div class="eyebrow">Research brief　/　待生成</div><h2>${e(p.title)}</h2><p>${e(p.question||'尚未填写研究问题')}</p>
 ${[['研究方法',p.methods.join('、')||'尚未选择'],['预测试记录',p.pilots.length+' 份'],['研究数据',p.dataset?.name||'尚未导入'],['分析摘录',p.results.length+' 条']].map(([k,v])=>`<div class="spread line"><small>${k}</small>${e(v)}</div>`).join('')}
 <small>将同时带入当前已加载的运行摘要。正文仅由本地模板组成。</small></div>`}`
}
export function workspace(s,p){
 if(s.page==='brand')return brand()
 const body=()=>({home:()=>home(s,p),questions:()=>questions(p),design:()=>design(s,p),pilot:()=>pilotPage(s,p),studio:()=>noRun,data:()=>dataPage(p),analysis:()=>analysis(s),report:()=>reportPage(p)})[s.page]()
 return `<div class="work ${s.shrink?'shrink':''}"><nav class="sidebar">${logo}
 <div class="projects">${icon('folder')}<select id="projects" aria-label="切换研究项目">${store.list().map(pr=>`<option value="${pr.id}" ${pr.id===p.id?'selected':''}>${e(pr.title)}</option>`).join('')}</select></div>
 <small>研究空间</small>${navs.map(([id,[label,i]])=>btn('go:'+id,label,i,'navlink '+(s.page===id?'active':''),'title="'+label+'"')).join('')}
 <div class="grow"></div>${btn('new','新建项目','plus','navlink')}${btn('legacy','原版平台','up','navlink')}<div class="userline row">${icon('person')} 本地研究者</div></nav>
 <main class="grow"><header class="spread line"><div class="row grow">${ib('shrink','折叠导航','menu')}<button data-do="edit" class="cut">${e(p.title)}</button><span class="slash">/</span><b>${pages[s.page][0]}</b></div>
 <div class="row gap"><small id="status">${s.unsaved?"尚未保存":"本机保存"}</small>${btn('copilot','研究助手','ai')}</div></header>
 <div class="scroll workscroll" id="workscroll"><div class="paper ${s.page}">${body()}</div></div></main></div>`
}

const clues={
 home:'先确定要解释的行为，再选择研究方法。',questions:'尝试把问题拆为研究对象、信息接触与可观察的行为。',design:'记录哪些条件保持一致，明确测量时点和参照组。',pilot:'检查问题是否暗示答案，复合题可以拆成两题。',data:'先看缺失和有效样本，再决定如何处理极端值。',studio:'选择同一位成员，核对通报送达、实际阅读与其后表达。',analysis:'检查比较时点和有效样本，避免把同一网络成员当作独立重复。',report:'给每条结论补上数据来源、适用范围与证据位置。'
}
export function showAssistant(el,s,p){
 const mode=s.mode||'hint',text=clues[s.page]
 el.innerHTML=`<header class="spread"><h2 class="row">${icon('ai')} 研究助手</h2>${ib('copilot','关闭助手','x')}</header><span class="source">预设演示 · 未接入真实模型</span>
 <p class="context">${e(p.title)} / ${pages[s.page][0]}${s.page==='studio'?' · t'+s.t:''}</p>
 ${tabs('mode',[['hint','提供线索'],['talk','共同探索'],['task','协助执行']],mode)}
 <p class="section">${text}</p>
 ${mode==='hint'?`<p class="context">${e(p.question)}</p>${btn('suggest','预览备选问题','book')}`:mode==='talk'?`<div class="dialogue">${(s.chat||[]).map(x=>'<p>'+e(x)+'</p>').join('')}</div><textarea id="msg" placeholder="输入想继续探讨的内容"></textarea>${btn('send','发送','arrow','btn primary')}`:`<p class="context">根据当前材料执行本地操作，保留原有版本。</p>${btn(s.page==='pilot'?'pilot':'generate',s.page==='pilot'?'检查当前材料':'生成一版报告','check','btn primary')}`}`
}
export function editField(t,s,p,ctx){
 const k=t.dataset.field
 if(!k)return
 if(k==='material')p.materials[s.kind||0]=t.value
 else if(k==='document')p.reports[p.version||0].text=t.value
 else p[k]=t.value
 const label=({question:'主问题',sample:'对象',platform:'环境',conditions:'条件',measure:'指标'})[k]
 const el=label&&document.querySelector('[data-summary="'+label+'"]')
 if(el)el.textContent=t.value||'待定义'
 ctx.save()
}
export async function changeField(t,s,p,ctx){
 if(t.id==='projects'){ctx.switchProject(t.value);ctx.go('home');return}
 if(t.dataset.method!=null){
   const method=methods[+t.dataset.method]
   p.methods=t.checked?[...new Set([...p.methods,method])]:p.methods.filter(m=>m!==method)
 }else if(t.id==='dataset'){
   const file=t.files[0]
   if(!file)return
   if(file.size>1024*1024)throw Error('本地预览上限 1 MiB')
   const d=parseDataset(file.name,await file.text())
   if(store.current()!==p)return
   if(p.dataset){s.pending=d;return ctx.open('替换当前数据预览？',`<p>会替换本项目已保存的表格预览与统计。原始文件不受影响。</p>${btn('replace','确认替换','check','btn primary section')}`)}
   p.dataset=d
 }else if(t.id==='metric')s.metric=t.value
 else if(t.id==='item')s.item=t.value
 else if(t.id==='cutoff')s.t=+t.value
 else if(t.id==='version')p.version=+t.value
 else return
 ctx.save();ctx.render(true)
}
export function workAction(a,v,s,p,ctx){
 const {save,render,open,go,close,toast}=ctx
 const n=Number(v),val=id=>document.getElementById(id)?.value.trim()||''
 switch(a){
 case 'new':case 'edit':
   return open(a==='edit'?'编辑项目':'新建研究项目',`<div class="stack">
   <label class="field">项目名称<input id="title" maxlength="88" placeholder="简短的项目名称" value="${e(a==='edit'?p.title:'')}"></label>
   <label class="field">研究问题<textarea id="question">${e(a==='edit'?p.question:val('idea'))}</textarea></label>
   ${btn('commit:'+a,a==='edit'?'保存修改':'创建并探索','check','btn primary')}</div>`)
 case 'commit':{
   const title=val('title')||val('question').slice(0,40)
   if(!title){document.getElementById('title').focus();document.getElementById('title').placeholder='请填写项目名称或研究问题';return}
   if(v==='new'){const project=create(title,val('question'));store.add(project);ctx.switchProject(project.id);return go('questions')}
   p.title=title;p.question=val('question');close();break
 }
 case 'project':ctx.switchProject(v);return go('home')
 case 'attach':p.example=true;p.attachedRun=false;ctx.prepare();save();return go('studio')
 case 'shrink':s.shrink=!s.shrink;break
 case 'method':{
   const method=methods[n],chosen=p.methods.includes(method)
   const dest=['pilot','pilot','data','design','studio'][n]
   return open(method,`<p class="context">${['编写访谈问题并检查封闭提问和诱导措辞。','逐项检查问卷材料的明确性与重复内容。','导入本机表格，查看数据质量与基础统计。','设计实验条件与干预方式。招募与随机分组尚未开放。','观察已有运行或在江西合成案例中比较三种通报日程。'][n]}</p><div class="row">${btn('selectMethod:'+n,chosen?'从组合移除':'加入研究组合',chosen?'x':'plus')}${btn('openMethod:'+n,'进入'+pages[dest][0],'arrow','btn primary')}</div>`)
 }
 case 'selectMethod':p.methods=p.methods.includes(methods[n])?p.methods.filter(x=>x!==methods[n]):[...p.methods,methods[n]];close();break
 case 'openMethod':s.kind=n===1?1:0;s.stage=n===3?2:0;return go(['pilot','pilot','data','design','studio'][n])
 case 'stage':s.stage=n;break
 case 'applyConfig':{
   const next=Object.fromEntries([...document.querySelectorAll('[data-config]')].map(x=>[x.dataset.config,x.value===''?NaN:+x.value]))
   p.config=validate(next);s.draftConfig=null;p.attachedRun=false;ctx.prepare();toast('已重新生成独立合成快照');break
 }
 case 'addQuestion':case 'changeQuestion':case 'suggest':
   return open('备选问题',`<textarea id="candidate" rows="4">${e(a==='suggest'?'在'+(p.platform||'目标平台')+'中，哪些信息来源与参与讨论的意愿有关？':p.questions[n]&&a==='changeQuestion'?p.questions[n]:'')}</textarea>${btn('saveQuestion:'+(a==='changeQuestion'?n:-1),'保存候选，不改变主问题','check','btn primary section')}`)
 case 'saveQuestion':{
   const q=val('candidate');if(!q)return
   if(n<0)p.questions.push(q);else p.questions[n]=q
   close();break
 }
 case 'choose':if(p.question&&!p.questions.includes(p.question))p.questions.push(p.question);p.question=p.questions[n];break
 case 'kind':s.kind=n;break
 case 'sample':{const k=s.kind||0;p.materials[k]=[p.materials[k],samples[k]].filter(Boolean).join('\n');break}
 case 'pilot':p.pilots.unshift(pilot(p.materials[s.kind||0],s.kind||0));toast('预测试记录已添加');break
 case 'history':return open('预测试记录',p.pilots.map(r=>`<h3>${methods[r.kind]} · ${date(r.time)}</h3><pre>${e(r.items.map(x=>x.line+'　'+x.hints.join('，')).join('\n'))}</pre>`).join('')||empty('暂无记录'))
 case 'browse':return document.querySelector('#dataset').click()
 case 'sampleTable':p.dataset=parseDataset('合成示例.csv','匿名编号,信息渠道,浏览次数,核查评分\\nA01,社区推荐,4,3\\nA02,好友分享,2,4\\nA03,主动检索,6,5\\nA04,好友分享,3,\\nA05,社区推荐,5,3'.replaceAll('\\n','\n'));break
 case 'replace':p.dataset=s.pending;delete s.pending;close();break
 case 'point':{const [i,t]=v.split(':').map(Number);s.t=t;s.group=i;render(true);return open('指标证据',evidence(s,i))}
 case 'trace':{
   const [i,...user]=v.split(':');s.group=+i;s.user=user.join(':');s.closed=false;s.view='feed';s.tab='activity';return go('studio')
 }
 case 'saveResult':{
   const m=s.metric||'comment'
   const row=s.runs.map((r,i)=>groupLabel(r,i)+' ('+r.id+') '+(stats(at(r,s.t))?.[m]??'缺失')).join('，')
   const text=({demo:'合成演示',remote:'后端记录',imported:'导入记录'})[s.runs[0].mode]+' · t'+s.t+' · '+measures[m]+' · '+row
   p.results.push({t:s.t,ids:s.runs.map(r=>r.id),text})
   toast('当前对照已加入报告素材');break
 }
 case 'svg':{
   const svg=document.querySelector('#trend').cloneNode(true)
   svg.setAttribute('viewBox','0 -65 696 335')
   const make=(y,text)=>{const t=document.createElementNS(svg.namespaceURI,'text');t.setAttribute('x','30');t.setAttribute('y',y);t.textContent=text;svg.append(t)}
   make(-43,p.title+' · '+measures[s.metric||'comment']+' · '+(s.runs[0].mode==='demo'?'合成演示':s.runs[0].mode==='imported'?'导入记录':'后端运行'))
   make(-18,s.runs.map((r,i)=>['灰蓝实线','绿长虚线','紫短虚线'][i]+' '+groupLabel(r,i)).join('　'))
   return download('trend-t'+s.t+'.svg',new XMLSerializer().serializeToString(svg),'image/svg+xml')
 }
 case 'evidenceCSV':return download('activity-t'+s.t+'.csv',csv(s.runs.flatMap(r=>r.frames.filter(f=>f.step<=s.t).map(f=>({source:r.mode,run:r.id,group:r.groupId||r.label,seed:r.config.seed,n_users:r.config.n_users,n_steps:r.config.n_steps,planned_release:r.release,step:f.step,...stats(f)})))),'text/csv;charset=utf-8')
 case 'generate':p.reports.unshift({time:new Date().toISOString(),text:report(s,p)});p.version=0;save();s.assistant=false;return go('report')
 case 'export':return download('青境研究报告.md',p.reports[p.version||0].text,'text/markdown;charset=utf-8')
 case 'mode':s.mode=v;break
 case 'send':{
   const q=val('msg');if(!q)return
   s.chat=[...(s.chat||[]),'你　'+q,'预设回应　'+clues[s.page]+' 可以从「'+q.slice(0,24)+'」中选出一个可具体观察的变化吗？'];break
 }
 default:return
 }
 save();render(true)
}
