/* Установка приложения (PWA) и баннер раз в 15 заходов */

import { el, store } from './state.js';
import { toast } from './share.js';

let deferred = null;
const VISIT_KEY = 'visits';

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    navigator.standalone === true
  );
}

export function installed() {
  return isStandalone() || store.get('installed', false) === true;
}

function showBanner() {
  if (!el.install || installed() || !deferred) return;
  el.install.classList.add('is-shown');
  el.install.hidden = false;
}

export function initPwa() {
  if ('serviceWorker' in navigator) {
    // Страница уже под управлением старого воркера → новая версия должна
    // подхватиться сама, без «обновите два раза вручную».
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          registration.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') registration.update().catch(() => {});
          });
        })
        .catch(() => {});
    });
  }

  const visits = Number(store.get(VISIT_KEY, 0)) + 1;
  store.set(VISIT_KEY, visits);

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    if (visits % 15 === 0) showBanner();
  });

  window.addEventListener('appinstalled', () => {
    store.set('installed', true);
    if (el.install) el.install.hidden = true;
    toast('MetroSearch установлен');
  });

  el.install?.addEventListener('click', async (event) => {
    if (event.target.closest('[data-install-close]')) {
      el.install.classList.remove('is-shown');
      setTimeout(() => {
        if (el.install) el.install.hidden = true;
      }, 400);
      return;
    }
    if (!event.target.closest('[data-install-go]') || !deferred) return;
    deferred.prompt();
    try {
      const choice = await deferred.userChoice;
      if (choice?.outcome === 'accepted') store.set('installed', true);
    } catch {
      /* отменили */
    }
    deferred = null;
    el.install.classList.remove('is-shown');
  });

  if (isStandalone()) store.set('installed', true);
}
