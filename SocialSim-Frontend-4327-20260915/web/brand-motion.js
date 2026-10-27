import { ENTRANCE_DURATION, assemblyPoint } from './cover-particles.js';

// Brand-only enhancement. Never reads or writes research task or simulation state.
const cover = document.querySelector('#cover');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = cover.querySelector('.cover-particles');
let frame = 0;
let started = false;
let finished = false;

function settle() {
  finished = true;
  cancelAnimationFrame(frame);
  frame = 0;
  cover.dataset.motion = 'settled';
  if (canvas) canvas.width = canvas.height = 1;
}

function particleTargets() {
  const targets = [];
  const origin = cover.getBoundingClientRect();
  const title = cover.querySelector('h1');
  const box = title.getBoundingClientRect();
  const type = getComputedStyle(title);
  const stamp = document.createElement('canvas');
  stamp.width = Math.ceil(box.width);
  stamp.height = Math.ceil(box.height);
  const ink = stamp.getContext('2d', {willReadFrequently:true});
  if (ink) {
    ink.font = `${type.fontWeight} ${type.fontSize} ${type.fontFamily}`;
    ink.letterSpacing = type.letterSpacing;
    ink.fillStyle = '#000';
    ink.textBaseline = 'middle';
    ink.fillText(title.textContent.trim(), 0, box.height / 2);
    const pixels = ink.getImageData(0, 0, stamp.width, stamp.height).data;
    const stride = origin.width < 700 ? 4 : 3;
    for (let y = 0; y < stamp.height; y += stride) {
      for (let x = 0; x < stamp.width; x += stride) {
        if (pixels[(y * stamp.width + x) * 4 + 3] > 110) {
          targets.push({x:box.left-origin.left+x, y:box.top-origin.top+y, color:'#1a1e20', size:.85});
        }
      }
    }
  }
  cover.querySelectorAll('.mirror-ellipse,.mirror-boundary').forEach((orbit, orbitIndex) => {
    const length = orbit.getTotalLength();
    const matrix = orbit.getScreenCTM();
    if (!matrix) return;
    const count = origin.width < 700 ? 110 : 200;
    for (let i = 0; i < count; i++) {
      const point = orbit.getPointAtLength(length * i / count).matrixTransform(matrix);
      targets.push({x:point.x-origin.left, y:point.y-origin.top, color:['#b4ab98','#a94227','#3b6e52'][orbitIndex], size:1});
    }
  });
  const limit = origin.width < 700 ? 1000 : 2200;
  const step = Math.max(1, Math.ceil(targets.length / limit));
  return targets.filter((_, index) => index % step === 0);
}

function beginEntrance() {
  if (started || finished) return;
  if (preference.matches || document.hidden || cover.hidden || !document.body.classList.contains('cover-open')) {
    settle();
    return;
  }
  started = true;
  try {
    const context = canvas.getContext('2d');
    if (!context) { settle(); return; }
    const box = cover.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.ceil(box.width * ratio);
    canvas.height = Math.ceil(box.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const particles = particleTargets();
    const start = performance.now();
    cover.dataset.motion = 'assembling';
    function draw(now) {
      const progress = (now - start) / ENTRANCE_DURATION;
      if (progress >= 1 || finished) { settle(); return; }
      context.clearRect(0, 0, box.width, box.height);
      particles.forEach((target, index) => {
        const point = assemblyPoint(target, index, progress, box.width, box.height);
        context.globalAlpha = point.opacity * .72;
        context.fillStyle = target.color;
        context.fillRect(point.x, point.y, target.size, target.size);
      });
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  } catch {
    // Missing geometry/Canvas support leaves the original text and SVG readable.
    settle();
  }
}

document.querySelector('.cover-tools').addEventListener('click', event => event.stopPropagation());
document.querySelector('.cover-tools').addEventListener('keydown', event => event.stopPropagation());
preference.addEventListener('change', () => { if (preference.matches) settle(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) settle(); });
window.addEventListener('resize', settle, {once:true});
window.addEventListener('pagehide', settle, {once:true});
cover.addEventListener('keydown', settle, {once:true});
new MutationObserver(() => {
  if (!document.body.classList.contains('cover-open') || cover.hidden) settle();
}).observe(document.body, {attributes:true, attributeFilter:['class']});
new MutationObserver(() => { if (cover.hidden) settle(); }).observe(cover, {attributes:true, attributeFilter:['hidden']});
beginEntrance();

// Persistent, non-blocking page signature; it does not alter the page's content layout.
const signature = document.querySelector('.page-signature');
const pageOrder = ['home','config','agents','run','mindset','compare','results'];
function updateSignature() {
  const index = Math.max(0, pageOrder.indexOf(location.hash.slice(1)));
  signature.querySelector('span').textContent = `0${index + 1} / 07`;
}
window.addEventListener('popstate', updateSignature);
window.addEventListener('hashchange', updateSignature);
new MutationObserver(updateSignature).observe(document.querySelector('.content'), {subtree:true, attributes:true, attributeFilter:['class']});
updateSignature();
