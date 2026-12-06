/* Metrobrowser — аккаунт B1.5.3.4.
   Заменяет простые окна входа из ui.js: отдельные экраны входа и регистрации,
   имя при регистрации, аватар или фото, сброс пароля письмом, смена пароля
   только со старым паролем и полноценный профиль. */
(function () {
  'use strict';

  const MB = window.MB;
  const ui = MB && MB.ui;
  if (!MB || !ui) return;

  const esc = MB.esc;

  const AVATARS = {
    dino: { emoji: '🦕', tint: '#d9f5e1', name: 'Динозаврик' },
    robot: { emoji: '🤖', tint: '#e2e9ff', name: 'Робот' },
    train: { emoji: '🚇', tint: '#ffe4dc', name: 'Поезд метро' },
    cat: { emoji: '🐱', tint: '#fff1cf', name: 'Кот' },
    rocket: { emoji: '🚀', tint: '#eadcff', name: 'Ракета' },
    fox: { emoji: '🦊', tint: '#ffe7cb', name: 'Лис' },
    panda: { emoji: '🐼', tint: '#eef2f7', name: 'Панда' },
    owl: { emoji: '🦉', tint: '#f4e8d6', name: 'Сова' },
  };
  const AVATAR_KEYS = Object.keys(AVATARS);

  const BRAND_MARK =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#14161b"/>' +
    '<path d="M10 31 L19 17 L28 31 L36 17" fill="none" stroke="#f6f4ee" stroke-width="3.4" ' +
    'stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="31" r="3.4" fill="#d8321f"/>' +
    '<circle cx="36" cy="17" r="3.4" fill="#e8a013"/></svg>';

  const api = () => window.MBFirebase;
  const currentProfile = () => api()?.profile || null;
  const randomAvatar = () => (api()?.randomAvatar ? api().randomAvatar() : AVATAR_KEYS[Math.floor(Math.random() * AVATAR_KEYS.length)]);

  const avatarHtml = (profile, extra = '') => {
    const photo = profile && profile.photo;
    if (photo) {
      return `<span class="avatar ${extra}"><img src="${esc(photo)}" alt="Фото профиля"></span>`;
    }
    const meta = AVATARS[profile && profile.avatar] || AVATARS.dino;
    return `<span class="avatar ${extra}" style="background:${meta.tint}"><i>${meta.emoji}</i></span>`;
  };

  /* ── Верхняя строка меню ─────────────────────────────────── */

  ui.renderAccount = () => {
    const user = api()?.user || null;
    const profile = currentProfile();
    const nameEl = document.getElementById('menuAccountName');
    const subEl = document.getElementById('menuAccountSub');
    const markEl = document.getElementById('menuAvatar');
    if (!nameEl || !subEl) return;

    if (user) {
      const name = (api()?.displayName ? api().displayName() : '') || 'Аккаунт';
      nameEl.textContent = `Здравствуйте, ${name}`;
      subEl.textContent = user.emailVerified ? 'аккаунт подтверждён' : 'подтвердите e-mail';
      if (markEl) {
        markEl.classList.add('menu__mark--avatar');
        markEl.innerHTML = avatarHtml(profile, 'avatar--menu');
      }
    } else {
      nameEl.textContent = 'Гость';
      subEl.textContent = 'Войти в аккаунт';
      if (markEl) {
        markEl.classList.remove('menu__mark--avatar');
        markEl.innerHTML = BRAND_MARK;
      }
    }
  };

  /* ── Оболочка окон ───────────────────────────────────────── */

  const accountOverlay = (html) => {
    document.querySelectorAll('.accountOverlay').forEach((node) => node.remove());
    const overlay = document.createElement('div');
    overlay.className = 'accountOverlay';
    overlay.innerHTML = html;
    document.body.append(overlay);
    return overlay;
  };

  const shell = (inner) => `
    <div class="authSheet" role="dialog" aria-modal="true">
      <div class="authCard">
        <header class="authTop">
          <span class="authLogo">${BRAND_MARK}</span>
          <span class="authTitle"><b>Metrobrowser ID</b><small>один аккаунт на всех устройствах</small></span>
          <button type="button" class="authClose" data-auth-close aria-label="Закрыть">✕</button>
        </header>
        <div class="authBody">${inner}</div>
      </div>
    </div>`;

  const openOverlay = () => {
    const overlay = accountOverlay(shell(''));
    const close = () => overlay.remove();
    const mount = (html, bind) => {
      overlay.innerHTML = shell(html);
      overlay.querySelector('[data-auth-close]')?.addEventListener('click', close);
      bind(overlay, close);
    };
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });
    return { overlay, mount, close };
  };

  const field = (label, input) => `<label class="authField"><span>${label}</span>${input}</label>`;

  const passwordField = (label, attr, autocomplete) =>
    field(
      label,
      `<span class="authPass"><input type="password" ${attr} autocomplete="${autocomplete}" placeholder="••••••••">` +
        '<button type="button" class="authEye" data-eye aria-label="Показать пароль">Показать</button></span>',
    );

  const bindEyes = (root) => {
    root.querySelectorAll('[data-eye]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = button.parentElement?.querySelector('input');
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.textContent = show ? 'Скрыть' : 'Показать';
      });
    });
  };

  const note = (root) => root.querySelector('[data-auth-note]');

  const say = (root, text, kind = '') => {
    const node = note(root);
    if (!node) return;
    node.textContent = text || '';
    node.dataset.kind = kind;
  };

  const busy = (root, on) => {
    root.querySelectorAll('.authSubmit, [data-auth-go], [data-acc-delete]').forEach((button) => {
      button.disabled = on;
    });
  };

  const emailOf = (root) => root.querySelector('[data-auth-email]')?.value.trim() || '';
  const passOf = (root) => root.querySelector('[data-auth-pass]')?.value || '';

  /* ── Вход ────────────────────────────────────────────────── */

  const loginScreen = () => `
    <h2>С возвращением</h2>
    <p class="authLede">Войдите, чтобы закладки, пароли и настройки были на всех устройствах.</p>
    ${field('E-mail', '<input type="email" data-auth-email autocomplete="email" placeholder="you@example.com">')}
    ${passwordField('Пароль', 'data-auth-pass', 'current-password')}
    <button type="button" class="primaryBtn authSubmit" data-auth-run>Войти</button>
    <button type="button" class="authLink authLink--center" data-auth-go="reset">Забыли пароль?</button>
    <p class="authNote" data-auth-note></p>
    <div class="authFoot"><span>Нет аккаунта?</span><button type="button" class="authLink" data-auth-go="register">Создать аккаунт</button></div>`;

  /* ── Регистрация ─────────────────────────────────────────── */

  const pickerHtml = (selected, photo) => `
    <div class="avatarPicker" data-avatar-picker>
      ${AVATAR_KEYS.map(
        (key) =>
          `<button type="button" class="avatarPick${key === selected && !photo ? ' is-active' : ''}" data-avatar="${key}" title="${AVATARS[key].name}">` +
          `<span class="avatar avatar--pick" style="background:${AVATARS[key].tint}"><i>${AVATARS[key].emoji}</i></span></button>`,
      ).join('')}
      <label class="avatarPick avatarPick--upload${photo ? ' is-active' : ''}" title="Загрузить фото">
        ${photo ? `<span class="avatar avatar--pick"><img src="${esc(photo)}" alt=""></span>` : '<span class="avatarPick__icon">＋</span>'}
        <input type="file" accept="image/*" data-avatar-file hidden>
      </label>
    </div>
    <div class="avatarPicker__foot">
      <span data-avatar-hint>${photo ? 'Фото профиля' : AVATARS[selected]?.name || 'Аватар'}</span>
      <button type="button" class="authLink" data-avatar-random>Выбрать случайный</button>
      ${photo ? '<button type="button" class="authLink" data-avatar-clear>Убрать фото</button>' : ''}
    </div>`;

  const registerScreen = (state) => `
    <h2>Создаём аккаунт</h2>
    <p class="authLede">Имя обязательно, фотография — по желанию. Остальное можно изменить позже.</p>
    ${field('Имя', '<input type="text" data-auth-name maxlength="60" autocomplete="name" placeholder="Кирилл">')}
    <p class="authLabel">Фото профиля</p>
    ${pickerHtml(state.avatar, state.photo)}
    ${field('E-mail', '<input type="email" data-auth-email autocomplete="email" placeholder="you@example.com">')}
    ${passwordField('Пароль', 'data-auth-pass', 'new-password')}
    ${passwordField('Повторите пароль', 'data-auth-pass2', 'new-password')}
    <button type="button" class="primaryBtn authSubmit" data-auth-run>Создать аккаунт</button>
    <p class="authNote" data-auth-note></p>
    <div class="authFoot"><span>Уже есть аккаунт?</span><button type="button" class="authLink" data-auth-go="login">Войти</button></div>`;

  /* ── Сброс пароля ────────────────────────────────────────── */

  const resetScreen = () => `
    <h2>Сброс пароля</h2>
    <p class="authLede">Пришлём на e-mail письмо со ссылкой. Пароль вводить не нужно — придумаете новый по ссылке.</p>
    ${field('E-mail аккаунта', '<input type="email" data-auth-email autocomplete="email" placeholder="you@example.com">')}
    <button type="button" class="primaryBtn authSubmit" data-auth-run>Отправить письмо</button>
    <p class="authNote" data-auth-note></p>
    <div class="authFoot"><span>Вспомнили пароль?</span><button type="button" class="authLink" data-auth-go="login">Вернуться ко входу</button></div>`;

  /* ── Профиль ─────────────────────────────────────────────── */

  const profileScreen = (state) => {
    const user = api()?.user;
    if (!user) return loginScreen();
    const profile = currentProfile() || {};
    const name = profile.name || (api()?.displayName ? api().displayName() : 'Аккаунт');
    return `
      <div class="profTop">
        ${avatarHtml({ ...profile, photo: state.photo, avatar: state.avatar }, 'avatar--profile')}
        <div class="profTop__text">
          <b>${esc(name)}</b>
          <small>${esc(user.email || '')}</small>
          <span class="profBadge ${user.emailVerified ? 'is-ok' : 'is-wait'}">${
            user.emailVerified ? 'e-mail подтверждён' : 'e-mail не подтверждён'
          }</span>
        </div>
      </div>

      <h3 class="authH3">Профиль</h3>
      ${field('Имя', `<input type="text" data-prof-name maxlength="60" value="${esc(name)}">`)}
      <p class="authLabel">Фото профиля</p>
      ${pickerHtml(state.avatar, state.photo)}
      <button type="button" class="primaryBtn authSubmit" data-prof-save>Сохранить профиль</button>

      <h3 class="authH3">Безопасность</h3>
      ${user.emailVerified ? '' : '<button type="button" class="authWide" data-prof-verify>Отправить письмо подтверждения</button>'}
      ${passwordField('Старый пароль', 'data-pw-old', 'current-password')}
      ${passwordField('Новый пароль', 'data-pw-new', 'new-password')}
      ${passwordField('Повторите новый', 'data-pw-new2', 'new-password')}
      <button type="button" class="primaryBtn authSubmit" data-pw-save>Сменить пароль</button>
      <p class="authNote" data-auth-note></p>

      <div class="authZone">
        <button type="button" class="authLink authLink--danger" data-acc-ask>Удалить аккаунт</button>
        <div class="authDanger" data-acc-panel hidden>
          <p>Аккаунт удаляется безвозвратно вместе с профилем. Введите пароль, чтобы подтвердить.</p>
          <input type="password" data-acc-pass placeholder="Пароль">
          <div class="authRow">
            <button type="button" class="authLink" data-acc-cancel>Отмена</button>
            <button type="button" class="dangerBtn" data-acc-delete>Удалить навсегда</button>
          </div>
        </div>
      </div>
      <div class="authFoot authFoot--split">
        <button type="button" class="authLink" data-auth-signout>Выйти из аккаунта</button>
        <button type="button" class="authLink" data-auth-close>Закрыть</button>
      </div>`;
  };

  /* ── Показ окон ──────────────────────────────────────────── */

  const shrinkPhoto = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const size = 180;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const scale = Math.max(size / image.width, size / image.height);
          const width = image.width * scale;
          const height = image.height * scale;
          canvas.getContext('2d').drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.onerror = () => reject(new Error('Не удалось прочитать изображение'));
        image.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
    });

  const bindPicker = (root, state, repaint) => {
    root.querySelectorAll('[data-avatar]').forEach((button) => {
      button.addEventListener('click', () => {
        state.avatar = button.dataset.avatar;
        state.photo = '';
        repaint();
      });
    });
    root.querySelector('[data-avatar-random]')?.addEventListener('click', () => {
      state.avatar = randomAvatar();
      state.photo = '';
      repaint();
    });
    root.querySelector('[data-avatar-clear]')?.addEventListener('click', () => {
      state.photo = '';
      repaint();
    });
    const file = root.querySelector('[data-avatar-file]');
    file?.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      if (!picked) return;
      if (picked.size > 8 * 1024 * 1024) {
        MB.toast('Фото больше 8 МБ');
        return;
      }
      try {
        const dataUrl = await shrinkPhoto(picked);
        if (dataUrl.length > 220000) {
          MB.toast('Фото слишком большое, выберите другое');
          return;
        }
        state.photo = dataUrl;
        repaint();
      } catch (error) {
        MB.toast(error.message || 'Не удалось загрузить фото');
      }
    });
  };

  const openAuth = (screen = 'login') => {
    const { mount, close } = openOverlay();
    const profile = currentProfile();
    const state = { avatar: profile?.avatar || randomAvatar(), photo: profile?.photo || '' };

    const render = () => {
      if (screen === 'register') {
        mount(registerScreen(state), bind);
      } else if (screen === 'reset') {
        mount(resetScreen(), bind);
      } else if (screen === 'profile') {
        mount(profileScreen(state), bind);
      } else {
        mount(loginScreen(), bind);
      }
    };

    const bind = (root) => {
      bindEyes(root);
      root.querySelectorAll('[data-auth-go]').forEach((button) => {
        button.addEventListener('click', () => {
          screen = button.dataset.authGo;
          render();
        });
      });
      if (screen === 'register' || screen === 'profile') bindPicker(root, state, render);
      if (screen === 'login') bindLogin(root, close);
      if (screen === 'register') bindRegister(root, state, close);
      if (screen === 'reset') bindReset(root);
      if (screen === 'profile') bindProfile(root, state, render, close);
    };

    render();
  };

  const bindLogin = (root, close) => {
    const submit = async () => {
      const email = emailOf(root);
      const password = passOf(root);
      if (!email || !password) {
        say(root, 'Введите e-mail и пароль');
        return;
      }
      busy(root, true);
      say(root, 'Проверяем…');
      try {
        await api().signIn(email, password);
        close();
        MB.toast('Вход выполнен');
        ui.renderAccount();
      } catch (error) {
        say(root, api().friendly ? api().friendly(error) : error.message, 'error');
      } finally {
        busy(root, false);
      }
    };
    root.querySelector('[data-auth-run]')?.addEventListener('click', submit);
    root.querySelectorAll('[data-auth-email], [data-auth-pass]').forEach((input) => {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') submit();
      });
    });
    setTimeout(() => root.querySelector('[data-auth-email]')?.focus(), 80);
  };

  const bindRegister = (root, state, close) => {
    const submit = async () => {
      const name = root.querySelector('[data-auth-name]')?.value.trim() || '';
      const email = emailOf(root);
      const password = passOf(root);
      const repeat = root.querySelector('[data-auth-pass2]')?.value || '';
      if (!name) {
        say(root, 'Укажите имя — оно будет видно в браузере');
        return;
      }
      if (!email) {
        say(root, 'Введите e-mail');
        return;
      }
      if (password.length < 6) {
        say(root, 'Пароль минимум 6 символов');
        return;
      }
      if (password !== repeat) {
        say(root, 'Пароли не совпадают');
        return;
      }
      busy(root, true);
      say(root, 'Создаём аккаунт…');
      try {
        await api().signUp({ name, email, password, avatar: state.avatar, photo: state.photo });
        close();
        ui.renderAccount();
        MB.toast('Аккаунт создан. Проверьте почту для подтверждения');
      } catch (error) {
        say(root, api().friendly ? api().friendly(error) : error.message, 'error');
      } finally {
        busy(root, false);
      }
    };
    root.querySelector('[data-auth-run]')?.addEventListener('click', submit);
    setTimeout(() => root.querySelector('[data-auth-name]')?.focus(), 80);
  };

  const bindReset = (root) => {
    const submit = async () => {
      const email = emailOf(root);
      if (!email) {
        say(root, 'Введите e-mail');
        return;
      }
      busy(root, true);
      say(root, 'Отправляем письмо…');
      try {
        await api().resetPassword(email);
        say(root, `Письмо со ссылкой отправлено на ${email}. Проверьте «Спам», если его нет.`, 'ok');
      } catch (error) {
        say(root, api().friendly ? api().friendly(error) : error.message, 'error');
      } finally {
        busy(root, false);
      }
    };
    root.querySelector('[data-auth-run]')?.addEventListener('click', submit);
    setTimeout(() => root.querySelector('[data-auth-email]')?.focus(), 80);
  };

  const bindProfile = (root, state, repaint, close) => {
    root.querySelector('[data-prof-save]')?.addEventListener('click', async () => {
      const name = root.querySelector('[data-prof-name]')?.value.trim() || '';
      if (!name) {
        MB.toast('Имя не может быть пустым');
        return;
      }
      const button = root.querySelector('[data-prof-save]');
      if (button) button.disabled = true;
      try {
        await api().updateProfile({ name, avatar: state.avatar || randomAvatar(), photo: state.photo });
        MB.toast('Профиль сохранён');
        ui.renderAccount();
        repaint();
      } catch (error) {
        MB.toast(api().friendly ? api().friendly(error) : 'Не удалось сохранить профиль');
      } finally {
        if (button) button.disabled = false;
      }
    });

    root.querySelector('[data-prof-verify]')?.addEventListener('click', async () => {
      try {
        await api().sendVerification();
        MB.toast('Письмо отправлено — проверьте почту');
      } catch (error) {
        MB.toast(api().friendly ? api().friendly(error) : 'Не удалось отправить письмо');
      }
    });

    root.querySelector('[data-pw-save]')?.addEventListener('click', async () => {
      const oldPassword = root.querySelector('[data-pw-old]')?.value || '';
      const next = root.querySelector('[data-pw-new]')?.value || '';
      const repeat = root.querySelector('[data-pw-new2]')?.value || '';
      if (!oldPassword) {
        say(root, 'Введите старый пароль — без него пароль не меняется', 'error');
        return;
      }
      if (next.length < 6) {
        say(root, 'Новый пароль минимум 6 символов', 'error');
        return;
      }
      if (next !== repeat) {
        say(root, 'Новые пароли не совпадают', 'error');
        return;
      }
      busy(root, true);
      say(root, 'Меняем пароль…');
      try {
        await api().changePassword(oldPassword, next);
        say(root, 'Пароль изменён', 'ok');
        ['data-pw-old', 'data-pw-new', 'data-pw-new2'].forEach((attr) => {
          const input = root.querySelector(`[${attr}]`);
          if (input) input.value = '';
        });
      } catch (error) {
        say(root, api().friendly ? api().friendly(error) : error.message, 'error');
      } finally {
        busy(root, false);
      }
    });

    root.querySelector('[data-acc-ask]')?.addEventListener('click', () => {
      const panel = root.querySelector('[data-acc-panel]');
      if (panel) panel.hidden = false;
    });
    root.querySelector('[data-acc-cancel]')?.addEventListener('click', () => {
      const panel = root.querySelector('[data-acc-panel]');
      if (panel) panel.hidden = true;
    });
    root.querySelector('[data-acc-delete]')?.addEventListener('click', async () => {
      const password = root.querySelector('[data-acc-pass]')?.value || '';
      if (!password) {
        say(root, 'Введите пароль для удаления', 'error');
        return;
      }
      if (!window.confirm('Удалить аккаунт безвозвратно?')) return;
      busy(root, true);
      try {
        await api().deleteAccount(password);
        close();
        ui.renderAccount();
        MB.toast('Аккаунт удалён');
      } catch (error) {
        say(root, api().friendly ? api().friendly(error) : error.message, 'error');
      } finally {
        busy(root, false);
      }
    });

    root.querySelector('[data-auth-signout]')?.addEventListener('click', async () => {
      await api().signOut();
      close();
      ui.renderAccount();
      MB.toast('Вы вышли из аккаунта');
    });
  };

  ui.showAccountAuth = (mode = 'login') => openAuth(mode === 'register' ? 'register' : 'login');
  ui.manageAccount = () => openAuth(api()?.user ? 'profile' : 'login');

  ui.openAccountMenu = (anchor) => {
    const user = api()?.user;
    const items = user
      ? [
          { act: 'manage', label: 'Профиль и безопасность', run: () => ui.manageAccount() },
          {
            act: 'logout',
            label: 'Выйти',
            danger: true,
            run: async () => {
              await api().signOut();
              ui.renderAccount();
              MB.toast('Вы вышли');
            },
          },
        ]
      : [
          { act: 'login', label: 'Войти', run: () => ui.showAccountAuth('login') },
          { act: 'register', label: 'Создать аккаунт', run: () => ui.showAccountAuth('register') },
        ];
    if (typeof ui.floatingMenu === 'function') ui.floatingMenu(anchor, items);
    else if (typeof window.floatingMenu === 'function') window.floatingMenu(anchor, items);
  };

  ui.showAccountPrompt = () => {
    let seen = false;
    try {
      seen = localStorage.getItem('mb:accountPromptShown') === '1';
    } catch {
      /* приватный режим */
    }
    if (seen) return;
    try {
      localStorage.setItem('mb:accountPromptShown', '1');
    } catch {
      /* ничего */
    }
    const overlay = accountOverlay(`
      <div class="authSheet" role="dialog" aria-modal="true">
        <div class="authCard authCard--welcome">
          <div class="authWelcome">
            <span class="authWelcome__mark">${BRAND_MARK}</span>
            <h2>Давайте познакомимся</h2>
            <p>Аккаунт Metrobrowser ID синхронизирует закладки, пароли и настройки между устройствами. Имя и аватар — как в профиле.</p>
            <button type="button" class="primaryBtn authSubmit" data-act="register">Создать аккаунт</button>
            <button type="button" class="authWide" data-act="login">У меня уже есть аккаунт</button>
            <button type="button" class="authLink authLink--center" data-act="skip">Позже</button>
          </div>
        </div>
      </div>`);
    overlay.querySelector('[data-act="register"]')?.addEventListener('click', () => {
      overlay.remove();
      ui.showAccountAuth('register');
    });
    overlay.querySelector('[data-act="login"]')?.addEventListener('click', () => {
      overlay.remove();
      ui.showAccountAuth('login');
    });
    overlay.querySelector('[data-act="skip"]')?.addEventListener('click', () => overlay.remove());
  };

  /* Подписка на аккаунт: имя и аватар в шапке меню обновляются сразу после
     входа. Повторный вызов renderAccount безопасен. */
  const subscribe = () => {
    if (window.MBFirebase?.onAuth) window.MBFirebase.onAuth(() => ui.renderAccount());
    else setTimeout(subscribe, 250);
  };
  subscribe();
  ui.renderAccount();
})();
