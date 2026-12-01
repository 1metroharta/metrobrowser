/* Вкладка «Видео»: ролики открываются в отдельном окне, ниже — другие видео по теме */

import { el, setLoading, state, urlFor } from './state.js';
import { videoSearch } from './videos.js';
import { detectLang, esc, highlight, tokensOf } from './util.js';
import { emptyState } from './view-common.js';

let modal = null;

function onKey(event) {
  if (event.key === 'Escape') closeVideoModal();
}

export function closeVideoModal() {
  if (!modal) return;
  modal.remove();
  modal = null;
  document.body.classList.remove('is-locked');
  document.removeEventListener('keydown', onKey);
}

const frameHtml = (id) =>
  `<iframe src="https://www.youtube-nocookie.com/embed/${esc(
    id,
  )}?autoplay=1&rel=0" title="Видео" allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;

function openVideo(data, index, tokens) {
  closeVideoModal();
  const items = data.items;
  let current = index;

  modal = document.createElement('div');
  modal.className = 'vidWin';
  modal.id = 'vidModal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Видео');
  modal.innerHTML = `<div class="vidWin__card">
    <button class="vidWin__x" type="button" data-vid-close aria-label="Закрыть">✕</button>
    <div class="vidWin__player" data-vid-player></div>
    <div class="vidWin__head" data-vid-head></div>
    <div class="vidWin__more"><h3>Остальные видео по этой теме</h3><span style="color:var(--faint);font-size:.78rem" data-vid-count></span></div>
    <div class="vidWin__list" data-vid-list></div>
  </div>`;

  const paint = () => {
    const item = items[current];
    if (!item) return;
    modal.querySelector('[data-vid-player]').innerHTML = frameHtml(item.id);
    modal.querySelector('[data-vid-head]').innerHTML = `<h2>${highlight(item.title, tokens)}</h2>
      <p>${esc(item.channel)}${item.views ? ` · ${esc(item.views)}` : ''}</p>
      <a href="https://www.youtube.com/watch?v=${encodeURIComponent(item.id)}" target="_blank" rel="noopener">Открыть на YouTube →</a>`;
    const others = items.map((row, i) => ({ row, i })).filter(({ i }) => i !== current);
    modal.querySelector('[data-vid-count]').textContent = `${others.length} роликов`;
    modal.querySelector('[data-vid-list]').innerHTML = others
      .map(
        ({ row, i }) => `<button class="vidRow" type="button" data-vid-row="${i}">
      <img src="https://i.ytimg.com/vi/${esc(row.id)}/hqdefault.jpg" alt="" loading="lazy">
      <span><b>${highlight(row.title, tokens)}</b><small>${esc(row.channel)}${row.views ? ` · ${esc(row.views)}` : ''}</small></span>
    </button>`,
      )
      .join('');
  };

  paint();
  document.body.append(modal);
  document.body.classList.add('is-locked');
  document.addEventListener('keydown', onKey);

  modal.addEventListener('click', (event) => {
    if (event.target.closest('[data-vid-close]')) {
      closeVideoModal();
      return;
    }
    const row = event.target.closest('[data-vid-row]');
    if (!row) return;
    current = Number(row.dataset.vidRow);
    paint();
    modal.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

export async function renderVideo(token) {
  closeVideoModal();
  const { q } = state;
  const tokens = tokensOf(q);

  el.view.innerHTML = `<div class="wrap wrap--wide">
  <p class="meta"><span class="sk" style="width:160px;height:10px"></span></p>
  <div class="vids">${Array.from(
    { length: 6 },
    () => '<div class="vid vid--skeleton"><div class="vid__frame"></div><div class="vid__body"><span class="sk" style="width:80%;height:14px"></span></div></div>',
  ).join('')}</div>
</div>`;

  setLoading(true);
  let data = null;
  try {
    data = await videoSearch(q);
  } catch {
    data = null;
  }
  if (token !== state.token) return;
  setLoading(false);

  if (!data || !data.items.length) {
    el.view.innerHTML = `<div class="wrap">${emptyState({
      title: 'Видео не нашлись',
      text: 'Попробуйте другой запрос — или откройте поиск на видеосервисах напрямую.',
      actions: `<a class="btn btn--primary" href="https://www.youtube.com/results?search_query=${encodeURIComponent(
        q,
      )}" target="_blank" rel="noopener">YouTube</a>
        <a class="btn" href="https://www.twitch.tv/search?term=${encodeURIComponent(q)}" target="_blank" rel="noopener">Twitch</a>
        <a class="btn" href="${urlFor({ q, tab: 'web' })}">Веб-результаты</a>`,
    })}</div>`;
    return;
  }

  el.footMeta.textContent = `видео · ${data.items.length} роликов · YouTube`;
  el.view.innerHTML = `<div class="wrap wrap--wide">
  <p class="meta"><b>${data.items.length} роликов</b><span class="meta__dot">·</span>источник: YouTube
    <span class="meta__dot">·</span><a href="${esc(data.twitch)}" target="_blank" rel="noopener">искать на Twitch</a></p>
  <div class="vids">${data.items
    .map(
      (item, index) => `<article class="vid" style="--i:${index}">
    <div class="vid__frame" data-open="${index}" role="button" tabindex="0" aria-label="Открыть видео: ${esc(
      item.title,
    )}">
      <img class="vid__thumb" src="https://i.ytimg.com/vi/${esc(item.id)}/hqdefault.jpg" alt="" loading="lazy">
      <span class="vid__play"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span></span>
    </div>
    <div class="vid__body">
      <h3 class="vid__title">${highlight(item.title, tokens)}</h3>
      <p class="vid__meta"><span class="vid__badge">YouTube</span>${esc(item.channel)}${
        item.views ? `<span class="dot">·</span>${esc(item.views)}` : ''
      }</p>
    </div>
  </article>`,
    )
    .join('')}</div>
</div>`;

  const open = (index) => openVideo(data, index, tokens);
  el.view.querySelectorAll('[data-open]').forEach((frame) => {
    frame.addEventListener('click', () => open(Number(frame.dataset.open)));
    frame.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open(Number(frame.dataset.open));
    });
  });
}
