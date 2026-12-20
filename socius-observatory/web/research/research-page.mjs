// Research & Validation entry (#research) — calm, concise, strictly factual.
// Zero internal file paths, zero team track names, zero fabricated papers/DOIs/metrics.
import {btn,dot} from './ui.mjs'
import {header} from './core.mjs'

export function researchPage(s){
 return `${header(s)}
 <main class="scroll grow" id="researchMain">
  <div class="rvWrap">
   <header class="rvHero">
    <h1>面向数字平台研究的社会模拟实验仪器</h1>
    <p class="rvLead">SOCIUS 帮助传播学、社会学、心理学与计算社会科学研究者构建可控的算法与社区环境，开展实验预演、观察群体演化，并审慎核查模拟结果的适用边界。</p>
    <div class="row wrap gap" style="margin-top:16px">
     ${btn('newProject','开始设计平台实验','design','btn primary')}
     ${btn('go:home','前往研究工作台','grid','btn')}
     ${btn('historical:jiangxi','查看历史模拟归档','studio','btn')}
    </div>
   </header>

   <section class="rvSec">
    <div class="rvSecHead">
     <h2>两类清晰分离的研究工作流</h2>
     <small>使用模拟功能无需每次提供真人实验数据</small>
    </div>
    <div class="rvTwoCol">
     <article class="rvCard accentBlue">
      <span class="rvTag blue">平台研究者工作流</span>
      <h3>机制探索、实验预演与干预筛选</h3>
      <p>在投入正式真人研究之前，研究者可以操控平台线索、推荐规则与信息干预，预览智能体实际接收的输入条件，比较不同实验设想的可能演化方向。</p>
     </article>
     <article class="rvCard accentTeal">
      <span class="rvTag teal">平台自身方法验证工作流</span>
      <h3>通过复现已有实证研究检验方法边界</h3>
      <p>研究团队通过复现已发表的数字平台真人实验，评估不同人口构建、环境表征与模型选择在多大程度上能够对齐真人趋势，并明确模拟失效的条件。</p>
     </article>
    </div>
   </section>

   <section class="rvSec">
    <div class="rvSecHead">
     <h2>核心方法学问题</h2>
    </div>
    <div class="rvQuestionGrid">
     <div class="rvQItem"><span class="mono">01</span><div><b>真实性边界</b><p>平台界面线索的纯文本表征、结构化字段与视觉界面之间会产生怎样的行为偏差？</p></div></div>
     <div class="rvQItem"><span class="mono">02</span><div><b>最小充分建模条件</b><p>在特定研究任务中，哪些人口属性与互动机制是必要的，如何在保证效度的前提下控制成本？</p></div></div>
     <div class="rvQItem"><span class="mono">03</span><div><b>实证效度与失效诊断</b><p>如何对照已有真人研究检验均值、处理效应方向与子群体异质性，并及时发现模拟失真？</p></div></div>
     <div class="rvQItem"><span class="mono">04</span><div><b>研究者主导权</b><p>AI 如何辅助配置实验与检查潜在混淆，同时确保理论判断与证据解释始终由研究者掌握？</p></div></div>
    </div>
   </section>

   <section class="rvSec">
    <div class="rvSecHead">
     <h2>历史模拟归档与方法验证进展</h2>
     <small>严格区分历史模拟实验与已通过真人对照验证的成果</small>
    </div>
    <div class="rvTwoCol">
     <article class="rvCard">
      <span class="rvTag slate">历史模拟实验 · 未完成真人对照效度验证</span>
      <h3>可在线只读回放的历史案例</h3>
      <div class="rvArchiveRow">
       <div>
        <b>江西公共事件 · 官方通报时机模拟</b>
        <p>50 名脱敏成员 × 3 组配对（无通报 / 早通报 / 晚通报），观察信息接触与来源引用变化。</p>
       </div>
       <div class="row" style="gap:6px">${btn('historical:jiangxi','回放','studio','btn')}${btn('historicalAnalysis:jiangxi','分析','chart','quiet')}</div>
      </div>
      <div class="rvArchiveRow">
       <div>
        <b>青年求职困境与社会支持 · 2×2 因子模拟</b>
        <p>50 名调查衍生青年样本 × 4 组条件，探索不同困境归因与支持类型下的情绪与互动变化。</p>
       </div>
       <div class="row" style="gap:6px">${btn('historical:employment','回放','studio','btn')}${btn('historicalAnalysis:employment','分析','chart','quiet')}</div>
      </div>
     </article>

     <article class="rvCard">
      <span class="rvTag amber">${dot('#B45309')}进行中</span>
      <h3>实证复现与技术报告筹备</h3>
      <div class="rvAgendaList" style="margin-top:10px">
       <div class="rvAgendaItem"><b>已有数字平台真人实验模拟复现（2–3 项）</b><span class="rvTag amber">进行中</span></div>
       <div class="rvAgendaItem"><b>点赞可见性等平台线索操控敏感性评估</b><span class="rvTag amber">进行中</span></div>
       <div class="rvAgendaItem"><b>平台方法与系统技术报告</b><span class="rvTag amber">筹备中</span></div>
      </div>
      <p class="rvHonestFoot">待完成实证复核后，将公开对应实验协议与验证数据；本页不展示未发表结论或虚构指标。</p>
     </article>
    </div>
   </section>

   <section class="rvSec">
    <div class="rvSecHead">
     <h2>适用边界与已知局限</h2>
    </div>
    <article class="rvCard">
     <ul style="margin:0">
      <li><b>不替代真人实证证据</b>：社会模拟适合理论探索、方案排查与干预预演，不能直接等同于现实人群的因果结论。</li>
      <li><b>随机性与模型先验</b>：单次模拟受随机种子与基座模型影响，正式研究建议开展多种子重复并结合输入审计。</li>
      <li><b>环境表征边界</b>：当前「点赞数量可见性」已打通后端输入控制；其余部分视觉线索与图文模态暂仅作界面预览与方案记录，未向大模型发送图像。</li>
      <li><b>隐私与脱敏原则</b>：公开展示的历史样本与文本均经匿名化处理与自动化隐私检查，不含原始账号标识。</li>
     </ul>
    </article>
   </section>
  </div>
 </main>`
}
