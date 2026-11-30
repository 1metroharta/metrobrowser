/* Metrobrowser 1.2 — интерфейс: вкладки и группы, компактное меню,
   перевод страниц, центр обновления. Работает поверх window.MB. */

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
    tab && tab.favicon ? `<img src="${esc(tab.favicon)}" alt="">` : esc(initial(tab));

  ui.renderTabs = () => {
    if (el.tabs) {
      el.tabs.innerHTML = '';
      for (const tab of MB.tabs.values()) {
        const group = MB.groupOf(tab.id);
        const node = document.createElement('div');
        node.className = `tab${tab.id === MB.activeId() ? ' is-active' : ''}`;
        node.dataset.tabId = String(tab.id);
        node.style.borderBottom = group ? `2px solid ${group.color}` : '';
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
    const home = tab && !tab.url;
    if (el.mobileTabIcon) el.mobileTabIcon.innerHTML = home ? '⌂' : faviconMarkup(tab);
    if (el.mobileTabCount) el.mobileTabCount.textContent = String(MB.tabs.size);
    if (el.tabCount) el.tabCount.textContent = String(MB.tabs.size);
    if (el.dockTabCount) el.dockTabCount.textContent = String(MB.tabs.size);
    if (el.mobileTitle) el.mobileTitle.textContent = tab?.title || MB.HOME_TITLE;
    document.title = tab?.title ? `${tab.title} — Metrobrowser` : 'Metrobrowser';
    if (el.tabspane && !el.tabspane.hidden) ui.renderTabCards();
  };

  ui.syncTabUi = () => {
    const tab = MB.activeTab();
    if (el.progress) el.progress.hidden = !(tab && tab.loading);
    if (el.reload) {
      el.reload.innerHTML =
        tab && tab.loading
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
          : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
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

  ui.syncTranslateState = () => {
    const tab = MB.activeTab();
    const on = Boolean(tab && tab.translated);
    el.translateSwitch?.classList.toggle('is-on', on);
    el.translateBtn?.classList.toggle('is-on', on);
    if (el.translateState) el.translateState.textContent = on ? 'показать оригинал' : 'на русский, в реальном времени';
  };

  /* ── Главная страница внутри браузера ──────────────────── */

  ui.showHome = (visible) => {
    if (el.homeWrap) el.homeWrap.hidden = !visible;
  };

  ui.postRecents = () => {
    const frame = el.homeFrame;
    if (!frame || !frame.contentWindow) return;
    const items = MB.history.slice(0, 8).map((item) => ({ url: item.url, title: item.title }));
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
    } else if (el.omni) {
      el.omni.value = tab.url;
    }
    ui.syncNavButtons();
    ui.syncTranslateState();
    ui.syncStar();
    ui.renderTabs();
  };

  /* ── Карточки вкладок, группы, перетаскивание ──────────── */

  const floatingMenu = (anchor, items) => {
    document.querySelectorAll('.floatMenu').forEach((node) => node.remove());
    const menu = document.createElement('div');
    menu.className = 'floatMenu';
    menu.innerHTML = items
      .map((item) =>
        item.separator
          ? `<div class="floatMenu__label">${esc(item.label || '')}</div>`
          : `<button type="button" data-act="${item.act}"${item.danger ? ' class="is-danger"' : ''}>${esc(item.label)}</button>`,
      )
      .join('');
    document.body.append(menu);
    const box = anchor.getBoundingClientRect();
    const width = 214;
    const left = Math.min(Math.max(8, box.left), window.innerWidth - width - 8);
    let top = box.bottom + 6;
    if (top + menu.offsetHeight > window.innerHeight - 8) top = Math.max(8, box.top - menu.offsetHeight - 6);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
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

  ui.openTabMenu = (tab, anchor) => {
    const group = MB.groupOf(tab.id);
    const others = Array.from(MB.tabs.values()).filter((item) => item.id !== tab.id);
    floatingMenu(anchor, [
      { act: 'duplicate', label: 'Дублировать вкладку', run: () => MB.duplicateTab(tab.id) },
      { act: 'copy', label: 'Копировать адрес', run: () => MB.copyAddress(tab.id) },
      { act: 'reload', label: 'Обновить', run: () => tab.view?.reload() },
      { act: 'translate', label: 'Перевести страницу', run: () => { MB.selectTab(tab.id); MB.toggleTranslate(); } },
      { act: 'bookmark', label: tab.url && MB.isBookmarked(tab.url) ? 'Убрать из закладок' : 'В закладки', run: () => { MB.selectTab(tab.id); MB.toggleBookmark(); } },
      { act: 'group', separator: true, label: 'Группы' },
      ...(others.length
        ? [{ act: 'merge', label: 'Объединить со следующей', run: () => {
            const target = others[0];
            MB.groupTabs(tab.id, target.id);
            ui.renderTabCards();
            MB.toast(`Группа «${MB.groupOf(tab.id)?.name || 'Вкладки'}»`);
          } }]
        : []),
      ...(group ? [{ act: 'ungroup', label: 'Убрать из группы', run: () => { MB.ungroupTab(tab.id); ui.renderTabCards(); } }] : []),
      { act: 'others', label: 'Закрыть другие вкладки', run: () => {
        for (const other of Array.from(MB.tabs.values())) if (other.id !== tab.id) MB.closeTab(other.id);
      } },
      { act: 'close', label: 'Закрыть вкладку', danger: true, run: () => MB.closeTab(tab.id) },
    ]);
  };

  let drag = null;

  const cardNode = (tab) => {
    const card = document.createElement('article');
    card.className = `tabCard${tab.id === MB.activeId() ? ' is-active' : ''}`;
    card.tabIndex = 0;
    card.dataset.tabId = String(tab.id);
    card.innerHTML = `
      <div class="tabCard__row">
        <span class="tabCard__favicon">${faviconMarkup(tab)}</span>
        <span class="tabCard__main">
          <span class="tabCard__title">${esc(tab.title || MB.HOME_TITLE)}</span>
          <span class="tabCard__host">${esc(tab.url ? MB.hostOf(tab.url) : 'главная страница')}${MB.groupOf(tab.id) ? ' · в группе' : ''}</span>
        </span>
      </div>
      <div class="tabCard__actions">
        <button type="button" data-tab-close="${tab.id}">Закрыть вкладку</button>
        <button type="button" data-tab-more="${tab.id}" aria-label="Ещё действия">⋮</button>
      </div>`;

    card.addEventListener('click', (event) => {
      if (event.target.closest('[data-tab-close]')) {
        event.stopPropagation();
        MB.closeTab(tab.id);
        return;
      }
      if (event.target.closest('[data-tab-more]')) {
        event.stopPropagation();
        ui.openTabMenu(tab, event.target.closest('[data-tab-more]'));
        return;
      }
      if (drag && drag.moved) return;
      MB.selectTab(tab.id);
      ui.closeTabs();
    });

    card.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      ui.openTabMenu(tab, card);
    });

    /* Удержание: палец «поднимает» вкладку. Движение — перетаскивание
       на другую вкладку (создаёт группу), отпускание без движения — меню. */
    card.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target.closest('button')) return;
      const start = { x: event.clientX, y: event.clientY };
      drag = { tab, start, moved: false, active: false, target: null, timer: 0, pointerId: event.pointerId };
      drag.timer = window.setTimeout(() => {
        if (!drag || drag.tab !== tab) return;
        drag.active = true;
        card.classList.add('is-drag');
        card.setPointerCapture?.(drag.pointerId);
        if (navigator.vibrate) navigator.vibrate(12);
        MB.toast('Отпустите — меню, ведите к другой вкладке — группа');
      }, 340);
    });

    card.addEventListener('pointermove', (event) => {
      if (!drag || drag.tab !== tab || !drag.active) return;
      const dx = event.clientX - drag.start.x;
      const dy = event.clientY - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
      document.querySelectorAll('.tabCard.is-over').forEach((node) => node.classList.remove('is-over'));
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.tabCard');
      if (under && under !== card) {
        under.classList.add('is-over');
        drag.target = Number(under.dataset.tabId);
      } else {
        drag.target = null;
      }
    });

    const finish = () => {
      if (!drag || drag.tab !== tab) return;
      const state = drag;
      drag = null;
      clearTimeout(state.timer);
      card.classList.remove('is-drag');
      document.querySelectorAll('.tabCard.is-over').forEach((node) => node.classList.remove('is-over'));
      if (!state.active) return;
      if (state.target) {
        const group = MB.groupTabs(tab.id, state.target);
        ui.renderTabCards();
        MB.toast(group ? `Группа «${group.name}»` : 'Не удалось объединить');
      } else if (!state.moved) {
        ui.openTabMenu(tab, card);
      }
    };

    card.addEventListener('pointerup', finish);
    card.addEventListener('pointercancel', finish);

    return card;
  };

  ui.renderTabCards = () => {
    if (!el.tabCards) return;
    el.tabCards.innerHTML = '';
    const inGroup = new Set();
    MB.groups.forEach((group) => group.tabs.forEach((id) => inGroup.add(id)));

    for (const tab of MB.tabs.values()) {
      if (inGroup.has(tab.id)) continue;
      el.tabCards.append(cardNode(tab));
    }

    for (const group of MB.groups) {
      const section = document.createElement('section');
      section.className = 'tabGroup';
      section.dataset.group = group.id;

      const head = document.createElement('div');
      head.className = 'tabGroup__head';
      head.innerHTML = `
        <span class="tabGroup__dot" style="background:${esc(group.color)}"></span>
        <span class="tabGroup__name"><input value="${esc(group.name)}" maxlength="40" aria-label="Название группы"></span>
        <div class="tabGroup__tools">
          <button type="button" data-group-close="${group.id}">Закрыть группу</button>
        </div>`;
      head.querySelector('input').addEventListener('change', (event) => {
        MB.renameGroup(group.id, event.target.value);
      });
      head.querySelector('[data-group-close]').addEventListener('click', () => {
        MB.removeGroup(group.id, true);
        ui.renderTabCards();
        MB.toast('Группа закрыта');
      });
      section.append(head);

      for (const id of group.tabs) {
        const tab = MB.tabs.get(id);
        if (tab) section.append(cardNode(tab));
      }
      el.tabCards.append(section);
    }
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

  /* ── Компактное меню «три точки» ───────────────────────── */

  let menuOpen = false;

  ui.menuIsOpen = () => menuOpen;

  ui.openMenu = () => {
    if (!el.menuSheet) return;
    menuOpen = true;
    el.menuSheet.hidden = false;
    el.menu?.setAttribute('aria-expanded', 'true');
    el.menuPanel.classList.remove('is-view', 'is-closing');
    if (el.menuView) el.menuView.hidden = true;
    ui.syncMenuState();
  };

  ui.closeMenu = () => {
    if (!el.menuSheet || !menuOpen) return;
    menuOpen = false;
    el.menu?.setAttribute('aria-expanded', 'false');
    el.menuPanel.classList.add('is-closing');
    setTimeout(() => {
      if (menuOpen) return;
      el.menuSheet.hidden = true;
      el.menuPanel.classList.remove('is-closing', 'is-view');
      if (el.menuView) el.menuView.hidden = true;
    }, 170);
  };

  ui.toggleMenu = () => (menuOpen ? ui.closeMenu() : ui.openMenu());

  ui.syncMenuState = () => {
    if (el.dockVersion) el.dockVersion.textContent = '1.2';
    el.themeSeg?.querySelectorAll('[data-theme-set]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.themeSet === MB.settings.theme);
    });
    MB.updateZoomLabel();
    ui.syncTranslateState();
  };

  /* ── Разделы внутри меню ───────────────────────────────── */

  const menuAction = (label, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    el.menuViewTools.append(button);
    button.addEventListener('click', onClick);
  };

  ui.menuView = (name) => {
    if (!el.menuView) return;
    if (!name) {
      el.menuPanel.classList.remove('is-view');
      el.menuView.hidden = true;
      el.menuViewTools.innerHTML = '';
      el.menuViewBody.innerHTML = '';
      return;
    }
    el.menuPanel.classList.add('is-view');
    el.menuView.hidden = false;
    el.menuViewTools.innerHTML = '';
    el.menuViewBody.innerHTML = '';
    const titles = {
      history: 'История',
      bookmarks: 'Закладки',
      downloads: 'Загрузки',
    };
    el.menuViewTitle.textContent = titles[name] || 'Metrobrowser';
    if (name === 'history') renderHistory();
    else if (name === 'bookmarks') renderBookmarks();
    else renderDownloads();
  };

  const listItem = (item, onOpen, onDelete) => {
    const row = document.createElement('div');
    row.className = 'dockItem';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'dockItem__open';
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
    menuAction('Очистить', () => {
      MB.setHistory([]);
      renderHistory();
    });
    if (!MB.history.length) {
      el.menuViewBody.innerHTML = '<p class="dockEmpty">Пока пусто. Всё, что вы открываете, появится здесь.</p>';
      return;
    }
    for (const item of MB.history.slice(0, 200)) {
      el.menuViewBody.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closeMenu();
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
      el.menuViewBody.innerHTML = '<p class="dockEmpty">Закладок нет. Нажмите звезду в адресной строке или Ctrl+D.</p>';
      return;
    }
    for (const item of MB.bookmarks) {
      el.menuViewBody.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closeMenu();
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
    menuAction('Открыть папку', () => window.metrobrowser?.openDownloads?.());
    if (!MB.downloads.length) {
      el.menuViewBody.innerHTML = '<p class="dockEmpty">Файлы, которые вы скачаете, появятся здесь.</p>';
      return;
    }
    for (const item of MB.downloads.slice(0, 100)) {
      const state =
        item.state === 'done' ? 'скачано' : item.state === 'progress' ? `${Math.round((item.percent || 0) * 100)}%` : 'ошибка';
      const row = document.createElement('div');
      row.className = 'dockItem';
      row.innerHTML = `<span class="dockItem__icon">↓</span>
        <span class="dockItem__main"><b>${esc(item.name || item.url)}</b><small>${esc(item.path || item.url)} · ${state}</small></span>`;
      el.menuViewBody.append(row);
    }
  };

  ui.refreshDownloads = () => {
    if (menuOpen && el.menuView && !el.menuView.hidden && el.menuViewTitle.textContent === 'Загрузки') renderDownloads();
  };

  /* ── Центр обновления ──────────────────────────────────── */

  ui.openUpdateCenter = async () => {
    if (!el.updateDialog) return;
    if (!el.updateDialog.open) el.updateDialog.showModal();
    el.updateBody.innerHTML = '<p class="sheet__text">Проверяем новую версию на GitHub…</p>';
    const result = await MB.checkUpdate();

    if (!result.ok) {
      el.updateBody.innerHTML = `
        <p class="sheet__text">Не удалось проверить обновления — нет связи с GitHub. Установленная версия: <b>${esc(result.current)}</b>.</p>
        <div class="updateActions">
          <button class="primary" type="button" data-update-retry>Проверить снова</button>
          <button class="secondary" type="button" data-open-external="${MB.UPDATE_PAGE}">Открыть релизы на GitHub</button>
        </div>`;
    } else if (!result.hasUpdate) {
      el.updateBody.innerHTML = `
        <div class="sheet__versions">
          <div>Установлено: <b>${esc(result.current)}</b></div>
          <div>На GitHub: <b>${esc(result.latest)}</b></div>
        </div>
        <p class="sheet__text">У вас самая новая версия. Обновление не нужно.</p>
        <div class="updateActions">
          <button class="secondary" type="button" data-update-retry>Проверить снова</button>
        </div>`;
    } else {
      el.updateBody.innerHTML = `
        <div class="sheet__versions">
          <div>Установлено: <b>${esc(result.current)}</b></div>
          <div>Доступно: <b>${esc(result.latest)}</b></div>
        </div>
        <p class="sheet__text">Обновление ставится поверх текущей версии — удалять приложение не нужно.</p>
        <div class="updateActions">
          <button class="primary" type="button" data-update-install>Обновиться до ${esc(result.latest)}</button>
          <button class="secondary" type="button" data-open-external="${MB.UPDATE_PAGE}">Все релизы</button>
        </div>`;
    }

    if (result.ok && result.hasUpdate) {
      if (el.updateBadge) el.updateBadge.hidden = false;
      if (el.updateState) el.updateState.textContent = `доступна версия ${result.latest}`;
      if (el.menuDot) el.menuDot.hidden = false;
    }
  };

  ui.checkUpdateQuietly = async () => {
    const result = await MB.checkUpdate();
    if (result.ok && result.hasUpdate) {
      if (el.updateBadge) el.updateBadge.hidden = false;
      if (el.updateState) el.updateState.textContent = `доступна версия ${result.latest}`;
      if (el.menuDot) el.menuDot.hidden = false;
    }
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
    if (!el.star) return;
    el.star.style.color = on ? 'var(--amber)' : '';
    el.star.title = on ? 'Убрать из закладок (Ctrl+D)' : 'В закладки (Ctrl+D)';
    el.star.querySelector('path')?.setAttribute('fill', on ? 'currentColor' : 'none');
  };

  ui.renderRecents = () => {
    if (el.homeWrap && !el.homeWrap.hidden) ui.postRecents();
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
    el.desktopNewTab?.addEventListener('click', () => MB.createTab('', { activate: true }));
    el.dockNew?.addEventListener('click', () => MB.createTab('', { activate: true }));
    el.tabsNew?.addEventListener('click', () => {
      MB.createTab('', { activate: true });
      ui.closeTabs();
    });
    el.closeAllTabs?.addEventListener('click', () => {
      MB.closeAllTabs();
      ui.closeTabs();
      MB.toast('Все вкладки закрыты');
    });
    el.tabsOverview?.addEventListener('click', ui.openTabs);
    el.dockTabs?.addEventListener('click', ui.openTabs);
    el.mobileTab?.addEventListener('click', () => {
      if (mobileDrag.moved) return;
      ui.openTabs();
    });

    el.back?.addEventListener('click', () => MB.activeTab()?.view?.goBack());
    el.forward?.addEventListener('click', () => MB.activeTab()?.view?.goForward());
    el.dockBack?.addEventListener('click', () => {
      const view = MB.activeTab()?.view;
      if (view?.canGoBack()) view.goBack();
      else MB.openHome();
    });
    el.reload?.addEventListener('click', () => {
      const tab = MB.activeTab();
      if (!tab?.view) return;
      if (tab.loading) tab.view.stop();
      else tab.view.reload();
    });
    el.home?.addEventListener('click', () => MB.openHome());
    el.star?.addEventListener('click', () => MB.toggleBookmark());
    el.translateBtn?.addEventListener('click', () => MB.toggleTranslate());

    el.menu?.addEventListener('click', (event) => {
      event.stopPropagation();
      ui.toggleMenu();
    });

    el.menuSheet?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-menu]')) {
        ui.closeMenu();
        return;
      }
      const quick = event.target.closest('[data-menu]');
      if (quick) {
        const action = quick.dataset.menu;
        if (action === 'newtab') {
          MB.createTab('', { activate: true });
          ui.closeMenu();
        } else if (action === 'history' || action === 'bookmarks' || action === 'downloads') {
          ui.menuView(action);
        } else if (action === 'find') {
          ui.closeMenu();
          setTimeout(() => toggleFind(true), 180);
        } else if (action === 'metrosearch') {
          MB.navigate(MB.ENGINES.metrosearch.home);
          ui.closeMenu();
        } else if (action === 'about') {
          ui.closeMenu();
          el.aboutDialog?.showModal();
        } else if (action === 'update') {
          ui.closeMenu();
          ui.openUpdateCenter();
        } else if (action === 'translate') {
          MB.toggleTranslate();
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
        ui.syncMenuState();
      }
      if (event.target.closest('[data-update-install]')) {
        el.updateDialog?.close();
        MB.openUpdate();
      }
      if (event.target.closest('[data-update-retry]')) ui.openUpdateCenter();
      const external = event.target.closest('[data-open-external]');
      if (external) {
        const url = external.dataset.openExternal;
        if (window.metrobrowser?.openExternal) window.metrobrowser.openExternal(url);
        else window.open(url, '_blank', 'noopener');
      }
    });

    el.menuBack?.addEventListener('click', () => ui.menuView(null));

    el.updateDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-update]') || event.target === el.updateDialog) el.updateDialog.close();
    });
    el.aboutDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-about]') || event.target === el.aboutDialog) el.aboutDialog.close();
      const open = event.target.closest('[data-open]');
      if (open) {
        el.aboutDialog.close();
        ui.closeMenu();
        MB.createTab(open.dataset.open);
      }
    });

    el.tabspane?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-tabs]')) ui.closeTabs();
    });

    document.addEventListener('click', (event) => {
      if (el.suggest && !el.suggest.hidden && !event.target.closest('.omniWrap') && !event.target.closest('.suggest')) {
        MB.closeSuggest();
      }
    });

    el.omniForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = el.omni.value.trim();
      if (!value) return;
      if (MB.suggestActiveIndex() >= 0) {
        MB.pickSuggest(MB.suggestActiveIndex());
        return;
      }
      MB.closeSuggest();
      MB.navigate(value);
    });

    el.omni?.addEventListener('input', (event) => {
      const value = el.omni.value;
      if (event.inputType === 'insertText' && el.omni.selectionStart === value.length) {
        const hit = MB.inlineComplete(value);
        if (hit) {
          el.omni.value = hit.text;
          try {
            el.omni.setSelectionRange(hit.typed, hit.text.length);
          } catch {
            /* не критично */
          }
        }
      }
      MB.buildSuggest(el.omni.value);
    });

    el.omni?.addEventListener('focus', () => {
      el.omni.select();
      if (el.omni.value.trim()) MB.buildSuggest(el.omni.value);
    });

    el.omni?.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        MB.moveSuggest(event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'Escape') {
        if (el.suggest && !el.suggest.hidden) MB.closeSuggest();
        else el.omni.blur();
      }
    });

    el.suggest?.addEventListener('click', (event) => {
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
        MB.activeTab()?.view?.reload();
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
        if (MB.activeId()) MB.closeTab(MB.activeId());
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
        ui.openMenu();
        ui.menuView('history');
        return;
      }
      if (mod && key === 'b') {
        event.preventDefault();
        ui.openMenu();
        ui.menuView('bookmarks');
        return;
      }
      if (mod && key === 'j') {
        event.preventDefault();
        ui.openMenu();
        ui.menuView('downloads');
        return;
      }
      if (mod && key === 'u') {
        event.preventDefault();
        ui.openUpdateCenter();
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
        if (menuOpen) ui.closeMenu();
        else if (el.tabspane && !el.tabspane.hidden) ui.closeTabs();
        else if (el.findbar && !el.findbar.hidden) toggleFind(false);
        else if (el.suggest && !el.suggest.hidden) MB.closeSuggest();
        else if (el.updateDialog?.open) el.updateDialog.close();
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
  bindMobileTab();
  MB.bindDownloads();
  ui.renderBookmarksBar();
  ui.syncMenuState();

  if (!MB.restoreSession()) MB.createTab('', { activate: true });
  else ui.afterSelect();

  const params = new URLSearchParams(location.search);
  if (params.get('q')) MB.navigate(params.get('q'));

  window.metrobrowser?.ready?.();
  setTimeout(() => ui.checkUpdateQuietly(), 2200);
})();
