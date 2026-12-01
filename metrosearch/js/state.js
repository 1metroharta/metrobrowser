/* Ссылки на DOM, состояние и адреса */

export const CHAT_URL = 'https://1metroharta.github.io/metrochat/';
export const WIKI_LIMIT = 10;
export const IMAGE_PAGE = 24;
export const TABS = ['web', 'images', 'video', 'news', 'maps'];

export const $ = (selector, root = document) => root.querySelector(selector);

export const el = {
  body: document.body,
  html: document.documentElement,
  hero: $('#hero'),
  form: $('#searchForm'),
  input: $('#q'),
  clear: $('#clearBtn'),
  suggest: $('#suggest'),
  tabs: $('#tabs'),
  view: $('#view'),
  foot: $('#foot'),
  footMeta: $('#footMeta'),
  tagline: $('#tagline'),
  progress: $('#progress'),
  sheet: $('#sheet'),
  sheetLink: $('#sheetLink'),
  sheetQuery: $('#sheetQuery'),
  sheetChat: $('#sheetChat'),
  sheetNative: $('#sheetNative'),
  toast: $('#toast'),
  shareBtn: $('#shareBtn'),
  dash: $('#dash'),
  dashScroll: $('#dashScroll'),
  dashHint: $('#dashHint'),
  dashClose: $('#dashClose'),
  wallBtn: $('#wallBtn'),
  wallPanel: $('#wallPanel'),
  install: $('#install'),
};

export const state = {
  q: '',
  tab: 'web',
  page: 1,
  token: 0,
  map: null,
  images: 0,
  dashOpen: false,
};

export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(`ms:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    const full = `ms:${key}`;
    const raw = JSON.stringify(value);
    try {
      localStorage.setItem(full, raw);
      return true;
    } catch {
      // Кэш выдачи занимает больше всего места — освобождаем его и пробуем снова,
      // иначе выбор обоев/темы молча терялся при перезагрузке.
      try {
        const big = Object.keys(localStorage)
          .filter((item) => item.startsWith('ms:cache:'))
          .map((item) => [item, localStorage.getItem(item)?.length || 0])
          .sort((a, b) => b[1] - a[1]);
        for (const [item] of big.slice(0, 6)) localStorage.removeItem(item);
        localStorage.setItem(full, raw);
        return true;
      } catch {
        return false;
      }
    }
  },
};

export function urlFor({ q, tab, page }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (tab && tab !== 'web') params.set('tab', tab);
  if (page && page > 1) params.set('page', String(page));
  const query = params.toString();
  return `${location.pathname}${query ? `?${query}` : ''}`;
}

export function setLoading(on) {
  el.body.classList.toggle('is-loading', on);
}

export function destroyMap() {
  if (state.map) {
    try {
      state.map.remove();
    } catch {
      /* карта уже удалена */
    }
    state.map = null;
  }
}

export function shareLink() {
  if (!state.q) return location.href;
  return `${location.origin}${urlFor({ q: state.q, tab: state.tab, page: state.page })}`;
}
