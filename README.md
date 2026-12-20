# SOCIUS · 人智协同社会计算实验平台
**Human–AI Collaborative Social Research** · *Research with AI. Understand society.*

SOCIUS 是面向数字平台与在线社区研究者的社会模拟实验仪器。平台通过可追溯的数字人口样本池、可控的社交媒体平台环境、端到端的智能体视野检查、严格的共享前缀干预设计，以及独立的心理/行为量表施测机制，支持研究者在保留理论构建、实验设计与证据解释主导权的前提下，开展人智协同的机制探索、实验预演与配对对照分析。

---

## 一、核心功能模块

1. **品牌首页（`#brand`）**：基于本地化 Three.js（MIT）构建的三维微缩社会概念沙盒与四幕滚动叙事；支持离线无外网加载，WebGL 不可用时自动切换静态概念视图（与科研实验数据严格隔离）。
2. **研究工作台（`#home`）**：集中管理已完成的历史模拟案例（江西公共事件官方通报时机三组配对实验、青年求职困境与社会支持 2×2 因子实验）、个人自定义实验草稿与样本库入口。
3. **数字人口样本库（`#samples`）**：汇聚社会调查数据驱动（CFPS 2022 衍生中国青年，100 名）与平台行为数据驱动（公共事件匿名参与者，50 名）两类脱敏样本池，显式保留原始跳题缺失值（`null`），支持 5 步研究人群构建。
4. **实验设计（`#design`）**：按社会科学实验思维组织的 6 步工作流与三层渐进式参数披露（核心研究设计 / 模拟机制 / 高级技术配置），提供：
   - **数字平台环境编辑器**：结构化平台线索配置与拟真社交媒体信息流同步预览，支持「参与者视角 / 研究者视角」双视图切换，以及对照组/实验组条件矩阵与差异高亮；其中「点赞数量可见性（`show_likes`）」已打通至 Python 后端真实决策与记忆输入组装。
   - **智能体视野检查器（Agent Vision Inspector）**：以研究者可读的四列对照表（环境要素 / 平台呈现 / 智能体输入 / 差异说明）展示平台信息如何进入智能体上下文，清晰区分「前端设计预览」「后端规则编译预览」「历史运行记录」与「真实模型请求」。
   - **人智协同研究助手**：支持自然语言辅助配置建议（逐项采纳/撤销，不覆盖已有研究设计）、情境化机制解释与实验设计一致性检查（当前为浏览器端本地规则解析，不调用付费外部模型）。
   - **量表与配置导出**：支持内建与自定义 CSV/JSON 量表上传、跨项目复用，以及单次运行 CLI 合规 JSON/ZIP 导出。
5. **模拟控制室（`#studio`）**：支持动态社会网络演化、多实验组平行对比、社区信息流、传播路径追踪、个体检查器（概览 / 轨迹 / 活动 / 记忆 / 测评）与时间轴回放；空白自定义项目的结构预演与历史实证案例严格隔离。
6. **实验分析（`#analysis`）**：提供多维时间演化图表、等时长窗口与 2×2 因子对照统计表、原始发言证据追溯、可选的外部实证效度检验入口（无外部基准时保持克制空状态，不虚构真人数据）与独立 HTML/ZIP 报告导出。
7. **研究与方法（`#research`）**：呈现 SOCIUS 的核心方法论关切、历史案例性质说明及当前模拟能力的适用边界与已知局限。

---

## 二、目录结构

```text
SOCIUS/
├── socius-observatory/             # SOCIUS 前端与本地只读科研预览服务（默认端口 4344）
│   ├── serve.py                    # 本地统一启动入口（含 /api/v1/preview/agent-input 后端编译预览）
│   ├── start.command               # macOS 一键启动器
│   ├── qa/check.mjs                # 7 组 91 帧历史回放证据链完整性校验
│   └── web/
│       ├── research.html           # 单页应用入口（零外网 CDN 阻塞依赖）
│       ├── vendor/                 # 本地化 Three.js 0.164.1 (MIT) 及许可证文本
│       ├── static-api/             # 脱敏只读静态 API 数据（支持全新克隆与纯静态部署）
│       └── research/               # 前端 ES Modules（环境编辑器、视野检查器、协同助手、控制室、分析等）
├── socialsim/                      # Python 多智能体社会模拟核心引擎、模块化契约与社区分析
│   ├── contracts.py                # Population / Environment / Agent / Simulation / Measurement / Evaluation 轻量契约与视野编译
│   ├── core.py / simulation.py     # 核心模拟引擎（支持 show_likes 可见性控制，保持内部真实计数与推荐排序）
│   └── ...
├── configs/                        # 模拟引擎标准配置（default.json、jiangxi_timing/ 等）
├── metrics/                        # 心理与行为测评量表定义
├── scripts/
│   ├── build_historical_bundles.py # 从本地只读归档构建全量脱敏衍生回放包（不修改原始文件）
│   ├── export_static_api.py        # 冻结脱敏只读接口到 socius-observatory/web/static-api/
│   ├── check_privacy.py            # 自动化隐私与敏感标识符门禁扫描（零明文输出）
│   ├── matraix_persona_adapter.py  # 画像离线适配与一致性自检
│   └── run_jiangxi_timing.py       # 江西三组时机实验命令行运行与离线校验入口
├── vercel.json                     # 纯静态部署与 /api/v1/* 路由映射配置
└── requirements.txt                # Python 模拟引擎运行依赖
```

> 注：原始实验归档与调查数据（`data/`、`archives/`、`results/`）仅保存在本地研究环境中，已通过 `.gitignore` 严格排除，不包含在公开仓库内。

---

## 三、快速启动（零 API 消耗 · 支持全新克隆开箱即用）

### 1. 启动 SOCIUS 本地科研预览服务（推荐）

仅需 **Python 3.10+**，无需 Node.js 打包构建，也无需本地 `archives/` 或 `data/` 目录（缺失时自动回退使用已脱敏的 `socius-observatory/web/static-api/`）：

```bash
python3 -B socius-observatory/serve.py --port 4344
```

在浏览器打开：**http://127.0.0.1:4344/**

- `#brand`：品牌首页（本地离线 Three.js / 静态兜底视图）
- `#home`：研究工作台（历史案例与自定义实验入口）
- `#samples`：数字人口样本库与人群构建器
- `#design`：实验设计（数字平台环境编辑器、视野检查器、人智协同助手与量表管理）
- `#studio`：模拟控制室（动态社会网络、传播追踪与平行对照）
- `#analysis`：实验分析、可选效度检验入口与报告导出
- `#research`：研究与方法说明

> 浏览器兼容性要求：Chrome 105+ / Edge 105+ / Safari 16+ / Firefox 110+（需支持原生 ES Modules、`<dialog>` 与 CSS `@container`）。

### 2. 离线自检与隐私门禁校验

```bash
# 自动化隐私与敏感标识符扫描（所有提交前建议执行）
python3 -B scripts/check_privacy.py

# 若本地存在衍生历史包，校验 7 组 91 帧证据链与统计一致性
node --experimental-default-type=module socius-observatory/qa/check.mjs

# 模拟引擎离线自检（零模型调用）
python3 -B scripts/matraix_persona_adapter.py --self-test
python3 scripts/run_jiangxi_timing.py smoke --check
```

### 3. 运行 Python 模拟引擎（可选，需安装依赖与授权 API）

本地预览服务默认处于**只读安全模式**，不会发起外部付费模型请求。如需在授权环境中运行 Python 模拟引擎：

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
```

配置环境变量 `OPENAI_API_KEY` 后，通过 `python3 -m socialsim --config <engine-config.json>` 或 `scripts/run_jiangxi_timing.py` 运行，输出保存至 `results/`。

---

## 四、科研伦理、隐私脱敏与许可边界

- **严格脱敏与只读保护**：公开展示数据由 `scripts/build_historical_bundles.py` 从只读归档构建，对模拟用户、外部作者、原帖/原评 ID、账号句柄、链接及本机路径执行一致的不可直接逆向匿名映射，并由 `scripts/check_privacy.py` 强制校验。原始数据仅存本地且绝不修改或入库。
- **能力诚实与缺失值原则**：人口画像跳题缺失与模拟测评中证据不足项显式保留为 `null`（前端显示 `—`），不做静默插补；历史回放、前端设计预览、后端规则编译预览与真实模型请求在界面中严格区分。
- **许可边界说明**：项目主代码许可证待团队最终确定（当前仓库暂未指定统一开源许可证）。前端内置的 `Three.js 0.164.1` 遵循 MIT 许可（详见 `socius-observatory/web/vendor/THREE_LICENSE.txt`）；Python 引擎可选社区分析依赖包含 GPL 许可组件（`igraph`、`leidenalg`）；静态衍生展示数据与研究样本不自动视作开源资产，对外再分发须遵守对应调查与平台研究伦理及授权边界。
