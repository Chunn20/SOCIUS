import {logo} from "./ui.mjs"
import {createSandbox3D} from "./sandbox3d.mjs"

export function brand(){
 return `<div class="brand" id="brandScroll">
 <div id="sandbox3d" class="sandbox3d" aria-label="SOCIUS 三维微缩社会交互装置"></div>
 <div class="brandScrim" aria-hidden="true"></div>

 <header class="brandHeader"><div class="brandInner spread">${logo}
  <nav class="brandNav row"><a href="#home">工作台</a><a href="#samples">样本库</a><a href="#design">实验设计</a><a href="#research">研究与验证</a><button type="button" class="navCta" data-do="go:home">进入研究工作台</button></nav>
 </div></header>

 <div class="brandChapters">
  <!-- Act 1: Full Society Landscape & SOCIUS Brand -->
  <section class="chapter act1">
   <div class="brandInner">
    <div class="heroCopy">
     <p class="eyebrow">Human–AI Collaborative Social Research</p>
     <h1 class="sociusMark">SOCIUS</h1>
     <h2>人智协同社会计算实验平台</h2>
     <p class="tagline">Research with AI. <em>Understand society.</em></p>
     <p class="heroLead">构建可控的算法社会，让研究者与智能体协同设计实验，通过模拟干预探索社会演化的不同可能。</p>
     <div class="heroActions row wrap">
      <button type="button" class="ctaPrimary" data-do="go:home">进入研究工作台</button>
      <button type="button" class="ctaGhost" data-do="go:samples">探索人口样本库</button>
     </div>
    </div>
   </div>
   <div class="scrollCue" aria-hidden="true"><span>SCROLL</span><i></i></div>
  </section>

  <!-- Act 2: Push into Individual Interaction -->
  <section class="chapter actStatement alignLeft">
   <div class="brandInner">
    <h2 class="poeticLine" data-reveal>每一个个体，都是社会的一部分。</h2>
   </div>
  </section>

  <!-- Act 3: Open Interactive Intervention -->
  <section class="chapter actStatement alignRight">
   <div class="brandInner">
    <div class="act3Wrap" data-reveal>
     <h2 class="poeticLine">如果改变一个条件，社会会如何演化？</h2>
     <p class="quietCue">点击人物或公共空间以体验模拟干预</p>
    </div>
   </div>
  </section>

  <!-- Act 4: Pullback to Parallel Experimental Worlds -->
  <section class="chapter actClosing">
   <div class="brandInner closingInner" data-reveal>
    <h2 class="poeticLine">探索社会的不同可能。</h2>
    <button type="button" class="ctaPrimary" data-do="go:home">进入研究工作台</button>
   </div>
  </section>
 </div>

 <div class="sandboxRail" aria-hidden="true">
  <div class="railTicks">
   <span class="rTick on"></span><span class="rTick"></span><span class="rTick"></span><span class="rTick"></span>
  </div>
 </div>
 </div>`
}

let sandbox=null,revealObs=null,scrollHandler=null

export function unmountBrand(){
 if(sandbox){sandbox.dispose();sandbox=null}
 if(revealObs){revealObs.disconnect();revealObs=null}
 if(scrollHandler){window.removeEventListener('scroll',scrollHandler);scrollHandler=null}
}

export function mountBrand(){
 unmountBrand()
 const container=document.getElementById('sandbox3d')
 if(!container)return
 window.scrollTo(0,0)

 const ticks=Array.from(document.querySelectorAll('.railTicks .rTick'))
 scrollHandler=()=>{
   const doc=document.documentElement
   const maxScroll=Math.max(1,doc.scrollHeight-window.innerHeight)
   const p=Math.max(0,Math.min(1,window.scrollY/maxScroll))
   sandbox?.setScrollProgress(p)
   const activeCh=p<0.22?0:p<0.54?1:p<0.82?2:3
   ticks.forEach((d,i)=>d.classList.toggle('on',i===activeCh))
 }
 window.addEventListener('scroll',scrollHandler,{passive:true})

 const targets=document.querySelectorAll('.brand [data-reveal]')
 if(targets.length){
   if('IntersectionObserver' in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     revealObs=new IntersectionObserver(entries=>{
       for(const en of entries){
         en.target.classList.toggle('shown',en.isIntersecting)
       }
     },{threshold:0.12})
     targets.forEach(el=>revealObs.observe(el))
   }else{
     targets.forEach(el=>el.classList.add('shown'))
   }
 }

function renderStaticFallback(container){
 container.classList.add('fallbackBg')
 container.innerHTML=`<svg class="fallbackScene" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
   <radialGradient id="sbGlow" cx="68%" cy="48%" r="48%">
    <stop offset="0%" stop-color="#8DABFF" stop-opacity=".22"/>
    <stop offset="55%" stop-color="#B6A1E9" stop-opacity=".08"/>
    <stop offset="100%" stop-color="#0E0E10" stop-opacity="0"/>
   </radialGradient>
   <pattern id="sbGrid" width="48" height="48" patternUnits="userSpaceOnUse">
    <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(245,245,247,.04)" stroke-width="1"/>
   </pattern>
  </defs>
  <rect width="1200" height="760" fill="#0E0E10"/>
  <rect width="1200" height="760" fill="url(#sbGrid)"/>
  <rect width="1200" height="760" fill="url(#sbGlow)"/>
  <g transform="translate(820,380)">
   <ellipse cx="0" cy="0" rx="255" ry="150" fill="none" stroke="rgba(141,171,255,.18)" stroke-dasharray="4 6"/>
   <ellipse cx="0" cy="0" rx="165" ry="96" fill="rgba(36,38,48,.55)" stroke="rgba(141,171,255,.32)"/>
   <ellipse cx="0" cy="0" rx="76" ry="44" fill="rgba(141,171,255,.10)" stroke="rgba(255,225,168,.42)"/>
   <g stroke="rgba(141,171,255,.34)" stroke-width="1.2">
    <line x1="-185" y1="-92" x2="0" y2="0"/><line x1="185" y1="-92" x2="0" y2="0"/>
    <line x1="-185" y1="92" x2="0" y2="0"/><line x1="185" y1="92" x2="0" y2="0"/>
    <line x1="-185" y1="-92" x2="185" y2="-92" stroke-opacity=".2"/>
    <line x1="-185" y1="92" x2="185" y2="92" stroke-opacity=".2"/>
   </g>
   <g>
    <circle cx="0" cy="0" r="10" fill="#FFE1A8"/><circle cx="-185" cy="-92" r="8" fill="#8DABFF"/>
    <circle cx="185" cy="-92" r="8" fill="#B6A1E9"/><circle cx="-185" cy="92" r="8" fill="#76D6B8"/>
    <circle cx="185" cy="92" r="8" fill="#F28B74"/>
    <circle cx="-86" cy="-42" r="5" fill="#F6D479"/><circle cx="94" cy="-34" r="5" fill="#76D6B8"/>
    <circle cx="-64" cy="54" r="5" fill="#EA9AB2"/><circle cx="78" cy="48" r="5" fill="#8DABFF"/>
    <circle cx="-132" cy="8" r="4.5" fill="#F4A973"/><circle cx="136" cy="12" r="4.5" fill="#B6A1E9"/>
   </g>
   <g fill="#9AA6C4" font-family="ui-monospace,Menlo,sans-serif" font-size="11" text-anchor="middle">
    <text x="0" y="28">公共信息广场</text>
    <text x="-185" y="-110">数字人口街区</text>
    <text x="185" y="-110">算法分发中枢</text>
    <text x="-185" y="118">社区公共客厅</text>
    <text x="185" y="118">协同观测亭</text>
   </g>
  </g>
 </svg><div class="fallbackTag">静态概念视图 · WebGL 不可用时自动降级</div>`
}

 createSandbox3D(container,{
   onFallback(){
     renderStaticFallback(container)
   }
 }).then(ctrl=>{
   if(!document.getElementById('sandbox3d')){ctrl?.dispose();return}
   sandbox=ctrl
   scrollHandler?.()
 })
}
