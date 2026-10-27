import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Static text documentation compiler; stdout is an apply_patch payload.
// Markdown remains the single editable source; no runtime library or network fetch.
const dir=path.dirname(fileURLToPath(import.meta.url));
const sourceName='青心镜-用户操作指南.md';
const markdown=fs.readFileSync(path.join(dir,sourceName),'utf8');
const escape=text=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function inline(text) {
  const saved=[];
  const token=html=>{saved.push(html);return `\u0000${saved.length-1}\u0000`;};
  text=text.replace(/`([^`]+)`/g,(_,t)=>token(`<code>${escape(t)}</code>`));
  text=text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|#[^\s)]+)\)/g,(_,title,url)=>token(`<a href="${escape(url)}"${url.startsWith('http')?' target="_blank" rel="noopener noreferrer"':''}>${escape(title)}</a>`));
  text=text.replace(/<((?:https?:\/\/)[^\s>]+)>/g,(_,url)=>token(`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url)}</a>`));
  text=text.replace(/(?<!["\w])https?:\/\/[^\s<>]+/g,url=>token(`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url)}</a>`));
  return escape(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\u0000(\d+)\u0000/g,(_,i)=>saved[+i]);
}
const parts=[],toc=[];let paragraph=[],list=[],listType='',code=null,headingIndex=0;
function flushParagraph(){if(paragraph.length){parts.push(`<p>${inline(paragraph.join(' '))}</p>`);paragraph=[];}}
function flushList(){if(list.length){parts.push(`<${listType}>${list.map(line=>`<li>${inline(line)}</li>`).join('')}</${listType}>`);list=[];listType='';}}
for(const line of markdown.split(/\r?\n/)) {
  if(line.startsWith('```')) {flushParagraph();flushList();if(code!==null){parts.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);code=null;}else code=[];continue;}
  if(code!==null){code.push(line);continue;}
  const heading=line.match(/^(#{1,6})\s+(.+)/),item=line.match(/^\s*(?:([-*])|\d+[.)])\s+(.+)/);
  if(heading){flushParagraph();flushList();const level=heading[1].length,id=`section-${++headingIndex}`;parts.push(`<h${level} id="${id}">${inline(heading[2])}</h${level}>`);if(level===2)toc.push({id,text:heading[2]});continue;}
  if(item){flushParagraph();const type=item[1]?'ul':'ol';if(listType&&listType!==type)flushList();listType=type;list.push(item[2]);continue;}
  flushList();
  if(!line.trim()){flushParagraph();continue;}
  if(/^>\s?/.test(line)){flushParagraph();parts.push(`<blockquote>${inline(line.replace(/^>\s?/,''))}</blockquote>`);continue;}
  if(/^---+$/.test(line.trim())){flushParagraph();parts.push('<hr>');continue;}
  paragraph.push(line);
}
flushParagraph();flushList();
if(code!==null)throw Error('Unclosed Markdown code fence');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>青境 SocialSim｜用户操作指南</title><meta name="description" content="青境 SocialSim完整文字操作指南：七页流程、自然交互、参数、推演过程、数据边界与导出。"><link rel="icon" href="assets/qingxinjing-logo.svg" type="image/svg+xml"><link rel="stylesheet" href="guide.css"></head>
<body><a class="skip" href="#guide-content">跳至指南正文</a><header class="guide-top"><a class="guide-brand" href="./" target="_blank" rel="noopener" aria-label="青境 SocialSim，打开平台封面"><img src="assets/qingxinjing-logo.svg" width="38" height="38" alt=""><span>青境 SocialSim<small>使用与研究手册</small></span></a><div class="guide-actions"><a href="${encodeURI(sourceName)}" download>下载文字版 ↓</a><button type="button" id="print-guide">打印 / 存为 PDF</button></div></header>
<div class="guide-layout"><aside class="guide-sidebar"><details open><summary>章节目录 · ${toc.length}</summary><nav aria-label="用户指南章节">${toc.map(item=>`<a href="#${item.id}">${escape(item.text)}</a>`).join('')}</nav></details><p>使用 ⌘F / Ctrl+F 查找关键词。<br>继续当前任务，请切回原系统标签。</p></aside><main id="guide-content"><div class="guide-meta">USER GUIDE / 通用操作指南 / 七页工作流</div>${parts.join('\n')}<footer class="guide-end"><img src="assets/qingxinjing-logo.svg" width="28" height="28" alt="青境 SocialSim标志"><span>让研究过程可以理解，让结论边界可以追溯。</span><a href="#guide-content">回到顶部 ↑</a></footer></main></div><script src="guide.js" defer></script></body></html>
`;
const target=path.join(dir,'guide.html');
const previous=fs.existsSync(target)?fs.readFileSync(target,'utf8'):null;
if(previous===html){console.log('No guide changes.');process.exit(0);}
console.log('*** Begin Patch');
if(previous===null)console.log(`*** Add File: ${target}\n${html.trimEnd().split('\n').map(line=>'+'+line).join('\n')}`);
else console.log(`*** Update File: ${target}\n@@\n${previous.trimEnd().split('\n').map(line=>'-'+line).join('\n')}\n${html.trimEnd().split('\n').map(line=>'+'+line).join('\n')}`);
console.log('*** End Patch');
