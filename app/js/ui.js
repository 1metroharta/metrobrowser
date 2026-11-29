/* Metrobrowser — интерфейс: вкладки, меню, шторки, поиск по странице,
   клавиатура и запуск. Работает поверх window.MB из app/js/core.js. */

(function () {
  'use strict';

  const MB = window.MB;
  if (!MB) return;

  const el = MB.el;
  const esc = MB.esc;
  const ui = (MB.ui = MB.ui || {});

  let toastTimer = 0;

  /* ── Вкладки ───────────────────────────────────────────── */

  ui.renderTabs = () => {
    el.tabs.innerHTML = '';
    for (const tab of MB.tabs.values()) {
      const node = document.createElement('div');
      node.className = `tab${tab.id === MB.activeId() ? ' is-active' : ''}`;
      node.dataset.tabId = String(tab.id);
      const letter = (tab.title || 'M').trim().charAt(0).toUpperCase() || 'M';
      node.innerHTML = `
        <span class="tab__favicon">${tab.favicon ? `<img src="${esc(tab.favicon)}" alt="">` : esc(letter)}</span>
        <span class="tab__title">${esc(tab.title || 'Новая вкладка')}</span>
        <button class="tab__close" type="button" aria-label="Закрыть вкладку">✕</button>`;
      node.addEventListener('click', (event) => {
        if (event.target.closest('.tab__close')) {
          event.stopPropagation();
          MB.closeTab(tab.id);
          return;
        }
        MB.selectTab(tab.id);
      });
      node.addEventListener('auxclick', (event) => {
        if (event.button === 1) MB.closeTab(tab.id);
      });
      el.tabs.append(node);
    }
  };

  ui.syncTabUi = () => {
    const tab = MB.activeTab();
    el.progress.hidden = !(tab && tab.loading);
    el.reload.innerHTML =
      tab && tab.loading
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };

  ui.syncNavButtons = () => {
    const tab = MB.activeTab();
    const view = tab && tab.view;
    el.back.disabled = !view || !view.canGoBack();
    el.forward.disabled = !view || !view.canGoForward();
    const bar = el.progress.firstElementChild;
    if (tab && tab.loading) {
      bar.style.width = '70%';
    } else {
      bar.style.width = '100%';
      setTimeout(() => {
        const current = MB.activeTab();
        if (!current || !current.loading) bar.style.width = '0';
      }, 260);
    }
  };

  ui.afterSelect = () => {
    const tab = MB.activeTab();
    const empty = !tab || !tab.url;
    el.newtab.hidden = !empty;
    if (empty) {
      ui.renderRecents();
      el.newtabInput.focus();
    }
    ui.syncNavButtons();
  };

  /* ── История и закладки на экране ──────────────────────── */

  ui.renderRecents = () => {
    if (!el.recents) return;
    const rows = MB.history.slice(0, 6);
    el.recents.hidden = rows.length === 0;
    el.recentsList.innerHTML = '';
    for (const item of rows) {
      const button = document.createElement('button');
      button.className = 'recent';
      button.type = 'button';
      button.innerHTML = `<span>${esc(item.title || item.url)}</span><small>${esc(MB.hostOf(item.url))}</small>`;
      button.addEventListener('click', () => MB.navigate(item.url));
      el.recentsList.append(button);
    }
  };

  ui.syncStar = () => {
    const tab = MB.activeTab();
    const on = Boolean(tab && tab.url && MB.isBookmarked(tab.url));
    el.star.style.color = on ? 'var(--amber)' : '';
    el.star.title = on ? 'Убрать из закладок (Ctrl+D)' : 'В закладки (Ctrl+D)';
    el.star.querySelector('path')?.setAttribute('fill', on ? 'currentColor' : 'none');
  };

  ui.renderBookmarksBar = () => {
    el.bookmarksBar.hidden = !MB.settings.showBookmarkBar || MB.bookmarks.length === 0;
    el.bookmarksBar.innerHTML = '';
    for (const item of MB.bookmarks.slice(0, 24)) {
      const chip = document.createElement('button');
      chip.className = 'bookmarkChip';
      chip.type = 'button';
      chip.title = item.url;
      chip.innerHTML = `<span>${esc(item.title || MB.hostOf(item.url))}</span>`;
      chip.addEventListener('click', () => MB.navigate(item.url));
      chip.addEventListener('auxclick', (event) => {
        if (event.button === 1) MB.createTab(item.url);
      });
      el.bookmarksBar.append(chip);
    }
  };

  /* ── Шторка со списками ────────────────────────────────── */

  const openSheet = (kind) => {
    closePanel();
    el.sheet.hidden = false;
    el.sheetTools.innerHTML = '';
    if (kind === 'history') renderHistorySheet();
    else if (kind === 'bookmarks') renderBookmarksSheet();
    else if (kind === 'downloads') renderDownloadsSheet();
    else if (kind === 'settings') renderSettingsSheet();
    else renderAboutSheet();
  };

  const closeSheet = () => {
    el.sheet.hidden = true;
    el.sheetBody.innerHTML = '';
  };

  const sheetAction = (label, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    el.sheetTools.append(button);
  };

  const listRow = (item, onOpen, onDelete) => {
    const row = document.createElement('div');
    row.className = 'row';
    const open = document.createElement('button');
    open.className = 'row__open';
    open.type = 'button';
    open.innerHTML = `<b>${esc(item.title || item.url)}</b><small>${esc(item.url)}</small>`;
    open.addEventListener('click', onOpen);
    const del = document.createElement('button');
    del.className = 'row__del';
    del.type = 'button';
    del.title = 'Удалить';
    del.textContent = '✕';
    del.addEventListener('click', onDelete);
    row.append(open, del);
    return row;
  };

  const renderHistorySheet = () => {
    el.sheetTitle.textContent = 'История';
    sheetAction('Очистить', () => {
      MB.setHistory([]);
      renderHistorySheet();
    });
    if (!MB.history.length) {
      el.sheetBody.innerHTML = '<p class="empty">Пока пусто. Всё, что вы открываете, появится здесь.</p>';
      return;
    }
    el.sheetBody.innerHTML = '';
    for (const item of MB.history.slice(0, 200)) {
      el.sheetBody.append(
        listRow(
          item,
          () => MB.navigate(item.url),
          () => {
            MB.setHistory(MB.history.filter((row) => row.url !== item.url));
            renderHistorySheet();
          },
        ),
      );
    }
  };

  const renderBookmarksSheet = () => {
    el.sheetTitle.textContent = 'Закладки';
    if (!MB.bookmarks.length) {
      el.sheetBody.innerHTML = '<p class="empty">Закладок нет. Нажмите звезду в адресной строке или Ctrl+D.</p>';
      return;
    }
    el.sheetBody.innerHTML = '';
    for (const item of MB.bookmarks) {
      el.sheetBody.append(
        listRow(
          item,
          () => MB.navigate(item.url),
          () => {
            MB.setBookmarks(MB.bookmarks.filter((row) => row.url !== item.url));
            renderBookmarksSheet();
          },
        ),
      );
    }
  };

  const renderDownloadsSheet = () => {
    el.sheetTitle.textContent = 'Загрузки';
    sheetAction('Открыть папку', () => window.metrobrowser?.openDownloads?.());
    if (!MB.downloads.length) {
      el.sheetBody.innerHTML = '<p class="empty">Файлы, которые вы скачаете, появятся здесь.</p>';
      return;
    }
    el.sheetBody.innerHTML = '';
    for (const item of MB.downloads.slice(0, 100)) {
      const state =
        item.state === 'done' ? 'скачано' : item.state === 'progress' ? `${Math.round((item.percent || 0) * 100)}%` : 'ошибка';
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<div class="row__main"><b>${esc(item.name || item.url)}</b><small>${esc(item.path || item.url)} · ${state}</small></div>`;
      el.sheetBody.append(row);
    }
  };

  ui.refreshDownloads = () => {
    if (!el.sheet.hidden && el.sheetTitle.textContent === 'Загрузки') renderDownloadsSheet();
  };

  const renderSettingsSheet = () => {
    el.sheetTitle.textContent = 'Настройки';
    el.sheetBody.innerHTML = `
      <div class="settingsGroup">
        <h3>Поиск</h3>
        <div class="field">
          <label for="engineSelect">Поисковая система</label>
          <select id="engineSelect">
            ${Object.entries(MB.ENGINES)
              .map(
                ([key, value]) =>
                  `<option value="${key}"${key === MB.settings.engine ? ' selected' : ''}>${esc(value.name)}</option>`,
              )
              .join('')}
          </select>
          <span class="field__hint">MetroSearch — поисковик проекта Metrobrowser по умолчанию.</span>
        </div>
      </div>
      <div class="settingsGroup">
        <h3>Внешний вид</h3>
        <label class="toggle"><span>Показывать панель закладок</span><input type="checkbox" id="setBookmarks"${MB.settings.showBookmarkBar ? ' checked' : ''}></label>
        <label class="toggle"><span>Сохранять открытые вкладки между запусками</span><input type="checkbox" id="setSession"${MB.settings.saveSession ? ' checked' : ''}></label>
      </div>
      <div class="settingsGroup">
        <h3>Данные</h3>
        <div class="field">
          <span class="field__hint">История: ${MB.history.length} записей · закладки: ${MB.bookmarks.length}</span>
        </div>
        <label class="toggle"><span>Удалить историю и закладки</span><button type="button" id="wipeData" style="padding:5px 10px;border:1px solid var(--line);border-radius:8px">Удалить</button></label>
      </div>`;

    document.getElementById('engineSelect').addEventListener('change', (event) => {
      MB.settings.engine = event.target.value;
      MB.store.set('settings', MB.settings);
      if (el.engineLabel) el.engineLabel.textContent = MB.engine().name;
      MB.toast(`Поиск: ${MB.engine().name}`);
    });
    document.getElementById('setBookmarks').addEventListener('change', (event) => {
      MB.settings.showBookmarkBar = event.target.checked;
      MB.store.set('settings', MB.settings);
      ui.renderBookmarksBar();
    });
    document.getElementById('setSession').addEventListener('change', (event) => {
      MB.settings.saveSession = event.target.checked;
      MB.store.set('settings', MB.settings);
      MB.saveSession();
    });
    document.getElementById('wipeData').addEventListener('click', () => {
      MB.setHistory([]);
      MB.setBookmarks([]);
      renderSettingsSheet();
      MB.toast('История и закладки удалены');
    });
  };

  const renderAboutSheet = () => {
    el.sheetTitle.textContent = 'О Metrobrowser';
    el.sheetBody.innerHTML = `
      <div class="settingsGroup">
        <div class="field">
          <b style="font-size:15px">Metrobrowser 1.0</b>
          <span class="field__hint">Браузер проекта Metro. Вкладки, закладки, история, загрузки,
          поиск по странице, масштаб и тема. Основная поисковая система — MetroSearch.</span>
        </div>
        <div class="field">
          <span class="field__hint">Платформа: ${esc(navigator.platform || 'unknown')} · Electron ${esc(
            window.metrobrowser?.versions?.electron || '—',
          )} · Chromium ${esc(window.metrobrowser?.versions?.chrome || '—')}</span>
        </div>
      </div>
      <p class="empty">MetroSearch · MetroChat · сайт проекта на GitHub Pages</p>`;
  };

  /* ── Меню ──────────────────────────────────────────────── */

  const togglePanel = (force) => {
    const open = force !== undefined ? force : el.panel.hidden;
    el.panel.hidden = !open;
    el.menu.setAttribute('aria-expanded', String(open));
  };

  const closePanel = () => {
    el.panel.hidden = true;
    el.menu.setAttribute('aria-expanded', 'false');
  };

  /* ── Поиск по странице ─────────────────────────────────── */

  const toggleFind = (force) => {
    const open = force !== undefined ? force : el.findbar.hidden;
    el.findbar.hidden = !open;
    if (open) {
      el.findInput.focus();
      el.findInput.select();
    } else {
      MB.activeTab()?.view?.stopFindInPage?.('clearSelection');
      el.findCount.textContent = '';
    }
  };

  const findInPage = (backwards) => {
    const tab = MB.activeTab();
    if (!tab?.view) return;
    const text = el.findInput.value;
    if (!text) {
      tab.view.stopFindInPage('clearSelection');
      el.findCount.textContent = '';
      return;
    }
    tab.view.findInPage(text, { forward: !backwards, findNext: Boolean(tab.findMatch) });
    tab.findMatch = text;
  };

  /* ── События интерфейса ────────────────────────────────── */

  function bindUi() {
    el.newTab.addEventListener('click', () => MB.createTab('', { activate: true }));

    el.back.addEventListener('click', () => MB.activeTab()?.view?.goBack());
    el.forward.addEventListener('click', () => MB.activeTab()?.view?.goForward());
    el.reload.addEventListener('click', () => {
      const tab = MB.activeTab();
      if (!tab?.view) return;
      if (tab.loading) tab.view.stop();
      else tab.view.reload();
    });
    el.home.addEventListener('click', () => MB.goHome());
    el.star.addEventListener('click', () => MB.toggleBookmark());

    el.menu.addEventListener('click', (event) => {
      event.stopPropagation();
      togglePanel();
    });

    el.panel.addEventListener('click', (event) => {
      const zoomBtn = event.target.closest('[data-zoom]');
      if (zoomBtn) {
        MB.changeZoom(Number(zoomBtn.dataset.zoom));
        return;
      }
      const themeBtn = event.target.closest('[data-theme-set]');
      if (themeBtn) {
        MB.settings.theme = themeBtn.dataset.themeSet;
        MB.store.set('settings', MB.settings);
        MB.applyTheme();
        return;
      }
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (!action) return;
      closePanel();
      if (action === 'newtab') MB.createTab('', { activate: true });
      else if (action === 'metrosearch') MB.navigate(MB.ENGINES.metrosearch.home);
      else if (action === 'find') toggleFind(true);
      else openSheet(action);
    });

    document.addEventListener('click', (event) => {
      if (!el.panel.hidden && !event.target.closest('#panel') && !event.target.closest('#menuBtn')) closePanel();
      if (!el.suggest.hidden && !event.target.closest('.omni')) MB.closeSuggest();
    });

    el.omniForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = el.omni.value.trim();
      if (!value) return;
      if (MB.suggestActiveIndex() >= 0) {
        MB.pickSuggest(MB.suggestActiveIndex());
        return;
      }
      MB.navigate(value);
    });

    el.omni.addEventListener('input', () => MB.buildSuggest(el.omni.value));
    el.omni.addEventListener('focus', () => {
      el.omni.select();
      if (el.omni.value.trim()) MB.buildSuggest(el.omni.value);
    });
    el.omni.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        MB.moveSuggest(event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'Escape') {
        if (!el.suggest.hidden) MB.closeSuggest();
        else el.omni.blur();
      }
    });

    el.suggest.addEventListener('click', (event) => {
      const item = event.target.closest('[data-index]');
      if (item) MB.pickSuggest(Number(item.dataset.index));
    });

    el.newtabForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = el.newtabInput.value.trim();
      if (value) MB.navigate(value);
    });

    el.shortcuts.innerHTML = MB.SHORTCUTS.map(
      (item) => `<a class="shortcut" href="${esc(item.url)}" data-url="${esc(item.url)}" data-tone="${item.tone}">
        <b>${esc(item.letter)}</b><span>${esc(item.title)}</span></a>`,
    ).join('');

    el.shortcuts.addEventListener('click', (event) => {
      const link = event.target.closest('[data-url]');
      if (!link) return;
      event.preventDefault();
      MB.navigate(link.dataset.url);
    });

    el.findInput.addEventListener('input', () => findInPage(false));
    el.findInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        findInPage(event.shiftKey);
      } else if (event.key === 'Escape') {
        toggleFind(false);
      }
    });
    el.findPrev.addEventListener('click', () => findInPage(true));
    el.findNext.addEventListener('click', () => findInPage(false));
    el.findClose.addEventListener('click', () => toggleFind(false));

    el.sheet.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-sheet]')) closeSheet();
    });

    window.addEventListener('mb:open-tab', (event) => {
      if (event.detail) MB.createTab(String(event.detail));
    });

    window.addEventListener('keydown', (event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (event.key === 'F5' || (mod && key === 'r')) {
        event.preventDefault();
        const tab = MB.activeTab();
        if (tab?.view) tab.view.reload();
        return;
      }
      if (mod && key === 't') {
        event.preventDefault();
        MB.createTab('', { activate: true });
        return;
      }
      if (mod && key === 'w') {
        event.preventDefault();
        const id = MB.activeId();
        if (id) MB.closeTab(id);
        return;
      }
      if (mod && key === 'l') {
        event.preventDefault();
        el.omni.focus();
        el.omni.select();
        return;
      }
      if (mod && key === 'd') {
        event.preventDefault();
        MB.toggleBookmark();
        return;
      }
      if (mod && key === 'f') {
        event.preventDefault();
        toggleFind(true);
        return;
      }
      if (mod && key === 'h') {
        event.preventDefault();
        openSheet('history');
        return;
      }
      if (mod && key === 'b') {
        event.preventDefault();
        openSheet('bookmarks');
        return;
      }
      if (mod && key === 'j') {
        event.preventDefault();
        openSheet('downloads');
        return;
      }
      if (mod && (key === '+' || key === '=')) {
        event.preventDefault();
        MB.changeZoom(1);
        return;
      }
      if (mod && key === '-') {
        event.preventDefault();
        MB.changeZoom(-1);
        return;
      }
      if (mod && key === '0') {
        event.preventDefault();
        MB.resetZoom();
        return;
      }
      if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault();
        MB.activeTab()?.view?.goBack();
        return;
      }
      if (event.altKey && event.key === 'ArrowRight') {
        event.preventDefault();
        MB.activeTab()?.view?.goForward();
        return;
      }
      if (event.key === 'Escape') {
        if (!el.panel.hidden) closePanel();
        else if (!el.sheet.hidden) closeSheet();
        else if (!el.findbar.hidden) toggleFind(false);
        else if (!el.suggest.hidden) MB.closeSuggest();
      }
    });
  }

  /* ── Запуск ────────────────────────────────────────────── */

  MB.applyTheme();
  bindUi();
  MB.bindDownloads();
  ui.renderBookmarksBar();
  ui.renderRecents();
  if (el.engineLabel) el.engineLabel.textContent = MB.engine().name;
  if (el.runtimeNote) el.runtimeNote.hidden = MB.IS_APP;

  if (!MB.restoreSession()) MB.createTab('', { activate: true });

  const params = new URLSearchParams(location.search);
  if (params.get('q')) MB.navigate(params.get('q'));

  window.metrobrowser?.ready?.();

  /* Служебное: сброс таймера уведомлений при выгрузке. */
  window.addEventListener('pagehide', () => clearTimeout(toastTimer));
})();
