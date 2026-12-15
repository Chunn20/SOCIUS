/* Presentation-only override. Original application markup and state are untouched. */
(() => {
  const cover = document.getElementById('cover');
  if (!cover) return;
  cover.dataset.originalTitle = document.title;
  document.title = '青境--QINGJING SocialSim';
  cover.classList.add('qj-cover');
  cover.setAttribute('aria-label', '青境--QINGJING SocialSim 品牌封面，点击进入系统');
  cover.innerHTML = `
    <div class="qj-atmosphere" aria-hidden="true">
      <div class="qj-ambient-light"></div>
      <svg class="qj-still-field" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="qj-haze"><stop stop-color="#487f75" stop-opacity=".22"/><stop offset="1" stop-color="#07100f" stop-opacity="0"/></radialGradient>
          <linearGradient id="qj-line" x2="1" y2="1"><stop stop-color="#93cdb8" stop-opacity="0"/><stop offset=".5" stop-color="#93cdb8" stop-opacity=".6"/><stop offset="1" stop-color="#93cdb8" stop-opacity="0"/></linearGradient>
        </defs>
        <ellipse cx="800" cy="750" rx="900" ry="500" fill="url(#qj-haze)"/>
        <g fill="none" stroke="url(#qj-line)" stroke-width=".65">
          <ellipse cx="800" cy="790" rx="760" ry="185" transform="rotate(-14 800 790)"/>
          <ellipse cx="800" cy="790" rx="710" ry="175" transform="rotate(-11 800 790)"/>
          <ellipse cx="800" cy="790" rx="690" ry="160" transform="rotate(12 800 790)"/>
          <ellipse cx="800" cy="790" rx="640" ry="150" transform="rotate(16 800 790)"/>
        </g>
      </svg>
      <canvas id="qj-field"></canvas>
      <div class="qj-vignette"></div>
    </div>
    <div class="qj-shell">
      <header class="qj-header">
        <div class="qj-brand" aria-label="青境--QINGJING SocialSim">
          <img src="assets/qingjing-mark.svg" width="42" height="42" alt="青境标志">
          <div class="qj-wordmark"><strong>青境<span class="qj-brand-separator">--</span></strong><span>QINGJING <b>SocialSim</b></span></div>
        </div>
        <div class="cover-tools qj-tools"></div>
      </header>
      <div class="qj-hero">
        <p class="qj-eyebrow"><span aria-hidden="true"></span>青年社会研究基础设施</p>
        <h1 class="qj-headline"><span>万千青春，</span><span>各有其境。</span></h1>
        <p class="qj-tagline"><span>看见个体的处境，</span><span>理解彼此交织的社会。</span></p>
        <p class="qj-description">基于青年社会心态研究，连接<span>群体观察</span>、<span>动态模拟</span>与<span>治理推演</span>，<br class="qj-desktop-break">探索<span>信息环境</span>和<span>社会互动</span>中的变化机制。</p>
        <button type="button" class="cover-enter qj-enter"><span>进入系统</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg></button>
        <p class="qj-platform">青年多智能体社会计算平台</p>
      </div>
      <footer class="qj-footer">
        <div class="qj-context"><span>人智共生社会环境</span><p>数字青年 · 群体演化 · 治理推演</p></div>
        <dl class="qj-facts">
          <div><dt>研究对象</dt><dd>异质数字青年群体</dd></div>
          <div><dt>动态状态</dt><dd>四维青年社会心态</dd></div>
          <div><dt>环境变量</dt><dd>AI 内容与算法推荐</dd></div>
          <div><dt>系统输出</dt><dd>演化轨迹与情景比较</dd></div>
        </dl>
      </footer>
    </div>
    <canvas class="cover-particles" aria-hidden="true"></canvas>`;
})();
