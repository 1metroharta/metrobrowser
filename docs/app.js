/* Metrobrowser — сайт: определение системы, анимации и мелкие улучшения */

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const platform = (() => {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Macintosh/i.test(ua)) return 'macos';
  return 'other';
})();

const OS_NAMES = {
  windows: 'Windows',
  android: 'Android',
  ios: 'iPhone',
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