/* Metrobrowser — перевод страницы в реальном времени.
   Скрипт вставляется в открытую страницу (webview.executeJavaScript).
   Повторный вызов возвращает оригинал. Перевод идёт через translate.googleapis.com,
   который отдаёт CORS-заголовки, поэтому работает прямо из страницы. */

window.MB_TRANSLATE_JS = String.raw`(function () {
  if (window.__mbTranslate) {
    var inst = window.__mbTranslate;
    inst.set(!inst.on);
    return inst.on ? 'on' : 'off';
  }

  var TARGET = 'ru';
  var cache = new Map();
  var originals = new Map();
  var state = { on: false };
  var observer = null;
  var pending = 0;
  var scheduled = 0;

  function endpoint(text) {
    return 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + TARGET +
      '&dt=t&q=' + encodeURIComponent(text);
  }

  function translate(text) {
    if (cache.has(text)) return Promise.resolve(cache.get(text));
    return fetch(endpoint(text)).then(function (response) {
      if (!response.ok) throw new Error('http ' + response.status);
      return response.json();
    }).then(function (data) {
      var out = '';
      var parts = (data && data[0]) || [];
      for (var i = 0; i < parts.length; i += 1) if (parts[i] && parts[i][0]) out += parts[i][0];
      cache.set(text, out);
      return out;
    }).catch(function () { return null; });
  }

  function translatable(node) {
    if (!node.nodeValue) return false;
    var text = node.nodeValue.trim();
    if (text.length < 2 || !/[a-zA-Z\u0400-\u04FF\u00C0-\u024F]/.test(text)) return false;
    var parent = node.parentElement;
    if (!parent) return false;
    var tag = parent.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'CODE') return false;
    if (parent.closest && parent.closest('[contenteditable="true"]')) return false;
    return true;
  }

  function nodes() {
    var list = [];
    var walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode()) && list.length < 900) {
      if (translatable(node)) list.push(node);
    }
    return list;
  }

  function apply(node) {
    if (!node || !node.nodeValue) return;
    var text = node.nodeValue;
    var trimmed = text.trim();
    if (!trimmed || trimmed.length < 2) return;
    if (originals.has(node)) return;
    pending += 1;
    translate(trimmed).then(function (out) {
      pending -= 1;
      if (!out || !state.on || !node.nodeValue) return;
      if (!originals.has(node)) originals.set(node, node.nodeValue);
      node.nodeValue = text.replace(trimmed, function () { return out; });
    });
  }

  function pass() {
    if (!state.on) return;
    var list = nodes();
    for (var i = 0; i < list.length; i += 1) apply(list[i]);
  }

  function nativeTexts() {
    var hint = document.querySelector('[data-mb-translated]');
    if (!hint) {
      hint = document.createElement('div');
      hint.setAttribute('data-mb-translated', '1');
      hint.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483647;' +
        'font:600 11px/1.4 system-ui,sans-serif;padding:7px 12px;border-radius:999px;color:#14161b;' +
        'background:rgba(255,255,255,.92);box-shadow:0 8px 24px rgba(0,0,0,.24);pointer-events:none;' +
        'transition:opacity .3s ease;';
      hint.textContent = 'Metrobrowser · перевод на русский';
      document.documentElement.appendChild(hint);
      setTimeout(function () { hint.style.opacity = '0'; }, 2600);
      setTimeout(function () { hint.remove(); }, 3400);
    }
  }

  function set(on) {
    state.on = on;
    if (on) {
      nativeTexts();
      pass();
      if (!observer && window.MutationObserver) {
        observer = new MutationObserver(function () {
          if (scheduled) return;
          scheduled = window.setTimeout(function () {
            scheduled = 0;
            if (state.on) pass();
          }, 600);
        });
        observer.observe(document.documentElement, { childList: true, subtree: true, characterData: false });
      }
    } else {
      if (observer) { observer.disconnect(); observer = null; }
      originals.forEach(function (value, node) {
        try { node.nodeValue = value; } catch (error) { /* узел удалён */ }
      });
      originals.clear();
      var hint = document.querySelector('[data-mb-translated]');
      if (hint) hint.remove();
    }
  }

  window.__mbTranslate = { on: false, set: set };
  Object.defineProperty(window.__mbTranslate, 'on', { get: function () { return state.on; } });
  set(true);
  return 'on';
})();`;
