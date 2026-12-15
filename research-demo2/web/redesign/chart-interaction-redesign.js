/* Interaction belongs to the current view only; source experiment records stay immutable. */
import { lineChartRedesigned, fmt, e } from './qj-chart-redesign.js';

const charts = new Map();
const nearest = (steps, target) => steps.length ? steps.reduce((best, step) => Math.abs(step-target)<Math.abs(best-target)?step:best,steps[0]) : null;
const visibleSteps = state => state.view ? state.steps.filter(step => step >= state.view.from && step <= state.view.to) : state.steps;
function updateControls(state){
  const heading=state.element.querySelector('.qj-rd-heading');if(!heading)return;
  let control=heading.querySelector('.qj-rd-observation-control');
  if(!control){control=document.createElement('label');control.className='qj-rd-observation-control';control.innerHTML='<span>观察时点</span><select data-rd-observation aria-label="选择已记录时点"></select>';heading.append(control);}
  const select=control.querySelector('select'),pool=visibleSteps(state);
  const next=pool.map(step=>`<option value="${step}">${step===0?'t0 · 初始':'t'+step}</option>`).join('');
  if(select.dataset.steps!==pool.join(',')){select.innerHTML=next;select.dataset.steps=pool.join(',');}
  select.disabled=!pool.length;select.value=String(state.active??'');
  let hint=state.element.querySelector('.qj-rd-interaction-hint');
  if(!hint){hint=document.createElement('p');hint.className='qj-rd-interaction-hint';state.element.querySelector('.qj-rd-head').append(hint);}
  const visible=state.spec.series.filter((_,i)=>!state.hidden.has(i));
  const fingerprints=visible.map(series=>JSON.stringify(series.data.map(d=>[d.step,d.value,...(state.spec.options.band?[d.std]:[])])));
  const overlap=visible.length>1&&new Set(fingerprints).size<visible.length;
  hint.textContent=`已显示 ${visible.length}/${state.spec.series.length} 条序列 · ${overlap?'部分序列数值相同，曲线重合；点击图例可分别查看。':pool.length<=2?'仅显示已有记录；连线不代表中间步骤的数值。':'点击图例切换序列；拖拽绘图区可缩放。'}`;
  state.element.dataset.rdBound='1';
}
function geometryOf(element) {
  const svg = element.querySelector('.qj-rd-svg');
  return svg ? { svg, g: JSON.parse(svg.dataset.chartGeometry) } : null;
}
const yOf = (g,value) => g.max===g.min?(g.top+g.bottom)/2:g.bottom-(value-g.min)/(g.max-g.min)*(g.bottom-g.top);
const xOf = (g,step) => g.left+(step-g.xMin)/(g.xMax-g.xMin)*(g.right-g.left);
function announce(state) {
  const visible=state.spec.series.filter((_,i)=>!state.hidden.has(i));
  if(!visible.length)return `${state.spec.options.label}，所有序列已隐藏`;
  if(state.active===null)return `${state.spec.options.label}，当前范围暂无测评`;
  return `${state.spec.options.label}，时间步 ${state.active}；`+visible.map(series=>{
    const point=series.data.find(d=>d.step===state.active);
    return `${series.name} ${fmt(point?.value,2)}${state.spec.options.band&&point?.value!=null&&point.std!==null&&point.std>=0?`，标准差 ${fmt(point.std,2)}`:''}`;
  }).join('；');
}
function focusStep(state,step,{notify=false,tooltip=false}={}) {
  if(step===null||step===undefined||!visibleSteps(state).includes(step))return;
  state.active=step;
  const element=state.element,found=geometryOf(element);
  if(!found)return;
  const {svg,g}=found,x=xOf(g,step);
  svg.querySelector('.qj-rd-focus-rule')?.setAttribute('x1',x);
  svg.querySelector('.qj-rd-focus-rule')?.setAttribute('x2',x);
  svg.querySelector('.qj-rd-focus-column')?.setAttribute('x',x-7);
  element.querySelector('[data-rd-step]').textContent=`时间步 t${step}`;
  state.spec.series.forEach((series,i)=>{
    const point=series.data.find(d=>d.step===step),present=point?.value!==null&&point?.value!==undefined;
    const value=element.querySelector(`[data-rd-value="${i}"]`);
    if(value)value.textContent=present?fmt(point.value,2):'—';
    const dot=svg.querySelector(`[data-focus-series="${i}"]`),halo=svg.querySelector(`[data-halo-series="${i}"]`);
    dot?.setAttribute('cx',x);dot?.setAttribute('opacity',present?'1':'0');
    halo?.setAttribute('cx',x);halo?.setAttribute('opacity',present?'.14':'0');
    if(present){dot?.setAttribute('cy',yOf(g,point.value));halo?.setAttribute('cy',yOf(g,point.value));}
  });
  const tip=element.querySelector('[data-rd-tooltip]');
  if(tip){
    if(tooltip&&state.hidden.size<state.spec.series.length){
      const rows=state.spec.series.map((series,i)=>{
        if(state.hidden.has(i))return '';
        const point=series.data.find(d=>d.step===step),present=point?.value!==null&&point?.value!==undefined;
        const sd=state.spec.options.band&&present&&point.std!==null&&point.std>=0?`<small>±${fmt(point.std,2)}</small>`:'';
        return `<div class="qj-rd-tip-row"><i style="background-color:${e(series.color)}"></i><span>${e(series.name)}</span><b>${present?fmt(point.value,2):'—'}</b>${sd}</div>`;
      }).join('');
      tip.innerHTML=`<div class="qj-rd-tip-step">时间步 t${step}</div>${rows}`;
      tip.hidden=false;
      const box=svg.getBoundingClientRect(),cssX=x*box.width/(svg.viewBox.baseVal.width||box.width);
      tip.style.maxWidth=`${Math.max(100,Math.min(240,box.width-16))}px`;
      const tipWidth=tip.getBoundingClientRect().width,preferred=cssX>box.width*.6?cssX-tipWidth-14:cssX+14;
      tip.style.left=`${Math.max(8,Math.min(box.width-tipWidth-8,preferred))}px`;
      tip.style.transform='none';
    }else tip.hidden=true;
  }
  const selector=element.querySelector('[data-rd-observation]');if(selector)selector.value=String(step);
  if(notify)element.querySelector('.qj-chart-status').textContent=announce(state);
}
function hideBrush(state){
  const brush=state.brush;state.brush=null;
  const svg=state.element.querySelector('.qj-rd-svg');
  svg?.querySelector('[data-rd-brush]')?.setAttribute('hidden','');
  if(brush&&svg?.hasPointerCapture?.(brush.pointerId))svg.releasePointerCapture(brush.pointerId);
}
function render(state){
  hideBrush(state);
  const activeElement=document.activeElement,wasSvg=activeElement?.matches?.('.qj-rd-svg');
  const template=document.createElement('template');
  template.innerHTML=lineChartRedesigned(state.spec.series,{...state.spec.options,width:state.width||state.spec.options.width,selectedStep:state.active,view:state.view,hidden:[...state.hidden]});
  const updated=template.content.firstElementChild,next=JSON.parse(updated.dataset.chartSpec);
  state.active=next.options.selectedStep;state.view=next.options.view;state.hidden=new Set(next.options.hidden);
  state.element.dataset.chartSpec=updated.dataset.chartSpec;
  // Keep the actual legend buttons mounted: immediate single clicks and native
  // double clicks must target the same node. Only the SVG/status are replaced.
  const oldPlot=state.element.querySelector('.qj-rd-plot'),newPlot=updated.querySelector('.qj-rd-plot');
  if(oldPlot&&newPlot){
    oldPlot.replaceWith(newPlot);
    state.element.querySelectorAll('.qj-rd-chip').forEach(chip=>{
      const fresh=updated.querySelector(`[data-rd-series="${chip.dataset.rdSeries}"]`);if(!fresh)return;
      chip.className=fresh.className;chip.setAttribute('aria-pressed',fresh.getAttribute('aria-pressed'));
      chip.querySelector('[data-rd-value]').textContent=fresh.querySelector('[data-rd-value]').textContent;
    });
    state.element.querySelector('[data-rd-step]').textContent=updated.querySelector('[data-rd-step]').textContent;
    const reset=state.element.querySelector('[data-rd-reset]'),freshReset=updated.querySelector('[data-rd-reset]');
    reset.textContent=freshReset.textContent;reset.hidden=freshReset.hidden;
    state.element.querySelector('.qj-chart-status').replaceWith(updated.querySelector('.qj-chart-status'));
  }else state.element.replaceChildren(...updated.childNodes);
  state.element.querySelector('.qj-chart-status').textContent=announce(state);
  updateControls(state);
  if(wasSvg)state.element.querySelector('.qj-rd-svg')?.focus({preventScroll:true});
}
function resizeChart(element,width){
  const state=charts.get(element),rounded=Math.round(width);
  if(!state||rounded<100||rounded===state.width)return;
  state.width=rounded;render(state);
}
const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>entries.forEach(entry=>resizeChart(entry.target,entry.contentRect.width))):{observe(){},unobserve(){}};
function svgPoint(svg,event){
  const matrix=svg.getScreenCTM?.();
  if(matrix&&typeof DOMPoint==='function')return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  const box=svg.getBoundingClientRect(),view=svg.viewBox?.baseVal;
  return box.width&&box.height&&view?{x:(event.clientX-box.left)*view.width/box.width,y:(event.clientY-box.top)*view.height/box.height}:null;
}
function bindChart(element){
  const spec=JSON.parse(element.dataset.chartSpec),steps=[...new Set(spec.series.flatMap(series=>series.data.map(d=>d.step)))].sort((a,b)=>a-b);
  const state={element,spec,steps,active:spec.options.selectedStep,view:spec.options.view||null,hidden:new Set(spec.options.hidden||[]),width:null,brush:null,lastToggle:null};
  charts.set(element,state);
  updateControls(state);
  element.addEventListener('change',event=>{if(event.target.matches?.('[data-rd-observation]'))focusStep(state,Number(event.target.value),{notify:true,tooltip:true});});
  const stepAt=(position,g)=>nearest(visibleSteps(state),g.xMin+(Math.max(g.left,Math.min(g.right,position.x))-g.left)/(g.right-g.left)*(g.xMax-g.xMin));
  const inPlot=(position,g)=>position.y>=g.top-10&&position.y<=g.bottom+10&&position.x>=g.left-14&&position.x<=g.right+14;
  element.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.target.closest('.qj-rd-svg'))return;
    const found=geometryOf(element);if(!found||!visibleSteps(state).length)return;
    const position=svgPoint(found.svg,event);if(!position||!inPlot(position,found.g))return;
    state.brush={x0:Math.max(found.g.left,Math.min(found.g.right,position.x)),moved:false,pointerId:event.pointerId};
    try{found.svg.setPointerCapture?.(event.pointerId);}catch{/* Detached or synthetic pointers need no capture. */}
  });
  element.addEventListener('pointermove',event=>{
    const found=geometryOf(element);if(!found||!visibleSteps(state).length)return;
    const position=svgPoint(found.svg,event);if(!position)return;
    const {svg,g}=found;
    if(state.brush){
      if(state.brush.pointerId!==event.pointerId)return;
      const x1=Math.max(g.left,Math.min(g.right,position.x));
      if(Math.abs(x1-state.brush.x0)>6)state.brush.moved=true;
      const rect=svg.querySelector('[data-rd-brush]');
      if(rect&&state.brush.moved){rect.removeAttribute('hidden');rect.setAttribute('x',Math.min(state.brush.x0,x1));rect.setAttribute('width',Math.abs(x1-state.brush.x0));rect.setAttribute('y',g.top);rect.setAttribute('height',g.bottom-g.top);}
      return;
    }
    if(event.pointerType==='touch')return;
    if(!event.target.closest?.('.qj-rd-svg'))return;
    if(!inPlot(position,g)){element.querySelector('[data-rd-tooltip]').hidden=true;return;}
    focusStep(state,stepAt(position,g),{tooltip:true});
  });
  element.addEventListener('pointerup',event=>{
    if(!state.brush||state.brush.pointerId!==event.pointerId)return;
    const brush=state.brush,found=geometryOf(element);hideBrush(state);if(!found)return;
    const position=svgPoint(found.svg,event);
    if(brush.moved&&position){
      const x1=Math.max(found.g.left,Math.min(found.g.right,position.x));
      const toStep=v=>found.g.xMin+(v-found.g.left)/(found.g.right-found.g.left)*(found.g.xMax-found.g.xMin);
      const pool=visibleSteps(state),from=nearest(pool,toStep(Math.min(brush.x0,x1))),to=nearest(pool,toStep(Math.max(brush.x0,x1)));
      // Snap to actual observations: a sparse time series never zooms to an invented time point.
      if(from!==null&&to!==null&&to>from){state.view={from,to};render(state);return;}
    }
    if(position&&inPlot(position,found.g))focusStep(state,stepAt(position,found.g),{notify:true,tooltip:true});
  });
  element.addEventListener('pointercancel',()=>hideBrush(state));
  element.addEventListener('lostpointercapture',()=>{if(state.brush)hideBrush(state);});
  element.addEventListener('pointerleave',()=>{const tip=element.querySelector('[data-rd-tooltip]');if(tip)tip.hidden=true;});
  element.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&state.view){event.preventDefault();state.view=null;render(state);return;}
    if(!event.target.closest('.qj-rd-svg'))return;
    const pool=visibleSteps(state);
    if(!pool.length||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const index=Math.max(0,pool.indexOf(state.active));
    const next=event.key==='Home'?0:event.key==='End'?pool.length-1:Math.max(0,Math.min(pool.length-1,index+(event.key==='ArrowLeft'?-1:1)));
    focusStep(state,pool[next],{notify:true,tooltip:true});
  });
  const toggle=index=>{if(state.hidden.has(index))state.hidden.delete(index);else state.hidden.add(index);render(state);};
  element.addEventListener('click',event=>{
    if(event.target.closest('[data-rd-reset]')){state.view=null;render(state);return;}
    const chip=event.target.closest('.qj-rd-chip');if(!chip)return;
    const index=Number(chip.dataset.rdSeries);
    if(event.detail===2)return; // The accompanying dblclick performs isolation.
    state.lastToggle={index,hidden:new Set(state.hidden),at:Date.now()};
    toggle(index);
  });
  element.addEventListener('dblclick',event=>{
    const chip=event.target.closest('.qj-rd-chip');
    if(chip){
      event.preventDefault();
      const index=Number(chip.dataset.rdSeries),before=state.lastToggle?.index===index&&Date.now()-state.lastToggle.at<1000?state.lastToggle.hidden:state.hidden;
      const isolated=before.size===state.spec.series.length-1&&!before.has(index);
      state.hidden=isolated?new Set():new Set(state.spec.series.map((_,i)=>i).filter(i=>i!==index));state.lastToggle=null;render(state);return;
    }
    if(event.target.closest('.qj-rd-svg')&&state.view){state.view=null;render(state);}
  });
  resizeObserver.observe(element);resizeChart(element,element.getBoundingClientRect().width);
}

function bindDistribution(element){
  const activate=score=>{
    const row=element.querySelector(`.qj-dist-rd-row[data-score="${score}"]`);if(!row)return;
    element.dataset.activeScore=score;
    element.querySelectorAll('.qj-dist-rd-row').forEach(r=>r.setAttribute('aria-pressed',String(r===row)));
    element.querySelectorAll('.qj-dist-rd-segment').forEach(seg=>seg.classList.toggle('is-active',seg.dataset.score===String(score)));
    const share=row.dataset.share,count=row.dataset.count;
    element.querySelector('[data-rd-center-value]').textContent=share===''?'—':`${Math.round(Number(share)*100)}%`;
    element.querySelector('[data-rd-center-label]').textContent=`${score} 分 · ${count===''?'人数未提供':`${Number(count).toLocaleString('zh-CN')} 人`}`;
  };
  element.addEventListener('pointerover',event=>{const target=event.target.closest('[data-score]');if(target)activate(target.dataset.score);});
  element.addEventListener('click',event=>{const target=event.target.closest('[data-score]');if(target)activate(target.dataset.score);});
  element.addEventListener('focusin',event=>{const target=event.target.closest('.qj-dist-rd-row');if(target)activate(target.dataset.score);});
  element.addEventListener('keydown',event=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
    const rows=[...element.querySelectorAll('.qj-dist-rd-row')],index=rows.findIndex(r=>r.getAttribute('aria-pressed')==='true');
    const delta=event.key==='ArrowUp'||event.key==='ArrowLeft'?-1:1,next=rows[Math.max(0,Math.min(rows.length-1,index+delta))];
    if(next){event.preventDefault();activate(next.dataset.score);next.focus();}
  });
  activate(element.dataset.activeScore);
}
let queued=false;
function discover(){
  queued=false;
  for(const [element,state] of charts)if(!element.isConnected){resizeObserver.unobserve(element);charts.delete(element);}
  document.querySelectorAll('.qj-chart-rd[data-chart-spec]').forEach(element=>{if(charts.has(element))return;try{bindChart(element);delete element.dataset.rdError;}catch(error){charts.delete(element);element.dataset.rdError=error.message;console.error('Chart interaction initialization failed',error);}});
  document.querySelectorAll('.qj-dist-rd:not([data-rd-bound])').forEach(element=>{element.dataset.rdBound='1';bindDistribution(element);});
}
const observer=new MutationObserver(records=>{
  if(queued||!records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1)))return;
  queued=true;queueMicrotask(discover);
});
function start(){observer.observe(document.body,{childList:true,subtree:true});discover();}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
if(typeof ResizeObserver!=='function')window.addEventListener('resize',()=>{for(const element of charts.keys())resizeChart(element,element.getBoundingClientRect().width);});
