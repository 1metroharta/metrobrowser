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

/* Офлайн-оболочка сайта: стартовая страница открывается без сети. */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
