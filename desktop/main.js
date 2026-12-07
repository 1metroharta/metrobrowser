/* Metrobrowser — главный процесс Electron.
   Окно с интерфейсом браузера, загрузки, горячие клавиши и контекстное меню. */

const { app, BrowserWindow, Menu, clipboard, ipcMain, net, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const extensions = require('./extensions');

/* Запас памяти для интерфейса: много вкладок не должны валить процесс. */
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=2048');

const APP_DIR = path.join(__dirname, '..', 'app');
const isDev = !app.isPackaged;
const MIN_WIDTH = 820;
const MIN_HEIGHT = 520;

let mainWindow = null;
let incognitoWindow = null;

function send(channel, payload) {
  const target = BrowserWindow.getFocusedWindow() || mainWindow || incognitoWindow;
  if (target && !target.isDestroyed()) target.webContents.send(channel, payload);
}

/* Размер и положение окна запоминаются между запусками. */
const windowStateFile = () => path.join(app.getPath('userData'), 'window.json');

function readWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
    if (!state || !Number.isFinite(state.width) || !Number.isFinite(state.height)) return {};
    return {
      width: Math.max(MIN_WIDTH, Math.round(state.width)),
      height: Math.max(MIN_HEIGHT, Math.round(state.height)),
      x: Number.isFinite(state.x) ? Math.round(state.x) : undefined,
      y: Number.isFinite(state.y) ? Math.round(state.y) : undefined,
      maximized: state.maximized === true,
    };
  } catch {
    return {};
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const bounds = win.isMaximized() || win.isFullScreen() ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(
      windowStateFile(),
      JSON.stringify({ ...bounds, maximized: win.isMaximized() }),
    );
  } catch {
    /* нет доступа к профилю — не критично */
  }
}

/* Окно не должно открываться за пределами экрана (например, после смены монитора). */
function visiblePosition(state) {
  if (!Number.isFinite(state.x) || !Number.isFinite(state.y)) return {};
  const area = screen.getDisplayMatching({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
  }).workArea;
  const inside =
    state.x + state.width > area.x + 80 &&
    state.x < area.x + area.width - 80 &&
    state.y + 40 > area.y &&
    state.y < area.y + area.height - 40;
  return inside ? { x: state.x, y: state.y } : {};
}

function createWindow() {
  const state = readWindowState();
  mainWindow = new BrowserWindow({
    width: state.width || 1280,
    height: state.height || 860,
    ...visiblePosition(state),
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    backgroundColor: '#f6f4ee',
    title: 'Metrobrowser',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
      spellcheck: false,
    },
  });

  mainWindow.loadFile(path.join(APP_DIR, 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (state.maximized) mainWindow.maximize();
    mainWindow.show();
  });
  mainWindow.on('close', () => saveWindowState(mainWindow));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  /* Если упал сам интерфейс браузера — возвращаем окно к жизни,
     а не оставляем белый экран. Вкладки восстанавливаются из сессии. */
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details && details.reason === 'clean-exit') return;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
    }, 500);
  });

  /* Зависание интерфейса: предупреждаем и даём шанс восстановиться. */
  mainWindow.on('unresponsive', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.forcefullyCrashRenderer();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) send('mb:open-tab', url);
    return { action: 'deny' };
  });
}

function createIncognitoWindow() {
  if (incognitoWindow && !incognitoWindow.isDestroyed()) {
    if (incognitoWindow.isMinimized()) incognitoWindow.restore();
    incognitoWindow.focus();
    return;
  }
  incognitoWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    backgroundColor: '#f6f4ee',
    title: 'Metrobrowser — InPrivate',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
      spellcheck: false,
    },
  });
  incognitoWindow.loadFile(path.join(APP_DIR, 'index.html'), { query: { incognito: '1' } });
  incognitoWindow.once('ready-to-show', () => incognitoWindow.show());
  incognitoWindow.on('closed', () => { incognitoWindow = null; });
}

/* Клавиши, которые должны работать, когда фокус внутри страницы:
   события дочерних webContents не доходят до интерфейса браузера. */
const SHORTCUT_KEYS = {
  t: { key: 't', ctrlKey: true },
  w: { key: 'w', ctrlKey: true },
  l: { key: 'l', ctrlKey: true },
  r: { key: 'r', ctrlKey: true },
  f: { key: 'f', ctrlKey: true },
  d: { key: 'd', ctrlKey: true },
  h: { key: 'h', ctrlKey: true },
  b: { key: 'b', ctrlKey: true },
  j: { key: 'j', ctrlKey: true },
  '+': { key: '+', ctrlKey: true },
  '=': { key: '=', ctrlKey: true },
  '-': { key: '-', ctrlKey: true },
  '0': { key: '0', ctrlKey: true },
};

function shortcutsFor(contents) {
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const accel = input.control || input.meta;

    if (accel && SHORTCUT_KEYS[input.key.toLowerCase()]) {
      const payload = { ...SHORTCUT_KEYS[input.key.toLowerCase()], altKey: input.alt, shiftKey: input.shift };
      event.preventDefault();
      send('mb:shortcut', payload);
      return;
    }
    if (input.alt && (input.key === 'ArrowLeft' || input.key === 'ArrowRight')) {
      event.preventDefault();
      send('mb:shortcut', { key: input.key, altKey: true });
      return;
    }
    if (input.key === 'F5') {
      event.preventDefault();
      send('mb:shortcut', { key: 'F5' });
      return;
    }
    if (input.key === 'F12' && isDev) {
      contents.toggleDevTools();
    }
  });
}

app.on('web-contents-created', (_event, contents) => {
  const type = contents.getType();

  if (type === 'webview') {
    shortcutsFor(contents);

    /* Процесс страницы может упасть (нехватка памяти, тяжёлый сайт).
       Перезагружаем только эту вкладку — окно и остальные вкладки живы. */
    contents.on('render-process-gone', (_event, details) => {
      if (details && details.reason === 'clean-exit') return;
      const url = contents.getURL();
      send('mb:webview-crashed', { url });
      if (!url || url === 'about:blank') return;
      /* Не больше трёх перезапусков на вкладку: иначе тяжёлый сайт
         бесконечно роняет процесс и браузер выглядит зависшим. */
      contents.__mbCrashes = Number(contents.__mbCrashes || 0) + 1;
      if (contents.__mbCrashes > 3) return;
      const delay = 600 * contents.__mbCrashes;
      setTimeout(() => {
        if (contents.isDestroyed()) return;
        contents.loadURL(url).catch(() => {});
      }, delay);
    });

    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) send('mb:open-tab', url);
      else if (/^(mailto|tel):/i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });

    contents.on('will-navigate', (event, url) => {
      if (!/^(https?|file|about|data|blob):/i.test(url)) {
        event.preventDefault();
        shell.openExternal(url);
      }
    });

    contents.on('enter-html-full-screen', () => mainWindow?.setFullScreen(true));
    contents.on('leave-html-full-screen', () => mainWindow?.setFullScreen(false));

    contents.on('context-menu', (_e, params) => {
      const items = [];
      if (params.linkURL) {
        items.push(
          { label: 'Открыть ссылку в новой вкладке', click: () => send('mb:open-tab', params.linkURL) },
          { label: 'Копировать адрес ссылки', click: () => clipboard.writeText(params.linkURL) },
          { type: 'separator' },
        );
      }
      if (params.selectionText) {
        const query = encodeURIComponent(params.selectionText.slice(0, 200));
        items.push(
          { label: 'Копировать', role: 'copy' },
          {
            label: 'Найти в MetroSearch',
            click: () => send('mb:open-tab', `https://1metroharta.github.io/metrosearch/?q=${query}`),
          },
          { type: 'separator' },
        );
      }
      if (params.isEditable) {
        items.push({ label: 'Вставить', role: 'paste' }, { label: 'Выделить всё', role: 'selectAll' }, { type: 'separator' });
      }
      items.push(
        { label: 'Назад', enabled: contents.canGoBack(), click: () => contents.goBack() },
        { label: 'Вперёд', enabled: contents.canGoForward(), click: () => contents.goForward() },
        { label: 'Обновить', click: () => contents.reload() },
        { type: 'separator' },
        { label: 'Сохранить страницу…', click: () => contents.downloadURL(contents.getURL()) },
        { label: 'Печать…', click: () => contents.print({}) },
        { label: 'Показать код страницы', click: () => send('mb:open-tab', `view-source:${contents.getURL()}`) },
      );
      Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(contents) || mainWindow });
    });
  } else {
    shortcutsFor(contents);
  }
});

/* Разрешения для сайтов: без камеры и микрофона по умолчанию. */
const ALLOWED = new Set([
  'clipboard-sanitized-write',
  'fullscreen',
  'notifications',
  'pointerLock',
  'idle-detection',
]);

function wireSession() {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(ALLOWED.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED.has(permission));

  ses.on('will-download', (_event, item) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      id,
      name: item.getFilename(),
      url: item.getURL(),
      path: '',
      state: 'progress',
      percent: 0,
    };
    send('mb:download', payload);

    item.on('updated', (_e, state) => {
      if (state === 'progressing') {
        const total = item.getTotalBytes();
        payload.percent = total > 0 ? item.getReceivedBytes() / total : 0;
        payload.state = 'progress';
      } else {
        payload.state = 'interrupted';
        payload.percent = 0;
      }
      send('mb:download', { ...payload });
    });

    item.once('done', (_e, state) => {
      payload.state = state === 'completed' ? 'done' : 'interrupted';
      if (payload.state === 'done') payload.percent = 1;
      payload.path = item.getSavePath();
      send('mb:download', { ...payload });
    });
  });
}

/* IPC из интерфейса */

ipcMain.on('mb:open-external', (_e, url) => {
  if (typeof url === 'string' && /^https?:/i.test(url)) shell.openExternal(url);
});

ipcMain.on('mb:open-incognito', () => createIncognitoWindow());

/* Расширения Chrome */
ipcMain.handle('mb:extensions-list', () => extensions.list());
ipcMain.handle('mb:extensions-install-url', (_event, url) => extensions.installFromUrl(url));
ipcMain.handle('mb:extensions-install-file', () => extensions.installFromFileDialog());
ipcMain.handle('mb:extensions-toggle', (_event, id, enabled) => extensions.toggle(String(id || ''), Boolean(enabled)));
ipcMain.handle('mb:extensions-remove', (_event, id) => extensions.remove(String(id || '')));

/* Обновление на Windows: скачиваем установщик и запускаем его. */
ipcMain.handle('mb:install-update', async (_event, url) => {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported-platform' };
  const allowed = typeof url === 'string'
    && /^https:\/\/github\.com\/1metroharta\/metrobrowser\/releases\//i.test(url)
    && /\.(exe|msi)(\?.*)?$/i.test(url);
  if (!allowed) return { ok: false, error: 'bad-url' };
  const target = path.join(app.getPath('temp'), `Metrobrowser-Setup-${Date.now()}.exe`);
  try {
    const response = await net.fetch(url, { redirect: 'follow' });
    if (!response.ok) return { ok: false, error: `http ${response.status}` };
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length < 1024 * 1024) return { ok: false, error: 'short-file' };
    fs.writeFileSync(target, data);
    const failure = await shell.openPath(target);
    if (failure) return { ok: false, error: failure };
    setTimeout(() => app.quit(), 1500);
    return { ok: true, file: target };
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  }
});

ipcMain.on('mb:open-downloads', () => {
  shell.openPath(app.getPath('downloads'));
});

ipcMain.handle('mb:info', () => ({
  platform: process.platform,
  arch: process.arch,
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  downloads: app.getPath('downloads'),
}));

/* Жизненный цикл */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    wireSession();
    try { await extensions.init(); } catch { /* расширения не должны мешать запуску */ }
    Menu.setApplicationMenu(null);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
