/** Build a new observed case without modifying the original case or its model. */
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildEventEvidence, buildEventTask, eventPrompt } from './event-case.js';
import { validateCaseSnapshot } from './case-snapshot.js';
import { buildEventBriefMarkdown } from './event-workspace.js';

const root=new URL('./',import.meta.url);
const study=JSON.parse(await fs.readFile(new URL('data/event-study.json',root),'utf8'));
const task=buildEventTask(study),evidence=buildEventEvidence(study);
const snapshot={schemaVersion:1,task,evidence,story:null,ui:{view:'home',selectedCapital:0,selectedScheme:0,selectedQuestion:0,dataDraft:null,overview:'population',eventView:{dayIndex:0,accountId:null,groupId:'all',question:0}},prompt:task.rawPrompt,artifacts:{eventMarkdown:buildEventBriefMarkdown(study,task)}};
validateCaseSnapshot(snapshot);
const value={title:study.title,description:'独立事件资料 · 真实记录回放；未提供心理测量或治理效果',snapshot};
const target=new URL('data/event-case.json',root),payload=JSON.stringify(value);
try{const existing=await fs.readFile(target,'utf8');if(existing!==payload)throw new Error('event-case.json已存在且不同；请显式建立新案例版本，不覆盖内置快照。');}catch(error){if(error.code!=='ENOENT')throw error;await fs.writeFile(target,payload,{flag:'wx'});}
const promptTarget=new URL('新案例-自然语言配置.md',root);
const promptContent=`# 新案例自然语言配置\n\n在任务配置页打开“自然交互配置”，输入以下内容并确认应用。系统只识别现有案例与支持的观察方式，不自动推断心理或治理结果。\n\n${eventPrompt(study)}\n\n## 使用边界\n\n- 6,791 是事件记录中的账号数；5,609 是有话题分组的账号数，二者不是同一口径。\n- 50 个账号由源文件选定，不是随机样本，也没有年龄验证。\n- 默认回放真实日期的行为记录，不沿用旧案例的 60 人或 14 天心理过程。\n- 话题分组不互斥；评论标签继承父帖，不等于本人立场或接触了回应。\n- 当前登录是演示入口，职业选择不是身份核验或数据访问权限。\n`;
await fs.writeFile(promptTarget,promptContent);
console.log(JSON.stringify({file:fileURLToPath(target),case:task.name,records:study.counts.eventRecords,accounts:study.counts.allAccounts,bytes:Buffer.byteLength(payload)}));
