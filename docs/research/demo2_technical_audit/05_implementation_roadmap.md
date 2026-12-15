# 05｜2–3 天交付路线与后端边界

2026-12-15 · **方案，待确认后实施** · [架构](01_existing_architecture.md) · [开源来源](02_open_source_comparison.md) · [技术](03_visualization_technology.md) · [产品](04_demo2_product_design.md) · [许可](06_licensing_and_dependencies.md)

## 结论

**打开已保存实验 → 在 C 回放和检查 → 在 D 复核差异 → 返回原始行为。** 首先完成 C，其次 D，最后轻改 A/B 的入口和条件摘要。采用原生 ES modules、DOM、已有 SVG、CSS、现有 `/api/v1` 及轮询。外部仓库只借鉴交互逻辑。无需迁移 React、换引擎、部署图数据库或购买模型调用。

**真实演示有一个前提。** 当前 `GET /runs` 的服务层检查为空，江西仅有材料。若有来源明确、授权展示、已脱敏的兼容快照，可离线展示真实模拟记录。缺少这些记录时，2–3 天可以做完交互演示，但不能声称已展示真实模型结果或真实三组差异。两套预设通过 --check 仅说明输入可用。没有费用授权不新跑实验。

## 1. 分日交付

下列为一名熟悉原生 JS 的开发者、每日约 8 小时、保留现有主题和导航的工程估算。未含获取数据授权、重建旧版本数据、模型运行等待或生产上线。时间紧张时按表中顺序裁剪。

| 时间 | 工作、依赖与难度 | 交付检查 |
|---|---|---|
| 第 1 天上午，3 h | **数据与时钟**。核查数据来源，选真实记录或显著标记的示例。实现按运行与步的索引，分离播放、跟随和任务状态。中，依赖当前 `getRun` | 跳回 t0 看不到未来帖子和记忆。无帧有空态。播放、拖动、倍速不触发 POST |
| 第 1 天下午，5 h | **C 的主区域**。在原运行页增加控制室视图，做帖子、评论/回复、点赞转发增量与原始记录抽屉。中，依赖索引 | 选一条回复能回到父评论和原帖。被拒动作不增加计数。旧日志页仍可用 |
| 第 2 天上午，4 h | **C 的联动**。固定 SVG 位置、选中人高亮、一跳邻居、个人输入与当步记忆。中，依赖第一天的选择状态 | 点节点与头像得到相同个人。步进保留选择，切运行清空旧索引，私信不会出现在公共卡片 |
| 第 2 天下午，4 h | **D 与入口**。让逐步互动表/图可回查 C，保留现有对比和导出。A 添加“打开演示”及来源标识，B 仅复用已有配置摘要。中，依赖控制室可定位记录 | 至少一条指标→人→行为→原帖→返回路径。演练断线、空状态与回归。**到此可交付两天版** |
| 第 3 天上午，4 h | **有真实配对结果时**增加江西比较读取、基线与 n 标记、同一步切组。中高，依赖有效 pairing 与三组身份。**缺失时**加强普通对比的可比性提示、B 页 JSON 差异及 A 页模板 | 无效时解释原因，不造数据。普通样例保留原始来源和推荐策略说明 |
| 第 3 天下午，4 h | **收尾验证**。优化局部刷新、键盘、减少动画、脱敏导出检查、投影屏和窄屏验收。中，依赖前述功能 | 走完演示脚本，保存验收记录。若延期，先砍全网放大和装饰动画，保留来源、回查与原页面退路 |

### 数据入口的优先顺序

1. **平台运行**。优先经 `listRuns → getRun` 读取已有服务记录，平台江西组再按 `comparisonUrl` 获取配对表。检查 config、scale、step、状态和来源。没有平台 job 信息的旧 CLI 目录可能以 saved_… 出现，不能自动当成平台配对任务。
2. **本地兼容目录**。现有 `data.mjs:parseRunFiles` 可导入单个合规运行，要求 80 MiB 以内、量表、初始化、连续快照与 t0 等。先在授权的脱敏副本上做兼容性验证。不要移动原始档案、覆盖旧结果、改写身份字段或假造 job。`run-bundle.json` 不能直接喂给目录导入器。
3. **三组外部归档或旧格式**。需额外只读导入器，验证 experiment.json、三组 config/初始化/快照、shared_prefix、comparison/summary.json 和 pairing_check.json，保留 supplemental_assessments。未校验时只做单组浏览或解释未兼容原因。此项不放入两天承诺。
4. **没有可用记录**。用 `sample_job_baseline` 与 `sample_job_llm` 展示界面，后者也由前端规则生成。江西只展示已校验的输入概况和计划时间线。所有示例标签进入图表、导出与讲解稿。真实录制、读入与性能验收另列待办。

## 2. 具体代码落点

`F/` 代表 `qingjing-socialsim-frontend-20261106/web/socialsim/`。以下新文件名为建议，Phase 0 没有创建这些业务文件。外部设计来源的完整仓库、目录和固定提交见 [02](02_open_source_comparison.md)。

| 来源与优先级 | 直接复用或小改 | 需独立开发及对应借鉴 |
|---|---|---|
| P0 青境 `F/data.mjs:createDataAPI`、`app.mjs:selectRunId/pollRun` | 复用读取、已有请求防串、数据源选择、连接恢复。为并行对比增加按来源和运行的请求代次 | 新 `frame-view.mjs` 负责只读映射。借 Manyworld `dashboard/src/city/cityProjectionCore.js` 的投影边界，输出帖流、图、证据 |
| P0 青境 `F/run-pages.mjs:renderRun/bindRun`、`F/app.mjs:openDrawer/render` | 保留旧运行页、范围滑条、日志下载与清理钩子 | 新 `control-room.mjs` 与作用域 CSS。参考 GOD `agentsociety/frontend/src/pages/PixelReplay/index.tsx` 的跟随状态、选择和双控制区，参考 Manyworld `dashboard/src/lib/recordedPlayback.js` 的计时原则 |
| P0 青境 `F/run-pages.mjs:renderInputs/renderActions/renderMemories` | 这些为模块内部函数，先抽纯渲染函数或复用已有页签，不直接假定可 import | 帖卡、线程、增量计数、个人检查器。依据 OASIS `oasis/social_platform/schema/` 的对象关系与 Smallville `environment/frontend_server/templates/demo/main_script.html` 的活动提示自主实现 |
| P0 青境 `F/setup-pages.mjs:network/userDetails` | 抽出 SVG 和画像字段，移除对最新 run.edges 和居中重排的依赖 | 新固定坐标、临时边和事件选择。用 `socialsim/community/data.py:interactions` 核对评论/回复对象，私信从公开层剔除 |
| P0 青境 `F/app.mjs:renderCompare/renderMindset`、`F/run-pages.mjs:renderResults/bindResults`、`F/ui.mjs`、`F/chart-export.mjs` | 保留原图、数据表、导出和已有检查。先从活动表行加跳转，不阻塞于重写图表交互 | 新证据列表、跨页回跳、筛选恢复。有数据再写 `comparison-view.mjs`，渲染已有配对 JSON。参考 SiliSocS `src/silisocs/studio/templates/explore_compare.html` |
| P1 青境 `F/app.mjs:renderHome`、`F/setup-pages.mjs:renderConfig/readParams/validateConfig`、`F/backend.mjs:jiangxiForm` | 保留导入导出、现有表单、江西入口，配置以 catalog.defaults 白名单为准 | 案例卡、条件摘要、预检差异。参考 SiliSocS `src/silisocs/studio/forms.py` 与 `templates/scenario.html` 的字段映射 |

观察模式只暴露读取与本地回放。提交流程仍进入原表单。新页面先作为 `run` 内可切换视图，不改旧文件数据格式，回退时恢复原 `renderRun/bindRun` 入口并销毁新增监听器。

## 3. 适配层契约

这是拟议浏览器内部契约，不是已存在的新 API。源字段见 `socialsim/platform.py:RunService.view`、`simulation.py:commit`、`interactions.py:execute`、`content.py:add_comment`。

| 投影 | 输入与关联 | 不变量 |
|---|---|---|
| runKey | sourceMode、连接来源、`run.id`，另存 sourceRunId、experimentId、groupId、poolId、config.seed、caseId、revision | 请求用 API 键，回查原文件用原始 ID。revision 作刷新信号，不是档案内容哈希。不得把 demo、imported、remote 混作同一实验 |
| frameView | 按 frame.step 建 Map，校验 state.step，state.users/posts/comments 统一为 ID 索引。仅取 step ≤ cursor 的历史 | 无当前帧则提示缺失。初始化可单独预览。任何渲染操作不得修改 run、state 或源日志 |
| evidenceRef | runKey + step + 表名 + record_id，另留 event_id、user_id、shared_from_run_id | 重复键报告错误，缺 ID 时只显示带来源说明的本地行定位，禁止把临时索引伪装成引擎 ID。重放前缀保留来源 |
| thread | post → created_id。comment → target_id 为帖子，created_id 为新评论。reply → target_id 为父评论，再取其 post_id。like/repost → target_id 为原帖 | 同时出现动作与内容行仅计一次。初始帖和广播帖可能无对应 post 动作。帖子计数用步末 state，本步增量只取成功动作 |
| agentView | frame.state.users[uid]，按 uid 关联 inputs、exposures、actions、memories、assessments。输入消息键为 run + step + uid + message.message_id | 使用 source_message_id 找本步消息，找不到则保留未知。用消息快照展示当时上下文，不能用步末评论替换 |
| graphView | state.edges 为关注，friends 为互关。互动由 actor 指向帖子作者、父评论作者或目标用户。relations 用于展示净变更 | 非群体对象与自环单独标注。互动层切换不改关注图。直接互动、实际曝光与转发意向分开 |
| outcome | `metrics.activity_by_step/aggregate_by_item/individual_scores/summary_overall`，补充读 `comparisonUrl` 的 summary、pairing 与 tables | 同一 API 帧不可重复合并主/辅测评。保留 measure、题项、时窗和分母。CSV 空值先归缺失，再转数值 |

以**回查回复数**为例，从 D 页回复数 → 过滤指定运行和步的 executed reply → 每行 evidenceRef → C 页同一步定位作者和父评论 → 从 source_message_id 查看浏览输入。配对变化则先从 paired_effects 下钻到 paired_individual_effects，按组、user_id、measure、题项和前后步定位评分。行为是同窗证据，不能自动归为评分原因。

播放状态建议单独维护 `cursor / latestCommitted / followLatest / playing / rate / selectedUser / selectedPost`。选择历史时冻结 cursor，轮询只更新 latestCommitted。换运行先停表并丢弃旧响应，只有明确对齐的实验组才迁移选择。分组比较时刷新各组详情，不能把 `/runs` 的空 frames 当作没有数据。

## 4. 后端配合的分界

| 后续阶段 | 要做的事 | 所需配合、依赖、难度 |
|---|---|---|
| P1 读取优化 | 新增轻量运行摘要、按步详情、按修订号检查变更，公开视图单独投影 | `socialsim/platform.py` 与 `web/server.py` 追加只读路由并做兼容测试。先实测体积和延迟，再决定是否做增量或 SSE。中，无需改变决策算法 |
| P1 归档与研究项目 | 旧三组导入、项目/条件/运行的持久关系、配置与材料指纹、圈层分析表读取 | 读已有文件，单独保存索引与元数据。依赖格式版本、材料权限和配对校验。中高。不要直接恢复 `case2-*` 的旧固定路径 |
| P2 真正暂停/继续/单步 | 新建受控任务状态与命令，展示“请求暂停中”到“已暂停”的确认 | `platform.py` 接收命令，`platform_worker.py` 与通用/江西循环在完整提交边界协作，处理在途请求、恢复一致性、跨组切换和重复命令。高，需另行确认修改引擎范围 |
| P2 提问、人工干预、分支 | 问答记录与模拟记忆隔离，干预另开实验分支并记录父运行、步、主体、参数、材料指纹和操作者 | 依赖权限、费用确认、可恢复状态、审计与重新配对规则。高。不能沿用原研究结果标签。快进计算不得跳过未执行步骤 |
| P3 可选展示 | 经任务验证后再考虑 3D、复杂网络或多因素画布 | 依赖投影稳定、硬件测试、无障碍回退与素材许可。中高至高，独立加载，不影响主研究路径 |

## 5. 验收与演示脚本

- **无写入**。在观察模式阻断所有 POST 后仍能选择、切步、回放、过滤和导出。检查浏览器网络记录，确认无模型请求、无外部字体或远程脚本依赖。禁止借 analyze 或 resume 补缺失档案。
- **无时间泄漏**。从最新步返回 t0，逐个比对帖数、评论、关注与记忆。重复播放不重复计数，拖动时到达新快照不抢焦点，快速切组不串帧。
- **证据守恒**。按步核对各执行动作与 activity_by_step。内置示例 `data.mjs:advance` 在 t2 有 target_id 为 not_visible 的拒绝夹具，应能在审计里找到且不计点赞。真实记录另抽查至少一条可定位事件。缺少某类事件就换已有类型，绝不补造。
- **比较正确**。核对有效数、空值、仅 T0 项和对照窗口。无共同样本不出均值，配对未通过不画差值。不同来源不混算。导出后用运行 ID、组、步、记录键定位原记录。
- **演示顺序，约 90 秒**。前 15 秒展示问题、来源与条件。随后 30 秒播放、停步并展开一条有记录的互动。再用 20 秒切到当事人的输入、记忆与关系。最后 25 秒从 D 页对照或单组趋势点回证据。若仅有示例，结束时明确指出哪些能力尚待真实档案验证。

**Phase 0 只提交调研文档。**后续开发、引入依赖、运行真实任务和对外发布均未执行。
