# SOCIUS 前端与只读历史实验服务（`research-demo2-round3`）

本目录为 **SOCIUS · 人智协同社会计算实验平台** 的正式前端与本地只读科研预览服务目录。完整项目架构、数据目录职责与命令行工具说明请参阅项目根目录 [README.md](../README.md)。

## 本地启动

在项目根目录执行：

```bash
python3 -B research-demo2-round3/serve.py --port 4343
```

浏览器访问 **http://127.0.0.1:4343/**（或双击本目录 `start.command`）。

## 只读接口一览

- `GET /api/v1/historical/cases`：列出已编译的历史真实 LLM 实验案例摘要。
- `GET /api/v1/historical/<case_id>/summary`：读取指定历史案例的实验配置、溯源信息与权威对照汇总表。
- `GET /api/v1/historical/<case_id>/run/<group_id>`：读取指定实验组的逐步状态快照（`T0..Tn`）、动作、曝光、记忆与独立测评。
- `GET /api/v1/samples`：读取数字人口样本库真实构建池（`cfps_youth` 100 人 + `jiangxi_anon` 50 人，动态汇总并保留 `null` 缺失项）。
