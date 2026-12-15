# 01｜青境现有架构、数据与能力边界

2026-12-15 · Phase 0 · [项目对比](02_open_source_comparison.md) · [产品设计](04_demo2_product_design.md) · [实施计划](05_implementation_roadmap.md)

**继续扩展当前前端。** 已有的 `run.frames` 足以驱动一个能回看帖子、互动、记忆、关系与测评的控制室。首轮只需要在浏览器里按步读取、建立索引和联动视图。后台真正暂停、接受干预、返回轻量增量数据需要另立接口。最大交付风险是缺少可演示的真实运行快照。

## 核查范围与可复核结果

- 工作区根目录没有 `.git`、`results/`、测试目录或旧归档。新增文档前有 120 个文件，前端 57、`socialsim/` 31、`scripts/` 4、`configs/` 6、`metrics/` 4、`data/` 16，另有 `README.md` 与 `requirements.txt`。逐目录盘点，跟读入口、数据读写和关键交互。原始用户材料仅检查结构、计数与来源校验，不摘录个人内容。
- 直接在 Python 进程中调用 `RunService.dispatch('GET', ['runs'])` 得到 `(200, [])`。`catalog` 返回 job 22 项、dibao 13 项，`liveModel/jiangxi=true`，`naturalLanguageParser/pause/stop=false`。这是只读服务层检查，未启动网页、未验证浏览器实跑或模型连通性。`liveModel` 表示有模型路径，不保证已配置。
- 分别执行 `python3 -B scripts/run_jiangxi_timing.py smoke --check` 和 `python3 -B scripts/run_jiangxi_timing.py full --check`，均通过，读取 16 帖、10 条评论。`scripts/prepare_jiangxi_timing.py` 检查截止时间、材料和来源散列，`scripts/prepare_jiangxi_profiles.py` 检查画像与来源。`--check` 在加载密钥、创建实验结果之前退出。未运行模拟、重算、续跑或安装依赖。
- 当前可证明引擎和材料存在。交付目录不含以往三组结果、配对表、CFPS 资料。浏览器本地存储和本工作区外的研究档案不在本次清点范围。

下文路径以项目根目录为基准。`W/` 指 `qingjing-socialsim-frontend-20261106/web/`，`F/` 指 `W/socialsim/`。同名的根目录 `socialsim/` 是 Python 包。

## 1. 从界面到实验文件

| 层次 | 实际入口和责任 | 可复用处与约束 |
|---|---|---|
| 启动与会话 | `scripts/serve_platform.py` 装入 `W/server.py`，注入 `RunService`，默认 127.0.0.1 端口 4340。前端目录 `start-preview.py` 在符合条件的非 Windows 环境转到集成入口，Windows 分支只做静态预览 | `W/index.html`、`login.html`、`login-gate.js` 为本机演示入口。页面会话不能提供研究数据访问隔离。单独运行 `W/server.py` 没有注入模拟服务 |
| 前端 | `W/workspace.html` → `F/app.mjs`，原生 HTML、CSS、浏览器 ES modules，字符串模板、事件委托、dialog 与本地存储。未发现前端包清单、构建步骤或外部 UI 框架 | `F/ui.mjs` 提供转义、表格、徽标、下载等。`app.mjs:48` 的 `render` 先清理再重写整个容器，适合换页。连续播放若沿用整页替换，会丢失焦点、滚动与动画上下文 |
| 视图与样式 | `F/app.mjs:13,48` 接入 home、config、agents、run、mindset、compare、results。`workspace.html` 顺序叠加 workspace、setup、run、paper、refinement、redesign、case2 等 CSS | 以当前实际加载顺序为准。新增样式限定在控制室根节点，避免继续覆盖全局。保留原详情、表格、空状态和导出 |
| 数据接口 | `F/data.mjs:createDataAPI`，`F/backend.mjs`，`app.mjs:34–39`。默认 remote，demo 模式可读本地示例及导入 | 复用 `getRun`，在其后增加只读适配器。对选中且活跃的 remote 运行每约 5 秒轮询，隐藏页面跳过，按 ID、连接实例及 revision 等判断更新。只更新当前运行，跨组需主动刷新 |
| 服务 | Python 3.10+，标准库 `ThreadingHTTPServer` → `W/server.py:704` → `socialsim/platform.py:RunService` → `platform_worker.py:execute_job` | 持久化任务文件、子进程执行、PID 探活。创建与操作均检查活跃任务，平台同一时间只接受一个活跃任务。模型请求并发与实验并行数分开 |
| 引擎与分析 | `socialsim/__main__.py` CLI，`initialization.py`、`simulation.py`、`jiangxi_runtime.py`、`llm.py`。`requirements.txt` 列出 openai、pandas、matplotlib、igraph、leidenalg、scipy | 沿用原 CLI 与 worker。`analysis.py` 输出统计及图表，`announcement_analysis.py` 专做江西配对，`community/pipeline.py` 为独立圈层分析入口。根 `metrics/*.json` 是量表文件 |

`platform_worker.py` 对通用新任务执行初始化或复制初始池，再按需执行引擎和分析。通用续跑/分析回到 CLI，江西走专门分支。仅初始化后点击开始运行时，`F/run-pages.mjs:bindRun` 会引用原初始池并创建新的运行 ID。任务在 `results/.platform/jobs/`，默认平台输出 `results/platform/<id>/`，可按接口规则指定 results 内子目录。`RunService.records` 也发现含配置和初始化的 CLI 目录，分配 `saved_…` 键。发现单组目录不自动恢复平台的三组任务元数据。

## 2. 接口盘点

以下均相对 `/api/v1`，见 `socialsim/platform.py:142–157,170–274,288–末尾` 及 `F/data.mjs:232–285`。只读路由也接受 HEAD。`W/server.py` 另有 `/api/cases`、`/api/active`、`/api/export`、`/api/import` 版本库接口，不能替代实验运行 API。

| 请求 | 现有返回或副作用 | 对 Demo 的意义 |
|---|---|---|
| GET `/health`、`/catalog` | 引擎标识、密钥配置标志、能力、量表、默认值、动作、日志及 CSV 字段 | 驱动表单、禁用无能力按钮。模型服务地址与本机 API 地址分开 |
| GET `/runs` | 每个记录先算 `view`，再把 `frames`、`llmCalls` 置空，仍保留初始状态、最新实体、测评和统计 | 可做列表与摘要，不宜每个动画帧刷新。不能用列表记录判断无快照 |
| GET `/runs/{id}` | `id/sourceRunId/poolId/config/scale/status/revision/completedSteps/initialState/frames/metrics/capabilities` 等，部分记录有 progress、error | 已提交快照全量返回，缓存依赖文件时间、任务与日志。用实际 `frames[].step` 确认 t0 及最新步。`completedSteps=0` 也可能尚无 t0 |
| GET `/runs/{id}/comparison` | 平台江西子运行返回 `summary/tables/pairing`。只有 summary 有效时读取 CSV，单元格来自 `csv.DictReader` | 通过 `comparisonUrl` 获取，空串保留缺失，数值显式转换。普通任务和仅发现的 CLI 运行无此保证 |
| GET `/jiangxi/archive/…` | 需存在于 `W/cases/jiangxi` 的 JSON | 当前资源缺失，`backend.mjs:isArchiveRunId` 恒为 false，`app.mjs` 还要求 archive 模式。`case2-*.mjs` 存在不代表归档可访问 |
| POST `/runs` | 通用 `operation=init/run`，`scaleId=job/dibao`，可复用 initialState 或输入 content，两者互斥。江西 `caseId=jiangxi` 仅 run，选 smoke/full。成功 202 | 可能产生模型费用，含仅初始化。`create` 按 catalog.defaults 限制配置键，拒绝重复 ID。不得把 configs 中所有字段直接放开 |
| POST `/runs/{id}/resume`、`/analyze` | 非活跃且具备能力时提交，202。通用延长通过 resume 传 `n_steps`，江西保持步数，操作作用于所在任务 | 续跑可能收费。analyze 会写分析结果。没有 pause、stop、实时访谈、任意步干预、逐帧 GET 或 SSE 路由 |

## 3. Agent 和时间步如何形成

1. **初始化**。`socialsim/initialization.py`、`content.py`、`core.py:87–136` 定义画像、内容池与有向关注图。`state.users[user_id]` 含 `role/demographic/initial_item_scores/profile/short_term_memory/long_term_memory/history/recommended_post_ids` 等，可有 `scenario_state`。`agent_context` 选取叙事画像和记忆等，原始初值不直接传入决策上下文。互相关注形成 friends。江西 `jiangxi_runtime.py:60–84` 保留审阅画像和角色，重置实验记忆、历史。
2. **t0**。`simulation.py:71–82` 从初始化或最后提交状态恢复，首次独立测评后提交 t0。画像分、t0 评分、后续评分分别保存。初始帖子可在 t0 state 中，不能当作本步新发帖。
3. **推荐与决策**。每步深拷贝状态，按 seed + step 打乱处理顺序。`agents.py:Recommender` 依据热度、时新性、兴趣和关注筛选，排除本人和已推荐内容，可用模型重排。队列含系统、待送互动和推荐。先基于同一步起始关系完成所有决策，再执行互动。行号或渲染顺序不能解释为真实时间或因果先后。
4. **执行**。`interactions.py:InteractionEngine.execute` 校验可见目标和重复操作，支持 post、comment、reply、like、repost、dm、follow、unfollow。拒绝记录含 reason，仅 executed 写入个人历史。转发更新原帖并向关注者排队，不能假造新帖。`relations` 记录步前后边集合净差，和动作次数可能不同。
5. **记忆与测评**。`agents.py:60–末尾` 短记忆每步基于已浏览内容和执行动作更新，长记忆按 memory_interval 反思。通用按 eval_interval 及末步测评，支持目标子集、仅 T0 条目和 null。`configs/default.json` 默认 10 人、2 位领袖、12 帖、10 步、记忆间隔 3、测评间隔 2、seed 42。`platform.py:catalog/create` 白名单未开放任意因子设计、网络重连或互动开关，即使底层配置有这些值。
6. **提交**。`simulation.py:16–62` 先写 `snapshots/.pending` 再重命名为六位步号，写入完整 `state.json` 和逐步 JSONL。每行附 `run_id/step/record_id`，其中 record_id 按步、表、序号生成，跨运行不唯一。结束后汇总到 `simulation/`。实时观察读提交目录。不要读未完成的临时文件。

| 证据 | 可获得的内容 | 应避免的误读 |
|---|---|---|
| `frame.state` 与 `posts/comments` | 当步累计实体与本步新增实体，评论带 parent_id | 顶层 `run.users/posts/edges` 是最新状态，回看早期不得用它们填空 |
| `inputs/exposures` | 消息、推送来源、排名、是否浏览，江西另有广播标识与 delivered | 推荐、送达、阅读、行动分列。系统通知的浏览不能充当帖子阅读 |
| `actions/messages/relations` | 事件号、执行结果、对象、生成物、私信、关系变化 | 一次评论同时留下动作与实体，只计一次。私信不进入公共信息流 |
| `memories` | kind、memory，短记忆有 observed、actions，长记忆可有 reflection | 摘要和反思是模型生成记录，缺少更新不能填入将来的记忆 |
| `assessments/supplemental_assessments` | 主测评与补充测评，按人、步、题项记录 score、reason、model | 引擎共写 10 类表。API 单帧保留 primary 与 supplemental 副本并合入 assessments，界面常规日志有 9 类。切勿再拼一次 |

## 4. 实验比较与现有页面

江西配置由 `scripts/run_jiangxi_timing.py:load_config` 合并默认、`configs/jiangxi/` 基础配置与 `configs/jiangxi_timing/` 覆盖项。以最终有效配置为准。`announcement_experiment.py:group_config/copy_prefix/run_experiment` 先跑 none，再分别复制 none 的干预前历史给 early、late，日志保留 `shared_from_run_id`。平台子键为 `<id>__early`，配置 run_id 为 `<id>_early`。按 API 元数据关联，勿拆字符串猜归属。

| 预设 | 每组规模 | 早 / 晚发布 | 测评步 | 江西共同比较基线 |
|---|---|---|---|---|
| smoke | 3 人 × 4 步 | t2 / t3 | 0、1、2、3、4 | t1 |
| full | 50 人 × 12 步 | t4 / t8 | 0、3、4、7、8、11、12 | t3 |

`announcements.py` 与 `jiangxi_runtime.py:136–216` 在相应步发布并全员送达，两个预设均 `require_read=false`。`metrics/dibao_observed_users.json` 有 13 项，`metrics/jiangxi_announcement.json` 另 4 项。`platform.py:metrics` 通用变化以 t0 为准。`announcement_analysis.py:90–末尾` 核对共同用户、配置、前缀、广播，再按早发前一步至终点算配对变化、按各自发布后相同间隔算另一组对照。详见 [D 页口径](04_demo2_product_design.md)。

| 已有实现 | 可直接保留 | 缺口与复用方式 |
|---|---|---|
| `F/app.mjs:renderHome`、`F/data.mjs:load/parseRunFiles` | 运行选择、示例、导入与连接恢复 | demo 含两条就业对照、一条公共讨论，由 buildDemoRun 构造。导入限 80 MiB、单一 initialization/scale.json、连续快照与 t0 校验，未按江西三组和补充测评导入。没有独立科研项目实体 |
| `F/setup-pages.mjs`、`F/backend.mjs` | 通用表单、初始池、内容、画像、江西新建表单 | 已有 JSON 配置导入导出，导入按 catalog.defaults 校验，完整后端配置不一定可原样回填。parseNatural 为规则提取。network 是选中居中、最多 80 人的 SVG 环形图，现取 run.edges。需改成按步投影并固定位置 |
| `F/run-pages.mjs:renderRun/bindRun` | 步进、滑条、约 1.7 秒定时回放、按人查看输入/行动/记忆/测评与日志、原始记录弹窗 | 活跃任务主按钮显示处理中。没有完整公共帖流、跨视图选择、倍速和跟随最新。`pollRun` 获取更新不会自动保证游标追帧 |
| `F/app.mjs:renderMindset/renderCompare`、`W/redesign/qj-chart-redesign.js`、`chart-interaction-redesign.js` | 量表轨迹、分布、图例与框选、最多三项运行选择、同量表/池/终点检查、配置差异 | `F/ui.mjs`、`distribution-chart.mjs` 重导出 redesign 组件，`F/chart-export.mjs` 导出 SVG。需补指标→贡献人→当步记录跳转 |
| `F/run-pages.mjs:renderResults/bindResults`、`backend.mjs:backendProgress` | 四张统计表，配置、量表、用户、运行包、逐表日志导出及完成后的配对 JSON 链接 | 运行包 JSON 与目录导入格式不同。缺少公开展示的最小化导出与江西配对表联动 |
| `socialsim/community/data.py:interactions`、`network.py`、`pipeline.py`、`configs/community.json` | 离线圈层、迁移、态度与网络结构表，默认固定圈层、Leiden、5 步互动窗，评论/回复/私信权重 | 分析用图会聚合成无向加权图。现有 API 未暴露圈层表，不能把界面有向关注图叫作 Leiden 结果 |

**建议保留原生模块、现有图表、同源 API 与两个引擎路径。**先从 `getRun` 派生可追溯的帧视图。只有实测全量传输或整页重绘超过预算时，分别优化读接口和局部更新。前端独立可交付的范围、另需后端支持的控制和验证顺序见 [05](05_implementation_roadmap.md)。
