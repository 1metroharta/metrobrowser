/* Веб-выдача (открытый индекс), Википедия, подсказки */

import { REGION, cacheGet, cacheSet, cached, fetchJson, fetchText, hostOf } from './util.js';
import { WIKI_LIMIT } from './state.js';

// Reader-прокси r.jina.ai отдаёт браузеру CORS и умеет открывать страницы
// поисковиков, которые сами CORS не разрешают.
const READER = 'https://r.jina.ai/';
const SEARCH_HOST = /(^|\.)(duckduckgo\.com|jina\.ai)$/i;

function regionOf(lang) {
  return REGION[lang] || 'us-en';
}

function plain(text) {
  return String(text ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function rowsFromFeed(text) {
  const data = JSON.parse(text);
  const items = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((row) => {
      const url = String(row.link || '').replace(/^http:/i, 'https:');
      return {
        url,
        host: hostOf(url),
        title: plain(row.title).replace(/\s+-\s+[^-]{2,40}$/, ''),
        snippet: plain(row.description).slice(0, 300),
        display: '',
      };
    })
    .filter((row) => row.title && /^https?:/i.test(row.url));
}

// Свежие материалы по запросу: Google News отдаёт RSS, rss2json — читаемый JSON.
async function newsRows(query, lang) {
  const locale = lang === 'ru' ? { hl: 'ru', gl: 'RU', ceid: 'RU:ru' } : { hl: 'en-US', gl: 'US', ceid: 'US:en' };
  const params = new URLSearchParams({ ...locale, q: query });
  const feed = `https://news.google.com/rss/search?${params.toString()}`;
  const text = await fetchText(
    `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed)}&count=20`,
    { timeoutMs: 2500 },
  );
  return rowsFromFeed(text).slice(0, 6);
}

async function wikiFallback(query, lang) {
  const data = await wikiApi(lang, {
    action: 'query',
    list: 'search',
    srsearch: query,
    srlimit: '8',
    srprop: 'snippet',
    utf8: '1',
  });
  return (data?.query?.search || []).map((hit) => ({
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(hit.title).replace(/ /g, '_'))}`,
    host: `${lang}.wikipedia.org`,
    title: plain(hit.title),
    snippet: plain(hit.snippet),
    display: '',
  }));
}

function realHref(raw) {
  if (!raw) return null;
  const clean = String(raw).trim().replace(/&amp;/g, '&');
  try {
    const url = new URL(clean, 'https://duckduckgo.com');
    const target = url.searchParams.get('uddg');
    if (target && /^https?:/i.test(target)) return target;
    if (/^https?:/i.test(url.protocol) && !/(^|\.)duckduckgo\.com$/i.test(url.hostname)) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

// Читаем страницу выдачи DuckDuckGo так, как её видит reader-прокси:
// заголовок результата — `## [Название](ссылка)`, ниже строка с адресом
// и строка с описанием.
function markdownRows(source) {
  const out = [];
  const seen = new Set();
  const lines = String(source || '').replace(/\r/g, '').split('\n');
  let current = null;

  const push = () => {
    if (!current) return;
    const { href, title, snippet } = current;
    current = null;
    if (!title) return;
    const url = realHref(href);
    if (!url) return;
    const host = hostOf(url);
    if (!host || SEARCH_HOST.test(host)) return;
    const key = url.replace(/#.*$/, '').replace(/\/$/, '');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ url, host, title, snippet: snippet.slice(0, 300), display: '' });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const head = line.match(/^#{1,3}\s+\[([^\]]+)\]\((\S+)\)\s*$/);
    if (head) {
      push();
      current = { href: head[2], title: plain(head[1]).replace(/^\[|\]$/g, '').trim(), snippet: '' };
      continue;
    }
    if (!current || /^!\[/.test(line)) continue;
    const links = [...line.matchAll(/\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)];
    if (!links.length) {
      // У Startpage описание идёт обычным текстом, а не ссылкой.
      if (!current.snippet && line.length >= 40 && !/^[#\[|>-]/.test(line)) {
        current.snippet = plain(line).replace(/\*\*|__|`/g, '').slice(0, 300);
      }
      continue;
    }
    const last = links[links.length - 1];
    if (/^\[!\[/.test(line)) {
      // строка с иконкой и адресом: второй текст ссылки — сам адрес
      if (!current.display) current.display = last[1].trim();
      continue;
    }
    if (!current.snippet) {
      const text = plain(last[1]).replace(/\*\*|__|`/g, '').trim();
      // Служебные ссылки вроде «Visit in Anonymous View» — не описание.
      if (!/anonymous view/i.test(text)) current.snippet = text.slice(0, 300);
    }
  }
  push();
  return out;
}

// Лёгкая версия выдачи (lite.duckduckgo.com) в markdown выглядит иначе:
// `1.[Название](ссылка)`, ниже строка описания и строка адреса.
function liteRows(source) {
  const out = [];
  const seen = new Set();
  const lines = String(source || '').replace(/\r/g, '').split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const head = line.match(/^\d+\.\s?\[([^\]]+)\]\((\S+)\)\s*$/);
    if (!head) continue;
    const url = realHref(head[2]);
    if (!url) continue;
    const host = hostOf(url);
    if (!host || SEARCH_HOST.test(host)) continue;
    const key = url.replace(/#.*$/, '').replace(/\/$/, '');
    if (seen.has(key)) continue;
    seen.add(key);

    let snippet = '';
    let display = '';
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
      const next = lines[j].trim();
      if (!next) continue;
      if (/^\d+\.\s?\[/.test(next) || /^#{1,3}\s/.test(next)) break;
      if (!snippet && !/^\[/.test(next)) {
        snippet = plain(next).replace(/\*\*|__|`/g, '').slice(0, 300);
        continue;
      }
      if (!display && !/^\[/.test(next) && /^[\w-]+(\.[\w-]+)+\//.test(next)) display = next;
    }

    out.push({
      url,
      host,
      title: plain(head[1]).replace(/\*\*|__|`/g, '').trim(),
      snippet,
      display,
    });
  }
  return out;
}

function uniqueRows(rows) {
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const key = row.url.replace(/#.*$/, '').replace(/\/$/, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

// Живая веб-выдача по всему интернету: поисковики открываются через reader-прокси.
async function serpRows(query, lang) {
  const clean = String(query).replace(/\s+/g, ' ').trim();
  const target = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(clean)}&kl=${regionOf(lang)}`;
  const text = await fetchText(READER + target, { timeoutMs: 6000 });
  return uniqueRows(markdownRows(text)).slice(0, 16);
}

// Вторая попытка: другой адрес того же DuckDuckGo. Часть запросов html-версия
// отдаёт заглушкой «проверка браузера», и тогда без этого шага оставались
// только Википедия с новостями.
async function liteSerpRows(query, lang) {
  const target = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}&kl=${regionOf(lang)}`;
  const text = await fetchText(READER + target, { timeoutMs: 6000 });
  return uniqueRows(liteRows(text)).slice(0, 16);
}

// Третья попытка: Startpage (выдача Google) через тот же reader. Медленная,
// поэтому запускается только когда оба DuckDuckGo вернули пусто.
const START_LANG = { ru: 'russian', en: 'english', uk: 'ukrainian', de: 'german', fr: 'french', es: 'spanish', it: 'italian', pt: 'portuguese', pl: 'polish', tr: 'turkish' };

async function startpageRows(query, lang) {
  const locale = START_LANG[lang] ? `&language=${START_LANG[lang]}` : '';
  const target = `https://www.startpage.com/sp/search?query=${encodeURIComponent(query)}${locale}`;
  const text = await fetchText(READER + target, { timeoutMs: 13000 });
  return uniqueRows(markdownRows(text)).slice(0, 16);
}

const WEB_LIMIT = 12;
const FIRST_BATCH = 6;
// Веб-строки уже есть — первый экран отдаём сразу.
const FIRST_MS = 900;
// Если веб-источники молчат, одну Википедию с новостями раньше этого не показываем.
const WIKI_ONLY_MS = 3000;
// Через сколько запускаем вторую попытку (lite), если основная молчит.
const LITE_GRACE = 1200;
// Третья попытка (Startpage) — когда оба DuckDuckGo пусты.
const LATE_MS = 3500;
// Сколько ждём остальные источники для второй порции.
const MORE_MS = 6000;
// Сколько даём Startpage, чтобы дорисовать список позже.
const LATE_WAIT = 13000;
// Страховка: пустую выдачу не держим дольше этого.
const HARD_MS = 13000;
// serp, lite, late, news, wiki
const SOURCE_COUNT = 5;

// Первый экран — максимум 6 ссылок, остальные отдаются сразу, как только подоспеют:
// не ждём самый медленный источник (раньше отсюда и брались 4,5 с).
// Веб-индекс — не единственная попытка: если DuckDuckGo ответил заглушкой,
// пробуем lite-версию и Startpage, иначе оставались только Википедия с новостями.
export function webSearch(query, lang) {
  const clean = String(query).replace(/\s+/g, ' ').trim();
  const key = `web6:${lang}:${clean.toLowerCase()}`;
  const hit = cacheGet(key);
  if (Array.isArray(hit) && hit.length) {
    return Promise.resolve({ results: hit.slice(0, WEB_LIMIT), more: null, late: null, fromCache: true });
  }

  const parts = { serp: [], lite: [], late: [], news: [], wiki: [] };
  const settled = new Set();
  const startedAt = Date.now();
  let painted = false;
  let resolveFirst;
  let waiters = [];

  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });

  const ordered = () => {
    const rows = [];
    const seen = new Set();
    const push = (list) => {
      for (const row of list) {
        if (!row || !row.title) continue;
        const id = row.url.replace(/#.*$/, '').replace(/\/$/, '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        rows.push(row);
      }
    };
    // Настоящий веб-индекс впереди, новости и Википедия только добивают список.
    push(parts.serp);
    push(parts.lite);
    push(parts.late);
    push(parts.news);
    push(parts.wiki);
    return rows;
  };

  const webCount = () => parts.serp.length + parts.lite.length + parts.late.length;

  const wake = () => {
    const list = waiters;
    waiters = [];
    for (const resume of list) resume();
  };

  const waitChange = (ms) =>
    new Promise((resolve) => {
      waiters.push(resolve);
      setTimeout(() => {
        waiters = waiters.filter((fn) => fn !== resolve);
        resolve();
      }, Math.max(20, ms));
    });

  const paint = (rows) => {
    if (painted) return;
    painted = true;
    resolveFirst(rows.slice(0, FIRST_BATCH));
  };

  let liteStarted = false;
  const startLite = () => {
    if (liteStarted) return;
    liteStarted = true;
    liteSerpRows(clean, lang).then(
      (rows) => put('lite', rows),
      () => put('lite', []),
    );
  };

  let lateStarted = false;
  const startLate = () => {
    if (lateStarted) return;
    lateStarted = true;
    startpageRows(clean, lang).then(
      (rows) => put('late', rows),
      () => put('late', []),
    );
  };

  const put = (name, list) => {
    parts[name] = list;
    settled.add(name);
    if (!painted) {
      const rows = ordered();
      const elapsed = Date.now() - startedAt;
      if (webCount()) {
        if (rows.length >= FIRST_BATCH || elapsed >= FIRST_MS) paint(rows);
      } else if (elapsed >= WIKI_ONLY_MS && rows.length) {
        paint(rows);
      }
    }
    if (name === 'serp' && !parts.serp.length) startLite();
    if (name === 'lite' && !parts.serp.length && !parts.lite.length) startLate();
    wake();
  };

  serpRows(clean, lang).then(
    (rows) => put('serp', rows),
    () => put('serp', []),
  );
  wikiFallback(clean, lang).then(
    (rows) => put('wiki', rows),
    () => put('wiki', []),
  );
  newsRows(clean, lang).then(
    (rows) => put('news', rows),
    () => put('news', []),
  );

  setTimeout(() => {
    if (!painted && !parts.serp.length) startLite();
  }, LITE_GRACE);

  setTimeout(() => {
    if (!parts.serp.length && !parts.lite.length) startLate();
  }, LATE_MS);

  setTimeout(() => {
    if (!painted && webCount()) paint(ordered());
  }, FIRST_MS);

  setTimeout(() => {
    if (!painted && ordered().length) paint(ordered());
  }, WIKI_ONLY_MS);

  setTimeout(() => {
    if (!painted) paint(ordered());
  }, HARD_MS);

  // Вторая порция: ждём остальные источники, но не дольше MORE_MS.
  const more = (async () => {
    const stop = Date.now() + MORE_MS;
    while (settled.size < SOURCE_COUNT && Date.now() < stop) {
      await waitChange(stop - Date.now());
    }
    const rows = ordered().slice(0, WEB_LIMIT);
    // Кэшируем только выдачу с настоящим веб-индексом, иначе запрос залипнет
    // на Википедии с новостями на все 40 минут.
    if (rows.length && webCount()) cacheSet(key, rows);
    return rows;
  })();

  // Поздние строки (Startpage отвечает медленно): список дополняется уже после отрисовки.
  const late = (async () => {
    const stop = Date.now() + LATE_WAIT;
    while (Date.now() < stop) {
      if (settled.has('late')) break;
      if (!lateStarted && settled.has('serp') && settled.has('lite')) break;
      await waitChange(stop - Date.now());
    }
    return ordered().slice(0, WEB_LIMIT);
  })();

  return first.then((rows) => ({ results: rows, more, late }));
}

export function wikiApi(lang, params) {
  const search = new URLSearchParams({ format: 'json', origin: '*', ...params });
  return fetchJson(`https://${lang}.wikipedia.org/w/api.php?${search}`, { timeoutMs: 7000 });
}

export async function wikiSearch(query, lang, page = 1) {
  const key = `wiki:${lang}:${page}:${query.toLowerCase()}`;
  return cached(key, async () => {
    const offset = Math.max(0, (page - 1) * WIKI_LIMIT);
    const data = await wikiApi(lang, {
      action: 'query',
      list: 'search',
      srsearch: query,
      srlimit: String(WIKI_LIMIT),
      sroffset: String(offset),
      srprop: 'snippet|wordcount',
      srinfo: 'totalhits',
      utf8: '1',
    });
    const hits = data?.query?.search || [];
    const total = data?.query?.searchinfo?.totalhits ?? hits.length;
    return {
      lang,
      total,
      items: hits.map((hit) => {
        const text = String(hit.snippet || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return {
          title: hit.title,
          url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(hit.title).replace(/ /g, '_'))}`,
          snippet: /^[A-ZА-ЯЁ«"(]/.test(text) ? text : `…${text}`,
        };
      }),
    };
  });
}

export async function wikiTop(query, lang) {
  const key = `wikitop:${lang}:${query.toLowerCase()}`;
  return cached(key, async () => {
    const data = await wikiApi(lang, {
      action: 'query',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '1',
      prop: 'extracts|pageimages',
      exintro: '1',
      explaintext: '1',
      redirects: '1',
      piprop: 'thumbnail',
      pithumbsize: '320',
      utf8: '1',
    });
    const page = Object.values(data?.query?.pages || {})[0];
    if (!page || !page.extract) return null;
    return {
      title: page.title,
      extract: page.extract,
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(page.title).replace(/ /g, '_'))}`,
      thumb: page.thumbnail?.source || '',
      lang,
    };
  });
}

export async function suggest(query, lang) {
  const key = `sug:${lang}:${query.toLowerCase()}`;
  return cached(key, async () => {
    const data = await wikiApi(lang, { action: 'opensearch', search: query, limit: '8', namespace: '0' });
    const titles = Array.isArray(data?.[1]) ? data[1] : [];
    const descriptions = Array.isArray(data?.[2]) ? data[2] : [];
    return titles.map((title, index) => ({ title, hint: descriptions[index] || '' }));
  });
}
