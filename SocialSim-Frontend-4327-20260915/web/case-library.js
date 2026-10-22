/** Local, append-only case revisions. No model is executed while loading a version. */
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value => structuredClone(value);
const date = value => new Date(value).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const $ = selector => document.querySelector(selector);

export async function caseRequest(path, {method='GET',body}={}) {
  const response = await fetch(path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const result = await response.json().catch(()=>null);
  if(!response.ok)throw new Error(result?.error?.message || `本机案例服务暂不可用（${response.status}）`);
  return result;
}

export function createCaseLibrary(hooks) {
  let active = null, editing = false, dirty = false, available = false, busy = false, switching = false, title = '', description = '', items = [];
  let pendingCommit = null;
  let modalResolve, leaveResolve;
  const root = document.createElement('div');
  root.id='case-library-root';
  root.innerHTML=`<dialog id="case-library" class="cl-drawer" aria-labelledby="cl-title"><header class="cl-head"><div><span class="s-eyebrow">RESEARCH ARCHIVE</span><h2 id="cl-title">案例库</h2></div><button class="icon-button" data-lib="close" aria-label="关闭案例库">×</button></header><div class="cl-tools"><button class="button" data-lib="new">＋ 新建案例</button><button class="button secondary" data-lib="import">导入备份</button><input id="cl-import" type="file" accept=".json,application/json" hidden></div><p class="cl-caption">案例独立保存，历史版本始终保留。</p><div id="cl-list" class="cl-list" aria-live="polite"></div><footer class="cl-foot"><span>本机文件存储</span><span id="cl-count"></span></footer></dialog>
  <dialog id="cl-save" class="cl-modal" aria-labelledby="cl-save-title"><form id="cl-save-form"><header class="cl-head"><div><span class="s-eyebrow">SAVE A SNAPSHOT</span><h2 id="cl-save-title">保存固定版本</h2></div><button type="button" class="icon-button" data-lib="cancel-save" aria-label="取消保存">×</button></header><div class="cl-form"><label>案例名称 <small>最多40字</small><input id="cl-name" maxlength="40" required autocomplete="off"></label><label>版本说明 <small>选填 · 最多160字</small><textarea id="cl-description" maxlength="160" rows="3" placeholder="例如：调整人工名额，保留本轮完整结果"></textarea></label><p id="cl-save-note" class="s-note"></p><p id="cl-save-error" class="cl-error" role="alert"></p></div><footer class="cl-modal-actions"><button type="button" class="button secondary" data-lib="cancel-save">取消</button><button type="submit" class="button" id="cl-save-submit">保存到本机</button></footer></form></dialog>
  <dialog id="cl-leave" class="cl-modal" aria-labelledby="cl-leave-title"><header class="cl-head"><h2 id="cl-leave-title">修改尚未保存</h2></header><div class="cl-form"><p>当前内容还是编辑草稿。可以先保存为新版本，或明确放弃本次修改；已有固定版本不受影响。</p><p id="cl-leave-error" class="cl-error" role="alert"></p></div><footer class="cl-modal-actions cl-leave-actions"><button class="button secondary" data-lib="stay">继续编辑</button><button class="text-button" data-lib="discard">放弃本次修改</button><button class="button" data-lib="save-leave">保存后切换</button></footer></dialog>`;
  document.body.append(root);
  const bar=document.createElement('div');bar.className='cl-bar';bar.setAttribute('aria-label','当前案例与版本');
  bar.innerHTML='<button class="cl-open" data-lib="open" aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="2" stroke="currentColor"/><path d="M6 2v4M14 2v4M6 9h8M6 12h5" stroke="currentColor"/></svg>案例库</button><div class="cl-current"><span id="cl-current-name">正在连接案例库…</span><small id="cl-current-version"></small></div><div id="cl-bar-actions" class="cl-bar-actions"></div>';
  $('.main').prepend(bar);

  function changed() {
    $('#cl-current-name').textContent=title||'新建案例';
    $('#cl-current-name').title=title||'新建案例';
    $('#cl-current-version').textContent=!available?'本机存储未连接':editing?(dirty?'编辑草稿 · 未保存':'编辑副本'):active?`V${active.versionNumber} · 固定快照`:'未保存';
    $('#cl-current-version').className=editing?'cl-draft':'';
    $('#cl-bar-actions').innerHTML=editing?'<button class="button" data-lib="save">保存版本</button>':active?'<button class="button secondary" data-lib="edit">编辑副本</button>':'';
    hooks.onStatus?.({active,editing,dirty,title,available});
  }
  function urlFor(version,view) {
    const url=new URL(location.href);url.searchParams.set('case',version.caseId);url.searchParams.set('version',version.versionId);if(view)url.hash=view;return url;
  }
  function closeDrawer() { $('#case-library').close(); }
  function renderList() {
    $('#cl-count').textContent=`${items.length} 个案例`;
    $('#cl-list').innerHTML=items.length?items.map(item=>`<article class="cl-case"><header><div><h3>${esc(item.title)}</h3><span>${item.versions.length} 个固定版本</span></div><button class="text-button" data-lib-export="${esc(item.caseId)}" aria-label="导出${esc(item.title)}的全部版本">导出 ↗</button></header><div class="cl-versions">${[...item.versions].reverse().map(v=>`<button class="cl-version" data-lib-case="${esc(item.caseId)}" data-lib-version="${esc(v.versionId)}" aria-pressed="${active?.versionId===v.versionId}"><span class="cl-v-number">V${v.versionNumber}</span><span class="cl-v-copy"><b>${esc(v.title||item.title)}</b><small>${date(v.createdAt)} · ${v.status==='recorded_partial'?'模型结果快照 · 部分缺失':v.status==='recorded'?'模型结果快照':v.status==='complete'?'完整推演快照':v.status==='observed'?'事件观察快照':'配置草稿'}</small>${v.description?`<em>${esc(v.description)}</em>`:''}</span><span class="cl-v-state">${active?.versionId===v.versionId?'当前':'载入 →'}</span></button>`).join('')}</div></article>`).join(''):'<div class="cl-empty"><h3>还没有保存的案例</h3><p>从一个空白任务开始，完成后保存为固定版本。</p></div>';
  }
  async function list() { const data=await caseRequest('/api/cases');items=data.cases;available=true;renderList();return data; }
  async function open() {
    $('#case-library').showModal();
    $('#cl-list').innerHTML='<p class="cl-caption" role="status">正在读取本机案例…</p>';
    try{await list();changed();}catch(error){available=false;changed();$('#cl-list').innerHTML=`<div class="cl-empty"><h3>尚未连接本机存储</h3><p>${esc(error.message)}</p><button class="button secondary" data-lib="retry">重新连接</button></div>`;}
  }
  async function install(version,{push=true,view}={}) {
    // All validation and rendering preparation happen before replacing the current state.
    hooks.validate(version.snapshot);
    await caseRequest('/api/active',{method:'PUT',body:{caseId:version.caseId,versionId:version.versionId}});
    hooks.restore(clone(version.snapshot),view);
    active=version;title=version.title;description=version.description||'';editing=false;dirty=false;available=true;
    const url=urlFor(version,view||version.snapshot.ui?.view||'config');
    history[push?'pushState':'replaceState'](null,'',url);
    changed();renderList();hooks.afterRestore?.();
  }
  function beginEdit() {
    if(switching||busy){hooks.toast('案例正在切换或保存，请完成后再修改');return false;}
    if(!editing){editing=true;dirty=false;description='';changed();hooks.toast('已建立编辑副本，固定版本保持不变');}
    return true;
  }
  function markDirty() { if(!editing&&!beginEdit())return;dirty=true;changed(); }
  async function canLeave() {
    if(!dirty)return true;
    $('#cl-leave-error').textContent='';$('#cl-leave').showModal();
    return new Promise(resolve=>{leaveResolve=resolve;});
  }
  function resolveLeave(value){$('#cl-leave').close();const resolve=leaveResolve;leaveResolve=null;resolve?.(value);}
  function save() {
    if(busy)return Promise.resolve(false);
    $('#cl-name').value=title||hooks.suggestTitle()||'未命名案例';$('#cl-description').value=description;
    $('#cl-save-error').textContent='';$('#cl-save-note').textContent=active?'将追加一个新版本，已保存版本不会被覆盖。':'将建立独立案例并保存首个版本。';
    $('#cl-save').showModal();$('#cl-name').focus();
    return new Promise(resolve=>{modalResolve=resolve;});
  }
  function resolveSave(ok){if(!ok)pendingCommit=null;const resolve=modalResolve;modalResolve=null;$('#cl-save').close();resolve?.(ok);}
  async function commit() {
    if(busy)return;
    const name=$('#cl-name').value.trim();if(!name){$('#cl-name').focus();return;}
    busy=true;$('#cl-save-submit').disabled=true;$('#cl-save-error').textContent='';
    try{
      const snapshot=hooks.capture(name);
      hooks.validate(snapshot);
      const version=pendingCommit||await caseRequest('/api/cases',{method:'POST',body:{title:name,description:$('#cl-description').value.trim(),...(active?{caseId:active.caseId,baseVersionId:active.versionId}:{}),snapshot}});
      pendingCommit=version;
      await install(version,{push:false});
      pendingCommit=null;
      try{await list();}catch{/* The durable version is already saved and selected. */}
      resolveSave(true);hooks.toast(`已保存到本机 · V${version.versionNumber}`);
    }catch(error){$('#cl-save-error').textContent=pendingCommit?`版本文件已保存，但载入未完成：${error.message}。重试将继续载入，不重复创建版本。`:`未完成保存：${error.message}。草稿仍然保留，请重试。`;}
    finally{busy=false;$('#cl-save-submit').disabled=false;}
  }
  async function newCase() {
    if(switching||busy){hooks.toast('正在读取或保存案例，请稍候');return false;}
    if(!await canLeave())return false;
    active=null;title='';description='';editing=true;dirty=false;
    hooks.clear();const url=new URL(location.href);url.searchParams.delete('case');url.searchParams.delete('version');url.hash='config';history.pushState(null,'',url);
    closeDrawer();changed();hooks.afterRestore?.();return true;
  }
  async function load(caseId,versionId,{push=true,view}={}) {
    if(switching||busy)return false;
    switching=true;
    try{if(!await canLeave())return false;const version=await caseRequest(`/api/cases/${encodeURIComponent(caseId)}/versions/${encodeURIComponent(versionId)}`);await install(version,{push,view});closeDrawer();hooks.toast(`已载入 V${version.versionNumber}，没有重新计算`);return true;}
    catch(error){hooks.toast(`未切换案例：${error.message}`);return false;}
    finally{switching=false;}
  }
  function download(content,name,type='application/json') {
    const url=URL.createObjectURL(new Blob([typeof content==='string'?content:JSON.stringify(content,null,2)],{type}));const a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function exportCase(caseId) {
    try{const data=await caseRequest(`/api/export/${encodeURIComponent(caseId)}`);download(data,`${data.cases[0].title}-完整案例备份.json`);hooks.toast('已发起案例备份下载，包含全部历史版本');}catch(error){hooks.toast(`未能导出：${error.message}`);}
  }
  async function importCase(file) {
    if(!file)return;
    try{
      if(file.size>20*1024*1024)throw new Error('文件不能超过20 MB');
      const data=JSON.parse(await file.text());
      if(data.format!=='youthmind-case-library'||data.schemaVersion!==1||!Array.isArray(data.cases))throw new Error('请选择完整案例备份 JSON，不是单独的过程或观测文件');
      for(const item of data.cases)for(const version of item.versions||[])hooks.validate(version.snapshot);
      const result=await caseRequest('/api/import',{method:'POST',body:data});
      await list();hooks.toast(`备份已导入（${result.caseCount} 个案例），当前工作区未改变`);
    }catch(error){hooks.toast(`未导入：${error.message}`);}
    $('#cl-import').value='';
  }
  document.addEventListener('click',async event=>{
    const version=event.target.closest('[data-lib-version]');if(version){await load(version.dataset.libCase,version.dataset.libVersion);return;}
    const exported=event.target.closest('[data-lib-export]');if(exported){await exportCase(exported.dataset.libExport);return;}
    const button=event.target.closest('[data-lib]');if(!button)return;
    const action=button.dataset.lib;
    if(action==='open')await open();
    if(action==='close')closeDrawer();
    if(action==='retry')await openRetry();
    if(action==='new')await newCase();
    if(action==='edit')beginEdit();
    if(action==='save')await save();
    if(action==='cancel-save'&&!busy){pendingCommit=null;resolveSave(false);}
    if(action==='stay')resolveLeave(false);
    if(action==='discard')resolveLeave(true);
    if(action==='save-leave'){const ok=await save();if(ok)resolveLeave(true);}
    if(action==='import')$('#cl-import').click();
  });
  async function openRetry(){try{await list();changed();}catch(error){hooks.toast(error.message);}}
  $('#cl-save-form').addEventListener('submit',event=>{event.preventDefault();commit();});
  $('#cl-import').addEventListener('change',event=>importCase(event.target.files[0]));
  $('#cl-save').addEventListener('cancel',event=>{event.preventDefault();if(!busy)resolveSave(false);});
  $('#cl-leave').addEventListener('cancel',event=>{event.preventDefault();resolveLeave(false);});
  $('#case-library').addEventListener('click',event=>{if(event.target===$('#case-library')){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right)closeDrawer();}});
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  return {
    async init(){
      try{const data=await list();const url=new URL(location.href);const caseId=url.searchParams.get('case')||data.active?.caseId;const versionId=url.searchParams.get('version')||data.active?.versionId;
        if(caseId&&versionId){const version=await caseRequest(`/api/cases/${encodeURIComponent(caseId)}/versions/${encodeURIComponent(versionId)}`);await install(version,{push:false,view:location.hash.slice(1)||undefined});}
        else{editing=true;hooks.clear();changed();}
      }catch(error){available=false;changed();hooks.toast(`案例库未载入：${error.message}。原文件未改动。`);}
    },open,newCase,save,beginEdit,markDirty,
    beforeMutation(){return beginEdit();},
    getStatus(){return {active,editing,dirty,title,available};},
    getArtifacts(){return !editing?active?.snapshot.artifacts:null;},
    setTitle(value){title=value.slice(0,40);changed();},
    async onPopState(){const url=new URL(location.href);const id=url.searchParams.get('version');if(!id&&active){if(await canLeave()){active=null;title='';description='';editing=true;dirty=false;hooks.clear();changed();hooks.afterRestore?.();}else history.replaceState(null,'',urlFor(active,hooks.capture().ui.view));return true;}if(id&&id!==active?.versionId){if(!await load(url.searchParams.get('case'),id,{push:false,view:location.hash.slice(1)})){if(active)history.replaceState(null,'',urlFor(active,hooks.capture().ui.view));}return true;}return false;},
    exportDraft(){download({title:title||hooks.suggestTitle(),snapshot:hooks.capture()},'未保存草稿-应急备份.json');}
  };
}
