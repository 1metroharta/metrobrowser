/* Metrobrowser — ядро: состояние, вкладки, навигация, история, закладки.
   Всё, что нужно слою интерфейса, лежит в объекте window.MB. */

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

  MB.SHORTCUTS = [
    { title: 'MetroSearch', url: 'https://1metroharta.github.io/metrosearch/', tone: 'red', letter: 'M' },
    { title: 'MetroChat', url: 'https://1metroharta.github.io/metrochat/', tone: 'ink', letter: 'C' },
    { title: 'Википедия', url: 'https://ru.wikipedia.org/', tone: 'ink', letter: 'W' },
    { title: 'Карты', url: 'https://www.openstreetmap.org/', tone: 'amber', letter: 'O' },
    { title: 'Погода', url: 'https://open-meteo.com/', tone: 'amber', letter: '°' },
    { title: 'Metrobrowser', url: 'https://1metroharta.github.io/metrobrowser/', tone: 'red', letter: 'B' },
  ];

  MB.IS_APP = typeof window.metrobrowser === 'object' && window.metrobrowser !== null;
  MB.HISTORY_LIMIT = 600;
  MB.HOME_TITLE = 'Главная страница';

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
    newTab: $('newTabBtn'),
    mobileTab: $('mobileTab'),
    mobileTabIcon: $('mobileTabIcon'),
    mobileTabCount: $('mobileTabCount'),
    back: $('backBtn'),
    forward: $('forwardBtn'),
    reload: $('reloadBtn'),
    home: $('homeBtn'),
    omniForm: $('omniForm'),
    omni: $('omni'),
    suggest: $('suggest'),
    star: $('starBtn'),
    menu: $('menuBtn'),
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
    dock: $('dock'),
    dockPanel: $('dockPanel'),
    dockView: $('dockView'),
    dockViewTitle: $('dockViewTitle'),
    dockViewBody: $('dockViewBody'),
    dockViewTools: $('dockViewTools'),
    dockBack: $('dockBack'),
    dockVersion: $('dockVersion'),
    dockBookmarksBar: $('dockBookmarksBar'),
    zoomValue: $('zoomValue'),
    toast: $('toast'),
    themeSeg: $('themeSeg'),
    engineLabel: document.querySelector('.omni__engine span'),
  };

  const el = MB.el;
  MB.settings = Object.assign(
    { theme: 'system', engine: 'metrosearch', showBookmarkBar: true, saveSession: true },
    MB.store.get('settings', {}),
  );

  MB.history = MB.store.get('history', []);
  MB.bookmarks = MB.store.get('bookmarks', []);
  MB.downloads = MB.store.get('downloads', []);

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
      if (url) {
        tab.title = view.getTitle() || url;
      } else {
        tab.title = MB.HOME_TITLE;
        tab.favicon = '';
      }
      if (tab === MB.activeTab()) {
        el.omni.value = url;
        MB.ui?.showHome?.(!url);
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
    MB.updateZoomLabel();
    el.omni.value = skipNavigate ? '' : tab.url || '';
    if (!tab.url) el.omni.placeholder = MB.HOME_TITLE;
    document.title = tab.title ? `${tab.title} — Metrobrowser` : 'Metrobrowser';
    MB.ui?.afterSelect?.();
  };

  MB.closeTab = (id) => {
    const tab = MB.tabs.get(id);
    if (!tab) return;
    if (tab.view) tab.view.remove();
    MB.tabs.delete(id);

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

  /* ── Адреса и поиск ────────────────────────────────────── */

  MB.looksLikeUrl = (raw) => {
    const value = raw.trim();
    if (!value || /\s/.test(value)) return false;
    if (/^(https?|file):\/\//i.test(value)) return true;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?|#)/i.test(value)) return true;
    return /^localhost(:\d+)?(\/|$)/i.test(value);
  };

  MB.toUrl = (raw) => {
    const value = raw.trim();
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
    MB.ui?.renderTabs?.();
    MB.saveSession();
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

  MB.copyAddress = async () => {
    const tab = MB.activeTab();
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

  /* ── Подсказки в адресной строке ───────────────────────── */

  let suggestRows = [];
  let suggestActive = -1;

  MB.closeSuggest = () => {
    el.suggest.hidden = true;
    el.suggest.innerHTML = '';
    suggestRows = [];
    suggestActive = -1;
  };

  MB.paintSuggest = () => {
    el.suggest.innerHTML = suggestRows
      .map((row, index) => {
        const icon =
          row.kind === 'history'
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.6V12l3.1 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
            : row.kind === 'bookmark'
              ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.6 2.3 4.6 5.1.8-3.7 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.6 10l5.1-.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
              : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.8 15.8 21 21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
        return `<li class="suggest__item${index === suggestActive ? ' is-active' : ''}" data-index="${index}">
          <button type="button">${icon}<span>${MB.esc(row.title)}${row.hint ? `<small>${MB.esc(row.hint)}</small>` : ''}</span></button>
        </li>`;
      })
      .join('');
    el.suggest.hidden = suggestRows.length === 0;
  };

  MB.buildSuggest = (raw) => {
    const value = raw.trim();
    if (!value) {
      MB.closeSuggest();
      return;
    }
    const needle = value.toLowerCase();
    const rows = [{ kind: 'search', title: value, hint: `Искать в ${MB.engine().name}`, value }];
    const seen = new Set();

    for (const item of MB.bookmarks) {
      if (!item.url.toLowerCase().includes(needle) && !item.title.toLowerCase().includes(needle)) continue;
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      rows.push({ kind: 'bookmark', title: item.title || item.url, hint: item.url, value: item.url });
      if (rows.length >= 4) break;
    }
    for (const item of MB.history) {
      if (rows.length >= 7) break;
      if (!item.url.toLowerCase().includes(needle) && !(item.title || '').toLowerCase().includes(needle)) continue;
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      rows.push({ kind: 'history', title: item.title || item.url, hint: item.url, value: item.url });
    }
    if (MB.looksLikeUrl(value)) {
      rows.unshift({ kind: 'url', title: value, hint: 'Открыть адрес', value });
    }

    suggestRows = rows.slice(0, 7);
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
    const value = row.kind === 'search' ? MB.engine().build(row.value) : row.value;
    el.omni.value = row.kind === 'search' ? row.title : row.value;
    MB.closeSuggest();
    MB.navigate(value);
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
      return url;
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
