/* Общие куски разметки: скелетоны, пустые состояния, карточки результатов. */

import { esc, highlight, pathOf } from './util.js';

const favicon = (host) =>
  `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host || 'example.com')}`;

function favBadge(host) {
  return `<span class="item__fav"><img src="${favicon(host)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'"></span>`;
}

export function skeletonList(count) {
  return `<ol class="list">${Array.from(
    { length: count },
    () => `<li class="sk-item">
      <span class="sk-item__rail sk"></span>
      <div class="sk-item__body">
        <span class="sk-item__host sk"></span>
        <span class="sk-item__title sk"></span>
        <span class="sk-item__text sk"></span>
        <span class="sk-item__text sk"></span>
      </div>
    </li>`,
  ).join('')}</ol>`;
}

export function emptyState({ title, text, actions }) {
  return `<div class="empty">
  <div class="empty__title">${esc(title)}</div>
  <p class="empty__text">${esc(text)}</p>
  <div class="empty__actions">${actions}</div>
</div>`;
}

export function resultItem(item, index, tokens) {
  const path = pathOf(item.url);
  const displayHost = item.display ? item.display.split('/')[0] : item.host;
  return `<li class="item" style="--i:${Math.min(index, 12)}">
  <div class="item__rail" aria-hidden="true">${favBadge(item.host || displayHost)}</div>
  <div class="item__body">
    <a class="item__site" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer nofollow">
      <span class="item__host">${esc(displayHost || item.host)}</span><span class="item__path">${esc(path)}</span>
    </a>
    <h3 class="item__title"><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer nofollow">${highlight(
      item.title,
      tokens,
    )}</a></h3>
    ${item.snippet ? `<p class="item__text">${highlight(item.snippet, tokens)}</p>` : ''}
  </div>
</li>`;
}

export function wikiItem(item, index, tokens, lang, offset = 0) {
  return `<li class="item" style="--i:${Math.min(index, 12)}">
  <div class="item__rail" aria-hidden="true">${favBadge(`${lang}.wikipedia.org`)}</div>
  <div class="item__body">
    <a class="item__site" href="${esc(item.url)}" target="_blank" rel="noopener">
      <span class="item__host">${esc(lang)}.wikipedia.org</span><span class="item__path">/wiki/${esc(
        item.title.replace(/ /g, '_'),
      )}</span>
    </a>
    <h3 class="item__title"><a href="${esc(item.url)}" target="_blank" rel="noopener">${highlight(
      item.title,
      tokens,
    )}</a></h3>
    ${item.snippet ? `<p class="item__text">${highlight(item.snippet, tokens)}</p>` : ''}
  </div>
</li>`;
}
