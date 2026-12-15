// Shared native controls. User-entered text is escaped at each HTML boundary.
export { e, download } from '../socialsim/ui.mjs'
import {e} from '../socialsim/ui.mjs'
const paths={
 home:'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z', grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14', studio:'M4 4h16v13H4zM9 21h6m-3-4v4M10 8l5 2.5-5 2.5z',
 menu:'M3 4h18v16H3zM9 4v16', edit:'M4 20l4-1L21 6l-4-4L4 15zM14 5l4 4',x:'M5 5l14 14M5 19 19 5',
 search:'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0', chart:'M4 20V9m5 11V4m6 16V12m5 8V7',report:'M5 2h10l5 5v15H5zM14 2v6h6M9 12h7m-7 4h5',
 plus:'M12 5v14M5 12h14',design:'M3 7h4m5 0h9M3 17h10m5 0h3M7 4h5v6H7zM13 14h5v6h-5z',
 pilot:'M8 3h8M10 3v7L3 20q0 1 2 1h14q2 0 2-1l-7-10V3M7 15h10',
 data:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0',
 ai:'M10 3Q10 12 2 13 10 14 10 22 11 14 19 13 11 12 10 3ZM19 2v6m-3-3h6',
 prev:'M6 5v14m12-13L9 12l9 6Z',next:'M18 5v14M6 6l9 6-9 6Z',play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',
 arrow:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6 6-6-6 6-6',down:'M6 9l6 6 6-6',up:'M7 17 18 6M8 6h10v10',
 feed:'M3 4h18v7H3zM3 15h18M3 19h12', network:'M12 8a3 3 0 1 1 .1 0M5 21a3 3 0 1 1 .1 0M19 21a3 3 0 1 1 .1 0M10 8l-4 7m8-7 4 7M8 18h8',
 compare:'M3 4h7v16H3zM14 4h7v16h-7z',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
 like:'M12 20 4 12C-2 5 7 1 12 7c5-6 14-2 8 5Z',comment:'M3 4h18v13H9l-5 4V4z',repost:'M3 11V7h17l-4-4M21 13v4H4l4 4',
 person:'M12 12a4.5 4.5 0 1 0-.01 0M4 21a8 6 0 0 1 16 0',flag:'M5 22V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
 eye:'M2 12Q12 -3 22 12 12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 bank:'M2 9 12 3l10 6zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',check:'M4 12l5 5L20 6',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 download:'M12 3v12l5-5m-5 5-5-5M4 16v5h16v-5',upload:'M12 16V3l5 5m-5-5L7 8M4 16v5h16v-5',
 folder:'M2 5h8l2 3h10v12H2z',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 12h.1',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',more:'M5 12h.1M12 12h.1M19 12h.1',
 layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.1'
}
export const icon=n=>n?`<svg class="ico" viewBox="0 0 24 24" fill="${n==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="${n==='pause'||n==='more'?3:1.7}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`:''
export const btn=(action,label,i,cls='btn',attr='')=>`<button type="button" data-do="${e(action)}" class="${cls}" ${attr}>${icon(i)}${e(label)}</button>`
export const ib=(a,l,i,cls='')=>btn(a,'',i,'icon '+cls,`title="${e(l)}" aria-label="${e(l)}"`)
export const tabs=(action,arr,val)=>'<div class="tabs">'+arr.map(([v,k,i])=>btn(action+':'+v,k,i,v===val?'on':'',`aria-pressed="${val===v}"`)).join('')+'</div>'
export const logo='<a class="logo" href="#brand"><img src="assets/qingjing-mark.svg" alt="">青境 <span>Research</span></a>'
export const pages={home:['研究工作台','grid'],questions:['问题探索','book'],design:['研究设计','design'],pilot:['预测试','pilot'],studio:['模拟控制室','studio'],data:['研究数据','data'],analysis:['结果分析','chart'],report:['研究报告','report']}
export const rail=page=>`<nav class="rail"><a href="#home" title="返回工作台"><img src="assets/qingjing-mark.svg" alt="青境"></a><hr>${Object.entries(pages).map(([id,[name,i]])=>ib('go:'+id,name,i,id===page?'on':'')).join('')}<div class="grow"></div>${ib('guide','操作指南','help')}${ib('legacy','打开旧版','up')}</nav>`
export const colors=['#64839c','#16816b','#9170c8'], groups=['无通报组','早通报组','晚通报组']
export const dot=c=>`<span class="dot" style="color:${c}"></span>`
export const source=mode=>`<span class="source ${mode}">${dot('inherit')}${({demo:'合成演示',imported:'导入记录',remote:'后端运行记录'})[mode]}</span>`
export const empty=t=>`<div class="empty">${e(t)}</div>`
export function avatar(n,size=36){
 const hair=['#303541','#493732','#272b35','#493c44'][n%4],skin=['#ffd8b2','#f5c19e','#ecc19f'][n%3]
 const coat=['#427f75','#735e98','#426c9c','#b6704a','#416577','#9d515d'][n%6]
 const bg=['#c8e6dd','#e8ddf8','#d3e5fa','#f7e4c6','#d4e3eb','#f9d6d7'][n%6]
 const long=n%3===0||n%4===1
 return `<span class="avatar" style="width:${size}px;height:${size}px;background:${bg}"><svg viewBox="0 0 48 48"><path fill="${hair}" d="M11 22C8 0 39 1 37 22L${long?'39 37H9':'35 26H13'}Z"/>${n%4===1?'<circle cx="31" cy="8" r="6" fill="'+hair+'"/>':''}
 <path fill="${coat}" d="M4 50Q6 35 24 35T44 50"/><path fill="${skin}" d="M20 29h8v9l-4 4-4-4z"/><rect x="13" y="11" width="22" height="23" rx="10" fill="${skin}"/>
 <path fill="${hair}" d="${['M11 22Q9 4 24 6Q37 3 37 22Q34 22 29 12Q25 19 11 22','M12 22Q10 6 24 7Q38 6 36 22L20 14Z','M11 18Q6 12 13 9L11 6L19 7Q38 2 37 19L31 15L16 17L13 23Z'][n%3]}"/>
 <g fill="#302b2a"><circle cx="19" cy="23" r="1"/><circle cx="29" cy="23" r="1"/></g><path d="M22 28q2 2 4 0" fill="none" stroke="#a65846"/>${n%4===2?'<path d="M15 21h8v5h-8zM25 21h8v5h-8zM23 23h2" stroke="#36454a" fill="none"/>':''}</svg></span>`
}
