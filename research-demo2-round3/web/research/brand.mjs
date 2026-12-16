import {logo} from "./ui.mjs"
import {createSandbox3D} from "./sandbox3d.mjs"

export function brand(){
 return `<div class="brand" id="brandScroll">
 <div id="sandbox3d" class="sandbox3d" aria-label="SOCIUS 三维微缩社会交互装置"></div>
 <div class="brandScrim" aria-hidden="true"></div>

 <header class="brandHeader"><div class="brandInner spread">${logo}
  <nav class="brandNav row"><a href="#home">工作台</a><a href="#samples">样本库</a><a href="#design">实验设计</a><button type="button" class="navCta" data-do="go:home">进入研究工作台</button></nav>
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

 createSandbox3D(container,{
   onFallback(){
     container.classList.add('fallbackBg')
   }
 }).then(ctrl=>{
   if(!document.getElementById('sandbox3d')){ctrl?.dispose();return}
   sandbox=ctrl
   scrollHandler?.()
 })
}
