/* Фото из локальной Википедии и карты OpenStreetMap */

import { cached, detectLang, fetchJson } from './util.js';
import { wikiApi } from './sources.js';
import { IMAGE_PAGE } from './state.js';

function fileItems(data) {
  return Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map((page) => {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl) return null;
      if (!/^image\/(jpeg|png|webp|gif)$/i.test(info.mime || '')) return null;
      const name = page.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
      return {
        title: name,
        thumb: info.thumburl,
        full: info.url || info.thumburl,
        page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
        source: 'Википедия',
      };
    })
    .filter(Boolean);
}

function thumbItems(data, lang) {
  return Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map((page) => {
      const src = page.thumbnail?.source;
      if (!src) return null;
      return {
        title: page.title,
        thumb: src,
        full: src,
        page: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(page.title).replace(/ /g, '_'))}`,
        source: 'статья Википедии',
      };
    })
    .filter(Boolean);
}

// Сначала ищем файлы в разделе Википедии на языке запроса,
// затем — обложки подходящих статей. Это даёт тематические снимки
// вместо случайных файлов из общих хранилищ.
export async function imageSearch(query, offset = 0, lang) {
  const language = lang || detectLang(query);
  const key = `img2:${language}:${offset}:${query.toLowerCase()}`;
  return cached(key, async () => {
    let items = [];
    let hasMore = false;

    try {
      const files = await wikiApi(language, {
        action: 'query',
        generator: 'search',
        gsrsearch: `${query} filetype:bitmap`,
        gsrnamespace: '6',
        gsrlimit: String(IMAGE_PAGE),
        gsroffset: String(offset),
        prop: 'imageinfo',
        iiprop: 'url|mime',
        iiurlwidth: '520',
        utf8: '1',
      });
      items = fileItems(files);
      hasMore = items.length >= IMAGE_PAGE;
    } catch {
      items = [];
    }

    if (items.length < 6) {
      try {
        const pages = await wikiApi(language, {
          action: 'query',
          generator: 'search',
          gsrsearch: query,
          gsrlimit: String(IMAGE_PAGE),
          gsroffset: String(offset),
          prop: 'pageimages',
          piprop: 'thumbnail',
          pithumbsize: '520',
          utf8: '1',
        });
        const extra = thumbItems(pages, language);
        const seen = new Set(items.map((item) => item.thumb));
        for (const item of extra) {
          if (!seen.has(item.thumb)) {
            items.push(item);
            seen.add(item.thumb);
          }
        }
        hasMore = hasMore || extra.length >= IMAGE_PAGE;
      } catch {
        /* остаёмся с тем, что есть */
      }
    }

    if (!items.length) throw new Error('нет фото');
    return { items, hasMore };
  });
}

export async function placeSearch(query) {
  const key = `geo:${query.toLowerCase()}`;
  return cached(key, async () => {
    const search = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      limit: '12',
      addressdetails: '1',
      'accept-language': detectLang(query),
    });
    const data = await fetchJson(`https://nominatim.openstreetmap.org/search?${search}`, {
      timeoutMs: 8000,
    });
    return {
      items: (Array.isArray(data) ? data : []).map((row) => ({
        name: row.name || row.display_name.split(',')[0],
        address: row.display_name,
        lat: Number(row.lat),
        lon: Number(row.lon),
        kind: [row.category, row.type].filter(Boolean).join(' · '),
      })),
    };
  });
}
