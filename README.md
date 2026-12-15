# 青境 QINGJING Research 2.0

数字平台与在线社区研究工作台 · Phase 1

[使用手册与截图](research-demo2/README.md) · [演示录屏](research-demo2/demo.webm) · [开发进度](DEVELOPMENT_PROGRESS.md)

在仓库根目录用 Python 3.10+ 启动本地预览，建议使用 macOS 或 Linux。

```sh
python3 -B research-demo2/serve.py
```

打开 [科研工作台](http://127.0.0.1:4341/#home) 或 [模拟控制室](http://127.0.0.1:4341/#studio)。演示使用本地合成快照，无需模型密钥。仓库本次新增内容不包含研究原始数据、历史实验结果或本地案例库。真实研究运行需另行配置授权材料与模型环境。

![江西案例合成回放](research-demo2/screenshots/after/studio-1440.png)

---

## 以下为原仓库基线说明

# 青境 SocialSim

改版前基线备份，2026-10-22。

- `SocialSim-Frontend-4327-20260915/`：前端、本地服务、案例数据及说明。
- `src/`：仿真研究源码。
- 本基线包含 Windows 本地服务兼容修复。

启动：`python -B SocialSim-Frontend-4327-20260915/web/server.py --port 4327`

访问 http://127.0.0.1:4327/ 。演示账号和使用说明见前端目录 README。

验证：主页与案例库 API 正常；16 项服务测试中 14 项通过，2 项因 Windows 符号链接权限不足未完成。
