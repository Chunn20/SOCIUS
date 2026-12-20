# SOCIUS Observatory（前端与本地科研预览服务）

本目录包含 SOCIUS 单页前端应用（`web/`）及本地只读科研预览服务（`serve.py`）。

## 快速启动

仅需 Python 3.10+：

```bash
python3 -B socius-observatory/serve.py --port 4344
```

或在 macOS Finder 中双击 `start.command`。随后在浏览器打开 `http://127.0.0.1:4344/`。

## 服务边界与数据说明

- 本地服务仅监听 `127.0.0.1`，默认处于只读安全模式，不执行大规模模拟，不调用外部付费模型 API。
- 若本地存在由 `scripts/build_historical_bundles.py` 生成的衍生数据包，服务优先读取；全新克隆环境自动回退读取 `web/static-api/` 中已脱敏的只读静态数据包。
- `POST /api/v1/preview/agent-input` 调用 `socialsim/contracts.py` 提供本地规则编译的智能体输入预览，不发送任何外部模型请求。
- 人智协同助手当前为浏览器端本地规则解析与配置校验，实验草稿与批注保存在本地浏览器存储中。
- 历史案例（江西公共事件、青年就业困境）为已完成的多智能体历史模拟记录回放，不代表真人实验结论或现实政策效应推断。
