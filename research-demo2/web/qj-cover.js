import { initField } from './qj-field.js';

// Decorative animation only: no data, storage, or research-model access.
const cover = document.querySelector('#cover.qj-cover');
if (cover) {
  const destroyField = initField(cover.querySelector('#qj-field'));
  cover.dataset.fieldReady = 'true';
  const observer = new MutationObserver(() => {
    if (cover.hidden || !document.body.classList.contains('cover-open')) {
      document.title = cover.dataset.originalTitle;
      destroyField();
      observer.disconnect();
    }
  });
  observer.observe(cover, { attributes: true, attributeFilter: ['hidden', 'style'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // Deep links intentionally skip the cover in the original application's flow.
  if (cover.hidden || !document.body.classList.contains('cover-open')) {
    document.title = cover.dataset.originalTitle;
    destroyField();
    observer.disconnect();
  }
  window.addEventListener('pagehide', () => { destroyField(); observer.disconnect(); }, { once: true });
}
