/* Темы, обои и полноэкранная панель оформления */

import { el, store } from './state.js';
import { esc } from './util.js';
import { toast } from './share.js';

export const THEMES = [
  { id: 'light', name: 'Светлая' }, { id: 'mono', name: 'Моно' },
  { id: 'arctic', name: 'Арктика' }, { id: 'ocean', name: 'Океан' },
  { id: 'forest', name: 'Лес' }, { id: 'sakura', name: 'Сакура' },
  { id: 'lavender', name: 'Лаванда' }, { id: 'coffee', name: 'Кофе' },
  { id: 'sepia', name: 'Сепия' }, { id: 'retro', name: 'Ретро' },
  { id: 'sunset', name: 'Закат' }, { id: 'dark', name: 'Тёмная' },
  { id: 'neon', name: 'Неон' }, { id: 'cyberpunk', name: 'Киберпанк' },
  { id: 'terminal', name: 'Терминал' }, { id: 'emerald', name: 'Изумруд' },
  { id: 'volcano', name: 'Вулкан' },
];

const DARK = ['dark', 'neon', 'cyberpunk', 'terminal', 'emerald', 'volcano'];
const ON_ACCENT = { cyberpunk: '#1a1400' };
const PHOTO = (id) => `https://www.codebuff.com/api/v1/generate-image/${id}.jpg`;

const P = [
  ['forest', 'Сосны', '5ba7b2f7-8eba-43dd-a48b-0e5645353b5f'],
  ['lake', 'Горное озеро', '1879ff65-1689-4085-a6c7-a3cec9573750'],
  ['desert', 'Дюны', '204051bf-f89d-4078-8bec-32c1c263596a'],
  ['aurora', 'Аврора', '783d8e4c-cd0a-4233-905f-b0a831c01e8f'],
  ['lavender', 'Лаванда', '92895b59-8586-4013-9324-f9f55847f25e'],
  ['beach', 'Берег', 'da401296-b1bf-46cd-8457-3c25f1fe11de'],
  ['sakura', 'Сакура', '695a0adc-8cae-4ee2-988c-2f32e0ef4f20'],
  ['ink', 'Туманные горы', 'fa49e24a-97d8-4dd9-b365-aa6451544540'],
  ['rain', 'Дождь', '9343ab29-9b16-4edd-8480-14edae4573da'],
  ['autumn', 'Осень', '27e4ce08-44ad-49aa-a658-e9010a577acf'],
  ['stars', 'Звёздный океан', 'eb699fa5-d864-4a21-b874-79bc719c4b05'],
  ['dunes2', 'Белые пески', '1f126e25-f186-4e68-a4af-126009ba6180'],
  ['terraces', 'Террасы', 'a191f17f-25c4-4531-b3e0-56497d8d42be'],
  ['city', 'Город ночью', 'd30aefba-1ff6-4213-b514-47e78980fd6f'],
  ['tree', 'Одинокое дерево', '2541b102-4a4b-406b-b5c8-f2ab00a71bfd'],
  ['water', 'Под водой', 'fa2755b4-95df-42c1-a0de-32fe5bce4bad'],
  ['snow', 'Снег', '2e958143-aa48-4c0a-88a0-c3cc6021c09b'],
  ['balloons', 'Шары', '9258e7fe-5c50-4bf3-ad8e-2737087e6214'],
  ['neon', 'Неон-стрит', 'c2dc0f12-645b-4afb-9f8b-5ff15b4c4199'],
  ['arch', 'Арки', '8a80c8cd-5e5e-464c-be56-3d221fe4b647'],
  ['aurora2', 'Северное сияние', '7733577d-76c6-41c0-93a8-3ec274f4c7af'],
  ['pastel', 'Пастель', 'f5d40734-b8c6-48b5-ac60-a99758149084'],
  ['fog', 'Туман в лесу', '6093a7c2-3e73-4160-a675-f5669da25839'],
  ['leaves', 'Листья', '35092961-4d17-4264-8ea4-b4a059d35239'],
  ['wheat', 'Пшеница', 'e8e2c769-cddb-4e63-9cc1-246c0e8db284'],
];

export const WALLS = [
  { id: 'auto', name: 'По теме', css: '' },
  { id: 'custom', name: 'Своё фото', css: '' },
  { id: 'tonight', name: 'Ночь', css: 'radial-gradient(960px 540px at 14% -10%, #24365c 0%, transparent 62%), radial-gradient(800px 460px at 94% 4%, #4a2440 0%, transparent 60%), linear-gradient(165deg, #101420, #0a0c12 72%)' },
  { id: 'space', name: 'Космос', css: 'radial-gradient(900px 560px at 50% -10%, #2a2350 0%, transparent 62%), linear-gradient(170deg, #0c0a1a, #05040a)' },
  ...P.map(([id, name, u]) => ({ id: `w-${id}`, name, u })),
];

const wallById = (id) => WALLS.find((item) => item.id === id) || WALLS[0];

export function isAutoTheme() {
  return store.get('themeAuto', true) !== false;
}

export function currentTheme() {
  if (isAutoTheme()) return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return store.get('theme', 'light');
}

export function currentWall() {
  if (store.get('wallDaily', false)) {
    const day = Math.floor(Date.now() / 86400000);
    const photos = WALLS.filter((item) => item.u);
    return photos[day % photos.length].id;
  }
  const saved = store.get('wall', 'auto');
  // Своё фото могло не сохраниться в localStorage — тогда не оставляем пустой экран.
  if (saved === 'custom' && !store.get('wallCustom', '')) return 'auto';
  return saved;
}

const paintColors = (theme) => {
  el.html.dataset.theme = theme;
  el.html.style.setProperty('--on-accent', ON_ACCENT[theme] || '#ffffff');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', DARK.includes(theme) ? '#0e1014' : '#f6f4ee');
};

export function applyTheme(id) {
  const theme = THEMES.some((item) => item.id === id) ? id : 'light';
  store.set('theme', theme);
  store.set('themeAuto', false);
  paintColors(theme);
  applyWall(currentWall());
}

export function useSystemTheme() {
  store.set('themeAuto', true);
  paintColors(currentTheme());
  applyWall(currentWall());
}

export function applyWall(id) {
  const wall = wallById(id);
  store.set('wall', wall.id);
  const custom = wall.id === 'custom' ? store.get('wallCustom', '') : '';
  const src = wall.u ? PHOTO(wall.u) : custom;

  if (src) {
    el.html.style.setProperty('--wall', `url("${src}") center / cover no-repeat`);
    el.html.style.setProperty('--wall-text', '#ffffff');
    el.html.style.setProperty('--scrim', 'linear-gradient(180deg, rgba(8,10,16,.28), rgba(8,10,16,.58))');
    el.body.classList.add('has-photo-wall');
    return;
  }

  el.body.classList.remove('has-photo-wall');
  el.html.style.setProperty('--scrim', 'transparent');
  if (wall.css) {
    el.html.style.setProperty('--wall', wall.css);
    el.html.style.setProperty('--wall-text', '#f4f6fb');
  } else {
    el.html.style.removeProperty('--wall');
    el.html.style.setProperty('--wall-text', 'var(--ink)');
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

let spatialOn = store.get('wall3d', false) === true;
let gyroZero = null;

// Положение обоев не прыгает за курсором: цель и текущее значение разделены
// и сближаются экспоненциально, плавно, независимо от частоты кадров.
const SMOOTH_MS = 280;
let targetX = 0;
let targetY = 0;
let currentX = 0;
let currentY = 0;
let rafId = 0;
let lastFrame = 0;
let offTimer = 0;

function paintTilt(x, y) {
  el.html.style.setProperty('--tilt-x', x.toFixed(4));
  el.html.style.setProperty('--tilt-y', y.toFixed(4));
}

function step(now) {
  const dt = lastFrame ? Math.min(64, now - lastFrame) : 16;
  lastFrame = now;
  const k = 1 - Math.exp(-dt / SMOOTH_MS);
  currentX += (targetX - currentX) * k;
  currentY += (targetY - currentY) * k;
  const settled = Math.abs(targetX - currentX) < 0.0015 && Math.abs(targetY - currentY) < 0.0015;
  if (settled) {
    currentX = targetX;
    currentY = targetY;
    paintTilt(currentX, currentY);
    rafId = 0;
    lastFrame = 0;
    return;
  }
  paintTilt(currentX, currentY);
  rafId = requestAnimationFrame(step);
}

function queueTilt() {
  if (rafId) return;
  lastFrame = 0;
  rafId = requestAnimationFrame(step);
}

function setTilt(x, y) {
  targetX = clamp(x, -1, 1);
  targetY = clamp(y, -1, 1);
  queueTilt();
}

function resetTilt() {
  gyroZero = null;
  setTilt(0, 0);
}

function onPointerMove(event) {
  if (!spatialOn || event.pointerType === 'touch' || event.pointerType === 'pen') return;
  // Пока открыта панель оформления, обои за ней всё равно не видно.
  if (el.wallPanel && !el.wallPanel.hidden) return;
  setTilt(
    (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2,
    (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2,
  );
}

function onDeviceOrientation(event) {
  if (!spatialOn) return;
  if (event.gamma == null && event.beta == null) return;
  if (gyroZero === null && event.beta != null) gyroZero = event.beta;
  const x = (event.gamma || 0) / 32;
  const y = ((event.beta ?? gyroZero ?? 45) - (gyroZero ?? 45)) / 32;
  setTilt(x, y);
}

export function initSpatial() {
  el.body.classList.toggle('has-3d', spatialOn);
  if (spatialOn) paintTilt(currentX, currentY);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
  window.addEventListener('blur', resetTilt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetTilt();
  });
}

export function setSpatial(on) {
  spatialOn = on === true;
  store.set('wall3d', spatialOn);
  clearTimeout(offTimer);
  if (spatialOn) {
    el.body.classList.add('has-3d');
    paintTilt(currentX, currentY);
    // iOS отдаёт датчик наклона только после разрешения из жеста пользователя.
    const request = window.DeviceOrientationEvent?.requestPermission;
    if (typeof request === 'function') request.call(window.DeviceOrientationEvent).catch(() => {});
    return;
  }
  // Сначала плавно возвращаем обои в исходное положение, и только потом
  // снимаем класс — иначе картинка дёргается в момент выключения.
  resetTilt();
  offTimer = setTimeout(() => {
    if (!spatialOn) el.body.classList.remove('has-3d');
  }, 420);
}

export function initTheme() {
  paintColors(currentTheme());
  applyWall(currentWall());
  initSpatial();

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!isAutoTheme()) return;
    paintColors(currentTheme());
  });
}

export function paintPanel() {
  const panel = el.wallPanel;
  if (!panel) return;
  const theme = currentTheme();
  const wall = currentWall();
  const custom = store.get('wallCustom', '');
  const daily = store.get('wallDaily', false);
  const spatial = store.get('wall3d', false) === true;

  const themes = THEMES.map(
    (item) => `<button class="themeChip${item.id === theme && !isAutoTheme() ? ' is-on' : ''}" type="button" data-theme-id="${item.id}">${esc(item.name)}</button>`,
  ).join('');

  const walls = WALLS.filter((item) => item.id !== 'custom')
    .map((item) => {
      const img = item.u
        ? `<img src="${PHOTO(item.u)}" alt="" loading="lazy" decoding="async"><span>${esc(item.name)}</span>`
        : `<span style="position:static;padding:8px;background:none;color:var(--ink);display:grid;place-items:center;height:100%;font-weight:640">${esc(item.name)}</span>`;
      return `<button class="wallPic${item.id === wall ? ' is-on' : ''}" type="button" data-wall-id="${item.id}">${img}</button>`;
    })
    .join('');

  panel.innerHTML = `<div class="sheet__card" role="dialog" aria-label="Оформление">
  <button class="sheet__x" type="button" data-close-panel aria-label="Закрыть">✕</button>
  <div class="panelGrid">
    <div class="panelHead">
      <h2 class="sheet__title">Оформление</h2>
      <small>тема и обои меняют главную и выдачу</small>
    </div>
    <div class="themeGrid">
      <button class="themeChip${isAutoTheme() ? ' is-on' : ''}" type="button" data-theme-auto>Как в системе</button>
      ${themes}
    </div>
    <div class="secTitle"><span>Обои · ${P.length + 3}</span><button class="themeChip" type="button" data-wall-random>Случайные</button></div>
    <div class="wallGrid--photo">
      ${walls}
      <label class="wallPic wallPic--add${wall === 'custom' ? ' is-on' : ''}" for="wallFile">
        ${custom ? `<img src="${esc(custom)}" alt="">` : ''}
        <svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <span style="position:static;padding:0;background:none;color:var(--muted)">Своё фото</span>
      </label>
      <input id="wallFile" type="file" accept="image/*" hidden>
    </div>
    <div class="panelToggles" style="margin-top:18px">
      <button class="toggle${daily ? ' is-on' : ''}" type="button" data-wall-daily>
        <span class="toggle__text"><b>Новые обои каждый день</b><small>Каждое утро — новая фотография</small></span>
        <span class="toggle__track"></span>
      </button>
      <button class="toggle${spatial ? ' is-on' : ''}" type="button" data-wall-3d>
        <span class="toggle__text"><b>Пространственный 3D-эффект</b><small>Обои двигаются за наклоном телефона или курсором</small></span>
        <span class="toggle__track"></span>
      </button>
    </div>
  </div>
</div>`;
}

export function openPanel() {
  paintPanel();
  if (el.wallPanel) el.wallPanel.hidden = false;
}

// Обновляет только отметки выбранного, не пересобирая панель: иначе
// список обоев прокручивался к началу и выбор из нижней половины терялся.
function syncPanel() {
  const panel = el.wallPanel;
  if (!panel) return;
  const theme = currentTheme();
  const wall = currentWall();
  const daily = store.get('wallDaily', false) === true;
  const spatial = store.get('wall3d', false) === true;
  panel.querySelector('[data-theme-auto]')?.classList.toggle('is-on', isAutoTheme());
  panel.querySelectorAll('[data-theme-id]').forEach((chip) => {
    chip.classList.toggle('is-on', !isAutoTheme() && chip.dataset.themeId === theme);
  });
  panel.querySelectorAll('[data-wall-id]').forEach((pic) => {
    pic.classList.toggle('is-on', pic.dataset.wallId === wall);
  });
  panel.querySelector('.wallPic--add')?.classList.toggle('is-on', wall === 'custom');
  panel.querySelector('[data-wall-daily]')?.classList.toggle('is-on', daily);
  panel.querySelector('[data-wall-3d]')?.classList.toggle('is-on', spatial);
}

// Полная перерисовка нужна только когда меняется превью своего фото:
// сохраняем прокрутку, чтобы панель не отскакивала вверх.
function repaintPanel() {
  const card = el.wallPanel?.querySelector('.sheet__card');
  const top = card ? card.scrollTop : 0;
  paintPanel();
  const next = el.wallPanel?.querySelector('.sheet__card');
  if (next) next.scrollTop = top;
}

export function bindPanel(open) {
  el.wallBtn?.addEventListener('click', open);

  el.wallPanel?.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-panel]') || event.target === el.wallPanel) {
      el.wallPanel.hidden = true;
      return;
    }
    if (event.target.closest('[data-theme-auto]')) {
      useSystemTheme();
      syncPanel();
      toast('Тема как в системе');
      return;
    }
    const chip = event.target.closest('[data-theme-id]');
    if (chip) {
      applyTheme(chip.dataset.themeId);
      syncPanel();
      return;
    }
    const wall = event.target.closest('[data-wall-id]');
    if (wall) {
      store.set('wallDaily', false);
      applyWall(wall.dataset.wallId);
      syncPanel();
      toast('Обои обновлены');
      return;
    }
    if (event.target.closest('[data-wall-random]')) {
      const photos = WALLS.filter((item) => item.u);
      store.set('wallDaily', false);
      applyWall(photos[Math.floor(Math.random() * photos.length)].id);
      syncPanel();
      return;
    }
    if (event.target.closest('[data-wall-3d]')) {
      const next = store.get('wall3d', false) !== true;
      setSpatial(next);
      syncPanel();
      toast(next ? '3D-эффект включён — наклоните телефон' : '3D-эффект выключен');
      return;
    }
    if (event.target.closest('[data-wall-daily]')) {
      const next = !store.get('wallDaily', false);
      store.set('wallDaily', next);
      if (!next) store.set('wall', 'auto');
      applyWall(currentWall());
      syncPanel();
      toast(next ? 'Обои будут меняться каждый день' : 'Смена обоев выключена');
    }
  });

  el.wallPanel?.addEventListener('change', (event) => {
    const file = event.target.closest('#wallFile')?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          const saved = store.set('wallCustom', canvas.toDataURL('image/jpeg', 0.78));
          store.set('wallDaily', false);
          applyWall('custom');
          repaintPanel();
          toast(saved ? 'Свои обои установлены' : 'Не хватило места в браузере — фото не сохранено');
        } catch {
          toast('Не удалось сохранить фото');
        }
      };
      img.onerror = () => toast('Это не картинка');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
