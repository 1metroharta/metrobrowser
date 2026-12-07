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

/* Обои главной лежат рядом с ней: app/wallpapers/*.jpg. */
async function copyWallpapers(relativeDir) {
  const from = path.join(ROOT, 'app', 'wallpapers');
  const to = path.join(ROOT, relativeDir, 'wallpapers');
  await fs.mkdir(to, { recursive: true });
  const files = (await fs.readdir(from)).filter((name) => name.endsWith('.jpg'));
  for (const name of files) {
    await fs.copyFile(path.join(from, name), path.join(to, name));
  }
  console.log(`wallpapers (${files.length}) → ${relativeDir}/wallpapers`);
}

const source = await read();

/* Сайт: страница «Старт» лежит на уровень ниже, поэтому иконка на уровень выше. */
await put('docs/start/index.html', source.replace('href="./icon-192.png"', 'href="../icon-192.png"'));

/* Android: файл читается через file:///android_asset/home.html */
await put('android/app/src/main/assets/home.html', source);

/* iOS: файл кладётся в бандл как ресурс с плоским именем. */
await put('ios/Sources/Resources/home.html', source);

/* Обои — рядом с главной на всех трёх платформах. */
await copyWallpapers('docs/start');
await copyWallpapers('android/app/src/main/assets');
await copyWallpapers('ios/Sources/Resources');

/* Скрипт перевода живёт в одном месте: app/js/translate.js оборачивает его
   в window.MB_TRANSLATE_JS, а Android и iOS читают чистый текст из бандла. */
const translateSource = await fs.readFile(path.join(ROOT, 'app', 'js', 'translate.js'), 'utf8');
const match = translateSource.match(/window\.MB_TRANSLATE_JS = String\.raw`([\s\S]*?)`;/);
const translate = match ? match[1] : '';
await put('android/app/src/main/assets/translate.js', translate);
await put('ios/Sources/Resources/translate.js', translate);

/* Сейф паролей: один исходник app/js/vault.js, чтобы копия в APK не
   отставала от веб-версии (из-за этого сейф ломался после обновления). */
await put('android/app/src/main/assets/vault.js', await fs.readFile(path.join(ROOT, 'app', 'js', 'vault.js'), 'utf8'));

console.log('Готово: главная страница, сейф и скрипт перевода разложены.');
