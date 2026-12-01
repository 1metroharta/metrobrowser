/* Вкладка «Википедия». */

import { el, setLoading, state, urlFor, WIKI_LIMIT } from './state.js';
import { wikiSearch, wikiTop } from './sources.js';
import { detectLang, tokensOf } from './util.js';
import { aiCardSkeleton, buildAnswer, paintAnswer, removeAiCard } from './ai.js';
import { emptyState, skeletonList, wikiItem } from './view-common.js';

export async function renderWiki(token) {
  const { q, page } = state;
  const lang = detectLang(q);
  const tokens = tokensOf(q);

  el.view.innerHTML = `<div class="wrap">
  ${aiCardSkeleton()}
  <p class="meta"><span class="sk" style="width:190px;height:10px;border-radius:5px"></span></p>
  ${skeletonList(8)}
</div>`;

  setLoading(true);
  const searchPromise = wikiSearch(q, lang, page);
  wikiTop(q, lang)
    .catch(() => null)
    .then((wiki) => {
      if (token !== state.token || !wiki) return;
      const answer = buildAnswer(q, wiki, null);
      if (answer) paintAnswer(answer);
    });

  let data;
  try {
    data = await searchPromise;
  } catch {
    if (token !== state.token) return;
    setLoading(false);
    el.view.innerHTML = `<div class="wrap">${emptyState({
      title: 'Википедия не отвечает',
      text: 'Сервис статей временно недоступен. Попробуйте ещё раз.',
      actions: `<a class="btn btn--primary" href="${urlFor({ q, tab: 'wiki' })}" data-retry>Повторить</a>`,
    })}</div>`;
    return;
  }
  if (token !== state.token) return;
  setLoading(false);
  el.footMeta.textContent = `Википедия · ${data.total.toLocaleString('ru-RU')} статей`;

  const totalPages = Math.max(1, Math.min(10, Math.ceil(Math.min(data.total, 100) / WIKI_LIMIT)));
  const offset = (page - 1) * WIKI_LIMIT;

  el.view.innerHTML = `<div class="wrap">
  ${aiCardSkeleton()}
  <p class="meta"><b>${data.total.toLocaleString('ru-RU')} статей</b><span class="meta__dot">·</span>страница ${page}</p>
  ${
    data.items.length
      ? `<ol class="list">${data.items
          .map((item, index) => wikiItem(item, index, tokens, lang, offset))
          .join('')}</ol>`
      : emptyState({
          title: `В Википедии нет статьи по запросу «${q}»`,
          text: 'Проверьте запрос или вернитесь к веб-результатам.',
          actions: `<a class="btn btn--primary" href="${urlFor({ q, tab: 'web' })}">К веб-результатам</a>`,
        })
  }
  ${
    totalPages > 1
      ? `<nav class="pager" aria-label="Страницы">
    ${
      page > 1
        ? `<a class="pager__step" href="${urlFor({ q, tab: 'wiki', page: page - 1 })}">← Назад</a>`
        : '<span class="pager__step is-disabled">← Назад</span>'
    }
    ${Array.from({ length: totalPages }, (_, index) => {
      const target = index + 1;
      return target === page
        ? `<span class="pager__page is-active" aria-current="page">${target}</span>`
        : `<a class="pager__page" href="${urlFor({ q, tab: 'wiki', page: target })}">${target}</a>`;
    }).join('')}
    ${
      page < totalPages
        ? `<a class="pager__step" href="${urlFor({ q, tab: 'wiki', page: page + 1 })}">Вперёд →</a>`
        : '<span class="pager__step is-disabled">Вперёд →</span>'
    }
  </nav>`
      : ''
  }
</div>`;

  const wiki = await wikiTop(q, lang).catch(() => null);
  if (token !== state.token) return;
  const answer = buildAnswer(q, wiki, null);
  if (answer) paintAnswer(answer);
  else removeAiCard();
}
