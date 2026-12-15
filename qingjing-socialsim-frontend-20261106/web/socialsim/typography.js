/* Keep SVG labels at readable screen sizes when their viewBox scales. */
(() => {
  const tracked = new Set();
  const sizeLabels = svg => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const scale = Math.hypot(matrix.a, matrix.b);
    if (!Number.isFinite(scale) || scale <= 0) return;
    const isNetwork = svg.classList.contains('sp-network');
    svg.querySelectorAll(isNetwork ? 'text' : '.axis').forEach(label => {
      const pixels = isNetwork && !label.classList.contains('sp-node-caption') ? 14 : 12;
      label.style.fontSize = `${(pixels / scale).toFixed(3)}px`;
    });
  };
  const resize = new ResizeObserver(entries => entries.forEach(entry => sizeLabels(entry.target)));
  const discover = () => {
    for (const svg of tracked) {
      if (!svg.isConnected) { resize.unobserve(svg); tracked.delete(svg); }
    }
    document.querySelectorAll('.socialsim-workspace :is(.line-chart,.sp-network)').forEach(svg => {
      if (!tracked.has(svg)) { tracked.add(svg); resize.observe(svg); }
      sizeLabels(svg);
    });
  };
  new MutationObserver(discover).observe(document.body, {childList:true, subtree:true});
  discover();
})();
