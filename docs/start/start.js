/* Metrobrowser — стартовая страница: поиск MetroSearch, плитки и недавние адреса */

(function () {
  'use strict';

  const SEARCH = 'https://1metroharta.github.io/metrosearch/';
  const RECENT_KEY = 'mb:start:recent';

  const TILES = [
    { title: 'MetroSearch', url: SEARCH, tone: 'red', letter: 'M' },
    { title: 'MetroChat', url: 'https://1metroharta.github.io/metrochat/', tone: 'ink', letter: 'C' },
    { title: 'Википедия', url: 'https://ru.wikipedia.org/', tone: 'ink', letter: 'W' },
    { title: 'Карты', url: 'https://www.openstreetmap.org/', tone: 'amber', letter: 'O' },
    { title: 'Погода', url: 'https://open-meteo.com/', tone: 'amber', letter: '°' },
    { title: 'Сайт', url: 'https://1metroharta.github.io/metrobrowser/', tone: 'red', letter: 'B' },
  ];

  const form = document.getElementById('searchForm');
  const input = document.getElementById('q');
  const tiles = document.getElementById('tiles');
  const recents = document.getElementById('recents');
  const recentsList = document.getElementById('recentsList');
  const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));

  let tab = 'web';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function looksLikeUrl(value) {
    if (!value || /\s/.test(value)) return false;
    if (/^(https?|file):\/\//i.test(value)) return true;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?|#)/i.test(value);
  }

  function target(value) {
    if (looksLikeUrl(value)) return /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`;
    return `${SEARCH}?q=${encodeURIComponent(value)}&tab=${tab}&page=1`;
  }

  function host(url) {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch {
      return url;
    }
  }

  function recentList() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function remember(url, title) {
    try {
      const list = recentList().filter((item) => item.url !== url);
      list.unshift({ url, title: title || url, host: host(url) });
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12)));
    } catch {
      /* хранилище недоступно */
    }
  }

  function paintRecents() {
    const list = recentList();
    recents.hidden = list.length === 0;
    recentsList.innerHTML = list
      .slice(0, 6)
      .map(
        (item) =>
          `<li><a href="${escapeHtml(item.url)}"><span>${escapeHtml(item.title)}</span><small>${escapeHtml(item.host || host(item.url))}</small></a></li>`,
      )
      .join('');
  }

  tiles.innerHTML = TILES.map(
    (item) =>
      `<a class="tile" href="${escapeHtml(item.url)}" data-tone="${item.tone}" data-title="${escapeHtml(item.title)}">
        <i>${escapeHtml(item.letter)}</i><span>${escapeHtml(item.title)}</span></a>`,
  ).join('');

  /* Приложение Android/iOS перехватывает переходы; в обычном браузере
     ссылки просто открываются. */
  tiles.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile) return;
    remember(tile.href, tile.dataset.title);
  });

  recentsList.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link) remember(link.href, link.textContent.trim());
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) {
      input.focus();
      return;
    }
    const url = target(value);
    remember(url, value);
    location.href = url;
  });

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => {
      tab = button.dataset.tab;
      tabButtons.forEach((other) => other.classList.toggle('is-active', other === button));
      if (input.value.trim()) {
        const url = target(input.value.trim());
        remember(url, input.value.trim());
        location.href = url;
      } else {
        input.focus();
      }
    });
  });

  tabButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.tab === tab));
  paintRecents();
  input.focus({ preventScroll: true });
})();
