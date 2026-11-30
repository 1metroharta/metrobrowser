/* Metrobrowser — сайт: определение системы и мелкие улучшения */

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
if (jump) {
  jump.setAttribute('href', '#download');
}

document.querySelectorAll('[data-year]').forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});

/* Появление блоков при прокрутке и подчёркивание заголовков. */
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/* Тень верхней панели после прокрутки. */
const topbar = document.querySelector('.topbar');
if (topbar) {
  const paint = () => topbar.classList.toggle('is-scrolled', window.scrollY > 8);
  paint();
  window.addEventListener('scroll', paint, { passive: true });
}

/* Офлайн-оболочка сайта: главная страница открывается без сети. */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
