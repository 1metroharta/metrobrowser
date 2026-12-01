/* Линия маршрута: погода, курсы, новости, матчи, история дня, факт, цитата */

import { el, state } from './state.js';
import { newsFeed, weather, wxOf } from './feeds.js';
import { matches } from './sports.js';
import { currencies, onThisDay, quoteOfDay, randomFact } from './extras.js';
import { esc } from './util.js';

const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const ICON = {
  sun: svg('<circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  news: svg('<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 9h7M7 12.5h10M7 16h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  ball: svg('<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.4l3.4 2.5-1.3 4h-4.2l-1.3-4L12 7.4z" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3.2 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  cash: svg('<rect x="2.5" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/>'),
  cal: svg('<rect x="3.5" y="5" width="17" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  star: svg('<path d="M12 3.6l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 10l6-.8L12 3.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'),
  quote: svg('<path d="M9 7H5.5A2.5 2.5 0 0 0 3 9.5V12h4v5H4M20 7h-3.5A2.5 2.5 0 0 0 14 9.5V12h4v5h-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
};

const ROWS = [
  { k: 'wx', label: 'Погода', icon: ICON.sun },
  { k: 'fx', label: 'Курсы валют', icon: ICON.cash },
  { k: 'news', label: 'Мир и ваша страна', icon: ICON.news },
  { k: 'sport', label: 'Матчи', icon: ICON.ball },
  { k: 'day', label: 'В этот день', icon: ICON.cal },
  { k: 'fact', label: 'Факт дня', icon: ICON.star },
  { k: 'quote', label: 'Цитата дня', icon: ICON.quote },
  { k: 'now', label: 'Сейчас', icon: ICON.clock },
];

const stationHtml = (row, index) =>
  `<section class="station" style="--i:${index}"><span class="station__label">${row.icon} ${esc(row.label)}</span><div class="dCard"><div id="st-${row.k}"><p class="dash__empty">загружаю…</p></div></div></section>`;

const fail = (text) => `<p class="dash__empty">${esc(text)}</p>`;

function weatherBody(data) {
  if (!data) return fail('погода недоступна');
  const [emoji, word] = wxOf(data.code);
  const days = data.days
    .map(
      (day) =>
        `<div class="wx__day">${esc(new Date(day.date).toLocaleDateString('ru-RU', { weekday: 'short' }))}<b>${wxOf(day.code)[0]} ${day.max}°</b>${day.min}°</div>`,
    )
    .join('');
  return `<div class="wx">
    <span class="wx__icon">${emoji}</span>
    <div class="wx__main"><div class="wx__temp">${data.temp}°</div><div class="wx__place">${esc(data.city)} · ${esc(word)}</div></div>
    <div class="wx__wind"><span>ветер ${data.wind} м/с</span><span>влажность ${data.humidity}%</span></div>
  </div>
  <div class="wx__days">${days}</div>`;
}

function ratesBody(data) {
  if (!data) return fail('курсы не загрузились');
  const cell = (label, value) => `<div class="rate"><small>${label}</small><b>${value} ₽</b></div>`;
  return `<div class="rates">${cell('USD', data.usd)}${cell('EUR', data.eur)}${cell('CNY', data.cny)}</div>
  <p class="dash__empty" style="margin-top:8px">данные open.er-api.com</p>`;
}

function newsBody(data) {
  if (!data || !data.items.length) return fail('новости не загрузились');
  return `<div class="newsList">${data.items
    .slice(0, 5)
    .map(
      (item) =>
        `<a class="newsItem" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}<small>${esc(
          item.source || 'новости',
        )}${item.ago ? ` · ${esc(item.ago)}` : ''}</small></a>`,
    )
    .join('')}</div>`;
}

function sportsBody(data) {
  if (!data || !data.items.length) return fail('сегодня матчей не нашлось');
  return data.items
    .map(
      (match) => `<div class="match">
      <div><div class="match__teams">${esc(match.name)}</div><div class="match__meta">${esc(match.league)} · ${esc(
        match.detail || 'по расписанию',
      )}</div></div>
      ${match.score ? `<span class="match__score${match.live ? ' is-live' : ''}">${esc(match.score)}</span>` : '<span class="match__score">—</span>'}
    </div>`,
    )
    .join('');
}

function dayBody(data) {
  if (!data || !data.items.length) return fail('архив дня недоступен');
  return data.items
    .map(
      (item) => `<a class="histRow" href="${esc(item.url)}" target="_blank" rel="noopener">
      <span class="histRow__year">${item.year}</span><p>${esc(item.text)}</p>
    </a>`,
    )
    .join('');
}

function factBody(data) {
  if (!data) return fail('факт не нашёлся');
  return `<p class="factText">${esc(data.text)}</p>
  <a class="dbLink" href="${esc(data.url)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:8px;font-size:.82rem;font-weight:640;color:var(--accent);text-decoration:none">${esc(
    data.title,
  )} →</a>`;
}

function quoteBody(data) {
  return `<p class="quote">«${esc(data.text)}»<small>${esc(data.who)}</small></p>`;
}

function nowBody(wx) {
  const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });
  return `<div class="wx" style="align-items:baseline;gap:10px"><div class="wx__temp" style="font-size:2rem">${time}</div>
  <div class="wx__place">${esc(date)}${wx?.city ? ` · ${esc(wx.city)}` : ''}</div></div>
  <div class="dash__quick">
    <a href="?q=Курс%20доллара" data-dash-q>Курс доллара</a>
    <a href="?q=Пробки" data-dash-q>Пробки</a>
    <a href="?q=Афиша%20на%20сегодня" data-dash-q>Афиша</a>
    <a href="?q=Президент" data-dash-q>Главное</a>
  </div>`;
}

export function paintDash() {
  if (!el.dashScroll) return;
  el.dashScroll.innerHTML = `<div class="route">${ROWS.map(stationHtml).join('')}</div>`;

  const put = (key, html) => {
    const node = document.getElementById(`st-${key}`);
    if (node) node.innerHTML = html;
  };

  let wxCache = null;
  weather()
    .then((data) => {
      wxCache = data;
      put('wx', weatherBody(data));
      put('now', nowBody(data));
    })
    .catch(() => put('wx', fail('погода недоступна')));

  put('now', nowBody(null));
  put('quote', quoteBody(quoteOfDay()));

  currencies().then((data) => put('fx', ratesBody(data))).catch(() => put('fx', fail('курсы не загрузились')));
  newsFeed('', 'ru', 5).then((data) => put('news', newsBody(data))).catch(() => put('news', fail('новости не загрузились')));
  matches().then((data) => put('sport', sportsBody(data))).catch(() => put('sport', fail('матчи недоступны')));
  onThisDay().then((data) => put('day', dayBody(data))).catch(() => put('day', fail('архив дня недоступен')));
  randomFact().then((data) => put('fact', factBody(data))).catch(() => put('fact', fail('факт не нашёлся')));

  setInterval(() => {
    if (!el.dash || el.dash.hidden) return;
    const node = document.getElementById('st-now');
    if (node) node.innerHTML = nowBody(wxCache);
  }, 30000);
}

export function openDash() {
  if (!el.dash) return;
  state.dashOpen = true;
  el.dash.hidden = false;
  paintDash();
  requestAnimationFrame(() => el.dash.classList.add('is-open'));
  el.body.classList.add('is-locked');
}

export function closeDash() {
  if (!el.dash) return;
  state.dashOpen = false;
  el.dash.classList.remove('is-open');
  setTimeout(() => {
    if (el.dash) el.dash.hidden = true;
  }, 420);
  el.body.classList.remove('is-locked');
}

export function bindDash() {
  el.dashHint?.addEventListener('click', openDash);
  el.dashClose?.addEventListener('click', closeDash);

  el.dashScroll?.addEventListener('click', (event) => {
    const link = event.target.closest('[data-dash-q]');
    if (!link) return;
    event.preventDefault();
    const value = decodeURIComponent(link.getAttribute('href').replace(/^\?q=/, ''));
    closeDash();
    el.input.value = value;
    location.hash = '';
    history.pushState(null, '', `?q=${encodeURIComponent(value)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

  // Свайп вверх открывает линию маршрута только с главного экрана и не из панелей:
  // иначе прокрутка настроек оформления при закрытии открывала линию маршрута.
  const overlayOpen = () =>
    Boolean(
      document.querySelector('#wallPanel:not([hidden]), #sheet:not([hidden]), #seSheet:not([hidden]), #vidModal'),
    );
  let startY = 0;
  let tracking = false;
  document.addEventListener(
    'touchstart',
    (event) => {
      tracking = false;
      if (state.dashOpen || el.body.dataset.view !== 'home' || overlayOpen()) return;
      if (event.target.closest('.sheet, #seSheet, #vidModal, .dash')) return;
      startY = event.touches[0].clientY;
      tracking = true;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (event) => {
      if (!tracking) return;
      tracking = false;
      if (state.dashOpen || overlayOpen()) return;
      const endY = event.changedTouches[0].clientY;
      if (startY - endY > 90) openDash();
    },
    { passive: true },
  );
  document.addEventListener('touchcancel', () => {
    tracking = false;
  }, { passive: true });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.dashOpen) closeDash();
    if (event.key === 'ArrowUp' && !state.dashOpen && el.body.dataset.view === 'home' && !overlayOpen()) {
      const typing = event.target instanceof HTMLElement && event.target.tagName === 'INPUT';
      if (!typing) openDash();
    }
  });
}
