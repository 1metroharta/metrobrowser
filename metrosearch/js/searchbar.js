/* Плашка «сделать поисковиком по умолчанию» и альтернативные способы установки */

import { store } from './state.js';
import { toast } from './share.js';

const DISMISS_KEY = 'seBarOff';
const EVERY = 25;

const isFirefox = () => /Firefox|FxiOS/i.test(navigator.userAgent);

function visits() {
  return Number(store.get('visits', 0)) || 1;
}

function shouldShow() {
  const off = store.get(DISMISS_KEY, false);
  if (!off) return true;
  return visits() % EVERY === 0;
}

function template() {
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}?q=%s`;
}

function openSearchUrl() {
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}opensearch.xml`;
}

function settingsUrl() {
  const ua = navigator.userAgent;
  if (isFirefox()) return 'about:preferences#search';
  if (/Edg/i.test(ua)) return 'edge://settings/searchEngines';
  if (/OPR|Opera/i.test(ua)) return 'opera://settings/searchEngines';
  return 'chrome://settings/searchEngines';
}

function browserSteps() {
  const ua = navigator.userAgent;
  if (isFirefox()) {
    return [
      'Откройте меню браузера → «Настройки» → «Поиск».',
      'Внизу — «Поисковые системы» → «Добавить поисковую систему».',
      'Название — MetroSearch, ссылка — шаблон ниже.',
      'Либо просто нажмите «Добавить в Firefox» — браузер сам прочитает описание сайта.',
    ];
  }
  if (/Edg/i.test(ua)) {
    return [
      'Меню ⋯ → «Настройки» → «Конфиденциальность, поиск и службы».',
      'Внизу — «Адресная строка и поиск» → «Управление поисковыми системами».',
      'Нажмите «Добавить», вставьте название MetroSearch и шаблон ниже.',
      'В списке у MetroSearch откройте ⋯ → «Сделать поисковой системой по умолчанию».',
    ];
  }
  if (/OPR|Opera/i.test(ua)) {
    return [
      'Меню → «Настройки» → «Поиск».',
      '«Управление поисковыми системами» → «Добавить».',
      'Название — MetroSearch, ссылка — шаблон ниже.',
      'Отметьте MetroSearch как основную.',
    ];
  }
  if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) {
    return [
      'Safari не разрешает менять поисковик из сайта.',
      'Добавьте MetroSearch на домашний экран — он откроется как отдельное приложение.',
      'Или создайте закладку с ключевым словом: в адресной строке наберите ms и запрос.',
    ];
  }
  return [
    'Меню ⋮ → «Настройки» → «Поисковая система».',
    'Раздел «Поиск по сайту» → «Добавить» (в старых версиях — «Управление поисковыми системами»).',
    'Название — MetroSearch, краткое имя — metrosearch, ссылка — шаблон ниже.',
    'В списке у MetroSearch откройте ⋮ → «Сделать по умолчанию».',
  ];
}

function alternativeHtml() {
  return `<div style="margin-top:14px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb, var(--accent-2) 6%, var(--card))">
    <b style="display:block;font-size:.9rem">Если пункта «Добавить» нет</b>
    <ol style="margin:8px 0 0;padding-left:18px;font-size:.86rem;line-height:1.5;color:var(--muted)">
      <li>Создайте закладку с любым названием и адресом из поля ниже — вставьте его целиком, вместе с <b>%s</b>.</li>
      <li>Откройте свойства закладки и укажите ключевое слово <b>ms</b>.</li>
      <li>В адресной строке наберите <b>ms</b>, пробел и запрос — браузер откроет MetroSearch с результатами.</li>
    </ol>
    <p style="margin:8px 0 0;font-size:.82rem;line-height:1.45;color:var(--faint)">Это работает в любом браузере и не требует раздела «Добавить вручную». А ещё MetroSearch можно установить как приложение — тогда он будет под рукой с домашнего экрана.</p>
  </div>`;
}

async function copyText(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    toast(label);
  } catch {
    const field = document.getElementById('seTemplate');
    field?.select();
    toast('Скопируйте строку вручную');
  }
}

function addToFirefox() {
  const url = openSearchUrl();
  try {
    if (window.sidebar?.addSearchEngine) {
      window.sidebar.addSearchEngine(url, `${location.origin}${location.pathname.replace(/[^/]*$/, '')}favicon.svg`, 'MetroSearch', '');
    } else if (window.external?.AddSearchProvider) {
      window.external.AddSearchProvider(url);
    } else {
      toast('Откройте настройки поиска и добавьте шаблон вручную');
      return;
    }
    toast('MetroSearch добавлен в Firefox');
  } catch {
    toast('Firefox попросит подтвердить добавление');
  }
}

function openHelp() {
  let sheet = document.getElementById('seSheet');
  if (sheet) {
    sheet.hidden = false;
    return;
  }
  sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.id = 'seSheet';
  const steps = browserSteps()
    .map(
      (step, index) =>
        `<li style="display:flex;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:.92rem;line-height:1.45"><b style="flex:none;width:20px;height:20px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-size:.72rem">${
          index + 1
        }</b><span>${step}</span></li>`,
    )
    .join('');
  sheet.innerHTML = `<div class="sheet__backdrop" data-se-close></div>
  <div class="sheet__card" role="dialog" aria-modal="true">
    <button class="sheet__x" type="button" data-se-close aria-label="Закрыть">✕</button>
    <h2 class="sheet__title">MetroSearch по умолчанию</h2>
    <p class="sheet__sub">Браузер не разрешает сайту самому стать поисковиком — но это два-три шага.</p>
    <ol style="margin:12px 0 4px">${steps}</ol>
    <div class="sheet__field"><input id="seTemplate" type="text" readonly value="${template()}"><button class="sheet__copy" type="button" data-se-copy>Копировать</button></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${isFirefox() ? '<button class="btn btn--primary" type="button" data-se-firefox>Добавить в Firefox</button>' : ''}
      <button class="btn" type="button" data-se-settings>Скопировать адрес настроек</button>
      <a class="btn" href="./opensearch.xml" target="_blank" rel="noopener">Файл описания поиска</a>
    </div>
    ${alternativeHtml()}
    <p class="sheet__sub" style="margin-top:10px">Вместо <b>%s</b> браузер сам подставит запрос. Также можно установить MetroSearch как приложение — тогда он всегда под рукой.</p>
    <button class="btn btn--primary" type="button" data-se-close style="margin-top:12px">Понятно</button>
  </div>`;
  document.body.append(sheet);
  sheet.querySelector('[data-se-copy]')?.addEventListener('click', () => copyText(template(), 'Ссылка скопирована'));
  sheet.querySelector('[data-se-settings]')?.addEventListener('click', () =>
    copyText(settingsUrl(), 'Адрес настроек скопирован — вставьте его в адресную строку'),
  );
  sheet.querySelector('[data-se-firefox]')?.addEventListener('click', addToFirefox);
  sheet.addEventListener('click', (event) => {
    if (event.target.closest('[data-se-close]')) sheet.hidden = true;
  });
}

export function initSearchBar() {
  if (!shouldShow()) return;
  const bar = document.createElement('div');
  bar.className = 'seBar';
  bar.id = 'seBar';
  bar.innerHTML =
    '<span class="seBar__dot" aria-hidden="true"></span>' +
    '<span class="seBar__text"><b>Сделать MetroSearch поисковиком по умолчанию?</b><small>Адресная строка браузера — поиск в один шаг</small></span>' +
    '<button class="seBar__go" type="button" data-se-go>Как?</button>' +
    '<button class="seBar__x" type="button" data-se-x aria-label="Скрыть">✕</button>';
  document.body.prepend(bar);
  document.body.classList.add('has-sebar');
  const sync = () => document.documentElement.style.setProperty('--sebar-h', `${bar.offsetHeight}px`);
  sync();
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', sync);
  bar.addEventListener('click', (event) => {
    if (event.target.closest('[data-se-x]')) {
      store.set(DISMISS_KEY, true);
      document.body.classList.remove('has-sebar');
      document.documentElement.style.removeProperty('--sebar-h');
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      bar.style.transition = 'opacity .25s ease, transform .25s ease';
      bar.style.opacity = '0';
      bar.style.transform = 'translateY(-100%)';
      setTimeout(() => bar.remove(), 260);
      return;
    }
    if (event.target.closest('[data-se-go]')) openHelp();
  });
}
