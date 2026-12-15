const SVG_NS='http://www.w3.org/2000/svg';
const props=['fill','fill-opacity','stroke','stroke-width','stroke-opacity','stroke-dasharray','stroke-linecap','stroke-linejoin','paint-order','font-family','font-size','font-weight','font-style','letter-spacing','text-anchor','opacity','vector-effect','dominant-baseline'];

/** Export the current filtered / zoomed chart, including its HTML legend, as self-contained SVG. */
export function serializeChartSVG(chart){
 if(!chart)throw new Error('图表尚未就绪');
 const source=chart.querySelector('.qj-rd-svg');
 if(!source)throw new Error('图表尚未就绪');
 const doc=source.ownerDocument,win=doc.defaultView,plot=source.cloneNode(true);
 const originals=[source,...source.querySelectorAll('*')],clones=[plot,...plot.querySelectorAll('*')];
 originals.forEach((node,i)=>{const style=win.getComputedStyle(node);for(const key of props){const value=style.getPropertyValue(key);if(value)clones[i].style.setProperty(key,value);}clones[i].style.setProperty('transition','none');});
 plot.querySelectorAll('[data-rd-brush]').forEach(node=>node.remove());
 plot.removeAttribute('aria-describedby');plot.removeAttribute('tabindex');
 const box=source.viewBox.baseVal,w=box.width,h=box.height,pad=16;
 const make=(name,attrs={},text)=>{const n=doc.createElementNS(SVG_NS,name);for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));if(text!==undefined)n.textContent=text;return n;};
 const output=make('svg',{xmlns:SVG_NS,width:w,role:'img'});
 output.append(make('title',{},chart.querySelector('.qj-rd-label')?.textContent||'测评轨迹'));
 const title=chart.querySelector('.qj-rd-label')?.textContent||'测评轨迹';
 output.append(make('text',{x:pad,y:24,fill:'#1d3529','font-size':14,'font-weight':600,'font-family':'Inter, PingFang SC, sans-serif'},title));
 const step=chart.querySelector('[data-rd-step]')?.textContent||'';
 const reset=chart.querySelector('[data-rd-reset]');
 const view=reset&&!reset.hidden?reset.textContent.replace('重置缩放 · ',''):'全部时点';
 output.append(make('text',{x:pad,y:45,fill:'#52675a','font-size':12,'font-family':'Inter, PingFang SC, sans-serif'},`${step} · ${view}`));
 const canvas=doc.createElement('canvas'),measure=canvas.getContext('2d');
 if(measure)measure.font='13px "PingFang SC", sans-serif';
 let x=pad,y=70;
 chart.querySelectorAll('.qj-rd-chip[aria-pressed="true"]').forEach(chip=>{
  const text=`${chip.querySelector('.qj-rd-name').textContent}  ${chip.querySelector('[data-rd-value]').textContent}`;
  const width=(measure?.measureText(text).width||text.length*13)+32;
  if(x>pad&&x+width>w-pad){x=pad;y+=26;}
  const key=chip.querySelector('.qj-rd-key'),color=win.getComputedStyle(key).borderTopColor;
  output.append(make('line',{x1:x,x2:x+16,y1:y-4,y2:y-4,stroke:color,'stroke-width':2.5,'stroke-dasharray':key.classList.contains('is-dash')?'6 3':''}));
  output.append(make('text',{x:x+23,y,fill:'#1d3529','font-size':13,'font-family':'Inter, PingFang SC, sans-serif'},text));x+=width;
 });
 const header=y+16;
 output.setAttribute('height',header+h);output.setAttribute('viewBox',`0 0 ${w} ${header+h}`);
 output.insertBefore(make('rect',{width:w,height:header+h,fill:'#fff'}),output.firstChild);
 output.append(make('rect',{x:0,y:header,width:w,height:h,rx:14,fill:'#f8faf7',stroke:'#e7ede4'}));
 plot.setAttribute('x','0');plot.setAttribute('y',String(header));plot.setAttribute('width',String(w));plot.setAttribute('height',String(h));
 plot.style.width=w+'px';plot.style.height=h+'px';
 output.append(plot);
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(output);
}
