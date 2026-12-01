/* История поиска */

import { store } from './state.js';

const KEY = 'history';
const LIMIT = 12;

export function historyList() {
  const list = store.get(KEY, []);
  return Array.isArray(list) ? list.filter((item) => typeof item === 'string' && item.trim()) : [];
}

export function addHistory(query) {
  const value = String(query || '').trim();
  if (!value) return;
  const list = historyList().filter((item) => item.toLowerCase() !== value.toLowerCase());
  list.unshift(value);
  store.set(KEY, list.slice(0, LIMIT));
}

export function removeHistory(query) {
  store.set(
    KEY,
    historyList().filter((item) => item !== query),
  );
}

export function clearHistory() {
  store.set(KEY, []);
}
