import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ENTRANCE_DURATION, assemblyPoint, clamp01 } from './cover-particles.js';

const source = readFileSync(new URL('./brand-motion.js', import.meta.url), 'utf8');
const executable = source.replace(/^import[^\n]+\n/, '');
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('./brand-motion.css', import.meta.url), 'utf8');
const pages = ['home', 'config', 'agents', 'run', 'mindset', 'compare', 'results'];

// A deliberately narrow DOM/Canvas double: these tests cover control flow and
// deterministic geometry, not browser rendering, visual alignment, or fonts.
function harness(options = {}) {
  const observers = [];
  const frames = new Map();
  const calls = { requested: 0, cancelled: 0, painted: 0, cleared: 0, storage: 0, geometry: 0 };
  let frameId = 0;
  function eventTarget(extra = {}) {
    const listeners = new Map();
    return Object.assign(extra, {
      addEventListener(type, listener, settings = {}) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push({ listener, once: !!settings.once });
      },
      dispatch(type, event = {}) {
        for (const entry of [...(listeners.get(type) || [])]) {
          entry.listener(event);
          if (entry.once) listeners.set(type, listeners.get(type).filter(item => item !== entry));
        }
      },
    });
  }
  const drawing = {
    setTransform() {},
    clearRect() { calls.cleared++; },
    fillRect(x, y, width, height) {
      assert.ok([x, y, width, height, this.globalAlpha].every(Number.isFinite));
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      calls.painted++;
    },
  };
  const canvas = options.missingCanvas ? null : {
    width: 0, height: 0,
    getContext() { return options.noContext ? null : drawing; },
  };
  const title = {
    textContent: '青境 SocialSim',
    getBoundingClientRect: () => ({ left: 80, top: 180, width: 72, height: 40 }),
  };
  const orbit = {
    getTotalLength() {
      calls.geometry++;
      if (options.geometryFailure) throw new Error('SVG geometry is unavailable');
      return 600;
    },
    getScreenCTM: () => options.noMatrix ? null : {},
    getPointAtLength(length) {
      return { matrixTransform: () => ({ x: 650 + Math.cos(length / 600 * Math.PI * 2) * 80, y: 340 + Math.sin(length / 600 * Math.PI * 2) * 40 }) };
    },
  };
  const cover = eventTarget({
    dataset: {}, hidden: !!options.coverHidden,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 760 }),
    querySelector(selector) {
      if (selector === '.cover-particles') return canvas;
      if (selector === 'h1') return title;
      return null;
    },
    querySelectorAll: () => [orbit, orbit, orbit],
  });
  const body = { classList: { open: options.closed !== true, contains: () => body.classList.open } };
  const tools = eventTarget();
  const content = {};
  const signatureText = { textContent: '' };
  const signature = { querySelector: () => signatureText };
  const document = eventTarget({
    body, hidden: !!options.hidden,
    querySelector(selector) {
      return ({ '#cover': cover, '.cover-tools': tools, '.page-signature': signature, '.content': content })[selector] ?? null;
    },
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return {
        width: 0, height: 0,
        getContext() {
          if (options.noStampContext) return null;
          return {
            fillText() { if (options.fontFailure) throw new Error('Font measurement failed'); },
            getImageData(x, y, width, height) {
              if (options.pixelFailure) throw new Error('Pixel read failed');
              const data = new Uint8ClampedArray(width * height * 4);
              for (let i = 3; i < data.length; i += 4) data[i] = 255;
              return { data };
            },
          };
        },
      };
    },
  });
  const preference = eventTarget({ matches: !!options.reduced });
  const window = eventTarget();
  const location = { hash: options.hash || '' };
  const context = {
    document, window, location, ENTRANCE_DURATION, assemblyPoint,
    devicePixelRatio: 2, performance: { now: () => 100 },
    matchMedia(query) { assert.equal(query, '(prefers-reduced-motion: reduce)'); return preference; },
    getComputedStyle() {
      if (options.styleFailure) throw new Error('Font style unavailable');
      return { fontWeight: '600', fontSize: '80px', fontFamily: 'serif', letterSpacing: '2px' };
    },
    requestAnimationFrame(callback) { calls.requested++; frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { calls.cancelled++; frames.delete(id); },
    MutationObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe(target, settings) { this.target = target; this.settings = settings; }
    },
  };
  for (const name of ['localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest']) {
    Object.defineProperty(context, name, { get() { calls.storage++; throw new Error(`Brand code must not access ${name}`); } });
  }
  vm.runInNewContext(executable, context, { filename: 'brand-motion.js', timeout: 1000 });
  return {
    cover, canvas, body, document, window, preference, tools, content, location, signatureText, frames, calls,
    mutate(target) { observers.filter(observer => observer.target === target).forEach(observer => observer.callback()); },
    tick(time) {
      const pending = [...frames.entries()];
      pending.forEach(([id]) => frames.delete(id));
      pending.forEach(([, callback]) => callback(time));
    },
  };
}

test('entrance duration is finite and shorter than five seconds', () => {
  assert.equal(ENTRANCE_DURATION, 2600);
  assert.ok(ENTRANCE_DURATION < 5000);
});

test('particle paths are deterministic and never mutate their targets', () => {
  const target = Object.freeze({ x: 125, y: 320, color: '#a94227', size: 1 });
  const first = assemblyPoint(target, 31, .4, 1000, 760);
  assert.deepEqual(assemblyPoint(target, 31, .4, 1000, 760), first);
  assert.notDeepEqual(assemblyPoint(target, 32, .4, 1000, 760), first);
  assert.deepEqual(target, { x: 125, y: 320, color: '#a94227', size: 1 });
});

test('all indexed particles arrive exactly at their glyph or ellipse target', () => {
  for (let index = 0; index < 2200; index++) {
    const target = { x: index % 1000, y: index % 760 };
    for (const progress of [1, 1.1, 5]) {
      const point = assemblyPoint(target, index, progress, 1000, 760);
      assert.equal(point.x, target.x);
      assert.equal(point.y, target.y);
      assert.equal(point.opacity, 0);
    }
  }
});

test('phone and desktop geometry remains finite; opacity stays within bounds and fades fully', () => {
  for (const [width, height] of [[0, 0], [320, 600], [390, 844], [1440, 900], [1920, 1080]]) {
    for (const progress of [-.5, 0, .001, .12, .4, .8, .93, 1, 2]) {
      for (const index of [0, 1, 10, 11, 999, 2199]) {
        const point = assemblyPoint({ x: width * .2, y: height * .7 }, index, progress, width, height);
        assert.ok(Object.values(point).every(Number.isFinite));
        assert.ok(point.opacity >= 0 && point.opacity <= 1);
        if (progress <= 0 || progress >= .93) assert.equal(point.opacity, 0);
      }
    }
  }
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
});

test('normal entrance paints, settles once, and releases its animation frame and canvas buffer', () => {
  const h = harness();
  assert.equal(h.cover.dataset.motion, 'assembling');
  assert.equal(h.frames.size, 1);
  assert.equal(h.canvas.width, 1500);
  h.tick(900);
  assert.ok(h.calls.painted > 0);
  assert.equal(h.frames.size, 1);
  h.tick(100 + ENTRANCE_DURATION);
  assert.equal(h.cover.dataset.motion, 'settled');
  assert.equal(h.frames.size, 0);
  assert.equal(h.canvas.width, 1);
  assert.equal(h.canvas.height, 1);
  const requestCount = h.calls.requested;
  h.document.dispatch('visibilitychange');
  h.preference.dispatch('change');
  h.window.dispatch('resize');
  assert.equal(h.calls.requested, requestCount);
});

for (const [label, options] of [
  ['reduced-motion preference', { reduced: true }],
  ['already hidden tab', { hidden: true }],
  ['already hidden cover', { coverHidden: true }],
  ['already entered system', { closed: true }],
  ['unavailable Canvas 2D context', { noContext: true }],
  ['failed font draw', { fontFailure: true }],
  ['failed font style', { styleFailure: true }],
  ['failed pixel read', { pixelFailure: true }],
  ['unavailable SVG geometry', { geometryFailure: true }],
  ['missing decorative canvas element', { missingCanvas: true }],
]) {
  test(`${label} safely presents the static cover without an animation loop`, () => {
    const h = harness(options);
    assert.equal(h.cover.dataset.motion, 'settled');
    assert.equal(h.frames.size, 0);
    assert.equal(h.calls.storage, 0);
    assert.equal(h.signatureText.textContent, '01 / 07');
  });
}

test('missing text-stamp context or SVG transform matrices does not prevent graceful completion', () => {
  for (const options of [{ noStampContext: true }, { noMatrix: true }, { noStampContext: true, noMatrix: true }]) {
    const h = harness(options);
    h.tick(900);
    h.tick(100 + ENTRANCE_DURATION);
    assert.equal(h.cover.dataset.motion, 'settled');
    assert.equal(h.frames.size, 0);
  }
});

for (const [label, cancel] of [
  ['entering the system via body class', h => { h.body.classList.open = false; h.mutate(h.body); }],
  ['hiding the cover', h => { h.cover.hidden = true; h.mutate(h.cover); }],
  ['hiding the browser tab', h => { h.document.hidden = true; h.document.dispatch('visibilitychange'); }],
  ['resizing', h => h.window.dispatch('resize')],
  ['leaving the page', h => h.window.dispatch('pagehide')],
  ['keyboard interaction', h => h.cover.dispatch('keydown')],
  ['enabling reduced motion', h => { h.preference.matches = true; h.preference.dispatch('change'); }],
]) {
  test(`${label} cancels active frames without restarting the entrance`, () => {
    const h = harness();
    h.tick(600);
    cancel(h);
    assert.equal(h.cover.dataset.motion, 'settled');
    assert.equal(h.frames.size, 0);
    const count = h.calls.requested;
    h.document.hidden = false;
    h.document.dispatch('visibilitychange');
    h.preference.matches = false;
    h.preference.dispatch('change');
    h.body.classList.open = true;
    h.mutate(h.body);
    h.tick(1000);
    assert.equal(h.calls.requested, count);
    assert.equal(h.calls.storage, 0);
  });
}

test('guide link clicks and key presses do not accidentally enter the system', () => {
  const h = harness();
  for (const type of ['click', 'keydown']) {
    let stopped = false;
    h.tools.dispatch(type, { stopPropagation() { stopped = true; } });
    assert.ok(stopped);
  }
});

test('corner signature follows all seven routes without touching experiment storage or network', () => {
  const h = harness();
  for (const [index, page] of pages.entries()) {
    h.location.hash = `#${page}`;
    h.window.dispatch('hashchange');
    assert.equal(h.signatureText.textContent, `0${index + 1} / 07`);
  }
  h.location.hash = '#unknown';
  h.window.dispatch('popstate');
  assert.equal(h.signatureText.textContent, '01 / 07');
  h.mutate(h.content);
  assert.equal(h.calls.storage, 0);
  assert.doesNotMatch(source, /\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest)\b/);
});

test('cover markup uses complete SVG ellipses and contains no pause control or dashed trace', () => {
  const cover = html.split('<section class="cover"')[1].split('<div class="app">')[0];
  assert.doesNotMatch(cover, /cover-motion-toggle|暂停动效|播放动效|stroke-dash|cover-trace/);
  const ellipses = [...cover.matchAll(/<ellipse\b[^>]*>/g)].map(match => match[0]);
  assert.equal(ellipses.length, 2);
  for (const ellipse of ellipses) {
    assert.match(ellipse, /cx="300" cy="300" rx="218" ry="112"/);
    assert.match(ellipse, /class="mirror-ellipse /);
  }
  assert.doesNotMatch(css, /stroke-dash|\binfinite\b|cover-motion-toggle/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css, /animation:none!important/);
});

test('all seven business views and the renamed system homepage title remain present', () => {
  const ids = [...html.matchAll(/<section class="view(?: active)?" id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids, pages);
  assert.match(html, /<div class="home-hero">[^]*?<h1>青境 SocialSim——青年多智能体社会计算平台<\/h1>/);
  assert.equal([...html.matchAll(/<button(?: class="active")? data-view="/g)].length, 7);
  assert.match(html, /src="brand-motion\.js[^\"]*"/);
});
