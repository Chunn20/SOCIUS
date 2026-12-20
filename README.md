# SOCIUS · 人智协同社会计算实验平台
**Human–AI Collaborative Social Research** · *Research with AI. Understand society.*

SOCIUS 是面向计算社会科学（Computational Social Science）研究者的多智能体社会模拟与实验对照平台。平台通过可追溯的数字人口样本池、可控的社交与推荐环境、严格的共享前缀干预设计，以及独立的心理/行为量表施测机制，支持研究者与智能体协同设计社会实验、观测群体涌现并开展配对对照分析。

---

## 一、核心功能模块

1. **品牌首页（`#brand`）**：基于本地化 Three.js（MIT）构建的三维微缩社会概念沙盒与四幕滚动叙事；支持离线无外网加载，并在 WebGL 不可用时自动切换为静态概念视图（与科研实验数据严格隔离）。
2. **研究工作台（`#home`）**：集中展示已完成的历史真实 LLM 实验案例（江西公共事件官方通报时机三组配对实验、青年求职困境与社会支持 2×2 因子实验）、个人实验草稿与样本库入口。
3. **数字人口样本库（`#samples`）**：汇聚社会调查数据驱动（CFPS 2022 衍生中国青年，100 名）与平台行为数据驱动（公共事件匿名参与者，50 名）两类样本池，保留原始跳题缺失值（`null`），支持 5 步研究人群构建。
4. **实验设计（`#design`）**：按 6 步科研工作流组织自定义实验设计，支持内建/自定义 CSV·JSON 量表上传预览与跨项目复用、单次运行 CLI 合规 JSON/ZIP 导出与研究方案导出。
5. **模拟控制室（`#studio`）**：支持动态社会网络演化、多实验组同步对比、社区动态、传播追踪、个体检查器（概览/轨迹/活动/记忆/测评）与时间轴回放；空白自定义项目的结构预演与历史实证案例严格隔离。
6. **实验分析（`#analysis`）**：提供多维时间演化图表、等时长窗口与 2×2 因子对照统计表、原始发言证据追溯、本地规则协同助手与独立 HTML/ZIP 报告导出。

---

## 二、目录结构

```text
QINGJING-SocialSim/
├── socius-observatory/             # 当前正式前端与只读科研预览服务（默认端口 4344）
│   ├── serve.py                    # 本地统一启动入口（自动优先读 derived/，全新克隆自动回退 web/static-api/）
│   ├── start.command               # macOS 一键启动器
│   ├── qa/check.mjs                # 7 组 91 帧历史回放证据链完整性校验
│   └── web/
│       ├── research.html           # 单页应用入口（零外网 CDN 阻塞依赖）
│       ├── vendor/                 # 本地化 Three.js 0.164.1 (MIT) 及许可证文本
│       ├── static-api/             # 脱敏只读静态 API 数据（支持全新克隆与 Vercel 纯静态部署）
│       └── research/               # SOCIUS 前端核心 ES Modules 与统一样式体系
├── socialsim/                      # Python 多智能体社会模拟核心引擎与社区分析模块
├── configs/                        # 模拟引擎标准配置（default.json, jiangxi_timing/ 等）
├── metrics/                        # 心理与行为测评量表定义
├── scripts/
│   ├── build_historical_bundles.py # 从本地只读归档构建全量脱敏衍生回放包（不修改原始文件）
│   ├── export_static_api.py        # 冻结脱敏只读接口到 socius-observatory/web/static-api/
│   ├── check_privacy.py            # 自动化隐私与敏感标识符门禁扫描（零明文输出）
│   ├── matraix_persona_adapter.py  # MatrAIx 画像离线适配与一致性自检
│   └── run_jiangxi_timing.py       # 江西三组时机实验命令行运行与离线校验入口
├── research-demo2-round3/          # 上一阶段稳定基线（历史保留，端口 4343）
├── data/ & archives/               # [本地原始数据与历史归档，Git 忽略，只读不入库]
├── vercel.json                     # 纯静态部署与 /api/v1/* 路由映射配置
└── requirements.txt                # Python 模拟引擎运行依赖
```

---

## 三、快速启动（零 API 消耗 · 支持全新克隆开箱即用）

### 1. 直接启动 SOCIUS 本地科研预览服务（推荐）

仅需 **Python 3.10+**，无需 Node.js 打包构建，也无需本地 `archives/` 或 `data/` 目录（缺失时自动回退使用已脱敏的 `socius-observatory/web/static-api/`）：

```bash
python3 -B socius-observatory/serve.py --port 4344
```

在浏览器打开：**http://127.0.0.1:4344/**

- `#brand`：品牌首页（离线本地 Three.js / 静态兜底视图）
- `#home`：研究工作台（历史案例与自定义实验入口）
- `#samples`：数字人口样本库与人群构建器
- `#design`：6 步自定义社会模拟实验设计（含自定义量表上传）
- `#studio`：模拟控制室（动态社会网络、传播追踪与平行对照）
- `#analysis`：实验分析与报告导出

> 浏览器兼容性要求：Chrome 105+ / Edge 105+ / Safari 16+ / Firefox 110+（需支持原生 ES Modules、`<dialog>` 与 CSS `@container`）。

### 2. 离线自检与隐私门禁校验

```bash
# 自动化隐私与敏感标识符扫描（所有提交前建议执行）
python3 -B scripts/check_privacy.py

# 若本地存在 archives/ 与 derived/，校验 7 组 91 帧证据链与统计一致性
node --experimental-default-type=module socius-observatory/qa/check.mjs

# 模拟引擎离线自检（零模型调用）
python3 -B scripts/matraix_persona_adapter.py --self-test
python3 scripts/run_jiangxi_timing.py smoke --check
```

### 3. 运行 Python 模拟引擎（可选，需额外依赖与授权 API）

本地预览服务默认处于**只读安全模式**，不会发起外部付费模型请求。如需在授权环境中安装并运行 Python 模拟引擎：

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
```

配置环境变量 `OPENAI_API_KEY` 后，通过 `python3 -m socialsim --config <engine-config.json>` 或 `scripts/run_jiangxi_timing.py` 运行，输出保存至 `results/`。

---

## 四、科研伦理、隐私脱敏与许可边界

- **严格脱敏与只读保护**：公开展示数据由 `scripts/build_historical_bundles.py` 从只读归档构建，对模拟用户、外部作者、原帖/原评 ID、视频账号句柄、链接及本机路径执行一致的不可直接逆向匿名映射，并由 `scripts/check_privacy.py` 强制校验。原始数据仅存本地且绝不修改或入库。
- **缺失值诚实原则**：人口画像跳题缺失与模拟测评中证据不足项显式保留为 `null`（前端显示 `—`），不做静默插补。
- **许可边界说明**：项目主代码许可证待团队最终确定（当前仓库暂未指定统一开源许可证）。前端内置的 `Three.js 0.164.1` 遵循 MIT 许可（详见 `socius-observatory/web/vendor/THREE_LICENSE.txt`）；Python 引擎可选社区分析依赖包含 GPL 许可组件（`igraph`、`leidenalg`）；静态衍生展示数据与研究样本不自动视作开源资产，对外再分发须遵守对应调查/平台研究伦理与授权边界。
