/* Видео: поиск на YouTube (встроенный плеер) и ссылки на Twitch */

import { cached, fetchText } from './util.js';

const READER = 'https://r.jina.ai/';

function unescapeJson(text) {
  return String(text || '')
    .replace(/\\u([0-9a-fA-F]{4})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseYoutube(source) {
  const found = new Map();
  const blocks = String(source).split('"videoRenderer"');
  for (const block of blocks.slice(1)) {
    const id = block.match(/"videoId":"([A-Za-z0-9_-]{11})"/)?.[1];
    if (!id || found.has(id)) continue;
    const title =
      block.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)?.[1] ||
      block.match(/"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/)?.[1] ||
      '';
    const channel =
      block.match(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)?.[1] ||
      block.match(/"longBylineText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)?.[1] ||
      'YouTube';
    const views =
      block.match(/"shortViewCountText":\{"simpleText":"([^"]+)"/)?.[1] ||
      block.match(/"viewCountText":\{"simpleText":"([^"]+)"/)?.[1] ||
      '';
    if (!title) continue;
    found.set(id, {
      id,
      title: unescapeJson(title),
      channel: unescapeJson(channel),
      views: unescapeJson(views),
    });
    if (found.size >= 12) break;
  }
  return [...found.values()];
}

export async function videoSearch(query) {
  const key = `video:${query.toLowerCase()}`;
  return cached(key, async () => {
    const target = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=ru&gl=RU`;
    const body = await fetchText(READER + target, {
      timeoutMs: 11000,
      headers: { 'x-return-format': 'html' },
      accept: 'text/html',
    });
    const items = parseYoutube(body);
    if (!items.length) throw new Error('нет видео');
    return {
      items,
      twitch: `https://www.twitch.tv/search?term=${encodeURIComponent(query)}`,
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    };
  });
}
