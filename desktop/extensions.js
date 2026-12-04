/* Metrobrowser — расширения Chrome.
   Установка из Chrome Web Store (.crx) или локального файла, включение,
   выключение и удаление. Расширения загружаются в сессию Electron. */

const { app, dialog, net, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');

const storeDir = () => path.join(app.getPath('userData'), 'extensions');
const stateFile = () => path.join(app.getPath('userData'), 'extensions.json');

function readState() {
  try {
    const data = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    return data && typeof data.items === 'object' ? data : { items: {} };
  } catch {
    return { items: {} };
  }
}

function writeState(state) {
  try {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(state, null, 2));
  } catch {
    /* профиль может быть только для чтения */
  }
}

function ensureStore() {
  fs.mkdirSync(storeDir(), { recursive: true });
}

function findManifestDir(dir, depth = 0) {
  if (!dir || depth > 3) return null;
  if (fs.existsSync(path.join(dir, 'manifest.json'))) return dir;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('__MACOSX')) continue;
    const found = findManifestDir(path.join(dir, entry.name), depth + 1);
    if (found) return found;
  }
  return null;
}

function readManifest(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  } catch {
    return null;
  }
}

function cleanName(manifest, fallback) {
  if (!manifest) return fallback || 'Расширение';
  const name = manifest.name || fallback || 'Расширение';
  const localized = manifest.__MSG_name || name;
  return String(localized).replace(/^__MSG_([^_]+)__$/i, '$1');
}

function publicItem(item) {
  const manifest = readManifest(item.dir);
  return {
    id: item.id,
    name: item.name || cleanName(manifest, item.id),
    version: item.version || (manifest && manifest.version) || '—',
    description: item.description || (manifest && manifest.description) || '',
    enabled: item.enabled !== false,
    dir: item.dir,
    loaded: Boolean(item.loaded),
  };
}

async function init() {
  ensureStore();
  const state = readState();
  const loaded = new Set((session.defaultSession.getAllExtensions() || []).map((ext) => ext.id));
  for (const item of Object.values(state.items)) {
    if (!item || item.enabled === false || !item.dir || !fs.existsSync(item.dir)) continue;
    if (loaded.has(item.id)) {
      item.loaded = true;
      continue;
    }
    try {
      const ext = await session.defaultSession.loadExtension(item.dir, { allowFileAccess: true });
      item.id = ext.id;
      item.name = ext.name || item.name;
      item.version = ext.version || item.version;
      item.loaded = true;
    } catch (error) {
      item.loaded = false;
      item.error = String(error && error.message ? error.message : error);
    }
  }
  writeState(state);
}

async function list() {
  const state = readState();
  const loaded = new Set((session.defaultSession.getAllExtensions() || []).map((ext) => ext.id));
  const items = Object.values(state.items)
    .filter((item) => item && item.dir && fs.existsSync(item.dir))
    .map((item) => publicItem({ ...item, loaded: loaded.has(item.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return { ok: true, items, supported: true };
}

function parseCrx(buffer) {
  if (!buffer || buffer.length < 16 || buffer.toString('utf8', 0, 4) !== 'Cr24') {
    return null;
  }
  const version = buffer.readUInt32LE(4);
  let offset;
  if (version === 3) {
    const headerLength = buffer.readUInt32LE(8);
    offset = 12 + headerLength;
  } else if (version === 2) {
    const pubKeyLength = buffer.readUInt32LE(8);
    const signatureLength = buffer.readUInt32LE(12);
    offset = 16 + pubKeyLength + signatureLength;
  } else {
    return null;
  }
  if (offset <= 0 || offset >= buffer.length) return null;
  return buffer.subarray(offset);
}

async function installBuffer(buffer, origin) {
  ensureStore();
  const zipData = parseCrx(buffer);
  if (!zipData) return { ok: false, error: 'Это не файл расширения Chrome (.crx).' };

  const tempDir = path.join(storeDir(), `.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  try {
    fs.mkdirSync(tempDir, { recursive: true });
    const zip = new AdmZip(zipData);
    zip.extractAllTo(tempDir, true);
    const dir = findManifestDir(tempDir);
    if (!dir) return { ok: false, error: 'Внутри файла нет manifest.json.' };
    const manifest = readManifest(dir);
    if (!manifest) return { ok: false, error: 'manifest.json повреждён.' };
    if (Number(manifest.manifest_version) < 2) {
      return { ok: false, error: 'Неподдерживаемая версия manifest.' };
    }

    const ext = await session.defaultSession.loadExtension(dir, { allowFileAccess: true });
    const state = readState();
    state.items[ext.id] = {
      id: ext.id,
      name: ext.name || cleanName(manifest, ext.id),
      version: ext.version || manifest.version,
      description: manifest.description || '',
      dir,
      enabled: true,
      origin: origin || 'crx',
      installedAt: Date.now(),
    };
    writeState(state);
    return { ok: true, item: publicItem({ ...state.items[ext.id], loaded: true }) };
  } catch (error) {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* не критично */
    }
    const message = String(error && error.message ? error.message : error);
    return { ok: false, error: message.includes('already loaded') ? 'Расширение уже установлено.' : message };
  }
}

function extensionIdFrom(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const direct = text.match(/^[a-p]{32}$/);
  if (direct) return direct[0];
  try {
    const url = new URL(text);
    const fromQuery = url.searchParams.get('id');
    if (fromQuery && /^[a-p]{32}$/.test(fromQuery)) return fromQuery;
  } catch {
    /* не URL */
  }
  const found = text.match(/[a-p]{32}/);
  return found ? found[0] : '';
}

async function installFromUrl(value) {
  const id = extensionIdFrom(value);
  if (!id) {
    return { ok: false, error: 'Вставьте ссылку на расширение Chrome Web Store или его ID (32 символа).' };
  }
  const url = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=130.0&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
  try {
    const response = await net.fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        Accept: 'application/x-chrome-extension,*/*',
      },
    });
    if (!response.ok) return { ok: false, error: `Chrome Web Store ответил ${response.status}.` };
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length < 64) return { ok: false, error: 'Chrome Web Store вернул пустой файл.' };
    return await installBuffer(data, `store:${id}`);
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  }
}

async function installFromFileDialog() {
  const choice = await dialog.showOpenDialog({
    title: 'Установить расширение Chrome',
    filters: [{ name: 'Расширение Chrome', extensions: ['crx'] }],
    properties: ['openFile'],
  });
  if (choice.canceled || !choice.filePaths.length) return { ok: false, canceled: true };
  try {
    return await installBuffer(fs.readFileSync(choice.filePaths[0]), `file:${choice.filePaths[0]}`);
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  }
}

async function toggle(id, enabled) {
  const state = readState();
  const item = state.items[id];
  if (!item) return { ok: false, error: 'Расширение не найдено.' };
  try {
    if (enabled) {
      await session.defaultSession.loadExtension(item.dir, { allowFileAccess: true });
      item.enabled = true;
      item.loaded = true;
    } else {
      try {
        session.defaultSession.removeExtension(id);
      } catch {
        /* уже выгружено */
      }
      item.enabled = false;
      item.loaded = false;
    }
    writeState(state);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  }
}

async function remove(id) {
  const state = readState();
  const item = state.items[id];
  if (!item) return { ok: false, error: 'Расширение не найдено.' };
  try {
    try {
      session.defaultSession.removeExtension(id);
    } catch {
      /* уже выгружено */
    }
    fs.rmSync(item.dir, { recursive: true, force: true });
    delete state.items[id];
    writeState(state);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  }
}

module.exports = { init, list, installFromUrl, installFromFileDialog, toggle, remove };
