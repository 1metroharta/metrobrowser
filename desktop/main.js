/* Metrobrowser — главный процесс Electron.
   Окно с интерфейсом браузера, загрузки, горячие клавиши и контекстное меню. */

const { app, BrowserWindow, Menu, ipcMain, net, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_DIR = path.join(__dirname, '..', 'app');
const isDev = !app.isPackaged;

let mainWindow = null;

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 820,
    minHeight: 520,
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
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) send('mb:open-tab', url);
    return { action: 'deny' };
  });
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

function shortcutsFor(contents, isChrome) {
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
    shortcutsFor(contents, false);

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
          { label: 'Копировать адрес ссылки', click: () => contents.copyLinkAt?.(params.x, params.y) ?? require('electron').clipboard.writeText(params.linkURL) },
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
      Menu.buildFromTemplate(items).popup({ window: mainWindow });
    });
  } else {
    shortcutsFor(contents, true);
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
      }
      send('mb:download', { ...payload });
    });

    item.once('done', (_e, state) => {
      payload.state = state === 'completed' ? 'done' : 'interrupted';
      payload.percent = 1;
      payload.path = item.getSavePath();
      send('mb:download', { ...payload });
    });
  });
}

/* IPC из интерфейса */

ipcMain.on('mb:open-external', (_e, url) => {
  if (typeof url === 'string' && /^https?:/i.test(url)) shell.openExternal(url);
});

/* Обновление на Windows: скачиваем установщик и запускаем его. */
ipcMain.handle('mb:install-update', async (_event, url) => {
  const allowed = typeof url === 'string'
    && /^https:\/\/(github\.com\/1metroharta\/|objects\.githubusercontent\.com\/)/i.test(url);
  if (!allowed) return { ok: false, error: 'bad-url' };
  const target = path.join(app.getPath('temp'), 'Metrobrowser-Setup.exe');
  try {
    const response = await net.fetch(url, { redirect: 'follow' });
    if (!response.ok) return { ok: false, error: `http ${response.status}` };
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    await shell.openPath(target);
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

  app.whenReady().then(() => {
    wireSession();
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
