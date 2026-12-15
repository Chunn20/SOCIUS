# 03｜可视化技术选型与验证方案

2026-12-15 · [源码对照](02_open_source_comparison.md) · [控制室设计](04_demo2_product_design.md) · [依赖许可](06_licensing_and_dependencies.md)

**2–3 天版沿用现有技术栈**，采用浏览器 ES modules + 原生 DOM 帖流 + 现有 SVG 关系图和统计图 + CSS 过渡 + 现有 HTTP 轮询。首版新增前端运行时依赖 **0**。优先写好单步数据选择和局部渲染。若之后研究者需要频繁筛选、框选和探索多跳邻居，首个试点库选 Cytoscape.js，限在独立网络视图。

## 1. 判断依据

- `qingjing-socialsim-frontend-20261106/web/workspace.html` 直接加载浏览器模块。以下 `F/` 为其同级 `socialsim/`。`F/setup-pages.mjs:network` 已实现键盘可选的 SVG 环形关系图，绘图取前 80 人并保留选中者。80 是当前显示策略，不能当作性能上限或完整样本量。
- `configs/jiangxi_timing/full.json` 为 50 人、12 步，含 t0 共 13 个可能快照、7 个计划测评点。50 人的有向无自环关注图理论上可达 50 × 49 = 2,450 条边，**先控制边的可读性**。默认限制到选中者的一跳邻居，全量统计仍用完整记录。当前没有实测边数。
- `F/ui.mjs` 和 `F/distribution-chart.mjs` 指向 `web/redesign/qj-chart-redesign.js`，已有折线和评分分布。`web/redesign/chart-interaction-redesign.js` 有图例、指针及框选逻辑。`F/chart-export.mjs` 依赖特定 SVG 结构，换库还要重新验证导出。
- `socialsim/platform.py:RunService.view/dispatch` 产生含重复状态的完整历史，`F/app.mjs:pollRun/render` 可触发整页重绘。卡顿可能来自读取、JSON 解码、索引或 DOM 替换。先分段测量，再决定是否更换绘图库。

## 2. 八类候选

成本是基于当前无构建链、单人实现和保留现有交互的相对估计。性能栏列出处理负担与调优方向，未在青境做库间跑分。官方文档为各行技术依据。

| 技术 | 能解决什么 | 性能、适配与开发成本 | 决策 |
|---|---|---|---|
| [D3.js / d3-force](https://d3js.org/d3-force/simulation) | 高度自定义节点布局、传播轨迹、比例尺 | 力模拟会改变输入节点并迭代，需复制布局对象、锁定随机性及已有坐标。若只做布局，输出给现有 SVG 即可。缩放、选择、边命中仍需自写，成本中 | 暂缓。只有新的空间编码有明确研究解释且定制程度超过图组件时，再单用相关模块 |
| [Cytoscape.js](https://js.cytoscape.org/) | 有向多关系、邻域查询、选择、缩放和网络筛选 | 可在非 React 页面挂载。用 preset 坐标、稳定元素 ID、batch 更新和少量标签。复杂边型、密集标签和频繁重算布局仍有成本。需独立处理无障碍列表、销毁与导出，成本中 | **后续网络首选**。当一跳图已不满足多跳追踪或需要交互筛选时替换网络视图内部 |
| [Three.js](https://threejs.org/docs/pages/WebGLRenderer.html) / [R3F](https://r3f.docs.pmnd.rs/getting-started/installation) | 可旋转社会空间、实体拾取、空间演示 | Three 可直接用，[实例化](https://threejs.org/docs/pages/InstancedMesh.html) 可减少重复几何的绘制调用。仍需相机、遮挡处理、显存释放、文字与降级。R3F 还引入 React 渲染树与版本约束，成本高 | 本轮不做。将来若有可信第三维，用原生 Three 可选加载，失败回二维 |
| [PixiJS](https://pixijs.com/8.x/guides/concepts/performance-tips) | 大量持续移动的二维精灵与标记 | 可批绘精灵，频繁更新文字和纹理仍昂贵。需另做命中、可访问 DOM、坐标同步和导出，成本中高 | 当前以中文长文本与离散步进为主。仅在大规模二维动画实测瓶颈后试点 |
| [Framer Motion / Motion](https://motion.dev/docs/quick-start) | 面板进出、选中反馈、布局过渡 | 有不依赖 React 的 JS 入口。模板整页替换会销毁动画对象，先保证 DOM 稳定。JS 版成本低至中，React 路径成本高 | CSS 已能满足淡入、高亮和位移。暂不引入 |
| [GSAP Timeline](https://gsap.com/docs/v3/GSAP/Timeline/) | 多段编排、暂停、寻址、速率控制 | 动画进度和已提交时间步分属两套状态，跳步/换运行要取消旧时间线。成本中，另有[专门许可](https://gsap.com/standard-license) | 暂不引入。未来仅用于独立讲解动画，不能驱动研究数据 |
| [Apache ECharts](https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg/) | 多条件折线、热图、大量序列、联动缩放 | Canvas 与 SVG 可选。长序列和频繁更新先试 Canvas，小图与矢量导出先试 SVG。需统一空值、图例、可访问表格和导出，成本中 | 沿用已有图。若增加跨面板缩放、长时序或条件×条目热图，作为分析页单独试点 |
| [React Flow](https://reactflow.dev/learn) | 有端口、边和约束的实验流程编辑器 | 需要 React 组件环境，并自行实现图到配置的转换、校验、撤销和版本管理。画布节点还带 DOM 布局开销，成本高 | 当前流程线性且江西条件固定。采用分组表单与条件表，暂不开发节点画布 |

## 3. 最小实现边界

| 视图 | 复用与新增 | 更新规则 |
|---|---|---|
| 主帖流 | 复用 `F/ui.mjs:e/empty`、`run-pages.mjs` 中的原始记录入口，自写帖卡、回复树与变化摘要 | 用 run + post_id 作为卡片键，动作按记录号去重。只更新受影响卡片，长列表分页。读旧帖时显示“新增 N 条”，不强制滚动 |
| Agent 检查器 | 复用 `setup-pages.mjs` 画像字段与 `run-pages.mjs` 中 inputs/actions/memories 渲染思路 | 选中主体由外层持有。切换步号按 frame.state 读取。缺记录给出原因，不回填最新值 |
| 关系小图 | 抽出 `setup-pages.mjs:network` 的 SVG 节点、标签与键盘语义，新建固定位置表与边图层 | 每个初始池只排一次，选中仅加描边。实线箭头为关注，虚线带动作标签为本步互动。指针或键盘聚焦显示边证据。外部作者不自动变成 Agent |
| 统计与比较 | 沿用现有 SVG、`F/app.mjs:renderMindset/renderCompare`、`F/chart-export.mjs` | 仅在实际观测步放点，未安排测评与缺失分开。多条件固定相同量程、题项、步轴。旁列有效人数与可下载表 |
| 播放 | 复用 `F/run-pages.mjs:bindRun` 的单定时器及清理方式，独立维护当前步、最新步、速率、跟随状态 | 播放每次转到下一个存在的快照。CSS 只在相邻前进时短暂强调变化。跳步、反向、切组立即重建。遵循 [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) |

若引入 Cytoscape.js，先把 `state.users` 转为只含匿名 ID 和显示名的节点，`edges` 转为稳定的有向关注边，按行为类型和两端聚合临时边并保存回查键。图组件只接收投影，选择事件回传 user_id 或记录键，不直接读取服务或写入 run。按现有 CSS 容器显隐调用 resize，离开页面销毁实例。若试点失败，可退回 SVG 和邻居列表。

## 4. 性能与研究可用性验收建议

以下是**待验证目标**。先固定演示机器、浏览器、窗口尺寸和脱敏数据版本，记录节点、边、日志数、响应字节。不可将建议值宣传为已达到的性能。

1. 分别用 3 人 4 步、50 人 12 步的兼容记录。若只有示例，记录测试规模，标明界面测试。另测空帧、无互动、极密关注、长文本、超过 80 人截断等边界条件，压力夹具不参与研究结果展示。
2. 开发者工具分开记录网络/解码、生成索引、视图更新与绘制。预热后往返切步至少 30 次，建议本地缓存命中时输入至下一次可见更新 P95 ≤ 150 ms。连续 4× 播放不堆积定时器，切出页面后无残留刷新。
3. 若请求耗时接近或超过 5 秒轮询周期，先加轻量状态及按步读取。若 DOM 更新慢，先保留容器、折叠无关线程与边。若仅网络绘制超预算，再以同一数据、同一任务比较 SVG 与 Cytoscape.js。
4. 研究验收优先于动画。分别用键盘和鼠标选择一个 Agent、定位一次回复、验证原始记录、回到前一步。跨条件无串帧，折叠、筛选、隐藏节点不改变总体统计。关闭动画仍可从文字和图例读出相同结论。
5. 可选空间模式只有在同一研究任务下能提高定位准确率或缩短查证时间、且用户能解释坐标含义时再进入开发。即使上线也应保留信息流与列表作为默认入口。
