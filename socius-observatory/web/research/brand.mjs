import {logo} from "./ui.mjs"
import {createSandbox3D} from "./sandbox3d.mjs"

export function brand(){
 return `<div class="brand" id="brandScroll">
 <div id="sandbox3d" class="sandbox3d" aria-label="SOCIUS 三维微缩社会交互场景"></div>
 <div class="brandScrim" aria-hidden="true"></div>

 <header class="brandHeader"><div class="brandInner spread">${logo}
  <nav class="brandNav row" aria-label="官网导航">
   <a href="#brand" data-brand-scroll="top">首页</a>
   <a href="#actDeconstruct" data-brand-scroll="actDeconstruct">平台功能</a>
   <a href="#brandCases" data-brand-scroll="brandCases">研究案例</a>
   <a href="#research">研究与验证</a>
   <button type="button" class="navCta" data-do="go:home">进入工作台</button>
  </nav>
 </div></header>

 <div class="brandChapters">
  <!-- SCENE 1: HERO -->
  <section class="chapter actHero" id="actHero">
   <div class="brandInner">
    <div class="heroCopy">
     <h1 class="sociusMark">SOCIUS</h1>
     <p class="brandSubEn">Human–AI Collaborative Social Research</p>
     <p class="heroZh">人智协同社会计算实验平台</p>
     <p class="tagline" aria-label="One society. Many possibilities.">
      <span class="tl1">One society.</span>
      <span class="tl2">Many possibilities.</span>
     </p>
     <p class="heroLead">构建可控的算法社会，让研究者与智能体协同设计实验，探索数字环境如何塑造个体行为与群体演化。</p>
     <div class="heroActions row wrap">
      <button type="button" class="ctaPrimary" data-do="go:home">进入研究工作台</button>
      <button type="button" class="ctaGhost" data-brand-scroll="brandCases">探索研究案例</button>
     </div>
    </div>
   </div>
   <div class="scrollCue" aria-hidden="true"><span>SCROLL</span><i></i></div>
  </section>

  <!-- SCENE 2: 解构社会 -->
  <section class="chapter actNarrative" id="actDeconstruct">
   <div class="brandInner">
    <div class="actCopy" data-reveal>
     <h2 class="actTitle">解构社会</h2>
     <p class="actEn">Decoding Society</p>
     <p class="actLead">从个体的经历、行为与关系中，理解社会如何运转。</p>
     <div class="actLinks">
      <button type="button" class="editorialLink" data-do="go:samples">探索数字人口样本库</button>
     </div>
    </div>
   </div>
  </section>

  <!-- SCENE 3: 构建社会 -->
  <section class="chapter actNarrative" id="actConstruct">
   <div class="brandInner">
    <div class="actCopy" data-reveal>
     <h2 class="actTitle">构建社会</h2>
     <p class="actEn">Modeling Society</p>
     <p class="actLead">让不同的个体在可控的数字环境中相遇、互动与演化。</p>
    </div>
   </div>
  </section>

  <!-- SCENE 4: 实验社会 (STICKY CINEMATIC RUNWAY FOR PARALLEL FORK) -->
  <section class="chapter actFork" id="actFork">
   <div class="forkSticky">
    <div class="brandInner forkInner">
     <div class="forkHeader" data-reveal>
      <h2 class="actTitle">实验社会</h2>
      <p class="actEn">Experimenting with Society</p>
      <p class="actLead">改变一个条件，探索同一个社会的不同可能。</p>
     </div>
     <div class="forkFooter" data-reveal>
      <button type="button" class="forkTrigger" id="brandForkPulse"><i aria-hidden="true"></i><span>同步投放一次信息</span></button>
     </div>
    </div>
   </div>
  </section>

  <!-- Quiet breathing space while twin worlds dissolve cleanly into pure charcoal -->
  <div class="closingBreath" aria-hidden="true"></div>

  <!-- SCENE 5: 品牌宣言收尾 + 学术索引式研究案例（纯净炭黑背景） -->
  <section class="chapter actClosing" id="actClosing">
   <div class="brandInner closingWrap">
    <div class="manifestoBlock" data-reveal>
     <h2 class="manifestoTitle">
      <span class="mChunk">从解构社会，</span><span class="mChunk">到构建社会，</span><span class="mChunk">再到实验社会。</span>
     </h2>
     <p class="tagline manifestoTagline" aria-label="One society. Many possibilities.">
      <span class="tl1">One society.</span>
      <span class="tl2">Many possibilities.</span>
     </p>
     <div class="heroActions row wrap" style="justify-content:center">
      <button type="button" class="ctaPrimary" data-do="go:home">进入研究工作台</button>
      <button type="button" class="ctaGhost" data-brand-scroll="brandCases">探索研究案例</button>
     </div>
     <div class="manifestoSubLink">
      <button type="button" class="editorialLink quiet" data-do="go:research">了解模拟方法与研究验证</button>
     </div>
    </div>

    <div class="journalIndex" id="brandCases" aria-label="已有历史研究案例" data-reveal>
     <article class="journalItem">
      <div class="jiMain">
       <h3 class="jiQuestion">官方通报介入得更早，是否真的改变网络讨论的演化路径？</h3>
       <p class="jiMeta">江西公共事件中的官方通报时机实验 · 三组共享前缀配对设计</p>
      </div>
      <div class="jiActions">
       <button type="button" class="jiLink" data-do="caseBrief:jiangxi">研究背景</button>
       <button type="button" class="jiLink" data-do="historical:jiangxi">模拟回放</button>
       <button type="button" class="jiLink" data-do="historicalAnalysis:jiangxi">实验分析</button>
      </div>
     </article>

     <article class="journalItem">
      <div class="jiMain">
       <h3 class="jiQuestion">面对求职挫败，信息支持与情感支持如何影响青年的心理韧性？</h3>
       <p class="jiMeta">青年求职困境与社会支持实验 · 2×2 因子对照设计</p>
      </div>
      <div class="jiActions">
       <button type="button" class="jiLink" data-do="caseBrief:employment">研究背景</button>
       <button type="button" class="jiLink" data-do="historical:employment">模拟回放</button>
       <button type="button" class="jiLink" data-do="historicalAnalysis:employment">实验分析</button>
      </div>
     </article>
    </div>
   </div>
  </section>
 </div>

 <!-- Minimalist right scroll progress ticks (5 scenes) + quiet on-demand info popover -->
 <div class="sandboxRail">
  <div class="railTicks" aria-hidden="true">
   <span class="rTick on"></span><span class="rTick"></span><span class="rTick"></span><span class="rTick"></span><span class="rTick"></span>
  </div>
  <details class="brandHelp">
   <summary aria-label="交互与演示说明">?</summary>
   <div class="brandHelpPop">
    <p>点击人物可查看个体状态，悬停可在平行世界中同步追踪同一智能体，点击广场可触发信息传播示意。</p>
    <p>首页三维场景为概念交互演示，与工作台内真实历史实验记录相互独立。</p>
   </div>
  </details>
 </div>
 </div>`
}

let sandbox=null,revealObs=null,scrollHandler=null,clickHandler=null

export function unmountBrand(){
 if(sandbox){sandbox.dispose();sandbox=null}
 if(revealObs){revealObs.disconnect();revealObs=null}
 if(scrollHandler){window.removeEventListener('scroll',scrollHandler);scrollHandler=null}
 if(clickHandler){document.removeEventListener('click',clickHandler);clickHandler=null}
}

function renderStaticFallback(container){
 container.classList.add('fallbackBg')
 container.innerHTML=`<svg class="fallbackScene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
   <radialGradient id="sbGlow" cx="74%" cy="50%" r="42%">
    <stop offset="0%" stop-color="#9AB4FF" stop-opacity=".14"/>
    <stop offset="55%" stop-color="#C0ADEF" stop-opacity=".06"/>
    <stop offset="100%" stop-color="#0C0D11" stop-opacity="0"/>
   </radialGradient>
  </defs>
  <rect width="1440" height="900" fill="#0C0D11"/>
  <rect width="1440" height="900" fill="url(#sbGlow)"/>
  <g transform="translate(1050,455)">
   <ellipse cx="0" cy="0" rx="250" ry="144" fill="none" stroke="rgba(244,245,248,.06)"/>
   <ellipse cx="0" cy="0" rx="180" ry="104" fill="rgba(22,24,32,.62)" stroke="rgba(154,180,255,.24)"/>
   <ellipse cx="0" cy="0" rx="72" ry="42" fill="rgba(154,180,255,.07)" stroke="rgba(192,173,239,.34)"/>
   <g stroke="rgba(154,180,255,.22)" stroke-width="1.1">
    <line x1="-132" y1="-68" x2="0" y2="0"/><line x1="132" y1="-68" x2="0" y2="0"/>
    <line x1="-132" y1="68" x2="0" y2="0"/><line x1="132" y1="68" x2="0" y2="0"/>
   </g>
   <g>
    <circle cx="-132" cy="-68" r="5.5" fill="#8DA6EC"/>
    <circle cx="132" cy="-68" r="5.5" fill="#AF9CDD"/>
    <circle cx="-132" cy="68" r="5.5" fill="#87BCD4"/>
    <circle cx="132" cy="68" r="5.5" fill="#E48D7B"/>
    <circle cx="-62" cy="-32" r="4.2" fill="#E7B580"/>
    <circle cx="68" cy="-26" r="4.2" fill="#DC99AE"/>
    <circle cx="-48" cy="40" r="4.2" fill="#E4D199"/>
    <circle cx="60" cy="36" r="4.2" fill="#96B8AB"/>
   </g>
  </g>
 </svg>`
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
   const activeCh=p<0.10?0:p<0.28?1:p<0.47?2:p<0.80?3:4
   ticks.forEach((d,i)=>d.classList.toggle('on',i===activeCh))
   const root=document.getElementById('brandScroll')
   if(root){
     root.classList.toggle('inWideStage',p>0.46&&p<0.84)
     root.classList.toggle('inPureClosing',p>=0.84)
   }
 }
 window.addEventListener('scroll',scrollHandler,{passive:true})

 clickHandler=ev=>{
   const scBtn=ev.target.closest('[data-brand-scroll]')
   if(scBtn){
     ev.preventDefault()
     const targetId=scBtn.dataset.brandScroll
     if(targetId==='top'){window.scrollTo({top:0,behavior:'smooth'});return}
     const el=document.getElementById(targetId)
     if(el)el.scrollIntoView({behavior:'smooth',block:'start'})
     return
   }
   const forkBtn=ev.target.closest('#brandForkPulse')
   if(forkBtn){
     sandbox?.triggerForkPulse?.()
     const lbl=forkBtn.querySelector('span')
     if(lbl){
       lbl.textContent='已同步投放 · 观察两侧响应'
       clearTimeout(forkBtn._t)
       forkBtn._t=setTimeout(()=>{lbl.textContent='同步投放一次信息'},2400)
     }
   }
 }
 document.addEventListener('click',clickHandler)

 const targets=document.querySelectorAll('.brand [data-reveal]')
 if(targets.length){
   if('IntersectionObserver' in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     revealObs=new IntersectionObserver(entries=>{
       for(const en of entries){
         en.target.classList.toggle('shown',en.isIntersecting)
       }
     },{threshold:0.14})
     targets.forEach(el=>revealObs.observe(el))
   }else{
     targets.forEach(el=>el.classList.add('shown'))
   }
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
