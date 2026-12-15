# 02｜六个开源项目的源码对照

2026-12-15 · [青境现状](01_existing_architecture.md) · [技术选型](03_visualization_technology.md) · [许可详表](06_licensing_and_dependencies.md)

**优先借鉴 SiliSocS 的工作流、GOD 的运行交互和 OASIS 的信息流语义。** 时间控制采用 Manyworld 的分层思路。Smallville 提供识别和跟随个体的设计启发。MiroFish 仅做交互观察。目标是让研究者从某个条件下的群体变化回查到具体行为。

逐一访问 GitHub 仓库并获取 HEAD 目录树。下表链接固定到本次检查的提交。前五个项目按路径选取源文件到工作区外的临时目录，补查模板等文件使用 GitHub 文件接口。Smallville 根树响应标记 truncated，依据 Django 的 template 和 include 链逐一读取具体文件。MiroFish 仅通过只读接口查看设计相关视图、清单和许可证。未运行上游应用，页面判断来自模板、组件与路由，未验证线上实例、帧率或可用性。仓库短名后的编号取提交前 8 位，链接使用完整 SHA。

| 仓库与快照 | 已核对的技术路径 | 最值得采用的单元 | 复用边界 |
|---|---|---|---|
| [sandbox-social/silisocs](https://github.com/sandbox-social/silisocs/tree/cfaa45bdd79bfe750e73f019ffc82b0f315c440a) · cfaa45bd | FastAPI、Jinja2、原生 JS、YAML | 配置镜像、预检、条件比较 | MIT。沿用青境 JSON 和服务 |
| [XiaoLuoLYG/GOD](https://github.com/XiaoLuoLYG/GOD/tree/72f32caa48e32e944a02c13b8a2d7e190c97cfdc) · 72f32caa | React 18、Vite、Ant Design、Phaser、SQLite | 回放与指令分离、人物检查器 | Apache-2.0。独立设计信息流布局 |
| [joonspk-research/generative_agents](https://github.com/joonspk-research/generative_agents/tree/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4) · fe05a71d | Django 模板、Phaser 3、步文件 | 稳定身份、活动标注、变化回放 | Apache-2.0。美术另核，不移植小镇 |
| [camel-ai/oasis](https://github.com/camel-ai/oasis/tree/087954fd7c22b209d6a82154ed9f6e23e99c1d54) · 087954fd | Python、SQL 表、igraph、Neo4j、NetworkX | 推荐与行为分开、身份与对象关联 | Apache-2.0。前端卡片需自研 |
| [manyai-labs/manyworld](https://github.com/manyai-labs/manyworld/tree/0cf05da696b79c01127c8b5c95f264694ada2f72) · 0cf05da6 | React 19、Vite、Three.js、查询与投影 | 历史游标、展示时钟、比较起点 | MIT。暂不接入 3D 引擎 |
| [666ghj/MiroFish](https://github.com/666ghj/MiroFish/tree/7657031ac01184afe2cb220f5ee3545573b5e843) · 7657031a | Vue 3、Vite、D3 | 图谱选中、报告关联证据 | **AGPL-3.0，设计观察专用** |

## 1. SiliSocS Studio ｜把一次运行放回研究设计

源码根为 [src/silisocs/studio/](https://github.com/sandbox-social/silisocs/tree/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio)。[create_app](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/app.py#L266-L288) 构建服务与模板，[页面路由](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/app.py#L691-L905) 将场景、研究、运行和探索分开。[pyproject.toml](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/pyproject.toml) 可核对 Studio 依赖。这个前端路径尤其适合青境的表单与浏览器模块。

| 机制与源码 | 实际做法 | 青境适配 |
|---|---|---|
| [forms.py 场景字段](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/forms.py#L306-L522)，[templates/scenario.html](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/templates/scenario.html#L5-L39) | 世界背景和规模、Agent 类与画像来源、环境 backend/动作、引擎 executor/loop/step/参与策略、Evaluation probes 等按字段和分组展现，高级项独立 | B 页将已有字段归入人群、环境、条件、运行、测评。人群映射人数/领袖/画像来源，环境映射内容与推荐，推进映射 n_steps，评估映射题库/节奏。没有对应的插件槽不展示 |
| [field_values](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/forms.py#L999-L1029)、[compose_files](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/forms.py#L1119-L1155)、[compose 和 change 监听](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/templates/scenario.html#L65-L77) | 表单 change 发字段路径补丁到 `/api/compose`，修改 YAML 则重新提取 values。保留未触碰文件，改动文件重新序列化并保留顶部注释块，不能承诺逐字往返 | 在 `setup-pages.mjs` 中以 JSON 草稿为单一来源。首版只读镜像和相对默认值的差异。以后若做反向编辑，先校验类型、未知键与路径，再整体更新草稿 |
| [preflight_payload](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/forms.py#L807-L852)、[jobs/stream、launch 与 control](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/app.py#L1473-L1544)、[_run_control.html](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/templates/_run_control.html) | 预检呈现工作量和发现，先校验再保存和启动。交互模式可从暂停开始，作业通过 SSE 发送事件，控制命令另发 | A/B 页显示计划人步、测评点、发送材料及费用提示。青境继续轮询，避免把人步当成模型调用次数或精确报价 |
| [studies.py](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/studies.py#L141-L183)、[study compare](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/app.py#L1137-L1167)、[explore_compare.html](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/templates/explore_compare.html) | 研究按假设下的条件数、场景数与种子重复数规划，比较接口传 baseline、compare、hypothesis。另有按 episode 对齐事件量和每运行合计的探索页 | A 页用现有 experimentId 收拢江西三组，D 页保留明确参照组、指标和横轴。普通运行手工选三条，不能自动声称已配对 |
| [Explore API](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/app.py#L1354-L1417)、[static/explore.js](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/static/explore.js#L404-L463) | 区分事件、实体、序列、关系、证据等读模型。播放及刷新有独立定时逻辑 | 在 `getRun` 之后实现纯 JS 选择函数，图表和检查器消费相同记录索引，不引入新的服务框架 |

## 2. GOD ｜将“我正在看哪一步”与“系统接下来做什么”分开

前端见 [package.json](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/package.json) 与 [main.tsx](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/src/main.tsx)。核心在 `agentsociety/frontend/src/pages/PixelReplay/`，后端路径以下相对 `agentsociety/packages/agentsociety2/agentsociety2/`。

- **画布与侧栏**。[index.tsx 的场景桥接](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/src/pages/PixelReplay/index.tsx#L1823-L2146) 管理 Phaser 场景、精灵、命中区域、鼠标缩放与悬停。[控制与侧栏 JSX](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/src/pages/PixelReplay/index.tsx#L3634-L3870) 用同一个选中 ID 连接画布和居民列表，侧栏可查摘要、交流、居民行动与位置。青境把主区域换成公共帖子，右栏显示选中者当步画像、行动、记忆。悬停只预览，点击锁定。
- **时间控制**。同一组件 3660–3738 行将本地 playing、currentIndex、followLatest、intervalMs 与 runLiveStep、liveAuto 分离。拖动退出跟随，步进不发模拟命令，间隔选项包括 1×、2×、4×。青境保留原滑条，新增“回到最新”和回放倍速。没有新快照时不越过最后提交步。
- **问答和干预**。[backend/routers/live_experiments.py](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/packages/agentsociety2/agentsociety2/backend/routers/live_experiments.py#L1370-L1518) 有 session、status、run-step、ask、intervene、auto、pause、stop、ws。已发生的交流、向选中对象提问、发送干预是三种语义。青境先开放已记录内容，研究者新发问需模型、独立记录和费用授权。干预另需生效步、作用对象、版本与分支。
- **Replay**。[storage/replay_writer.py](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/packages/agentsociety2/agentsociety2/storage/replay_writer.py) 用异步 SQLite 保存表和语义目录。[backend/routers/replay.py](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/packages/agentsociety2/agentsociety2/backend/routers/replay.py#L1056-L1299) 提供 timeline、steps/{step}/bundle、profiles 和 runtime-state 等读取接口。青境短运行直接查 frames。后续大运行可仿照“时间轴索引 + 单步详情”拆读接口，保留 JSONL 和快照存储。

## 3. Generative Agents / Smallville ｜保留人物连续性，移除地理隐喻

| 链路 | 代码证据 | 可迁移的设计 |
|---|---|---|
| 在线同步 | [frontend_server/urls.py](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/frontend_server/urls.py)、[translator/views.py](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/translator/views.py#L241-L297)、[templates/home/main_script.html](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/templates/home/main_script.html#L380-L481) | 浏览器上报环境再请求移动信息，Django 按步读写文件。青境浏览器只消费已提交帧，避免让展示进度参与决策 |
| 后端与表示 | [reverie/backend_server/reverie.py](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/reverie/backend_server/reverie.py#L315-L410)、[templates/home/home.html](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/templates/home/home.html) | 后端给出位置、活动符号、描述、对话及模拟时间。Phaser 在瓦片间移动人物。青境换成固定匿名标识、当步动作短语、帖子引用和对话线程 |
| 回放 | [reverie/compress_sim_storage.py](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/reverie/compress_sim_storage.py)、[demo 视图](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/translator/views.py#L26-L98)、[templates/demo/main_script.html](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/templates/demo/main_script.html#L380-L444) | 压缩文件保留发生变化的人物，服务端重建起始位置并传余下步，前端按速度过渡。青境直接比较相邻帧，跳步时按目标 state 重建。不得用动画推断中间行为 |
| 个体追踪 | [replay 与 replay_persona_state](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/translator/views.py#L152-L232) | 人名和步号共同定位个体。在青境用 run、user_id、step 定位。活动轨迹改成“收到哪条消息 → 已读哪些帖 → 执行哪些动作 → 更新了什么记忆” |

不采用物理距离、行走速度或像素素材。在线社区不存在可信坐标时，把“站得近”解释成态度相近或接触频繁会误导研究者。

## 4. OASIS ｜移植行为语义，自己绘制社区界面

- [oasis/social_platform/platform.py 的 refresh](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/oasis/social_platform/platform.py#L258-L329) 从 rec 取推荐，按平台路径加入关注内容，并记录动作。该文件另有 search_user、create_post、repost、quote_post、like_post、follow、create_comment 等。[schema/](https://github.com/camel-ai/oasis/tree/087954fd7c22b209d6a82154ed9f6e23e99c1d54/oasis/social_platform/schema) 中 user 分离 user_id、agent_id、简介与关注计数，post 有原帖引用和引用文本，trace 是用户、时间、动作、详情记录。用户主页在这里有数据基础，未在 visualization 中找到可以直接嵌入的网页主页或 Reddit/X 时间线。
- 青境全社区看 `frame.state.posts/comments` 与本步成功动作，个人看到的队列用 `inputs.message` 的当时副本。两者来源不同。主页按 user_id 关联画像、当步关系与已执行历史。OASIS 的引用转发、点踩等不在青境八种动作内，无对应按钮。青境 repost 仅指回原帖。
- [oasis/social_agent/agent_graph.py](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/oasis/social_agent/agent_graph.py) 引用 igraph 与 Neo4j。[visualization/dynamic_follow_network/code/vis_neo4j_twitter.py](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/visualization/dynamic_follow_network/code/vis_neo4j_twitter.py) 将 SQLite 行为转到图数据库，[visualization/twitter_simulation/.../graph.py](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/visualization/twitter_simulation/align_with_real_world/code/graph.py) 用 NetworkX 和 Matplotlib 分析传播深度、规模与宽度。青境先用有向关注边与可定位的互动边。若缺上游传播者证据，仅画动作指向原作者，不报告完整级联深度。

## 5. Manyworld ｜把视图、时间与模拟状态解耦

入口见 [docs/civic-atlas.md](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/docs/civic-atlas.md) 和 [dashboard/package.json](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/package.json)。以下路径相对 `dashboard/src/`。

- [components/CivicCity.jsx](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/components/CivicCity.jsx#L549-L555) 让 Atlas、Recorded day、实验性 3D、List 按能力显示。[components/CityAtlasViewport.jsx](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/components/CityAtlasViewport.jsx) 承接平面相机。[city/CityViewport.tsx](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/city/CityViewport.tsx#L39-L115) 连接选择、历史状态、回放与失败回退。青境可保留同一选中人和步号切换帖子/关系/列表。
- [city/cityProjectionCore.js](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/city/cityProjectionCore.js#L34-L123) 的 projectCity、activityForCity 从投影构建对象及活动。[city/CityActivityPanel.tsx](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/city/CityActivityPanel.tsx) 的活动记录带 tick、参与者、结果和分页信息。[city/CityScene.ts](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/city/CityScene.ts) 直接使用 Three.js 的 WebGLRenderer、InstancedMesh、Raycaster。这里没有依赖 React Three Fiber。渲染器只消费派生数据，青境可用同样边界先输出 DOM 与 SVG。
- [app/useProjectionSocket.ts](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/app/useProjectionSocket.ts) 和 [app/cursorReducer.js](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/app/cursorReducer.js) 处理游标、缺口和失效。[lib/recordedPlayback.js](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/lib/recordedPlayback.js) 在改速前按旧速度结算展示时间。青境优先独立实现这一小段时钟逻辑，保留现有轮询。切换运行后丢弃迟到响应。
- [workspaces/MultiverseDiffWorkspace.tsx](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/src/workspaces/MultiverseDiffWorkspace.tsx#L155-L243) 与 [server/projections/branch_diff.py](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/server/projections/branch_diff.py) 以分支家族、分叉点、对比步、指标和事件差异组织分析。青境可标出江西共同前缀及各自通报步。此次三组实验有预设分化点，不等于支持任意世界分叉。

**3D 暂缓，保留投影接口即可。**将来只有明确空间编码、二维对照和任务测试后再做独立展示页。经济系统、城市资产和世界命令均无迁移必要。

## 6. MiroFish ｜只看任务组织，不复制实现

[frontend/package.json](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/package.json) 表明使用 Vue、Vite、D3。以下为 `frontend/src/components/` 的界面观察。

| 视图 | 用户可完成的动作 | 青境独立设计边界 |
|---|---|---|
| [GraphPanel.vue](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/src/components/GraphPanel.vue) | 在力导图中探索实体和关系 | 只呈现有来源的关注和行为边。知识关联、社交关系、因果关系分开 |
| [Step2EnvSetup.vue](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/src/components/Step2EnvSetup.vue)、[Step3Simulation.vue](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/src/components/Step3Simulation.vue) | 从画像预览进入详情，按平台观察活动和事件时间线 | 从条件切到 Agent，再定位本步帖子。用步号和记录号，隐藏原始标识 |
| [Step4Report.vue](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/src/components/Step4Report.vue)、[Step5Interaction.vue](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/src/components/Step5Interaction.vue) | 查看报告生成日志、报告问答和个体访谈入口 | 只做统计卡到记录的确定性跳转。没有报告 Agent 或模型问答需求 |

为隔离许可风险，不复制 Vue 文件、样式、文案、图形、截图、提示词或后端逻辑，不引入项目依赖。后续依据青境数据契约和自有视觉规范独立实现。见 [06 的 AGPL 专项](06_licensing_and_dependencies.md)。

## 7. 如何落到同一条研究路径

以“通报时机是否改变讨论参与”为例，先用 SiliSocS 式预检确认发布步与测评点，再用 GOD 式控制栏停在通报步。沿 OASIS 的对象关系定位原帖及回复，沿 Smallville 的个体连续性查看同一个人前后两步的记录。最后借鉴 Manyworld 同一时点并列条件的做法，在 D 页返回配对表与贡献者。全程只有青境的记录提供研究证据。
