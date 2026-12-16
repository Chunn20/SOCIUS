# SOCIUS · 人智协同社会计算实验平台
**Human–AI Collaborative Social Research** · *Research with AI. Understand society.*

SOCIUS 是面向计算社会科学（Computational Social Science）研究者的多智能体社会模拟与实验对照平台。平台通过可追溯的数字人口样本池、可控的社交与推荐环境、严格的共享前缀干预设计，以及独立的心理/行为量表施测机制，支持研究者与智能体协同设计社会实验、观测群体涌现并开展配对对照分析。

---

## 一、核心功能模块

1. **品牌首页（`#brand`）**：基于 Three.js 构建的沉浸式三维微缩社会概念沙盒与四幕滚动叙事（支持点击智能体查看简要状态、点击公共空间投放概念干预脉冲；与正式科研实验数据严格隔离）。
2. **实验工作台（`#home`）**：集中呈现已完成的历史真实 LLM 实验案例（江西公共事件官方通报时机三组配对实验、青年求职困境与社会支持 2×2 因子实验）以及自定义实验与人口样本库入口。
3. **数字人口样本库（`#samples`）**：
   - 汇聚已实践的两条人口建模路径：**社会调查数据驱动**（CFPS 2022 衍生中国青年，100 名）与 **平台行为数据驱动**（微博脱敏公共事件参与者，50 名），保留原始异构字段与合法缺失值（`null`）。
   - 提供**统一 Agent 画像检查器**与 **5 步研究人群构建工作流**（定义人群 → 选择数据基础/导入自有 CSV·JSON → 随机/分层/手动抽样 → 审阅完整度与未满足约束 → 保存并带入实验设计）。
4. **自定义实验设计（`#design`）**：按「人口样本配置 → 社会环境构建 → 实验条件设置 → 测评指标设置 → 配置预检」组织 5 步科研工作流，支持离线计算规模估算与预注册方案（Markdown / JSON）导出。
5. **模拟控制室（`#studio`）**：支持动态社会网络演化、多实验组同步拓扑对比、社区信息流、当步 Δ 演化焦点、个体检查器（概览/活动/记忆/测评）与时间轴回放；未选定实验时呈现统一的实验选择引导页，不默认载入旧版规则演示数据。
6. **实验分析（`#analysis`）**：提供多维时间序列对比、五维纵向传播与量表动力学仪表盘、权威配对/等时长/2×2 因子对照统计表、原始发言证据追溯，以及独立 HTML 研究报告与实验数据包（ZIP/CSV/SVG/PNG）导出。

---

## 二、技术架构与目录结构

项目采用 **Python 标准库/模拟引擎后端 + 原生 ES Modules 零构建前端** 架构，无需 Node.js 打包构建即可直接运行。

```text
QINGJING-SocialSim/
├── research-demo2-round3/          # 当前正式前端与只读科研预览服务
│   ├── serve.py                    # 本地统一启动入口（默认端口 4343，提供静态资源与只读历史归档/样本库 API）
│   ├── derived/                    # [本地只读衍生包，Git 忽略] 脱敏历史回放与对照数据包
│   ├── qa/contracts.mjs            # 前端帧结构、实验配置与导入解析契约测试
│   └── web/
│       ├── research.html           # 单页应用入口
│       ├── server.py               # 基础 HTTP 静态与本地接口处理器
│       ├── redesign/               # 共享统计图辅助渲染模块
│       ├── socialsim/              # 运行文件解析器与字段目录（data.mjs, ui.mjs, catalog.json）
│       └── research/               # SOCIUS 核心前端模块与统一视觉体系
│           ├── system.css          # 全局 Design System 变量、导航栏、表单、弹窗与实验选择页样式
│           ├── brand.mjs / .css    # 品牌首页与四幕滚动叙事控制器
│           ├── sandbox3d.mjs       # Three.js 三维微缩社区概念交互沙盒
│           ├── work.mjs / .css     # 实验工作台（#home）与 5 步自定义实验设计器（#design）
│           ├── samples.mjs / .css  # 数字人口样本库、统一 Agent 检查器与 5 步人群构建器（#samples）
│           ├── studio.mjs / .css   # 模拟控制室（#studio）与多组同步演化对比
│           ├── network.mjs         # 社会网络拓扑布局、动态边与量表节点着色
│           ├── analytics.mjs / .css# 实验分析、纵向图表、配对统计表与报告导出（#analysis）
│           ├── core.mjs / ui.mjs   # 公共状态选择器、顶部导航、实验选择门禁与胶囊智能体头像组件
│           ├── frames.mjs / case.mjs# 实验帧结构校验与配置预检模板
│           └── app.mjs             # 全局路由、历史归档加载、持久化恢复与事件分发
├── socialsim/                      # Python 多智能体社会模拟核心引擎
│   ├── simulation.py / agents.py   # 多步模拟循环、智能体策略、短期记忆与长期反思
│   ├── interactions.py / content.py# 推荐排序（基线多因素加权 / LLM 重排）与互动消息生成
│   ├── announcement_experiment.py  # 共享前缀干预与官方通报时机多组配对实验器
│   ├── announcement_analysis.py    # 配对效应与等时长（elapsed time）统计分析
│   ├── questionnaire.py            # 独立 Assessment 角色心理/行为量表施测（严格允许 null）
│   └── platform.py                 # 本地任务编排与只读运行目录服务
├── configs/                        # 模拟引擎标准配置（default.json, community.json, jiangxi_timing/ 等）
├── metrics/                        # 心理与行为测评量表定义（dibao_likert, job_likert, jiangxi_announcement）
├── scripts/                        # 数据整理、历史归档构建与外部画像适配脚本
│   ├── build_historical_bundles.py # 从原始归档构建脱敏前端只读回放包（derived/*.json）
│   ├── matraix_persona_adapter.py  # MatrAIx-Persona-8B 离线画像规范转换与一致性检查适配器
│   ├── run_jiangxi_timing.py       # 江西三组时机实验命令行运行与离线校验入口
│   └── serve_platform.py           # Python 模拟任务管理后端启动脚本
├── data/                           # [本地原始输入数据，只读，Git 忽略] case1_employment/ 与 case2_jiangxi/
├── archives/                       # [本地历史 LLM 实验原始归档，只读，Git 忽略] case1_employment/ 与 case2_jiangxi/
├── docs/                           # 技术文档与阶段性审计归档（docs/research/, docs/archive/）
├── DEVELOPMENT_PROGRESS.md         # 跨阶段开发进度、架构决策、清理记录与回归测试报告
└── requirements.txt                # Python 运行环境依赖
```

---

## 三、本地快速启动

### 1. 环境准备

需 Python 3.10+（推荐 Python 3.11–3.13）：

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
```

### 2. 启动 SOCIUS 本地科研平台（推荐，只读安全模式 · 零 API 调用）

若本地已存在 `data/` 与 `archives/` 原始归档但尚未生成衍生回放包，可先执行一次离线构建（不修改任何原始文件，不调用模型 API）：

```bash
python3 -B scripts/build_historical_bundles.py
```

启动本地 Web 服务（默认监听 `127.0.0.1:4343`）：

```bash
python3 -B research-demo2-round3/serve.py --port 4343
```

在浏览器访问：**http://127.0.0.1:4343/**

- `#brand`：品牌首页（三维微缩社会概念沙盒）
- `#home`：实验工作台（历史案例与自定义实验入口）
- `#samples`：数字人口样本库与研究人群构建器
- `#design`：5 步自定义社会模拟实验配置
- `#studio`：模拟控制室（动态社会网络与个体追踪）
- `#analysis`：实验分析与报告导出

### 3. 运行离线契约测试与适配器自检

```bash
# MatrAIx 画像离线适配层与一致性检查自测
python3 -B scripts/matraix_persona_adapter.py --self-test

# 江西时机实验配置与输入材料离线完整性校验（零模型调用）
python3 scripts/run_jiangxi_timing.py smoke --check
```

> **关于真实 LLM 批量模拟运行**：默认 `4343` 预览服务处于只读科研安全模式，不会发起任何外部付费模型请求。如需在授权环境运行新的 LLM 多智能体实验，请在终端配置 `OPENAI_API_KEY` 后使用 `scripts/run_jiangxi_timing.py` 或 `python3 -m socialsim` 命令行接口，结果将输出至 `results/`。

---

## 四、科研与数据伦理边界

- **脱敏与可追溯**：前端加载的历史实验衍生包已剥离全部原始账号 ID、URL 与本机绝对路径，保留实验模型、随机种子、材料 SHA-256 与有效观测样本量。
- **缺失值诚实原则**：人口画像跳题缺失（如无工作者的工作满意度）与模拟过程中的证据不足测评均显式保留为 `null`，不做静默插补或虚构补全。
- **概念演示与实证模拟分离**：首页三维沙盒仅用于展示个体互动与干预扩散的概念机制，与后端真实 LLM 历史实验归档严格区分。
