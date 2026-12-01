/* MetroSearch 3.1 — запуск и события интерфейса */

for (const href of ['./css/patch.css', './css/patch2.css', './css/patch3.css']) {
  if (document.querySelector(`link[href="${href}"]`)) continue;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

import { el, setLoading, state, urlFor } from './js/state.js';
import { go, readLocation, render, setBeforeRender } from './js/router.js';
import { bindSuggest, closeSuggest } from './js/suggest.js';
import { loadMoreImages } from './js/view-images.js';
import { bindShare, closeSheet, sheetIsOpen, toast } from './js/share.js';
import { addHistory } from './js/history.js';
import { guard } from './js/profanity.js';
import { bindDash, closeDash } from './js/dash.js';
import { bindPanel, initTheme, openPanel } from './js/themes.js';
import { initPwa } from './js/pwa.js';
import { bindEggs, resetEggs } from './js/eggs.js';
import { initSearchBar } from './js/searchbar.js';

initTheme();
setBeforeRender(closeSuggest);
bindShare();
bindSuggest();
bindDash();
bindPanel(openPanel);
bindEggs();
initPwa();
initSearchBar();

el.form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const check = guard(el.input.value);
  if (!check.value) {
    el.input.focus();
    return;
  }
  if (!check.ok) {
    el.input.value = check.value;
    toast('Уберём грубые слова из запроса');
    return;
  }
  closeSuggest();
  addHistory(check.value);
  go({ q: check.value, tab: 'web', page: 1 });
});

el.hero?.addEventListener('click', (event) => {
  const link = event.target.closest('[data-home]');
  if (!link) return;
  event.preventDefault();
  resetEggs();
  el.input.value = '';
  go({ q: '', tab: 'web', page: 1 });
});

el.tabs?.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-tab]');
  if (!tab) return;
  event.preventDefault();
  if (!state.q) return;
  go({ q: state.q, tab: tab.dataset.tab, page: 1 });
});

el.view?.addEventListener('click', (event) => {
  const more = event.target.closest('[data-images-more]');
  if (more) {
    loadMoreImages(more);
    return;
  }
  const retry = event.target.closest('[data-retry]');
  if (retry) {
    event.preventDefault();
    render();
    return;
  }
  const queryLink = event.target.closest('[data-query]');
  if (queryLink) {
    event.preventDefault();
    const value = queryLink.dataset.query;
    el.input.value = value;
    addHistory(value);
    go({ q: value, tab: 'web', page: 1 });
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (sheetIsOpen()) {
      closeSheet();
      return;
    }
    const seSheet = document.getElementById('seSheet');
    if (seSheet && !seSheet.hidden) {
      seSheet.hidden = true;
      return;
    }
    if (el.wallPanel && !el.wallPanel.hidden) {
      el.wallPanel.hidden = true;
      return;
    }
    if (state.dashOpen) {
      closeDash();
      return;
    }
  }
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  const typing =
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  if (typing) return;
  event.preventDefault();
  el.input.focus();
  el.input.select();
});

window.addEventListener('popstate', () => render());

window.addEventListener('pageshow', () => {
  const next = readLocation();
  if (next.q !== state.q || next.tab !== state.tab || next.page !== state.page) render();
  setLoading(false);
});

const initial = readLocation();
render();
if (!initial.q) history.replaceState(null, '', urlFor({ q: '', tab: 'web', page: 1 }));
