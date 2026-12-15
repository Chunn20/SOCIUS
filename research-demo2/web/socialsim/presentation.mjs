// Display-only formatting. Imported and exported records remain untouched.
export function displayReason(value) {
  const text = value == null ? '' : String(value).trim();
  const stepTemplate = /^示例[：:]\s*结合第\s*\d+\s*步前的阅读、成功互动与记忆进行评分[；;]\s*不代表真实模型判断[。.]?$/;
  return stepTemplate.test(text) ? '' : text;
}

// Sequential display numbers never replace source item IDs or score keys.
export function metricNumber(items,item) {
  const index=items.findIndex(candidate=>candidate===item || candidate.name===item?.name);
  return index<0?'—':'P'+String(index+1).padStart(2,'0');
}
export const CASE1_TITLE='就业议题模拟';
export const CASE2_TITLE='江西低保女孩赴港观演：官方通报时间三组实验';
export const CASE2_SHORT_TITLE='江西低保女孩赴港观演';
