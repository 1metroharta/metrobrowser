/* Metrobrowser — перевод страницы в реальном времени.
   Скрипт вставляется в открытую страницу (webview.executeJavaScript).
   Повторный вызов возвращает оригинал. Перевод идёт через translate.googleapis.com,
   который отдаёт CORS-заголовки, поэтому работает прямо из страницы.

   Здесь два скрипта:
   • MB_DETECT_JS — определяет язык страницы, чтобы кнопка перевода появлялась
     только на иностранных сайтах;
   • MB_TRANSLATE_JS — сам перевод: очередь запросов, кэш, атрибуты
     (placeholder, title, alt) и аккуратный возврат к оригиналу. */

window.MB_DETECT_JS = String.raw`(function () {
  var lang = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
  if (lang && /^[a-z]{2}$/.test(lang)) return lang;
  var meta = document.querySelector('meta[http-equiv="content-language"]');
  if (meta) {
    var content = (meta.getAttribute('content') || '').slice(0, 2).toLowerCase();
    if (/^[a-z]{2}$/.test(content)) return content;
  }
  var sample = (document.body ? document.body.innerText : '').slice(0, 1600);
  var cyr = (sample.match(/[\u0400-\u04FF]/g) || []).length;
  var lat = (sample.match(/[A-Za-z]/g) || []).length;
  if (!cyr && !lat) return '';
  return cyr >= lat * 0.5 ? 'ru' : 'en';
})();`;

window.MB_TRANSLATE_JS = String.raw`(function () {
  if (window.__mbTranslate) {
    var inst = window.__mbTranslate;
    inst.set(!inst.on);
    return inst.on ? 'on' : 'off';
  }

  var TARGET = 'ru';
  var cache = new Map();
  var originals = new Map();
  var attrOriginals = [];
  var state = { on: false };
  var observer = null;
  var scheduled = 0;
  var queue = [];
  var running = 0;
  var LIMIT = 4;

  function endpoint(text) {
    return 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + TARGET +
      '&dt=t&q=' + encodeURIComponent(text);
  }

  function fetchText(text, attempt) {
    return fetch(endpoint(text), { credentials: 'omit' }).then(function (response) {
      if (!response.ok) throw new Error('http ' + response.status);
      return response.json();
    }).then(function (data) {
      var out = '';
      var parts = (data && data[0]) || [];
      for (var i = 0; i < parts.length; i += 1) if (parts[i] && parts[i][0]) out += parts[i][0];
      if (!out) throw new Error('empty');
      return out;
    }).catch(function () {
      if (!attempt) return fetchText(text, 1);
      return null;
    });
  }

  function translate(text) {
    if (cache.has(text)) return Promise.resolve(cache.get(text));
    return new Promise(function (resolve) {
      queue.push({ text: text, resolve: resolve });
      pump();
    });
  }

  function pump() {
    while (running < LIMIT && queue.length) {
      var job = queue.shift();
      running += 1;
      fetchText(job.text, 0).then(function (out) {
        running -= 1;
        if (out) cache.set(job.text, out);
        job.resolve(out);
        pump();
      }).catch(function () {
        running -= 1;
        job.resolve(null);
        pump();
      });
    }
  }

  function looksTranslatable(text) {
    if (!text) return false;
    var value = text.trim();
    if (value.length < 2) return false;
    if (!/[A-Za-z\u00C0-\u024F\u0400-\u04FF]/.test(value)) return false;
    var cyr = (value.match(/[\u0400-\u04FF]/g) || []).length;
    var lat = (value.match(/[A-Za-z]/g) || []).length;
    if (cyr > 0 && cyr >= lat) return false;
    return true;
  }

  function translatable(node) {
    if (!node.nodeValue || !looksTranslatable(node.nodeValue)) return false;
    var parent = node.parentElement;
    if (!parent) return false;
    var tag = parent.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'PRE') return false;
    if (parent.closest && parent.closest('[contenteditable="true"], .notranslate')) return false;
    return true;
  }

  function nodes() {
    var list = [];
    var root = document.body || document.documentElement;
    if (!root) return list;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode()) && list.length < 700) {
      if (translatable(node)) list.push(node);
    }
    return list;
  }

  function apply(node) {
    var text = node.nodeValue;
    var trimmed = text.trim();
    if (!trimmed || originals.has(node)) return;
    translate(trimmed).then(function (out) {
      if (!out || !state.on || !node.nodeValue) return;
      if (originals.has(node)) return;
      originals.set(node, node.nodeValue);
      node.nodeValue = text.replace(trimmed, function () { return out; });
    });
  }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function applyAttributes() {
    var elements = document.querySelectorAll('input[placeholder], textarea[placeholder], img[alt], [title], [aria-label]');
    var count = 0;
    for (var i = 0; i < elements.length && count < 120; i += 1) {
      var node = elements[i];
      for (var a = 0; a < ATTRS.length; a += 1) {
        var name = ATTRS[a];
        var value = node.getAttribute(name);
        if (!value || !looksTranslatable(value)) continue;
        attrOriginals.push({ node: node, name: name, value: value });
        bindAttribute(node, name);
        count += 1;
      }
    }
  }

  function bindAttribute(node, name) {
    var value = (node.getAttribute(name) || '').trim();
    if (!value) return;
    translate(value).then(function (out) {
      if (out && state.on) {
        try { node.setAttribute(name, out); } catch (error) { /* узел удалён */ }
      }
    });
  }

  function pass() {
    if (!state.on) return;
    var list = nodes();
    for (var i = 0; i < list.length; i += 1) apply(list[i]);
  }

  function hint() {
    var node = document.querySelector('[data-mb-translated]');
    if (node) return;
    node = document.createElement('div');
    node.setAttribute('data-mb-translated', '1');
    node.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483647;' +
      'font:600 11px/1.4 system-ui,sans-serif;padding:7px 12px;border-radius:999px;color:#14161b;' +
      'background:rgba(255,255,255,.94);box-shadow:0 8px 24px rgba(0,0,0,.24);pointer-events:none;' +
      'transition:opacity .3s ease';
    node.textContent = 'Metrobrowser · перевод на русский';
    document.documentElement.appendChild(node);
    setTimeout(function () { node.style.opacity = '0'; }, 2400);
    setTimeout(function () { node.remove(); }, 3200);
  }

  function set(on) {
    state.on = on;
    if (on) {
      hint();
      pass();
      applyAttributes();
      if (!observer && window.MutationObserver) {
        observer = new MutationObserver(function () {
          if (scheduled) return;
          scheduled = window.setTimeout(function () {
            scheduled = 0;
            if (state.on) pass();
          }, 700);
        });
        observer.observe(document.documentElement, { childList: true, subtree: true, characterData: false });
      }
    } else {
      if (observer) { observer.disconnect(); observer = null; }
      queue.length = 0;
      originals.forEach(function (value, node) {
        try { node.nodeValue = value; } catch (error) { /* узел удалён */ }
      });
      originals.clear();
      attrOriginals.forEach(function (row) {
        try { row.node.setAttribute(row.name, row.value); } catch (error) { /* узел удалён */ }
      });
      attrOriginals = [];
      var mark = document.querySelector('[data-mb-translated]');
      if (mark) mark.remove();
    }
  }

  function detect() {
    return (document.documentElement.lang || '').slice(0, 2);
  }

  window.__mbTranslate = { set: set, detect: detect };
  Object.defineProperty(window.__mbTranslate, 'on', { get: function () { return state.on; } });
  set(true);
  return 'on';
})();`;
