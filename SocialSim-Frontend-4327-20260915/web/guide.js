document.querySelector('#print-guide').addEventListener('click',()=>window.print());
const headings=[...document.querySelectorAll('main h2[id]')];
const navLinks=[...document.querySelectorAll('.guide-sidebar nav a')];
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];
    if(!visible)return;
    navLinks.forEach(link=>{if(link.hash===`#${visible.target.id}`)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
  },{rootMargin:'-110px 0px -60% 0px'});
  headings.forEach(heading=>observer.observe(heading));
}
