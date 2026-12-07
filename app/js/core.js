/* Metrobrowser 1.2 — ядро: вкладки, группы вкладок, навигация, кэш адресов,
   перевод страниц, режимы отображения и проверка обновлений.
   Всё для интерфейса — в window.MB.

   Одна и та же оболочка работает и в приложении (webview), и в обычном браузере
   (iframe). Отличается только «движок» вкладки: MB.IS_APP. */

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
    google: {
      name: 'Google',
      build: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      home: 'https://www.google.com/',
    },
    bing: {
      name: 'Bing',
      build: (query) => `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
      home: 'https://www.bing.com/',
    },
  };

  /* Часто посещаемые адреса: благодаря им «g» дополняется до google.com
     даже при первом запуске. Всё остальное берётся из кэша адресов. */
  MB.SEEDS = [
    { host: 'google.com', url: 'https://www.google.com/', title: 'Google' },
    { host: 'youtube.com', url: 'https://www.youtube.com/', title: 'YouTube' },
    { host: 'duckduckgo.com', url: 'https://duckduckgo.com/', title: 'DuckDuckGo' },
    { host: 'bing.com', url: 'https://www.bing.com/', title: 'Bing' },
    { host: 'ru.wikipedia.org', url: 'https://ru.wikipedia.org/', title: 'Википедия' },
    { host: 'mail.ru', url: 'https://mail.ru/', title: 'Mail.ru' },
    { host: 'vk.com', url: 'https://vk.com/', title: 'ВКонтакте' },
    { host: 'ozon.ru', url: 'https://ozon.ru/', title: 'Ozon' },
    { host: 'wildberries.ru', url: 'https://www.wildberries.ru/', title: 'Wildberries' },
    { host: 'avito.ru', url: 'https://www.avito.ru/', title: 'Авито' },
    { host: 'dzen.ru', url: 'https://dzen.ru/', title: 'Дзен' },
    { host: 'rutube.ru', url: 'https://rutube.ru/', title: 'RUTUBE' },
    { host: 't.me', url: 'https://t.me/', title: 'Telegram' },
    { host: 'ria.ru', url: 'https://ria.ru/', title: 'РИА Новости' },
    { host: 'gosuslugi.ru', url: 'https://www.gosuslugi.ru/', title: 'Госуслуги' },
    { host: '1metroharta.github.io', url: 'https://1metroharta.github.io/metrosearch/', title: 'MetroSearch' },
  ];

  MB.IS_APP = typeof window.metrobrowser === 'object' && window.metrobrowser !== null;
  MB.INCOGNITO = new URLSearchParams(window.location.search || '').get('incognito') === '1';
  MB.HISTORY_LIMIT = 600;
  MB.HOME_TITLE = 'Главная страница';
  MB.APP_VERSION = 'B1.5.3.10';
  MB.DISPLAY_VERSION = 'B1.5.3.10';
  MB.CHANNEL = 'beta';
  MB.UPDATE_APK = 'https://github.com/1metroharta/metrobrowser/releases/download/android-latest/metrobrowser.apk';
  MB.UPDATE_SETUP = 'https://github.com/1metroharta/metrobrowser/releases/download/desktop-latest/Metrobrowser-Setup.exe';
  MB.UPDATE_PAGE = 'https://github.com/1metroharta/metrobrowser/releases';

  /* Один манифест версий на все платформы. Читаем по очереди из нескольких
     адресов: если GitHub или его CDN недоступны (бывает у провайдеров),
     проверка всё равно проходит через следующий адрес. */
  MB.UPDATE_SOURCES = [
    'https://raw.githubusercontent.com/1metroharta/metrobrowser/main/docs/version.json',
    'https://1metroharta.github.io/metrobrowser/version.json',
    'https://cdn.jsdelivr.net/gh/1metroharta/metrobrowser@main/docs/version.json',
    'https://raw.githubusercontent.com/1metroharta/metrobrowser/main/package.json',
  ];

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
    tabStrip: $('tabStrip'),
    tabChip: $('tabChip'),
    chipIcon: $('chipIcon'),
    chipTitle: $('chipTitle'),
    chipHost: $('chipHost'),
    chipCount: $('chipCount'),
    tabspane: $('tabspane'),
    tabCards: $('tabCards'),
    tabCount: $('tabCount'),
    tabsNew: $('tabsNewBtn'),
    closeAllTabs: $('closeAllTabs'),
    newTab: $('newTabBtn'),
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
    omniEngine: $('omniEngine'),
    suggest: $('suggest'),
    star: $('starBtn'),
    menu: $('menuBtn'),
    menuSheet: $('menuSheet'),
    menuPanel: $('menuPanel'),
    menuDot: $('menuDot'),
    menuHint: $('menuHint'),
    panelDialog: $('panelDialog'),
    panelTitle: $('panelTitle'),
    panelBody: $('panelBody'),
    translateBtn: $('translateBtn'),
    updateDialog: $('updateDialog'),
    updateBody: $('updateBody'),
    aboutDialog: $('aboutDialog'),
    dockVersion: $('dockVersion'),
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
    readerPane: $('readerPane'),
    readerTitle: $('readerTitle'),
    readerHost: $('readerHost'),
    readerToggle: $('readerToggle'),
    readerClose: $('readerClose'),
    readerBack: $('readerBack'),
    readerBar: $('readerBar'),
    readerBody: $('readerBody'),
    toast: $('toast'),
  };

  const el = MB.el;

  const isApple = /Mac|iPhone|iPad|iPod/i.test(
    `${navigator.platform || ''} ${navigator.userAgent || ''}`,
  );

  MB.settings = Object.assign(
    {
      theme: 'system',
      engine: 'metrosearch',
      glass: false,
      textScale: 1,
      desktopSite: false,
      showBookmarkBar: true,
      saveSession: true,
      translate: false,
      animations: true,
      homeUrl: '',
      custom: null,
    },
    MB.store.get('settings', {}),
  );

  MB.history = MB.store.get('history', []);
  MB.bookmarks = MB.store.get('bookmarks', []);
  MB.downloads = MB.store.get('downloads', []);
  MB.groups = Array.isArray(MB.store.get('groups', [])) ? MB.store.get('groups', []) : [];

  MB.isApple = isApple;
  MB.engine = () => MB.ENGINES[MB.settings.engine] || MB.ENGINES.metrosearch;

  MB.openIncognitoWindow = () => {
    const bridge = window.metrobrowser;
    if (bridge?.openIncognito) {
      bridge.openIncognito();
      return;
    }
    MB.createTab('', { private: true, activate: true });
    MB.toast('Открыта вкладка InPrivate');
  };

  MB.saveSettings = () => {
    MB.store.set('settings', MB.settings);
  };

  /* ── Тема и оформление оболочки ────────────────────────── */

  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  MB.darkQuery = darkQuery;

  MB.applyTheme = () => {
    const dark = MB.settings.theme === 'dark' || (MB.settings.theme === 'system' && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.setProperty('--shell-blur', MB.settings.glass ? '26px' : '20px');
    /* Кастомизация (app/js/customize.js) подхватывает смену темы. */
    if (MB.customize) document.documentElement.dataset.skin = MB.customize.state.skin === '2009' ? '2009' : 'modern';
  };

  MB.applyGlass = () => {
    document.documentElement.dataset.glass = MB.settings.glass ? 'on' : 'off';
  };

  /* Размер текста сайтов: общий множитель к масштабу вкладки. */
  MB.textScaleLabel = () => `${Math.round(MB.settings.textScale * 100)}%`;

  MB.applyViewSize = (tab) => {
    const node = tab && tab.node;
    if (!node) return;
    const zoom = (tab.zoom || 1) * MB.settings.textScale;
    if (MB.IS_APP) {
      try {
        node.setZoomFactor(zoom * (tab.desktop ? 0.8 : 1));
      } catch {
        /* webview ещё не готов */
      }
      return;
    }
    /* В браузере текст живёт в читаемой вкладке: масштаб — это размер текста,
       а полная версия сайта просто расширяет колонку до экрана. */
    node.classList.toggle('is-wide', Boolean(tab.desktop));
    node.style.zoom = String(zoom);
  };

  MB.applyTextScale = () => {
    for (const tab of MB.tabs.values()) MB.applyViewSize(tab);
  };

  /* ── Вкладки ───────────────────────────────────────────── */

  MB.tabs = new Map();
  let activeId = null;
  let tabSeq = 0;

  MB.activeId = () => activeId;
  MB.activeTab = () => MB.tabs.get(activeId) || null;

  /* В браузере (не в приложении) чужие сайты часто запрещают встраивание,
     поэтому вкладка показывает саму страницу через читаемый режим:
     текст, заголовки и ссылки приходят из сети и остаются кликабельными.
     Набор методов повторяет webview, чтобы остальной код их не различал. */
  const pageMethods = (node, tab) => ({
    node,
    loadURL: (url) => MB.loadPage(tab, url),
    reload: () => MB.loadPage(tab, tab.url),
    goBack: () => MB.toast('История назад: используйте кнопки браузера'),
    goForward: () => {},
    canGoBack: () => false,
    canGoForward: () => false,
    stop: () => {},
    setZoomFactor: () => {},
    findInPage: () => false,
    stopFindInPage: () => {},
    getTitle: () => tab.title || '',
    executeJavaScript: () => {
      throw new Error('страница изолирована');
    },
  });

  /* ── Память ──────────────────────────────────────────────
     Chromium держит каждую вкладку отдельным процессом. Раньше все
     вкладки жили одновременно, и на 8–10 тяжёлых сайтах приложение
     падало по памяти. Теперь одновременно живут не больше
     MAX_LIVE_VIEWS страниц: самую старую фоновую мы выгружаем, а
     при возврате она загружается заново. */

  MB.MAX_LIVE_VIEWS = 3;

  const mountTabView = (tab) => {
    if (!tab || tab.node) return;
    const view = document.createElement('webview');
    view.setAttribute('partition', tab.private ? `private:mb${tab.id}` : 'persist:metrobrowser');
    view.setAttribute('allowpopups', 'false');
    view.setAttribute('src', 'about:blank');
    view.dataset.tabId = String(tab.id);
    MB.bindView(tab, view);
    tab.view = view;
    tab.node = view;
    tab.suspended = false;
    el.views.append(view);
  };

  MB.suspendTab = (tab) => {
    if (!MB.IS_APP || !tab || !tab.node || tab.id === activeId) return false;
    if (!tab.url) return false;
    try { tab.view?.stop?.(); } catch { /* уже остановлена */ }
    try { tab.node.remove(); } catch { /* уже удалена */ }
    tab.view = null;
    tab.node = null;
    tab.loading = false;
    tab.suspended = true;
    return true;
  };

  MB.reviveTab = (tab) => {
    if (!tab || !tab.suspended || !MB.IS_APP) return;
    mountTabView(tab);
    if (tab.url) MB.navigate(tab.url, tab);
    MB.ui?.syncTabUi?.();
  };

  /* Держим в памяти только свежие вкладки. */
  const trimLiveViews = () => {
    if (!MB.IS_APP) return;
    const live = Array.from(MB.tabs.values())
      .filter((tab) => tab.node && tab.id !== activeId && tab.url)
      .sort((a, b) => (a.lastUsed || 0) - (b.lastUsed || 0));
    while (live.length > MB.MAX_LIVE_VIEWS) {
      const tab = live.shift();
      if (tab && MB.suspendTab(tab)) tab.view = null;
    }
  };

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
      desktop: false,
      private: MB.INCOGNITO || Boolean(opts.private),
      lang: '',
      translated: false,
      view: null,
      node: null,
      frame: null,
      findMatch: null,
    };

    if (MB.IS_APP) {
      /* Процесс страницы создаём только для активной вкладки. Если открыть
         сразу 20 вкладок, раньше поднималось 20 процессов Chromium — это и
         роняло браузер. Теперь фоновая вкладка получает процесс при выборе. */
      if (opts.activate) mountTabView(tab);
      else tab.suspended = true;
    } else {
      const page = document.createElement('div');
      page.className = 'pageView';
      page.dataset.tabId = String(id);
      page.hidden = true;
      tab.view = pageMethods(page, tab);
      tab.node = page;
      el.views.append(page);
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
      MB.detectLang(tab);
      MB.ui?.syncTabUi?.();
      MB.ui?.renderTabs?.();
      MB.saveSession();
    });

    view.addEventListener('did-navigate', (event) => {
      /* about:blank — это возврат на встроенную главную страницу. */
      const url = event.url && event.url !== 'about:blank' ? event.url : '';
      tab.url = url;
      tab.translated = false;
      tab.lang = '';
      if (url) {
        tab.title = view.getTitle() || url;
        if (!tab.private) MB.rememberUrl(url, tab.title);
      } else {
        tab.title = MB.HOME_TITLE;
        tab.favicon = '';
      }
      if (tab === MB.activeTab()) {
        el.omni.value = url;
        MB.ui?.showHome?.(!url);
        MB.ui?.syncTranslateState?.();
      }
      if (url && !tab.private) MB.addHistory(url, tab.title);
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
      if (!tab.private) MB.rememberUrl(tab.url, tab.title);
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
      MB.applyViewSize(tab);
    });

    view.addEventListener('new-window', (event) => {
      if (event.url) MB.createTab(event.url);
    });
  };



  let selectingTab = false;

  MB.selectTab = (id, options) => {
    const tab = MB.tabs.get(id);
    if (!tab) return;
    /* Двойной клик и быстрые переходы не должны запускать выбор дважды:
       повторный вход в selectTab пересоздавал вкладку и ронял процесс. */
    if (selectingTab) return;
    selectingTab = true;
    try {
      selectTabInner(tab, id, options);
    } finally {
      selectingTab = false;
    }
  };

  const selectTabInner = (tab, id, options) => {
    const skipNavigate = options && options.skipNavigate;
    activeId = id;
    if (tab.suspended) MB.reviveTab(tab);
    tab.lastUsed = Date.now();
    trimLiveViews();

    for (const other of MB.tabs.values()) {
      if (!other.node) continue;
      /* Пустая вкладка показывает встроенную главную, поэтому её окно скрыто. */
      const on = other.id === id && Boolean(other.url);
      other.node.hidden = !on;
      other.node.style.zIndex = on ? '1' : '0';
    }

    MB.ui?.renderTabs?.();
    MB.ui?.syncNavButtons?.();
    MB.ui?.syncStar?.();
    MB.ui?.syncTranslateState?.();
    MB.updateZoomLabel();
    MB.applyViewSize(tab);
    el.omni.value = skipNavigate ? '' : tab.url || '';
    document.title = tab.title ? `${tab.title} — Metrobrowser` : 'Metrobrowser';
    MB.ui?.afterSelect?.();
  };

  MB.closeTab = (id) => {
    const tab = MB.tabs.get(id);
    if (!tab) return;
    if (tab.node) {
      try {
        tab.node.hidden = true;
        const node = tab.node;
        setTimeout(() => {
          try { node.remove(); } catch { /* уже удалена */ }
        }, 0);
      } catch {
        /* уже удалена */
      }
    }
    tab.view = null;
    tab.node = null;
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
      try {
        tab.node?.remove();
      } catch {
        /* уже удалена */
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
  MB.groupById = (groupId) => MB.groups.find((group) => group.id === groupId) || null;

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
    MB.saveGroups();
    return group;
  };

  MB.renameGroup = (groupId, name) => {
    const group = MB.groupById(groupId);
    if (!group) return;
    group.name = String(name || '').slice(0, 40) || 'Группа';
    MB.saveGroups();
  };

  MB.removeGroup = (groupId, closeTabs) => {
    const group = MB.groupById(groupId);
    if (!group) return;
    if (closeTabs) group.tabs.slice().forEach((id) => MB.closeTab(id));
    MB.groups = MB.groups.filter((item) => item.id !== groupId);
    MB.saveGroups();
  };

  MB.ungroup = (groupId) => {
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
    current.title = MB.hostOf(target);
    current.translated = false;
    current.lang = '';
    current.loading = true;
    if (current.node) current.node.hidden = false;
    if (current.view) {
      if (MB.IS_APP) {
        current.view.loadURL(target).catch(() => {
          /* сообщение покажет did-fail-load */
        });
      } else {
        current.view.loadURL(target);
      }
    }
    if (current === MB.activeTab()) {
      el.omni.value = target;
      MB.ui?.showHome?.(false);
      el.omni.blur();
      MB.applyViewSize(current);
    }
    MB.closeSuggest();
    MB.ui?.syncNavButtons?.();
    MB.ui?.syncTabUi?.();
    if (!current.private) {
      MB.addHistory(target, current.title);
      MB.rememberUrl(target, current.title);
    }
    MB.ui?.renderTabs?.();
    MB.saveSession();
    if (!current.private) {
      setTimeout(() => {
        MB.ui?.vaultAutofillPrompt?.(target);
        MB.ui?.promptSavePassword?.(target);
      }, 1200);
    }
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
      if (kind === 'calc')
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.4" y="3" width="15.2" height="18" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 7.4h8M8 12h2M14 12h2M8 16.4h2M14 16.4h2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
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

    /* Калькулятор прямо в адресной строке: «2+2*2» → «= 6». */
    const math = MB.evalMath(value);
    if (math !== null) {
      push({ kind: 'calc', title: `= ${math}`, hint: 'Enter — скопировать результат', value: String(math) });
    }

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
    if (row.kind === 'calc') {
      el.omni.value = row.value;
      MB.closeSuggest();
      navigator.clipboard?.writeText?.(row.value).then(
        () => MB.toast(`Скопировано: ${row.value}`),
        () => MB.toast(`= ${row.value}`),
      );
      return;
    }
    el.omni.value = row.kind === 'search' ? row.title : row.value;
    MB.closeSuggest();
    MB.navigate(row.kind === 'search' ? MB.engine().build(row.value) : row.value);
  };

  /* ── Язык страницы и перевод ───────────────────────────── */

  const RU_LANGS = ['ru', 'be', 'uk', 'kk', 'ky', 'tg', 'hy', 'az', 'uz'];
  const RU_TLDS = ['ru', 'by', 'kz', 'su', 'ua', 'рф', 'am', 'kg', 'uz'];

  MB.isForeign = (tab) => {
    if (!tab || !tab.url) return false;
    if (tab.lang) return !RU_LANGS.includes(String(tab.lang).toLowerCase().slice(0, 2));
    try {
      const host = new URL(tab.url).hostname;
      const tld = host.split('.').pop();
      if (RU_TLDS.includes(tld)) return false;
      if (/^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(host)) return false;
      return true;
    } catch {
      return false;
    }
  };

  MB.langName = (code) => {
    const map = {
      en: 'английском',
      de: 'немецком',
      fr: 'французском',
      es: 'испанском',
      it: 'итальянском',
      pt: 'португальском',
      tr: 'турецком',
      pl: 'польском',
      nl: 'нидерландском',
      ja: 'японском',
      ko: 'корейском',
      zh: 'китайском',
      ar: 'арабском',
    };
    return map[String(code || '').slice(0, 2)] || 'иностранном';
  };

  MB.detectLang = async (tab) => {
    if (!tab || !tab.url || tab.lang) return;
    if (MB.IS_APP && tab.view && tab.url) {
      try {
        const code = await tab.view.executeJavaScript(window.MB_DETECT_JS || '', true);
        if (code && typeof code === 'string') tab.lang = code.slice(0, 8);
      } catch {
        /* страница закрыта для скриптов */
      }
    }
    if (tab === MB.activeTab()) MB.ui?.syncTranslateState?.();
  };

  MB.toggleTranslate = async () => {
    const tab = MB.activeTab();
    if (!tab || !tab.url) {
      MB.toast('Сначала откройте страницу');
      return;
    }
    if (!tab.view) {
      MB.toast('Перевод недоступен на этой вкладке');
      return;
    }
    /* В браузере страница живёт в чужом iframe, куда скрипт не вставить.
       Поэтому там перевод открывается читалкой: текст страницы + перевод. */
    if (!MB.IS_APP) {
      if (tab.blocks) MB.ui?.translatePage?.(tab);
      else MB.ui?.openReaderTranslate?.(tab);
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
      MB.saveSettings();
      MB.ui?.syncTranslateState?.();
      MB.toast(tab.translated ? 'Страница переведена на русский' : 'Показан оригинал страницы');
    } catch {
      MB.toast('Перевод работает в приложении: страница браузера изолирована');
    }
  };

  /* ── Проверка обновлений ───────────────────────────────── */

  MB.currentVersion = async () => {
    try {
      const info = await window.metrobrowser?.info?.();
      if (info?.version) {
        const version = String(info.version);
        /* electron-builder не принимает версию из четырёх чисел, поэтому
           package.json хранит 1.5.3, 1.5.4, 1.5.7, а показываем B1.5.3.x. */
        if (version === '1.5.3') return 'B1.5.3.2';
        if (version === '1.5.4') return 'B1.5.3.4';
        if (version === '1.5.7') return MB.DISPLAY_VERSION || 'B1.5.3.10';
        return version;
      }
    } catch {
      /* не приложение */
    }
    return MB.APP_VERSION;
  };

  const normalizeVersion = (value) => {
    const text = String(value || '');
    const fromDigit = text.slice(Math.max(0, text.search(/\d/)));
    return fromDigit.replace(/[^0-9.].*$/, '');
  };
  const compareVersions = (a, b) => {
    const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
    const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };

  const fetchWithTimeout = async (url, ms) => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), ms);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
        headers: { accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`http ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  };

  /* Платформа и архитектура: от них зависит файл обновления. */
  MB.detectPlatform = () => {
    const bridge = window.metrobrowser;
    const system = bridge?.platform || '';
    const ua = navigator.userAgent || '';
    let kind = 'web';
    if (system === 'win32') kind = 'windows';
    else if (system === 'linux') kind = 'linux';
    else if (system === 'darwin') kind = 'macos';
    else if (/Android/i.test(ua)) kind = 'android';
    else if (/iPhone|iPad|iPod/i.test(ua)) kind = 'ios';

    let arch = bridge?.arch || '';
    if (!arch) {
      if (/arm64|aarch64|armv8/i.test(ua)) arch = 'arm64';
      else arch = 'x64';
    }
    return { kind, arch, desktop: kind === 'windows' || kind === 'linux' || kind === 'macos' };
  };

  MB.updatePlatform = () => (MB.detectPlatform().desktop ? 'desktop' : 'web');

  const PLATFORM_LABELS = {
    windows: 'Windows',
    linux: 'Linux',
    macos: 'macOS',
    android: 'Android',
    ios: 'iPhone',
    web: 'Веб-версия',
  };

  MB.platformLabel = (kind) => PLATFORM_LABELS[kind] || 'Metrobrowser';

  const channelFor = (manifest, kind) => {
    if (!manifest) return {};
    if (kind === 'windows') return manifest.windows || manifest.desktop || {};
    return manifest[kind] || {};
  };

  const downloadFor = (manifest, info) => {
    const channel = channelFor(manifest, info.kind);
    if (info.kind === 'linux' && info.arch === 'arm64' && channel.arm64) return String(channel.arm64);
    if (channel.url) return String(channel.url);
    if (info.kind === 'windows') return MB.UPDATE_SETUP;
    if (info.kind === 'android') return MB.UPDATE_APK;
    return '';
  };

  MB.readUpdateManifest = async () => {
    const errors = [];
    const stamp = Math.floor(Date.now() / 60000);
    for (const url of MB.UPDATE_SOURCES) {
      const target = url + (url.includes('?') ? '&' : '?') + `t=${stamp}`;
      try {
        const data = await fetchWithTimeout(target, 7000);
        if (data && (data.version || data.android || data.desktop || data.linux)) {
          return { manifest: data, source: url, errors };
        }
        errors.push(`${url}: пустой ответ`);
      } catch (error) {
        errors.push(`${url}: ${error && error.message ? error.message : error}`);
      }
    }
    return { manifest: null, source: null, errors };
  };

  MB.checkUpdate = async () => {
    const info = MB.detectPlatform();
    const current = await MB.currentVersion();
    const { manifest, source, errors } = await MB.readUpdateManifest();
    if (!manifest) {
      return {
        ok: false,
        current,
        latest: current,
        hasUpdate: false,
        platform: info.kind,
        info,
        versions: [],
        errors,
        page: MB.UPDATE_PAGE,
        checkedAt: new Date(),
      };
    }

    const channel = channelFor(manifest, info.kind);
    const hasChannelVersion = Boolean(channel.version);
    const latest = String(channel.version || manifest.version || current);
    const notes = String(channel.notes || manifest.notes || '');
    const download = downloadFor(manifest, info);
    const portable = info.kind === 'windows' ? String(channel.portable || '') : '';
    const page = String(channel.page || manifest.page || MB.UPDATE_PAGE);

    /* Все платформы из одного манифеста — чтобы центр обновления был полным. */
    const versions = ['windows', 'linux', 'macos', 'android', 'ios']
      .map((kind) => {
        const item = channelFor(manifest, kind);
        if (!item.version) return null;
        return {
          kind,
          label: PLATFORM_LABELS[kind],
          version: String(item.version),
          current: kind === info.kind ? current : '',
        };
      })
      .filter(Boolean)
      .concat(
        info.kind === 'web' && manifest.version
          ? [{ kind: 'web', label: PLATFORM_LABELS.web, version: String(manifest.version), current }]
          : [],
      );

    return {
      ok: true,
      current,
      latest,
      hasUpdate: hasChannelVersion && compareVersions(latest, current) > 0,
      platform: info.kind,
      info,
      notes,
      download,
      portable,
      page,
      versions,
      source,
      errors,
      checkedAt: new Date(),
    };
  };

  const openExternal = (url) => {
    const bridge = window.metrobrowser;
    if (bridge?.openExternal) bridge.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  };

  MB.openUpdate = async (result) => {
    const bridge = window.metrobrowser;
    const info = result || (await MB.checkUpdate());
    const target = info.download || '';
    const isInstaller = /\.(exe|msi)(\?.*)?$/i.test(target);
    const canInstall = info.platform === 'windows' && bridge?.platform === 'win32';

    if (canInstall && isInstaller && bridge?.installUpdate) {
      MB.toast('Скачивается обновление…');
      try {
        const done = await bridge.installUpdate(target);
        if (done && done.ok) {
          MB.toast('Установщик запущен — браузер закроется');
          return;
        }
      } catch {
        /* ниже откроем страницу загрузки */
      }
      MB.toast('Не удалось скачать установщик — открываю страницу');
    }

    /* Linux, macOS, Android и iOS: сразу файл, если он известен, иначе страница. */
    if (target && /^https?:/i.test(target)) {
      MB.toast(
        info.platform === 'linux'
          ? `Скачивается AppImage (${info.info?.arch === 'arm64' ? 'arm64' : 'x86_64'})…`
          : 'Открывается загрузка…',
      );
      openExternal(target);
      return;
    }
    if (info.platform === 'web') MB.toast('Открывается страница загрузки');
    openExternal(info.page || MB.UPDATE_PAGE);
  };

  /* ── Читаемая страница во вкладке (браузерная версия) ──── */

  const inlineMarkdown = (text) => {
    const tokens = [];
    let out = String(text).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g, (match, label, url) => {
      tokens.push(`<a href="${MB.esc(url)}" data-link="${MB.esc(url)}" rel="noopener">${MB.esc(label)}</a>`);
      return `\u0000${tokens.length - 1}\u0000`;
    });
    out = MB.esc(out).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    return out.replace(/\u0000(\d+)\u0000/g, (match, index) => tokens[Number(index)] || '');
  };

  const renderMarkdown = (raw) => {
    const lines = String(raw || '').replace(/\r/g, '').split('\n');
    const html = [];
    const seen = new Set();
    let list = [];
    const fresh = (text) => {
      const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);
      if (!key) return false;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    const flush = () => {
      if (!list.length) return;
      html.push(`<ul>${list.map((item) => `<li>${item}</li>`).join('')}</ul>`);
      list = [];
    };
    for (const line of lines) {
      const text = line.trim();
      if (!text) {
        flush();
        continue;
      }
      if (/^(Title|URL Source|Markdown Content|Published Time|Warning|Notice|Final URL):/i.test(text)) continue;
      if (/^!\[/.test(text)) continue;
      if (/^\[skip to content\]$/i.test(text)) continue;
      if (/^\(https?:\/\/[^)]*\)$/.test(text)) continue;
      if (/^#{1,6}\s/.test(text)) {
        flush();
        html.push(`<h3>${inlineMarkdown(text.replace(/^#{1,6}\s*/, ''))}</h3>`);
        continue;
      }
      if (/^([-*+]|\d+\.)\s+/.test(text)) {
        const item = text.replace(/^([-*+]|\d+\.)\s+/, '');
        if (fresh(item)) list.push(inlineMarkdown(item));
        continue;
      }
      flush();
      if (!fresh(text)) continue;
      html.push(`<p>${inlineMarkdown(text)}</p>`);
    }
    flush();
    return html.join('');
  };

  MB.renderMarkdown = renderMarkdown;

  /* ── Калькулятор в адресной строке ─────────────────────── */

  MB.evalMath = (raw) => {
    const value = String(raw || '')
      .trim()
      .replace(/,/g, '.')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-');
    if (value.length < 3 || value.length > 60) return null;
    if (!/^[\d\s+\-*/().%^]+$/.test(value)) return null;
    if (!/\d/.test(value) || !/[+\-*/^%]/.test(value)) return null;
    try {
      const result = Function(`"use strict";return (${value.replace(/\^/g, '**')})`)();
      if (typeof result !== 'number' || !Number.isFinite(result)) return null;
      return Number(result.toFixed(8));
    } catch {
      return null;
    }
  };

  /* ── Чтение страниц для веб-версии ───────────────────────
     r.jina.ai больше не пускает анонимные запросы (403), поэтому
     читаемый режим забирает HTML через CORS-прокси и разбирает его
     сам. Адресов несколько: если один недоступен — работает другой. */

  const READER_SOURCES = [
    {
      name: 'urltomarkdown',
      url: (target) => `https://urltomarkdown.herokuapp.com/?url=${encodeURIComponent(target)}`,
      markdown: true,
    },
    {
      name: 'allorigins',
      url: (target) => `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
      html: true,
    },
    {
      name: 'jina',
      url: (target) => `https://r.jina.ai/${target}`,
      html: false,
    },
    {
      name: 'allorigins-json',
      url: (target) => `https://api.allorigins.win/get?url=${encodeURIComponent(target)}`,
      html: true,
      json: true,
    },
  ];

  /* Прокси бывают медленными: без таймаута вкладка навсегда оставалась
     с полосками загрузки. 9 секунд на источник — и идём к следующему. */
  const fetchWithLimit = async (url, ms) => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), ms);
    try {
      return await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
    } finally {
      clearTimeout(timer);
    }
  };

  MB.htmlToMarkdown = (html, baseUrl) => {
    let doc;
    try {
      doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    } catch {
      return { markdown: '', title: '' };
    }
    if (!doc) return { markdown: '', title: '' };
    const title = (doc.querySelector('meta[property="og:title"]')?.content || doc.title || '').trim();
    doc
      .querySelectorAll('script,style,noscript,svg,canvas,iframe,nav,footer,header,aside,form,button,input,select,textarea,[aria-hidden="true"]')
      .forEach((node) => node.remove());
    const root = doc.querySelector('article') || doc.querySelector('main') || doc.body;
    if (!root) return { markdown: '', title };
    let base = null;
    try {
      base = new URL(baseUrl);
    } catch {
      base = null;
    }
    const absolute = (href) => {
      try {
        return new URL(href, base || undefined).href;
      } catch {
        return '';
      }
    };
    const lines = [];
    const seen = new Set();
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const push = (prefix, text) => {
      const value = clean(text);
      if (value.length < 2) return;
      const key = value.toLowerCase().slice(0, 90);
      if (seen.has(key)) return;
      seen.add(key);
      lines.push(prefix + value);
    };
    const inline = (node) => {
      let out = '';
      node.childNodes.forEach((child) => {
        if (child.nodeType === 3) {
          out += child.nodeValue;
        } else if (child.nodeType === 1) {
          const name = child.tagName.toLowerCase();
          if (name === 'a') {
            const label = clean(child.textContent);
            const href = absolute(child.getAttribute('href') || '');
            out += href && label ? `[${label}](${href})` : label;
          } else if (name === 'br') {
            out += ' ';
          } else if (name === 'strong' || name === 'b') {
            out += `**${clean(child.textContent)}**`;
          } else {
            out += inline(child);
          }
        }
      });
      return out;
    };
    const walk = (node) => {
      for (const child of node.children) {
        const name = child.tagName.toLowerCase();
        const text = clean(child.textContent);
        if (!text) continue;
        if (/^h[1-6]$/.test(name)) {
          push('### ', text);
          continue;
        }
        if (name === 'p') {
          push('', inline(child));
          continue;
        }
        if (name === 'li') {
          push('- ', inline(child));
          continue;
        }
        if (name === 'blockquote') {
          push('> ', text);
          continue;
        }
        if (name === 'pre') {
          push('', text.slice(0, 4000));
          continue;
        }
        if (name === 'a') {
          push('', inline(child));
          continue;
        }
        if (['ul', 'ol', 'div', 'section', 'article', 'main', 'table', 'tbody', 'tr', 'td', 'span'].includes(name)) {
          walk(child);
        }
      }
    };
    walk(root);
    return { title: clean(title).slice(0, 160), markdown: lines.join('\n\n').slice(0, 60000) };
  };

  MB.fetchReadable = async (target) => {
    const errors = [];
    for (const source of READER_SOURCES) {
      try {
        const response = await fetchWithLimit(source.url(target), source.markdown ? 12000 : 9000);
        if (!response.ok) throw new Error(`http ${response.status}`);
        let body = await response.text();
        if (source.json) {
          const data = JSON.parse(body || '{}');
          body = String(data.contents || '');
        }
        if (!String(body).trim()) throw new Error('пусто');
        if (source.markdown) {
          const headerTitle = (response.headers.get('x-title') || '').trim();
          const title = (headerTitle || MB.hostOf(target)).slice(0, 160);
          return {
            title,
            source: source.name,
            markdown: `Title: ${title}\n\nMarkdown Content:\n${body}`,
          };
        }
        if (source.html) {
          const parsed = MB.htmlToMarkdown(body, target);
          if (!parsed.markdown) throw new Error('нет текста');
          const title = parsed.title || MB.hostOf(target);
          return {
            title,
            source: source.name,
            markdown: `Title: ${title}\n\nMarkdown Content:\n${parsed.markdown}`,
          };
        }
        const titleMatch = body.match(/^Title:\s*(.+)$/m);
        return {
          title: (titleMatch ? titleMatch[1] : MB.hostOf(target)).trim().slice(0, 160),
          markdown: body,
          source: source.name,
        };
      } catch (error) {
        errors.push(`${source.name}: ${error && error.name === 'AbortError' ? 'таймаут' : error && error.message ? error.message : error}`);
      }
    }
    throw new Error(errors.join(' · ') || 'нет ответа');
  };

  /* Настоящая страница в iframe: быстрее и видно оформление сайта.
     Если сайт запрещает встраивание — соседняя кнопка «Текст». */
  const paintWebFrame = (tab, target) => {
    const node = tab.node;
    if (!node) return;
    tab.loading = false;
    tab.blocks = null;
    node.classList.add('pageView--web');
    node.innerHTML = `<div class="pageWeb">
      <div class="pageWeb__bar">
        <span class="pageWeb__host" title="${MB.esc(target)}">${MB.esc(MB.hostOf(target))}</span>
        <span class="pageWeb__seg" role="group" aria-label="Режим отображения">
          <button type="button" data-web-mode="page" class="is-active">Страница</button>
          <button type="button" data-web-mode="text">Текст</button>
        </span>
        <a class="pageWeb__open" href="${MB.esc(target)}" target="_blank" rel="noopener">Открыть ↗</a>
      </div>
      <iframe class="pageWeb__frame" src="${MB.esc(target)}" title="${MB.esc(MB.hostOf(target))}"
        referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe>
      <p class="pageWeb__hint">Сайт не встроился? Нажмите «Текст» — откроется читаемая версия с переводами и ссылками.</p>
    </div>`;
    node.querySelector('[data-web-mode="text"]')?.addEventListener('click', () => MB.loadTextPage(tab, target));
    MB.ui?.syncTabUi?.();
    MB.ui?.renderTabs?.();
    MB.ui?.syncTranslateState?.();
    MB.saveSession();
  };

  MB.loadTextPage = async (tab, url) => {
    if (!tab || !tab.node) return;
    const node = tab.node;
    const target = url || tab.url;
    if (!target) return;
    tab.loading = true;
    node.classList.remove('pageView--web');
    node.innerHTML =
      '<div class="pageView__inner"><div class="pageSkeleton"><i></i><i></i><i></i><i style="width:60%"></i></div></div>';
    MB.ui?.syncTabUi?.();

    try {
      const result = await MB.fetchReadable(target);
      tab.blocks = { markdown: result.markdown, translatedMd: '' };
      tab.title = result.title || MB.hostOf(target);
      node.innerHTML = `<div class="pageView__inner">
        <div class="pageView__head">
          <button class="pageView__mode" type="button" data-web-mode="page">◧ Страница</button>
          <b>${MB.esc(tab.title)}</b>
          <a class="pageView__open" href="${MB.esc(target)}" target="_blank" rel="noopener">Оригинал ↗</a>
        </div>
        <article class="pageView__article">${renderMarkdown(result.markdown)}</article>
      </div>`;
      node.querySelector('[data-web-mode="page"]')?.addEventListener('click', () => paintWebFrame(tab, target));
      node.querySelectorAll('[data-link]').forEach((link) => {
        link.addEventListener('click', (event) => {
          event.preventDefault();
          MB.navigate(link.dataset.link);
        });
      });
    } catch (error) {
      node.innerHTML = `<div class="pageView__inner"><div class="pageEmpty">
        <b>Текст не получен</b>
        <p>${MB.esc(MB.hostOf(target))} не ответил через прокси. Попробуйте ещё раз или откройте оригинал.</p>
        <p class="pageEmpty__diag">${MB.esc(String(error && error.message ? error.message : error).slice(0, 220))}</p>
        <button class="primaryBtn" type="button" data-web-retry>Повторить</button>
        <button class="pageView__mode" type="button" data-web-mode="page">◧ Показать страницу</button>
        <a href="${MB.esc(target)}" target="_blank" rel="noopener">Открыть в новой вкладке ↗</a>
      </div></div>`;
      node.querySelector('[data-web-retry]')?.addEventListener('click', () => MB.loadTextPage(tab, target));
      node.querySelector('[data-web-mode="page"]')?.addEventListener('click', () => paintWebFrame(tab, target));
    }

    tab.loading = false;
    MB.ui?.syncTabUi?.();
    MB.ui?.renderTabs?.();
    MB.ui?.syncTranslateState?.();
    MB.saveSession();
  };

  MB.loadPage = async (tab, url) => {
    if (!tab || !tab.node) return;
    const target = url || tab.url;
    if (!target) return;
    tab.loading = true;
    tab.translated = false;
    if (MB.IS_APP) {
      try {
        await tab.view?.loadURL?.(target);
      } catch {
        /* сообщение покажет did-fail-load */
      }
      tab.loading = false;
      return;
    }
    paintWebFrame(tab, target);
  };

  /* ── Главная страница и режимы вкладки ─────────────────── */

  MB.isHomeTab = (tab) => Boolean(tab) && !tab.url;

  MB.openHome = (options) => {
    const custom = String(MB.settings.homeUrl || '').trim();
    if (custom && !(options && options.builtin)) {
      MB.navigate(custom);
      return;
    }
    const tab = MB.activeTab();
    if (!tab) {
      MB.createTab('', { activate: true });
      return;
    }
    tab.url = '';
    tab.title = MB.HOME_TITLE;
    tab.favicon = '';
    tab.translated = false;
    tab.lang = '';
    tab.desktop = false;
    if (tab.node) tab.node.hidden = true;
    if (tab.view && MB.IS_APP) {
      try {
        tab.view.loadURL('about:blank');
      } catch {
        /* вкладка без webview */
      }
    }
    MB.selectTab(tab.id, { skipNavigate: true });
  };

  MB.toggleDesktopSite = (force) => {
    const tab = MB.activeTab();
    if (!tab || !tab.url) {
      MB.toast('Сначала откройте страницу');
      return false;
    }
    tab.desktop = typeof force === 'boolean' ? force : !tab.desktop;
    MB.settings.desktopSite = tab.desktop;
    MB.saveSettings();
    MB.applyViewSize(tab);
    MB.toast(tab.desktop ? 'Полная версия сайта включена' : 'Мобильная версия сайта');
    return tab.desktop;
  };

  MB.createPrivateTab = () => {
    const tab = MB.createTab('', { activate: true, private: true });
    MB.ui?.renderTabs?.();
    MB.toast('Режим InPrivate: история не сохраняется');
    return tab;
  };

  MB.share = async () => {
    const tab = MB.activeTab();
    const url = tab?.url || 'https://1metroharta.github.io/metrobrowser/';
    const title = tab?.title || 'Metrobrowser';
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return 'shared';
      }
      await navigator.clipboard.writeText(url);
      MB.toast('Ссылка скопирована — можно отправить');
      return 'copied';
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancel';
      try {
        await navigator.clipboard.writeText(url);
        MB.toast('Ссылка скопирована');
        return 'copied';
      } catch {
        MB.toast(url);
        return 'shown';
      }
    }
  };

  /* ── Удаление данных за период ─────────────────────────── */

  MB.dataCounts = () => ({
    history: MB.history.length,
    cache: MB.urlCache().length,
    bookmarks: MB.bookmarks.length,
    downloads: MB.downloads.length,
  });

  MB.clearData = (cutoffTs, parts) => {
    const cut = Number(cutoffTs) || 0;
    const scope = Object.assign({ history: true, cache: true, downloads: false, bookmarks: false }, parts || {});
    let removed = 0;
    if (scope.history) {
      const before = MB.history.length;
      MB.setHistory(MB.history.filter((item) => (item.ts || 0) < cut));
      removed += before - MB.history.length;
    }
    if (scope.cache) {
      const list = MB.urlCache().filter((item) => (item.ts || 0) < cut);
      if (list.length) MB.store.set('urlcache', list);
      removed += Math.max(0, MB.urlCache().length - list.length);
    }
    if (scope.downloads) {
      const list = MB.downloads.filter((item) => (item.ts || 0) < cut);
      MB.downloads = list;
      MB.store.set('downloads', list);
      removed += 1;
    }
    if (scope.bookmarks) {
      const list = MB.bookmarks.filter((item) => (item.ts || 0) < cut);
      removed += MB.bookmarks.length - list.length;
      MB.setBookmarks(list);
    }
    MB.ui?.renderBookmarksBar?.();
    MB.ui?.renderRecents?.();
    return removed;
  };

  MB.clearSiteData = () => {
    MB.setHistory([]);
    MB.store.del('urlcache');
    MB.store.del('session');
    MB.downloads = [];
    MB.store.del('downloads');
    MB.toast('История, кэш адресов и загрузки очищены');
  };

  MB.duplicateTab = (id) => {
    const tab = MB.tabs.get(id || activeId);
    if (!tab) return null;
    return MB.createTab(tab.url || '', { activate: true, private: tab.private });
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
      MB.toast('Убрано из избранного');
    } else {
      MB.setBookmarks([{ url: tab.url, title: tab.title || tab.url, ts: Date.now() }, ...MB.bookmarks]);
      MB.toast('Добавлено в избранное');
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

  let sessionTimer = 0;

  MB.saveSession = () => {
    if (MB.INCOGNITO) { MB.store.del('session'); return; }
    if (!MB.settings.saveSession) {
      MB.store.del('session');
      return;
    }
    clearTimeout(sessionTimer);
    sessionTimer = setTimeout(() => {
      const list = Array.from(MB.tabs.values()).filter((tab) => !tab.private);
      MB.store.set('session', {
        tabs: list.map((tab) => ({ url: tab.url || '', title: tab.title || '' })).slice(0, 12),
        active: list.findIndex((tab) => tab.id === activeId),
        savedAt: Date.now(),
      });
    }, 220);
  };

  MB.saveSessionNow = () => {
    clearTimeout(sessionTimer);
    const list = Array.from(MB.tabs.values()).filter((tab) => !tab.private);
    MB.store.set('session', {
      tabs: list.map((tab) => ({ url: tab.url || '', title: tab.title || '' })).slice(0, 12),
      active: list.findIndex((tab) => tab.id === activeId),
      savedAt: Date.now(),
    });
  };

  MB.restoreSession = () => {
    const session = MB.store.get('session', null);
    if (!MB.settings.saveSession || !session) return false;
    const saved = Array.isArray(session.tabs)
      ? session.tabs
      : Array.isArray(session.urls)
        ? session.urls.map((url) => ({ url, title: '' }))
        : [];
    const tabsToOpen = saved.filter((item) => item && (item.url || item.title)).slice(0, 10);
    if (!tabsToOpen.length) return false;

    /* Активная вкладка открывается сразу, остальные — по очереди: меньше
       одновременных загрузок, меньше шансов на падение при старте. */
    const activeIndex = Math.max(0, Math.min(Number(session.active) || 0, tabsToOpen.length - 1));
    const ordered = tabsToOpen.slice();
    if (activeIndex > 0) ordered.unshift(ordered.splice(activeIndex, 1)[0]);
    ordered.forEach((item, index) => {
      if (index === 0) {
        MB.createTab(item.url || '', { activate: true });
      } else {
        setTimeout(() => {
          if (!MB.tabs.size) return;
          MB.createTab(item.url || '', { activate: false });
        }, index * 240);
      }
    });
    return true;
  };

  window.addEventListener('pagehide', () => MB.saveSessionNow?.());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') MB.saveSessionNow?.();
  });

  /* ── Масштаб ───────────────────────────────────────────── */

  MB.updateZoomLabel = () => {
    const tab = MB.activeTab();
    const label = el.panelBody?.querySelector('[data-zoom-label]');
    if (label) label.textContent = `${Math.round((tab?.zoom || 1) * 100)}%`;
  };

  MB.changeZoom = (delta) => {
    const tab = MB.activeTab();
    if (!tab) return;
    tab.zoom = Math.min(3, Math.max(0.4, Math.round((tab.zoom + delta * 0.1) * 10) / 10));
    MB.applyViewSize(tab);
    MB.updateZoomLabel();
  };

  MB.resetZoom = () => {
    const tab = MB.activeTab();
    if (!tab) return;
    tab.zoom = 1;
    MB.applyViewSize(tab);
    MB.updateZoomLabel();
  };

  /* ── Загрузки ──────────────────────────────────────────── */

  MB.openDownload = (item) => {
    if (!item) return;
    const bridge = window.metrobrowser;
    if (item.path && bridge?.openPath) {
      bridge.openPath(item.path);
      return;
    }
    if (item.url) MB.createTab(item.url);
    else MB.toast('Файл сохранён в папку загрузок');
  };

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
        ts: Date.now(),
      };
      if (index === -1) MB.downloads.unshift(entry);
      else MB.downloads[index] = Object.assign({}, MB.downloads[index], entry);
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
