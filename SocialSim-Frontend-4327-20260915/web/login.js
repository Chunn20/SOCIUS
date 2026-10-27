(function () {
  'use strict';
  var api = window.QingxinjingDemoSession;
  var form = document.getElementById('login-form');
  if (!api || !form) return;
  var account = document.getElementById('login-account');
  var password = document.getElementById('login-password');
  var feedback = document.getElementById('login-feedback');
  var submit = document.getElementById('login-submit');
  var toggle = document.getElementById('toggle-password');
  var radios = Array.from(form.querySelectorAll('input[name="role"]'));

  function showFeedback(message) {
    feedback.textContent = message;
    feedback.hidden = false;
    feedback.focus();
  }
  function fieldError(field, message) {
    var error = document.getElementById(field + '-error');
    error.textContent = message || '';
    error.hidden = !message;
    var controls = field === 'role' ? radios : [field === 'account' ? account : password];
    controls.forEach(function (control) {
      if (message) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    });
  }
  function clearFeedback() {
    feedback.hidden = true;
    feedback.textContent = '';
  }
  form.addEventListener('input', function (event) {
    clearFeedback();
    if (event.target.name) fieldError(event.target.name, '');
  });
  toggle.addEventListener('click', function () {
    var visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? '隐藏' : '显示';
    toggle.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
    toggle.setAttribute('aria-pressed', String(visible));
  });
  document.getElementById('fill-demo').addEventListener('click', function () {
    account.value = api.ACCOUNT;
    password.value = api.PASSWORD;
    fieldError('account', '');
    fieldError('password', '');
    clearFeedback();
    var chosen = radios.find(function (radio) { return radio.checked; });
    (chosen || radios[0]).focus();
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearFeedback();
    var chosen = radios.find(function (radio) { return radio.checked; });
    var role = chosen ? chosen.value : '';
    var result = api.validateLogin(account.value, password.value, role);
    ['account', 'password', 'role'].forEach(function (field) { fieldError(field, result.errors[field]); });
    if (!result.valid) {
      var first = result.errors.account ? account : result.errors.password ? password : radios[0];
      showFeedback('请检查标注的项目后再进入。');
      first.focus();
      return;
    }
    var session = api.createSession(role);
    try {
      window.sessionStorage.setItem(api.SESSION_KEY, JSON.stringify(session));
      if (!api.readSession(window.sessionStorage)) throw new Error('Session unavailable');
    } catch (_) {
      showFeedback('浏览器暂时无法保存本次会话。请允许此站点使用会话存储后重试。');
      return;
    }
    password.value = '';
    submit.disabled = true;
    submit.firstElementChild.textContent = '正在进入…';
    window.dispatchEvent(new CustomEvent('qingxinjing:session-changed', { detail: { session: session } }));
    var next = new URLSearchParams(window.location.search).get('next');
    window.location.replace(api.safeRedirect(next, window.location.href));
  });
})();
