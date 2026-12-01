/* Вкладка «Новости» */

import { el, setLoading, state } from './state.js';
import { newsFor } from './feeds.js';
import { detectLang, esc, highlight, tokensOf } from './util.js';
import { emptyState } from './view-common.js';

export async function renderNews(token) {
  const { q } = state;
  const lang = detectLang(q);
  const tokens = tokensOf(q);

  el.view.innerHTML = `<div class="wrap wrap--wide">
  <p class="meta"><span class="sk" style="width:200px;height:10px"></span></p>
  <div class="newsGrid">${Array.from(
    { length: 6 },
    () => '<div class="newsCard"><span class="sk" style="width:40%;height:10px"></span><span class="sk" style="width:92%;height:16px"></span><span class="sk" style="width:80%;height:10px"></span></div>',
  ).join('')}</div>
</div>`;

  setLoading(true);
  let data = null;
  try {
    data = await newsFor(q);
  } catch {
    data = null;
  }
  if (token !== state.token) return;
  setLoading(false);

  if (!data || !data.items.length) {
    el.view.innerHTML = `<div class="wrap">${emptyState({
      title: 'Новостей не нашлось',
      text: 'Попробуйте другой запрос или откройте главные новости региона на линии маршрута.',
      actions: `<button class="btn btn--primary" data-retry>Повторить</button>`,
    })}</div>`;
    return;
  }

  el.footMeta.textContent = `новости · ${data.items.length} материалов · ${lang}`;
  el.view.innerHTML = `<div class="wrap wrap--wide">
  <p class="meta"><b>${data.items.length} материалов</b><span class="meta__dot">·</span>свежие сверху</p>
  <div class="newsGrid">${data.items
    .map(
      (item, index) => `<a class="newsCard${index === 0 ? ' newsCard--lead' : ''}" style="--i:${Math.min(
        index,
        12,
      )}" href="${esc(item.url)}" target="_blank" rel="noopener">
    <span class="newsCard__src"><i></i>${esc(item.source)}</span>
    <span class="newsCard__title">${highlight(item.title, tokens)}</span>
    <span class="newsCard__time">${esc(item.ago)}</span>
  </a>`,
    )
    .join('')}</div>
</div>`;
}
