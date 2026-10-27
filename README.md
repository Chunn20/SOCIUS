# 青境 SocialSim

改版前基线备份，2026-10-22。

- `SocialSim-Frontend-4327-20260915/`：前端、本地服务、案例数据及说明。
- `src/`：仿真研究源码。
- 本基线包含 Windows 本地服务兼容修复。

启动：`python -B SocialSim-Frontend-4327-20260915/web/server.py --port 4327`

访问 http://127.0.0.1:4327/ 。演示账号和使用说明见前端目录 README。

验证：主页与案例库 API 正常；16 项服务测试中 14 项通过，2 项因 Windows 符号链接权限不足未完成。
