/* Metrobrowser — интерфейс версии 1.1: вкладки-карточки, мобильная панель,
   меню из правого нижнего угла, полноэкранные разделы. Работает поверх window.MB. */

(function () {
  'use strict';

  const MB = window.MB;
  if (!MB) return;

  const el = MB.el;
  const esc = MB.esc;
  const ui = (MB.ui = MB.ui || {});

  /* ── Вкладки: полоса и мобильная иконка ─────────────────── */

  const initial = (tab) => (tab && tab.title ? tab.title.trim().charAt(0).toUpperCase() : 'M') || 'M';

  const faviconMarkup = (tab) =>
    tab && tab.favicon
      ? `<img src="${esc(tab.favicon)}" alt="">`
      : esc(initial(tab));

  ui.renderTabs = () => {
    if (el.tabs) {
      el.tabs.innerHTML = '';
      for (const tab of MB.tabs.values()) {
        const node = document.createElement('div');
        node.className = `tab${tab.id === MB.activeId() ? ' is-active' : ''}`;
        node.dataset.tabId = String(tab.id);
        node.innerHTML = `
          <span class="tab__favicon">${faviconMarkup(tab)}</span>
          <span class="tab__title">${esc(tab.title || MB.HOME_TITLE)}</span>
          ${tab.loading ? '<span class="tab__dot" title="Загружается"></span>' : ''}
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
    }

    const tab = MB.activeTab();
    if (el.mobileTabIcon) el.mobileTabIcon.innerHTML = tab && tab.url ? faviconMarkup(tab) : '⌂';
    if (el.mobileTabCount) el.mobileTabCount.textContent = String(MB.tabs.size);
    if (el.tabCount) el.tabCount.textContent = String(MB.tabs.size);
    if (el.tabspane && !el.tabspane.hidden) ui.renderTabCards();
  };

  ui.syncTabUi = () => {
    const tab = MB.activeTab();
    if (el.progress) el.progress.hidden = !(tab && tab.loading);
    if (!el.reload) return;
    el.reload.innerHTML =
      tab && tab.loading
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    ui.renderTabs();
  };

  ui.syncNavButtons = () => {
    const tab = MB.activeTab();
    const view = tab && tab.view;
    if (el.back) el.back.disabled = !view || !view.canGoBack();
    if (el.forward) el.forward.disabled = !view || !view.canGoForward();
    const bar = el.progress?.firstElementChild;
    if (!bar) return;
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

  /* ── Главная страница внутри браузера ──────────────────── */

  ui.showHome = (visible) => {
    if (el.homeWrap) el.homeWrap.hidden = !visible;
  };

  ui.postRecents = () => {
    const frame = el.homeFrame;
    if (!frame || !frame.contentWindow) return;
    const items = MB.history.slice(0, 6).map((item) => ({ url: item.url, title: item.title }));
    try {
      frame.contentWindow.postMessage({ source: 'mb', type: 'recents', items }, '*');
    } catch {
      /* iframe ещё не готов */
    }
  };

  ui.afterSelect = () => {
    const tab = MB.activeTab();
    const home = !tab || !tab.url;
    ui.showHome(home);
    if (home) {
      if (el.omni) {
        el.omni.value = '';
        el.omni.placeholder = MB.HOME_TITLE;
      }
      ui.postRecents();
    }
    ui.syncNavButtons();
    ui.renderTabs();
  };

  /* ── Вкладки-карточки ──────────────────────────────────── */

  const floatingMenu = (anchor, items) => {
    document.querySelectorAll('.floatMenu').forEach((node) => node.remove());
    const menu = document.createElement('div');
    menu.className = 'floatMenu';
    menu.innerHTML = items
      .map(
        (item) =>
          `<button type="button" data-act="${item.act}"${item.danger ? ' class="is-danger"' : ''}>${esc(item.label)}</button>`,
      )
      .join('');
    document.body.append(menu);
    const box = anchor.getBoundingClientRect();
    const width = 210;
    menu.style.left = `${Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8)}px`;
    menu.style.top = `${Math.max(8, Math.min(box.bottom + 6, window.innerHeight - menu.offsetHeight - 8))}px`;
    menu.addEventListener('click', (event) => {
      const button = event.target.closest('[data-act]');
      if (!button) return;
      const item = items.find((row) => row.act === button.dataset.act);
      menu.remove();
      item?.run?.();
    });
    return menu;
  };

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.floatMenu') && !event.target.closest('[data-tab-more]')) {
      document.querySelectorAll('.floatMenu').forEach((node) => node.remove());
    }
  });

  ui.renderTabCards = () => {
    if (!el.tabCards) return;
    el.tabCards.innerHTML = '';
    for (const tab of MB.tabs.values()) {
      const card = document.createElement('article');
      card.className = `tabCard${tab.id === MB.activeId() ? ' is-active' : ''}`;
      card.tabIndex = 0;
      card.dataset.tabId = String(tab.id);
      card.innerHTML = `
        <div class="tabCard__top">
          <span class="tabCard__favicon">${faviconMarkup(tab)}</span>
          <span class="tabCard__host">${esc(tab.url ? MB.hostOf(tab.url) : 'начало')}</span>
        </div>
        <div class="tabCard__title">${esc(tab.title || MB.HOME_TITLE)}</div>
        <div class="tabCard__preview" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <button class="tabCard__more" type="button" data-tab-more="${tab.id}" aria-label="Действия с вкладкой">⋯</button>
        <button class="tabCard__close" type="button" data-tab-close="${tab.id}" aria-label="Закрыть вкладку">✕</button>`;

      card.addEventListener('click', (event) => {
        if (event.target.closest('[data-tab-more]')) {
          event.stopPropagation();
          ui.openTabMenu(tab, event.target.closest('[data-tab-more]'));
          return;
        }
        if (event.target.closest('[data-tab-close]')) {
          event.stopPropagation();
          MB.closeTab(tab.id);
          return;
        }
        MB.selectTab(tab.id);
        ui.closeTabs();
      });
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          MB.selectTab(tab.id);
          ui.closeTabs();
        }
      });
      el.tabCards.append(card);
    }
  };

  ui.openTabMenu = (tab, anchor) => {
    floatingMenu(anchor, [
      { act: 'duplicate', label: 'Дублировать вкладку', run: () => MB.duplicateTab(tab.id) },
      { act: 'reload', label: 'Обновить', run: () => tab.view?.reload() },
      {
        act: 'bookmark',
        label: tab.url && MB.isBookmarked(tab.url) ? 'Убрать из закладок' : 'Добавить в закладки',
        run: () => {
          MB.selectTab(tab.id);
          MB.toggleBookmark();
        },
      },
      { act: 'copy', label: 'Копировать адрес', run: () => tab.url && navigator.clipboard?.writeText(tab.url).catch(() => {}) },
      { act: 'others', label: 'Закрыть другие вкладки', run: () => {
        for (const other of Array.from(MB.tabs.values())) if (other.id !== tab.id) MB.closeTab(other.id);
      } },
      { act: 'close', label: 'Закрыть вкладку', danger: true, run: () => MB.closeTab(tab.id) },
    ]);
  };

  ui.openTabs = () => {
    if (!el.tabspane) return;
    el.tabspane.hidden = false;
    ui.renderTabCards();
  };

  ui.closeTabs = () => {
    if (el.tabspane) el.tabspane.hidden = true;
    document.querySelectorAll('.floatMenu').forEach((node) => node.remove());
  };

  /* ── Меню из угла ──────────────────────────────────────── */

  let dockOpen = false;
  let dockTimer = 0;

  ui.dockIsOpen = () => dockOpen;

  ui.openDock = () => {
    if (!el.dock) return;
    clearTimeout(dockTimer);
    el.dock.hidden = false;
    dockOpen = true;
    ui.dockView(null);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => el.dock.classList.add('is-open'));
    });
    el.menu?.setAttribute('aria-expanded', 'true');
    ui.syncDockControls();
  };

  ui.closeDock = () => {
    if (!el.dock || !dockOpen) return;
    dockOpen = false;
    el.dock.classList.remove('is-open');
    el.dock.classList.remove('is-dragging');
    el.menu?.setAttribute('aria-expanded', 'false');
    clearTimeout(dockTimer);
    dockTimer = setTimeout(() => {
      if (dockOpen) return;
      el.dock.hidden = true;
      el.dockPanel.style.transform = '';
      el.dockPanel.style.opacity = '';
      ui.dockView(null);
    }, 400);
  };

  ui.toggleDock = () => (dockOpen ? ui.closeDock() : ui.openDock());

  ui.syncDockControls = () => {
    if (el.dockVersion) el.dockVersion.textContent = '1.1';
    if (el.dockBookmarksBar) el.dockBookmarksBar.checked = Boolean(MB.settings.showBookmarkBar);
    el.themeSeg?.querySelectorAll('[data-theme-set]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.themeSet === MB.settings.theme);
    });
    MB.updateZoomLabel();
  };

  /* Жест: тянем меню вниз-вправо — оно закрывается. */
  const bindDockGesture = () => {
    if (!el.dockPanel) return;
    let start = null;

    el.dockPanel.addEventListener('pointerdown', (event) => {
      if (!dockOpen) return;
      if (event.target.closest('button, a, input, select, label')) return;
      start = { x: event.clientX, y: event.clientY, t: Date.now() };
    });

    el.dockPanel.addEventListener('pointermove', (event) => {
      if (!start) return;
      const dx = Math.max(0, event.clientX - start.x);
      const dy = Math.max(0, event.clientY - start.y);
      if (dx + dy < 6) return;
      el.dock.classList.add('is-dragging');
      const shift = Math.min(160, Math.max(dx, dy));
      el.dockPanel.style.transform = `translate(${Math.min(60, dx * 0.35)}px, ${shift}px)`;
      el.dockPanel.style.opacity = String(Math.max(0.4, 1 - shift / 320));
    });

    const finish = (event) => {
      if (!start) return;
      const dx = Math.max(0, event.clientX - start.x);
      const dy = Math.max(0, event.clientY - start.y);
      const quick = Date.now() - start.t < 420;
      start = null;
      el.dock.classList.remove('is-dragging');
      if (dy > 90 || (quick && dy > 34) || dx > 140) {
        ui.closeDock();
        return;
      }
      el.dockPanel.style.transform = '';
      el.dockPanel.style.opacity = '';
    };

    el.dockPanel.addEventListener('pointerup', finish);
    el.dockPanel.addEventListener('pointercancel', finish);
  };

  /* ── Разделы меню ──────────────────────────────────────── */

  const dockAction = (label, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    el.dockViewTools.append(button);
  };

  ui.dockView = (name) => {
    if (!el.dockPanel) return;
    if (!name) {
      el.dockPanel.classList.remove('is-view');
      el.dockView.hidden = true;
      el.dockViewTools.innerHTML = '';
      el.dockViewBody.innerHTML = '';
      return;
    }
    el.dockPanel.classList.add('is-view');
    el.dockView.hidden = false;
    el.dockViewTools.innerHTML = '';
    el.dockViewBody.innerHTML = '';
    const title = {
      history: 'История',
      bookmarks: 'Закладки',
      downloads: 'Загрузки',
      settings: 'Настройки',
      about: 'О браузере',
      appearance: 'Оформление',
    }[name];
    el.dockViewTitle.textContent = title || 'Metrobrowser';
    if (name === 'history') renderHistory();
    else if (name === 'bookmarks') renderBookmarks();
    else if (name === 'downloads') renderDownloads();
    else if (name === 'settings' || name === 'appearance') renderSettings();
    else if (name === 'about') renderAbout();
  };

  const listItem = (item, onOpen, onDelete) => {
    const row = document.createElement('div');
    row.className = 'dockItem';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'dockItem__open';
    open.style.cssText = 'display:flex;align-items:center;gap:11px;flex:1;min-width:0;text-align:left';
    open.innerHTML = `
      <span class="dockItem__icon">${esc((item.title || MB.hostOf(item.url)).trim().charAt(0).toUpperCase() || '•')}</span>
      <span class="dockItem__main"><b>${esc(item.title || item.url)}</b><small>${esc(item.url)}</small></span>`;
    open.addEventListener('click', onOpen);
    row.append(open);
    if (onDelete) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'dockItem__x';
      remove.title = 'Удалить';
      remove.textContent = '✕';
      remove.addEventListener('click', onDelete);
      row.append(remove);
    }
    return row;
  };

  const renderHistory = () => {
    dockAction('Очистить', () => {
      MB.setHistory([]);
      renderHistory();
    });
    if (!MB.history.length) {
      el.dockViewBody.innerHTML = '<p class="dockEmpty">Пока пусто. Всё, что вы открываете, появится здесь.</p>';
      return;
    }
    for (const item of MB.history.slice(0, 200)) {
      el.dockViewBody.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closeDock();
          },
          () => {
            MB.setHistory(MB.history.filter((row) => row.url !== item.url));
            renderHistory();
          },
        ),
      );
    }
  };

  const renderBookmarks = () => {
    if (!MB.bookmarks.length) {
      el.dockViewBody.innerHTML = '<p class="dockEmpty">Закладок нет. Нажмите звезду в адресной строке или Ctrl+D.</p>';
      return;
    }
    for (const item of MB.bookmarks) {
      el.dockViewBody.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closeDock();
          },
          () => {
            MB.setBookmarks(MB.bookmarks.filter((row) => row.url !== item.url));
            renderBookmarks();
          },
        ),
      );
    }
  };

  const renderDownloads = () => {
    dockAction('Открыть папку', () => window.metrobrowser?.openDownloads?.());
    if (!MB.downloads.length) {
      el.dockViewBody.innerHTML = '<p class="dockEmpty">Файлы, которые вы скачаете, появятся здесь.</p>';
      return;
    }
    for (const item of MB.downloads.slice(0, 100)) {
      const state =
        item.state === 'done'
          ? 'скачано'
          : item.state === 'progress'
            ? `${Math.round((item.percent || 0) * 100)}%`
            : 'ошибка';
      const row = document.createElement('div');
      row.className = 'dockItem';
      row.innerHTML = `<span class="dockItem__icon">↓</span>
        <span class="dockItem__main"><b>${esc(item.name || item.url)}</b><small>${esc(item.path || item.url)} · ${state}</small></span>`;
      el.dockViewBody.append(row);
    }
  };

  ui.refreshDownloads = () => {
    if (dockOpen && el.dockPanel.classList.contains('is-view') && el.dockViewTitle.textContent === 'Загрузки') {
      renderDownloads();
    }
  };

  const renderSettings = () => {
    el.dockViewBody.innerHTML = `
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
      <div class="aboutRows">
        <label class="aboutRow" style="cursor:pointer">
          <span>Панель закладок</span>
          <span class="switch"><input type="checkbox" id="setBookmarkBar"${MB.settings.showBookmarkBar ? ' checked' : ''}><i></i></span>
        </label>
        <label class="aboutRow" style="cursor:pointer">
          <span>Сохранять вкладки между запусками</span>
          <span class="switch"><input type="checkbox" id="setSession"${MB.settings.saveSession ? ' checked' : ''}><i></i></span>
        </label>
      </div>
      <div class="field">
        <span class="field__hint">История: ${MB.history.length} записей · закладки: ${MB.bookmarks.length} · загрузки: ${MB.downloads.length}</span>
      </div>
      <button class="dangerBtn" type="button" id="wipeData">Удалить историю и закладки</button>`;

    el.dockViewBody.querySelector('#engineSelect').addEventListener('change', (event) => {
      MB.settings.engine = event.target.value;
      MB.store.set('settings', MB.settings);
      if (el.engineLabel) el.engineLabel.textContent = MB.engine().name;
      MB.toast(`Поиск: ${MB.engine().name}`);
    });
    el.dockViewBody.querySelector('#setBookmarkBar').addEventListener('change', (event) => {
      MB.settings.showBookmarkBar = event.target.checked;
      MB.store.set('settings', MB.settings);
      ui.renderBookmarksBar();
      ui.syncDockControls();
    });
    el.dockViewBody.querySelector('#setSession').addEventListener('change', (event) => {
      MB.settings.saveSession = event.target.checked;
      MB.store.set('settings', MB.settings);
      MB.saveSession();
    });
    el.dockViewBody.querySelector('#wipeData').addEventListener('click', () => {
      MB.setHistory([]);
      MB.setBookmarks([]);
      renderSettings();
      MB.toast('История и закладки удалены');
    });
  };

  const renderAbout = () => {
    const versions = window.metrobrowser?.versions || {};
    el.dockViewBody.innerHTML = `
      <div class="aboutHero">
        <svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="13" fill="#111318"/><path d="M10 31 L19 17 L28 31 L36 17" fill="none" stroke="#f6f4ee" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="31" r="3.4" fill="#d8321f"/><circle cx="36" cy="17" r="3.4" fill="#e8a013"/></svg>
        <b>Metrobrowser 1.1</b>
        <span>Браузер проекта Metro · открытый код</span>
      </div>
      <div class="aboutRows">
        <div class="aboutRow"><span>Поиск по умолчанию</span><b>MetroSearch</b></div>
        <div class="aboutRow"><span>Платформа</span><b>${esc(navigator.platform || 'Windows')}</b></div>
        <div class="aboutRow"><span>Electron</span><b>${esc(versions.electron || '—')}</b></div>
        <div class="aboutRow"><span>Chromium</span><b>${esc(versions.chrome || '—')}</b></div>
        <div class="aboutRow"><span>Главная страница</span><b>встроена, работает офлайн</b></div>
      </div>
      <p class="field__hint" style="padding:0 4px">
        Вкладки-карточки, меню из угла, закреплённые страницы и обои — новое в 1.1.
        Оболочка: Electron. Движок: Chromium. Данные не покидают устройство.
      </p>
      <div class="aboutLinks">
        <button type="button" data-open="https://1metroharta.github.io/metrobrowser/">Сайт проекта</button>
        <button type="button" data-open="https://1metroharta.github.io/metrosearch/">MetroSearch</button>
        <button type="button" data-open="https://github.com/1metroharta/metrobrowser">Исходный код</button>
      </div>`;
    el.dockViewBody.querySelectorAll('[data-open]').forEach((button) => {
      button.addEventListener('click', () => {
        MB.createTab(button.dataset.open);
        ui.closeDock();
      });
    });
  };

  /* ── Закладки под адресной строкой ─────────────────────── */

  ui.renderBookmarksBar = () => {
    if (!el.bookmarksBar) return;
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

  ui.syncStar = () => {
    const tab = MB.activeTab();
    const on = Boolean(tab && tab.url && MB.isBookmarked(tab.url));
    el.star.style.color = on ? 'var(--amber)' : '';
    el.star.title = on ? 'Убрать из закладок (Ctrl+D)' : 'В закладки (Ctrl+D)';
    el.star.querySelector('path')?.setAttribute('fill', on ? 'currentColor' : 'none');
  };

  /* ── Поиск по странице ─────────────────────────────────── */

  const toggleFind = (force) => {
    if (!el.findbar) return;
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

  /* ── События ───────────────────────────────────────────── */

  function bindUi() {
    el.newTab?.addEventListener('click', () => MB.createTab('', { activate: true }));
    el.tabsNew?.addEventListener('click', () => {
      MB.createTab('', { activate: true });
      ui.closeTabs();
    });
    el.tabsOverview?.addEventListener('click', ui.openTabs);
    el.mobileTab?.addEventListener('click', () => {
      if (mobileDrag.moved) return;
      ui.openTabs();
    });

    el.back?.addEventListener('click', () => MB.activeTab()?.view?.goBack());
    el.forward?.addEventListener('click', () => MB.activeTab()?.view?.goForward());
    el.reload?.addEventListener('click', () => {
      const tab = MB.activeTab();
      if (!tab?.view) return;
      if (tab.loading) tab.view.stop();
      else tab.view.reload();
    });
    el.home?.addEventListener('click', () => MB.openHome());
    el.star?.addEventListener('click', () => MB.toggleBookmark());

    el.menu?.addEventListener('click', (event) => {
      event.stopPropagation();
      ui.toggleDock();
    });

    el.dock?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-dock]')) {
        ui.closeDock();
        return;
      }
      const tile = event.target.closest('[data-dock]');
      if (tile) {
        const action = tile.dataset.dock;
        if (action === 'newtab') {
          MB.createTab('', { activate: true });
          ui.closeDock();
        } else if (action === 'duplicate') {
          MB.duplicateTab();
          ui.closeDock();
        } else if (action === 'find') {
          ui.closeDock();
          setTimeout(() => toggleFind(true), 220);
        } else if (action === 'metrosearch') {
          MB.navigate(MB.ENGINES.metrosearch.home);
          ui.closeDock();
        } else if (action === 'history' || action === 'bookmarks' || action === 'downloads' || action === 'settings' || action === 'about') {
          ui.dockView(action);
        }
        return;
      }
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
        ui.syncDockControls();
      }
    });

    el.dockBack?.addEventListener('click', () => ui.dockView(null));

    el.dockBookmarksBar?.addEventListener('change', (event) => {
      MB.settings.showBookmarkBar = event.target.checked;
      MB.store.set('settings', MB.settings);
      ui.renderBookmarksBar();
    });

    el.tabspane?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-tabs]')) ui.closeTabs();
    });

    document.addEventListener('click', (event) => {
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

    el.findInput?.addEventListener('input', () => findInPage(false));
    el.findInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        findInPage(event.shiftKey);
      } else if (event.key === 'Escape') {
        toggleFind(false);
      }
    });
    el.findPrev?.addEventListener('click', () => findInPage(true));
    el.findNext?.addEventListener('click', () => findInPage(false));
    el.findClose?.addEventListener('click', () => toggleFind(false));

    window.addEventListener('mb:open-tab', (event) => {
      if (event.detail) MB.createTab(String(event.detail));
    });

    /* Главная страница присылает переходы и просит «недавние». */
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || data.source !== 'mbhome') return;
      if (data.type === 'ready') ui.postRecents();
      else if (data.type === 'navigate' && data.url) MB.navigate(String(data.url));
      else if (data.type === 'open' && data.url) MB.createTab(String(data.url));
    });

    el.homeFrame?.addEventListener('load', () => ui.postRecents());

    window.addEventListener('keydown', (event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (event.key === 'F5' || (mod && key === 'r')) {
        event.preventDefault();
        const tab = MB.activeTab();
        if (tab?.view) tab.view.reload();
        return;
      }
      if (mod && event.shiftKey && key === 't') {
        event.preventDefault();
        ui.openTabs();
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
        ui.openDock();
        ui.dockView('history');
        return;
      }
      if (mod && key === 'b') {
        event.preventDefault();
        ui.openDock();
        ui.dockView('bookmarks');
        return;
      }
      if (mod && key === 'j') {
        event.preventDefault();
        ui.openDock();
        ui.dockView('downloads');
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
        if (dockOpen) ui.closeDock();
        else if (el.tabspane && !el.tabspane.hidden) ui.closeTabs();
        else if (el.findbar && !el.findbar.hidden) toggleFind(false);
        else if (el.suggest && !el.suggest.hidden) MB.closeSuggest();
      }
    });
  }

  /* ── Свайп по мобильной иконке вкладки ─────────────────── */

  const mobileDrag = { startY: 0, moved: false, active: false };

  const bindMobileTab = () => {
    if (!el.mobileTab) return;
    el.mobileTab.addEventListener('pointerdown', (event) => {
      mobileDrag.active = true;
      mobileDrag.moved = false;
      mobileDrag.startY = event.clientY;
      el.mobileTab.setPointerCapture?.(event.pointerId);
    });
    el.mobileTab.addEventListener('pointermove', (event) => {
      if (!mobileDrag.active) return;
      const dy = event.clientY - mobileDrag.startY;
      if (Math.abs(dy) > 4) mobileDrag.moved = true;
      if (dy > 0) {
        el.mobileTab.style.transform = `translateY(${Math.min(dy, 70)}px) scale(${Math.max(0.9, 1 - dy / 400)})`;
        el.mobileTab.style.opacity = String(Math.max(0.3, 1 - dy / 160));
      }
    });
    const finish = (event) => {
      if (!mobileDrag.active) return;
      mobileDrag.active = false;
      const dy = event.clientY - mobileDrag.startY;
      el.mobileTab.style.transform = '';
      el.mobileTab.style.opacity = '';
      if (dy > 34) {
        const id = MB.activeId();
        if (id) {
          MB.closeTab(id);
          MB.toast('Вкладка закрыта');
        }
      }
      setTimeout(() => {
        mobileDrag.moved = false;
      }, 40);
    };
    el.mobileTab.addEventListener('pointerup', finish);
    el.mobileTab.addEventListener('pointercancel', finish);
  };

  /* ── Запуск ────────────────────────────────────────────── */

  MB.applyTheme();
  bindUi();
  bindDockGesture();
  bindMobileTab();
  MB.bindDownloads();
  ui.renderBookmarksBar();
  ui.syncDockControls();
  if (el.engineLabel) el.engineLabel.textContent = MB.engine().name;

  if (!MB.restoreSession()) MB.createTab('', { activate: true });
  else ui.afterSelect();

  const params = new URLSearchParams(location.search);
  if (params.get('q')) MB.navigate(params.get('q'));

  window.metrobrowser?.ready?.();
})();
