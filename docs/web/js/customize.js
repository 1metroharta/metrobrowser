/* Metrobrowser — кастомизация B1.5.3.10.
   Цвета интерфейса, градиент кнопок, своё фоновое изображение, плотность,
   скругления и отдельная тема «2009» (в духе Windows 7 / Vista).
   Всё хранится в MB.settings.custom и применяется к оболочке и к главной
   странице (та получает настройки через postMessage). */

(function () {
  'use strict';

  const MB = window.MB;
  const ui = MB && MB.ui;
  if (!MB || !ui) return;

  const esc = MB.esc;

  /* ── Палитры ─────────────────────────────────────────────── */

  const PRESETS = [
    { id: 'metro', name: 'Метро', a: '#e23a1e', b: '#f5b300', c: '#2f62d8', d: '#16795c', hint: 'вермилион и янтарь' },
    { id: 'ocean', name: 'Океан', a: '#0f7bd6', b: '#37c6e6', c: '#0b5fa5', d: '#128f7a', hint: 'глубина и бриз' },
    { id: 'night', name: 'Ночь', a: '#7b6cff', b: '#39d0ff', c: '#5a4bdb', d: '#26b3a0', hint: 'фиолетовый неон' },
    { id: 'forest', name: 'Лес', a: '#1f8a53', b: '#a9d43a', c: '#156d8f', d: '#2f9e6b', hint: 'мох и листва' },
    { id: 'sakura', name: 'Сакура', a: '#e8547f', b: '#f7a8bd', c: '#9c6ad6', d: '#d97b9a', hint: 'розовый рассвет' },
    { id: 'sunset', name: 'Закат', a: '#f2622e', b: '#ffb25c', c: '#c33f6e', d: '#e08a3c', hint: 'тёплый вечер' },
    { id: 'lavender', name: 'Лаванда', a: '#8a6cf0', b: '#d3a7f5', c: '#5f7ce8', d: '#a07ad8', hint: 'мягкий фиолет' },
    { id: 'cyber', name: 'Кибер', a: '#f51d8c', b: '#29e7ff', c: '#8a2be2', d: '#00c2a8', hint: 'неон 80-х' },
    { id: 'coffee', name: 'Кофе', a: '#8a5a34', b: '#d9a86a', c: '#5d6b7a', d: '#a2734a', hint: 'бумага и какао' },
    { id: 'arctic', name: 'Арктика', a: '#3f8fd6', b: '#bfe6ff', c: '#2a6fb0', d: '#4fa3b8', hint: 'лёд и снег' },
    { id: 'emerald', name: 'Изумруд', a: '#0f9d76', b: '#7ce0b0', c: '#0d7a8c', d: '#16a37e', hint: 'свежая зелень' },
    { id: 'graphite', name: 'Графит', a: '#4b5563', b: '#9aa6b6', c: '#64748b', d: '#5b6b7d', hint: 'сдержанный серый' },
    { id: 'terra', name: 'Терракота', a: '#c0552f', b: '#e8a97a', c: '#95684a', d: '#b47a4c', hint: 'глина и солнце' },
    { id: 'monaco', name: 'Монако', a: '#d21f3c', b: '#f2c14e', c: '#1c3f94', d: '#157a6e', hint: 'гонки и море' },
  ];

  /* Фоны без картинки — градиенты, которые не тормозят. */
  const BACKDROPS = [
    { id: '', name: 'Нет', css: '' },
    { id: 'paper', name: 'Бумага', css: 'radial-gradient(120% 90% at 10% 0%, #fff7e8 0%, #f3e6d3 46%, #e6d3bd 100%)' },
    { id: 'dusk', name: 'Сумерки', css: 'linear-gradient(150deg, #2b1055 0%, #7597de 58%, #ffd6a5 100%)' },
    { id: 'sea', name: 'Море', css: 'linear-gradient(160deg, #0b3d5c 0%, #1d7f9e 52%, #9fe3d1 100%)' },
    { id: 'peach', name: 'Персик', css: 'linear-gradient(140deg, #ffd6c2 0%, #ffa9a0 48%, #b48ad6 100%)' },
    { id: 'mint', name: 'Мята', css: 'linear-gradient(145deg, #e4fff4 0%, #a8e6cf 52%, #66b8c8 100%)' },
    { id: 'night', name: 'Ночной город', css: 'linear-gradient(180deg, #0b1024 0%, #1d2a4d 54%, #3b4d7a 100%)' },
    { id: 'sand', name: 'Песок', css: 'linear-gradient(140deg, #f7e7c8 0%, #e0c39a 52%, #b98f5f 100%)' },
    { id: 'aurora', name: 'Аврора', css: 'linear-gradient(135deg, #051b2c 0%, #0f766e 46%, #9ae6b4 100%)' },
    { id: 'berry', name: 'Ягода', css: 'linear-gradient(150deg, #3b0d20 0%, #8c2f5a 52%, #f0a5b8 100%)' },
  ];

  const FONTS = [
    { id: 'system', name: 'Система', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { id: 'humanist', name: 'Гуманист', stack: '"Segoe UI", "Trebuchet MS", Verdana, sans-serif' },
    { id: 'serif', name: 'Книга', stack: 'Georgia, "Times New Roman", serif' },
    { id: 'rounded', name: 'Круглый', stack: '"Nunito", "Segoe UI", ui-rounded, system-ui, sans-serif' },
    { id: 'mono', name: 'Моно', stack: '"JetBrains Mono", "Cascadia Code", Consolas, monospace' },
  ];

  const DEFAULTS = {
    preset: 'metro',
    accent: '#e23a1e',
    accent2: '#f5b300',
    accent3: '#2f62d8',
    gradient: true,
    gradAngle: 120,
    gradOn: 'buttons',
    backdrop: '',
    image: '',
    imageDim: 0.42,
    imageBlur: 0,
    radius: 14,
    density: 'cozy',
    font: 'system',
    skin: 'modern',
    skinTone: 'aero',
    wallpaperOnHome: true,
  };

  const read = () => {
    const saved = MB.settings.custom;
    return Object.assign({}, DEFAULTS, saved && typeof saved === 'object' ? saved : {});
  };

  const state = read();
  MB.customize = { state, presets: PRESETS, backdrops: BACKDROPS, apply, save, open: () => ui.openPanel('customize') };

  /* ── Применение к оболочке ───────────────────────────────── */

  const rgb = (hex) => {
    const value = String(hex || '').replace('#', '');
    const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return '226, 58, 30';
    return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
  };

  const presetById = (id) => PRESETS.find((item) => item.id === id) || PRESETS[0];

  function cssVars() {
    const root = document.documentElement.style;
    root.setProperty('--red', state.accent);
    root.setProperty('--amber', state.accent2);
    root.setProperty('--blue', state.accent3);
    root.setProperty('--red-rgb', rgb(state.accent));
    root.setProperty('--amber-rgb', rgb(state.accent2));
    root.setProperty('--blue-rgb', rgb(state.accent3));
    const angle = `${Math.round(state.gradAngle)}deg`;
    root.setProperty('--grad-angle', angle);
    root.setProperty('--grad-a', state.accent);
    root.setProperty('--grad-b', state.accent2);
    root.setProperty(
      '--accent',
      state.gradient ? `linear-gradient(${angle}, ${state.accent}, ${state.accent2})` : state.accent,
    );
    const radius = Math.max(0, Math.min(26, Number(state.radius) || 0));
    root.setProperty('--radius', `${radius}px`);
    root.setProperty('--radius-lg', `${radius + 8}px`);
    const fontMeta = FONTS.find((item) => item.id === state.font) || FONTS[0];
    root.setProperty('--ui-font', fontMeta.stack);
    const backdrop = BACKDROPS.find((item) => item.id === state.backdrop);
    const layers = [];
    if (state.image) {
      layers.push(`linear-gradient(rgba(10, 12, 18, ${Math.min(0.85, Math.max(0, state.imageDim))}), rgba(10, 12, 18, ${Math.min(0.85, Math.max(0, state.imageDim))}))`);
      layers.push(`url("${state.image}")`);
    } else if (backdrop && backdrop.css) {
      layers.push(backdrop.css);
    }
    root.setProperty('--custom-wall', layers.length ? layers.join(', ') : 'none');
    root.setProperty('--custom-wall-blur', `${Math.max(0, Math.min(24, Number(state.imageBlur) || 0))}px`);
    root.setProperty('--custom-wall-on', layers.length ? '1' : '0');
  }

  function apply() {
    const html = document.documentElement;
    cssVars();
    html.dataset.skin = state.skin === '2009' ? '2009' : 'modern';
    html.dataset.skinTone = state.skinTone || 'aero';
    html.dataset.density = state.density === 'compact' ? 'compact' : 'cozy';
    html.dataset.gradient = state.gradient ? 'on' : 'off';
    html.dataset.customWall = state.image || state.backdrop ? 'on' : 'off';
    html.dataset.customFont = state.font || 'system';
    sendHome();
  }

  function save() {
    MB.settings.custom = Object.assign({}, state);
    MB.saveSettings();
    apply();
  }

  /* Главная страница живёт в iframe: передаём ей те же настройки. */
  function sendHome() {
    const frame = document.getElementById('homeFrame');
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage({
        source: 'mb',
        type: 'custom',
        custom: {
          accent: state.accent,
          accent2: state.accent2,
          accent3: state.accent3,
          gradient: state.gradient,
          gradAngle: state.gradAngle,
          image: state.image,
          imageDim: state.imageDim,
          imageBlur: state.imageBlur,
          backdrop: (BACKDROPS.find((item) => item.id === state.backdrop) || {}).css || '',
          radius: state.radius,
          font: (FONTS.find((item) => item.id === state.font) || FONTS[0]).stack,
          skin: state.skin,
          skinTone: state.skinTone,
        },
      }, '*');
    } catch {
      /* iframe ещё не готов */
    }
  }

  /* Главная сообщает о готовности — отправляем настройки ещё раз. */
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (data && data.source === 'mbhome' && data.type === 'ready') sendHome();
  });

  /* ── Миниатюры и элементы управления ─────────────────────── */

  const swatchStyle = (item) => `background:linear-gradient(135deg, ${item.a}, ${item.b})`;

  const presetCards = () => `
    <div class="czPresets">
      ${PRESETS.map(
        (item) => `<button type="button" class="czPreset${state.preset === item.id ? ' is-active' : ''}" data-preset="${item.id}">
          <i style="${swatchStyle(item)}"><u></u></i>
          <b>${esc(item.name)}</b>
          <small>${esc(item.hint)}</small>
        </button>`,
      ).join('')}
    </div>`;

  const backdropCards = () => `
    <div class="czBackdrops">
      ${BACKDROPS.map(
        (item) => `<button type="button" class="czBackdrop${state.backdrop === item.id && !state.image ? ' is-active' : ''}" data-backdrop="${item.id}"${item.css ? ` style="background:${item.css}"` : ''}>
          <span>${esc(item.name)}</span>
        </button>`,
      ).join('')}
      <label class="czBackdrop czBackdrop--upload${state.image ? ' is-active' : ''}" data-image-pick>
        ${state.image ? '<img src="' + state.image + '" alt="">' : '<span>＋ Своё фото</span>'}
        <input type="file" accept="image/*" data-image-file hidden>
      </label>
    </div>`;

  function renderCustomize() {
    const body = MB.el.panelBody;
    if (!body) return;
    body.innerHTML = `
      <div class="czHero">
        <span class="czHero__mark">${state.skin === '2009' ? 'Aero' : 'Metro'}</span>
        <span class="czHero__text"><b>Сделайте браузер своим</b><small>цвет, градиент, фон и форма — всё сразу</small></span>
      </div>

      <h3 class="czTitle">Цветовая схема</h3>
      <p class="czHint">Готовые палитры. Свой цвет можно выбрать ниже.</p>
      ${presetCards()}

      <div class="czField">
        <label><span>Основной</span><input type="color" data-color="accent" value="${esc(state.accent)}"></label>
        <label><span>Второй</span><input type="color" data-color="accent2" value="${esc(state.accent2)}"></label>
        <label><span>Третий</span><input type="color" data-color="accent3" value="${esc(state.accent3)}"></label>
      </div>

      <h3 class="czTitle">Градиент</h3>
      <label class="setRow"><span class="setRow__label"><b>Градиентные кнопки</b><small>переливаются от основного цвета ко второму</small></span><span class="switch"><input type="checkbox" data-cz="gradient"${state.gradient ? ' checked' : ''}><i></i></span></label>
      <label class="czSlider"><span>Угол <b data-out="gradAngle">${Math.round(state.gradAngle)}°</b></span><input type="range" min="0" max="360" step="1" data-cz-range="gradAngle" value="${Math.round(state.gradAngle)}"></label>

      <h3 class="czTitle">Фон</h3>
      <p class="czHint">Своё фото хранится в браузере и никуда не отправляется.</p>
      ${backdropCards()}
      <label class="czSlider"><span>Затемнение <b data-out="imageDim">${Math.round(state.imageDim * 100)}%</b></span><input type="range" min="0" max="85" step="1" data-cz-range="imageDim" data-scale="100" value="${Math.round(state.imageDim * 100)}"></label>
      <label class="czSlider"><span>Размытие фона <b data-out="imageBlur">${Math.round(state.imageBlur)} px</b></span><input type="range" min="0" max="24" step="1" data-cz-range="imageBlur" value="${Math.round(state.imageBlur)}"></label>

      <h3 class="czTitle">Форма и текст</h3>
      <label class="czSlider"><span>Скругление <b data-out="radius">${Math.round(state.radius)} px</b></span><input type="range" min="0" max="26" step="1" data-cz-range="radius" value="${Math.round(state.radius)}"></label>
      <div class="setRow setRow--col"><span class="setRow__label"><b>Плотность</b><small>сколько воздуха в интерфейсе</small></span>
        <div class="seg" data-density>
          <button type="button" data-density-set="cozy" class="${state.density !== 'compact' ? 'is-active' : ''}">Свободно</button>
          <button type="button" data-density-set="compact" class="${state.density === 'compact' ? 'is-active' : ''}">Плотно</button>
        </div>
      </div>
      <div class="setRow setRow--col"><span class="setRow__label"><b>Шрифт интерфейса</b><small>влияет на меню, панели и вкладки</small></span>
        <select data-cz="font">
          ${FONTS.map((item) => `<option value="${item.id}"${state.font === item.id ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}
        </select>
      </div>

      <h3 class="czTitle">Тема «2009»</h3>
      <button class="setRow" type="button" data-open-panel="theme2009">
        <span class="setRow__label"><b>2009 theme</b><small>${state.skin === '2009' ? 'включена: стекло, глянец, классические кнопки' : 'облик эпохи Vista и семёрки'}</small></span>
        <span class="setRow__value">›</span>
      </button>

      <div class="czActions">
        <button class="primary" type="button" data-cz-reset>Вернуть исходный вид</button>
      </div>`;

    bindCustomize(body);
  }

  function renderTheme2009() {
    const body = MB.el.panelBody;
    if (!body) return;
    const on = state.skin === '2009';
    body.innerHTML = `
      <div class="y09Hero">
        <div class="y09Frame" aria-hidden="true">
          <div class="y09Frame__bar"><i></i><i></i><i></i><span>Metrobrowser</span></div>
          <div class="y09Frame__body"><b>Aero Glass</b><small>прозрачные окна и глянцевые кнопки</small></div>
        </div>
        <span>${on ? 'Тема «2009» включена' : 'Классический вид 2009 года'}</span>
      </div>
      <label class="setRow"><span class="setRow__label"><b>Включить тему «2009»</b><small>стеклянные панели, глянец, кнопки с бликом и строгие вкладки</small></span><span class="switch"><input type="checkbox" data-cz="skin2009"${on ? ' checked' : ''}><i></i></span></label>
      <div class="setRow setRow--col"><span class="setRow__label"><b>Оттенок стекла</b><small>цвет подсветки окон</small></span>
        <div class="seg" data-skin-tone>
          ${[['aero', 'Небесный'], ['graphite', 'Графит'], ['ruby', 'Рубин'], ['olive', 'Олива'], ['violet', 'Аметист']]
            .map(([id, name]) => `<button type="button" data-tone="${id}" class="${state.skinTone === id ? 'is-active' : ''}">${name}</button>`)
            .join('')}
        </div>
      </div>
      <p class="czHint">Тема меняет и оболочку, и главную страницу. Отключите её, чтобы вернуться к современному виду — кастомизация цветов сохранится.</p>
      <div class="czActions">
        <button class="secondary" type="button" data-cz-preview>Посмотреть на главной</button>
      </div>`;

    body.querySelector('[data-cz="skin2009"]')?.addEventListener('change', (event) => {
      state.skin = event.target.checked ? '2009' : 'modern';
      if (event.target.checked && !MB.store.get('mb:2009seen', false)) {
        MB.store.set('mb:2009seen', true);
        MB.toast('Тема «2009» включена — как в старых добрых окнах');
      }
      save();
      renderTheme2009();
    });
    body.querySelectorAll('[data-tone]').forEach((button) =>
      button.addEventListener('click', () => {
        state.skinTone = button.dataset.tone;
        save();
        renderTheme2009();
      }),
    );
    body.querySelector('[data-cz-preview]')?.addEventListener('click', () => {
      ui.closePanel();
      MB.openHome();
    });
  }

  /* ── Обработчики ─────────────────────────────────────────── */

  let imageBusy = false;

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('image'));
        img.onload = () => {
          const maxW = 1920;
          const maxH = 1200;
          const scale = Math.min(1, maxW / img.width, maxH / img.height);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('canvas'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          let quality = 0.74;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > 1400000 && quality > 0.4) {
            quality -= 0.08;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(dataUrl);
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function bindCustomize(body) {
    body.querySelectorAll('[data-preset]').forEach((button) =>
      button.addEventListener('click', () => {
        const item = presetById(button.dataset.preset);
        state.preset = item.id;
        state.accent = item.a;
        state.accent2 = item.b;
        state.accent3 = item.c;
        save();
        renderCustomize();
        MB.toast(`Палитра «${item.name}»`);
      }),
    );

    body.querySelectorAll('[data-color]').forEach((input) =>
      input.addEventListener('input', () => {
        state[input.dataset.color] = input.value;
        state.preset = 'custom';
        save();
      }),
    );

    body.querySelectorAll('[data-cz-range]').forEach((input) =>
      input.addEventListener('input', () => {
        const key = input.dataset.czRange;
        const scale = Number(input.dataset.scale || 1);
        state[key] = Number(input.value) / scale;
        const out = body.querySelector(`[data-out="${key}"]`);
        if (out) {
          out.textContent =
            key === 'imageDim'
              ? `${Math.round(state[key] * 100)}%`
              : key === 'gradAngle'
                ? `${Math.round(state[key])}°`
                : `${Math.round(state[key])} px`;
        }
        save();
      }),
    );

    body.querySelector('[data-cz="gradient"]')?.addEventListener('change', (event) => {
      state.gradient = event.target.checked;
      save();
    });

    body.querySelector('[data-cz="font"]')?.addEventListener('change', (event) => {
      state.font = event.target.value;
      save();
    });

    body.querySelectorAll('[data-density-set]').forEach((button) =>
      button.addEventListener('click', () => {
        state.density = button.dataset.densitySet;
        save();
        renderCustomize();
      }),
    );

    body.querySelectorAll('[data-backdrop]').forEach((button) =>
      button.addEventListener('click', () => {
        state.backdrop = button.dataset.backdrop;
        state.image = '';
        save();
        renderCustomize();
      }),
    );

    const file = body.querySelector('[data-image-file]');
    file?.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      if (!picked || imageBusy) return;
      imageBusy = true;
      try {
        const dataUrl = await compressImage(picked);
        state.image = dataUrl;
        state.backdrop = '';
        save();
        renderCustomize();
        MB.toast('Фон установлен');
      } catch {
        MB.toast('Не удалось прочитать это изображение');
      } finally {
        imageBusy = false;
        if (file) file.value = '';
      }
    });

    body.querySelector('[data-image-pick]')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        file?.click();
      }
    });

    body.querySelector('[data-cz-reset]')?.addEventListener('click', () => {
      Object.assign(state, DEFAULTS);
      save();
      renderCustomize();
      MB.toast('Вид возвращён к исходному');
    });
  }

  /* ── Регистрация панелей и запуск ────────────────────────── */

  ui.panelRenderers = ui.panelRenderers || {};
  ui.panelRenderers.customize = renderCustomize;
  ui.panelRenderers.theme2009 = renderTheme2009;

  /* Горячая клавиша: Ctrl+Shift+Y — кастомизация. */
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      ui.openPanel('customize');
    }
  });

  apply();
  /* После загрузки главной отправляем настройки ещё раз. */
  window.addEventListener('load', () => setTimeout(sendHome, 400));
})();
