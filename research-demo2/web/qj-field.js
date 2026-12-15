/**
 * Qingjing cover — decorative, synthetic light field (not a data visualisation).
 * Isolated from the application's agents, records, storage and simulation state.
 */
export function initField(canvas) {
  if (!canvas?.getContext) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, height = 0, frame = 0, lastFrame = -Infinity;
  let elapsed = 0, previousTime = null, disposed = false, visible = true;
  let dots = [], specks = [];
  const palette = [[144, 199, 181], [195, 222, 207], [109, 163, 150], [226, 233, 217]];
  const rings = [
    { scale: 1.02, thickness: .11, tilt: -.12, offsetX: -.025, offsetY: .02, alpha: 1 },
    { scale: .77, thickness: .14, tilt: .2, offsetX: .07, offsetY: -.04, alpha: .8 },
    { scale: .52, thickness: .16, tilt: -.28, offsetX: -.1, offsetY: .1, alpha: .68 },
  ];

  // Seeded positions avoid visual jumps between renders; no participant data used.
  function randomFactory(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function makePoints() {
    const random = randomFactory(163326);
    const count = width < 600 ? 1800 : width < 1100 ? 3200 : 4600;
    dots = Array.from({ length: count }, (_, i) => {
      const band = i % rings.length;
      const theta = random() * Math.PI * 2;
      const phi = random() * Math.PI * 2;
      return {
        band, theta, phi,
        size: .46 + random() ** 4 * 1.16,
        alpha: .25 + random() * .7,
        colour: Math.floor(random() * palette.length),
        drift: random() * 6.283,
        depth: .65 + random() * .35,
      };
    });
    specks = Array.from({ length: width < 600 ? 10 : 24 }, () => ({
      x: random(), y: .58 + random() * .42,
      radius: .3 + random() * .55, alpha: .06 + random() * .15,
      phase: random() * 6.283,
    }));
  }

  function project(theta, phi, ring, time, depth = 1) {
    const turn = time * .007;
    const t = theta + turn;
    const radius = ring.scale + ring.thickness * Math.cos(phi);
    const x = Math.cos(t) * radius;
    const y = Math.sin(t) * radius;
    const z = Math.sin(phi) * ring.thickness;
    const tilt = ring.tilt + Math.sin(time * .075) * .014;
    const breath = 1 + Math.sin(time * .11 + ring.scale) * .009;
    const wave = Math.sin(t * 2 + ring.scale * 1.7 + time * .055) * .052;
    const scaleX = width * (width < 600 ? .66 : .515);
    const scaleY = Math.min(height * .27, width * .4);
    return {
      x: width * .5 + ((x * Math.cos(tilt) - y * Math.sin(tilt)) * breath + ring.offsetX) * scaleX,
      y: height * .75 + ((y * .69 + z * 1.6 + wave) * breath + x * tilt + ring.offsetY) * scaleY,
      light: (.47 + .53 * (Math.sin(t) + 1) / 2) * depth,
    };
  }

  function draw(time) {
    if (!width || !height || disposed) return;
    ctx.clearRect(0, 0, width, height);

    // A soft, low luminance bloom sits beneath, never behind the main headline.
    const bloom = ctx.createRadialGradient(width * .5, height * .76, 0, width * .5, height * .76, width * .51);
    bloom.addColorStop(0, 'rgba(82, 126, 111, .06)');
    bloom.addColorStop(.56, 'rgba(64, 112, 99, .045)');
    bloom.addColorStop(1, 'rgba(50, 88, 76, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, height * .53, width, height * .47);

    // Continuous hairline fibres, rather than disconnected, jagged orbit strokes.
    for (const ring of rings) {
      for (let strand = 0; strand < 11; strand++) {
        const phi = strand / 11 * Math.PI * 2;
        ctx.beginPath();
        for (let step = 0; step <= 180; step++) {
          const p = project(step / 180 * Math.PI * 2, phi, ring, time);
          if (step === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        // Many closely spaced translucent fibres define the whole volume,
        // without reducing the form to a few bright orbital outlines.
        const fibreAlpha = (.065 + Math.abs(Math.sin(phi)) * .026) * ring.alpha;
        const fibre = ctx.createLinearGradient(0, height * .49, 0, height * .96);
        fibre.addColorStop(0, 'rgba(151, 197, 179, 0)');
        fibre.addColorStop(.19, `rgba(151, 197, 179, ${fibreAlpha * .75})`);
        fibre.addColorStop(.57, `rgba(181, 213, 196, ${fibreAlpha})`);
        fibre.addColorStop(1, `rgba(151, 197, 179, ${fibreAlpha * .65})`);
        ctx.strokeStyle = fibre;
        ctx.lineWidth = .65;
        ctx.stroke();
      }
    }

    for (const dot of dots) {
      const ring = rings[dot.band];
      const p = project(dot.theta, dot.phi + Math.sin(time * .04 + dot.drift) * .035, ring, time, dot.depth);
      if (p.x < -3 || p.x > width + 3 || p.y < 0 || p.y > height + 3) continue;
      const col = palette[dot.colour];
      const upperFade = Math.max(0, Math.min(1, (p.y / height - .5) / .11));
      const alpha = Math.min(.94, dot.alpha * p.light * ring.alpha * upperFade * 1.38);
      ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, dot.size, 0, Math.PI * 2);
      ctx.fill();
      if (dot.size > 1.39) {
        ctx.fillStyle = `rgba(192, 220, 205, ${(alpha * .12).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, dot.size * 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const speck of specks) {
      const drift = Math.sin(time * .08 + speck.phase);
      ctx.fillStyle = `rgba(175, 211, 195, ${speck.alpha})`;
      ctx.beginPath();
      ctx.arc(speck.x * width + drift * 2, speck.y * height + drift * 1.6, speck.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(now) {
    frame = 0;
    if (disposed || motion.matches || document.hidden || !visible) return;
    if (now - lastFrame >= 1000 / 30) {
      if (previousTime !== null) elapsed += Math.min((now - previousTime) / 1000, .1);
      previousTime = now;
      lastFrame = now;
      draw(elapsed);
    }
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previousTime = null;
    lastFrame = -Infinity;
    if (disposed || document.hidden || !visible) return;
    draw(elapsed);
    if (!motion.matches) frame = requestAnimationFrame(tick);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = rect.width;
    const nextHeight = rect.height;
    if (!nextWidth || !nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, width < 600 ? 1.5 : 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    makePoints();
    draw(elapsed);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const intersectionObserver = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    syncMotion();
  }, { threshold: 0 });
  intersectionObserver.observe(canvas);
  document.addEventListener('visibilitychange', syncMotion);
  motion.addEventListener('change', syncMotion);
  resize();
  syncMotion();

  return function destroy() {
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    motion.removeEventListener('change', syncMotion);
    document.removeEventListener('visibilitychange', syncMotion);
    ctx.clearRect(0, 0, width, height);
  };
}
