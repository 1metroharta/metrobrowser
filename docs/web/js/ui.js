/* Metrobrowser 1.2 — интерфейс: верхняя панель с квадратными вкладками,
   экран вкладок с группами, полноэкранное меню, панели и перевод.
   Работает поверх window.MB. */

(function () {
  'use strict';

  const MB = window.MB;
  if (!MB) return;

  const el = MB.el;
  const esc = MB.esc;
  const ui = (MB.ui = MB.ui || {});

  const initial = (tab) => (tab && tab.title ? tab.title.trim().charAt(0).toUpperCase() : 'M') || 'M';

  const faviconMarkup = (tab) => (tab && tab.favicon ? `<img src="${esc(tab.favicon)}" alt="">` : esc(initial(tab)));

  const homeGlyph = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:15px;height:15px"><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';

  /* ── Верхняя панель ────────────────────────────────────── */

  /* Одна разметка на телефон и компьютер: иконка, название и крестик.
     На телефоне остаётся только иконка (CSS), на ПК видно название и «×».
     Клик по крестику закрывает вкладку и не выбирает её. */
  ui.renderTabs = () => {
    if (el.tabStrip) {
      el.tabStrip.innerHTML = '';
      for (const tab of MB.tabs.values()) {
        const node = document.createElement('div');
        node.className = `tabIcon${tab.id === MB.activeId() ? ' is-active' : ''}${tab.private ? ' is-private' : ''}`;
        node.dataset.tabId = String(tab.id);
        node.setAttribute('role', 'tab');
        node.setAttribute('aria-selected', tab.id === MB.activeId() ? 'true' : 'false');
        node.tabIndex = 0;
        node.title = `${tab.title || MB.HOME_TITLE} — потяните вниз, чтобы закрыть`;
        node.innerHTML = `<span class="tabIcon__art">${tab.url ? faviconMarkup(tab) : homeGlyph}</span>` +
          `<span class="tabIcon__label">${esc(tab.title || MB.HOME_TITLE)}</span>` +
          `<span class="tabIcon__x" role="button" tabindex="-1" data-close-tab="${tab.id}" aria-label="Закрыть вкладку">✕</span>`;
        if (tab.loading) node.insertAdjacentHTML('beforeend', '<span class="tabIcon__dot"></span>');
        node.addEventListener('click', (event) => {
          if (node.dataset.dragged === '1') return;
          if (event.target.closest('[data-close-tab]')) {
            event.stopPropagation();
            MB.closeTab(tab.id);
            return;
          }
          if (event.detail && event.detail > 1) return;
          MB.selectTab(tab.id);
        });
        node.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            MB.selectTab(tab.id);
          }
        });
        node.addEventListener('auxclick', (event) => {
          if (event.button === 1) MB.closeTab(tab.id);
        });
        bindIconDrag(node, tab);
        el.tabStrip.append(node);
      }
    }

    if (el.tabStrip) el.tabStrip.hidden = MB.tabs.size < 1;
    const tabsCount = document.getElementById('tabsBtnCount');
    if (tabsCount) tabsCount.textContent = String(MB.tabs.size);

    const tab = MB.activeTab();
    const home = tab && !tab.url;
    if (el.chipIcon) el.chipIcon.innerHTML = home ? homeGlyph : faviconMarkup(tab);
    if (el.chipTitle) el.chipTitle.textContent = tab?.title || MB.HOME_TITLE;
    if (el.chipHost) {
      el.chipHost.textContent = tab?.private
        ? 'приватная вкладка'
        : tab?.url
          ? MB.hostOf(tab.url)
          : 'Metrobrowser';
    }
    if (el.chipCount) el.chipCount.textContent = String(MB.tabs.size);
    if (el.chipCount) el.chipCount.hidden = MB.tabs.size < 2;
    el.tabChip?.classList.toggle('is-private', Boolean(tab?.private));
    if (el.tabCount) el.tabCount.textContent = String(MB.tabs.size);
    if (el.dockTabCount) el.dockTabCount.textContent = String(MB.tabs.size);
    document.title = tab?.title ? `${tab.title} — Metrobrowser` : 'Metrobrowser';
    if (el.tabspane && !el.tabspane.hidden) ui.renderTabCards();
  };

  /* Потянуть квадратную иконку вниз — закрыть вкладку. */
  const bindIconDrag = (node, tab) => {
    let startY = 0;
    let startX = 0;
    let active = false;
    let moved = false;

    node.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target.closest && event.target.closest('[data-close-tab]')) return;
      startY = event.clientY;
      startX = event.clientX;
      active = true;
      moved = false;
      node.dataset.dragged = '0';
      node.setPointerCapture?.(event.pointerId);
    });

    node.addEventListener('pointermove', (event) => {
      if (!active) return;
      const dy = event.clientY - startY;
      const dx = event.clientX - startX;
      if (Math.abs(dy) + Math.abs(dx) < 6) return;
      moved = true;
      if (dy > 0 && dy > Math.abs(dx)) {
        node.dataset.dragged = '1';
        node.classList.add('is-dragging');
        node.style.transform = `translateY(${Math.min(dy, 46)}px) scale(${Math.max(0.72, 1 - dy / 220)})`;
        node.style.opacity = String(Math.max(0.25, 1 - dy / 90));
      }
    });

    const finish = (event) => {
      if (!active) return;
      active = false;
      const dy = event.clientY - startY;
      node.style.transform = '';
      node.style.opacity = '';
      node.classList.remove('is-dragging');
      if (moved && dy > 30) {
        MB.closeTab(tab.id);
        MB.toast('Вкладка закрыта');
      }
      setTimeout(() => {
        node.dataset.dragged = '0';
      }, 30);
    };

    node.addEventListener('pointerup', finish);
    node.addEventListener('pointercancel', () => {
      active = false;
      node.style.transform = '';
      node.style.opacity = '';
      node.classList.remove('is-dragging');
    });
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

  /* Переводчик не виден по умолчанию: кнопка появляется только на чужом языке. */
  ui.syncTranslateState = () => {
    const tab = MB.activeTab();
    const foreign = Boolean(tab && tab.url && MB.isForeign(tab));
    const wasHidden = el.translateBtn?.hidden;
    if (el.translateBtn) {
      el.translateBtn.hidden = !foreign;
      el.translateBtn.classList.toggle('is-on', Boolean(tab?.translated));
      if (foreign && wasHidden) {
        el.translateBtn.classList.remove('is-shown');
        void el.translateBtn.offsetWidth;
        el.translateBtn.classList.add('is-shown');
      }
    }
    if (foreign && tab && !tab.translateHinted) {
      tab.translateHinted = true;
      MB.toast(`Страница на ${MB.langName(tab.lang)} языке — кнопка перевода у адреса`);
    }
  };

  /* ── Читалка с переводом (браузерная версия) ───────────── */

  let reader = null;

  const stripMarkdown = (value) =>
    String(value || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`>]/g, '')
      .replace(/\n{2,}/g, '\n')
      .trim();

  const readerBlocks = (raw) => {
    const body = String(raw || '')
      .replace(/^Title:[\s\S]*?Markdown Content:/i, '')
      .replace(/^URL Source:[^\n]*/im, '');
    return body
      .split(/\n{2,}/)
      .flatMap((block) => (block.length > 320 ? block.split(/\n/) : [block]))
      .map(stripMarkdown)
      .filter((text) => text.length > 1)
      .slice(0, 90)
      .map((text) => ({ text: text.slice(0, 1200), out: '' }));
  };

  const paintReader = () => {
    if (!reader || !el.readerBody) return;
    const top = el.readerBody.scrollTop;
    el.readerBody.innerHTML = reader.blocks
      .map((block) => {
        const text = reader.showOriginal ? block.text : block.out || block.text;
        return /^#{1,6}\s/.test(block.text)
          ? `<h3>${esc(text.replace(/^#{1,6}\s*/, ''))}</h3>`
          : `<p>${esc(text)}</p>`;
      })
      .join('');
    el.readerBody.scrollTop = top;
    if (el.readerToggle) el.readerToggle.textContent = reader.showOriginal ? 'Перевод' : 'Оригинал';
  };

  const translateChunk = async (text) => {
    if (!text.trim()) return '';
    const url =
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=' + encodeURIComponent(text);
    try {
      const response = await fetch(url, { credentials: 'omit' });
      if (!response.ok) return '';
      const data = await response.json();
      return ((data && data[0]) || []).map((part) => (part && part[0]) || '').join('');
    } catch {
      return '';
    }
  };

  const translateReader = async () => {
    if (!reader) return;
    const blocks = reader.blocks;
    let cursor = 0;
    let done = 0;
    const total = blocks.length || 1;

    const worker = async () => {
      while (cursor < blocks.length && reader) {
        const index = cursor;
        cursor += 1;
        const block = blocks[index];
        block.out = (await translateChunk(block.text)) || '';
        done += 1;
        if (el.readerBar?.firstElementChild) el.readerBar.firstElementChild.style.width = `${Math.round((done / total) * 100)}%`;
        if (reader && !reader.showOriginal) paintReader();
      }
    };

    await Promise.all([worker(), worker(), worker()]);
    if (!reader) return;
    if (el.readerBar) el.readerBar.hidden = true;
    const failed = blocks.every((block) => !block.out);
    if (failed) MB.toast('Не удалось перевести — показываю оригинал');
    reader.showOriginal = failed;
    paintReader();
  };

  ui.openReaderTranslate = async (tab) => {
    if (!el.readerPane) return;
    if (!el.readerPane.hidden) {
      ui.closeReader();
      return;
    }
    if (!tab || !tab.url) {
      MB.toast('Сначала откройте страницу');
      return;
    }
    el.readerPane.hidden = false;
    el.readerTitle.textContent = tab.title || 'Перевод страницы';
    el.readerHost.textContent = MB.hostOf(tab.url);
    el.readerBody.innerHTML =
      '<div class="reader__loading"><i style="width:80%"></i><i></i><i style="width:65%"></i><i></i><i style="width:45%"></i></div>';
    if (el.readerBar) {
      el.readerBar.hidden = false;
      el.readerBar.firstElementChild.style.width = '8%';
    }
    tab.translated = true;
    ui.syncTranslateState();

    try {
      const readable = await MB.fetchReadable(tab.url);
      const blocks = readerBlocks(readable.markdown);
      if (!blocks.length) throw new Error('empty');
      reader = { tab, blocks, showOriginal: false };
      paintReader();
      await translateReader();
    } catch {
      if (el.readerBar) el.readerBar.hidden = true;
      el.readerBody.innerHTML = '<p class="reader__note">Не удалось получить текст страницы. Попробуйте другую страницу или откройте её в приложении — там перевод идёт прямо на сайте.</p>';
      if (reader) reader = null;
    }
  };

  ui.translatePage = async (tab) => {
    if (!tab || !tab.blocks || !tab.node) return;
    const article = tab.node.querySelector('.pageView__article');
    if (!article) return;

    if (tab.translated) {
      tab.translated = false;
      article.innerHTML = MB.renderMarkdown(tab.blocks.markdown);
      ui.syncTranslateState();
      MB.toast('Показан оригинал страницы');
      return;
    }

    const lines = tab.blocks.markdown
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/^(Title|URL Source|Markdown Content|Published Time|Warning):/i.test(line))
      .slice(0, 80);

    MB.toast('Переводим страницу…');
    const out = new Array(lines.length);
    let cursor = 0;
    const worker = async () => {
      while (cursor < lines.length) {
        const index = cursor;
        cursor += 1;
        const clean = lines[index].replace(/^#{1,6}\s*/, '').replace(/^([-*+]|\d+\.)\s+/, '');
        out[index] = (await translateChunk(clean.slice(0, 1100))) || clean;
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (!tab.node || !tab.blocks) return;

    tab.blocks.translatedMd = out.join('\n\n');
    tab.translated = true;
    article.innerHTML = MB.renderMarkdown(tab.blocks.translatedMd);
    article.querySelectorAll('[data-link]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        MB.navigate(link.dataset.link);
      });
    });
    ui.syncTranslateState();
    MB.toast('Страница переведена на русский');
  };

  ui.closeReader = () => {
    if (reader?.tab) reader.tab.translated = false;
    reader = null;
    if (el.readerPane) el.readerPane.hidden = true;
    if (el.readerBar) el.readerBar.hidden = true;
    ui.syncTranslateState();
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
      if (el.omni) el.omni.value = '';
      ui.postRecents();
    } else if (el.omni) {
      el.omni.value = tab.url;
    }
    ui.syncNavButtons();
    ui.syncTranslateState();
    ui.syncStar();
    ui.renderTabs();
    MB.detectLang(tab);
  };

  /* ── Всплывающее меню ──────────────────────────────────── */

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
    const width = 232;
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

  ui.closeFloating = () => document.querySelectorAll('.floatMenu').forEach((node) => node.remove());
  ui.floatingMenu = floatingMenu;

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.floatMenu') && !event.target.closest('[data-tab-id]') && !event.target.closest('.tabTile')) {
      ui.closeFloating();
    }
  });

  ui.openTabMenu = (tab, anchor) => {
    const group = MB.groupOf(tab.id);
    const others = Array.from(MB.tabs.values()).filter((item) => item.id !== tab.id);
    const foreign = Boolean(tab.url && MB.isForeign(tab));
    floatingMenu(anchor, [
      { act: 'duplicate', label: 'Дублировать вкладку', run: () => MB.duplicateTab(tab.id) },
      { act: 'copy', label: 'Копировать адрес', run: () => MB.copyAddress(tab.id) },
      ...(tab.url
        ? [{ act: 'copylink', label: 'Копировать название и ссылку', run: () => copyText(`${tab.title || ''}\n${tab.url}`, 'Название и ссылка') }]
        : []),
      { act: 'reload', label: 'Обновить', run: () => tab.view?.reload() },
      ...(foreign
        ? [{ act: 'translate', label: tab.translated ? 'Показать оригинал' : 'Перевести на русский', run: () => { MB.selectTab(tab.id); MB.toggleTranslate(); } }]
        : []),
      { act: 'bookmark', label: tab.url && MB.isBookmarked(tab.url) ? 'Убрать из избранного' : 'В избранное', run: () => { MB.selectTab(tab.id); MB.toggleBookmark(); } },
      { act: 'group', separator: true, label: 'Группы' },
      ...(others.length
        ? [{
            act: 'merge',
            label: 'Собрать в группу со следующей',
            run: () => {
              const target = others[0];
              MB.groupTabs(tab.id, target.id);
              ui.renderTabCards();
              MB.renderTabCounts?.();
              MB.toast(`Группа «${MB.groupOf(tab.id)?.name || 'Вкладки'}»`);
            },
          }]
        : []),
      ...(group ? [{ act: 'ungroup', label: 'Убрать из группы', run: () => { MB.ungroupTab(tab.id); ui.renderTabCards(); } }] : []),
      {
        act: 'others',
        label: 'Закрыть другие вкладки',
        run: () => {
          for (const other of Array.from(MB.tabs.values())) if (other.id !== tab.id) MB.closeTab(other.id);
        },
      },
      { act: 'close', label: 'Закрыть вкладку', danger: true, run: () => MB.closeTab(tab.id) },
    ]);
  };

  /* ── Экран вкладок ─────────────────────────────────────── */

  ui.expandedGroup = null;

  const tileArt = (tab) =>
    tab.favicon ? `<img src="${esc(tab.favicon)}" alt="">` : `<span class="tabTile__letter">${esc(initial(tab))}</span>`;

  const tabTile = (tab) => {
    const tile = document.createElement('article');
    tile.className = `tabTile${tab.id === MB.activeId() ? ' is-active' : ''}${tab.private ? ' is-private' : ''}`;
    tile.dataset.tabId = String(tab.id);
    tile.tabIndex = 0;
    tile.innerHTML = `
      <button class="tabTile__close" type="button" data-tile-close aria-label="Закрыть вкладку">✕</button>
      <span class="tabTile__title">${tab.private ? '🕶 ' : ''}${esc(tab.title || MB.HOME_TITLE)}</span>
      <span class="tabTile__art">${tab.url ? tileArt(tab) : homeGlyph}</span>`;

    tile.querySelector('[data-tile-close]').addEventListener('click', (event) => {
      event.stopPropagation();
      MB.closeTab(tab.id);
      ui.renderTabCards();
    });

    bindTileGesture(tile, tab);
    return tile;
  };

  const groupTile = (group) => {
    const tile = document.createElement('article');
    tile.className = 'tabTile tabTile--group';
    tile.dataset.groupId = group.id;
    tile.tabIndex = 0;
    const preview = group.tabs
      .slice(0, 4)
      .map((id) => MB.tabs.get(id))
      .filter(Boolean)
      .map((tab) => `<span>${tab.favicon ? `<img src="${esc(tab.favicon)}" alt="">` : `<b>${esc(initial(tab))}</b>`}</span>`)
      .join('');
    tile.innerHTML = `
      <button class="tabTile__close" type="button" data-group-close aria-label="Закрыть группу">✕</button>
      <span class="tabTile__title" style="color:${esc(group.color)}">${esc(group.name)}</span>
      <span class="tabTile__folder">${preview}</span>
      <span class="tabTile__count">${group.tabs.length}</span>`;

    tile.querySelector('[data-group-close]').addEventListener('click', (event) => {
      event.stopPropagation();
      MB.removeGroup(group.id, true);
      MB.toast('Группа закрыта');
      ui.renderTabCards();
    });

    let timer = 0;
    let longPressed = false;
    const startHold = () => {
      longPressed = false;
      timer = window.setTimeout(() => {
        longPressed = true;
        if (navigator.vibrate) navigator.vibrate(10);
        ui.openGroupMenu(group, tile);
      }, 1000);
    };
    tile.addEventListener('pointerdown', startHold);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) =>
      tile.addEventListener(type, () => clearTimeout(timer)),
    );
    tile.addEventListener('click', () => {
      if (longPressed) return;
      ui.expandedGroup = ui.expandedGroup === group.id ? null : group.id;
      ui.renderTabCards();
    });
    tile.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      ui.openGroupMenu(group, tile);
    });
    return tile;
  };

  ui.promptText = (title, value, callback) => {
    const overlay = document.createElement('div');
    overlay.className = 'promptOverlay';
    overlay.innerHTML = `
      <div class="promptCard" role="dialog" aria-modal="true">
        <h3>${MB.esc(title)}</h3>
        <input type="text" value="${MB.esc(value || '')}" maxlength="40" />
        <div class="promptActions">
          <button type="button" data-cancel>Отмена</button>
          <button type="button" data-ok class="primary">OK</button>
        </div>
      </div>`;
    overlay.style.zIndex = '130';
    document.body.append(overlay);
    const input = overlay.querySelector('input');
    input.focus();
    input.select();
    const finish = (ok) => {
      const val = ok ? input.value : null;
      overlay.remove();
      callback(val);
    };
    overlay.querySelector('[data-ok]').addEventListener('click', () => finish(true));
    overlay.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    });
  };

  ui.openGroupMenu = (group, anchor) => {
    floatingMenu(anchor, [
      { act: 'rename', label: 'Переименовать группу', run: () => {
          ui.promptText('Название группы', group.name, (name) => {
            name = String(name || '').trim();
            if (name) MB.renameGroup(group.id, name);
            ui.renderTabCards();
          });
        } },
      { act: 'duplicate', label: 'Дублировать все вкладки', run: () => {
          group.tabs.slice().forEach((id) => MB.duplicateTab(id));
          ui.renderTabCards();
        } },
      { act: 'ungroup', label: 'Разгруппировать', run: () => {
          MB.ungroup(group.id);
          ui.expandedGroup = null;
          ui.renderTabCards();
          MB.toast('Группа разгруппирована');
        } },
      { act: 'newtab', label: 'Добавить вкладку в группу', run: () => {
          const tab = MB.createTab('', { activate: false });
          MB.groupTabs(tab.id, group.tabs[0]);
          ui.renderTabCards();
        } },
      { act: 'close', label: 'Закрыть группу', danger: true, run: () => {
          MB.removeGroup(group.id, true);
          ui.renderTabCards();
        } },
    ]);
  };

  const bindTileGesture = (tile, tab) => {
    let state = null;

    tile.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target.closest('button')) return;
      state = {
        x: event.clientX,
        y: event.clientY,
        moved: false,
        menu: false,
        target: null,
        pointerId: event.pointerId,
        timer: 0,
      };
      state.timer = window.setTimeout(() => {
        if (!state || state.moved) return;
        state.menu = true;
        if (navigator.vibrate) navigator.vibrate(10);
        ui.openTabMenu(tab, tile);
      }, 1000);
    });

    tile.addEventListener('pointermove', (event) => {
      if (!state) return;
      const dx = event.clientX - state.x;
      const dy = event.clientY - state.y;
      if (!state.moved && Math.abs(dx) + Math.abs(dy) > 10) {
        state.moved = true;
        clearTimeout(state.timer);
        tile.classList.add('is-drag');
        try {
          tile.setPointerCapture(state.pointerId);
        } catch {
          /* без захвата */
        }
        if (navigator.vibrate) navigator.vibrate(8);
      }
      if (!state.moved) return;
      document.querySelectorAll('.tabTile.is-over').forEach((node) => node.classList.remove('is-over'));
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.tabTile');
      if (under && under !== tile) {
        under.classList.add('is-over');
        state.target = under;
      } else {
        state.target = null;
      }
    });

    const finish = () => {
      if (!state) return;
      const current = state;
      state = null;
      clearTimeout(current.timer);
      tile.classList.remove('is-drag');
      document.querySelectorAll('.tabTile.is-over').forEach((node) => node.classList.remove('is-over'));
      if (current.menu) return;
      if (current.moved && current.target) {
        if (current.target.dataset.groupId) {
          const group = MB.groupById(current.target.dataset.groupId);
          if (group && group.tabs[0]) {
            MB.groupTabs(tab.id, group.tabs[0]);
            MB.toast(`Добавлено в «${group.name}»`);
            ui.renderTabCards();
          }
          return;
        }
        const targetId = Number(current.target.dataset.tabId);
        if (targetId && targetId !== tab.id) {
          const group = MB.groupTabs(tab.id, targetId);
          ui.renderTabCards();
          MB.toast(group ? `Группа «${group.name}»` : 'Не удалось объединить');
        }
        return;
      }
      if (current.moved) {
        if (!current.target && MB.groupOf(tab.id)) {
          MB.ungroupTab(tab.id);
          MB.toast('Вкладка вышла из группы');
          ui.renderTabCards();
        }
        return;
      }
      MB.selectTab(tab.id);
      ui.closeTabs();
    };

    tile.addEventListener('pointerup', finish);
    tile.addEventListener('pointercancel', () => {
      if (!state) return;
      clearTimeout(state.timer);
      state = null;
      tile.classList.remove('is-drag');
    });

    tile.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      ui.openTabMenu(tab, tile);
    });
  };

  ui.renderTabCards = () => {
    if (!el.tabCards) return;
    el.tabCards.innerHTML = '';
    const query = String(ui.tabQuery || '').trim().toLowerCase();
    const match = (tab) =>
      !query || `${tab.title || ''} ${tab.url || ''}`.toLowerCase().includes(query);
    let painted = 0;
    const inGroup = new Set();
    MB.groups.forEach((group) => group.tabs.forEach((id) => inGroup.add(id)));

    const expanded = ui.expandedGroup ? MB.groupById(ui.expandedGroup) : null;
    if (expanded) {
      const bar = document.createElement('div');
      bar.className = 'groupBar';
      bar.innerHTML = `
        <span class="groupBar__dot" style="background:${esc(expanded.color)}"></span>
        <input class="groupBar__name" type="text" value="${esc(expanded.name)}" maxlength="40" aria-label="Название группы">
        <button type="button" data-group-ungroup>Разгруппировать</button>
        <button type="button" data-group-back>Все вкладки</button>`;
      const nameInput = bar.querySelector('.groupBar__name');
      /* Название сохраняется сразу: и по Enter, и по уходу фокуса. */
      const commitName = () => {
        const name = String(nameInput.value || '').trim();
        if (!name) {
          nameInput.value = expanded.name;
          return;
        }
        if (name !== expanded.name) {
          MB.renameGroup(expanded.id, name);
          MB.toast(`Группа «${name}»`);
        }
      };
      nameInput.addEventListener('change', commitName);
      nameInput.addEventListener('blur', commitName);
      nameInput.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          commitName();
          nameInput.blur();
        }
        if (event.key === 'Escape') nameInput.value = expanded.name;
      });
      bar.querySelector('[data-group-ungroup]').addEventListener('click', () => {
        MB.ungroup(expanded.id);
        ui.expandedGroup = null;
        ui.renderTabCards();
        MB.toast('Группа разгруппирована');
      });
      bar.querySelector('[data-group-back]').addEventListener('click', () => {
        ui.expandedGroup = null;
        ui.renderTabCards();
      });
      el.tabCards.append(bar);
      for (const id of expanded.tabs) {
        const tab = MB.tabs.get(id);
        if (tab && match(tab)) {
          el.tabCards.append(tabTile(tab));
          painted += 1;
        }
      }
      if (!painted) el.tabCards.insertAdjacentHTML('beforeend', '<p class="dockEmpty">В этой группе ничего не найдено.</p>');
      return;
    }

    for (const tab of MB.tabs.values()) {
      if (inGroup.has(tab.id) || !match(tab)) continue;
      el.tabCards.append(tabTile(tab));
      painted += 1;
    }

    for (const group of MB.groups) {
      if (query) {
        const named = group.name.toLowerCase().includes(query);
        const inside = group.tabs.some((id) => {
          const tab = MB.tabs.get(id);
          return tab && match(tab);
        });
        if (!named && !inside) continue;
      }
      el.tabCards.append(groupTile(group));
      painted += 1;
    }

    if (!painted) {
      el.tabCards.insertAdjacentHTML('beforeend', '<p class="dockEmpty">Ничего не найдено. Попробуйте другое слово.</p>');
    }
  };

  ui.tabQuery = '';

  ui.openTabs = () => {
    if (!el.tabspane) return;
    ui.expandedGroup = null;
    ui.tabQuery = '';
    const search = document.getElementById('tabSearch');
    if (search) search.value = '';
    el.tabspane.hidden = false;
    ui.renderTabCards();
  };

  ui.closeTabs = () => {
    if (el.tabspane) el.tabspane.hidden = true;
    ui.closeFloating();
  };

  /* ── Полноэкранное меню ────────────────────────────────── */

  let menuOpen = false;

  ui.menuIsOpen = () => menuOpen;

  ui.openMenu = () => {
    if (!el.menuSheet) return;
    menuOpen = true;
    el.menuSheet.hidden = false;
    el.menuSheet.classList.add('is-open');
    document.documentElement.classList.add('menu-open');
    el.menu?.setAttribute('aria-expanded', 'true');
    el.menuPanel.classList.remove('is-closing');
    /* Фокус в панель — чтобы Esc и Tab работали сразу. */
    setTimeout(() => el.menuPanel.querySelector('.menu__x')?.focus({ preventScroll: true }), 40);
    if (el.menuHint) el.menuHint.textContent = MB.activeTab()?.url
      ? `Текущая страница: ${MB.hostOf(MB.activeTab().url)}`
      : 'Нажмите вне меню — закроется';
  };

  ui.closeMenu = () => {
    if (!el.menuSheet || !menuOpen) return;
    menuOpen = false;
    el.menu?.setAttribute('aria-expanded', 'false');
    el.menuSheet.classList.remove('is-open');
    document.documentElement.classList.remove('menu-open');
    el.menuPanel.classList.add('is-closing');
    setTimeout(() => {
      if (menuOpen) return;
      el.menuSheet.hidden = true;
      el.menuPanel.classList.remove('is-closing');
    }, 240);
  };

  ui.toggleMenu = () => (menuOpen ? ui.closeMenu() : ui.openMenu());

  /* ── Панели ────────────────────────────────────────────── */

  let currentPanel = null;

  const PANEL_TITLES = {
    passwords: 'Менеджер паролей',
    notes: 'Заметки',
    bookmarks: 'Избранное',
    history: 'Журнал',
    downloads: 'Загрузки',
    settings: 'Параметры',
    fontsize: 'Размер текста',
    clear: 'Удалить данные',
    extensions: 'Расширения',
    metroai: 'Metro AI',
    keys: 'Горячие клавиши',
    privacy: 'Конфиденциальность',
    start: 'Стартовая страница',
    customize: 'Кастомизация',
    theme2009: '2009 theme',
  };

  /* Панели из app/js/customize.js добавляются сюда и не требуют правки ядра. */
  ui.panelRenderers = ui.panelRenderers || {};

  ui.openPanel = (name) => {
    if (!el.panelDialog) return;
    currentPanel = name;
    el.panelTitle.textContent = PANEL_TITLES[name] || 'Панель';
    el.panelBody.innerHTML = '';
    if (!el.panelDialog.open) el.panelDialog.showModal();
    renderPanel(name);
  };

  ui.closePanel = () => {
    currentPanel = null;
    if (el.panelDialog?.open) el.panelDialog.close();
  };

  const renderPanel = (name) => {
    if (!el.panelBody) return;
    if (name === 'passwords') renderVault();
    else if (name === 'notes') renderNotes();
    else if (name === 'bookmarks') renderBookmarks();
    else if (name === 'history') renderHistory();
    else if (name === 'downloads') renderDownloads();
    else if (name === 'settings') {
      renderSettings();
      bindHomeControls();
    }
    else if (name === 'fontsize') renderFontSize();
    else if (name === 'clear') renderClearData();
    else if (name === 'extensions') renderExtensions();
    else if (name === 'metroai') renderMetroAI();
    else if (name === 'keys') renderKeys();
    else if (name === 'privacy') renderPrivacy();
    else if (name === 'start') renderStart();
    else if (ui.panelRenderers && ui.panelRenderers[name]) ui.panelRenderers[name]();
  };

  ui.refreshPanel = () => {
    if (currentPanel) renderPanel(currentPanel);
  };

  const listItem = (item, onOpen, onDelete) => {
    const row = document.createElement('div');
    row.className = 'dockItem';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'dockItem__open';
    open.innerHTML = `
      <span class="dockItem__icon">${esc((item.title || MB.hostOf(item.url)).trim().charAt(0).toUpperCase() || '•')}</span>
      <span class="dockItem__main"><b>${esc(item.title || item.url)}</b><small>${esc(MB.hostOf(item.url))}</small></span>`;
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
    const tools = document.createElement('div');
    tools.className = 'panelTools';
    tools.innerHTML = '<button type="button" data-tool="clear-history" class="is-danger">Очистить журнал</button>';
    el.panelBody.append(tools);
    tools.querySelector('[data-tool="clear-history"]').addEventListener('click', () => {
      MB.setHistory([]);
      renderHistoryRefresh();
    });

    if (!MB.history.length) {
      el.panelBody.insertAdjacentHTML('beforeend', '<p class="dockEmpty">Пока пусто. Всё, что вы открываете, появится здесь.</p>');
      return;
    }
    const list = document.createElement('div');
    list.className = 'panelList';
    for (const item of MB.history.slice(0, 200)) {
      list.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closePanel();
          },
          () => {
            MB.setHistory(MB.history.filter((row) => row.url !== item.url));
            renderHistoryRefresh();
          },
        ),
      );
    }
    el.panelBody.append(list);
  };

  const renderHistoryRefresh = () => {
    el.panelBody.innerHTML = '';
    renderHistory();
  };

  const renderNotes = () => {
    const value = MB.store.get('notes', '');
    el.panelBody.innerHTML = `
      <textarea class="notesArea" placeholder="Ваши заметки хранятся только на этом устройстве">${MB.esc(value)}</textarea>
      <div class="panelTools"><button type="button" data-save>Сохранить</button></div>`;
    const area = el.panelBody.querySelector('.notesArea');
    el.panelBody.querySelector('[data-save]').addEventListener('click', () => {
      MB.store.set('notes', area.value);
      MB.toast('Заметка сохранена');
    });
  };

  const renderBookmarks = () => {
    if (!MB.bookmarks.length) {
      el.panelBody.innerHTML = '<p class="dockEmpty">Избранного нет. Нажмите звезду у адреса или «Добавьте в избранное».</p>';
      return;
    }
    for (const item of MB.bookmarks) {
      el.panelBody.append(
        listItem(
          item,
          () => {
            MB.navigate(item.url);
            ui.closePanel();
          },
          () => {
            MB.setBookmarks(MB.bookmarks.filter((row) => row.url !== item.url));
            el.panelBody.innerHTML = '';
            renderBookmarks();
          },
        ),
      );
    }
  };

  const renderDownloads = () => {
    const tools = document.createElement('div');
    tools.className = 'panelTools';
    tools.innerHTML = window.metrobrowser?.openDownloads
      ? '<button type="button" data-tool="open-folder">Открыть папку загрузок</button>'
      : '';
    if (tools.innerHTML) el.panelBody.append(tools);
    tools.querySelector('[data-tool="open-folder"]')?.addEventListener('click', () => window.metrobrowser?.openDownloads?.());

    if (!MB.downloads.length) {
      el.panelBody.insertAdjacentHTML(
        'beforeend',
        '<p class="dockEmpty">Файлы, которые вы скачаете, появятся здесь: имя, прогресс и кнопка «Открыть».</p>',
      );
      return;
    }
    for (const item of MB.downloads.slice(0, 100)) {
      const percent = Math.round((item.percent || (item.state === 'done' ? 1 : 0)) * 100);
      const state = item.state === 'done' ? 'скачано' : item.state === 'progress' ? `${percent}%` : 'ошибка';
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'dlRow';
      row.innerHTML = `
        <span class="dlRow__top"><b>${esc(item.name || item.url)}</b><small>${esc(state)}</small></span>
        <span class="dlRow__bar"><i style="width:${percent}%"></i></span>
        <span class="dlRow__path">${esc(item.path || item.url || '')}</span>`;
      row.addEventListener('click', () => MB.openDownload(item));
      el.panelBody.append(row);
    }
  };

  ui.refreshDownloads = () => {
    if (currentPanel === 'downloads') {
      el.panelBody.innerHTML = '';
      renderDownloads();
    }
  };

  const themeSeg = () => `
    <div class="seg" data-theme-seg>
      <button type="button" data-theme-set="light" class="${MB.settings.theme === 'light' ? 'is-active' : ''}">Светлая</button>
      <button type="button" data-theme-set="dark" class="${MB.settings.theme === 'dark' ? 'is-active' : ''}">Тёмная</button>
      <button type="button" data-theme-set="system" class="${MB.settings.theme === 'system' ? 'is-active' : ''}">Система</button>
    </div>`;

  const switchRow = (label, hint, key, checked) => `
    <label class="setRow">
      <span class="setRow__label"><b>${label}</b><small>${hint}</small></span>
      <span class="switch"><input type="checkbox" data-toggle="${key}"${checked ? ' checked' : ''}><i></i></span>
    </label>`;

  const renderSettings = () => {
    const home = String(MB.settings.homeUrl || '').trim();
    el.panelBody.innerHTML = `
      <div class="settingsGroup">
        <h3>Оформление</h3>
        <div class="setRow setRow--col"><span class="setRow__label"><b>Тема</b><small>светлая, тёмная или как в системе</small></span>${themeSeg()}</div>
        ${switchRow('Жидкое стекло', 'прозрачные панели и жидкие рамки', 'glass', MB.settings.glass)}
        ${switchRow('Анимации', 'плавные переходы и появление панелей', 'animations', MB.settings.animations)}
        <button class="setRow" type="button" data-open-panel="customize"><span class="setRow__label"><b>Кастомизация</b><small>цвета, градиент, фон и шрифт</small></span><span class="setRow__value">›</span></button>
        <button class="setRow" type="button" data-open-panel="theme2009"><span class="setRow__label"><b>2009 theme</b><small>${MB.settings.custom?.skin === '2009' ? 'включена' : 'стекло и глянец прошлой эпохи'}</small></span><span class="setRow__value">›</span></button>
      </div>
      <div class="settingsGroup">
        <h3>Главная страница</h3>
        <div class="setRow setRow--col">
          <span class="setRow__label"><b>Что открывать как главную</b><small>${home ? `своя страница: ${esc(MB.hostOf(home))}` : 'встроенная главная с обоями и виджетами'}</small></span>
          <div class="homeField">
            <input type="url" data-home-input placeholder="https://example.com" value="${esc(home)}" spellcheck="false">
            <button type="button" data-home-save>Сохранить</button>
          </div>
          <div class="homeQuick">
            <button type="button" data-home-current>Взять текущую страницу</button>
            <button type="button" data-home-builtin>Встроенная</button>
          </div>
        </div>
      </div>
      <div class="settingsGroup">
        <h3>Браузер</h3>
        <div class="setRow"><span class="setRow__label"><b>Поисковая система</b><small>по умолчанию для адресной строки</small></span>
          <select data-engine>
            ${Object.entries(MB.ENGINES).map(([key, eng]) => `<option value="${key}"${MB.settings.engine === key ? ' selected' : ''}>${esc(eng.name)}</option>`).join('')}
          </select>
        </div>
        <button class="setRow" type="button" data-open-panel="fontsize">
          <span class="setRow__label"><b>Размер текста</b><small>крупнее или мельче для сайтов</small></span>
          <span class="setRow__value">${MB.textScaleLabel()}</span>
        </button>
        ${switchRow('Панель избранного', 'показывать под адресной строкой', 'bookmarkBar', MB.settings.showBookmarkBar)}
        ${switchRow('Сохранять вкладки', 'открывать их после запуска', 'session', MB.settings.saveSession)}
      </div>
      <div class="settingsGroup">
        <h3>Данные</h3>
        <button class="setRow" type="button" data-open-panel="bookmarks"><span class="setRow__label"><b>Избранное</b><small>сохранённые страницы</small></span><span class="setRow__value">${MB.bookmarks.length}</span></button>
        <button class="setRow" type="button" data-open-panel="history"><span class="setRow__label"><b>Журнал</b><small>посещённые страницы</small></span><span class="setRow__value">${MB.history.length}</span></button>
        <button class="setRow" type="button" data-open-panel="downloads"><span class="setRow__label"><b>Загрузки</b><small>файлы и их прогресс</small></span><span class="setRow__value">${MB.downloads.length}</span></button>
        <button class="setRow" type="button" data-open-panel="passwords"><span class="setRow__label"><b>Менеджер паролей</b><small>зашифрованные логины и пароли</small></span><span class="setRow__value">›</span></button>
        <button class="setRow" type="button" data-open-panel="clear"><span class="setRow__label"><b>Удалить данные</b><small>за час, сутки, неделю или всё время</small></span><span class="setRow__value">›</span></button>
      </div>
      <div class="settingsGroup">
        <h3>Ещё</h3>
        <button class="setRow" type="button" data-open-panel="extensions"><span class="setRow__label"><b>Расширения Chrome</b><small>Chrome Web Store и .crx</small></span><span class="setRow__value">›</span></button>
        <button class="setRow" type="button" data-open-panel="keys"><span class="setRow__label"><b>Горячие клавиши</b><small>всё с клавиатуры</small></span></button>
        <button class="setRow" type="button" data-update><span class="setRow__label"><b>Центр обновления</b><small>проверить новую версию</small></span></button>
        <button class="setRow" type="button" data-about><span class="setRow__label"><b>О браузере</b><small>версия ${esc(MB.DISPLAY_VERSION || MB.APP_VERSION)}</small></span></button>
      </div>`;
  };

  /* Своя главная: адрес сохраняется сразу, пустое поле — встроенная. */
  const setHome = (raw) => {
    const value = String(raw || '').trim();
    const url = !value || /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`;
    MB.settings.homeUrl = url;
    MB.saveSettings();
    MB.toast(url ? `Главная: ${MB.hostOf(url)}` : 'Главная: встроенная страница');
    renderPanel('settings');
  };

  const bindHomeControls = () => {
    el.panelBody.querySelector('[data-home-save]')?.addEventListener('click', () => {
      setHome(el.panelBody.querySelector('[data-home-input]')?.value || '');
    });
    el.panelBody.querySelector('[data-home-input]')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        setHome(event.target.value);
      }
    });
    el.panelBody.querySelector('[data-home-builtin]')?.addEventListener('click', () => setHome(''));
    el.panelBody.querySelector('[data-home-current]')?.addEventListener('click', () => {
      const url = MB.activeTab()?.url;
      if (!url) {
        MB.toast('Сначала откройте страницу');
        return;
      }
      setHome(url);
    });
  };

  /* ── Менеджер паролей ─────────────────────────────────── */

  const vaultTool = () => MB.vault;
  let vaultQuery = '';
  let vaultEditing = '';
  let vaultLockTimer = 0;
  const vaultGen = { length: 18, upper: true, digits: true, symbols: true, value: '' };

  const armVaultLock = () => {
    clearTimeout(vaultLockTimer);
    if (!vaultTool()?.isUnlocked?.()) return;
    vaultLockTimer = setTimeout(() => {
      vaultTool().lock();
      if (currentPanel === 'passwords') renderPanel('passwords');
      MB.toast('Менеджер паролей заблокирован');
    }, 5 * 60 * 1000);
  };

  const copyText = async (value, label) => {
    const text = String(value == null ? '' : value);
    if (!text) {
      MB.toast('Нечего копировать');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      MB.toast(`${label || 'Текст'} скопирован`);
    } catch {
      MB.toast('Буфер обмена недоступен — скопируйте вручную');
    }
  };

  const vaultHost = (url) => {
    const value = String(url || '').trim();
    if (!value) return '';
    try {
      return new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`).host.replace(/^www\./, '');
    } catch {
      return value;
    }
  };

  const vaultUrl = (url) => {
    const value = String(url || '').trim();
    if (!value) return '';
    return /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`;
  };

  const vaultInitial = (entry) => (entry.title || vaultHost(entry.url) || '?').trim().charAt(0).toUpperCase();

  const vaultHealth = (list) => {
    const weak = list.filter((entry) => entry.password && vaultTool().strength(entry.password).score <= 1).length;
    const counts = new Map();
    for (const entry of list) if (entry.password) counts.set(entry.password, (counts.get(entry.password) || 0) + 1);
    const reused = list.filter((entry) => entry.password && counts.get(entry.password) > 1).length;
    return { weak, reused };
  };

  const renderVaultSetup = () => {
    el.panelBody.innerHTML = `
      <div class="vaultHero">
        <span class="vaultHero__mark">🔐</span>
        <b>Менеджер паролей</b>
        <small>Логины и пароли лежат только на этом устройстве — в зашифрованном виде</small>
      </div>
      <div class="vaultCard">
        <label class="vaultField"><span>Мастер-пароль</span><input type="password" data-vault-new autocomplete="new-password" placeholder="Минимум 6 символов"></label>
        <label class="vaultField"><span>Повторите пароль</span><input type="password" data-vault-new2 autocomplete="new-password" placeholder="Ещё раз"></label>
        <p class="vaultNote" data-vault-note>Мастер-пароль не сохраняется: без него хранилище не открыть.</p>
        <button class="primaryBtn" type="button" data-vault-create>Создать хранилище</button>
      </div>
      <p class="vaultFootnote">AES-256-GCM · PBKDF2 · 120 000 итераций · без облака</p>`;

    const pass = el.panelBody.querySelector('[data-vault-new]');
    const pass2 = el.panelBody.querySelector('[data-vault-new2]');
    const note = el.panelBody.querySelector('[data-vault-note]');
    const button = el.panelBody.querySelector('[data-vault-create]');
    const fail = (text) => {
      note.textContent = text;
      note.classList.add('is-error');
    };
    const submit = async () => {
      const value = pass.value;
      if (value.length < 6) {
        fail('Мастер-пароль — минимум 6 символов');
        pass.focus();
        return;
      }
      if (value !== pass2.value) {
        fail('Пароли не совпадают');
        pass2.focus();
        return;
      }
      button.disabled = true;
      button.textContent = 'Создаём…';
      try {
        await vaultTool().create(value);
        vaultEditing = '';
        MB.toast('Хранилище паролей создано');
        renderVault();
      } catch {
        fail('Не удалось создать хранилище: нужен https и современный браузер');
        button.disabled = false;
        button.textContent = 'Создать хранилище';
      }
    };
    button?.addEventListener('click', submit);
    [pass, pass2].forEach((input) =>
      input?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          submit();
        }
      }),
    );
    pass?.focus();
  };

  const renderVaultLock = () => {
    el.panelBody.innerHTML = `
      <div class="vaultHero">
        <span class="vaultHero__mark">🔒</span>
        <b>Пароли под замком</b>
        <small>Введите мастер-пароль, чтобы открыть записи</small>
      </div>
      <div class="vaultCard">
        <label class="vaultField"><span>Мастер-пароль</span><input type="password" data-vault-unlock autocomplete="current-password" placeholder="••••••••"></label>
        <p class="vaultNote" data-vault-note>Автоблокировка — через 5 минут бездействия.</p>
        <button class="primaryBtn" type="button" data-vault-open>Открыть</button>
      </div>
      <details class="vaultDetails">
        <summary>Забыли мастер-пароль?</summary>
        <p>Хранилище зашифровано ключом из мастер-пароля, поэтому восстановить его нельзя. Можно только удалить записи и начать заново.</p>
        <button class="dangerBtn" type="button" data-vault-reset>Сбросить хранилище</button>
      </details>`;

    const input = el.panelBody.querySelector('[data-vault-unlock]');
    const note = el.panelBody.querySelector('[data-vault-note]');
    const button = el.panelBody.querySelector('[data-vault-open]');
    const open = async () => {
      if (!input.value) {
        input.focus();
        return;
      }
      button.disabled = true;
      button.textContent = 'Открываем…';
      try {
        await vaultTool().unlock(input.value);
        input.value = '';
        MB.toast('Хранилище открыто');
        renderVault();
      } catch {
        note.textContent = 'Неверный мастер-пароль';
        note.classList.add('is-error');
        input.select();
        if (navigator.vibrate) navigator.vibrate(30);
      } finally {
        button.disabled = false;
        button.textContent = 'Открыть';
      }
    };
    button?.addEventListener('click', open);
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        open();
      }
    });
    el.panelBody.querySelector('[data-vault-reset]')?.addEventListener('click', async () => {
      if (!window.confirm('Удалить хранилище и все записи? Отменить это будет нельзя.')) return;
      await vaultTool().reset();
      vaultEditing = '';
      MB.toast('Хранилище удалено');
      renderVault();
    });
    input?.focus();
  };

  const vaultRowMarkup = (entry) => {
    const strength = vaultTool().strength(entry.password);
    const sub = [entry.login, vaultHost(entry.url), entry.tags].filter(Boolean).join(' · ');
    return `<div class="vaultRow" data-vault-id="${esc(entry.id)}">
      <span class="vaultRow__mark">${esc(vaultInitial(entry))}</span>
      <span class="vaultRow__main"><b>${esc(entry.title)}</b><small>${esc(sub || 'без сайта и логина')}</small></span>
      <span class="vaultDot s${strength.score}" title="Пароль: ${esc(strength.label)}"></span>
      <span class="vaultRow__acts">
        <button type="button" data-vault-copy-login title="Копировать логин"${entry.login ? '' : ' disabled'}>Логин</button>
        <button type="button" data-vault-copy-pass title="Копировать пароль">Пароль</button>
        <button type="button" data-vault-open-site title="Открыть сайт"${entry.url ? '' : ' disabled'}>↗</button>
        <button type="button" data-vault-edit title="Изменить">✎</button>
        <button type="button" class="is-danger" data-vault-del title="Удалить">✕</button>
      </span>
    </div>`;
  };

  const vaultFormMarkup = (entry) => {
    const row = entry || { title: '', url: '', login: '', password: '', note: '', tags: '' };
    return `<form class="vaultForm" data-vault-form>
      <div class="vaultForm__head"><b>${entry ? 'Изменить запись' : 'Новая запись'}</b><button type="button" data-vault-cancel aria-label="Отмена">✕</button></div>
      <label class="vaultField"><span>Название</span><input name="title" maxlength="80" required placeholder="Например, Почта" value="${esc(row.title)}"></label>
      <label class="vaultField"><span>Сайт</span><input name="url" inputmode="url" spellcheck="false" placeholder="example.com" value="${esc(row.url)}"></label>
      <label class="vaultField"><span>Логин</span><input name="login" autocomplete="off" spellcheck="false" value="${esc(row.login)}"></label>
      <label class="vaultField"><span>Пароль</span>
        <span class="vaultField__row">
          <input name="password" type="password" autocomplete="new-password" spellcheck="false" value="${esc(row.password)}">
          <button type="button" data-vault-reveal>Показать</button>
        </span>
        <span class="vaultMeter" data-vault-meter></span>
      </label>
      <label class="vaultField"><span>Заметка</span><textarea name="note" rows="2" maxlength="2000">${esc(row.note)}</textarea></label>
      <label class="vaultField"><span>Метки</span><input name="tags" maxlength="120" placeholder="работа, банк" value="${esc(row.tags)}"></label>
      <div class="vaultForm__actions">
        <button type="button" data-vault-cancel>Отмена</button>
        <button type="submit" class="primaryBtn">Сохранить</button>
      </div>
    </form>`;
  };

  const renderVault = () => {
    if (!el.panelBody) return;
    if (!vaultTool()?.exists?.()) {
      renderVaultSetup();
      return;
    }
    if (!vaultTool().isUnlocked()) {
      renderVaultLock();
      return;
    }
    armVaultLock();

    const all = vaultTool().entries();
    const health = vaultHealth(all);
    const needle = vaultQuery.trim().toLowerCase();
    const list = needle
      ? all.filter((entry) =>
          `${entry.title} ${entry.url} ${entry.login} ${entry.tags} ${entry.note}`.toLowerCase().includes(needle),
        )
      : all;
    const editing = vaultEditing && vaultEditing !== 'new' ? all.find((entry) => entry.id === vaultEditing) : null;
    if (vaultEditing && vaultEditing !== 'new' && !editing) vaultEditing = '';

    el.panelBody.innerHTML = `
      <div class="vaultHead">
        <span class="vaultStats">
          <span><b>${all.length}</b> записей</span>
          <span class="${health.weak ? 'is-warn' : ''}">слабых: ${health.weak}</span>
          <span class="${health.reused ? 'is-warn' : ''}">повторов: ${health.reused}</span>
        </span>
        <button class="vaultLockBtn" type="button" data-vault-lock title="Заблокировать">🔒<span>Закрыть</span></button>
      </div>
      <div class="vaultTools">
        <input class="vaultSearch" type="search" data-vault-search placeholder="Поиск по названию, сайту, логину" value="${esc(vaultQuery)}" autocomplete="off">
        <button class="primaryBtn vaultAdd" type="button" data-vault-add>+ Запись</button>
      </div>
      ${vaultEditing ? vaultFormMarkup(editing) : ''}
      <div class="vaultList">
        ${list.map(vaultRowMarkup).join('') || `<p class="dockEmpty">${needle ? 'Ничего не найдено.' : 'Пока пусто. Нажмите «+ Запись» или сгенерируйте пароль ниже.'}</p>`}
      </div>
      <details class="vaultDetails vaultGen"${vaultEditing ? ' open' : ''}>
        <summary>Генератор паролей</summary>
        <div class="vaultGen__out">
          <code data-vault-gen-out>${esc(vaultGen.value) || '—'}</code>
          <button type="button" data-vault-gen-refresh title="Ещё вариант">↻</button>
          <button type="button" data-vault-gen-copy>Копировать</button>
        </div>
        <label class="vaultGen__row"><span>Длина</span><input type="range" min="8" max="48" step="1" value="${vaultGen.length}" data-vault-gen-length><output data-vault-gen-length-out>${vaultGen.length}</output></label>
        <div class="vaultGen__checks">
          <label><input type="checkbox" data-vault-gen-upper${vaultGen.upper ? ' checked' : ''}> A–Z</label>
          <label><input type="checkbox" data-vault-gen-digits${vaultGen.digits ? ' checked' : ''}> 0–9</label>
          <label><input type="checkbox" data-vault-gen-symbols${vaultGen.symbols ? ' checked' : ''}> !@#</label>
        </div>
        <button type="button" class="secondaryBtn" data-vault-gen-use>Подставить в запись</button>
      </details>
      <div class="vaultFoot">
        <button type="button" data-vault-export>Экспорт</button>
        <button type="button" data-vault-import>Импорт</button>
        <button type="button" data-vault-import-browser>Импорт из браузера</button>
        <span class="vaultFoot__note">AES-256-GCM · только на устройстве</span>
      </div>
      <input type="file" accept="application/json,.json" data-vault-file hidden>`;

    const search = el.panelBody.querySelector('[data-vault-search]');
    search?.addEventListener('input', () => {
      vaultQuery = search.value;
      const position = search.selectionStart;
      renderVault();
      const next = el.panelBody.querySelector('[data-vault-search]');
      if (next) {
        next.focus();
        next.setSelectionRange(position, position);
      }
    });

    el.panelBody.querySelector('[data-vault-add]')?.addEventListener('click', () => {
      vaultEditing = 'new';
      renderVault();
      el.panelBody.querySelector('[name="title"]')?.focus();
    });

    el.panelBody.querySelectorAll('[data-vault-lock]').forEach((button) =>
      button.addEventListener('click', () => {
        vaultTool().lock();
        MB.toast('Менеджер паролей заблокирован');
        renderVault();
      }),
    );

    const formNode = el.panelBody.querySelector('[data-vault-form]');
    if (formNode) {
      const passInput = formNode.querySelector('[name="password"]');
      const meter = formNode.querySelector('[data-vault-meter]');
      const paintMeter = () => {
        const strength = vaultTool().strength(passInput.value);
        meter.dataset.score = String(strength.score);
        meter.title = passInput.value ? `Надёжность: ${strength.label} · ${strength.percent}%` : '';
      };
      paintMeter();
      passInput.addEventListener('input', paintMeter);
      formNode.querySelector('[data-vault-reveal]')?.addEventListener('click', (event) => {
        const hidden = passInput.type === 'password';
        passInput.type = hidden ? 'text' : 'password';
        event.currentTarget.textContent = hidden ? 'Скрыть' : 'Показать';
      });
      formNode.querySelectorAll('[data-vault-cancel]').forEach((button) =>
        button.addEventListener('click', () => {
          vaultEditing = '';
          renderVault();
        }),
      );
      formNode.addEventListener('submit', async (event) => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(formNode).entries());
        data.url = vaultUrl(data.url);
        data.title = String(data.title || '').trim() || vaultHost(data.url) || 'Без названия';
        if (!data.password) {
          MB.toast('Введите пароль');
          passInput.focus();
          return;
        }
        try {
          if (vaultEditing === 'new') await vaultTool().add(data);
          else await vaultTool().update(vaultEditing, data);
          vaultEditing = '';
          MB.toast('Запись сохранена');
          renderVault();
        } catch {
          MB.toast('Не удалось сохранить запись');
        }
      });
    }

    el.panelBody.querySelectorAll('[data-vault-id]').forEach((node) => {
      const id = node.dataset.vaultId;
      const entry = all.find((row) => row.id === id);
      if (!entry) return;
      node.querySelector('[data-vault-copy-login]')?.addEventListener('click', () => copyText(entry.login, 'Логин'));
      node.querySelector('[data-vault-copy-pass]')?.addEventListener('click', () => copyText(entry.password, 'Пароль'));
      node.querySelector('[data-vault-open-site]')?.addEventListener('click', () => {
        if (!entry.url) return;
        ui.closePanel();
        MB.navigate(entry.url);
      });
      node.querySelector('[data-vault-edit]')?.addEventListener('click', () => {
        vaultEditing = id;
        renderVault();
      });
      node.querySelector('[data-vault-del]')?.addEventListener('click', async () => {
        if (!window.confirm(`Удалить запись «${entry.title}»?`)) return;
        await vaultTool().remove(id);
        if (vaultEditing === id) vaultEditing = '';
        MB.toast('Запись удалена');
        renderVault();
      });
    });

    const genOut = el.panelBody.querySelector('[data-vault-gen-out]');
    const refreshGen = () => {
      vaultGen.value = vaultTool().generate(vaultGen);
      if (genOut) genOut.textContent = vaultGen.value;
    };
    if (!vaultGen.value) refreshGen();
    el.panelBody.querySelector('[data-vault-gen-refresh]')?.addEventListener('click', refreshGen);
    el.panelBody.querySelector('[data-vault-gen-copy]')?.addEventListener('click', () => copyText(vaultGen.value, 'Пароль'));
    el.panelBody.querySelector('[data-vault-gen-length]')?.addEventListener('input', (event) => {
      vaultGen.length = Number(event.target.value) || 18;
      const out = el.panelBody.querySelector('[data-vault-gen-length-out]');
      if (out) out.textContent = String(vaultGen.length);
      refreshGen();
    });
    [
      ['data-vault-gen-upper', 'upper'],
      ['data-vault-gen-digits', 'digits'],
      ['data-vault-gen-symbols', 'symbols'],
    ].forEach(([selector, key]) =>
      el.panelBody.querySelector(`[${selector}]`)?.addEventListener('change', (event) => {
        vaultGen[key] = event.target.checked;
        if (!vaultGen.upper && !vaultGen.digits && !vaultGen.symbols) {
          vaultGen.upper = true;
          event.target.checked = true;
        }
        refreshGen();
      }),
    );
    el.panelBody.querySelector('[data-vault-gen-use]')?.addEventListener('click', () => {
      const target = el.panelBody.querySelector('[data-vault-form] [name="password"]');
      if (!target) {
        copyText(vaultGen.value, 'Пароль');
        return;
      }
      target.value = vaultGen.value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      MB.toast('Пароль подставлен');
    });

    el.panelBody.querySelector('[data-vault-export]')?.addEventListener('click', () => {
      const data = vaultTool().exportPayload();
      if (!data) return;
      const blob = new Blob([data], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `metrobrowser-passwords-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      MB.toast('Зашифрованная копия сохранена');
    });

    const fileInput = el.panelBody.querySelector('[data-vault-file]');
    el.panelBody.querySelector('[data-vault-import]')?.addEventListener('click', () => fileInput?.click());
    el.panelBody.querySelector('[data-vault-import-browser]')?.addEventListener('click', async () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,.json,.txt,text/csv,application/json,text/plain';
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const text = await file.text();
        try {
          const added = await vaultTool().importBrowser(text);
          MB.toast(added ? `Импортировано записей: ${added}` : 'Новых записей нет');
          renderVault();
        } catch {
          MB.toast('Не удалось импортировать');
        }
      });
      input.click();
    });
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const text = await file.text();
      const password = window.prompt('Мастер-пароль файла (от того хранилища, из которого сделан экспорт)');
      if (!password) return;
      try {
        const added = await vaultTool().importPayload(text, password);
        MB.toast(added ? `Импортировано записей: ${added}` : 'Новых записей нет');
        renderVault();
      } catch {
        MB.toast('Не удалось расшифровать файл: другой мастер-пароль');
      }
    });
  };

  const AI_ACTIONS = [
    ['improve', 'Улучшить текст'],
    ['fix', 'Исправить ошибки'],
    ['shorten', 'Сократить'],
    ['official', 'Официальный стиль'],
    ['friendly', 'Дружелюбнее'],
    ['continue', 'Продолжить'],
  ];

  const renderMetroAI = () => {
    el.panelBody.innerHTML = `
      <div class="aiHero">
        <span class="aiHero__icon" aria-hidden="true">✦</span>
        <div class="aiHero__text">
          <b>Metro AI</b>
          <small>Настоящая нейросеть: переписывает весь текст и думает над заданием, а не добавляет смайлик в начало.</small>
        </div>
      </div>
      <p class="aiLabel">Что сделать с текстом</p>
      <div class="aiChips" role="group" aria-label="Действия Metro AI">
        ${AI_ACTIONS.map(([key, label]) => `<button type="button" class="aiChip" data-ai-task="${key}">${label}</button>`).join('')}
      </div>
      <label class="aiField">
        <span class="aiLabel">Ваш текст</span>
        <textarea data-ai-input rows="7" placeholder="Вставьте или напишите текст — Metro AI перепишет его целиком"></textarea>
      </label>
      <div class="aiCustom">
        <input type="text" data-ai-instruction placeholder="Своё задание: «переведи на английский», «сделай заголовок»…">
        <button type="button" class="secondaryBtn" data-ai-custom>Выполнить</button>
      </div>
      <div class="aiOut" data-ai-out hidden>
        <div class="aiOut__head">
          <b>Ответ Metro AI</b>
          <small data-ai-status></small>
        </div>
        <div class="aiOut__text" data-ai-text></div>
        <div class="aiOut__tools">
          <button type="button" class="primaryBtn" data-ai-apply>Заменить</button>
          <button type="button" class="secondaryBtn" data-ai-copy>Копировать</button>
          <button type="button" class="secondaryBtn" data-ai-retry>Ещё вариант</button>
        </div>
      </div>
      <p class="aiNote">Текст отправляется в нейросеть по защищённому соединению. Не вставляйте пароли и коды подтверждения.</p>`;

    const input = el.panelBody.querySelector('[data-ai-input]');
    const instruction = el.panelBody.querySelector('[data-ai-instruction]');
    const out = el.panelBody.querySelector('[data-ai-out]');
    const output = el.panelBody.querySelector('[data-ai-text]');
    const status = el.panelBody.querySelector('[data-ai-status]');
    const applyBtn = el.panelBody.querySelector('[data-ai-apply]');
    let last = null;
    let busy = false;

    const setBusy = (value, label) => {
      busy = value;
      el.panelBody.querySelectorAll('[data-ai-task], [data-ai-custom], [data-ai-apply], [data-ai-retry], [data-ai-copy]').forEach((node) => {
        node.disabled = value;
      });
      if (label) status.textContent = label;
      out.classList.toggle('is-busy', value);
    };

    const run = async (action) => {
      if (busy) return;
      const text = input.value.trim();
      if (!text) {
        MB.toast('Введите текст');
        input.focus();
        return;
      }
      if (!MB.ai) {
        MB.toast('Metro AI не загрузился — обновите страницу');
        return;
      }
      last = action;
      out.hidden = false;
      output.textContent = '';
      setBusy(true, 'Metro AI думает…');
      try {
        const result = action.kind === 'custom'
          ? await MB.ai.custom(action.instruction, text)
          : await MB.ai.run(action.task, text);
        output.textContent = result;
        out.dataset.hasResult = '1';
        if (applyBtn) applyBtn.disabled = false;
        setBusy(false, 'готово');
      } catch (error) {
        output.textContent = 'Не получилось получить ответ. Проверьте интернет и нажмите «Ещё вариант».';
        out.dataset.hasResult = '';
        setBusy(false, error?.message || 'ошибка');
        if (applyBtn) applyBtn.disabled = true;
      }
    };

    el.panelBody.querySelectorAll('[data-ai-task]').forEach((button) => {
      button.addEventListener('click', () => run({ kind: 'task', task: button.dataset.aiTask }));
    });
    el.panelBody.querySelector('[data-ai-custom]')?.addEventListener('click', () => {
      const value = instruction.value.trim();
      if (!value) {
        MB.toast('Напишите задание для Metro AI');
        instruction.focus();
        return;
      }
      run({ kind: 'custom', instruction: value });
    });
    instruction?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        el.panelBody.querySelector('[data-ai-custom]')?.click();
      }
    });
    el.panelBody.querySelector('[data-ai-retry]')?.addEventListener('click', () => {
      if (last) run(last);
    });
    applyBtn?.addEventListener('click', () => {
      if (!out.dataset.hasResult) return;
      input.value = output.textContent;
      input.focus();
      MB.toast('Текст заменён');
    });
    el.panelBody.querySelector('[data-ai-copy]')?.addEventListener('click', async () => {
      const text = output.textContent;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        MB.toast('Скопировано');
      } catch {
        const area = document.createElement('textarea');
        area.value = text;
        document.body.append(area);
        area.select();
        try { document.execCommand('copy'); MB.toast('Скопировано'); } catch { MB.toast('Не удалось скопировать'); }
        area.remove();
      }
    });
  };

  const renderFontSize = () => {
    const value = MB.settings.textScale;
    el.panelBody.innerHTML = `
      <p class="sheet__text">Размер текста применяется к открытым сайтам. Изображения и кнопки масштабируются вместе с текстом.</p>
      <div class="fontPreview"><b style="font-size:${15 * value}px">Metrobrowser</b><p style="font-size:${13 * value}px">Так текст будет выглядеть на страницах: спокойно, крупно и без прыжков.</p></div>
      <div class="fontStepper">
        <button type="button" data-font="-">A−</button>
        <output data-font-label>${MB.textScaleLabel()}</output>
        <button type="button" data-font="+">A+</button>
      </div>
      <div class="rangeRow"><input type="range" min="80" max="160" step="5" value="${Math.round(value * 100)}" data-font-range><span>${MB.textScaleLabel()}</span></div>
      <button class="primaryBtn" type="button" data-font-reset>Сбросить 100%</button>`;

    const apply = (scale) => {
      MB.settings.textScale = Math.min(1.6, Math.max(0.8, Math.round(scale * 100) / 100));
      MB.saveSettings();
      MB.applyTextScale();
      renderPanel('fontsize');
    };

    el.panelBody.querySelectorAll('[data-font]').forEach((button) =>
      button.addEventListener('click', () => apply(value + (button.dataset.font === '+' ? 0.05 : -0.05))),
    );
    el.panelBody.querySelector('[data-font-range]')?.addEventListener('change', (event) => apply(Number(event.target.value) / 100));
    el.panelBody.querySelector('[data-font-reset]')?.addEventListener('click', () => apply(1));
  };

  let clearPeriod = 0;
  const CLEAR_PERIODS = [
    { ms: 0, label: 'Час' },
    { ms: 24 * 3600 * 1000, label: '24 часа' },
    { ms: 7 * 24 * 3600 * 1000, label: '7 дней' },
    { ms: 28 * 24 * 3600 * 1000, label: '4 недели' },
    { ms: -1, label: 'Всё время' },
  ];

  const renderClearData = () => {
    const counts = MB.dataCounts();
    el.panelBody.innerHTML = `
      <p class="sheet__text">Выберите срок. Будут удалены записи только за этот период — остальное останется на месте.</p>
      <div class="filterRow" data-period-row>
        ${CLEAR_PERIODS.map((p, i) => `<button type="button" data-period="${i}" class="${i === clearPeriod ? 'is-active' : ''}">${p.label}</button>`).join('')}
      </div>
      <label class="setRow"><span class="setRow__label"><b>Журнал</b><small>${counts.history} записей</small></span><span class="switch"><input type="checkbox" data-part="history" checked><i></i></span></label>
      <label class="setRow"><span class="setRow__label"><b>Кэш адресов</b><small>${counts.cache} адресов в подсказках</small></span><span class="switch"><input type="checkbox" data-part="cache" checked><i></i></span></label>
      <label class="setRow"><span class="setRow__label"><b>Загрузки</b><small>${counts.downloads} в списке (файлы на диске остаются)</small></span><span class="switch"><input type="checkbox" data-part="downloads"><i></i></span></label>
      <label class="setRow"><span class="setRow__label"><b>Избранное</b><small>${counts.bookmarks} страниц</small></span><span class="switch"><input type="checkbox" data-part="bookmarks"><i></i></span></label>
      <button class="setRow" type="button" data-desktop-version><span class="setRow__label"><b>Версия для ПК</b><small>${MB.activeTab()?.desktop ? 'включена для этой вкладки: сайт как на компьютере' : 'показать сайт так, как он выглядит на компьютере'}</small></span><span class="setRow__value">${MB.activeTab()?.desktop ? 'вкл' : 'выкл'}</span></button>
      <button class="dangerBtn" type="button" data-clear-run>Удалить выбранное</button>
      <button class="setRow" type="button" data-clear-all><span class="setRow__label"><b>Удалить всё сразу</b><small>журнал, кэш адресов, сессия и список загрузок</small></span><span class="setRow__value">›</span></button>`;

    el.panelBody.querySelectorAll('[data-period]').forEach((button) =>
      button.addEventListener('click', () => {
        clearPeriod = Number(button.dataset.period);
        el.panelBody.querySelectorAll('[data-period]').forEach((node) => node.classList.toggle('is-active', node === button));
      }),
    );

    el.panelBody.querySelector('[data-clear-run]')?.addEventListener('click', () => {
      const period = CLEAR_PERIODS[clearPeriod];
      const cutoff = period.ms === -1 ? Number.MAX_SAFE_INTEGER : Date.now() - period.ms;
      const parts = {};
      el.panelBody.querySelectorAll('[data-part]').forEach((input) => {
        parts[input.dataset.part] = input.checked;
      });
      if (!Object.values(parts).some(Boolean)) {
        MB.toast('Отметьте, что удалить');
        return;
      }
      MB.clearData(cutoff, parts);
      MB.toast(`Удалено за период «${period.label}»`);
      renderPanel('clear');
    });

    el.panelBody.querySelector('[data-clear-all]')?.addEventListener('click', () => {
      MB.clearSiteData();
      renderPanel('clear');
    });

    /* «Версия для ПК» на телефоне: сайт открывается как на компьютере. */
    el.panelBody.querySelector('[data-desktop-version]')?.addEventListener('click', () => {
      MB.toggleDesktopSite();
      renderPanel('clear');
    });
  };

  const renderExtensions = async () => {
    const bridge = window.metrobrowser?.extensions;
    if (!bridge) {
      el.panelBody.innerHTML = `
        <div class="aboutHero">
          <span class="menu__ico menu__ico--blue" style="width:56px;height:56px;border-radius:18px">
            <svg viewBox="0 0 24 24" aria-hidden="true" style="width:30px;height:30px"><path d="M9.5 4.2a2 2 0 0 1 4 0h2.3a1 1 0 0 1 1 1V8a2 2 0 0 1 0 4v2.9a1 1 0 0 1-1 1h-2.6a2 2 0 0 0-3.8 0H6.9a1 1 0 0 1-1-1v-2.9a2 2 0 0 1 0-3.8V5.2a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          </span>
          <b>Расширения Chrome</b>
          <span>В веб-версии расширения запускаются в отдельной вкладке. Откройте магазин Chrome, выберите расширение и установите его как закладку/ярлык.</span>
        </div>
        <div class="extStore">
          <a class="primaryBtn" href="https://chromewebstore.google.com/" target="_blank" rel="noopener">Открыть магазин расширений Chrome</a>
          <p class="sheet__text">Популярные: блокировщики рекламы, менеджеры паролей, переводчики, тёмные темы. После выбора нажмите «Установить» на странице расширения.</p>
        </div>`;
      return;
    }

    el.panelBody.innerHTML = '<p class="sheet__text">Загружаем расширения…</p>';
    let result;
    try {
      result = await bridge.list();
    } catch (error) {
      result = { ok: false, error: String(error && error.message ? error.message : error) };
    }
    if (currentPanel !== 'extensions') return;

    const items = result?.items || [];
    el.panelBody.innerHTML = `
      <div class="extHero">
        <span class="extHero__ico">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9.5 4.2a2 2 0 0 1 4 0h2.3a1 1 0 0 1 1 1V8a2 2 0 0 1 0 4v2.9a1 1 0 0 1-1 1h-2.6a2 2 0 0 0-3.8 0H6.9a1 1 0 0 1-1-1v-2.9a2 2 0 0 1 0-3.8V5.2a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
        </span>
        <div><b>Установщик расширений Chrome</b><small>Ссылка из Chrome Web Store, ID расширения или файл .crx. Расширения работают во вкладках браузера.</small></div>
      </div>
      <div class="extInstall">
        <div class="extInstall__row">
          <input type="url" data-ext-url placeholder="https://chromewebstore.google.com/detail/…" spellcheck="false">
          <button type="button" data-ext-install>Установить</button>
        </div>
        <button class="extFileBtn" type="button" data-ext-file>Установить из файла .crx</button>
        <p class="extError" data-ext-error ${result?.ok === false ? '' : 'hidden'}>${esc(result?.error || '')}</p>
      </div>
      <div class="extList">
        ${
          items.length
            ? items
                .map(
                  (item) => `
          <div class="extCard" data-ext-id="${esc(item.id)}">
            <span class="extCard__ico">${esc(String(item.name || '?').trim().charAt(0).toUpperCase() || '?')}</span>
            <span class="extCard__main"><b>${esc(item.name)}</b><small>v${esc(item.version)} · ${item.enabled ? 'включено' : 'выключено'}</small></span>
            <span class="extCard__actions">
              <label class="switch" title="${item.enabled ? 'Выключить' : 'Включить'}"><input type="checkbox" data-ext-toggle ${item.enabled ? 'checked' : ''}><i></i></label>
              <button type="button" data-ext-remove title="Удалить" aria-label="Удалить">✕</button>
            </span>
          </div>`,
                )
                .join('')
            : '<p class="extEmpty">Пока ни одного расширения. Вставьте ссылку из Chrome Web Store выше.</p>'
        }
      </div>
      <p class="extNote">Расширения получают доступ к открытым страницам. Ставьте только те, которым доверяете. После установки перезапуск не нужен.</p>`;

    const errorBox = el.panelBody.querySelector('[data-ext-error]');
    const showError = (message) => {
      if (!errorBox) return;
      errorBox.hidden = !message;
      errorBox.textContent = message || '';
    };

    el.panelBody.querySelector('[data-ext-install]')?.addEventListener('click', async (event) => {
      const input = el.panelBody.querySelector('[data-ext-url]');
      const value = String(input?.value || '').trim();
      if (!value) {
        showError('Вставьте ссылку Chrome Web Store или ID расширения.');
        input?.focus();
        return;
      }
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Устанавливаем…';
      showError('');
      try {
        const installed = await bridge.installUrl(value);
        if (!installed?.ok) showError(installed?.error || 'Не удалось установить расширение.');
        else {
          MB.toast(`Расширение установлено: ${installed.item?.name || 'готово'}`);
          await renderExtensions();
        }
      } catch (error) {
        showError(String(error && error.message ? error.message : error));
      } finally {
        button.disabled = false;
        button.textContent = 'Установить';
      }
    });

    el.panelBody.querySelector('[data-ext-file]')?.addEventListener('click', async () => {
      showError('');
      try {
        const installed = await bridge.installFile();
        if (installed?.canceled) return;
        if (!installed?.ok) showError(installed?.error || 'Не удалось установить файл.');
        else {
          MB.toast(`Расширение установлено: ${installed.item?.name || 'готово'}`);
          await renderExtensions();
        }
      } catch (error) {
        showError(String(error && error.message ? error.message : error));
      }
    });

    el.panelBody.querySelectorAll('[data-ext-toggle]').forEach((input) => {
      input.addEventListener('change', async () => {
        const card = input.closest('[data-ext-id]');
        const id = card?.dataset.extId;
        const enabled = input.checked;
        const response = await bridge.toggle(id, enabled);
        if (!response?.ok) {
          input.checked = !enabled;
          MB.toast(response?.error || 'Не удалось переключить расширение');
          return;
        }
        MB.toast(enabled ? 'Расширение включено' : 'Расширение выключено');
        await renderExtensions();
      });
    });

    el.panelBody.querySelectorAll('[data-ext-remove]').forEach((button) => {
      button.addEventListener('click', async () => {
        const card = button.closest('[data-ext-id]');
        const id = card?.dataset.extId;
        if (!id) return;
        const response = await bridge.remove(id);
        if (!response?.ok) {
          MB.toast(response?.error || 'Не удалось удалить расширение');
          return;
        }
        MB.toast('Расширение удалено');
        await renderExtensions();
      });
    });
  };

  const renderPrivacy = () => {
    el.panelBody.innerHTML = `
      <div class="settingsGroup">
        <h3>Приватность</h3>
        <p class="sheet__text">Metrobrowser не отправляет статистику и не создаёт аккаунтов. Журнал, избранное и настройки лежат только на устройстве.</p>
        <button class="setRow" type="button" data-private><span class="setRow__label"><b>Новая вкладка InPrivate</b><small>без записи в журнал и кэш адресов</small></span><span class="setRow__value">›</span></button>
        <button class="setRow" type="button" data-open-panel="clear"><span class="setRow__label"><b>Удалить данные</b><small>выбрать срок и разделы</small></span><span class="setRow__value">›</span></button>
      </div>`;
    el.panelBody.querySelector('[data-private]')?.addEventListener('click', () => {
      MB.openIncognitoWindow();
      ui.closePanel();
      ui.closeMenu();
    });
  };

  const renderStart = () => {
    el.panelBody.innerHTML = `
      <p class="sheet__text">Обои, виджеты, жидкое стекло и закреплённые страницы настраиваются на самой главной — кнопка с ползунками в правом верхнем углу.</p>
      <div class="settingsGroup">
        <button class="setRow" type="button" data-goto-home><span class="setRow__label"><b>Открыть главную</b><small>поиск, разделы и закреплённые</small></span><span class="setRow__value">›</span></button>
        <button class="setRow" type="button" data-home-settings><span class="setRow__label"><b>Настроить главную</b><small>открыть её настройки</small></span><span class="setRow__value">›</span></button>
      </div>`;
    el.panelBody.querySelector('[data-goto-home]')?.addEventListener('click', () => {
      MB.openHome();
      ui.closePanel();
      ui.closeMenu();
    });
    el.panelBody.querySelector('[data-home-settings]')?.addEventListener('click', () => {
      MB.openHome();
      ui.closePanel();
      ui.closeMenu();
      const frame = el.homeFrame;
      try {
        frame.contentDocument?.getElementById('settingsBtn')?.click();
      } catch {
        MB.toast('Откройте настройки кнопкой на главной');
      }
    });
  };

  const renderKeys = () => {
    const rows = [
      ['Ctrl + T', 'новая вкладка'],
      ['Ctrl + W', 'закрыть вкладку'],
      ['Ctrl + L', 'адресная строка'],
      ['Ctrl + D', 'в избранное'],
      ['Ctrl + F', 'поиск по странице'],
      ['Ctrl + Shift + T', 'экран вкладок'],
      ['Ctrl + H', 'журнал'],
      ['Ctrl + J', 'загрузки'],
      ['Ctrl + U', 'центр обновления'],
      ['Ctrl + Shift + L', 'менеджер паролей'],
      ['Ctrl + + / −', 'масштаб страницы'],
      ['Alt + ← / →', 'назад и вперёд'],
    ];
    el.panelBody.innerHTML = `<div class="aboutRows">${rows
      .map(([key, what]) => `<div class="aboutRow"><span>${what}</span><b>${esc(key)}</b></div>`)
      .join('')}</div>`;
  };

  /* ── Центр обновления ──────────────────────────────────── */

  let lastUpdate = null;

  const sourceHost = (url) => {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch {
      return url || '';
    }
  };

  const versionRows = (result) => {
    const rows = (result.versions || []).length
      ? result.versions
      : [{ label: MB.platformLabel(result.platform), version: result.latest || result.current, current: result.current }];
    return rows
      .map(
        (row) => `<div><span>${esc(row.label)}</span><b>${esc(row.version || '—')}${row.current === result.current ? ' · у вас' : ''}</b></div>`,
      )
      .join('');
  };

  const updateDiagnostics = (result) => {
    if (!result.ok) {
      return `<details class="updateDiag"><summary>Что проверено</summary><pre>${esc(
        (result.errors || []).join('\n') || 'ни один адрес не ответил',
      )}</pre></details>`;
    }
    if (!result.errors || !result.errors.length) return '';
    return `<details class="updateDiag"><summary>Резервные адреса</summary><pre>${esc(result.errors.join('\n'))}</pre></details>`;
  };

  const downloadLabel = (result) => {
    if (result.platform === 'linux') {
      return `Скачать AppImage (${result.info?.arch === 'arm64' ? 'arm64' : 'x86_64'})`;
    }
    if (result.platform === 'windows') return `Скачать установщик ${esc(result.latest)}`;
    if (result.platform === 'android') return `Скачать APK ${esc(result.latest)}`;
    return 'Открыть страницу загрузок';
  };

  ui.openUpdateCenter = async () => {
    if (!el.updateDialog) return;
    if (!el.updateDialog.open) el.updateDialog.showModal();
    el.updateBody.innerHTML = '<p class="sheet__text">Проверяем новую версию…</p>';
    let result;
    try {
      result = await MB.checkUpdate();
    } catch {
      result = { ok: false, current: MB.APP_VERSION, latest: '', hasUpdate: false, versions: [], errors: [] };
    }
    lastUpdate = result;
    const platformName = MB.platformLabel(result.platform);
    const arch = result.info?.arch === 'arm64' ? ' · arm64' : '';

    if (!result.ok) {
      el.updateBody.innerHTML = `
        <div class="updateHero updateHero--warn">
          <b>Не удалось связаться с сервером версий</b>
          <span>${esc(platformName)}${arch} · установлено ${esc(result.current)}</span>
        </div>
        <p class="sheet__text">Проверка идёт по очереди через несколько адресов (GitHub, GitHub Pages, jsDelivr). Ни один не ответил — проверьте интернет или повторите через минуту.</p>
        <div class="updateActions">
          <button class="primary" type="button" data-update-direct>Скачать установщик вручную</button>
          <button class="secondary" type="button" data-update-retry>Проверить снова</button>
          <button class="secondary" type="button" data-update-page>Открыть страницу загрузок</button>
        </div>
        <p class="sheet__text">Если автообновление не сработало: скачайте установщик вручную, закройте браузер и запустите его. Настройки, вкладки и пароли сохранятся.</p>
        ${updateDiagnostics(result)}`;
      hideMenuUpdate();
      return;
    }

    if (result.hasUpdate) {
      el.updateBody.innerHTML = `
        <div class="updateHero">
          <b>Доступно обновление ${esc(result.latest)}</b>
          <span>${esc(platformName)}${arch} · установлено ${esc(result.current)}</span>
        </div>
        <div class="sheet__versions">${versionRows(result)}</div>
        ${result.notes ? `<div class="updateNotes">${esc(result.notes)}</div>` : ''}
        <p class="sheet__text">Обновление ставится поверх текущей версии — удалять приложение не нужно.</p>
        <div class="updateActions">
          <button class="primary" type="button" data-update-install>${downloadLabel(result)}</button>
          <button class="secondary" type="button" data-update-page>Все версии</button>
          ${result.portable ? `<button class="secondary" type="button" data-update-portable>Портативная версия</button>` : ''}
        </div>
        <p class="updateMeta">Источник: ${esc(sourceHost(result.source))} · проверено ${new Date(result.checkedAt || Date.now()).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</p>
        ${updateDiagnostics(result)}`;
      showMenuUpdate(result);
    } else {
      el.updateBody.innerHTML = `
        <div class="updateHero updateHero--ok">
          <b>У вас самая новая версия</b>
          <span>${esc(platformName)}${arch} · ${esc(result.current)}</span>
        </div>
        <div class="sheet__versions">${versionRows(result)}</div>
        <p class="sheet__text">Проверка выполнена только что. Обновление не нужно.</p>
        <div class="updateActions">
          <button class="secondary" type="button" data-update-retry>Проверить снова</button>
          <button class="secondary" type="button" data-update-page>Все версии</button>
        </div>
        <p class="updateMeta">Источник: ${esc(sourceHost(result.source))}</p>
        ${updateDiagnostics(result)}`;
      hideMenuUpdate();
    }

    el.updateBody.dataset.page = result.page || MB.UPDATE_PAGE;
    if (el.menuDot) el.menuDot.hidden = !result.hasUpdate;
    if (el.dockVersion) el.dockVersion.textContent = result.current || MB.APP_VERSION;
  };

  const showMenuUpdate = (result) => {
    const box = document.getElementById('menuUpdate');
    const label = document.getElementById('menuUpdateVersion');
    if (!box || !result?.hasUpdate) return;
    if (label) label.textContent = result.latest || '';
    box.hidden = false;
  };

  const hideMenuUpdate = () => {
    const box = document.getElementById('menuUpdate');
    if (box) box.hidden = true;
  };

  ui.checkUpdateQuietly = async () => {
    try {
      const result = await MB.checkUpdate();
      if (result.ok && result.hasUpdate) {
        if (el.menuDot) el.menuDot.hidden = false;
        showMenuUpdate(result);
      }
    } catch {
      /* тихая проверка не мешает работе */
    }
  };

  /* ── Избранное под адресной строкой ────────────────────── */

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
    el.star.title = on ? 'Убрать из избранного (Ctrl+D)' : 'В избранное (Ctrl+D)';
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
    if (!MB.IS_APP) {
      MB.toast('Поиск по странице работает в приложении');
      return;
    }
    const text = el.findInput.value;
    if (!text) {
      tab.view.stopFindInPage('clearSelection');
      el.findCount.textContent = '';
      return;
    }
    tab.view.findInPage(text, { forward: !backwards, findNext: Boolean(tab.findMatch) });
    tab.findMatch = text;
  };

  /* ── Действия меню ─────────────────────────────────────── */

  const menuAction = (action) => {
    if (!action) return;
    if (action === 'tabs') {
      ui.closeMenu();
      ui.openTabs();
      return;
    }
    if (action === 'about') {
      ui.closeMenu();
      el.aboutDialog?.showModal();
      return;
    }
    if (action === 'passwords') {
      ui.closeMenu();
      ui.openPanel('passwords');
      return;
    }
    if (action === 'metroai') {
      ui.closeMenu();
      ui.openPanel('metroai');
      return;
    }
    if (action === 'theme') {
      ui.closeMenu();
      MB.settings.theme = MB.settings.theme === 'dark' ? 'light' : 'dark';
      MB.saveSettings();
      MB.applyTheme();
      MB.toast(MB.settings.theme === 'dark' ? 'Тёмная тема' : 'Светлая тема');
      return;
    }
    if (action === 'notes') {
      ui.closeMenu();
      ui.openPanel('notes');
      return;
    }
    if (action === 'newtab') {
      ui.closeMenu();
      MB.createTab('', { activate: true });
      return;
    }
    if (action === 'bookmarks' || action === 'history' || action === 'downloads' || action === 'settings' || action === 'fontsize') {
      ui.closeMenu();
      ui.openPanel(action);
      return;
    }
    if (action === 'find') {
      ui.closeMenu();
      toggleFind(true);
      return;
    }
    if (action === 'translate') {
      ui.closeMenu();
      MB.toggleTranslate();
      return;
    }
    if (action === 'home') {
      ui.closeMenu();
      MB.openHome();
      return;
    }
    if (action === 'incognito') {
      ui.closeMenu();
      MB.openIncognitoWindow();
      return;
    }
    if (action === 'bookmarkAdd') {
      ui.closeMenu();
      MB.toggleBookmark();
      return;
    }
    if (action === 'desktop') {
      ui.closeMenu();
      MB.toggleDesktopSite();
      return;
    }
    if (action === 'clear') {
      ui.closeMenu();
      ui.openPanel('clear');
      return;
    }
    if (action === 'customize') {
      ui.closeMenu();
      ui.openPanel('customize');
      return;
    }
    if (action === 'theme2009') {
      ui.closeMenu();
      ui.openPanel('theme2009');
      return;
    }
    if (action === 'extensions') {
      ui.closeMenu();
      ui.openPanel('extensions');
      return;
    }
    if (action === 'share') {
      ui.closeMenu();
      MB.share();
    }
  };

  /* ── Смена поисковой системы ───────────────────────────── */

  let pendingEngine = null;

  const applyEngine = (key) => {
    MB.settings.engine = key;
    MB.saveSettings();
    const select = el.panelBody?.querySelector('[data-engine]');
    if (select) select.value = key;
    MB.toast(`Поиск: ${MB.engine().name}`);
  };

  const askEngine = (key) => {
    if (!MB.ENGINES[key] || key === MB.settings.engine) return;
    if (key === 'metrosearch') {
      applyEngine(key);
      return;
    }
    pendingEngine = key;
    const dialog = document.getElementById('engineDialog');
    const name = dialog?.querySelector('[data-engine-name]');
    if (name) name.textContent = MB.ENGINES[key].name;
    if (dialog && !dialog.open) dialog.showModal();
    else applyEngine(key);
  };

  const cancelEngine = () => {
    pendingEngine = null;
    const select = el.panelBody?.querySelector('[data-engine]');
    if (select) select.value = MB.settings.engine;
    document.getElementById('engineDialog')?.close();
  };

  /* ── События ───────────────────────────────────────────── */

  function bindUi() {
    el.newTab?.addEventListener('click', () => MB.createTab('', { activate: true }));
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
    el.dockTabs?.addEventListener('click', ui.openTabs);
    document.getElementById('toolbarTabs')?.addEventListener('click', ui.openTabs);
    document.getElementById('tabSearch')?.addEventListener('input', (event) => {
      ui.tabQuery = event.target.value;
      ui.renderTabCards();
    });
    document.getElementById('toolbarMenu')?.addEventListener('click', () => ui.toggleMenu());
    el.tabChip?.addEventListener('click', ui.openTabs);
    document.getElementById('tabsBtn')?.addEventListener('click', ui.openTabs);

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
    el.readerClose?.addEventListener('click', () => ui.closeReader());
    el.readerBack?.addEventListener('click', () => ui.closeReader());
    el.readerToggle?.addEventListener('click', () => {
      if (!reader) return;
      reader.showOriginal = !reader.showOriginal;
      paintReader();
    });

    el.menu?.addEventListener('click', (event) => {
      event.stopPropagation();
      ui.toggleMenu();
    });

    document.getElementById('menuUpdateBtn')?.addEventListener('click', () => {
      ui.closeMenu();
      ui.openUpdateCenter();
    });

    const engineDialog = document.getElementById('engineDialog');
    engineDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-engine-keep]') || event.target === engineDialog) {
        cancelEngine();
        return;
      }
      if (event.target.closest('[data-engine-switch]')) {
        const key = pendingEngine;
        pendingEngine = null;
        engineDialog.close();
        if (key) applyEngine(key);
      }
    });

    el.menuSheet?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-menu]')) {
        ui.closeMenu();
        return;
      }
      const tile = event.target.closest('[data-menu]');
      if (tile) menuAction(tile.dataset.menu);
    });

    el.tabspane?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-tabs]')) ui.closeTabs();
    });

    el.panelDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-panel]') || event.target === el.panelDialog) {
        ui.closePanel();
        return;
      }
      const themeBtn = event.target.closest('[data-theme-set]');
      if (themeBtn) {
        MB.settings.theme = themeBtn.dataset.themeSet;
        MB.saveSettings();
        MB.applyTheme();
        el.panelBody.querySelectorAll('[data-theme-set]').forEach((node) =>
          node.classList.toggle('is-active', node.dataset.themeSet === MB.settings.theme),
        );
        return;
      }
      const nav = event.target.closest('[data-open-panel]');
      if (nav) {
        ui.openPanel(nav.dataset.openPanel);
        return;
      }
      if (event.target.closest('[data-update]')) {
        ui.closePanel();
        ui.openUpdateCenter();
        return;
      }
      if (event.target.closest('[data-about]')) {
        ui.closePanel();
        el.aboutDialog?.showModal();
        return;
      }
    });

    el.panelDialog?.addEventListener('change', (event) => {
      const select = event.target.closest('[data-engine]');
      if (select) {
        askEngine(select.value);
        return;
      }
      const toggle = event.target.closest('[data-toggle]');
      if (!toggle) return;
      const key = toggle.dataset.toggle;
      if (key === 'glass') {
        MB.settings.glass = toggle.checked;
        MB.saveSettings();
        MB.applyGlass();
        MB.toast(MB.settings.glass ? 'Жидкое стекло включено' : 'Жидкое стекло выключено');
      } else if (key === 'animations') {
        MB.settings.animations = toggle.checked;
        MB.saveSettings();
        document.documentElement.dataset.animations = toggle.checked ? 'on' : 'off';
      } else if (key === 'desktop') {
        if (!MB.toggleDesktopSite(toggle.checked)) toggle.checked = false;
      } else if (key === 'bookmarkBar') {
        MB.settings.showBookmarkBar = toggle.checked;
        MB.saveSettings();
        ui.renderBookmarksBar();
      } else if (key === 'session') {
        MB.settings.saveSession = toggle.checked;
        MB.saveSettings();
        MB.saveSession();
      }
    });

    el.updateDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-update]') || event.target === el.updateDialog) {
        el.updateDialog.close();
        return;
      }
      const openUrl = (url) => {
        if (window.metrobrowser?.openExternal) window.metrobrowser.openExternal(url);
        else window.open(url, '_blank', 'noopener');
      };
      if (event.target.closest('[data-update-install]')) {
        el.updateDialog.close();
        MB.openUpdate(lastUpdate);
      }
      if (event.target.closest('[data-update-retry]')) ui.openUpdateCenter();
      if (event.target.closest('[data-update-page]')) openUrl(el.updateBody.dataset.page || MB.UPDATE_PAGE);
      if (event.target.closest('[data-update-direct]')) {
        const direct = MB.detectPlatform().kind === 'android' ? MB.UPDATE_APK : MB.UPDATE_SETUP;
        openUrl(direct);
      }
      if (event.target.closest('[data-update-portable]') && lastUpdate?.portable) openUrl(lastUpdate.portable);
    });

    el.aboutDialog?.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-about]') || event.target === el.aboutDialog) el.aboutDialog.close();
      const open = event.target.closest('[data-open]');
      if (open) {
        el.aboutDialog.close();
        MB.createTab(open.dataset.open);
      }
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
        const tab = MB.activeTab();
        if (!tab) return;
        tab.view?.reload();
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
      if (mod && event.shiftKey && key === 'l') {
        event.preventDefault();
        ui.openPanel('passwords');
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
        ui.openPanel('history');
        return;
      }
      if (mod && key === 'b') {
        event.preventDefault();
        ui.openPanel('bookmarks');
        return;
      }
      if (mod && key === 'j') {
        event.preventDefault();
        ui.openPanel('downloads');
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
        if (ui.closeFloating()) {
          /* меню закрыто */
        }
        if (el.panelDialog?.open) ui.closePanel();
        else if (menuOpen) ui.closeMenu();
        else if (el.tabspane && !el.tabspane.hidden) ui.closeTabs();
        else if (el.findbar && !el.findbar.hidden) toggleFind(false);
        else if (el.suggest && !el.suggest.hidden) MB.closeSuggest();
        else if (el.updateDialog?.open) el.updateDialog.close();
      }
    });
  }

  /* ── Запуск ────────────────────────────────────────────── */

  MB.applyTheme();
  MB.applyGlass();
  document.documentElement.dataset.animations = MB.settings.animations ? 'on' : 'off';

  /* Компьютерная раскладка: без нижней панели, с полосой вкладок
     и маленькой кнопкой «все вкладки». В приложении она всегда включена,
     в браузере — на широком окне. */
  const shellQuery = window.matchMedia('(min-width: 781px)');
  const syncShell = () => {
    const pc = MB.IS_APP || shellQuery.matches;
    document.documentElement.classList.toggle('is-pc', pc);
  };
  syncShell();
  if (shellQuery.addEventListener) shellQuery.addEventListener('change', syncShell);
  else if (shellQuery.addListener) shellQuery.addListener(syncShell);
  bindUi();
  MB.bindDownloads();
  ui.renderBookmarksBar();
  ui.syncMenuHint?.();

  if (MB.INCOGNITO) {
    MB.createTab('', { activate: true, private: true });
    document.title = 'Metrobrowser — InPrivate';
    ui.afterSelect();
  } else if (!MB.restoreSession()) MB.createTab('', { activate: true });
  else ui.afterSelect();

  const params = new URLSearchParams(location.search);
  /* Веб-версия из служебного меню: ?shell=pc или ?shell=phone —
     принудительно включает нужную раскладку панелей. */
  const shell = params.get('shell');
  if (shell === 'pc' || shell === 'phone') document.documentElement.dataset.shell = shell;
  /* ── Аккаунт (Firebase) ─────────────────────────────────── */

  const ACCOUNT_BG = 'https://yourimageshare.com/ib/fad08auMPJ.png';

  ui.renderAccount = () => {
    const user = window.MBFirebase?.user || null;
    const nameEl = document.getElementById('menuAccountName');
    const subEl = document.getElementById('menuAccountSub');
    if (!nameEl || !subEl) return;
    if (user) {
      nameEl.textContent = user.displayName || user.email || 'Аккаунт';
      subEl.textContent = user.emailVerified ? 'аккаунт подтверждён' : 'подтвердите e-mail';
    } else {
      nameEl.textContent = 'Гость';
      subEl.textContent = 'Войти в аккаунт';
    }
  };

  const accountOverlay = (html) => {
    document.querySelectorAll('.accountOverlay').forEach((n) => n.remove());
    const overlay = document.createElement('div');
    overlay.className = 'accountOverlay';
    overlay.innerHTML = html;
    document.body.append(overlay);
    return overlay;
  };

  ui.showAccountPrompt = () => {
    let seen = false;
    try { seen = localStorage.getItem('mb:accountPromptShown') === '1'; } catch { /* */ }
    if (seen) return;
    try { localStorage.setItem('mb:accountPromptShown', '1'); } catch { /* */ }
    const overlay = accountOverlay(`
      <div class="accountCard" style="background-image:url('${ACCOUNT_BG}')">
        <div class="accountCard__veil"></div>
        <div class="accountCard__body">
          <h2>Давайте войдём в аккаунт</h2>
          <p>Синхронизация закладок, паролей и настроек между устройствами.</p>
          <button class="primary accountBtn" data-act="login">Войти</button>
          <button class="ghostBtn accountSkip" data-act="skip">Пропустить</button>
        </div>
      </div>`);
    overlay.querySelector('[data-act="login"]')?.addEventListener('click', () => {
      overlay.remove();
      ui.showAccountAuth();
    });
    overlay.querySelector('[data-act="skip"]')?.addEventListener('click', () => overlay.remove());
  };

  ui.showAccountAuth = (mode = 'login') => {
    const overlay = accountOverlay(`
      <div class="accountCard" style="background-image:url('${ACCOUNT_BG}')">
        <div class="accountCard__veil"></div>
        <div class="accountCard__body">
          <h2>${mode === 'login' ? 'Вход в аккаунт' : 'Регистрация'}</h2>
          <input type="email" placeholder="E-mail" id="accEmail" autocomplete="email">
          <input type="password" placeholder="Пароль" id="accPass" autocomplete="current-password">
          <button class="primary accountBtn" data-act="submit">${mode === 'login' ? 'Войти' : 'Зарегистрироваться'}</button>
          <button class="ghostBtn accountSwitch" data-act="switch">${mode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}</button>
          <p class="accountNote" id="accNote"></p>
        </div>
      </div>`);
    const email = overlay.querySelector('#accEmail');
    const pass = overlay.querySelector('#accPass');
    const note = overlay.querySelector('#accNote');
    overlay.querySelector('[data-act="submit"]')?.addEventListener('click', async () => {
      const e = email.value.trim();
      const p = pass.value;
      if (!e || !p) { note.textContent = 'Введите e-mail и пароль'; return; }
      try {
        if (mode === 'login') {
          await window.MBFirebase.signIn(e, p);
          overlay.remove();
          MB.toast('Вход выполнен');
          ui.renderAccount();
        } else {
          const user = await window.MBFirebase.signUp(e, p);
          note.textContent = 'Письмо с подтверждением отправлено. После подтверждения вход произойдёт автоматически.';
          // ждём подтверждения
          const timer = setInterval(async () => {
            try { await window.MBFirebase.api.reload(user); } catch { /* */ }
            if (user.emailVerified) {
              clearInterval(timer);
              overlay.remove();
              MB.toast('E-mail подтверждён, вход выполнен');
              ui.renderAccount();
            }
          }, 4000);
        }
      } catch (err) {
        note.textContent = err?.message || 'Ошибка входа';
      }
    });
    overlay.querySelector('[data-act="switch"]')?.addEventListener('click', () => {
      overlay.remove();
      ui.showAccountAuth(mode === 'login' ? 'register' : 'login');
    });
  };

  ui.openAccountMenu = (anchor) => {
    const user = window.MBFirebase?.user;
    const items = user
      ? [
          { act: 'manage', label: 'Управление аккаунтом', run: () => ui.manageAccount() },
          { act: 'logout', label: 'Выйти', danger: true, run: async () => { await window.MBFirebase.signOut(); MB.toast('Вы вышли'); ui.renderAccount(); } },
        ]
      : [
          { act: 'login', label: 'Войти', run: () => ui.showAccountAuth('login') },
        ];
    // reuse floatingMenu if available
    if (typeof floatingMenu === 'function') floatingMenu(anchor, items);
  };

  ui.manageAccount = async () => {
    const user = window.MBFirebase?.user;
    if (!user) return;
    const choice = prompt('Управление аккаунтом:\n1 — сменить пароль\n2 — удалить аккаунт');
    if (choice === '1') {
      const np = prompt('Новый пароль (мин. 6 символов):');
      if (!np) return;
      try { await window.MBFirebase.changePassword(np); MB.toast('Пароль изменён'); }
      catch (e) { MB.toast(e?.message || 'Ошибка'); }
    } else if (choice === '2') {
      if (!confirm('Удалить аккаунт безвозвратно?')) return;
      try { await window.MBFirebase.deleteAccount(); MB.toast('Аккаунт удалён'); ui.renderAccount(); }
      catch (e) { MB.toast(e?.message || 'Ошибка'); }
    }
  };

  // обновлять UI при изменении auth
  if (window.MBFirebase) {
    window.MBFirebase.onAuth(() => { ui.renderAccount(); });
  } else {
    setTimeout(() => { window.MBFirebase?.onAuth(() => ui.renderAccount()); }, 500);
  }

  document.getElementById('menuAccount')?.addEventListener('click', (event) => {
    ui.openAccountMenu(event.currentTarget);
  });

  // первый запуск
  setTimeout(() => {
    if (!window.MBFirebase?.user) ui.showAccountPrompt();
  }, 1800);

  ui.vaultAutofillPrompt = (url) => {
    if (!window.MB?.vault?.isUnlocked?.()) return;
    const matches = window.MB.vault.findForUrl(url);
    if (!matches.length) return;
    const entry = matches[0];
    MB.toast(`Найден пароль для ${entry.title}: скопируйте логин/пароль из менеджера`);
  };

  ui.promptSavePassword = (url) => {
    if (!window.MB?.vault?.isUnlocked?.()) return;
    if (!/login|signin|sign-in|auth|account/i.test(url || '')) return;
    if (document.querySelector('.savePassOverlay')) return;
    const overlay = document.createElement('div');
    overlay.className = 'savePassOverlay';
    overlay.innerHTML = `
      <div class="savePassCard">
        <img src="https://yourimageshare.com/ib/fad08auMPJ.png" alt="" class="savePassImg">
        <h3>Сохранить пароль?</h3>
        <p>Мы нашли форму входа на этом сайте.</p>
        <input type="text" placeholder="Логин" data-sp-login>
        <input type="password" placeholder="Пароль" data-sp-pass>
        <div class="savePassActions">
          <button type="button" data-sp-skip>Не сейчас</button>
          <button type="button" class="primary" data-sp-save>Сохранить</button>
        </div>
      </div>`;
    document.body.append(overlay);
    overlay.querySelector('[data-sp-skip]')?.addEventListener('click', () => overlay.remove());
    overlay.querySelector('[data-sp-save]')?.addEventListener('click', async () => {
      const login = overlay.querySelector('[data-sp-login]').value.trim();
      const password = overlay.querySelector('[data-sp-pass]').value;
      if (!login || !password) { MB.toast('Введите логин и пароль'); return; }
      try {
        await window.MB.vault.saveFromPage({ url, login, password });
        MB.toast('Пароль сохранён');
      } catch { MB.toast('Не удалось сохранить'); }
      overlay.remove();
    });
  };

  if (params.get('q')) MB.navigate(params.get('q'));

  window.metrobrowser?.ready?.();
  setTimeout(() => ui.checkUpdateQuietly(), 2400);
})();
