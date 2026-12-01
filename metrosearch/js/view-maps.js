/* Вкладка «Карты» — OpenStreetMap с точкой и списком мест. */

import { $, el, setLoading, state, urlFor } from './state.js';
import { placeSearch } from './sources-media.js';
import { esc } from './util.js';
import { emptyState } from './view-common.js';

const OSM = 'https://www.openstreetmap.org';
const SPAN = { lat: 0.0045, lon: 0.009 };

const fix = (value) => Number(value).toFixed(5);

const bboxOf = (lat, lon) =>
  [lon - SPAN.lon, lat - SPAN.lat, lon + SPAN.lon, lat + SPAN.lat].map(fix).join('%2C');

const mapFrame = (lat, lon, title) =>
  `<iframe class="maps__frame" src="${OSM}/export/embed.html?bbox=${bboxOf(
    lat,
    lon,
  )}&amp;layer=mapnik&amp;marker=${fix(lat)}%2C${fix(lon)}" title="${esc(
    title,
  )}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" style="border:0;width:100%;height:100%;min-height:340px;display:block"></iframe>`;

const searchLink = (query) => `${OSM}/search?query=${encodeURIComponent(query)}`;
const routeLink = (lat, lon) =>
  `https://www.google.com/maps/dir/?api=1&destination=${fix(lat)}%2C${fix(lon)}`;

const mapSkeleton = () => `<div class="maps__map" style="display:grid;place-items:center;min-height:340px">
  <div style="text-align:center;color:var(--faint)"><span class="sk" style="display:block;width:46px;height:46px;border-radius:50%;margin:0 auto 10px"></span><span>ищу место на карте…</span></div>
</div>`;

export async function renderMaps(token) {
  const { q } = state;

  el.view.innerHTML = `<div class="wrap wrap--wide">
  <div class="maps">
    ${mapSkeleton()}
    <div class="maps__list">${Array.from(
      { length: 4 },
      () =>
        '<div class="place"><span class="sk" style="width:24px;height:24px;border-radius:50%"></span><div><span class="sk" style="display:block;width:70%;height:12px;border-radius:5px"></span><span class="sk" style="display:block;margin-top:6px;width:90%;height:9px;border-radius:5px"></span></div></div>',
    ).join('')}</div>
  </div>
</div>`;
  setLoading(true);
  el.footMeta.textContent = 'карты · OpenStreetMap';

  const places = await placeSearch(q).catch(() => ({ items: [] }));
  if (token !== state.token) return;
  setLoading(false);

  const seen = new Set();
  const items = (places?.items || [])
    .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lon))
    .filter((place) => {
      const key = `${place.name}|${place.address}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 6);

  if (!items.length) {
    el.view.innerHTML = `<div class="wrap">${emptyState({
      title: 'Точка не нашлась',
      text: 'OpenStreetMap не знает такого места. Попробуйте уточнить запрос или откройте поиск на карте напрямую.',
      actions: `<a class="btn btn--primary" href="${searchLink(q)}" target="_blank" rel="noopener">Открыть в OpenStreetMap</a>
        <a class="btn" href="${urlFor({ q, tab: 'web' })}">Искать в вебе</a>`,
    })}</div>`;
    el.footMeta.textContent = 'карты · место не найдено · OpenStreetMap';
    return;
  }

  const first = items[0];
  el.footMeta.textContent = `карты · ${items.length} мест · OpenStreetMap`;
  el.view.innerHTML = `<div class="wrap wrap--wide">
  <div class="maps">
    <div class="maps__map" id="mapBox">${mapFrame(first.lat, first.lon, first.name)}</div>
    <div class="maps__list">${items
      .map(
        (place, index) => `<button class="place${index === 0 ? ' is-active' : ''}" type="button" style="--i:${index}" data-place="${index}">
      <span class="place__pin"><span>${index + 1}</span></span>
      <span><b>${esc(place.name)}</b><small>${esc(place.address)}</small></span>
    </button>`,
      )
      .join('')}</div>
  </div>
  <div class="more" style="display:flex;gap:10px;flex-wrap:wrap">
    <a class="btn btn--primary" href="${searchLink(q)}" target="_blank" rel="noopener">Открыть в OpenStreetMap</a>
    <a class="btn" href="${routeLink(first.lat, first.lon)}" target="_blank" rel="noopener" data-route>Маршрут до места</a>
    <a class="btn" href="${urlFor({ q, tab: 'web' })}">Искать в вебе</a>
  </div>
</div>`;

  const list = $('.maps__list');
  const route = $('[data-route]');
  list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-place]');
    if (!button) return;
    const place = items[Number(button.dataset.place)];
    if (!place) return;
    list.querySelectorAll('[data-place]').forEach((node) => node.classList.toggle('is-active', node === button));
    const map = $('#mapBox');
    if (map) {
      map.innerHTML = mapFrame(place.lat, place.lon, place.name);
      map.classList.add('is-flying');
      setTimeout(() => map.classList.remove('is-flying'), 500);
    }
    if (route) route.href = routeLink(place.lat, place.lon);
  });
}

export { emptyState };
