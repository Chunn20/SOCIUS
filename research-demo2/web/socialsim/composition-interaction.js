function inspectScore(button){
 const chart=button?.closest('.qj-distribution');
 if(!chart)return;
 chart.dataset.activeScore=button.dataset.score;
 chart.querySelectorAll('.qj-dist-choice').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 chart.querySelector('[data-dist-caption]').textContent=`${button.dataset.score} 分 · ${button.dataset.share}`;
 chart.querySelector('[data-dist-anchor]').textContent=button.dataset.anchor;
 chart.querySelectorAll('.qj-dist-segment').forEach(segment=>segment.style.opacity=segment.dataset.score===button.dataset.score?'1':'.4');
}
document.addEventListener('click',event=>{const button=event.target.closest('.qj-dist-choice');if(button)inspectScore(button);});
document.addEventListener('focusin',event=>{const button=event.target.closest('.qj-dist-choice');if(button)inspectScore(button);});
document.addEventListener('pointerover',event=>{
 const segment=event.target.closest('.qj-dist-segment');
 if(segment){const chart=segment.closest('.qj-distribution');inspectScore(chart.querySelector(`.qj-dist-choice[data-score="${segment.dataset.score}"]`));}
});
