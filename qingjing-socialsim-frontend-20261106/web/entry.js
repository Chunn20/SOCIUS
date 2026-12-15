/* Public landing page: only explicit entry controls open the workspace. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document) return;
  if (!root.document.getElementById('cover')) return;

  function enter() {
    var session = null;
    try { session = JSON.parse(root.sessionStorage.getItem('qingxinjing.demo-session.v1')); }
    catch (_) { /* Login will explain unavailable session storage if necessary. */ }
    root.location.assign(api.entryDestination(root.location.href, session, Date.now()));
  }
  root.document.addEventListener('click', function (event) {
    if (event.defaultPrevented || !event.target || !event.target.closest) return;
    var control = event.target.closest('[data-enter-system], .cover-enter');
    if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    enter();
  });
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  function hasSession(session, now) {
    var roles = ['researcher', 'regulator', 'scientist', 'practitioner', 'student'];
    return !!session && typeof session === 'object' && !Array.isArray(session) &&
      session.version === 1 && session.mode === 'demo' && session.account === 'demo' &&
      roles.includes(session.role) && Number.isSafeInteger(now) && now >= 0 &&
      Number.isSafeInteger(session.createdAt) && session.createdAt >= 0 && session.createdAt <= now &&
      Number.isSafeInteger(session.expiresAt) && session.expiresAt === session.createdAt + 12 * 60 * 60 * 1000 &&
      session.expiresAt > now;
  }
  function entryDestination(href, session, now) {
    var current = new URL(href);
    // Public-page anchors must never be forwarded as research-workspace views.
    var views = ['#home', '#config', '#agents', '#run', '#mindset', '#compare', '#results'];
    var view = views.includes(current.hash) ? current.hash : '#home';
    var target = 'workspace.html' + current.search + view;
    if (hasSession(session, now)) return target;
    return 'login.html?next=' + encodeURIComponent(target);
  }
  return Object.freeze({ hasSession: hasSession, entryDestination: entryDestination });
});
