import {e,table} from './ui.mjs';

export const isArchiveRunId=()=>false;
export const editableConfig=(catalog,config={})=>Object.fromEntries(Object.keys(catalog.defaults).map(key=>[key,Object.hasOwn(config,key)?config[key]:catalog.defaults[key]]));

export function liveJiangxiConfig(run){
 return `<section class="panel"><h2>本次江西三组实验</h2><p class="note">以下是本次后端运行的实际参数。修改条件需新建实验；三组恢复保持原参数与材料。</p><button class="btn primary" data-backend-jiangxi>新建江西三组</button>${table([{key:'key',label:'参数'},{key:'value',label:'保存的值'}],Object.entries(run.config).map(([key,value])=>({key,value})))}</section>`;
}

export function backendProgress(run){
 if(run?.mode!=='remote')return '';
 const active=['queued','initializing','running','analyzing'].includes(run.status);
 const error=run.error?`<p role="alert">${e(run.error)}</p>`:'';
 const progress=(run.progress||[]).slice(-5).map(line=>e(line)).join('\n');
 const comparison=run.comparisonUrl&&run.status==='completed'?`<a class="btn ghost small" href="${e(run.comparisonUrl)}" target="_blank" rel="noopener">下载本次三组配对结果 JSON</a>`:'';
 const n=run.metrics?.summary_overall?.[0]?.n_assessment_targets;
 const scope=Number.isInteger(n)&&n<(run.users?.length||0)?`<p class="note">本次群体共 ${run.users.length} 人，测评对象为其中 ${n} 人；覆盖率和均值按实际测评对象计算。</p>`:'';
 return error||active||comparison||scope?`<section class="panel" aria-label="后端任务状态">${scope}${active?'<p role="status">任务正在后端执行；页面每 5 秒更新，回放和刷新不会重新调用模型。</p>':''}${error}${active&&progress?`<pre style="white-space:pre-wrap" aria-live="polite">${progress}</pre>`:''}${comparison}</section>`:'';
}

export function jiangxiForm(catalog){
 const c=catalog.defaults;
 return `<form id="backend-jiangxi-form" class="stack"><p class="note">使用本地已审阅的画像与背景材料，一次新建无通报、早期通报、晚期通报三组。提交后将调用下面的模型服务；原有实验与归档报告保持原样。</p><label class="field"><span>实验规模</span><select name="preset"><option value="smoke">小规模：3 人 × 4 步，通报在第 2/3 步</option><option value="full">正式：50 人 × 12 步，通报在第 4/8 步</option></select></label><label class="field"><span>任务名称</span><input name="label" value="江西通报时机 · 新实验" required maxlength="200"></label><label class="field"><span>运行 ID（可留空）</span><input name="runId" pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,63}" maxlength="64"></label><label class="field"><span>随机种子</span><input name="seed" type="number" step="1" value="${e(c.seed)}" required></label><label class="field"><span>模型服务地址</span><input name="base_url" value="${e(c.base_url)}" required></label><label class="field"><span>行为与记忆模型</span><input name="simulation_model" value="${e(c.simulation_model)}" required></label><label class="field"><span>独立测评模型（留空沿用行为模型）</span><input name="assessment_model" value="${e(c.assessment_model||'')}"></label><p class="note">API 密钥由项目 .env 或服务端环境读取，不进入浏览器。新实验的统计与旧归档报告分别保存。</p><p id="backend-task-error" role="alert"></p><button class="btn primary" type="submit">提交三组实验</button></form>`;
}

export function bindJiangxiForm(ctx){
 const form=document.querySelector('#backend-jiangxi-form');
 if(!form)return;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form)),button=form.querySelector('button');
  button.disabled=true;button.textContent='正在提交…';
  try{
   const result=await ctx.api.createRun({caseId:'jiangxi',preset:data.preset,operation:'run',label:data.label,runId:data.runId||undefined,config:{seed:Number(data.seed),base_url:data.base_url,simulation_model:data.simulation_model,assessment_model:data.assessment_model||null}});
   document.querySelector('#detail-dialog').close();
   await ctx.refreshRuns(result.id);ctx.navigate('run');ctx.notify('三组实验已提交，可查看进度与已保存步骤。');
  }catch(error){document.querySelector('#backend-task-error').textContent=error.message;button.disabled=false;button.textContent='提交三组实验';}
 });
}
