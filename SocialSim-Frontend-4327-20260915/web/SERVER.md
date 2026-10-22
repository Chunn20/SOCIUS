# 青境 SocialSim本地案例库服务

> **本交付版端口为 4327，请优先阅读上级目录的 [README](../README.md)；以下原说明仅作为历史参考。**

仅使用Python标准库。建议Python 3.9或更高版本；当前在Python 3.12验证。

面向使用者的操作说明见 `CASE-LIBRARY-README.md`。macOS 可双击同目录 `启动案例库.command`；它切换到本目录并启动 4325 服务，不自动打开浏览器，不结束占用端口的其他进程。使用期间请保持终端运行。

## 启动与测试

在本目录运行：

```sh
python3 server.py --port 4325
```

地址为 `http://127.0.0.1:4325/`。服务固定绑定127.0.0.1，不接受公网监听地址参数。不要再用 `python3 -m http.server` 代替它，否则案例库API和目录保护均不存在。

```sh
python3 -m unittest -v server_test.py
```

测试只在TemporaryDirectory生成数据，并在127.0.0.1随机端口启动测试服务器，不访问真实case-library，不覆盖旧项目。

## API

所有写请求使用 `Content-Type: application/json`，请求体上限20 MiB。标题1至200字，说明最多200000字；案例/版本ID为1至80位英文数字、下划线、连字符，且以英文数字开头。中文正文可原样保存。

- `GET /api/cases`：返回 `{cases,active}`。cases中含caseId、title、版本摘要数组。版本摘要含versionId、versionNumber、title、status、createdAt。
- `POST /api/cases`：请求 `{caseId?,title,description?,baseVersionId?,snapshot}`，返回201与完整版本对象。省略caseId创建新案例；指定caseId必须已经存在。指定父版本时可从任意现存版本分叉，不要求父版本为最新；版本号仍按案例内最大号加一。省略父版本时接到当前最大版本号。
- `GET /api/cases/:caseId/versions/:versionId`：返回完整已存版本，不重新执行任何故事模型。
- `PUT /api/active`：请求 `{caseId,versionId}`，返回 `{active:{caseId,versionId}}`。目标必须存在。仅第一次保存且active为空时自动选择；后续保存不会自动切换。
- `GET /api/export/:caseId`：返回完整案例及全部版本，格式为 `{format:'youthmind-case-library',schemaVersion:1,cases:[{caseId,title,versions}]}`。没有为导出结果附加active。
- `POST /api/import`：接受上述库格式；返回 `{imported:[{sourceCaseId,caseId,versionIds,addedVersionIds,conflict,reused?}],caseCount}`。addedVersionIds为空表示没有新增版本。导入不会改变active。

完整版本包含：format=`youthmind-case-version`、schemaVersion=1、caseId、versionId、versionNumber、title、description、createdAt、baseVersionId、snapshot、checksum。

错误返回 `{error:{code,message}}`。常见状态：400结构/校验和错误；403 Host/Origin不允许；404目标不存在；409父版本无效或不可变文件冲突；411缺少合法请求长度；413超过上限；415请求类型不符；500存储失败。

## 快照合同

snapshot顶层字段必须完整，不接受额外顶层字段：

```json
{
  "schemaVersion": 1,
  "task": null,
  "evidence": {},
  "story": null,
  "ui": {},
  "prompt": "",
  "artifacts": {}
}
```

task允许对象或null。story允许null；非null时必须包含以下全部字段：version字符串、snapshot对象、selected字符串、person字符串、day非负整数、guide布尔值、modes对象、previous数组、savedAt字符串、metric字符串、question非负整数。

后端只执行JSON与版本结构校验，不执行前端模型，不补默认人物，不重新生成日志，不改变小数或空值。快照内对象、中文和已有工件作为数据保存，前端仍须转义渲染，并验证故事版本是否支持。后端checksum是内容一致性校验，不是数字签名、来源背书或“数据真实”的证明。

摘要status：story.snapshot内有非空scenarios、各方案含非空frames时为complete，否则为draft。complete只表示保存了运行帧，不表示科研结果真实或任务已经通过实证验证。

## 持久化与导入规则

数据目录是本项目内的 `case-library/`，与浏览器localStorage和旧项目隔离：

```text
case-library/
  index.json
  cases/
    case_ID/
      ver_ID.json
```

版本文件只新增，不原地修改、删除或覆盖；index.json只保存案例索引、当前选择和冲突导入映射，可以原子替换。保存顺序为：写临时文件并fsync、原子安装新版本文件、原子发布新索引。进程内所有提交加锁，避免并发保存丢失版本。

完整导入先校验全部案例、校验和、版本号及父链，再提交索引。相同ID与checksum重复导入不生成重复版本；同ID不同内容或版本号冲突时，为整组导入案例分配新caseId和versionId，重映射父链，原案例保持不变。冲突导入的映射也持久化，同一冲突包重启后再次导入会复用之前的分支。导入中断后遗留的相同内容、尚未被索引引用的版本文件可被重试复用，不覆盖内容不同的文件。

极端磁盘错误或中断可能留下未被索引引用的新版本文件，但不会通过索引展示未完整提交的一轮。当前不提供自动清理或删除版本功能。不要手动改写历史文件；索引或已引用版本损坏时，启动会报错而非静默重建替换。

服务启动时，如果库为空且存在 `bundled-case.json`，读取 `{title,description?,snapshot}` 并保存一次。以后重启不会重复植入。如果库已有任何案例，则不再自动植入。此文件由前端集成者生成，服务不会生成示范数值。

一个案例的全部版本导出可能随历史增长超过20 MiB，此时虽然可以导出，但当前单次导入上限仍为20 MiB。未来若需大型研究档案，应扩展分卷或流式格式，不应静默裁剪历史。所有数据以明文保存在当前用户电脑上；应自行备份，且不应存入不必要的真实个人敏感资料。

## 访问边界

- Host仅允许本监听端口的127.0.0.1或localhost；Origin若存在也必须对应这些本地地址。拒绝跨站请求和跨域预检，不开放CORS。
- JSON拒绝重复键、NaN、Infinity、无效UTF-8及超过64层嵌套。
- 静态服务不提供目录列表，不跟随文件或父目录符号链接，拒绝路径穿越。
- case-library、cases、bundled-case.json、服务源码和隐藏路径不能通过静态网址读取；版本只通过API访问。
- 仅开放页面需要的静态扩展名；返回nosniff、禁止页面被外站iframe嵌入等响应头。
- 不记录研究请求正文或任意URL到终端；没有账户、远程同步或云分享。

这是单机研究预览服务，不是多用户生产后端。它不防御已经有权限读取本机文件的程序或用户，也不代替操作系统权限、加密备份和真实数据的授权管理。
