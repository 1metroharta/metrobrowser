/* Metrobrowser 1.2 — ядро: вкладки, группы вкладок, навигация, кэш адресов,
   перевод страниц и проверка обновлений. Всё для интерфейса — в window.MB. */

(function () {
  'use strict';

  const MB = (window.MB = window.MB || {});

  /* ── Поисковые системы ─────────────────────────────────── */

  MB.ENGINES = {
    metrosearch: {
      name: 'MetroSearch',
      build: (query, extra) =>
        `https://1metroharta.github.io/metrosearch/?q=${encodeURIComponent(query)}&tab=${extra || 'web'}&page=1`,
      home: 'https://1metroharta.github.io/metrosearch/',
    },
    duckduckgo: {
      name: 'DuckDuckGo',
      build: (query) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
      home: 'https://duckduckgo.com/',
    },
    yandex: {
      name: 'Яндекс',
      build: (query) => `https://yandex.ru/search/?text=${encodeURIComponent(query)}`,
      home: 'https://yandex.ru/',
    },
    google: {
      name: 'Google',
      build: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      home: 'https://www.google.com/',
    },
  };

  /* Часто посещаемые адреса: благодаря им «g» дополняется до google.com
     даже при первом запуске. Всё остальное берётся из кэша адресов. */
  MB.SEEDS = [
    { host: 'google.com', url: 'https://www.google.com/', title: 'Google' },
    { host: 'youtube.com', url: 'https://www.youtube.com/', title: 'YouTube' },
    { host: 'github.com', url: 'https://github.com/', title: 'GitHub' },
    { host: 'ru.wikipedia.org', url: 'https://ru.wikipedia.org/', title: 'Википедия' },
    { host: 'yandex.ru', url: 'https://yandex.ru/', title: 'Яндекс' },
    { host: 'mail.ru', url: 'https://mail.ru/', title: 'Mail.ru' },
    { host: 'vk.com', url: 'https://vk.com/', title: 'ВКонтакте' },
    { host: 'ozon.ru', url: 'https://ozon.ru/', title: 'Ozon' },
    { host: 'wildberries.ru', url: 'https://www.wildberries.ru/', title: 'Wildberries' },
    { host: 'avito.ru', url: 'https://www.avito.ru/', title: 'Авито' },
    { host: 'kinopoisk.ru', url: 'https://www.kinopoisk.ru/', title: 'Кинопоиск' },
    { host: 'dzen.ru', url: 'https://dzen.ru/', title: 'Дзен' },
    { host: 'rutube.ru', url: 'https://rutube.ru/', title: 'RUTUBE' },
    { host: 't.me', url: 'https://t.me/', title: 'Telegram' },
    { host: 'lenta.ru', url: 'https://lenta.ru/', title: 'Лента.ру' },
    { host: 'ria.ru', url: 'https://ria.ru/', title: 'РИА Новости' },
    { host: 'gosuslugi.ru', url: 'https://www.gosuslugi.ru/', title: 'Госуслуги' },
    { host: '1metroharta.github.io', url: 'https://1metroharta.github.io/metrosearch/', title: 'MetroSearch' },
  ];

  MB.IS_APP = typeof window.metrobrowser === 'object' && window.metrobrowser !== null;
  MB.HISTORY_LIMIT = 600;
  MB.HOME_TITLE = 'Главная страница';
  MB.APP_VERSION = '1.2.0';
  MB.UPDATE_REPO = '1metroharta/metrobrowser';
  MB.UPDATE_APK = 'https://github.com/1metroharta/metrobrowser/releases/download/android-v1.0.0/metrobrowser.apk';
  MB.UPDATE_SETUP = 'https://github.com/1metroharta/metrobrowser/releases/download/desktop-v1.0.0/Metrobrowser-Setup-1.2.0.exe';
  MB.UPDATE_PAGE = 'https://github.com/1metroharta/metrobrowser/releases';

  /* ── Мелочи ────────────────────────────────────────────── */

  const $ = (id) => document.getElementById(id);

  MB.esc = (value) =>
    String(value == null ? '' : value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  MB.store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(`mb:${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(`mb:${key}`, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    del(key) {
      try {
        localStorage.removeItem(`mb:${key}`);
      } catch {
        /* приватный режим */
      }
    },
  };

  MB.el = {
    tabs: $('tabs'),
    tabsOverview: $('tabsOverviewBtn'),
    tabspane: $('tabspane'),
    tabCards: $('tabCards'),
    tabCount: $('tabCount'),
    tabsNew: $('tabsNewBtn'),
    closeAllTabs: $('closeAllTabs'),
    newTab: $('mobileNewTab'),
    desktopNewTab: $('newTabBtn'),
    mobileTab: $('mobileTab'),
    mobileTabIcon: $('mobileTabIcon'),
    mobileTabCount: $('mobileTabCount'),
    mobileTitle: $('mobileTitle'),
    back: $('backBtn'),
    forward: $('forwardBtn'),
    reload: $('reloadBtn'),
    home: $('homeBtn'),
    dockBack: $('dockBack'),
    dockTabs: $('dockTabs'),
    dockTabCount: $('dockTabCount'),
    dockNew: $('dockNew'),
    omniForm: $('omniForm'),
    omni: $('omni'),
    suggest: $('suggest'),
    star: $('starBtn'),
    menu: $('menuBtn'),
    menuSheet: $('menuSheet'),
    menuPanel: $('menuPanel'),
    menuDot: $('menuDot'),
    menuView: $('menuView'),
    menuViewTitle: $('menuViewTitle'),
    menuViewBody: $('menuViewBody'),
    menuViewTools: $('menuViewTools'),
    menuBack: $('menuBack'),
    translateBtn: $('translateBtn'),
    translateSwitch: $('translateSwitch'),
    translateState: $('translateState'),
    updateState: $('updateState'),
    updateBadge: $('updateBadge'),
    updateDialog: $('updateDialog'),
    updateBody: $('updateBody'),
    aboutDialog: $('aboutDialog'),
    dockVersion: $('dockVersion'),
    zoomValue: $('zoomValue'),
    themeSeg: $('themeSeg'),
    bookmarksBar: $('bookmarksBar'),
    progress: $('progress'),
    views: $('views'),
    homeFrame: $('homeFrame'),
    homeWrap: $('homeWrap'),
    findbar: $('findbar'),
    findInput: $('findInput'),
    findCount: $('findCount'),
    findPrev: $('findPrev'),
    findNext: $('findNext'),
    findClose: $('findClose'),
    toast: $('toast'),
  };

  const el = MB.el;

  MB.settings = Object.assign(
    { theme: 'system', engine: 'metrosearch', showBookmarkBar: true, saveSession: true, translate: false },
    MB.store.get('settings', {}),
  );

  MB.history = MB.store.get('history', []);
  MB.bookmarks = MB.store.get('bookmarks', []);
  MB.downloads = MB.store.get('downloads', []);
  MB.groups = Array.isArray(MB.store.get('groups', [])) ? MB.store.get('groups', []) : [];

  MB.engine = () => MB.ENGINES[MB.settings.engine] || MB.ENGINES.metrosearch;

  /* ── Тема ──────────────────────────────────────────────── */

  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  MB.darkQuery = darkQuery;

  MB.applyTheme = () => {
    const dark = MB.settings.theme === 'dark' || (MB.settings.theme === 'system' && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    el.themeSeg?.querySelectorAll('[data-theme-set]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.themeSet === MB.settings.theme);
    });
  };

  /* ── Вкладки ───────────────────────────────────────────── */

  MB.tabs = new Map();
  let activeId = null;
  let tabSeq = 0;

  MB.activeId = () => activeId;
  MB.activeTab = () => MB.tabs.get(activeId) || null;

  MB.createTab = (url, options) => {
    const opts = Object.assign({ activate: true }, options || {});
    const id = ++tabSeq;
    const tab = {
      id,
      url: '',
      title: MB.HOME_TITLE,
      favicon: '',
      loading: false,
      zoom: 1,
      view: null,
      findMatch: null,
      translated: false,
    };

    if (MB.IS_APP) {
      const view = document.createElement('webview');
      view.setAttribute('partition', 'persist:metrobrowser');
      view.setAttribute('allowpopups', 'false');
      view.setAttribute('src', 'about:blank');
      view.dataset.tabId = String(id);
      MB.bindView(tab, view);
      tab.view = view;
      el.views.append(view);
    }

    MB.tabs.set(id, tab);
    MB.ui?.renderTabs?.();
    if (opts.activate) MB.selectTab(id, { skipNavigate: !url });
    if (url) MB.navigate(url, tab);
    else if (opts.activate) MB.ui?.afterSelect?.();
    MB.saveSession();
    return tab;
  };

  MB.bindView = (tab, view) => {
    view.addEventListener('did-start-loading', () => {
      tab.loading = true;
      MB.ui?.syncTabUi?.();
    });

    view.addEventListener('did-stop-loading', () => {
      tab.loading = false;
      if (tab.url && tab.url !== 'about:blank') tab.title = view.getTitle() || tab.title;
      MB.ui?.syncTabUi?.();
      MB.ui?.renderTabs?.();
      MB.saveSession();
    });

    view.addEventListener('did-navigate', (event) => {
      /* about:blank — это возврат на встроенную главную страницу. */
      const url = event.url && event.url !== 'about:blank' ? event.url : '';
      tab.url = url;
      tab.translated = false;
      if (url) {
        tab.title = view.getTitle() || url;
        MB.rememberUrl(url, tab.title);
      } else {
        tab.title = MB.HOME_TITLE;
        tab.favicon = '';
      }
      if (tab === MB.activeTab()) {
        el.omni.value = url;
        MB.ui?.showHome?.(!url);
        MB.ui?.syncTranslateState?.();
      }
      if (url) MB.addHistory(url, tab.title);
      MB.ui?.syncNavButtons?.();
      MB.ui?.renderTabs?.();
      MB.saveSession();
    });

    view.addEventListener('did-navigate-in-page', (event) => {
      tab.url = event.url || '';
      if (tab === MB.activeTab()) el.omni.value = tab.url;
      MB.ui?.syncNavButtons?.();
      MB.saveSession();
    });

    view.addEventListener('page-title-updated', (event) => {
      if (!tab.url) return;
      tab.title = event.title || tab.title;
      if (tab === MB.activeTab()) document.title = `${tab.title} — Metrobrowser`;
      MB.rememberUrl(tab.url, tab.title);
      MB.ui?.renderTabs?.();
      MB.saveSession();
    });

    view.addEventListener('page-favicon-updated', (event) => {
      tab.favicon = (event.favicons && event.favicons[0]) || '';
      MB.ui?.renderTabs?.();
    });

    view.addEventListener('did-fail-load', (event) => {
      if (event.errorCode === -3 || !event.isMainFrame) return;
      tab.loading = false;
      MB.ui?.syncTabUi?.();
      MB.toast(`Не удалось открыть: ${event.errorDescription || 'сеть недоступна'}`);
    });

    view.addEventListener('found-in-page', (event) => {
      const result = event.result || {};
      if (el.findCount) el.findCount.textContent = result.matches ? `${result.activeMatchOrdinal}/${result.matches}` : '0';
    });

    view.addEventListener('dom-ready', () => {
      if (tab.zoom !== 1) view.setZoomFactor(tab.zoom);
    });

    view.addEventListener('new-window', (event) => {
      if (event.url) MB.createTab(event.url);
    });
  };

  MB.selectTab = (id, options) => {
    const tab = MB.tabs.get(id);
    if (!tab) return;
    const skipNavigate = options && options.skipNavigate;
    activeId = id;

    for (const other of MB.tabs.values()) {
      if (!other.view) continue;
      const on = other.id === id;
      other.view.hidden = !on;
      other.view.style.zIndex = on ? '1' : '0';
    }

    MB.ui?.renderTabs?.();
    MB.ui?.syncNavButtons?.();
    MB.ui?.syncStar?.();
    MB.ui?.syncTranslateState?.();
    MB.updateZoomLabel();
    el.omni.value = skipNavigate ? '' : tab.url || '';
    el.omni.placeholder = MB.HOME_TITLE;
    document.title = tab.title ? `${tab.title} — Metrobrowser` : 'Metrobrowser';
    MB.ui?.afterSelect?.();
  };

  MB.closeTab = (id) => {
    const tab = MB.tabs.get(id);
    if (!tab) return;
    if (tab.view) {
      try {
        tab.view.remove();
      } catch {
        /* уже удалена */
      }
    }
    MB.tabs.delete(id);
    MB.groups = MB.groups
      .map((group) => ({ ...group, tabs: group.tabs.filter((tabId) => tabId !== id) }))
      .filter((group) => group.tabs.length > 0);
    MB.saveGroups();

    if (MB.tabs.size === 0) {
      MB.createTab('', { activate: true });
      return;
    }

    if (activeId === id) {
      const next = Array.from(MB.tabs.values()).pop();
      MB.selectTab(next.id);
    } else {
      MB.ui?.renderTabs?.();
    }
    MB.saveSession();
  };

  MB.closeAllTabs = () => {
    for (const id of Array.from(MB.tabs.keys())) {
      const tab = MB.tabs.get(id);
      if (!tab) continue;
      if (tab.view) {
        try {
          tab.view.remove();
        } catch {
          /* уже удалена */
        }
      }
      MB.tabs.delete(id);
    }
    MB.groups = [];
    MB.saveGroups();
    MB.createTab('', { activate: true });
    MB.saveSession();
  };

  /* ── Группы вкладок ────────────────────────────────────── */

  const GROUP_COLORS = ['#d8321f', '#e8a013', '#1c7a5e', '#3d6ad6', '#7b3a8f', '#0f8b8d'];

  const groupNameFor = (tab) => {
    const title = String(tab.title || '').replace(/\s+/g, ' ').trim();
    if (!tab.url) return 'Главная';
    return (MB.hostOf(tab.url) || title || 'Группа').slice(0, 28);
  };

  MB.saveGroups = () => {
    if (MB.groups.length) MB.store.set('groups', MB.groups);
    else MB.store.del('groups');
    MB.ui?.renderTabs?.();
    MB.saveSession();
  };

  MB.groupOf = (tabId) => MB.groups.find((group) => group.tabs.includes(tabId)) || null;

  MB.groupTabs = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return null;
    const source = MB.tabs.get(sourceId);
    const target = MB.tabs.get(targetId);
    if (!source || !target) return null;

    let group = MB.groupOf(targetId);
    if (!group) {
      group = {
        id: `g${Date.now().toString(36)}`,
        name: groupNameFor(target),
        color: GROUP_COLORS[MB.groups.length % GROUP_COLORS.length],
        tabs: [targetId],
      };
      MB.groups.push(group);
    }
    const from = MB.groupOf(sourceId);
    if (from && from.id !== group.id) from.tabs = from.tabs.filter((id) => id !== sourceId);
    if (!group.tabs.includes(sourceId)) group.tabs.push(sourceId);
    MB.groups = MB.groups.filter((item) => item.tabs.length > 0);
    if (!group.name || group.name === MB.HOME_TITLE || group.name === 'Группа') group.name = groupNameFor(target);
    MB.saveGroups();
    return group;
  };

  MB.renameGroup = (groupId, name) => {
    const group = MB.groups.find((item) => item.id === groupId);
    if (!group) return;
    group.name = String(name || '').slice(0, 40) || 'Группа';
    MB.saveGroups();
  };

  MB.removeGroup = (groupId, closeTabs) => {
    const group = MB.groups.find((item) => item.id === groupId);
    if (!group) return;
    if (closeTabs) {
      group.tabs.slice().forEach((id) => MB.closeTab(id));
    }
    MB.groups = MB.groups.filter((item) => item.id !== groupId);
    MB.saveGroups();
  };

  MB.ungroupTab = (tabId) => {
    MB.groups = MB.groups
      .map((group) => ({ ...group, tabs: group.tabs.filter((id) => id !== tabId) }))
      .filter((group) => group.tabs.length > 1);
    MB.saveGroups();
  };

  /* ── Адреса и поиск ────────────────────────────────────── */

  MB.looksLikeUrl = (raw) => {
    const value = String(raw || '').trim();
    if (!value || /\s/.test(value)) return false;
    if (/^(https?|file):\/\//i.test(value)) return true;
    const host = value.split(/[/?#]/)[0];
    if (/^localhost(:\d+)?$/i.test(host)) return true;
    /* Только латиница: «тест» — это запрос, а не домен. */
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host);
  };

  MB.toUrl = (raw) => {
    const value = String(raw || '').trim();
    if (!value) return '';
    if (MB.looksLikeUrl(value)) return /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`;
    return MB.engine().build(value);
  };

  MB.navigate = (raw, tab) => {
    const target = MB.toUrl(raw);
    if (!target) return;
    const current = tab || MB.activeTab();
    if (!current) {
      MB.createTab(target);
      return;
    }
    current.url = target;
    current.title = target;
    current.translated = false;
    if (MB.IS_APP && current.view) {
      current.view.loadURL(target).catch(() => {
        /* сообщение покажет did-fail-load */
      });
    } else if (!MB.IS_APP) {
      window.open(target, '_blank', 'noopener');
      MB.toast('Страница открыта в отдельном окне браузера');
    }
    if (current === MB.activeTab()) {
      el.omni.value = target;
      MB.ui?.showHome?.(false);
      el.omni.blur();
    }
    MB.closeSuggest();
    MB.ui?.syncNavButtons?.();
    MB.addHistory(target, current.title);
    MB.rememberUrl(target, current.title);
    MB.ui?.renderTabs?.();
    MB.saveSession();
  };

  /* ── Кэш адресов: подсказки и автодополнение ───────────── */

  MB.urlCache = () => {
    const list = MB.store.get('urlcache', []);
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const rows = [];
    for (const item of list) {
      if (!item || !item.url || seen.has(item.url)) continue;
      seen.add(item.url);
      if (!item.host) item.host = MB.hostOf(item.url);
      rows.push(item);
    }
    return rows.slice(0, 200);
  };

  MB.rememberUrl = (url, title) => {
    if (!url || !/^https?:/i.test(url)) return;
    const list = MB.urlCache().filter((item) => item.url !== url);
    list.unshift({ url, title: title || MB.hostOf(url), host: MB.hostOf(url), ts: Date.now() });
    MB.store.set('urlcache', list.slice(0, 200));
    MB.postVisited(url, title);
  };

  MB.postVisited = (url, title) => {
    try {
      el.homeFrame?.contentWindow?.postMessage({ source: 'mb', type: 'visited', url, title }, '*');
    } catch {
      /* iframe ещё не готов */
    }
  };

  MB.inlineComplete = (raw) => {
    const value = String(raw || '');
    if (!value || /\s/.test(value) || /[./:?#]/.test(value)) return null;
    const needle = value.toLowerCase();
    const pool = [];
    for (const item of MB.urlCache()) pool.push({ host: item.host || MB.hostOf(item.url), url: item.url });
    for (const item of MB.SEEDS) pool.push(item);
    const hit = pool.find(
      (item) => item.host && item.host.toLowerCase().startsWith(needle) && item.host.length > needle.length,
    );
    if (!hit) return null;
    /* Точный адрес из кэша важнее домена-заготовки. */
    const cached = MB.urlCache().find((item) => (item.host || '').toLowerCase() === hit.host.toLowerCase());
    return { text: hit.host, url: cached ? cached.url : hit.url, typed: value.length };
  };

  /* ── Подсказки в адресной строке ───────────────────────── */

  let suggestRows = [];
  let suggestActive = -1;

  MB.closeSuggest = () => {
    if (!el.suggest) return;
    el.suggest.hidden = true;
    el.suggest.innerHTML = '';
    suggestRows = [];
    suggestActive = -1;
  };

  MB.paintSuggest = () => {
    const iconFor = (kind) => {
      if (kind === 'history')
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.6V12l3.1 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
      if (kind === 'bookmark')
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.6 2.3 4.6 5.1.8-3.7 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.6 10l5.1-.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.8 15.8 21 21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
    };
    el.suggest.innerHTML = suggestRows
      .map(
        (row, index) => `<li class="suggest__item${index === suggestActive ? ' is-active' : ''}" data-index="${index}">
          <button type="button">
            ${iconFor(row.kind)}
            <span><span>${MB.esc(row.title)}</span>${row.hint ? `<small>${MB.esc(row.hint)}</small>` : ''}</span>
            ${row.kind === 'search' ? '<em>Enter</em>' : ''}
          </button>
        </li>`,
      )
      .join('');
    el.suggest.hidden = suggestRows.length === 0;
  };

  MB.buildSuggest = (raw) => {
    const value = String(raw || '').trim();
    if (!value) {
      MB.closeSuggest();
      return;
    }
    const needle = value.toLowerCase();
    const rows = [];
    const seen = new Set();

    const push = (row) => {
      if (rows.length >= 8 || seen.has(row.value)) return;
      seen.add(row.value);
      rows.push(row);
    };

    if (!MB.looksLikeUrl(value)) {
      push({ kind: 'search', title: value, hint: `Искать в ${MB.engine().name}`, value });
    }

    for (const item of MB.bookmarks) {
      if (!item.url.toLowerCase().includes(needle) && !item.title.toLowerCase().includes(needle)) continue;
      push({ kind: 'bookmark', title: item.title || item.url, hint: item.url, value: item.url });
    }

    for (const item of MB.urlCache()) {
      const host = (item.host || '').toLowerCase();
      const title = (item.title || '').toLowerCase();
      if (!host.includes(needle) && !title.includes(needle) && !item.url.toLowerCase().includes(needle)) continue;
      push({ kind: 'history', title: item.title || host, hint: item.host || item.url, value: item.url });
    }

    for (const item of MB.SEEDS) {
      if (!item.host.startsWith(needle) && !item.title.toLowerCase().startsWith(needle)) continue;
      push({ kind: 'history', title: item.title, hint: item.host, value: item.url });
    }

    for (const item of MB.history) {
      if (!item.url.toLowerCase().includes(needle)) continue;
      push({ kind: 'history', title: item.title || item.url, hint: item.url, value: item.url });
    }

    if (MB.looksLikeUrl(value)) {
      const url = MB.toUrl(value);
      if (rows[0]?.value !== url) rows.unshift({ kind: 'url', title: value, hint: 'Открыть адрес', value: url });
    }

    suggestRows = rows.slice(0, 8);
    suggestActive = -1;
    MB.paintSuggest();
  };

  MB.moveSuggest = (delta) => {
    if (!suggestRows.length) return;
    suggestActive =
      delta > 0 ? (suggestActive + 1) % suggestRows.length : suggestActive <= 0 ? suggestRows.length - 1 : suggestActive - 1;
    MB.paintSuggest();
  };

  MB.suggestActiveIndex = () => suggestActive;

  MB.pickSuggest = (index) => {
    const row = suggestRows[index];
    if (!row) return;
    el.omni.value = row.kind === 'search' ? row.title : row.value;
    MB.closeSuggest();
    MB.navigate(row.kind === 'search' ? MB.engine().build(row.value) : row.value);
  };

  /* ── Перевод страницы ──────────────────────────────────── */

  MB.toggleTranslate = async () => {
    const tab = MB.activeTab();
    if (!tab || !tab.view) {
      MB.toast('Перевод работает в приложении для Windows');
      return;
    }
    if (!tab.url) {
      MB.toast('Сначала откройте страницу');
      return;
    }
    const script = window.MB_TRANSLATE_JS || '';
    if (!script) {
      MB.toast('Перевод недоступен');
      return;
    }
    try {
      const result = await tab.view.executeJavaScript(script, true);
      tab.translated = result === 'on';
      MB.settings.translate = tab.translated;
      MB.store.set('settings', MB.settings);
      MB.ui?.syncTranslateState?.();
      MB.toast(tab.translated ? 'Страница переведена на русский' : 'Показан оригинал страницы');
    } catch {
      MB.toast('Не удалось перевести: страница закрыта для скриптов');
    }
  };

  /* ── Проверка обновлений ───────────────────────────────── */

  MB.currentVersion = async () => {
    try {
      const info = await window.metrobrowser?.info?.();
      if (info?.version) return String(info.version);
    } catch {
      /* не Electron */
    }
    return MB.APP_VERSION;
  };

  const compareVersions = (a, b) => {
    const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };

  MB.checkUpdate = async () => {
    const current = await MB.currentVersion();
    const url = `https://raw.githubusercontent.com/${MB.UPDATE_REPO}/main/package.json`;
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`http ${response.status}`);
      const pkg = await response.json();
      const latest = String(pkg.version || current);
      return { ok: true, current, latest, hasUpdate: compareVersions(latest, current) > 0 };
    } catch {
      return { ok: false, current, latest: current, hasUpdate: false };
    }
  };

  MB.openUpdate = async () => {
    const platform = window.metrobrowser?.platform || 'web';
    const bridge = window.metrobrowser;
    if (platform === 'win32' && bridge?.installUpdate) {
      MB.toast('Скачивается обновление…');
      try {
        const result = await bridge.installUpdate(MB.UPDATE_SETUP);
        if (result && result.ok) {
          MB.toast('Установщик запущен — браузер закроется');
          return;
        }
      } catch {
        /* если не вышло — открываем страницу загрузки */
      }
      MB.toast('Не удалось скачать установщик — открываю страницу');
    } else {
      MB.toast('Открывается страница загрузки');
    }
    const url = platform === 'win32' ? MB.UPDATE_SETUP : MB.UPDATE_PAGE;
    if (bridge?.openExternal) bridge.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  };

  /* ── Главная страница ──────────────────────────────────── */

  MB.isHomeTab = (tab) => Boolean(tab) && !tab.url;

  MB.openHome = () => {
    const tab = MB.activeTab();
    if (!tab) {
      MB.createTab('', { activate: true });
      return;
    }
    tab.url = '';
    tab.title = MB.HOME_TITLE;
    tab.favicon = '';
    tab.translated = false;
    if (tab.view) {
      try {
        tab.view.loadURL('about:blank');
      } catch {
        /* вкладка без webview */
      }
    }
    MB.selectTab(tab.id, { skipNavigate: true });
  };

  MB.duplicateTab = (id) => {
    const tab = MB.tabs.get(id || activeId);
    if (!tab) return null;
    return MB.createTab(tab.url || '', { activate: true });
  };

  MB.copyAddress = async (id) => {
    const tab = MB.tabs.get(id || activeId);
    if (!tab || !tab.url) {
      MB.toast('У главной страницы нет адреса');
      return;
    }
    try {
      await navigator.clipboard.writeText(tab.url);
      MB.toast('Адрес скопирован');
    } catch {
      MB.toast(tab.url);
    }
  };

  /* ── История ───────────────────────────────────────────── */

  MB.addHistory = (url, title) => {
    if (!url || url === 'about:blank' || url.startsWith('file:')) return;
    MB.history = MB.history.filter((item) => item.url !== url);
    MB.history.unshift({ url, title: (title || url).slice(0, 160), ts: Date.now() });
    if (MB.history.length > MB.HISTORY_LIMIT) MB.history.length = MB.HISTORY_LIMIT;
    MB.store.set('history', MB.history);
    MB.ui?.renderRecents?.();
  };

  MB.hostOf = (url) => {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch {
      return String(url || '');
    }
  };

  /* ── Закладки ──────────────────────────────────────────── */

  MB.isBookmarked = (url) => MB.bookmarks.some((item) => item.url === url);

  MB.setBookmarks = (list) => {
    MB.bookmarks = list;
    MB.store.set('bookmarks', MB.bookmarks);
    MB.ui?.renderBookmarksBar?.();
    MB.ui?.syncStar?.();
  };

  MB.setHistory = (list) => {
    MB.history = list;
    MB.store.set('history', MB.history);
    MB.ui?.renderRecents?.();
  };

  MB.toggleBookmark = () => {
    const tab = MB.activeTab();
    if (!tab || !tab.url) {
      MB.toast('Сначала откройте страницу');
      return;
    }
    if (MB.isBookmarked(tab.url)) {
      MB.setBookmarks(MB.bookmarks.filter((item) => item.url !== tab.url));
      MB.toast('Убрано из закладок');
    } else {
      MB.setBookmarks([{ url: tab.url, title: tab.title || tab.url, ts: Date.now() }, ...MB.bookmarks]);
      MB.toast('Добавлено в закладки');
    }
  };

  /* ── Уведомления ───────────────────────────────────────── */

  let toastTimer = 0;

  MB.toast = (message) => {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add('is-open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-open'), 2600);
  };

  /* ── Сессия ────────────────────────────────────────────── */

  MB.saveSession = () => {
    if (!MB.settings.saveSession) {
      MB.store.del('session');
      return;
    }
    MB.store.set('session', {
      urls: Array.from(MB.tabs.values())
        .map((tab) => tab.url)
        .filter(Boolean),
      active: MB.activeTab()?.url || '',
    });
  };

  MB.restoreSession = () => {
    const session = MB.store.get('session', null);
    if (MB.settings.saveSession && session && Array.isArray(session.urls) && session.urls.length) {
      session.urls.slice(0, 12).forEach((url) => MB.createTab(url, { activate: false }));
      const tab = Array.from(MB.tabs.values()).find((item) => item.url === session.active) || Array.from(MB.tabs.values())[0];
      if (tab) MB.selectTab(tab.id);
      return true;
    }
    return false;
  };

  /* ── Масштаб ───────────────────────────────────────────── */

  MB.updateZoomLabel = () => {
    const tab = MB.activeTab();
    if (el.zoomValue) el.zoomValue.textContent = `${Math.round((tab?.zoom || 1) * 100)}%`;
  };

  MB.changeZoom = (delta) => {
    const tab = MB.activeTab();
    if (!tab) return;
    tab.zoom = Math.min(3, Math.max(0.4, Math.round((tab.zoom + delta * 0.1) * 10) / 10));
    tab.view?.setZoomFactor(tab.zoom);
    MB.updateZoomLabel();
  };

  MB.resetZoom = () => {
    const tab = MB.activeTab();
    if (!tab) return;
    tab.zoom = 1;
    tab.view?.setZoomFactor(1);
    MB.updateZoomLabel();
  };

  /* ── Загрузки из Electron ──────────────────────────────── */

  MB.bindDownloads = () => {
    if (!window.metrobrowser?.onDownload) return;
    window.metrobrowser.onDownload((payload) => {
      const index = MB.downloads.findIndex((item) => item.id === payload.id);
      const entry = {
        id: payload.id,
        name: payload.name,
        url: payload.url,
        path: payload.path,
        percent: payload.percent,
        state: payload.state,
      };
      if (index === -1) MB.downloads.unshift(entry);
      else MB.downloads[index] = entry;
      MB.downloads = MB.downloads.slice(0, 100);
      MB.store.set('downloads', MB.downloads);
      if (payload.state === 'done') MB.toast(`Скачано: ${payload.name}`);
      if (payload.state === 'interrupted') MB.toast(`Загрузка прервана: ${payload.name}`);
      MB.ui?.refreshDownloads?.();
    });
  };

  darkQuery.addEventListener?.('change', () => {
    if (MB.settings.theme === 'system') MB.applyTheme();
  });
})();
