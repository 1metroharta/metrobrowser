/* Подсказки, история и предзагрузка */

import { el } from './state.js';
import { suggest, webSearch, wikiTop } from './sources.js';
import { detectLang, esc } from './util.js';
import { addHistory, clearHistory, historyList, removeHistory } from './history.js';
import { go } from './router.js';

let timer = 0;
let rows = [];
let active = -1;
let mode = 'history';

const ICON_CLOCK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.6V12l3.1 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const ICON_SEARCH =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.8 15.8 21 21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';

export function closeSuggest() {
  if (!el.suggest) return;
  el.suggest.hidden = true;
  el.suggest.innerHTML = '';
  rows = [];
  active = -1;
}

function paint() {
  if (!el.suggest) return;
  if (!rows.length) {
    closeSuggest();
    return;
  }
  const list = rows
    .map(
      (row, index) => `<li class="suggest__item${index === active ? ' is-active' : ''}" data-row="${index}">
    <button type="button">${row.kind === 'history' ? ICON_CLOCK : ICON_SEARCH}<span>${esc(row.title)}${
      row.hint ? `<small>${esc(row.hint)}</small>` : ''
    }</span></button>
  </li>`,
    )
    .join('');
  const foot =
    mode === 'history'
      ? `<div class="suggest__foot"><span>История поиска</span><button type="button" data-clear-history>Очистить</button></div>`
      : '';
  el.suggest.innerHTML = `<li class="suggest__group">${mode === 'history' ? 'Недавние запросы' : 'Подсказки'}</li>${list}${foot}`;
  el.suggest.hidden = false;
}

function showHistory() {
  mode = 'history';
  active = -1;
  rows = historyList()
    .slice(0, 8)
    .map((title) => ({ kind: 'history', title, hint: '' }));
  if (!rows.length) {
    closeSuggest();
    return;
  }
  paint();
}

let prefetchAt = 0;
let prefetchTimer = 0;

function schedulePrefetch(term) {
  clearTimeout(prefetchTimer);
  if (term.length < 4) return;
  prefetchTimer = setTimeout(() => {
    if (el.input.value.trim() !== term) return;
    const now = Date.now();
    // Реже, чтобы не выбирать лимит reader-прокси до самого поиска.
    if (now - prefetchAt < 7000) return;
    prefetchAt = now;
    const lang = detectLang(term);
    webSearch(term, lang).catch(() => {});
    wikiTop(term, lang).catch(() => {});
  }, 700);
}

export async function loadSuggest(term) {
  mode = 'suggest';
  try {
    const list = await suggest(term, detectLang(term));
    if (el.input.value.trim() !== term) return;
    const history = historyList().filter((item) =>
      item.toLowerCase().includes(term.toLowerCase()) && item.toLowerCase() !== term.toLowerCase(),
    );
    const hints = list
      .filter((item) => item.title && item.title.length < 90)
      .slice(0, 7)
      .map((item) => ({ kind: 'suggest', title: item.title, hint: item.hint }));
    rows = [...history.slice(0, 2).map((title) => ({ kind: 'history', title, hint: '' })), ...hints];
    active = -1;
    paint();
    schedulePrefetch(term);
  } catch {
    showHistory();
  }
}

function choose(index) {
  const row = rows[index];
  if (!row) return;
  el.input.value = row.title;
  closeSuggest();
  addHistory(row.title);
  go({ q: row.title, tab: 'web', page: 1 });
}

export function bindSuggest() {
  el.input?.addEventListener('focus', () => {
    if (!el.input.value.trim()) showHistory();
  });

  el.input?.addEventListener('click', () => {
    if (!el.input.value.trim() && !rows.length) showHistory();
  });

  el.input?.addEventListener('input', () => {
    const term = el.input.value.trim();
    el.clear.hidden = !el.input.value;
    clearTimeout(timer);
    if (term.length < 2) {
      showHistory();
      return;
    }
    timer = setTimeout(() => loadSuggest(term), 140);
  });

  el.input?.addEventListener('keydown', (event) => {
    if (el.suggest.hidden || !rows.length) {
      if (event.key === 'ArrowDown') showHistory();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      paint();
      el.suggest.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape') {
      closeSuggest();
    }
  });

  el.input?.addEventListener('blur', () => {
    setTimeout(() => {
      if (!el.form?.contains(document.activeElement)) closeSuggest();
    }, 140);
  });

  el.clear?.addEventListener('click', () => {
    el.input.value = '';
    el.clear.hidden = true;
    showHistory();
    el.input.focus();
  });

  el.suggest?.addEventListener('click', (event) => {
    if (event.target.closest('[data-clear-history]')) {
      clearHistory();
      closeSuggest();
      return;
    }
    const row = event.target.closest('[data-row]');
    if (!row) return;
    choose(Number(row.dataset.row));
  });

  el.suggest?.addEventListener('mousedown', (event) => {
    const del = event.target.closest('[data-del]');
    if (!del) return;
    event.preventDefault();
  });

  document.addEventListener('click', (event) => {
    if (!el.form?.contains(event.target)) closeSuggest();
  });
}

export { removeHistory };
