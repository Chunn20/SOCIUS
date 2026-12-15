# 青境 Research 2.0 · Phase 1

面向数字平台和在线社区研究的桌面原型。可以从研究问题创建项目，也可以直接查看江西公共事件的三组同步回放。

**江西案例为独立合成演示。** 当前工作区没有可用的已提交模型结果。演示中的人名、身份、发言、通报、记忆与分数均由本地规则构造，不能作为江西事件的实证材料或干预效果证据。

[交互录屏（WebM，1440 × 900）](demo.webm) · [开发进度](../DEVELOPMENT_PROGRESS.md) · [Phase 0 设计依据](../docs/research/demo2_technical_audit/04_demo2_product_design.md)

## 启动与回退

在原项目根目录执行以下命令，或在 macOS 运行 [start.command](start.command)。请保留本目录与原项目的相对位置，使用原项目可用的 Python 环境。本机用 Python 3.13 验证启动。

```sh
python3 -B research-demo2/serve.py
```

- [品牌首页](http://127.0.0.1:4341/) · [工作台](http://127.0.0.1:4341/#home) · [控制室](http://127.0.0.1:4341/#studio) · [结果分析](http://127.0.0.1:4341/#analysis)
- 只监听本机。端口占用时可加 `--port 4342`，用对应地址访问。浏览器保存空间按来源区分，更换端口、主机名或浏览器会切换本地项目库。原项目在原地址仍可读取。
- [旧版入口](http://127.0.0.1:4341/index.html) 保留原版首页和登录流程，使用副本中的前端与案例库。需要访问原始案例库时，运行 `python3 -B scripts/serve_platform.py --port 4340` 并打开 [原始服务](http://127.0.0.1:4340/)。停止某一服务在对应终端按 Ctrl+C。无需覆盖文件或迁移结果。
- 新工作台只请求同源 GET。旧版保留原完整操作能力，提交模型任务可能产生费用。演示无需填写密钥、启动任务或连接外部模型。不要将本机开发服务公开到网络。

## 建议演示路线

1. 从首页进入工作台，选「江西公共事件 · 通报时机研究」。先看问题探索与理论框架，在研究设计中查看已组合的方法、对象、环境、实验条件和测量指标。设计笔记与回放参数分开保存。也可另建项目，不会替换示范项目。
2. 到预测试切换访谈和问卷。点击「运行预测试」，检查引导性表达、复合提问、重复和时间范围。修改文本后再检查，可回查旧材料。研究助手提供线索、预设对话和手动触发的本地任务。
3. 打开控制室，默认在早通报组 t4。点通报、评论或头像，检查作者与原始记录。选择林语安，切换个人接触、行为、记忆、测评。拖回 t3，通报消失。使用 2× 回放跨过 t4，暂停并切至关系网络，选节点或一跳邻居。
4. 切到平行实验，点击 t8 旗标。三组共用时间步和当前成员 ID。点击每列的行为看原始证据，或进入单组。时间轴的旗标表示计划，正文、统计和记忆取自已经提交的对应步。
5. 结果分析中选「评论与回复」，点击曲线点或差异条，查看对应行为并回到个体。曲线重合时可从下方表格逐组回查。保存分析摘录，导出 SVG 与截至当前步的统计 CSV。运行记录中可导出配置摘要 JSON，或恢复以往合成参数。
6. 研究数据中试用合成样表，或导入脱敏 CSV / JSON。到报告生成一版草稿，编辑并下载 Markdown。切回之前的项目确认材料保留。所有模块均可直接进入。

## 实现与边界

| 模块 | 本版可用 | 边界 |
|---|---|---|
| 项目与设计 | 创建、编辑、多项目切换、问题候选、理论、五种方法组合、渐进配置、即时摘要、刷新恢复 | `localStorage` 键为 `qingjing.research.v2`。`projects.mjs` 的 store 是持久化替换点。无云同步、协作或权限管理 |
| 材料与助手 | 访谈和问卷逐行检查、历史记录、按阶段展示建议、手动生成候选和报告 | 规则与预设交互，未接入真实模型。在线实验提供条件设计，未开放招募、随机分组、正式问卷分发 |
| 研究数据 | UTF-8 CSV 或 JSON 对象数组，前 20 行、有效与缺失计数、不同值数、纯数值列均值及范围 | 单文件 ≤ 1 MiB、100 列、10 万单元格。仅存一份表格预览和统计，替换需确认。未做文本挖掘和统计推断 |
| 模拟 | 社区帖、评论与多层回复、行为增量、检查器、SVG 关注边与当步互动、平行条件、回放与跟随 | 仅观察和回放。播放、暂停、单步、1× / 2× / 4× 均只影响浏览器。后台任务由原平台管理。网络最多展示 80 人，可搜索替换显示成员 |
| 分析与报告 | 趋势、当步差值、题项分布、行为回查、配置与图表导出、多版本 Markdown | 差值相对首组。按步汇总，缺失不插补。江西专用配对分析沿用原版。未开发高级建模、GUI Agent 或 3D |

## 数据来源与审计

- **合成演示**由 [frames.mjs](web/research/frames.mjs) 生成，默认 24 人、12 步、早 t4、晚 t8、种子 42。可调整为 8–50 人、4–24 步，满足 2 ≤ 早期 < 晚期 ≤ 总步数。内容、行为强度和测评分数按预设规则变化。新项目需显式加载示例，研究问题与上传表格不会自动生成模拟行为。
- **导入记录**复用原 [parseRunFiles](web/socialsim/data.mjs)。选择单个运行根目录，含配置、`initialization/scale.json`、初始状态和连续的 `snapshots/000000/state.json` 等文件，以及含 t0 测评的逐步 JSONL。上限 80 MiB。要求用户、步号、记录 ID 及日志格式兼容。只处理标准主量表目录，江西含附加量表的多组记录优先通过后端打开。导入动作本身不能验证模型来源。
- **后端运行记录**通过现有 [RunService](../socialsim/platform.py) 和 `GET /api/v1/runs`、`GET /api/v1/runs/{id}` 读取。仅按共同 experimentId 组合，进行中每 5 秒刷新。未提交组保留占位，断开时保留上一份快照。实际模型、输入与运行条件应以原任务的审计记录为准。模型输出不能当真人观测。
- 检查器只读取当前步状态及该步以前的日志。曝光按 exposures 中 exposed 标记计次，浏览按其中 browsed 计次。通报送达须有 delivered 标记，帖子上按用户去重。个人输入还可能含互动消息。行为总量仅计 executed，活跃按成员去重。历史图表按观察截止截断。保存的摘录只有在来源 ID 一致且时间不晚于当前步时才会进入新草稿，旧草稿不自动改写。
- 模拟目录与远端快照仅在内存，刷新或切项目后需重新打开。项目保存配置摘要、材料、预览、摘录与报告。浏览器本地存储没有加密，请只使用有权处理的脱敏数据，重要报告及时导出。运行配置摘要不是完整的可重跑引擎配置。

## 视觉与验收材料

| 页面 | 原版 | 新版 |
|---|---|---|
| 首页 | [原品牌页](screenshots/before/brand.png) | [青境 Research](screenshots/after/brand.png) |
| 工作台 | [原工作台](screenshots/before/workspace.png) | [研究项目](screenshots/after/home.png) · [问题探索](screenshots/after/questions.png) |
| 设计 | [原配置](screenshots/before/design.png) | [方法](screenshots/after/design.png) · [实验条件](screenshots/after/conditions.png) · [预测试](screenshots/after/pilot-complete.png) |
| 控制室 | [原运行页](screenshots/before/studio.png) | [1280 × 800](screenshots/after/studio-1280.png) · [1440 × 900](screenshots/after/studio-1440.png) · [1920 × 1080](screenshots/after/studio-1920.png) |
| 观察 | — | [关系网络](screenshots/after/network.png) · [三组对照](screenshots/after/parallel.png) · [记忆](screenshots/after/memory.png) |
| 分析 | — | [行为趋势](screenshots/after/jiangxi-results.png) · [测评分布](screenshots/after/distributions.png) · [证据](screenshots/after/evidence.png) |
| 产出 | — | [导入数据](screenshots/after/data-import.png) · [报告](screenshots/after/report-ready.png) · [助手](screenshots/after/copilot.png) |

原版主要问题是工作台空指标占用首屏、运行信息分散。新版在 [system.css](web/research/system.css) 与 [ui.mjs](web/research/ui.mjs) 统一设定字体、色彩、间距、状态、SVG 图标和头像。首页用原创曲线，工作台以项目和编辑区为主，控制室用三栏和固定时间轴。品牌标识沿用项目自有文件。未添加第三方运行依赖，未复制外部项目代码或素材。

本目录是独立前端工作副本。原工作区没有 Git 仓库。静态入口是 `web/research.html`，需保留整个 `web` 下的依赖路径。`web/server.py` 的静态扩展白名单已支持 HTML、MJS、JS、CSS、SVG、JSON。副本的 `.gitignore` 排除案例库、环境与缓存。原始服务首次启动初始化了空案例库索引，未改引擎或历史数据。

## 复测记录 · 2026-12-16

在项目根目录执行。第一条使用 Node，第二条使用安装了 Playwright 与 Chromium 的测试环境，保持 4341 服务运行。本机的测试解释器是 `/opt/anaconda3/envs/scrapy310/bin/python`。这些工具不参与 Demo 运行。

```sh
node --experimental-global-webcrypto --experimental-default-type=module research-demo2/qa/contracts.mjs
python3 -B research-demo2/qa/browser.py screens.py studio.py flow.py sources.py boundaries.py video.py
```

| 校验 | 结果 |
|---|---|
| 模块语法与合成数据 | 全部新 MJS 通过语法检查。8、24、50 人样本的通报前一致性、逐步计数、消息链接、帖子与评论时间、表格异常解析通过 |
| 三种桌面窗口 | Chromium 在 1280 × 800、1440 × 900、1920 × 1080 检查首页和各模块。首屏可同时看到关系图、主要信息流、检查器和时间条 |
| 完整流程 | 新建与编辑、刷新恢复、切换项目、组合方法、预测试、CSV / JSON 替换、助手、Markdown 编辑与下载通过 |
| 模拟与结果 | 节点选择、搜索、楼层联动、个人输入、面板折叠、倍速、拖动、关键事件、跨组回查、分析截止、参数隔离、导出配置 JSON / CSV / SVG、旧版入口通过 |
| 外部数据接口 | 临时合成文件通过原 Python RunService 读取。以含相对路径的 FileList 测试目录解析，以浏览器拦截的 GET 响应验证跟随、回看、异步分组和迟到基线。系统目录选择窗口和完整真实模型运行未验证 |
| 演示与安全 | 录屏在 Chromium 中解码并开始播放。组合回归无未捕获页面异常，未发起写请求或外部模型请求。原工作区 128 项基线文件哈希一致 |

`qa/before.py` 针对 4340 原版单独采集改造前页面。`python3 -B research-demo2/qa/browser.py record.py` 可重新录制交互，运行后将更新录屏。截图和视频使用隔离浏览器上下文。桌面 Chromium 以外的浏览器、移动端与大规模长任务仍待验证。

### 后续优先级

1. 用研究者授权的脱敏江西三组完整归档核对广播、附加测评、配对口径及运行身份。先校验统计与原版一致性，再增加推断图表。
2. 增加项目备份、权限与服务端持久化。长任务按时间步增量读取，降低重复传输和内存开销。
3. 在保留研究者确认步骤的前提下评估真实助手和预测试模型。为每次调用记录材料版本、模型、预算和输出来源。
