import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import api from './login-gate.js';

const now = 1_789_377_600_000;
const here = 'http://127.0.0.1:4326/login.html';

test('all listed identities can enter with demo credentials', () => {
  for (const role of Object.keys(api.ROLES)) {
    assert.equal(api.validateLogin('demo', 'Qingxin2026!', role).valid, true);
  }
  assert.equal(api.validateLogin(' demo ', 'Qingxin2026!', 'scientist').valid, true);
});

test('account, password and a known professional identity are required', () => {
  assert.deepEqual(Object.keys(api.validateLogin('', '', '').errors), ['account', 'password', 'role']);
  for (const role of ['admin', '__proto__', 'constructor', null, undefined]) {
    assert.equal(api.validateLogin('demo', 'Qingxin2026!', role).valid, false);
  }
  for (const [account, password] of [['DEMO', 'Qingxin2026!'], ['demo', 'wrong'], ['demo', 'Qingxin2026! '], ['other', 'Qingxin2026!']]) {
    assert.equal(api.validateLogin(account, password, 'researcher').valid, false);
  }
});

test('session is explicitly demo, contains no password and expires after 12 hours', () => {
  const session = api.createSession('regulator', now);
  assert.equal(session.mode, 'demo');
  assert.equal(session.account, 'demo');
  assert.equal(JSON.stringify(session).includes('Qingxin2026!'), false);
  assert.equal(Object.hasOwn(session, 'password'), false);
  assert.equal(api.isValidSession(session, now), true);
  assert.equal(api.isValidSession(session, now + api.SESSION_MS - 1), true);
  assert.equal(api.isValidSession(session, now + api.SESSION_MS), false);
  assert.equal(api.isValidSession(session, now - 1), false);
});

test('session rejects malformed values, invalid roles, accounts and altered expiry', () => {
  const session = api.createSession('scientist', now);
  for (const value of [null, [], 'demo', {}, { ...session, mode: 'real' }, { ...session, role: 'admin' }, { ...session, account: 'root' }, { ...session, version: 2 }, { ...session, createdAt: 'today' }, { ...session, expiresAt: now + api.SESSION_MS * 2 }]) {
    assert.equal(api.isValidSession(value, now), false);
  }
  assert.throws(() => api.createSession('admin', now), TypeError);
  assert.throws(() => api.createSession('student', NaN), TypeError);
});

test('storage failures and corrupt JSON produce no session', () => {
  assert.equal(api.readSession({ getItem() { throw new Error('blocked'); } }, now), null);
  assert.equal(api.readSession({ getItem() { return '{bad json'; } }, now), null);
  assert.equal(api.readSession({ getItem() { return null; } }, now), null);
  const session = api.createSession('student', now);
  assert.deepEqual(api.readSession({ getItem() { return JSON.stringify(session); } }, now), session);
});

test('safe redirect preserves only the local entry path, query and hash', () => {
  for (const [input, output] of [
    ['index.html', 'index.html'],
    ['index.html?case=one#config', 'index.html?case=one#config'],
    ['/', 'index.html'],
    ['/?case=one#run', 'index.html?case=one#run'],
    ['./index.html#results', 'index.html#results'],
    ['#compare', 'index.html#compare'],
    ['?case=%E7%A0%94%E7%A9%B6#agents', 'index.html?case=%E7%A0%94%E7%A9%B6#agents']
  ]) assert.equal(api.safeRedirect(input, here), output);
  assert.equal(api.safeRedirect('/preview/index.html?x=1#home', 'https://example.test/preview/login.html'), 'index.html?x=1#home');
  assert.equal(api.safeRedirect('/index.html?x=1', 'https://example.test/preview/login.html'), 'index.html');
});

test('safe redirect blocks external URLs, scripts, traversal and non-entry pages', () => {
  for (const input of [
    'https://evil.test/#run', 'http://127.0.0.1:4326/index.html#run', '//evil.test', '\\evil.test',
    'javascript:alert(1)', 'data:text/html,hello', ' \t//evil.test', 'index.html\n#run',
    'login.html?next=//evil.test', 'guide.html', '../outside.html', '/api/status',
    '%2F%2Fevil.test', 'index.html%2F..%2Foutside', '', null, 'x'.repeat(4097)
  ]) assert.equal(api.safeRedirect(input, here), 'index.html', String(input));
});

test('gate login URL carries local hash/query as encoded next parameter', () => {
  const url = new URL(api.loginURL('http://127.0.0.1:4326/index.html?case=study#config'));
  assert.equal(url.pathname, '/login.html');
  assert.equal(url.hash, '');
  assert.equal(url.searchParams.get('next'), 'index.html?case=study#config');
  const nested = new URL(api.loginURL('https://example.test/preview/?case=1#run'));
  assert.equal(nested.pathname, '/preview/login.html');
  assert.equal(nested.searchParams.get('next'), 'index.html?case=1#run');
});

test('the classic gate hides the cover and redirects a missing or inaccessible session', () => {
  const source = readFileSync(new URL('./login-gate.js', import.meta.url), 'utf8');
  for (const blocked of [false, true]) {
    let redirected;
    const window = {
      document: { documentElement: { hidden: false, hasAttribute() { return false; } } },
      location: { href: 'http://127.0.0.1:4326/?case=one#run', replace(url) { redirected = url; } },
      get sessionStorage() {
        if (blocked) throw new Error('Storage is blocked');
        return { getItem() { return null; } };
      }
    };
    vm.runInNewContext(source, { window, URL });
    assert.equal(window.document.documentElement.hidden, true);
    assert.equal(new URL(redirected).searchParams.get('next'), 'index.html?case=one#run');
  }
});

test('the login page can load the shared classic API without starting a redirect loop', () => {
  const source = readFileSync(new URL('./login-gate.js', import.meta.url), 'utf8');
  const window = { document: { documentElement: { hasAttribute(name) { return name === 'data-login-page'; } } } };
  vm.runInNewContext(source, { window, URL });
  assert.equal(window.QingxinjingDemoSession.ACCOUNT, 'demo');
});
