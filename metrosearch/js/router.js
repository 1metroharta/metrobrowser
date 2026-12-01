/* Роутер: адреса, состояние и выбор вкладки */

import { destroyMap, el, reduceMotion, state, TABS, urlFor } from './state.js';
import { renderWeb } from './view-web.js';
import { renderImages } from './view-images.js';
import { closeVideoModal, renderVideo } from './view-video.js';
import { renderNews } from './view-news.js';
import { renderMaps } from './view-maps.js';

let beforeRender = () => {};

export function setBeforeRender(fn) {
  beforeRender = fn;
}

export function readLocation() {
  const params = new URLSearchParams(location.search);
  const tab = TABS.includes(params.get('tab') || '') ? params.get('tab') : 'web';
  const page = Math.max(1, Math.min(10, Number.parseInt(params.get('page') || '1', 10) || 1));
  return { q: (params.get('q') || '').trim().slice(0, 300), tab, page };
}

export function go(next, { replace = false } = {}) {
  const target = { q: next.q ?? state.q, tab: next.tab ?? 'web', page: next.page ?? 1 };
  const url = urlFor(target);
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  render({ scrollTop: !replace });
}

function updateTabs() {
  el.tabs.querySelectorAll('[data-tab]').forEach((tab) => {
    const on = tab.dataset.tab === state.tab;
    tab.classList.toggle('is-active', on);
    if (on) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
    tab.href = urlFor({ q: state.q, tab: tab.dataset.tab, page: 1 });
  });
}

export function render({ scrollTop = false } = {}) {
  const next = readLocation();
  state.q = next.q;
  state.tab = next.tab;
  state.page = next.page;
  state.token += 1;
  const token = state.token;

  destroyMap();
  closeVideoModal();
  el.input.value = state.q;
  el.clear.hidden = !state.q;
  beforeRender();

  if (!state.q) {
    el.body.dataset.view = 'home';
    el.tabs.hidden = true;
    el.foot.hidden = true;
    el.dashHint.hidden = false;
    el.view.innerHTML = '';
    document.title = 'MetroSearch — поиск по маршрутам интернета';
    el.tagline.textContent = 'Поиск, который довезёт до нужной станции';
    if (document.activeElement !== el.input && !reduceMotion) el.input.focus({ preventScroll: true });
    return;
  }

  el.body.dataset.view = 'results';
  el.tabs.hidden = false;
  el.foot.hidden = false;
  el.dashHint.hidden = true;
  el.tagline.textContent = '';
  document.title = `${state.q} — MetroSearch`;
  updateTabs();
  if (scrollTop) window.scrollTo(0, 0);

  if (state.tab === 'images') renderImages(token);
  else if (state.tab === 'video') renderVideo(token);
  else if (state.tab === 'news') renderNews(token);
  else if (state.tab === 'maps') renderMaps(token);
  else renderWeb(token);
}
