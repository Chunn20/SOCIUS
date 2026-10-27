/** One-time packaging of the existing example; never called by version restoration. */
import {readFile,writeFile,access} from 'node:fs/promises';
import {runStory,STORY_VERSION} from './story-engine.js';
import {buildStoryHTML,buildStoryMarkdown,buildTalkTrack} from './story-report.js';
import {buildBriefHTML,buildBriefMarkdown} from './reports.js';
const target=new URL('./bundled-case.json',import.meta.url);
try{await access(target);throw new Error('bundled-case.json already exists; refusing to overwrite its fixed result.');}catch(error){if(error.code!=='ENOENT')throw error;}
const evidence=JSON.parse(await readFile(new URL('./data/evidence.json',import.meta.url),'utf8'));
const originalApp=await readFile(new URL('./app.js',import.meta.url),'utf8');
const prompt=originalApp.match(/const EXAMPLE = '([^']+)';/)[1];
const run=runStory();
const title='求职受挫后的信息接触与社会支持';
const scenarios=[{name:'常规信息服务',short:'常规服务',description:'作为待设计的参照服务，记录常规信息发布与现有支持渠道。',need:'需补充实际服务内容、参与者分组与前后测记录。'},{name:'AI信息支持',short:'AI信息支持',description:'考察 AI 辅助信息检索、解答与资源匹配能否改善支持的可及性。',need:'需补充 AI 接触日志、内容类型、推荐参数与支持结果。'},{name:'人智协同支持',short:'人智协同',description:'考察 AI 信息服务与同伴、教师或专业支持人员的协同方式。',need:'需补充人际转介、持续互动及实际支持获得的观测。'}];
const task={caseId:evidence.case_id,name:title,baselineYear:2025,referenceYear:2015,rawPrompt:prompt,scenarios,dataMode:'published_and_story',modelId:'job-support-story',storyParams:run.params};
const snapshot={schemaVersion:1,task,evidence,story:{version:STORY_VERSION,snapshot:run,selected:'collab',person:'p01',day:0,guide:false,modes:{agents:'story',mindset:'story',results:'story'},previous:[],savedAt:new Date().toISOString(),metric:'meanControl',question:0},ui:{view:'home',selectedCapital:0,selectedScheme:0,selectedQuestion:0,dataDraft:null},prompt,artifacts:{storyHTML:buildStoryHTML(run),storyMarkdown:buildStoryMarkdown(run),talkTrack:buildTalkTrack(run),observedHTML:buildBriefHTML(evidence,task),observedMarkdown:buildBriefMarkdown(evidence,task)}};
await writeFile(target,JSON.stringify({title,description:'原平台内置案例 · 默认参数完整封存；不代表旧浏览器中的自定义运行',snapshot},null,2));
console.log(JSON.stringify({file:target.pathname,runId:run.runId,population:run.population.length,scenarios:run.scenarios.length,frames:run.scenarios.reduce((sum,s)=>sum+s.frames.length,0)}));
