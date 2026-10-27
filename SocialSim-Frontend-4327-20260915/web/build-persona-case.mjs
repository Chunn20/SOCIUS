/** Build the new seed revision. The server appends it; no archived version is edited. */
import fs from 'node:fs/promises';
import { buildPersonaEvidence, buildPersonaTask } from './persona-case.js';
import { validateCaseSnapshot } from './case-snapshot.js';
import { buildPersonaBriefMarkdown } from './persona-workspace.js';
import { buildEventBriefMarkdown } from './event-workspace.js';

const root = new URL('./', import.meta.url);
const read = async file => JSON.parse(await fs.readFile(new URL(file, root), 'utf8'));
const eventStudy = await read('data/event-study.json'), personaStudy = await read('data/persona-study.json');
const task = buildPersonaTask(personaStudy), evidence = buildPersonaEvidence(eventStudy, personaStudy);
const snapshot = {
  schemaVersion:1, task, evidence, story:null,
  ui:{view:'home',selectedCapital:0,selectedScheme:0,selectedQuestion:0,dataDraft:null,overview:'population',personaView:{runId:'profile',participantId:'A',round:1,question:0}},
  prompt:task.rawPrompt,
  artifacts:{personaMarkdown:buildPersonaBriefMarkdown(personaStudy,task),eventMarkdown:buildEventBriefMarkdown(eventStudy,task)}
};
validateCaseSnapshot(snapshot);
const payload = {title:task.name,description:'画像对照 · 导入两组模型输出；保留事件观察背景，无画像末阶段未完成',snapshot};
const serialized = JSON.stringify(payload), target = new URL('data/persona-case.json',root);
try {
  const existing = await fs.readFile(target, 'utf8');
  if (existing !== serialized) {
    if (!process.argv.includes('--refresh-seed')) throw new Error('persona-case.json 已存在且不同；使用 --refresh-seed 更新发布种子。固定案例归档不会被修改。');
    // This is a build input for future imports, never an archived case version.
    await fs.writeFile(target, serialized);
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  await fs.writeFile(target, serialized, {flag:'wx'});
}
console.log(JSON.stringify({file:target.pathname, model:task.modelId, bytes:Buffer.byteLength(serialized), participants:personaStudy.participants.length}));
