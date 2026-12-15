import {lineChart,fmt} from './ui.mjs';

// A single focus step belongs to this view only; no experiment data is changed.
const charts=new Map();
const nearest=(steps,target)=>steps.reduce((best,step)=>Math.abs(step-target)<Math.abs(best-target)?step:best,steps[0]);
const announce=state=>`${state.spec.options.label}，时间步 ${state.active}；${state.spec.series.map(series=>{
 const point=series.data.find(d=>d.step===state.active);
 return `${series.name} ${fmt(point?.value,2)}${state.spec.options.band&&point?.value!=null&&point.std!==null&&point.std>=0?`，标准差 ${fmt(point.std,2)}`:''}`;
}).join('；')}`;

function focusStep(state,step,notify=false){
 if(step===undefined||!state.steps.length)return;
 state.active=step;
 const svg=state.element.querySelector('.line-chart');
 const g=JSON.parse(svg.dataset.chartGeometry),x=g.left+(step-g.xMin)/(g.xMax-g.xMin)*(g.right-g.left);
 const y=value=>g.max===g.min?(g.top+g.bottom)/2:g.bottom-(value-g.min)/(g.max-g.min)*(g.bottom-g.top);
 const cursor=svg.querySelector('.qj-focus-rule');
 cursor?.setAttribute('x1',x);cursor?.setAttribute('x2',x);
 svg.querySelector('.qj-focus-column')?.setAttribute('x',x-6);
 svg.querySelector('[data-chart-step]').textContent=`时间步 t${step}`;
 state.spec.series.forEach((series,i)=>{
  const point=series.data.find(d=>d.step===step),present=point?.value!=null;
  const readout=svg.querySelector(`[data-readout-series="${i}"]`),dot=svg.querySelector(`[data-focus-series="${i}"]`),halo=svg.querySelector(`[data-halo-series="${i}"]`),baseline=series.data.find(d=>d.step===0&&d.value!==null);
  readout.querySelector('[data-chart-value]').textContent=present?fmt(point.value,2):'—';
  readout.querySelector('[data-chart-sd]').textContent=state.spec.options.band&&present&&point.std!==null&&point.std>=0?`标准差 ${fmt(point.std,2)}`:baseline?`t0 基线 ${fmt(baseline.value,2)}`:'';
  dot?.setAttribute('cx',x);dot?.setAttribute('opacity',present?'1':'0');
  halo?.setAttribute('cx',x);halo?.setAttribute('opacity',present?'.12':'0');
  if(present){dot?.setAttribute('cy',y(point.value));halo?.setAttribute('cy',y(point.value));}
 });
 if(notify)state.element.querySelector('.qj-chart-status').textContent=announce(state);
}

function resizeChart(element,width){
 const state=charts.get(element),rounded=Math.round(width);
 if(!state||rounded<100||rounded===state.width)return;
 state.width=rounded;
 const focused=element.contains(document.activeElement);
 const template=document.createElement('template');
 template.innerHTML=lineChart(state.spec.series,{...state.spec.options,width:rounded,selectedStep:state.active});
 element.replaceChildren(...template.content.firstElementChild.childNodes);
 if(focused)element.querySelector('.line-chart').focus({preventScroll:true});
}

const resizeObserver=new ResizeObserver(entries=>entries.forEach(entry=>resizeChart(entry.target,entry.contentRect.width)));

function bindChart(element){
 const spec=JSON.parse(element.dataset.chartSpec),steps=[...new Set(spec.series.flatMap(series=>series.data.map(d=>d.step)))].sort((a,b)=>a-b);
 const state={element,spec,steps,active:spec.options.selectedStep,width:null};
 charts.set(element,state);
 const selectAtPointer=(event,notify)=>{
  if(!steps.length)return;
  const svg=element.querySelector('.line-chart'),matrix=svg.getScreenCTM();
  if(!matrix)return;
  const position=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  const g=JSON.parse(svg.dataset.chartGeometry);
  if(position.y<g.top-8||position.y>g.bottom+8||position.x<g.left-12||position.x>g.right+12)return;
  const target=g.xMin+(Math.max(g.left,Math.min(g.right,position.x))-g.left)/(g.right-g.left)*(g.xMax-g.xMin);
  const step=nearest(steps,target);
  if(step!==state.active||notify)focusStep(state,step,notify);
 };
 element.addEventListener('pointermove',event=>{if(event.pointerType!=='touch')selectAtPointer(event,false);});
 element.addEventListener('click',event=>selectAtPointer(event,true));
 element.addEventListener('keydown',event=>{
  if(!steps.length||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  const index=Math.max(0,steps.indexOf(state.active));
  const next=event.key==='Home'?0:event.key==='End'?steps.length-1:Math.max(0,Math.min(steps.length-1,index+(event.key==='ArrowLeft'?-1:1)));
  focusStep(state,steps[next],true);
 });
 resizeObserver.observe(element);
 resizeChart(element,element.getBoundingClientRect().width);
}

let queued=false;
function discover(){
 queued=false;
 for(const element of charts.keys())if(!element.isConnected){resizeObserver.unobserve(element);charts.delete(element);}
 document.querySelectorAll('.qj-chart[data-chart-spec]').forEach(element=>{if(!charts.has(element))bindChart(element);});
}
new MutationObserver(records=>{
 if(queued||!records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1)))return;
 queued=true;queueMicrotask(discover);
}).observe(document.body,{childList:true,subtree:true});
discover();
