/* Metrobrowser — загрузчик интерфейса.
   Части приложения подключаются по порядку: ядро (app/js/core.js),
   хранилище паролей (app/js/vault.js), слой интерфейса (app/js/ui.js),
   Metro AI (app/js/ai.js) и аккаунт (app/js/account.js).
   Так файлы остаются небольшими, а порядок выполнения предсказуемым. */

(function () {
  'use strict';

  /* ?v= — чтобы после обновления браузер не держал старые скрипты в кэше. */
  const parts = [
    './js/core.js?v=47',
    './js/vault.js?v=47',
    './js/ui.js?v=47',
    './js/ai.js?v=47',
    './js/account.js?v=47',
    './js/customize.js?v=47',
  ];

  function load(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Не удалось загрузить ${src}`));
      document.head.append(script);
    });
  }

  (async () => {
    try {
      for (const src of parts) await load(src);
    } catch (error) {
      document.body.insertAdjacentHTML(
        'afterbegin',
        '<p style="margin:0;padding:14px;background:#d8321f;color:#fff;font:14px sans-serif">' +
          'Не удалось загрузить интерфейс Metrobrowser. Откройте приложение заново.' +
          '</p>',
      );
    }
  })();
})();
