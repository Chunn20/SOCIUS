/* Public, client-only demo session. This is deliberately not an auth boundary. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document) return;
  root.QingxinjingDemoSession = api;
  if (root.document.documentElement.hasAttribute('data-login-page')) return;

  function currentSession() {
    // Accessing the storage property itself can fail in restricted browsers.
    try { return api.readSession(root.sessionStorage); }
    catch (_) { return null; }
  }
  var session = currentSession();
  function redirectToLogin() {
    root.document.documentElement.hidden = true;
    root.location.replace(api.loginURL(root.location.href));
  }
  if (!session) {
    redirectToLogin();
    return;
  }

  function checkSession() {
    session = currentSession();
    if (!session) redirectToLogin();
    return session;
  }
  root.addEventListener('pageshow', checkSession);
  root.document.addEventListener('visibilitychange', function () {
    if (root.document.visibilityState === 'visible') checkSession();
  });

  function addSessionBar() {
    if (!checkSession() || root.document.querySelector('.session-bar')) return;
    var host = root.document.querySelector('.topbar .tools, .topbar, .main');
    if (!host) return;
    var bar = root.document.createElement('div');
    bar.className = 'session-bar';
    bar.setAttribute('aria-label', '本次演示会话');
    var summary = root.document.createElement('div');
    summary.className = 'session-summary';
    var demo = root.document.createElement('span');
    demo.className = 'session-demo-label';
    demo.textContent = '演示账号';
    var account = root.document.createElement('span');
    account.textContent = session.account;
    var role = root.document.createElement('span');
    role.className = 'session-role';
    role.textContent = api.ROLES[session.role];
    summary.append(demo, account, role);
    var logout = root.document.createElement('button');
    logout.type = 'button';
    logout.className = 'session-logout';
    logout.textContent = '退出演示';
    logout.addEventListener('click', function () {
      var event = new root.CustomEvent('qingxinjing:before-logout', { cancelable: true, detail: { session: session } });
      if (!root.dispatchEvent(event)) return;
      try {
        root.sessionStorage.removeItem(api.SESSION_KEY);
      } catch (_) {
        logout.textContent = '退出失败，请重试';
        return;
      }
      root.dispatchEvent(new root.CustomEvent('qingxinjing:session-changed', { detail: { session: null } }));
      redirectToLogin();
    });
    bar.append(summary, logout);
    if (host.classList.contains('main')) host.prepend(bar);
    else host.append(bar);
  }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', addSessionBar, { once: true });
  else addSessionBar();
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var SESSION_KEY = 'qingxinjing.demo-session.v1';
  var SESSION_MS = 12 * 60 * 60 * 1000;
  var ACCOUNT = 'demo';
  var PASSWORD = 'Qingxin2026!';
  var ROLES = Object.freeze({ researcher: '研究者', regulator: '监管者', scientist: '科学家', practitioner: '治理实践者', student: '学生' });
  function isRole(role) { return typeof role === 'string' && Object.prototype.hasOwnProperty.call(ROLES, role); }
  function validateLogin(account, password, role) {
    var errors = {};
    if (typeof account !== 'string' || !account.trim()) errors.account = '请输入演示账号。';
    if (typeof password !== 'string' || !password) errors.password = '请输入演示密码。';
    if (!isRole(role)) errors.role = '请选择您的专业身份。';
    if (!errors.account && !errors.password && (account.trim() !== ACCOUNT || password !== PASSWORD)) errors.password = '账号或密码不正确，请使用下方演示账号。';
    return { valid: Object.keys(errors).length === 0, errors: errors };
  }
  function createSession(role, now) {
    if (now === undefined) now = Date.now();
    if (!isRole(role)) throw new TypeError('Unknown demo identity');
    if (!Number.isSafeInteger(now) || now < 0) throw new TypeError('Invalid session timestamp');
    return { version: 1, mode: 'demo', account: ACCOUNT, role: role, createdAt: now, expiresAt: now + SESSION_MS };
  }
  function isValidSession(session, now) {
    if (now === undefined) now = Date.now();
    if (!session || typeof session !== 'object' || Array.isArray(session)) return false;
    if (!Number.isSafeInteger(now) || now < 0) return false;
    return session.version === 1 && session.mode === 'demo' && session.account === ACCOUNT && isRole(session.role) &&
      Number.isSafeInteger(session.createdAt) && session.createdAt >= 0 && session.createdAt <= now &&
      Number.isSafeInteger(session.expiresAt) && session.expiresAt === session.createdAt + SESSION_MS && session.expiresAt > now;
  }
  function readSession(storage, now) {
    try {
      var parsed = JSON.parse(storage.getItem(SESSION_KEY));
      return isValidSession(parsed, now) ? parsed : null;
    } catch (_) { return null; }
  }
  function safeRedirect(candidate, currentHref) {
    var fallback = 'workspace.html';
    if (typeof candidate !== 'string' || !candidate || candidate.length > 4096) return fallback;
    // Accept local route/query/hash forms, then constrain the canonical path.
    // Reject network-path references, schemes, backslashes and control characters.
    if (/^[\s]*[a-z][a-z\d+.-]*:/i.test(candidate) || /^[\s]*\/\//.test(candidate) || /[\\\u0000-\u0020\u007f]/.test(candidate)) return fallback;
    try {
      var current = new URL(currentHref);
      var directory = new URL('./', current);
      var target = new URL(candidate, new URL('workspace.html', directory));
      var localRoutes = [directory.pathname, directory.pathname + 'index.html', directory.pathname + 'workspace.html'];
      if (target.origin !== current.origin || !localRoutes.includes(target.pathname)) return fallback;
      return 'workspace.html' + target.search + target.hash;
    } catch (_) { return fallback; }
  }
  function loginURL(currentHref) {
    try {
      var current = new URL(currentHref);
      var target = safeRedirect('workspace.html' + current.search + current.hash, currentHref);
      var login = new URL('login.html', current);
      login.searchParams.set('next', target);
      return login.href;
    } catch (_) { return 'login.html'; }
  }
  return Object.freeze({ SESSION_KEY: SESSION_KEY, SESSION_MS: SESSION_MS, ACCOUNT: ACCOUNT, PASSWORD: PASSWORD, ROLES: ROLES, validateLogin: validateLogin, createSession: createSession, isValidSession: isValidSession, readSession: readSession, safeRedirect: safeRedirect, loginURL: loginURL });
});
