/* Metrobrowser — раскладка главной страницы.
   Источник один: app/home.html. Скрипт копирует его туда, где он нужен:
   docs/start/ (сайт), android/ (asset) и ios/ (ресурс бандла).

   Запуск: npm run sync-home */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const read = () => fs.readFile(path.join(ROOT, 'app', 'home.html'), 'utf8');

async function put(relative, content) {
  const target = path.join(ROOT, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content);
  console.log(`home → ${relative}`);
}

const source = await read();

/* Сайт: страница «Старт» лежит на уровень ниже, поэтому иконка на уровень выше. */
await put('docs/start/index.html', source.replace('href="./icon-192.png"', 'href="../icon-192.png"'));

/* Android: файл читается через file:///android_asset/home.html */
await put('android/app/src/main/assets/home.html', source);

/* iOS: файл кладётся в бандл как ресурс с плоским именем. */
await put('ios/Sources/Resources/home.html', source);

/* Скрипт перевода живёт в одном месте: app/js/translate.js оборачивает его
   в window.MB_TRANSLATE_JS, а Android и iOS читают чистый текст из бандла. */
const translateSource = await fs.readFile(path.join(ROOT, 'app', 'js', 'translate.js'), 'utf8');
const marker = 'String.raw`';
const from = translateSource.indexOf(marker) + marker.length;
const to = translateSource.lastIndexOf('`;');
const translate = translateSource.slice(from, to);
await put('android/app/src/main/assets/translate.js', translate);
await put('ios/Sources/Resources/translate.js', translate);

console.log('Готово: главная страница и скрипт перевода разложены.');
