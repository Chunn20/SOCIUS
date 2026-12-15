# 06｜许可、依赖与公开展示边界

2026-12-15 · [六个仓库的版本与实现](02_open_source_comparison.md) · [可视化技术](03_visualization_technology.md)

本轮只做源码和界面研究。未将上游代码、构建产物、字体、地图、角色、图标、截图或项目依赖放进青境。建议短期 Demo 按青境的数据结构独立实现，新增第三方运行依赖为零。以下是技术尽调记录，不能替代针对具体分发方式的法律审查，也不构成商业化授权。

## 1. 六个仓库

许可链接对应 [02](02_open_source_comparison.md) 固定提交。表中列出对方案有影响的主要依赖，不是完整软件物料清单。依赖、素材和数据须逐项确认，不能只读根许可。

| 仓库与代码许可 | 第三方组件或资产证据 | 给青境的处理意见 |
|---|---|---|
| SiliSocS · [MIT](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/LICENSE) | [pyproject.toml](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/pyproject.toml) 有 Hydra、PyYAML、FastAPI、Jinja2、Plotly 等。[NOTICE](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/NOTICE) 说明可选 Concordia 兼容及其 Apache-2.0 来源。[Studio static/](https://github.com/sandbox-social/silisocs/tree/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/studio/static) 还存在压缩的 Cytoscape 与 Plotly 脚本 | 借鉴表单、预检和比较流程。若以后移植特定 MIT 文件，保留许可和版权，保留相关来源说明。库应直接从相应上游选版，避免二次搬运压缩包 |
| GOD · [Apache-2.0](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/LICENSE) | [agentsociety/LICENSE](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/LICENSE) 与 [agentsociety2/LICENSE](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/packages/agentsociety2/LICENSE) 也为 Apache-2.0。[前端清单](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/package.json) 包含 React、Ant Design、Phaser 等 | 自行编写回放和侧栏。[角色说明](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/frontend/public/pixel-town/ATTRIBUTION.md) 与 [地图说明](https://github.com/XiaoLuoLYG/GOD/blob/72f32caa48e32e944a02c13b8a2d7e190c97cfdc/agentsociety/custom/maps/the_ville/ATTRIBUTION.md) 指向 Smallville。来源说明不能证明二次分发授权，禁用这些资产作为本次方案输入 |
| Generative Agents · [Apache-2.0](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/LICENSE) | [home.html](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/environment/frontend_server/templates/home/home.html) 引入 Phaser 3.55.2。[README 致谢](https://github.com/joonspk-research/generative_agents/blob/fe05a71d3e4ed7d10bf68aa4eda6dd995ec070f4/README.md#acknowledgements) 列明 PixyMoon 背景、LimeZu 家具/室内、ぴぽ（pipohi）角色 | 不取瓦片、精灵、地图、头像或场景截图。若将来确有需要，向具体作者核对对应素材包的修改、嵌入、署名与再分发条件，保留凭证 |
| OASIS · [Apache-2.0](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/LICENSE) | [pyproject.toml](https://github.com/camel-ai/oasis/blob/087954fd7c22b209d6a82154ed9f6e23e99c1d54/pyproject.toml) 有 camel-ai、igraph、neo4j 等。[visualization/](https://github.com/camel-ai/oasis/tree/087954fd7c22b209d6a82154ed9f6e23e99c1d54/visualization) 包含脚本、结果和图片 | 仅取信息流和动作关联的设计。Neo4j 客户端与服务器要分别核查。示例帖子、真实社媒数据、图表和研究结果不随代码许可自动获准复用 |
| Manyworld · [MIT](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/LICENSE) | [dashboard/package.json](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/package.json) 使用 React、Three.js 等。[THIRD_PARTY_NOTICES.txt](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/dashboard/public/THIRD_PARTY_NOTICES.txt) 覆盖运行及进入产物的依赖，[人物方法归属](https://github.com/manyai-labs/manyworld/blob/0cf05da696b79c01127c8b5c95f264694ada2f72/agents/personas/ATTRIBUTION.md) 单独列明来源 | 只借鉴投影、展示时钟与分支比较。日后拟取 MIT 工具函数时核对依赖和版权文字。城市模型、贴图、插画、预览图和品牌不纳入代码复用 |
| MiroFish · [AGPL-3.0](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/LICENSE) | [前端清单](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/frontend/package.json) 含 Vue、D3、Axios。图谱、报告、互动界面见 [02 第 6 节](02_open_source_comparison.md) | **限设计观察**。不引组件、不复制样式、不引入其服务、依赖树或衍生代码。按下节单独处理 |

### 许可触发与操作

- [MIT](https://opensource.org/license/mit) 通常允许修改、分发和商业使用，副本或实质性部分须按文本保留版权与许可声明。即便只取一个小文件，项目管理上也应记录路径、提交、修改和作者。
- [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) 第 4 节涉及再分发时附许可、标明修改、保留适用声明，以及上游有 NOTICE 时处理相关署名。另查第 3 节专利授权与终止条件、第 6 节商标边界。不可把项目名称或校方标识当作合作背书。
- **MiroFish 专项**。[原许可](https://github.com/666ghj/MiroFish/blob/7657031ac01184afe2cb220f5ee3545573b5e843/LICENSE) 第 13 节规定，对支持远程网络交互的修改版本，应显著向所有远程交互用户提供免费获取该版本对应源代码的机会。分发副本和组合衍生作品还需评估其他条款。AGPL 并非全面禁止商业使用。是否形成受约束的组合、应提供哪些对应源码取决于实际集成方式，不能靠“只在服务器运行”或“拆成服务”直接排除义务。青境本次无集成需求，仅保留用户任务和观察结论，不带走表达、资源或代码。若将来改变范围，先做独立许可审查或获得适用的额外授权。
- 对[未明确授权的内容](https://choosealicense.com/no-permission/)保持未获复用许可的状态。用户界面的工作流可以作为设计观察对象，具体文案、特有画面、图标和实现仍由青境独立制作。

## 2. 可视化候选依赖

下表按调研时上游公开许可文件归类，部分链接指向开发分支。未安装、未锁版本。采用时以选中发布包内文件、扩展及传递依赖为准。

| 库与许可文件 | 初步判断 | 引入前检查 |
|---|---|---|
| [D3](https://github.com/d3/d3/blob/main/LICENSE) | ISC，参见 [ISC 条款](https://opensource.org/license/isc-license-txt) | 保留版权与许可文字，各子模块及外部示例另核 |
| [Cytoscape.js](https://github.com/cytoscape/cytoscape.js/blob/unstable/LICENSE) | MIT | 核查布局扩展、示例数据与插件。后续最优先试点，首版仍不安装 |
| [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE)、[React Three Fiber](https://github.com/pmndrs/react-three-fiber/blob/master/LICENSE) | 各自 MIT | 模型、环境贴图、解码器和字体分列，React 生态另做清单 |
| [PixiJS](https://github.com/pixijs/pixijs/blob/dev/LICENSE)、[Motion 核心库](https://github.com/motiondivision/motion/blob/main/LICENSE.md) | 各自 MIT | 精灵、商业模板、付费内容或资源包不随核心库许可 |
| [GSAP 包声明](https://github.com/greensock/GSAP/blob/master/package.json) | [Standard No Charge License](https://gsap.com/standard-license)，专门条款 | 允许范围内可用于数字界面。对帮助制作与 Webflow 可视动画构建能力竞争的无代码工具有特定限制，另有限制移除专有声明等条款。不能按 MIT 处理，未来若做动画编辑器须复核 |
| [Apache ECharts](https://github.com/apache/echarts/blob/master/LICENSE) | Apache-2.0 | 同时检查所用版本 NOTICE、打包代码、地图边界数据与主题资源 |
| [React Flow / xyflow](https://github.com/xyflow/xyflow/blob/main/LICENSE) | 核心 MIT | Pro 示例、模板及服务以各自条款为准 |

## 3. 青境现有依赖也需纳入分发评估

本工作区没有根 LICENSE，也没有前端依赖清单或 Python 精确锁文件。`requirements.txt` 仅约束版本范围，未核实最终安装环境与所有间接包。先确认青境自身代码、品牌和研究产物的权属与可发布范围。

| 本地证据 | 上游许可线索 | 风险处理 |
|---|---|---|
| `socialsim/llm.py`、`requirements.txt` | [openai Python SDK](https://github.com/openai/openai-python/blob/main/LICENSE) 为 Apache-2.0 | SDK 和第三方模型服务分开。服务商协议、外发数据、日志保留、价格与模型输出权利需另审。本次没有模型调用 |
| `socialsim/analysis.py`、`community/comparison.py` | [pandas](https://github.com/pandas-dev/pandas/blob/main/LICENSE) 为 BSD-3-Clause，[SciPy](https://github.com/scipy/scipy/blob/main/LICENSE.txt) 为 BSD 类，[Matplotlib](https://matplotlib.org/stable/project/license.html) 有基于 PSF 的许可 | 核查实际 wheel、捆绑本地库、再分发声明和绘图字体。修改 Matplotlib 时按其条款记录改动 |
| `socialsim/community/network.py:4–5,33` | [python-igraph 源码许可说明](https://github.com/igraph/python-igraph/blob/main/src/igraph/__init__.py) 为 GPL-2.0-or-later。[leidenalg 清单](https://github.com/vtraag/leidenalg/blob/main/pyproject.toml) 为 GPL-3.0-or-later | **单列复核**。已有 Python 直接导入。若交付安装包、镜像、可执行程序或对外分发整套系统，须核查实际版本、组合方式和[相应 GPL 义务](https://opensource.org/license/gpl-3-0)，不能仅据前端零新增依赖认定整包可闭源分发 |

## 4. 字体、图像和数据

- **字体**。`web/socialsim/workspace.css` 指定 Inter、PingFang SC、Noto Sans SC、Microsoft YaHei 等回退栈，当前工作区没有字体二进制。继续调用用户系统可用字体，不抽取商业系统字体文件。SiliSocS 的 [Manrope 字体许可](https://github.com/sandbox-social/silisocs/blob/cfaa45bdd79bfe750e73f019ffc82b0f315c440a/src/silisocs/design/fonts/OFL.txt) 是 SIL OFL 1.1。若再分发须带版权和许可并核查保留名称与修改条件。首版无需引入。SVG 导出可指定字体名，异机仍需验证回退效果。
- **品牌与视觉**。`qingjing-socialsim-frontend-20261106/web/assets/` 现有两个 SVG 标记。优先沿用已获内部使用许可的标记与自绘几何节点。对外发布前确认权属。上游截图、图谱样式成品、游戏素材和徽标均不作为交付物。
- **研究材料**。`data/jiangxi_timing/real_users.jsonl` 含来源用户标识、证据和元数据。`reviewed_background.jsonl`、通报、raw、量表、画像及原始帖子分别确认用途。`review.json` 和 `profiles_manifest.json` 的校验支持来源追踪，不能代替展示或传播授权。
- **隐私与导出**。`socialsim/platform.py:clean/view` 会过滤部分密钥和模型调用正文，但用户状态、嵌套输入、记忆、私信或本地路径仍可能出现。`configs/default.json` 默认 save_prompts 为真，`llm.py` 可写原始调用记录，`F/data.mjs:parseRunFiles/persist` 可能读取调用日志并在浏览器保存导入数据。公开演示优先用事先脱敏且获准的只读副本，并对返回字段做白名单。仅用 CSS 遮挡不能保护数据。未具备这些条件时只用规则样例，禁用原始包对外下载。此处 `F/` 同 [01](01_existing_architecture.md)。

## 5. 后续接入清单

每个拟接入单元登记“仓库与固定版本、文件/素材路径、获取渠道、用途、是否修改、随包内容、许可证及声明、权利凭证、审核结论”。代码、依赖、字体、素材、数据、外部服务分别登记。保留原文和必要 NOTICE，锁版本后检查产物中实际包含的库。公开版另验导出样例、浏览器缓存、截图和演示录屏。许可不明确的资源继续排除，不能凭仓库公开可见直接推定商业使用权。
