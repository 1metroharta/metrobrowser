# Metrobrowser

Браузер проекта Metro. Основная поисковая система — **[MetroSearch](https://1metroharta.github.io/metrosearch/)**:
запрос из адресной строки сразу уходит в него, без промежуточных редиректов и баннеров.

**Сайт проекта:** https://1metroharta.github.io/metrobrowser/
**Сборки:** https://github.com/1metroharta/metrobrowser/releases

## Что уже есть

| Платформа | Формат | Где взять |
| --- | --- | --- |
| Windows 10/11 | `.exe` (установщик и портативная версия) | [Releases → desktop-v1.0.0](https://github.com/1metroharta/metrobrowser/releases/download/desktop-v1.0.0/Metrobrowser-Setup-1.1.0.exe) |
| Android 8.0+ | `.apk` | [Releases → android-v1.0.0](https://github.com/1metroharta/metrobrowser/releases/download/android-v1.0.0/metrobrowser.apk) |
| iPhone / iPad | `.ipa` без подписи + PWA | [Releases → ios-v1.0.0](https://github.com/1metroharta/metrobrowser/releases/download/ios-v1.0.0/metrobrowser.ipa) |

## Что нового в 1.1

- **Своя главная страница.** Вместо страницы «Старт» — встроенная главная: поиск MetroSearch,
  закреплённые страницы (добавить, изменить, открепить, переставить) и любые обои —
  заготовленные градиенты, картинка по ссылке или своё фото с устройства.
  Всё хранится в Local Storage, поэтому главная открывается без интернета.
  В адресной строке она называется просто «Главная страница».
- **Вкладки-карточки.** Полноэкранный экран вкладок: вытянутые карточки с адресом,
  предпросмотром и меню «три точки» — дублировать, обновить, в закладки, копировать адрес,
  закрыть другие, закрыть.
- **Меню из угла.** Меню «три точки» раскрывается из правого нижнего угла в левый верхний,
  внутри — история, закладки, загрузки, настройки и «О браузере» на одном экране.
  Закрывается свайпом вниз или клавишей Esc.
- **Телефонная панель сверху.** На узких экранах вместо названия вкладки — только её иконка
  и число вкладок; потяните иконку вниз, чтобы закрыть вкладку.
- **Сайт.** Больше анимаций: подчёркивания заголовков и ссылок, появление блоков при прокрутке,
  блик на кнопках.

Возможности: вкладки с восстановлением сессии, адресная строка с подсказками из истории и
закладок, поиск MetroSearch по умолчанию (и сменные движки), панель закладок, история,
загрузки, поиск по странице, масштаб, светлая/тёмная тема, контекстное меню браузера,
горячие клавиши, отсутствие аккаунтов и телеметрии.

## Структура

```
app/        интерфейс браузера (вкладки, меню, адресная строка) и home.html
desktop/    оболочка Electron: окно, загрузки, контекстное меню, горячие клавиши
android/    приложение Android на Kotlin + системный WebView (home.html в assets)
ios/        приложение iOS на Swift + WKWebView (home.html в бандле)
docs/       сайт для GitHub Pages и страница «Старт»
tools/      сервер, генератор иконок и sync-home.mjs (раскладка главной страницы)
build/      иконка приложения для electron-builder
```

## Windows (Electron)

```bash
npm install
npm start        # запуск из исходников
npm run dist     # dist/Metrobrowser-Setup-*.exe и Metrobrowser-Portable-*.exe
```

## Android

Нужны JDK 17 и Android SDK.

```bash
cd android
gradle assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

Release-сборка подписывается отладочным ключом — этого достаточно для установки из файла.
`minSdk 26`, `targetSdk 34`, без сторонних зависимостей.

## iOS

Нужен macOS с Xcode и [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```bash
cd ios
xcodegen generate
xcodebuild -project Metrobrowser.xcodeproj -scheme Metrobrowser \
  -sdk iphoneos -configuration Release CODE_SIGNING_ALLOWED=NO
```

### Как поставить на iPhone бесплатно

1. **PWA, без ПК и без аккаунта:** открыть сайт проекта в Safari → «Поделиться» →
   «На экран „Домой“». Стартовая страница и MetroSearch работают как приложение, офлайн-оболочка
   кэшируется service worker-ом.
2. **Sideloadly / AltStore с обычным Apple ID:** подписывают `metrobrowser.ipa` и устанавливают
   на телефон. Бесплатный сертификат действует 7 дней, потом подпись обновляется.
3. **Xcode на Mac:** открыть проект, выбрать свою команду — приложение живёт 7 дней;
   платный аккаунт разработчика снимает ограничение.

## Главная страница

Главная страница — один файл `app/home.html`: разметка, стили и скрипт внутри, без сети.
Его копии лежат в `docs/start/index.html`, `android/app/src/main/assets/home.html`
и `ios/Sources/Resources/home.html`. После правки источника разложите копии:

```bash
npm run sync-home
```

Обои, закреплённые страницы и недавние хранятся в Local Storage, поэтому настройки
переживают перезапуск и доступны без интернета.

## Сайт

```bash
npm run site     # http://127.0.0.1:4173 — статический просмотр docs/
```

GitHub Pages публикуется workflow-файлом `.github/workflows/pages.yml` из папки `docs/`.

## Сборки в GitHub Actions

| Workflow | Что делает |
| --- | --- |
| `windows.yml` | собирает `.exe` на `windows-latest`, кладёт в релиз `desktop-v1.0.0` |
| `android.yml` | собирает `.apk` на `ubuntu-latest`, кладёт в релиз `android-v1.0.0` |
| `ios.yml` | собирает `.ipa` на `macos-latest`, кладёт в релиз `ios-v1.0.0` |
| `pages.yml` | публикует сайт из `docs/` |

Публичный репозиторий — бесплатные минуты Actions, поэтому сборки под все три платформы
делаются без локальных инструментов и без аккаунта разработчика.

## Лицензия

MIT.
