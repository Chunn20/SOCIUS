# 青境 Research 2.0 · Phase 1 开发续接
2026-12-15 至 2026-12-16 ｜按完成顺序追加，末条为最新状态。

## 执行范围
- [x] 已复核 Phase 0 六份报告。根目录无 Git 和 .gitignore，未发现 frontend-design、UI UX Pro Max、Impeccable。独立前端工作副本为 research-demo2/web，原版与后端保持独立。静态服务支持 .mjs、CSS、SVG 等。
- [x] 已启动原版 scripts/serve_platform.py，保存 screenshots/before 下首页、工作台和模拟运行页。设计页截图已补齐。原始服务启动自动初始化空 case-library。
- [x] 统一设计系统、控制室、合成案例与数据适配。
- [x] 多项目、探索、研究设计与方法、预测试、数据分析、报告、Copilot、品牌首页。
- [x] 浏览器三种尺寸、功能回归和交付说明。
- 当前观察：原版品牌页有鲜明暗色背景。工作台首屏大块空指标与同权重卡片占用空间，运行页将播放、主体和信息分离，无法同时看到关系与行为。新设计先建立画布、检查器和底部回放条。
- 约束：不发模型请求，不改原实验，不部署。真实结果目录为空，江西用明确标注的独立合成夹具。

## 01 · 设计基础已完成
- [x] web/research/system.css、ui.mjs 定义颜色、排版、空间、导航、表单、状态、图表色、原创 SVG 图标与头像。serve.py 已在 4341 启动，复用原始 RunService。
- 下一步实现独立合成夹具、只读帧选择器与控制室，随后做 Chromium 截图。

## 02 · 控制室已进入浏览器
- [x] frames.mjs 实现独立合成案例、按步选择和互动计数。studio.mjs、studio.css、app.mjs 已接入三视图、成员搜索、互动证据、回放、真实 API 只读选择及目录导入。
- [x] 1440×900 Chromium 首屏通过，已改进时间条拖动和动作对象名称。待复测其他尺寸、网络与跨组操作。
- 当前入口为 http://127.0.0.1:4341/#studio。下一步 work.mjs 实现项目上下文和各阶段。

## 03 · 首轮浏览器验收
- [x] qa/browser.py studio.py 使用本机 Playwright，1280×800、1440×900、1920×1080 首屏图、检查器和时间条均可见。搜索、切视图、切节点、4×回放、跨组通报、记忆测评和原始记录、拖至 t3、跟随 t12、后端空列表通过。无浏览器异常或写请求。截图见 screenshots/after。

## 04 · 多方法流程初版已接通
- [x] projects.mjs、work.mjs、analysis.mjs 和 work.css 已完成项目、问题、设计、五方法、规则预测试、数据导入、对照趋势与证据、报告版本与预设助手；品牌页已接入。
- [x] 已逐页截图、调整、测试保存与导出。

## 05 · 多方法首轮验收与修复
- [x] 原版设计页截图已补齐。新版 8 个非控制室主页面已在 1440×900 检查；改进空数据与报告页、项目内载入合成案例、方法入口和未应用参数提示。
- [x] Chromium 实测新项目与刷新恢复、组合方法、两种预测试、带引号的 CSV 和 JSON 替换、回查、Markdown 编辑与下载、SVG/CSV 下载、助手对话与任务。
- [x] 分析页最新按钮已修复，断言、录屏、异常状态和最终回归均通过。

## 06 · 2026-12-16 续接检查
- [x] 复核无 Git 的工作副本，基线 128 个文件的 SHA-256 一致。4340 与 4341 均正常。已完成最新快照 t12 修复、浏览器断言和 demo.webm 交互录制。离线数据契约复跑通过。
- [x] 目录测试曾收到“缺少 initialization/scale.json”，已核对自动化传入的相对路径并验证跟随与回退。

## 07 · 导入与跟随
- [x] 在 qa/sources.py 中以带 webkitRelativePath 的合成 FileList 复现目录选择结果。Chromium 已通过目录解析、测评、模拟 GET 跟随 t0 → t1、回看和刷新恢复示例。未测试系统文件选择器或真实模型运行。
- [x] 加强跨组不齐步、配置溯源、无效数据和历史截断的校验，补交付手册。

## 08 · 对照与报告隔离
- [x] 新增同一实验尚未提交组的占位与追踪、通报按帖去重、曝光标记检查、用户与日志一致性验证。合成运行 ID 带完整参数。生成新报告时仅纳入本配置且未超出观察截止步的摘录。已有报告保留。
- [x] 三种尺寸界面与主流程已复跑。新加异步分组测试首次受 Playwright 回调参数影响，已修复测试，正在复核。

## 09 · 项目运行记录
- [x] 上轮异步三组、临时目录 Python RunService 读取、点击帖子评论、合成配置切换、报告截断、异常输入与旧版入口已通过。
- [x] 新增按项目区分的配置历史、按白名单导出 JSON、合成预设恢复和首页问题输入保留。正在重跑整个 Chromium 验收序列并校验 WebM 解码。

## 10 · Phase 1 本地交付完成 ｜ 2026-12-16
- [x] 全部新模块通过 node --check。qa/contracts.mjs 通过。qa/browser.py 连续执行 screens.py、studio.py、flow.py、sources.py、boundaries.py、video.py，退出码 0，errors 为空。含配置摘要下载、恢复 t4、输入保留、历史步截断、迟到基线、旧版入口与视频解码。三种分辨率均完成复查。
- [x] 交付 [手册与演示路线](research-demo2/README.md)、[录屏](research-demo2/demo.webm)、[前后截图](research-demo2/screenshots/)、[macOS 启动脚本](research-demo2/start.command)。手册本地链接均存在。启动命令为 `python3 -B research-demo2/serve.py`，访问 http://127.0.0.1:4341/ 。原始服务按原命令启动，4341/index.html 也保留旧入口。
- [x] 原版初始化空案例库之后的 128 个基线文件 SHA-256 一致。独立副本 web 相对旧版仅新增 research/ 和 research.html。未提交 Git、推送、部署、调用付费 API 或写入实验结果。
- 已知验证边界为系统原生目录选择器、真实运行与大规模性能。文件选择以带相对路径的 FileList 复现，后端跟随以合成响应测试。当前无真实模型快照，示范和录屏均为合成记录。自动化与运行环境见手册。
- 后续可从授权脱敏归档对账、服务端项目持久化、模型预算与审计接续。本阶段没有正在执行的开发或测试命令，保留两项本地预览服务。

## 11 · GitHub 私有分支交付
- 依照后续上传要求，使用 Chunn20/qingjing-socialsim 的 main 基线 f166d93 创建独立分支 research-demo2-phase1。在临时克隆中整合代码、说明、截图与录屏，保留既有基线，排除本机 data、results、case-library、密钥及缓存。原工作区不初始化 Git。
- 上传副本的启动参数、量表目录、无结果时的读取和 qa/contracts.mjs 已通过。

- [x] 2026-12-16 已成功推送到 [私有分支](https://github.com/Chunn20/qingjing-socialsim/tree/research-demo2-phase1)。GitHub 回读确认提交 6c921fc04d54f41d6b8a1f5a9e2dde3928e68cca、分支、启动脚本和应用入口。未合并到 main，未部署。本条是推送后的本地确认。

## 12 · 第二轮重构本地交付 ｜ 2026-12-16

第二轮位于独立工作副本 [research-demo2-round2](research-demo2-round2/README.md)。启动地址 http://127.0.0.1:4342/ 。江西九阶段、两种入口、真实交互决策日志、版本失效检查、证据回查及成果包已通过 Chromium 三种桌面尺寸验收。完整复测记录和实际导出见 [第二轮进度](research-demo2-round2/DEVELOPMENT_PROGRESS.md) 与 [研究成果 ZIP](research-demo2-round2/deliverables/qingjing-jiangxi-synthetic.zip)。本轮仅使用独立规则合成材料，无模型调用，无部署及推送。

## 13 · 2026-12-16 恢复本地上一版首页
- [x] 当前项目为 research-demo2-round2。未拉取远端。修改前将工作区全部 386 个文件归档到 .local-backups/QINGJING-before-home-20261216-153437.tar.gz 并比对内容。该文件含研究材料，仅留本机。
- [x] 核对第一轮 66 个基线文件，复用保留的 brand() 及样式，沿用第二轮 gWorkspace 和 gStart。1440 × 900 Chromium 实拍恢复图与保存的原首页 PNG 字节一致。
- [x] 4342 的 macOS 启动脚本、Control+C、重启和服务复用检查通过。九阶段三尺寸、工作台、控制室、离线契约及成果包校验通过，回归产物放在临时目录。[启动说明和截图](research-demo2-round2/README.md)

## 14 · 第三轮启动与基线
- [x] 本地无 Git。新目录 research-demo2-round3 独立开发。qa/baseline.json 覆盖 204 个源文件，保留 4342 旧版。已查六份审计、前端数据适配与 Python 快照，浏览器保存 6 张改造前截图。指定三种设计技能未安装。
- [x] 核对 50 份画像、26 条背景帖、转引的通报和 full 配置，未发现可直接展示的配对运行、已提交快照或独立初始关系文件。采用独立合成材料，按预警、政策提醒、家属求助和程序核查展开。
- [ ] 四页重构、历史截断和导出、两轮 Chromium 验收。

## 15 · 案例数据与传播图
- [x] 仅在第三轮副本中更新本地规则快照。保留 50 人及原方案日程。讨论覆盖演出开销、家庭认定、求助转述、隐私与通报核查。每条记录携带时间、组、成员与记录键。新增按日志计数的核查词、通报回应及送达指标。
- [x] SVG 画布按基线固定坐标，区分关注、变更、当步互动与输入。完成缩放、平移、一跳聚焦和证据入口，待浏览器验收。

## 16 · 控制室视图
- [x] 深色三栏、社区串、多层回复、个人输入、三组独立固定、个体活动与回查、分层网络、带活动高度的时间条已实现视图。旧品牌曲线和排版保留。
- [ ] 接入回放与交互，实测首屏、检查器与布局。

## 17 · 首轮视觉自检与工作台
- [x] 4343 只读服务已启动，1440×900 与 1280×800 三栏及平行对照可见，动态网络可展开。首轮发现网络中心边密集、长文压缩时间线活动明细，计划优化层次与标记。
- [x] 工作台按日志预览，设计页有四栏目的配置、导入、人物和日程。待测试新配置的独立版本与旧记录隔离。

## 18 · 实验分析与第二轮交互
- [x] 统计按截止步计算，加入逐点原始证据、图例过滤、放大、同成员轨迹、测评分布，以及 SVG、PNG、CSV 和 ZIP 输出。
- [x] 浏览器实际观察首页、工作台、人群、环境和干预页面。首次参数测试发现焦点离开时整页刷新使点击丢失，已切换为局部预览更新。网络弱化非关联关注边，限制检查器摘要行数。待复测。

## 19 · 江西事件与证据回查
- [x] 新增“说法核对”，按历史截止点对照求助转述、模拟通报及回复。停保说法提及、核查词命中、通报回应分别统计，保留否定或引述，不作立场推断。合成评分移除通报加分项，按同一规则生成。
- [x] 修正原帖互动列表、条件标签及分布有效分母。导出加入合成初始状态和计数说明。浏览器完成改 T3 的副本与原 T4 记录隔离测试，核对图表筛选、原始记录回跳。启动脚本语法与 --help 通过。
- [ ] 最终三尺寸、回放与导出复验，录制演示。

## 20 · 三尺寸、导出与压力测试
- [x] Chrome 159 本机通过 1440×900、1280×800、1920×1080 全链路，包括全屏、条件固定、拖动回退、刷新恢复、从分析证据返回 T4。压缩包 CRC、39 行逐步表、高清 PNG 和 SVG 检查通过。
- [x] 最大合成规模 50 人、250 条初始关注、3×24 步。第一次发现相邻发布步文字重叠，修复后复查。T13 画布 334 条路径。24 次采样网络切步中位数 16.8ms，图表切换 16.95ms，均含一次 requestAnimationFrame 等待。
- [x] CSV/JSON 材料导入、合成运行目录、T3 截断导出、草稿隔离、减少动效、204 文件摘要、静态资源可达与写请求拒绝通过。脚本在 qa/。待完成演示视频、交付文档和最终回归。

## 21 · 第三轮交付完成
- [x] [第三轮使用说明和对照图](research-demo2-round3/README.md)已写入。双击 [start.command](research-demo2-round3/start.command) 或在 research-demo2-round3 执行 `python3 -B serve.py`。访问 http://127.0.0.1:4343/ ，第二轮继续使用 4342。工作区无 Git，未推送或部署。
- [x] Chrome 159 三尺寸完整回归再次通过，无浏览器异常。脚本在 qa/check.py。录屏 [jiangxi-socialsim.webm](research-demo2-round3/deliverables/jiangxi-socialsim.webm) 为 1440×900，68.44 秒，浏览器抽查六段图像。T12 数据包、SVG、PNG、CSV 来自浏览器下载。已从动作日志重算停保、核查、转发三项指标，39 行一致。归档校验和静态文件、历史文件哈希复验通过。
- [x] 本轮为规则合成演示，保留只读运行接口和历史导入。未运行付费模型，未在真实进行中的任务上验证轮询。后续如有授权配对记录，可单独复核其样本、时间步、测评和干预日志。


## 22 · 历史实验数据审查与接手状态（Phase 1） ｜ 2026-12-16

> 本轮仅执行 **Phase 1：历史实验数据审查**。严守约束：未修改原始数据、未修改业务代码、未调用付费模型 API、未推送 GitHub，完整保留上一轮中断 Agent 留下的所有未提交修改。

### 22.1 当前 Git 状态与上一轮中断进度盘点
- **分支与基线**：`main`（`HEAD = 6c921fc`，对应 tag `demo2-phase1` / `origin/research-demo2-phase1`）。
- **已保留的未提交工作（来自上一轮中断前）**：
  - `M .gitignore`：已将 `/case1_results/`、`/case2_results/`、`/cfps/`、`/research-demo2-round3/derived/` 加入忽略清单（保护原始只读数据与大型派生包不入库）。
  - `?? scripts/build_historical_bundles.py`（26.0 KB）：已编写只读脱敏打包脚本，并已在 `research-demo2-round3/derived/` 生成 4 个派生文件：
    - `jiangxi_historical.json`（34.3 MB，三组各 13 帧，已合并 5,950×3 = 17,850 条测评与 879/973/905 条动作记录）与 `jiangxi_manifest.json`（2.0 KB）；
    - `employment_historical.json`（45.8 MB，四组各 13 帧，含 888×4 = 3,552 条测评与 2,658/2,858/2,674/2,995 条动作记录）与 `employment_manifest.json`（1.3 KB）。
  - `?? socialsim/mock_runner.py`：离线配置预检与确定性 Mock Python 引擎运行器（零外部 API 调用）。
  - `M socialsim/announcement_experiment.py`：仅当 `plots=True` 时延迟导入 `analysis.analyze`。
  - `M socialsim/platform.py`：放宽江西任务配置合并白名单（`n_users`、`n_steps`、`recommendation`、`recommendation_count`、`early_step`/`late_step`、`scaleId` 等）。
  - `M README.md`、`M DEVELOPMENT_PROGRESS.md`，以及既有删除项（`CODE_CAPABILITY_AUDIT.md`、`SocialSim-Frontend-4327-20260915/`、`src/recspreadsim/`）与评审目录（`技术审查-20261216/`、`体验评审-20261216/`）均原样保留。
- **尚未开始的改造**：`research-demo2-round3/serve.py` 与前端模块（`web/research/*.mjs`）尚未接入上述派生历史数据或 Mock 引擎，留待 Phase 2 实施。

### 22.2 三个新增数据目录的本地 Python 审查结果

#### 1) `case2_results/` — 江西通报时机三组配对实验（`timing_full_20261105_01`）
- **规模**：1,882 个文件，共 **195.9 MB**（`.jsonl` 144.7 MB、`.json` 41.5 MB、`.csv` 5.5 MB、`.png/.pdf` 4.2 MB）。
- **实验配置**：`deepseek-v4.1-flash`，`seed=42`，`n_users=50`，`n_steps=12`，三组 `none` / `early`（T4）/ `late`（T8），测评步 `[0, 3, 4, 7, 8, 11, 12]`。`completed.json` 标记 `simulation_complete=true, evaluation_complete=true`，`materials_sha256=0905bc23...`。
- **目录与记录完整度**：
  - `none/`、`early/`、`late/` 各具备完整 `initialization/`（9 文件）、`snapshots/000000..000012/`（13 个快照，无缺失文件）、`simulation/`（10 类 JSONL）、`metrics/`、`figures/`、`posthoc/` 与 `llm_calls.jsonl`。
  - **关键指标与比赛文稿完全吻合**（逐行复算）：
    - 成功动作：`none=876`（T4=78, T8=87）、`early=970`（T4=117, T8=97）、`late=901`（T4=78, T8=128）；动作类型为 `like / comment / reply / repost`，无 `dm / follow / unfollow`。
    - 社交网络：三组全程恒定 **468 条有向边、51 对互关好友**（`relations.jsonl` 与 `messages.jsonl` 均为 0 行）。
    - 通报作者 ID：`external_jiangxi_official_source`（每组 `posts.jsonl` 仅 1 条通报帖，T0 另有 16 条初始背景帖）。
    - 量表测评：主量表 `scale.json` 13 题（`nullable`）+ 补充量表 `supplemental_scale.json` 4 题（`FACT/WAIT/EVID/ATTACK`）；三组合计 **17,850 条**（每组 4,550 主 + 1,400 辅），其中有效 **8,672 条**、空值 **9,178 条（51.42%）**。
    - 对照分析 `comparison/`：`pairing_check.json` 校验通过（`valid=true, errors=[]`），完整包含全部 8 张配对/等时长 CSV 表（`activity_by_step` 39 行、`announcement_delivery` 3 行、`group_changes` 51 行、`individual_changes` 2,550 行、`paired_effects` 51 行、`paired_individual_effects` 2,550 行、`elapsed_effects` 153 行、`elapsed_individual_changes` 5,100 行）与 `summary.json`。
- **关键数据陷阱（接入必看）**：
  - `assessment_execution.json` 为 `deferred: true`（后置测评）。因此 `snapshots/NNNNNN/{assessments,supplemental_assessments}.jsonl` 仅含早期 2–3 步（三组合计仅 6,800 条），完整 7 步 17,850 条位于 `simulation/{assessments,supplemental_assessments}.jsonl` 与 `posthoc/`。**接入时必须以 `simulation/*.jsonl` 按 `step` 合并补全，不可仅读 `snapshots/`**（已核查 `jiangxi_historical.json` 已正确合并为 5,950×3 = 17,850 条）。
  - `users` 含敏感溯源字段（`source_user_id`、`source_metadata`、`evidence`、`reviewed_post_ids`、`excluded_edited_post_ids`），且根目录下含 `llm_calls.jsonl` 与恢复日志（含 API 域名/IP），严禁直接透传前端。

#### 2) `case1_results/` — 青年就业支持 2×2 因子实验（`cfps_2x2/full/s101`）及旧平台记录
- **规模**：1,497 个文件，共 **416.2 MB**（含 `s101.zip` 53.0 MB、`.jsonl` 274.8 MB、`.json` 61.2 MB、`.png/.pdf` 16.8 MB、`.csv` 5.2 MB）。
- **核心实验 `cfps_2x2/full/s101/`**：
  - 4 个实验条件（2×2 因子：求职情境 `J01/J02` × 支持类型 `INFO/EMO`）：`A_J01_INFO`、`B_J01_EMO`、`C_J02_INFO`、`D_J02_EMO`。
  - 实际引擎目录为双层嵌套（如 `s101/A_J01_INFO/A_J01_INFO/`）。配置：`deepseek/deepseek-v4.1-flash`，`seed=101`，`n_users=50`（12 名目标求职青年 + 38 名背景用户；含 2 名意见领袖、48 名普通青年），`n_steps=12`，`recommendation=baseline`，`recommendation_count=4`。
  - 四组均具完整 13 个快照（`000000..000012`，0 缺失），且 `snapshots/` 与 `simulation/` 行数完全一致：
    - 成功动作总计 **11,185 次**（A=2,658 / B=2,858 / C=2,674 / D=2,995）；含 `like / comment / reply`，少量 `repost`（A=2, C=2）与 `dm`（A=3，写入 `messages.jsonl`）；`posts.jsonl` 与 `relations.jsonl` 为 0 行（140 条帖子在初始/干预池中）。
    - 社交网络：四组全程恒定 **534 条有向边、73 对互关好友**。
    - 量表测评：仅对 12 名目标青年在 `[0, 3, 6, 9, 12]` 步施测（T0 测 18 题含 4 项 `VALUE01..04` 基线题；T3/6/9/12 测 14 题：`ANX01-03`、`EFF01-03`、`EMO01-03`、`INFO01-03`、`BELIEF01-02`），每组 888 条，四组共 **3,552 条**（仅 `D_J02_EMO` 有 4 条缺失，有效率 99.89%）。注意 `initialization/scale.json` 为 8 项 CFPS 基线题，与过程测评 14/18 题属于不同题库。
    - 权威对照分析位于 `s101/analysis_report/`：含 `validation.json`（所有校验项 `true`）、`analysis_summary.json`、`report.md`、`report.html`、11 组图表（PNG+PDF）及 20+ 张分析 CSV（含 `pairing_audit.csv`、`dimension_scores.csv`、`descriptive_effects.csv`、`direct_interactions.csv`、`forward_diffusion.csv`、`coengagement_edges.csv`、`text_expression_records.csv` 等）。注意 `B_J01_EMO` 外层无单独 `comparison/` 目录，应统一以 `s101/analysis_report/` 为准；另据 `pairing_audit.csv`，四组用户 ID、目标组、属性、角色与网络完全一致，但 `profile_text_differences=50`（因 J01/J02 场景设定差异）。
- **其他子目录 `case1_results/platform/` 与 `.platform/`**：含 4 个 10 人规模的旧平台测试任务（2 个含 11 帧快照，2 个无快照），属开发期试跑记录，不作为正式案例展示。

#### 3) `cfps/` — 就业案例人口画像与材料池
- **规模**：34 个文件，共 **1.2 MB**。
- **结构**：
  - 根目录：`README.md`、`mapping_report.json`、`agents_J01.jsonl`（100 人）、`agents_J02.jsonl`（100 人）、`posts_INFO.jsonl`（160 帖）、`posts_EMO.jsonl`（160 帖）。
  - `factorial/full/` 与 `factorial/smoke/`：完整 2×2 因子材料包（各 100 名 J01/J02/background 候选画像、4 组各 120 条背景帖 + 20 条干预帖）。
  - `profiles/s101/`：4 组实际入模的 50 人完整画像（`A_J01_INFO.jsonl` .. `D_J02_EMO.jsonl`，含自然语言 `profile` 与初始记忆字段）。
- **隐私与口径**：`mapping_report.json` 明确说明所有用户 ID（`SYN-0005..SYN-0100`）均基于 CFPS 2022 统计分布衍生合成，不对应任何真实调查个体；初始量表含合法 `null`（如无工作者的工作满意度、本地收入位置）。

### 22.3 四大核心能力数据完备度判定

| 能力维度 | 案例二：江西通报时机（3 组） | 案例一：青年就业支持（4 组 2×2） | 关键边界与注意事项 |
|---|---|---|---|
| **历史模拟回放** | **完备（A 级）** — T0–T12 完整快照 + 全量动作/曝光/输入/记忆/评论；**须从 `simulation/` 合并后置测评** | **完备（A 级）** — T0–T12 完整快照，140 初始/干预帖 + 11,185 动作 + 3,552 测评 | 均为已完成的真实大模型历史运行，接入时须显著标注模型/种子/只读归档边界，与规则合成 Demo 严格隔离 |
| **个体行为追踪** | **完备（A 级）** — 50 人完整画像、逐帧 `inputs` / `exposures` / `actions` / `memories`（短/长期）及 17 项测评理由 | **完备（A 级）** — 50 人（12 目标 + 38 背景）逐帧行为、记忆、3 条私信及 12 目标用户的 14/18 项测评理由 | 江西须对 50 人做跨组一致匿名映射并剥离来源元数据；就业须在 UI 区分 12 目标青年与 38 背景青年（背景组无过程测评） |
| **网络可视化** | **完备（A 级，但边静态）** — 468 条关注边、51 对好友 + 逐步互动/通报送达/转发输入链 | **完备（A 级，但边静态）** — 534 条关注边、73 对好友 + 149 条直接互动 + 95 次转发阅读 + 共现网络 | 两案例均未发生关注/取关增删（静态底图 + 动态互动流）；须如实呈现“关注结构稳定、互动流随步演化”，不可伪造边增删 |
| **实验对照分析** | **完备（A 级）** — `pairing_check=true` + 8 张配对/等时长表 + 共同有效 38 人 EVID + 转发路径声明浏览（0/132/20） | **完备（A 级）** — `analysis_report/` 全套 2×2 效应表、目标/背景队列对比、支持触达、文本编码与 11 张图表 | 优先直接消费后端/离线生成的权威对照表，避免前端仅按简化规则重算导致口径漂移 |

### 22.4 结合《专项技术审查报告》的前后端接入方案（供 Phase 2 执行）
结合 `技术审查-20261216/青境前后端与模拟机制专项审查.md` 第 6–8 节结论，确认以下接入路径：
1. **数据供给模式（绕开浏览器目录导入缺陷）**：
   - 不走前端 `parseRunFiles` 拖拽导入（其存在 80 MiB 限制、拒绝 `nullable` 初值、漏读 `supplemental_assessments`、无法多组配对等 4 项已知缺陷）。
   - 由 `research-demo2-round3/serve.py` 新增只读历史归档 API（如 `/api/v1/historical/cases`、`/api/v1/historical/{case_id}/manifest`、`/api/v1/historical/{case_id}/group/{group_id}`、`/api/v1/historical/{case_id}/comparison`），读取 `scripts/build_historical_bundles.py` 生成的脱敏派生包。
   - **性能与内存优化**：当前派生单文件分别为 34.3 MB（江西）与 45.8 MB（就业），建议服务端在启动/首次访问时缓存索引，并按需分片下发（先下发 manifest + comparison + 轻量帧摘要，进入某组或某步再加载详细日志），避免一次性向浏览器推送 80 MB JSON。
2. **修复审查报告指出的 P0 前端兼容问题**：
   - **官方节点绑定**：`F/network.mjs` 与 `F/core.mjs` 停止硬编码 `official`，按通报帖实际 `author_id`（`external_jiangxi_official_source`）或外部来源动态挂载节点，恢复送达边与通报互动边显示。
   - **角色与人群分层**：同时兼容后端 `role`（`意见领袖`/`普通青年`）与前端 `leader` 布尔值；就业案例支持按 `target`（12 人）与 `background`（38 人）筛选。
   - **浏览状态口径修正**：`F/studio.mjs` 计算“浏览”状态时排除系统强制已读消息，仅统计内容曝光、广播或互动消息的 `browsed=true`。
   - **量表与缺失值兼容**：兼容 `nullable` 初值（江西 50 人初值全空）、主辅 17 题（江西）与 14/18 题动态题库（就业），明确区分“不适用/未施测”与“缺失值”。
   - **多组架构扩展**：前端平行对照与分析页从固定 3 组（`none/early/late`）泛化为支持 3 组（江西）与 4 组 2×2（就业）。
3. **三类模式严格隔离与来源标注**：
   - 在 UI 顶部与导出物中明确区分：`历史真实实验回放（只读归档）`、`规则合成演示（Demo）`、`离线 Mock 引擎试跑`；历史回放页直接展示对应 `provenance`（模型名、种子、材料哈希、脱敏边界声明）与权威对照表。
4. **下一步（Phase 2）推荐顺序**：
   - Step 1：在 `research-demo2-round3/serve.py` 接入只读历史归档与分片查询接口，验证 0 原始数据修改、0 敏感字段泄露；
   - Step 2：修复上述 5 项前端兼容性（官方节点、浏览口径、nullable/多题库、4 组布局、对照表视图）并接入江西 + 就业双案例回放；
   - Step 3：执行离线契约测试与三尺寸 Chromium 回归验收（含江西 876/970/901、17,850 测评、468 边及就业 11,185 动作、3,552 测评、534 边的一致性核验）。

### 22.5 目录归整与派生包路径同步 ｜ 2026-12-16
- **目录整理结果**（原始文件未做任何内容改动）：
  - `cfps/` → `data/case1_employment/`
  - `data/jiangxi_timing/` → `data/case2_jiangxi/`，并保留兼容软链接 `data/jiangxi_timing -> case2_jiangxi`（确保 `configs/`、`scripts/prepare_jiangxi_*.py` 与 `qa/baseline.json` 零破坏）
  - `case1_results/` → `archives/case1_employment/`
  - `case2_results/` → `archives/case2_jiangxi/`（独立于 `results/`，避免 `RunService.records()` 的递归扫描误暴露未脱敏原始数据）
- **配置与脚本同步**：
  - `.gitignore` 已更新为忽略 `/data/`、`/results/`、`/archives/`、`/research-demo2-round3/derived/`。
  - `scripts/build_historical_bundles.py` 已切换至新路径，并修复了就业案例目标青年标记缺陷（原先将 50 人全部标为 `is_target=True`，现按 `analysis_report/data/user_metrics.csv` 准确区分为 **12 名目标青年 + 38 名背景青年**），已重新生成并校验两份派生历史归档包与 manifest。

## 23 · Phase 2A：只读历史归档 API 与江西案例真实回放接入 ｜ 2026-12-16
- **后端只读历史归档接口**（[research-demo2-round3/serve.py](research-demo2-round3/serve.py)）：
  - 新增线程安全、懒加载缓存的 `HistoricalArchiveStore`，只读访问 `research-demo2-round3/derived/` 脱敏包；
  - 暴露 `GET /api/v1/historical/cases`、`/api/v1/historical/{case_id}/summary`、`/api/v1/historical/{case_id}/run/{group_id}`、`/api/v1/historical/{case_id}/comparison`，按组分片下发；所有写方法继续严格返回 HTTP `405`。
- **前端 P0 兼容修复与江西历史回放接入**（[core.mjs](research-demo2-round3/web/research/core.mjs)、[network.mjs](research-demo2-round3/web/research/network.mjs)、[studio.mjs](research-demo2-round3/web/research/studio.mjs)、[analytics.mjs](research-demo2-round3/web/research/analytics.mjs)、[app.mjs](research-demo2-round3/web/research/app.mjs)、[work.mjs](research-demo2-round3/web/research/work.mjs)、[ui.mjs](research-demo2-round3/web/research/ui.mjs)、[system.css](research-demo2-round3/web/research/system.css)）：
  - 新增 `historical` 模式徽章与溯源弹窗（`deepseek-v4.1-flash`、`seed=42`、材料哈希与脱敏边界声明），与规则合成 Demo 严格区分；
  - 动态识别官方通报作者 ID（`external_jiangxi_official_source`），修复网络图送达边与通报互动边归零问题（早通报组 T4 实测渲染 50 条送达边 + 84 条互动边）；
  - 修正成员列表“浏览”判定，排除系统强制已读消息（T0 实测误标为 `0`）；
  - 兼容后端 `role` 与 `leader` 字段、动态时间轴测评菱形标记与测评分布快捷跳转；
  - 在工作台首屏与“运行记录”弹窗接入江西真实历史回放入口（默认进入早通报组 T4），并在实验分析页直接呈现权威 `comparison/` 配对校验、三组动作/转发路径浏览/网络核验表、EVID 共同有效 38 人与等时长校正表、官方通报送达与阅读表。
- **验证结果**：
  - 所有 `.mjs` 语法检查通过；`qa/contracts.mjs` 全量通过（零回归）；
  - `ResearchHandler` 内存路由测试通过（`GET /cases`、`/jiangxi/summary`、`/jiangxi/run/early` 均 200，`POST` 405）；
  - `frames.mjs` `checked()` 通过江西三组全部 39 帧校验，Node 离线渲染校验网络边、浏览状态与权威对照表全部通过。
- **下一步（Phase 2B）**：基于同一套只读 API 与前端架构，接入**案例一：青年就业支持 2×2（4 组）真实历史回放**（4 组平行对照、12 目标/38 背景分层筛选、2×2 效应与直接互动/转发扩散对照表）。

## 24 · 体验与可视化全面升级（可读卡片 / 动态演化 / 三组同步网络 / 5 图看板 / HTML 报告） ｜ 2026-12-16
- **可读评论/记录详情弹窗**（[app.mjs](research-demo2-round3/web/research/app.mjs)）：点击评论、行为或输入记录时，默认展示结构化语义卡片（发言者头像与角色、动作类型、正文引用、回应评论/关联原帖、触发输入来源），原始 JSON 折叠收进 `<details>查看原始审计记录（JSON）</details>`。
- **控制室演化感增强**（[studio.mjs](research-demo2-round3/web/research/studio.mjs)、[network.mjs](research-demo2-round3/web/research/network.mjs)、[core.mjs](research-demo2-round3/web/research/core.mjs)）：
  - 顶部新增 **本步演化脉搏条**（当步执行增量 ±Δ、活跃人数、最新 EVID 均分与变化、转发二次浏览、T 步演化焦点）；
  - 信息流新增 **「仅看本步 Δ」** 筛选，高亮本步新增评论/互动；
  - 网络图新增 **按 EVID 态度分值（1–5 分）实时染色** 与“仅看当步动态流”选项，淡化 468 条静态关注底边以突出动态流。
- **三组同步动态演化对比图**（[studio.mjs](research-demo2-round3/web/research/studio.mjs) `compare` 视图）：
  - 在「平行实验」页为 `无通报组 / 早通报组 / 晚通报组` 并排渲染 3 张共享相同 50 人拓扑坐标的同步动态 SVG 网络，随播放条实时演化（T4 早组点亮官方节点与送达/互动流、节点颜色随 EVID 跃迁，T8 晚组滞后触发），下方同步展示当步执行量、最新 EVID 均分（含相对参照组 Δ）与转发二次浏览。
- **多维趋势看板与独立研究报告**（[analytics.mjs](research-demo2-round3/web/research/analytics.mjs)、[analytics.css](research-demo2-round3/web/research/analytics.css)）：
  - 新增 5 张出版级 SVG 图表：**图 1 量表维度演化轨迹**（支持切换 4 项补充量表 `EVID/FACT/WAIT/ATTACK` 与 13 项主量表）、**图 2 分步行为冲击与衰减脉冲**、**图 3 转发路径二次传播趋势与早/晚扩散漏斗**、**图 4 EVID 等时长校正净效应（+0/+3/+4 步：+0.763 / +0.342 / +0.737）**、**图 5 个体前后变化方向分布**；
  - 新增 **「导出研究报告 (HTML)」** 按钮（并同步打入 `.zip` 实验包），一键生成单文件自包含、可打印转 PDF 的图文研究报告（含溯源边界、5 张高清内嵌 SVG 图、权威对照表与 3 位匿名个体跨组演化案例）。
- **验证**：全量 `.mjs` 语法、`qa/contracts.mjs` 回归及 5 项新视图/图表的 Node 离线渲染校验全部通过。

## 25 · 导航统一、指标说明、工作台去噪与 Persona Matrix 样本库 ｜ 2026-12-16
- **统一顶栏导航**（[core.mjs](research-demo2-round3/web/research/core.mjs)、[studio.css](research-demo2-round3/web/research/studio.css)）：所有页面（含深色模拟控制室）统一展示 5 项主导航：`实验工作台 | 样本库 | 实验设计 | 模拟控制室 | 实验分析`，消除进入控制室后表头按钮跳变的问题。
- **EVID 指标全界面中文释义**（[studio.mjs](research-demo2-round3/web/research/studio.mjs)、[network.mjs](research-demo2-round3/web/research/network.mjs)、[analytics.mjs](research-demo2-round3/web/research/analytics.mjs)）：统一改为 **「来源引用 (EVID)」**，并补充完整定义（发言中主动引用可追溯信息来源的程度，1 分=无来源，5 分=明确引用可追溯来源并说明边界；未发言记为缺失）。
- **实验工作台去噪与问题文案优化**（[work.mjs](research-demo2-round3/web/research/work.mjs)、[serve.py](research-demo2-round3/serve.py)）：移除首屏“规则合成演示”按钮与“我的实验”中默认的规则合成占位行；将江西案例研究问题精简为自然语言表述（去除 `T4 / T8 / EVID` 术语）。
- **新增「人口样本库（Persona Matrix）」页面**（[samples.mjs](research-demo2-round3/web/research/samples.mjs)、[samples.css](research-demo2-round3/web/research/samples.css)、[serve.py](research-demo2-round3/serve.py) `GET /api/v1/samples`）：
  - 集成 3 个样本池：**CFPS 2022 衍生青年样本库（100 人）**、**江西脱敏讨论人群库（50 人）** 与 **Matrix 虚拟人口合成器**（支持按场景、人数 12–100、意见领袖比例、年龄重心与种子零成本确定性合成）；
  - 支持性别/年龄段/角色/关键词交叉筛选、实时群体结构分布、画像详情卡片，以及一键**「带入实验设计」**。
- **验证**：`GET /api/v1/samples`（100 + 50 人）、全量 `.mjs` 语法、`qa/contracts.mjs` 及 5 项新增页面渲染校验全部通过。

## 26 · MatrAIx 动态首页、统一人口样本池、双案例工作台与计算社会科学 6 步实验设计 ｜ 2026-12-16
- **MatrAIx 风格动态品牌首页**（[brand.mjs](research-demo2-round3/web/research/brand.mjs)、[brand.css](research-demo2-round3/web/research/brand.css)）：新增 HTML5 `<canvas>` 人口演化粒子网络与周期性信息传播波纹，右侧叠加实时滚动 `obs → act → assess` 微轨迹与统一人口池卡片，支持 `prefers-reduced-motion`。
- **统一数字人口样本库（Unified Persona Corpus）**（[samples.mjs](research-demo2-round3/web/research/samples.mjs)、[samples.css](research-demo2-round3/web/research/samples.css)）：参照 MatrAIx 双管道理念将全部画像合并为一个统一可检索大池（200+ 人），顶部清晰呈现三条样本构建规则（规则 A：CFPS 2022 统计调查衍生；规则 B：江西公共事件脱敏观察；规则 C：Matrix 属性图条件一致性合成），支持按案例/管道筛选、跨池检索与一键带入实验设计。
- **产品级双案例实验工作台**（[work.mjs](research-demo2-round3/web/research/work.mjs)、[work.css](research-demo2-round3/web/research/work.css)）：重构 `#home` 为 4 格平台指标栏 + **双案例研究陈列馆**（江西 3 组时机配对 + 就业 2×2 因子对照，均可直接点击回放或进入实验分析）+ 3 步研究工作流入口 + 干净实验台账。
- **计算社会科学 6 步实验设计流程**（[work.mjs](research-demo2-round3/web/research/work.mjs)）：升级为「① 问题与假设 → ② 抽样与网络 → ③ 分组与干预 → ④ 平台与认知 → ⑤ 量表与施测 → ⑥ 预注册校验」，补齐实验范式、H1/H2 假设、网络拓扑与关注概率、额外广播 vs 推荐注入、推荐算法与认知边界（Capability Control）、主辅量表与 `null` 策略、等时长窗口核验与离线 LLM 调用规模估算，支持一键导出**预注册方案（Markdown / JSON）**。
- **控制室顶栏视觉修复**（[studio.css](research-demo2-round3/web/research/studio.css)）：移除突兀的绿底方块，改为克制的底部细线指示器。
- **验证**：全量 `.mjs` 语法、`qa/contracts.mjs`、江西 3 组与就业 4 组 `checked()` 校验、动态首页、统一样本库、双案例工作台与 6 步实验设计渲染全部通过。

## 27 · SOCIUS 品牌重塑与沉浸式全屏 3D 社会模拟沙盒首页 ｜ 2026-12-17
- **全站品牌升级为 SOCIUS**（[research.html](research-demo2-round3/web/research.html)、[ui.mjs](research-demo2-round3/web/research/ui.mjs)、[system.css](research-demo2-round3/web/research/system.css)、[studio.css](research-demo2-round3/web/research/studio.css)）：`SOCIUS · Human–AI Collaborative Social Research / 人智协同社会计算实验平台 / Research with AI. Understand society.`，升级午夜靛蓝与学术白底色盘及 `Space Grotesk + Cormorant Garamond + Inter + JetBrains Mono` 字体层级。
- **沉浸式全屏 Three.js / WebGL 3D 社会模拟沙盒**（[sandbox3d.mjs](research-demo2-round3/web/research/sandbox3d.mjs)）：
  - 参考建筑数字孪生与科学展览美学，构建含真实软阴影、雾效纵深与哑光石材/磨砂玻璃/黄铜材质的 5 座功能建筑岛屿（公共信息广场、数字人口街区、算法分发中枢、社区公共客厅、协同观测亭）与连廊、雕塑感树丛；
  - 30 位具独立四肢摆动与头部朝向的 3D 微缩智能体，支持行走、驻足、聚集交流与接收干预 4 种动态状态；
  - **4 幕滚动驱动电影级镜头运镜**（`0%` 社会全景 → `34%` 下沉步入社区庭院 → `67%` 低角度聚焦个体互动与传播弧线 → `100%` 俯视拉远渐显悬浮 3D 社会网络与 3 层平行实验对照环）；
  - **3D 射线拾取交互**：点击任意人物弹出画像与当前状态浮窗，点击公共空间地面释放模拟干预脉冲并驱动周边智能体响应与扩散；明确标注为“概念交互沙盒 · 本地规则驱动（独立于后端真实 LLM 实验）”，零 API 调用。
- **验证**：全部 `.mjs` 语法、`qa/contracts.mjs` 回归及 3D 首页集成校验全部通过。

## 28 · SOCIUS 实验工作台重构与双案例连续研究路径 ｜ 2026-12-17
- **实验工作台重构**（[work.mjs](research-demo2-round3/web/research/work.mjs)、[work.css](research-demo2-round3/web/research/work.css)、[system.css](research-demo2-round3/web/research/system.css)）：
  - 延续碳黑、银白、矢车菊蓝与胶囊智能体视觉体系；移除后台管理式 KPI 统计卡片、密集技术参数与重复标签；
  - 首屏聚焦两大任务：**探索已有研究案例**（江西 3 组时机配对与青年就业 2×2 因子对照，各配独立深色三维微缩封面，仅展示核心研究问题、实验类型与必要样本信息）与 **创建自定义实验**；
  - 下方展示研究者自建项目与草稿（无项目时呈现自然空状态，不虚构记录）以及深色「人口样本库」入口。
- **连续研究工作流**（[app.mjs](research-demo2-round3/web/research/app.mjs)、[analytics.mjs](research-demo2-round3/web/research/analytics.mjs)）：
  - 已有案例支持 `研究背景与配置 → 模拟观察 → 结果分析` 连续路径（点击「研究背景与配置」集中查看模型、种子、动作/测评规模、材料指纹等技术细节），同时支持直接进入回放或分析；
  - 补齐**青年就业 2×2 案例**的权威结果分析表（2×2 因子效应、四组支持触达与直接互动网络、各组维度变化），控制室平行对照支持 4 组同步动态网络；
  - 自定义实验精简为 5 步标准流程（① 人口样本配置 → ② 社会环境构建 → ③ 实验条件设置 → ④ 测评指标设置 → ⑤ 配置预检），清晰展示实际生效参数并明确标注真实 LLM 批量运行功能当前尚未开放。
- **验证**：全量 `.mjs` 语法、`qa/contracts.mjs`、双历史案例（江西 3 组 & 就业 4 组）控制室/分析渲染校验及 `1440×960` Chrome 实拍截图均通过确认。


---

## 十、SOCIUS 数字人口样本库重构与 MatrAIx 源码审查（阶段一～三）

### 1. 阶段一：清理不合理合成器 & 恢复双真实人口构建来源
- **移除内容**：彻底将此前自行编写的规则随机画像生成器（`synthesizeMatrix` / `matrixPool` / `matrixCfg`）移出正式人口样本库、工作台计数与主流程，不再将未经验证的规则合成样本计入 SOCIUS 已构建人口资源。
- **后端升级（`research-demo2-round3/serve.py`）**：
  - `HistoricalArchiveStore.sample_pools()` 返回动态计算的真实总量 `total_personas: 150` 与 `method_count: 2`，严格包含两条已实践的人口构建路径：
    1. **社会调查数据驱动（Survey-based Persona Modeling）**：`cfps_youth`（100 名中国青年，基于 CFPS 2022 衍生，`data_version: cfps2022-factorial-full-v1`），完整保留跳题合法缺失值（`本地收入位置` 34 条 `null`、`工作满意度` 43 条 `null`）、8 项初始社会心态分值及释义与情境状态。
    2. **平台行为数据驱动（Behavior-based Persona Modeling）**：`jiangxi_anon`（50 名公共事件参与者，全量脱敏映射 `jx_01..jx_50`，`data_version: jiangxi-timing-20261105-anon-v1`），保留自然语言背景画像、社区角色与 13 项主量表空初值槽位。
- **样本库首页与统一 Agent 画像检查器（`research-demo2-round3/web/research/samples.mjs`, `samples.css`）**：
  - 深色碳黑（`#0E0E10`）数字人口概览区：复用首页无头发、无五官、带完整四肢的 SOCIUS 胶囊小人群体可视化；以半透明虚线轮廓标识“未来扩展规划（未计入）”；突出主入口「构建研究人群」。
  - 两种已实践方法展示区 + 共用数字人口池 5 项长期建设方向。
  - **数据集浏览与统一 Agent 画像检查器**：采用紧凑筛选列表 + 真实数据统计分布图 + 右侧常驻画像检查器，允许不同来源拥有差异化字段结构并显式展示 `null`/未知项，支持从个体详情直接「加入/移出自定义研究人群」。

### 2. 阶段二：统一研究人群构建工作流与实验设计联动
- **5 步人群构建工作区（`samples.mjs`, `app.mjs`）**：
  - `① 定义目标人群 → ② 选择数据基础（现有双池 / 导入研究者 CSV·JSON） → ③ 配置研究样本（确定性随机/分层/手动抽样 + 随机种子 + 自定义研究属性） → ④ 审阅与确认（实际抽样结果、字段完整度、来源构成与未满足约束诚实提示，绝不编造属性或静默改配） → ⑤ 保存与使用`。
- **实验设计联动与溯源导出（`work.mjs`, `app.mjs`）**：
  - 保存的研究人群持久化至 `db.savedCohorts`，携带 `id`、`name`、`dataVersions`、`samplingRules`、`seed`、`memberIds`。
  - 点击「保存并进入实验设计」后，真实个体成员与 `cohortMeta` 溯源元数据自动载入 `#design` 第一步（展示已载入研究人群横幅），并随预注册文档（Markdown / JSON `sampling.cohort_provenance`）完整导出。

### 3. 阶段三：MatrAIx-Persona-8B 源码审查与离线适配层验证
- **审查对象**：
  - GitHub 仓库：`https://github.com/MatrAIx-ai/MatrAIx-Persona-8B`（Python 3.12 / `uv` / `pyproject.toml`，包名 `matraix`）
  - 技术文档：`https://matraix-ai.github.io/MatrAIx-Persona-8B/persona/pipeline/`
  - 公开数据集：`https://huggingface.co/datasets/MatrAIx2026/MatrAIx_Persona_1M`（999,847 条 = 599,847 人类锚定 + 400,000 合成骨架）
- **许可边界严格分离**：
  - **软件源码许可**：MIT License（可自由复用与二次开发，保留版权声明）。
  - **公开数据集许可**：`matraix-research-only`（非商业研究使用限制）。本轮未下载百万人口数据集，也未将其计入 SOCIUS 已构建人口数量；适配层通过 `source_metadata.license_boundary` 显式区分 `mit-code-synthetic` 与 `matraix-research-only`。
- **核心模块评估**：
  - `persona/schema/dimensions.json` & `persona_codes.schema.json`：1,290 维分类属性规范 + 645 字节 4-bit 低半字节优先编码 + `null_bitmap` 显式缺失位图，与 SOCIUS 保留缺失值原则高度契合。
  - `src/matraix/persona_generator.py` & `persona/scripts/generate_dev_personas.py`：基于 `full_dag.json` 依赖图的条件抽样（支持 `--count` / `--filter`），可作为未来接入条件合成能力的上游组件。
  - `src/matraix/persona_consistency.py` & `persona/post_process/quality_filter`：逻辑矛盾检测规则（如年龄段与资历/学历/人生阶段冲突），输出明确违例日志，已抽象入 SOCIUS 离线适配层。
  - `persona/human_extraction/`（Treiver + vLLM）与 `persona/post_process/`（MinHash 去重 / Parquet 化）：依赖 GPU/LLM 或百万级语料，当前离线阶段暂不引入。
- **小规模离线适配验证（`scripts/matraix_persona_adapter.py`）**：
  - 实现零外部依赖的离线适配脚本，支持 4-bit nibble + `null_bitmap` 解码、逻辑一致性检查与无损转换为 `socialsim` `users.jsonl` 格式（保留 `年龄: None`、不编造精确年龄、完整保留 `raw_attributes_preserved` 与 `license_boundary`），不破坏 CFPS 与江西既有规范。

### 4. 本轮验证结果
- `node --check`：全部 9 个前端研究模块语法通过。
- `qa/contracts.mjs`：全部契约测试 PASS，历史回放与分析零回归。
- Python `/api/v1/samples` 校验：`total_personas=150`、`method_count=2`，CFPS 合法 `null`（34 / 43）与江西脱敏 ID（`jx_01..jx_50`）完整保留。
- Node 渲染与构建逻辑校验：`overview` / `browse` + 统一检查器 / `builder` 5 步流 / 分层抽样（24 人）/ 超量请求诚实上限告警（`targetN=200` → 实抽 150 + 1 条未满足提示）/ `#design` 溯源横幅与 JSON 导出全部通过。
- `scripts/matraix_persona_adapter.py --self-test`：`MATRAIX_ADAPTER_SELF_TEST_OK`（解码、保留 `null` 年龄、捕获 2 条逻辑冲突均通过）。
- Chrome 无头截图（`1440×1280`，临时端口 4349）：`#samples` 深色人口概览、双方法展示区、长期建设方向视觉排版确认正常，并修正了右侧 `PLANNED` 文本裁切细节。


---

## 十一、项目全面整理、模拟控制室入口一致性修复与全局视觉统一

### 1. 当前项目功能与数据来源清单（Active Inventory）

| 模块 / 目录 | 状态 | 数据来源 / 职责说明 |
| :--- | :--- | :--- |
| `#brand`（`brand.mjs`, `sandbox3d.mjs`） | 正式启用 | 独立 Three.js 三维微缩社区概念交互沙盒与四幕滚动叙事，不与控制室正式实验数据混用 |
| `#home`（`work.mjs`） | 正式启用 | 实验工作台：江西与青年就业双历史案例三维封面入口、连续体验路径、研究者草稿与样本库概览 |
| `#samples`（`samples.mjs`） | 正式启用 | `/api/v1/samples` 真实双池（CFPS 2022 衍生青年 100 人 + 微博行为脱敏参与者 50 人）、统一 Agent 画像检查器、5 步人群构建器 |
| `#design`（`work.mjs`, `frames.mjs`, `case.mjs`） | 正式启用 | 5 步自定义社会模拟实验配置、来自样本库的真实人群与溯源接入、离线调用估算与预注册导出（MD/JSON）；`frames.mjs` 仅用于参数结构校验与研究者主动触发的本地草稿预演 |
| `#studio`（`studio.mjs`, `network.mjs`, `core.mjs`） | 正式启用 | 统一模拟控制室：支持江西 3 组与青年就业 4 组历史真实归档及本地草稿预演；未选定实验时呈现实验选择引导页 |
| `#analysis`（`analytics.mjs`） | 正式启用 | 统一实验分析：五维纵向图表、权威配对/等时长/2×2 因子统计表、原始记录追溯、HTML 报告与 ZIP 实验包导出 |
| `research-demo2-round3/serve.py` | 正式启用 | 本地 `4343` 只读科研预览后端，托管静态资源与 `/api/v1/historical/*`、`/api/v1/samples` |
| `socialsim/` + `configs/` + `metrics/` | 正式保留 | 原有 Python 多智能体模拟引擎、独立量表测评器、时机干预实验器与任务管理服务 |
| `data/` + `archives/` + `derived/` | 只读保护 | 原始研究输入数据、历史 LLM 实验原始日志及脱敏衍生回放包（均在 `.gitignore` 保护下，零修改） |

---

### 2. 模拟控制室与实验分析入口不一致问题根因与修复

- **根因定位**：
  1. `app.mjs` 早期初始化将 `{id: 'case', c: preset}` 硬编码进 `db.entries` 并在启动时立即执行 `load(db.entries[0])`，导致未选择任何实验时 `s.runs` 已预先填充旧版 JS 规则生成的江西演唱会案例（`fixtures()`），从顶部导航点击「模拟控制室」或「实验分析」会直接展示该废弃规则案例。
  2. 浏览器 `localStorage`（`qingjing.socialsim.round3.v1`）持久化了 `current: 'case'` 与 `{id: 'case'}`，而历史真实实验被标记为 `temp: true` 未写入 `db.current`，导致在历史实验中刷新页面（`F5`）也会回退至旧版规则生成数据。
  3. 跨案例切换时，`studio.mjs` 与 `network.mjs` 曾将节点量表着色文案硬编码为 `来源引用 (EVID)`、同步对比标题硬编码为 `三组同步动态演化对比`，在 4 组青年就业实验中存在标签串用。
- **修复措施**：
  1. **废除默认规则案例预载与存储迁移**（`app.mjs`）：升级存储键为 `socius.platform.v2`，迁移历史数据时显式剔除 `id === 'case'`，初始状态 `s.runs = []`、`db.current = ''`。
  2. **统一实验选择门禁页**（`core.mjs` `experimentGate`、`studio.mjs`、`analytics.mjs`）：未选定实验时从顶部导航进入 `#studio` 或 `#analysis`，统一渲染「选择要观察/分析的实验」引导页；若已选定实验，顶部导航保持进入当前活动实验。
  3. **持久化恢复与严禁静默回退**（`app.mjs` `openHistorical` / `restoreInitialExperiment`）：支持在 `#studio` / `#analysis` 刷新页面及浏览器前进/后退时自动恢复当前历史归档（`historical:jiangxi` / `historical:employment`）及对应时间步与实验组；若接口读取失败则显式展示 `.gateError` 错误提示与重试入口，绝不静默切换为规则生成数据。
  4. **跨案例语义隔离**（`core.mjs` `primaryScale`、`studio.mjs`、`network.mjs`）：根据活动实验动态绑定主量表语义（江西案例使用 `来源引用 (EVID)`，青年就业案例使用 `求职焦虑 (ANX01)`）与动态组数（`${s.runs.length} 组同步动态演化对比`），切换实验时重置 `pins`、`hidden`、`from`、`thread` 等瞬态状态。
  5. **样本库分布图文字重叠修复**（`samples.mjs` `distributionSvg`）：将视图高度扩展至 `720×132` 并下移柱状图基线至 `y=100`，使标题与最高柱顶数值保持 `>=28px` 垂直间距，彻底消除数字重叠。

---

### 3. 项目文件分类整理与清理记录（Cleanup Manifest）

- **归档至统一目录 `docs/archive/`（保留阶段性审计与评审追溯价值）**：
  - `体验评审-20261216/` → `docs/archive/ux-review-20261216/`（含早期独立体验评审报告与截图，并在 `.gitignore` 中忽略大体积截图二进制）
  - `技术审查-20261216/` → `docs/archive/technical-review-20261216/`（前后端与模拟机制专项技术审查文档）
  - `docs/research/demo2_technical_audit/`：保留原有 6 篇技术选型与架构评估文档。
- **移除已确认零引用的废弃副本、过时截图与临时备份**：
  - `.local-backups/QINGJING-before-home-20261216-153437.tar.gz` 及 `.DS_Store`：本地临时打包备份与系统元数据。
  - `qingjing-socialsim-frontend-20261106/`：已被 `research-demo2-round3/` 完全取代的早期前端副本（同步更新 `scripts/serve_platform.py` 指向 `research-demo2-round3/web`）。
  - `research-demo2/` 与 `research-demo2-round2/`：第一、二轮迭代遗留的重复前端目录及过时截图。
  - `research-demo2-round3/screenshots/` 与 `research-demo2-round3/deliverables/`：品牌更名前的旧版“青境”测试截图与规则合成演示导出包。
  - `research-demo2-round3/qa/*.py`、`baseline.json`、`performance.json`：仅针对旧版 `round2` 对比的一次性校验脚本（完整保留有效契约测试 `research-demo2-round3/qa/contracts.mjs`）。
  - `work.mjs` 中的废弃 `hero()` 函数与 `work.css` 中未引用的旧版 `.feature*` / `#heroNet` / `.kpiBar` / `.caseCard` / `.flowRibbon` 样式。

---

### 4. 全局统一视觉设计体系（SOCIUS Design System）

- **品牌色与实验组语义色分离**（`system.css`、`core.mjs`）：
  - 品牌核心色：碳黑 `#0E0E10`、次级炭灰 `#1B1B20`、矢车菊蓝 `#8DABFF`、银白 `#F5F5F7`、辅助雾紫 `#B6A1E9`；明亮工作区采用满足 WCAG 对比度的深蓝交互色 `#3254D1`（悬停 `#2441B2`）。
  - 实验条件语义色：4 组独立稳定色板（`#4B6B94` / `#2E8B78` / `#C26D32` / `#7E57B5`），不与界面交互色混淆。
- **公共组件统一**（`system.css`、`ui.mjs`、`work.css`、`studio.css`、`analytics.css`、`samples.css`）：
  - 统一 `58px` 全局顶部导航栏 `.mainbar` 及选中底线指示器；清理了 `system.css`、`work.css`、`studio.css` 中全部历史遗留的青绿色焦点框、按钮悬停色与暗色卡片底色。
  - 将 `ui.mjs` 中的 `avatar()` 全局升级为无头发、无五官、带双臂与圆润躯干的 **SOCIUS 胶囊智能体头像**，使实验设计、模拟控制室、评论详情与样本库的智能体形象与三维首页完全一致。

---

### 5. 全局功能回归测试报告（Regression Test Report）

在真实启动 `serve.py` 后端与无头 Chrome（CDP 实时交互 + 截图核验）环境下逐项执行并通过以下 11 项端到端验收：

1. **品牌首页 → 实验工作台**：`#sandbox3d` 三维场景与四幕叙事正常挂载，进入 `#home` 正确展示双三维封面案例与 `150` 名真实人口统计（PASS）。
2. **旧 `localStorage` 免疫清理**：预置含 `current: 'case'` 的旧版缓存后加载应用，自动清理废弃规则案例且不污染工作台（PASS）。
3. **顶部导航未选实验进入模拟控制室**：点击顶部「模拟控制室」准确呈现「选择要观察的模拟实验」引导页，未加载规则生成江西案例（PASS）。
4. **顶部导航未选实验进入实验分析**：点击顶部「实验分析」准确呈现「选择要分析的实验」引导页（PASS）。
5. **江西历史实验全链路与顶部导航保持**：工作台查看背景配置（含 SHA-256）→ 进入控制室回放（3 组，`来源引用 (EVID)`）→ 切回工作台再从顶部导航点回控制室，完整保持当前江西历史实验状态（PASS）。
6. **江西历史实验分析**：趋势图、五维动力学图表与 `comparison/` 权威配对/等时长对照表准确渲染（PASS）。
7. **青年就业历史实验切换与跨案例隔离**：切换至青年就业 2×2 实验，控制室准确加载 4 组、`求职焦虑 (ANX01)` 指标与 `4 组同步动态演化对比`，无江西案例状态残留（PASS）。
8. **青年就业历史实验分析**：`analysis_report/` 2×2 因子描述效应、支持触达与基线-终点变化表准确渲染（PASS）。
9. **页面刷新（`F5`）与浏览器前进/后退**：在 `#studio` 与 `#analysis` 间后退及直接刷新页面，自动异步恢复当前历史实验，不回退为规则模拟（PASS）。
10. **样本库图表排版与统一 Agent 检查器**：CFPS 年龄分布柱状图标题与柱顶数值间距 `28px` 无任何重叠；右侧检查器完整保留异构属性与 `null` 缺失标记（PASS）。
11. **5 步人群构建器 → 实验设计传递**：分层抽样保存后自动跳转 `#design` 第一步，展示已载入研究人群溯源横幅（含真实样本 ID、数据版本与随机种子），且 Python 引擎导入、`matraix_persona_adapter.py --self-test` 与 `qa/contracts.mjs` 全部通过（PASS）。

### 6. 当前边界与说明
- 本地 `4343` 端口保持只读安全科研预览模式，不调用外部付费 LLM API；新实验提交运行需在配置 `OPENAI_API_KEY` 后通过 Python 引擎 CLI 或任务服务执行。
- 所有修改均保存在本地工作区，尚未执行 `git commit` 或 `git push`，等待研究者确认后推送。


---

## 十二、SOCIUS 研究工作台与人智协同实验设计升级

### 1. 研究工作台信息架构重构（`#home` · `work.mjs` / `work.css`）
- **研究者项目优先**：将「我的研究项目与实验草稿」提升为页面第一主区域，支持创建空白项目、查看实验范式与就绪状态、继续上次编辑、一键进入控制室结构预演、复制与删除项目，以及从已保存的研究人群一键新建实验（`newFromCohort`）。
- **自然的空状态引导**：未创建项目时呈现清晰的双胶囊智能体协同引导区，不展示无关累计技术统计或虚构记录。
- **实证案例与可复用模板下沉**：江西公共事件时机实验与青年就业 2×2 实验置于工作台下方「实证研究案例与学习模板」专区，完整保留只读历史回放与统计分析入口，并新增 **「复制配置为新草稿」**（`cloneCase:jiangxi` / `cloneCase:employment`），复制后生成与原归档完全隔离的独立研究项目。

### 2. 面向社会科学研究逻辑的 6 步实验设计流程与 Python 引擎 1:1 映射（`#design` · `projects.mjs` / `work.mjs`）
- **彻底解决跨案例条件与材料混用**：新建空白项目采用中性初始画布（零江西演唱会残留文本）；江西模板与就业 2×2 模板的样本池、刺激材料、实验因素矩阵和测量量表严格隔离。
- **6 步社会科学工作流**：
  1. **研究目的与类型**：研究议题（`topic`）、4 种真实引擎支持的实验范式（探索性基线模拟 `exploratory` / 单因素对照 `single_factor` / 干预时机配对 `timing_3arm` / 双因素 2×2 `factorial_2x2`），研究问题与工作假设均设为选填，不强制由 AI 生成。
  2. **研究对象与分组**：直接绑定样本库双真实池、已保存自定义人群或自有上传 CSV/JSON，映射 `n_users`、`n_influencers`、`age_min/max`、`assessment_target_only` 与共享 T0 初始群体对照机制。
  3. **社会环境与机制**：将底层参数转化为清晰的社会科学语义（网络关注密度 `follow_probability`、互关朋友对 `n_friend_pairs`、动态关注演化 `enable_relation_updates`、加权推荐 vs LLM 语义重排 `recommendation`、四维信息流权重滑块 `popularity/recency/interest/social_weight`、反思周期 `memory_interval`），工程细节收纳至高级设置抽屉。
  4. **实验条件与材料**：按选定范式动态切换（单组种子帖 / 单因素对照刺激 / 三组早晚干预步与 `require_read` / 2×2 四单元格刺激矩阵与 `intervention_post_count`）。
  5. **观察指标与量表**：后端新增 `GET /api/v1/scales`（`serve.py`）实时读取 `metrics/` 下 22 题就业量表、13 题公共议题主量表与 4 题行为核查补充题，支持展开审阅全部真实题项及施测日程。
  6. **方案审阅与运行**：自动检测参数冲突与待补充项、核算模块级模型调用次数，并编译输出与 `socialsim` 1:1 对应的引擎配置 JSON 及研究方案 Markdown。
- **右侧实时实验蓝图可视化（Live Experiment Blueprint）**：随编辑实时绘制实验分组与共享前缀分叉时间轴 SVG / 2×2 矩阵 SVG、网络密度与推荐四维权重比例 SVG 及研究对象胶囊头像摘要。

### 3. 人智协同实验设计助手与研究者主体性保障（`projects.mjs` / `work.mjs` / `app.mjs`）
- **诚实透明的协同架构**：明确标识为「本地结构解析 · 零 API」，绝不将本地规则冒充外部付费大模型，同时提供 2 组显式标注 `【示范对话】` 的协同流程体验。
- **自然语言意图解析与针对性追问**：支持从研究者自然语言描述中提取议题、范式、样本规模、年龄段、时间步、推荐偏好并推荐匹配的现有样本池与量表；对缺失的刺激正文或初始种子帖提出澄清问题，绝不擅自编造理论假设或实验材料。
- **三种协同模式与决策溯源控制**：支持 `逐步协同探索`（限制单次自动改动项，防止理解进度滞后）、`完整方案解析` 与 `纯手动编辑`（收起助手栏）；每个配置项显式区分 `研究者设定`、`助手建议 · 待确认`（附单字段 `[确认]` / `[还原]`）与 `案例模板`，并提供一键 `撤销助手修改`（`undoStack`）与 `全部确认为研究者方案`。

### 4. 模型与运行环境管理（`serve.py` / `projects.mjs`）
- 新增后端安全状态接口 `GET /api/v1/runtime/status`（仅检测 `OPENAI_API_KEY` 是否存在于环境变量或 `.env` 及 Python 引擎就绪状态，永不回传或前端存储密钥明文）。
- 全局顶部导航与设计器第 6 步集成「模型与运行环境管理」弹窗，支持配置第三方云端服务、自定义兼容 API 与本地部署模型（Ollama / vLLM），并按引擎实际 `LLMClient` 架构支持全流程统一模型或分模块指定（`synthesis_model`、`simulation_model`、`assessment_model` 及预留 `assistant_model`）。

### 5. 验证结果
- 全部前端 `.mjs` 语法检查、`qa/contracts.mjs` 契约测试、Python `/api/v1/scales` 与 `/api/v1/runtime/status` 接口测试通过。
- 真实启动后端与 Chrome CDP 完成 6 大端到端流程验证与高清截图复核（空白工作台层级、模型环境自检、自然语言提取+撤销+示范对话+研究者确认、四维推荐权重与 22 题真实量表加载、就业 2×2 模板克隆零串用、刷新持久化与控制室结构预演及历史归档回放兼容）。

## 22 · SOCIUS 观察空间 · 2026-12-17
- 在含未提交项目设计器修改的 main 上保留原目录，创建独立 socius-observatory，使用 4344。读取 archives/case1_employment 与 archives/case2_jiangxi、既有历史包和 Python 引擎，保存两个案例升级前实拍。
- 归档配置只补充数值白名单与基线中存在的材料键。按同组、前一步事件 ID、发送者和原帖或评论校验互动来源。修复跨测评步沿用空值。未重跑模拟。
- 待完成个人信息流、传播与对照视图及逐组回归。

## 23 · 历史数据观察与三尺寸复核
- 跟随个体、样本库同 ID 跳转、输入矩阵、逐步记忆与行动、网络图层、帖子传播接力和群体/同人/条件三种对照已接入。全周期汇总仅在最终步开放。已将就业转发统计与江西通报口径分开。
- qa/check.mjs 对照 7 组、91 帧与主补测评记录，无无法归属的互动输入或触发消息。qa/browser.py verify 在 Chrome 中通过切组、个人浏览、筛选、播放、回退、刷新及从测量点回查成员。截图复核后移出遮挡网络底部节点的图例，调整四组布局。
- 待完善推荐上下文、最终交互回归与说明。

## 24 · SOCIUS 控制室本轮交付
- [x] [版本、启动说明、证据口径和对照截图](socius-observatory/README.md)。本地入口 http://127.0.0.1:4344/#home ，稳定版 4343 不变。
- [x] 推荐依据按前一步记忆和帖子状态、当步顺位与曝光、关联动作、当前记忆和全社区结步状态展示。没有估算权重贡献。七组各 50 人同 ID 与人口属性均和样本库一致，无普通推荐标为 following。
- [x] QA 最终复测通过。两例共 91 帧、13,932 条执行动作、21,402 条测评。转发输入已读 295 / 95 人次（全部原帖）。浏览器三尺寸与 T3 导出回查均通过，38 张截图仅留本地。没有修改原始实验、覆盖既有开发、调用模型或推送远程。
- [ ] 未来如需推荐分项归因，应在新实验中显式记录候选集和评分。历史记录保持原样。

## 2026-12-17 · SOCIUS 协同与结果解读（4344）
- 改动限定于 socius-observatory 独立副本。改前备份在 .local-backups/socius-pre-assistant-20261217-020722.tar.gz。4343 稳定版、引擎和归档未改。
- 已完成六步导航、助手与蓝图切换、参数差异预览、逐项采纳、撤销保护。工作台、样本、设计、回放、分析共用本地规则侧栏。项目与实验分别存储讨论。
- 结果页引入等长核查发言窗口、就业 ANX01 组内配对变化、依据链接及 HTML 批注，重排 SVG 与图注。正在用 qa/coach.py 复核双案例及三种宽度。
- 浏览器复测发现侧栏遮挡工作台入口、1280 样本页横向溢出和回放轴被遮挡，已分别通过重新分配可用宽度、表单换行、限制面板高度修复。qa/coach.py 和 qa/verify.py 已在两案例、三种尺寸通过；qa/links.py 与 qa/check.mjs 已通过。江西 T4–8 与 T8–12 两个等长窗口核查发言为 270/261 条，参与者 46/41 人。就业 ANX01 评分下降人数按 A–D 分别为 8、3、8、3（各 12 人配对）。待做手动修改保护与长标题等边界复核。
- 收尾验证完成。长题名原文包含“则null”，显示层翻译为“则记为缺失”，题目原始键与证据路径不变。qa/coach_edges.py 两案均通过，检查三种宽度的最长题目、SVG/PNG 下载、干预步/施测间隔解析、逐项采纳、手动改动后拒绝覆盖、跨页草稿隔离和上传控件。按项目、运行在本地保存，打开状态保留到本标签页会话结束。无付费请求，无新运行依赖。
- 截图在 socius-observatory/screenshots/，可查 jiangxi-old-design / jiangxi-design / jiangxi-proposal / jiangxi-discuss / jiangxi-long-label / employment-charts。说明补入独立副本 README.md。协同能力仍为本地规则与归档查询，尚无开放式生成对话、多设备同步或自动因果推断。未提交或推送。

## 2026-12-17 · 数字人口、材料导入和运行环境
- 已在 socius-observatory（4344）将导航更新为数字人口样本库。工作台、设计页共用 intake.mjs，支持四类 CSV/JSON、模板、列映射、筛选、预览和确认。边界见 README.md。未创建真实传播链或修改归档。
- 模型设置分离临时编辑与保存，修复勾选框、按钮、温度 0 和运行状态提示。改前备份位于 .local-backups/socius-import-before-*.tgz。
- qa/browser.py intake 在两案入口 1280×800 通过，覆盖配置保存与取消、非法样本、四类导入、社媒类型及日期筛选、刷新恢复。截图为 screenshots/*-import-preview.png 和 *-model-settings.png。未启动实验或调用外部模型。尚未支持真实评论树、动态多事件序列或真实数据与模拟结果校准。
