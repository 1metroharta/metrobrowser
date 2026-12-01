/* Вкладка «Веб»: ответ Metro AI и список результатов — сначала 6, затем ещё 6 */

import { $, el, setLoading, state, urlFor } from './state.js';
import { suggest, webSearch, wikiTop } from './sources.js';
import { detectLang, esc, tokensOf } from './util.js';
import { aiCardSkeleton, buildAnswer, paintAnswer, removeAiCard } from './ai.js';
import { emptyState, resultItem, skeletonList } from './view-common.js';

const FIRST_BATCH = 6;
const FULL_BATCH = 12;

function seconds(started) {
  return ((performance.now() - started) / 1000).toFixed(2).replace('.', ',');
}

function metaHtml(count, elapsed, fromCache) {
  return `<b>${count} результатов</b><span class="meta__dot">·</span>${elapsed} с${
    fromCache ? '<span class="meta__dot">·</span>из кэша' : ''
  }`;
}

function listHtml(items, tokens) {
  return items.map((item, index) => resultItem(item, index, tokens)).join('');
}

export async function renderWeb(token) {
  const { q } = state;
  const lang = detectLang(q);
  const tokens = tokensOf(q);
  const started = performance.now();

  el.view.innerHTML = `<div class="wrap">
  ${aiCardSkeleton()}
  <p class="meta"><span class="sk" style="width:150px;height:10px"></span></p>
  ${skeletonList(10)}
</div>`;

  setLoading(true);
  const webPromise = webSearch(q, lang);
  const wikiPromise = wikiTop(q, lang).catch(() => null);
  const relatedPromise = suggest(q, lang).catch(() => []);

  wikiPromise.then((wiki) => {
    if (token !== state.token || !wiki) return;
    const answer = buildAnswer(q, wiki, null);
    if (answer) paintAnswer(answer);
  });

  let data;
  try {
    data = await webPromise;
  } catch {
    if (token === state.token) renderWebFallback(token, q, started, wikiPromise);
    return;
  }
  if (token !== state.token) return;

  const results = (data.results || []).slice(0, data.fromCache ? FULL_BATCH : FIRST_BATCH);
  if (!results.length) {
    renderWebFallback(token, q, started, wikiPromise);
    return;
  }

  const elapsed = seconds(started);
  let shown = results.length;
  setLoading(false);

  el.view.innerHTML = `<div class="wrap">
  ${aiCardSkeleton()}
  <p class="meta" id="webMeta">${metaHtml(shown, elapsed, data.fromCache)}</p>
  <ol class="list" id="webList">${listHtml(results, tokens)}</ol>
  <div class="related" id="related" hidden></div>
</div>`;

  const paintList = (rows) => {
    if (token !== state.token) return;
    const next = (rows || []).slice(0, FULL_BATCH);
    if (next.length <= shown) return;
    shown = next.length;
    const list = $('#webList');
    if (list) list.innerHTML = listHtml(next, tokens);
    const meta = $('#webMeta');
    if (meta) meta.innerHTML = metaHtml(shown, elapsed, false);
    el.footMeta.textContent = `язык запроса: ${lang} · ${shown} станций`;
  };

  // Ещё 6 результатов: источники догружаются в фоне и список просто дополняется.
  if (data.more) data.more.then(paintList).catch(() => {});
  // Поздняя порция (резервный поисковик): список дополняется, даже если вторая уже прошла.
  if (data.late) data.late.then(paintList).catch(() => {});

  const [wiki, related] = await Promise.all([wikiPromise, relatedPromise]);
  if (token !== state.token) return;

  const answer = buildAnswer(q, wiki, results);
  if (answer) paintAnswer(answer);
  else removeAiCard();

  const suggestions = (related || [])
    .map((item) => item.title)
    .filter((title) => title && title.toLowerCase() !== q.toLowerCase())
    .slice(0, 6);
  const holder = $('#related');
  if (holder && suggestions.length >= 2) {
    holder.hidden = false;
    holder.innerHTML = `<h2 class="related__title">Похожие запросы</h2>
  <div class="related__list">${suggestions
    .map((title) => `<a href="${urlFor({ q: title, tab: 'web' })}" data-query="${esc(title)}">${esc(title)}</a>`)
    .join('')}</div>`;
  }
  el.footMeta.textContent = `язык запроса: ${lang} · ${shown} станций`;
}

async function renderWebFallback(token, q, started, wikiPromise) {
  await wikiPromise.catch(() => null);
  if (token !== state.token) return;
  setLoading(false);
  const elapsed = seconds(started);
  el.view.innerHTML = `<div class="wrap">
  <p class="meta"><b>веб-выдача не отвечает</b><span class="meta__dot">·</span>${elapsed} с</p>
  ${emptyState({
    title: `По запросу «${q}» веб-станция не ответила`,
    text: 'Источник открытой выдачи временно недоступен. Загляните в «Википедию», «Новости» или повторите попытку через пару секунд.',
    actions: `<a class="btn btn--primary" href="${urlFor({ q, tab: 'web' })}" data-retry>Повторить</a>
      <a class="btn" href="${urlFor({ q, tab: 'wiki' })}">Википедия</a>
      <a class="btn" href="${urlFor({ q, tab: 'news' })}">Новости</a>
      <a class="btn" href="${urlFor({ q, tab: 'video' })}">Видео</a>`,
  })}
</div>`;
}
