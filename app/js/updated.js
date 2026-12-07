/* Metrobrowser — экран после обновления (B1.5.3.10).
   Показывается один раз: когда сохранённая версия отличается от текущей,
   то есть ровно после установки новой сборки. */
(function () {
  'use strict';

  const KEY = 'mb.versionSeen';
  const meta = document.querySelector('meta[name="version"]');
  const current = String(meta?.content || 'B1.5.3.10')
    .replace(/\s*beta$/i, '')
    .trim();

  const read = () => {
    try {
      return localStorage.getItem(KEY);
    } catch (error) {
      return null;
    }
  };
  const save = () => {
    try {
      localStorage.setItem(KEY, current);
    } catch (error) {
      /* приватный режим — просто не запоминаем */
    }
  };

  const TITLE = 'Обновление завершено';

  const build = () => {
    const root = document.createElement('div');
    root.className = 'updone';
    root.id = 'updatedone';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', TITLE);

    const inner = document.createElement('div');
    inner.className = 'updone__inner';

    const badge = document.createElement('p');
    badge.className = 'updone__badge';
    badge.textContent = `Metrobrowser ${current}`;

    const title = document.createElement('h1');
    title.className = 'updone__title';
    let index = 0;
    for (const char of TITLE) {
      const span = document.createElement('span');
      span.textContent = char;
      span.style.animationDelay = `${120 + index * 34}ms`;
      title.appendChild(span);
      index += 1;
    }

    const sub = document.createElement('p');
    sub.className = 'updone__sub';
    sub.textContent = 'Новые возможности уже на месте. Приятной работы!';

    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'updone__go';
    go.textContent = 'Продолжить';

    inner.append(badge, title, sub);
    root.append(inner, go);
    document.body.appendChild(root);

    const close = () => {
      root.style.transition = 'opacity 0.28s ease';
      root.style.opacity = '0';
      setTimeout(() => root.remove(), 300);
    };

    go.addEventListener('click', close);
    root.addEventListener('click', (event) => {
      if (event.target === root) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    go.focus({ preventScroll: true });
  };

  const show = () => {
    if (document.getElementById('updatedone')) return;
    build();
  };

  /* Заставка входа и экран обновления не должны накладываться друг на
     друга: сначала «Начать», потом «Обновление завершено». */
  const showAfterIntro = () => {
    const intro = document.getElementById('intro');
    if (!intro || intro.hidden) {
      show();
      return;
    }
    const timer = setInterval(() => {
      if (!document.getElementById('intro')) {
        clearInterval(timer);
        show();
      }
    }, 180);
    setTimeout(() => {
      clearInterval(timer);
      show();
    }, 12000);
  };

  const previous = read();
  save();
  if (!previous || previous === current) return;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(showAfterIntro, 420));
  } else {
    setTimeout(showAfterIntro, 420);
  }

  window.MB = window.MB || {};
  MB.showUpdated = show;
})();
