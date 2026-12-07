/* Metrobrowser — сайт: определение системы, анимации и мелкие улучшения */

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const platform = (() => {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Linux|X11|CrOS/i.test(ua) && !/Android/i.test(ua)) return 'linux';
  if (/Macintosh/i.test(ua)) return 'macos';
  return 'other';
})();

const OS_NAMES = {
  windows: 'Windows',
  android: 'Android',
  ios: 'iPhone',
  linux: 'Linux',
  macos: 'macOS',
  other: 'вашей системы',
};

document.querySelectorAll('[data-os-name]').forEach((node) => {
  node.textContent = OS_NAMES[platform] || OS_NAMES.other;
});

const target = document.querySelector(`.dl[data-platform="${platform}"]`);
if (target) target.classList.add('is-target');

const jump = document.querySelector('[data-os-jump]');
if (jump) jump.setAttribute('href', '#download');

document.querySelectorAll('[data-year]').forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});

/* ── Linux: выбор файла по архитектуре ───────────────────── */

const LINUX = {
  x64: 'https://github.com/1metroharta/metrobrowser/releases/download/desktop-latest/Metrobrowser-Linux-x86_64.AppImage',
  arm64: 'https://github.com/1metroharta/metrobrowser/releases/download/desktop-latest/Metrobrowser-Linux-arm64.AppImage',
};

const linuxArch = (() => {
  const ua = navigator.userAgent || '';
  if (/arm64|aarch64|armv8/i.test(ua)) return 'arm64';
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  if (/arm/i.test(platform) && !/x86|amd64/i.test(ua)) return 'arm64';
  return 'x64';
})();

const linuxButton = document.querySelector('[data-linux-download]');
if (linuxButton) {
  const target = LINUX[linuxArch];
  const other = LINUX[linuxArch === 'arm64' ? 'x64' : 'arm64'];
  linuxButton.setAttribute('href', target);
  linuxButton.textContent = `Скачать AppImage (${linuxArch === 'arm64' ? 'arm64' : 'x86_64'})`;
  const otherButton = document.querySelector('[data-linux-other]');
  if (otherButton) {
    otherButton.setAttribute('href', other);
    otherButton.textContent = linuxArch === 'arm64' ? 'Версия x86_64' : 'Версия arm64';
  }
}

const linuxCard = document.querySelector('.dl[data-platform="linux"]');
if (linuxCard && platform === 'linux') {
  const size = linuxCard.querySelector('.dl__size');
  if (size) size.textContent = `AppImage · ${linuxArch === 'arm64' ? 'arm64' : 'x86_64'} определён автоматически · версия B1.5.3.10 · без установки`;
}

/* ── iPhone: установка как приложения ────────────────────── */

const isIOS = platform === 'ios';
const isStandalone =
  navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
if (isIOS) document.body.classList.add('is-ios');

const hint = document.getElementById('iosHint');
const HINT_KEY = 'mb:ios-hint-hidden';

const showHint = () => {
  if (!hint || !isIOS || isStandalone) return;
  try {
    if (localStorage.getItem(HINT_KEY) === '1') return;
  } catch (error) {
    /* приватный режим */
  }
  hint.hidden = false;
  requestAnimationFrame(() => hint.classList.add('is-in'));
};

setTimeout(showHint, 2600);

document.querySelector('[data-ios-hint-close]')?.addEventListener('click', () => {
  hint?.classList.remove('is-in');
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch (error) {
    /* приватный режим */
  }
  setTimeout(() => {
    if (hint) hint.hidden = true;
  }, 240);
});

document.querySelectorAll('[data-ios-install], [data-ios-share]').forEach((button) => {
  button.addEventListener('click', (event) => {
    if (!isIOS) return;
    event.preventDefault();
    hint?.classList.remove('is-in');
    if (hint) hint.hidden = false;
    requestAnimationFrame(() => hint?.classList.add('is-in', 'is-pointing'));
    document.getElementById('ios-free')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => hint?.classList.remove('is-pointing'), 4200);
  });
});

/* ── Полоса прокрутки ────────────────────────────────────── */

const bar = document.getElementById('scrollbarTop');
if (bar) {
  const paint = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = `${max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0}%`;
  };
  paint();
  window.addEventListener('scroll', paint, { passive: true });
  window.addEventListener('resize', paint);
}

/* ── Появление блоков при прокрутке ──────────────────────── */

if (!reduce && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );

  const items = Array.from(document.querySelectorAll('.reveal'));
  items.forEach((node, index) => {
    node.style.transitionDelay = `${Math.min((index % 4) * 70, 210)}ms`;
    observer.observe(node);
  });
} else {
  document.querySelectorAll('.reveal').forEach((node) => node.classList.add('is-in'));
}

/* ── Счётчики ────────────────────────────────────────────── */

const counters = Array.from(document.querySelectorAll('[data-count]'));

const runCounter = (node) => {
  const goal = Number(node.dataset.count) || 0;
  if (!goal) {
    node.textContent = '0';
    return;
  }
  if (reduce) {
    node.textContent = String(goal);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / 900);
    const eased = 1 - Math.pow(1 - progress, 3);
    node.textContent = String(Math.round(goal * eased));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

if ('IntersectionObserver' in window) {
  const counterObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        runCounter(entry.target);
        counterObserver.unobserve(entry.target);
      }
    },
    { threshold: 0.4 },
  );
  counters.forEach((node) => counterObserver.observe(node));
} else {
  counters.forEach(runCounter);
}

/* ── Печатающаяся строка ─────────────────────────────────── */

const typeNode = document.getElementById('typeLine');
const PHRASES = [
  '25 фотообоев · жидкое стекло · вкладки-папки',
  'тема подстраивается под обои',
  'меню на весь экран · загрузки с прогрессом',
  'перевод только там, где он нужен',
];

const typeLoop = () => {
  if (!typeNode || reduce) return;
  let phrase = 0;
  let index = 0;
  let erase = false;

  const tick = () => {
    const text = PHRASES[phrase];
    if (!erase) {
      index += 1;
      typeNode.textContent = text.slice(0, index);
      if (index >= text.length) {
        erase = true;
        setTimeout(tick, 2200);
        return;
      }
      setTimeout(tick, 42);
    } else {
      index -= 1;
      typeNode.textContent = text.slice(0, index);
      if (index <= 0) {
        erase = false;
        phrase = (phrase + 1) % PHRASES.length;
        setTimeout(tick, 380);
        return;
      }
      setTimeout(tick, 22);
    }
  };

  setTimeout(tick, 900);
};

typeLoop();

/* ── Демонстрация поиска в макете ────────────────────────── */

const mock = document.getElementById('mock');
const mockTyping = document.getElementById('mockTyping');
const mockQuery = document.getElementById('mockQuery');
const mockResults = Array.from(document.querySelectorAll('.mock__result'));
const QUERIES = ['маршрут метро', 'погода на завтра', 'расписание электричек', 'кофе рядом'];

if (mockTyping && !reduce) {
  let queryIndex = 0;
  let charIndex = 0;

  const typeQuery = () => {
    const query = QUERIES[queryIndex];
    charIndex += 1;
    mockTyping.textContent = query.slice(0, charIndex);
    if (charIndex < query.length) {
      setTimeout(typeQuery, 70);
      return;
    }
    mockResults.forEach((node, index) => {
      node.classList.remove('is-live');
      void node.offsetWidth;
      setTimeout(() => node.classList.add('is-live'), index * 110);
    });
    timestamp = Date.now();
    setTimeout(() => {
      charIndex = 0;
      queryIndex = (queryIndex + 1) % QUERIES.length;
      mockTyping.textContent = '';
      setTimeout(typeQuery, 420);
    }, 2600);
  };

  let timestamp = 0;
  setTimeout(typeQuery, 1400);
}

if (mockQuery && !reduce) {
  let alternate = false;
  setInterval(() => {
    alternate = !alternate;
    mockQuery.textContent = alternate ? 'что нового?' : 'куда едем?';
  }, 4200);
}

/* ── Параллакс макета и наклон карточек ──────────────────── */

if (!reduce) {
  if (mock && window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (event) => {
      const x = (event.clientX / window.innerWidth - 0.5) * 2;
      const y = (event.clientY / window.innerHeight - 0.5) * 2;
      mock.style.transform = `rotate(-0.6deg) translate3d(${x * -8}px, ${y * -8}px, 0) rotateY(${x * 2.2}deg) rotateX(${y * -2}deg)`;
    });
  }

  document.querySelectorAll('.tilt').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      if (!window.matchMedia('(pointer: fine)').matches) return;
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.transform = `perspective(800px) rotateX(${y * -4}deg) rotateY(${x * 5}deg) translateY(-2px)`;
    });
    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });
}

/* ── Живой фон героя ─────────────────────────────────────── */

const hero = document.querySelector('.hero');
const heroMedia = document.querySelector('.hero__media');
if (hero && heroMedia && !reduce && window.matchMedia('(pointer: fine)').matches) {
  hero.addEventListener('pointermove', (event) => {
    const box = hero.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    heroMedia.style.transform = `translate3d(${x * -14}px, ${y * -10}px, 0) scale(1.03)`;
  });
  hero.addEventListener('pointerleave', () => {
    heroMedia.style.transform = '';
  });
}

/* ── Верхняя панель после прокрутки ──────────────────────── */

const topbar = document.querySelector('.topbar');
if (topbar) {
  const paint = () => topbar.classList.toggle('is-scrolled', window.scrollY > 8);
  paint();
  window.addEventListener('scroll', paint, { passive: true });
}

/* ── Офлайн-оболочка сайта ───────────────────────────────── */

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
/* ── Служебный доступ (только владелец) ─────────────────────
   Пароль нигде не хранится: на странице лежит лишь SHA-256 от
   «соль + пароль». Из F12 его нельзя прочитать или расшифровать. */

const ADMIN_SALT = 'mbAdmin#v1:';
const ADMIN_HASH = 'b7d94f2d3b85cdad1df1f9eebe731ca73c7514bff74491167be8ba0043e84169';
const ADMIN_KEY = 'mb.admin.unlocked';

const adminDialog = document.getElementById('adminDialog');
const adminTrigger = document.getElementById('adminTrigger');
const adminForm = document.getElementById('adminForm');
const adminPass = document.getElementById('adminPass');
const adminNote = document.getElementById('adminNote');
const adminPanel = document.getElementById('adminPanel');

async function sha256(text) {
  if (!window.crypto?.subtle) return null;
  const data = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function showAdminPanel(unlocked) {
  if (!adminDialog) return;
  adminForm.hidden = unlocked;
  adminPanel.hidden = !unlocked;
  adminNote.textContent = 'Неверный пароль';
  adminNote.classList.remove('is-error');
  if (!adminDialog.open) adminDialog.showModal();
  if (unlocked) adminPanel.querySelector('a')?.focus();
  else setTimeout(() => adminPass?.focus(), 60);
}

if (adminTrigger) {
  let taps = 0;
  let resetTimer = 0;
  adminTrigger.addEventListener('click', (event) => {
    event.preventDefault();
    taps += 1;
    adminTrigger.classList.remove('is-tapped');
    void adminTrigger.offsetWidth;
    adminTrigger.classList.add('is-tapped');
    adminTrigger.setAttribute('aria-label', `Служебный доступ: ${taps} из 10`);
    clearTimeout(resetTimer);
    /* Пауза длиннее, чем раньше: на телефоне десять быстрых тапов
       физически не уложить в 1,4 секунды. */
    resetTimer = setTimeout(() => {
      taps = 0;
      adminTrigger.setAttribute('aria-label', 'Служебный доступ');
    }, 3000);
    if (taps >= 10) {
      taps = 0;
      adminTrigger.setAttribute('aria-label', 'Служебный доступ');
      syncAdminSession();
      showAdminPanel(sessionStorage.getItem(ADMIN_KEY) === '1');
    }
  });
}


function syncAdminSession() {
  if (!adminForm || !adminPanel) return;
  const unlocked = sessionStorage.getItem(ADMIN_KEY) === '1';
  adminForm.hidden = unlocked;
  adminPanel.hidden = !unlocked;
}

adminDialog?.addEventListener('click', (event) => {
  if (event.target === adminDialog || event.target.closest('[data-admin-close]')) {
    adminDialog.close();
  }
  if (event.target.closest('[data-admin-out]')) {
    sessionStorage.removeItem(ADMIN_KEY);
    adminDialog.close();
  }
});

adminForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = adminPass.value;
  const hash = await sha256(ADMIN_SALT + value);
  if (hash && hash === ADMIN_HASH) {
    sessionStorage.setItem(ADMIN_KEY, '1');
    adminPass.value = '';
    showAdminPanel(true);
  } else {
    adminNote.textContent = hash ? 'Неверный пароль' : 'Нужен защищённый протокол (https)';
    adminNote.classList.add('is-error');
    adminForm.classList.remove('is-shake');
    void adminForm.offsetWidth;
    adminForm.classList.add('is-shake');
    adminPass.select();
    if (navigator.vibrate) navigator.vibrate(30);
  }
});
