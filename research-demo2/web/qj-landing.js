/* Public landing interactions only. No research data, case storage or model access. */
(() => {
  const cover = document.querySelector('#cover.qj-cover');
  if (!cover || !document.body.classList.contains('qj-landing')) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const behavior = () => reduced.matches ? 'auto' : 'smooth';
  cover.removeAttribute('tabindex');
  cover.setAttribute('aria-label', '青境--QINGJING SocialSim 品牌首页');
  const header = cover.querySelector('.qj-header');
  const tools = header.querySelector('.qj-tools');
  tools.insertAdjacentHTML('afterbegin', '<nav class="qjl-nav" aria-label="项目介绍"><a href="#background">项目背景</a><a href="#questions">研究问题</a><a href="#approach">研究流程</a></nav>');
  tools.insertAdjacentHTML('beforeend', '<button type="button" class="qjl-nav-enter" data-enter-system>进入系统 →</button>');
  cover.querySelector('.qj-platform').insertAdjacentHTML('afterend', '<a class="qjl-scroll-cue" href="#background">了解项目背景 <span aria-hidden="true">↓</span></a>');
  const navigation = [...document.querySelectorAll('.qjl-nav a')];
  const sections = navigation.map(a => document.querySelector(a.getAttribute('href')));
  let scrollFrame = 0;
  function updateHeader() {
    scrollFrame = 0;
    header.classList.toggle('is-scrolled', window.scrollY > 56);
    let current = -1;
    sections.forEach((section, index) => { if (section.getBoundingClientRect().top <= 190) current = index; });
    navigation.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', () => { if (!scrollFrame) scrollFrame=requestAnimationFrame(updateHeader); }, {passive:true});
  updateHeader();
  document.addEventListener('focusin',event=>event.target.closest?.('.reveal-pending')?.classList.remove('reveal-pending'));

  // Reveal once; all text remains visible if motion is disabled or JS fails.
  if ('IntersectionObserver' in window && !reduced.matches) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.remove('reveal-pending'); revealObserver.unobserve(entry.target); } });
    }, {threshold: .08});
    document.querySelectorAll('[data-reveal]').forEach(el => { el.classList.add('reveal-pending'); revealObserver.observe(el); });
    reduced.addEventListener('change', () => { if (reduced.matches) { document.querySelectorAll('.reveal-pending').forEach(el=>el.classList.remove('reveal-pending')); revealObserver.disconnect(); } });
  }

  const titles=['异质数字青年','信息接触与社会互动','治理情景与演化轨迹'];
  const captions=['人口属性 · 社会关系 · 记忆与经历','社会事件 · AI 内容 · 算法推荐','方案设计 · 轨迹比较 · 证据简报'];
  const questions=[...document.querySelectorAll('[data-question]')];
  function selectQuestion(index) {
    questions.forEach((button,i) => {
      const selected=i===index;
      button.setAttribute('aria-expanded',String(selected));
      button.closest('.qjl-question').classList.toggle('active',selected);
      document.getElementById(button.getAttribute('aria-controls')).hidden=!selected;
      button.querySelector('i').textContent=selected?'−':'+';
    });
    document.querySelector('[data-question-scene]').dataset.questionScene=String(index);
    document.getElementById('qjl-visual-title').textContent=titles[index];
    document.getElementById('qjl-visual-copy').textContent=captions[index];
    document.querySelectorAll('.qjl-scene-dots i').forEach((dot,i)=>dot.classList.toggle('active',i===index));
  }
  questions.forEach((button,index)=> {
    button.addEventListener('click',()=>selectQuestion(index));
    button.addEventListener('keydown',event=> {
      const directions={ArrowDown:1,ArrowUp:-1,Home:-index,End:questions.length-1-index};
      if (!(event.key in directions)) return;
      event.preventDefault();
      questions[(index+directions[event.key]+questions.length)%questions.length].focus();
    });
  });

  const track=document.querySelector('.qjl-track');
  const cards=[...track.querySelectorAll('.qjl-step')];
  const previous=document.getElementById('qjl-prev');
  const next=document.getElementById('qjl-next');
  function updateTrack() {
    const max=track.scrollWidth-track.clientWidth;
    const progress=max>0?Math.min(1,Math.max(0,track.scrollLeft/max)):0;
    previous.disabled=track.scrollLeft<2;
    next.disabled=track.scrollLeft>=max-2;
    const bounds=track.getBoundingClientRect();
    const visible=cards.map((card,index)=>({index,rect:card.getBoundingClientRect()}))
      .filter(({rect})=>Math.min(rect.right,bounds.right)-Math.max(rect.left,bounds.left)>rect.width*.55);
    const first=(visible[0]?.index??0)+1;
    const last=(visible.at(-1)?.index??0)+1;
    const format=value=>String(value).padStart(2,'0');
    document.getElementById('qjl-card-count').textContent=(first===last?format(first):format(first)+'–'+format(last))+' / 05';
    document.querySelector('.qjl-track-progress').style.setProperty('--track-progress',(progress*400)+'%');
  }
  function move(direction) {
    const gap=parseFloat(getComputedStyle(track).gap)||20;
    track.scrollBy({left:direction*(cards[0].getBoundingClientRect().width+gap),behavior:behavior()});
  }
  previous.addEventListener('click',()=>move(-1));
  next.addEventListener('click',()=>move(1));
  track.addEventListener('keydown',event=> {
    if (event.key==='ArrowLeft'||event.key==='ArrowRight') {event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}
  });
  track.addEventListener('scroll',updateTrack,{passive:true});
  new ResizeObserver(updateTrack).observe(track);
  updateTrack();
})();
