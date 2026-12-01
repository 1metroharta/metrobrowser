/* Погода (Open-Meteo) и новости (RSS через несколько способов) */

import { PROXY, cached, detectLang, fetchJson, fetchText, timeAgo } from './util.js';
import { store } from './state.js';

export const WX_CODES = {
  0: ['☀️', 'ясно'], 1: ['🌤️', 'малооблачно'], 2: ['⛅', 'переменно'], 3: ['☁️', 'облачно'],
  45: ['🌫️', 'туман'], 48: ['🌫️', 'изморозь'], 51: ['🌦️', 'морось'], 53: ['🌦️', 'морось'],
  55: ['🌧️', 'морось'], 61: ['🌧️', 'дождь'], 63: ['🌧️', 'дождь'], 65: ['🌧️', 'ливень'],
  66: ['🌧️', 'ледяной'], 67: ['🌧️', 'ледяной'], 71: ['🌨️', 'снег'], 73: ['🌨️', 'снег'],
  75: ['❄️', 'снегопад'], 77: ['🌨️', 'крупа'], 80: ['🌦️', 'ливень'], 81: ['🌦️', 'ливень'],
  82: ['⛈️', 'ливень'], 85: ['🌨️', 'снег'], 86: ['🌨️', 'снег'], 95: ['⛈️', 'гроза'],
  96: ['⛈️', 'гроза'], 99: ['⛈️', 'гроза'],
};

export const wxOf = (code) => WX_CODES[code] || ['🌡️', 'погода'];

const HOME = { lat: 55.7558, lon: 37.6173, city: 'Москва' };

function coords() {
  return new Promise((resolve) => {
    const saved = store.get('spot', null);
    if (saved && saved.at && Date.now() - saved.at < 86400000) {
      resolve(saved);
      return;
    }
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      store.set('spot', { ...value, at: Date.now() });
      resolve(value);
    };
    if (!navigator.geolocation) {
      done(HOME);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => done({ lat: pos.coords.latitude, lon: pos.coords.longitude, city: '' }),
      () => done(HOME),
      { timeout: 2600, maximumAge: 86400000 },
    );
    setTimeout(() => done(HOME), 2800);
  });
}

async function placeName(lat, lon) {
  try {
    const data = await fetchJson(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ru`,
      { timeoutMs: 3500 },
    );
    return data?.city || data?.locality || data?.principalSubdivision || '';
  } catch {
    return '';
  }
}

export async function weather() {
  return cached('weather:v2', async () => {
    const spot = await coords();
    const params = new URLSearchParams({
      latitude: spot.lat.toFixed(3),
      longitude: spot.lon.toFixed(3),
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: '4',
    });
    const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params}`, { timeoutMs: 6000 });
    const city = spot.city || (await placeName(spot.lat, spot.lon)) || 'Ваш город';
    const daily = data?.daily || {};
    return {
      city,
      temp: Math.round(data?.current?.temperature_2m ?? 0),
      wind: Math.round(data?.current?.wind_speed_10m ?? 0),
      humidity: Math.round(data?.current?.relative_humidity_2m ?? 0),
      code: data?.current?.weather_code ?? 0,
      days: (daily.time || []).slice(1, 4).map((day, index) => ({
        date: day,
        code: daily.weather_code?.[index + 1] ?? 0,
        max: Math.round(daily.temperature_2m_max?.[index + 1] ?? 0),
        min: Math.round(daily.temperature_2m_min?.[index + 1] ?? 0),
      })),
      at: Date.now(),
    };
  });
}

function rssUrl(query, lang) {
  const locale = lang === 'ru' ? { hl: 'ru', gl: 'RU', ceid: 'RU:ru' } : { hl: 'en-US', gl: 'US', ceid: 'US:en' };
  const params = new URLSearchParams(locale);
  const base = query ? 'https://news.google.com/rss/search' : 'https://news.google.com/rss';
  if (query) params.set('q', query);
  return `${base}?${params.toString()}`;
}

const decode = (text) =>
  String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const cleanTitle = (text) => decode(text).replace(/\s+-\s+[^-]{2,40}$/, '').trim();

function rowsFromJson(text, limit) {
  const data = JSON.parse(text);
  const items = data.items || data.articles || [];
  return items
    .slice(0, limit)
    .map((row) => ({
      title: cleanTitle(row.title || ''),
      url: row.link || row.url || '',
      source: decode(row.author || row.source || ''),
      date: row.pubDate || row.published || '',
      ago: row.pubDate ? timeAgo(row.pubDate) : '',
    }))
    .filter((row) => row.title && /^https?:/.test(row.url));
}

function rowsFromXml(text, limit) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  const nodes = [...doc.querySelectorAll('item, entry')];
  const rows = nodes.slice(0, limit).map((item) => {
    const link = item.querySelector('link')?.getAttribute('href') || item.querySelector('link')?.textContent || '';
    const date = item.querySelector('pubDate')?.textContent || item.querySelector('updated')?.textContent || '';
    return {
      title: cleanTitle(item.querySelector('title')?.textContent || ''),
      url: link.trim(),
      source: decode(item.querySelector('source')?.textContent || ''),
      date,
      ago: date ? timeAgo(date) : '',
    };
  });
  return rows.filter((row) => row.title && row.url);
}

function rowsFromRegex(text, limit) {
  const blocks = [...String(text).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((match) => match[0]);
  return blocks
    .slice(0, limit)
    .map((block) => {
      const pick = (tag) => {
        const found = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
        return found ? found[1] : '';
      };
      const date = decode(pick('pubDate'));
      return {
        title: cleanTitle(pick('title')),
        url: decode(pick('link')),
        source: decode(pick('source')),
        date,
        ago: date ? timeAgo(date) : '',
      };
    })
    .filter((row) => row.title && /^https?:/.test(row.url));
}

function parseNews(text, limit) {
  const body = String(text || '').trim();
  if (!body || body.length < 40) return [];
  if (body.startsWith('{') || body.startsWith('[')) {
    try {
      return rowsFromJson(body, limit);
    } catch {
      return [];
    }
  }
  try {
    const rows = rowsFromXml(body, limit);
    if (rows.length) return rows;
  } catch {
    /* дальше регулярка */
  }
  try {
    return rowsFromRegex(body, limit);
  } catch {
    return [];
  }
}

const WAYS = [
  (url) => `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}&count=30`,
  (url) => PROXY + encodeURIComponent(url),
  (url) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(url)}`,
  (url) => `https://r.jina.ai/${url}`,
];

async function grab(url, limit) {
  for (const make of WAYS) {
    try {
      const text = await fetchText(make(url), { timeoutMs: 6500 });
      const rows = parseNews(text, limit);
      if (rows.length) return rows;
    } catch {
      /* пробуем следующий способ */
    }
  }
  return [];
}

export async function newsFeed(query, lang = 'ru', limit = 8) {
  const key = `news2:${lang}:${query || 'top'}:${limit}`;
  return cached(key, async () => {
    let items = await grab(rssUrl(query, lang), limit);
    if (!items.length) {
      items = await grab(`https://lenta.ru/rss/${query ? `search?query=${encodeURIComponent(query)}` : 'news'}`, limit);
    }
    if (!items.length) throw new Error('новости недоступны');
    return { items };
  });
}

export async function newsFor(query) {
  return newsFeed(query, detectLang(query), 18);
}
