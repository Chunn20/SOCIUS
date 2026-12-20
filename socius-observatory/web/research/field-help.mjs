const help={
 density:['初始关注连接密度','可填 0.05–0.80。填 0.30 时，甲有 30% 的概率关注乙，反向单独计算。补充互关和对意见领袖的关注后，实际比例会有差别。'],
 steps:['模拟时间步','T0 是初始状态，每步是一轮浏览与互动，不对应固定的现实时长。填 12，即模拟 12 轮（T1–T12）。'],
 seed:['随机种子','候选名单、顺序和抽样设置不变时，用相同数字就能抽到同一批人。换个数字可重新抽样。手动选人时不生效。']
}
const closed=new Set()
function expanded(key){
 try{return sessionStorage.getItem('socius.help.'+key)!=='closed'}catch{return !closed.has(key)}
}
export function helpButton(key){
 return `<button type="button" class="helpToggle" data-help="${key}" aria-controls="hint-${key}" aria-label="${help[key][0]}说明" aria-expanded="${expanded(key)}">?</button>`
}
export function helpNote(key){
 const [title,body]=help[key]
 return `<aside class="fieldHint" id="hint-${key}" ${expanded(key)?'':'hidden'}><div><strong>${title}</strong>　${body}</div><button type="button" data-help="${key}" aria-label="关闭${title}说明">×</button></aside>`
}
export function toggleHelp(button){
 const key=button.dataset.help
 const note=document.getElementById('hint-'+key)
 const toggle=document.querySelector('[aria-controls="hint-'+key+'"]')
 if(!note||!toggle)return
 note.hidden=!note.hidden
 toggle.setAttribute('aria-expanded',String(!note.hidden))
 if(note.hidden){closed.add(key);toggle.focus({preventScroll:true})}
 else closed.delete(key)
 try{sessionStorage.setItem('socius.help.'+key,note.hidden?'closed':'open')}catch{}
}
