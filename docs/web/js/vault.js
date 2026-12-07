/* Metrobrowser — менеджер паролей.
   Хранилище лежит в localStorage только в зашифрованном виде:
   AES-256-GCM, ключ выводится из мастер-пароля через PBKDF2 (120 000 итераций).
   Сам мастер-пароль нигде не сохраняется — его нельзя прочитать из F12. */

(function () {
  'use strict';

  const MB = (window.MB = window.MB || {});
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const STORE_KEY = 'vault';
  const ITERATIONS = 120000;

  const toBase64 = (bytes) => {
    const view = new Uint8Array(bytes);
    let binary = '';
    for (let i = 0; i < view.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, view.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  };

  const fromBase64 = (text) => Uint8Array.from(atob(String(text || '')), (char) => char.charCodeAt(0));

  const randomBytes = (size) => {
    const bytes = new Uint8Array(size);
    crypto.getRandomValues(bytes);
    return bytes;
  };

  const deriveKey = async (password, salt, rounds) => {
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: rounds || ITERATIONS, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  };

  const readPayload = () => {
    const value = MB.store.get(STORE_KEY, null);
    return value && typeof value === 'object' && value.ct ? value : null;
  };

  let key = null;
  let salt = null;
  let entries = [];
  let unlocked = false;

  const encrypt = async (list) => {
    const iv = randomBytes(12);
    const raw = enc.encode(JSON.stringify({ entries: list }));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw);
    return {
      v: 1,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ct: toBase64(cipher),
      iteration: ITERATIONS,
      updated: Date.now(),
    };
  };

  const decrypt = async (payload, password) => {
    if (!payload || !payload.ct || !payload.salt || !payload.iv) throw new Error('empty');
    const payloadSalt = fromBase64(payload.salt);
    /* Число итераций берём из самого файла: иначе после обновления,
       где менялся параметр, старый менеджер паролей «ломался». */
    const rounds = Number(payload.iteration) > 0 ? Number(payload.iteration) : ITERATIONS;
    const payloadKey = await deriveKey(password, payloadSalt, rounds);
    const raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(payload.iv) },
      payloadKey,
      fromBase64(payload.ct),
    );
    const data = JSON.parse(dec.decode(raw));
    return { payloadKey, payloadSalt, entries: Array.isArray(data.entries) ? data.entries : [] };
  };

  const persist = async () => {
    const payload = await encrypt(entries);
    MB.store.set(STORE_KEY, payload);
    return payload;
  };

  const normalizeEntry = (entry) => ({
    id: String(entry.id || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`),
    title: String(entry.title || '').trim().slice(0, 80) || 'Без названия',
    url: String(entry.url || '').trim().slice(0, 1200),
    login: String(entry.login || '').trim().slice(0, 200),
    password: String(entry.password || '').slice(0, 400),
    note: String(entry.note || '').slice(0, 2000),
    tags: String(entry.tags || '').trim().slice(0, 120),
    created: Number(entry.created) || Date.now(),
    updated: Date.now(),
  });

  const SETS = {
    lower: 'abcdefghijkmnopqrstuvwxyz',
    upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    digits: '23456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.?/',
  };

  MB.vault = {
    exists: () => Boolean(readPayload()),
    isUnlocked: () => unlocked,
    lock() {
      key = null;
      salt = null;
      entries = [];
      unlocked = false;
    },

    entries: () => (unlocked ? entries.map((entry) => ({ ...entry })) : []),

    async create(password) {
      const value = String(password || '');
      if (value.length < 6) throw new Error('short');
      salt = randomBytes(16);
      key = await deriveKey(value, salt);
      entries = [];
      unlocked = true;
      await persist();
      return true;
    },

    async unlock(password) {
      const payload = readPayload();
      if (!payload) throw new Error('empty');
      const result = await decrypt(payload, String(password || ''));
      key = result.payloadKey;
      salt = result.payloadSalt;
      entries = result.entries.map(normalizeEntry);
      unlocked = true;
      return true;
    },

    async save() {
      if (!unlocked || !key) throw new Error('locked');
      await persist();
      return true;
    },

    async add(entry) {
      if (!unlocked) throw new Error('locked');
      const row = normalizeEntry(entry);
      entries = [row, ...entries];
      await persist();
      return { ...row };
    },

    async update(id, patch) {
      if (!unlocked) throw new Error('locked');
      let updated = null;
      entries = entries.map((entry) => {
        if (entry.id !== id) return entry;
        updated = normalizeEntry({ ...entry, ...patch, id: entry.id, created: entry.created });
        return updated;
      });
      if (!updated) throw new Error('missing');
      await persist();
      return { ...updated };
    },

    async remove(id) {
      if (!unlocked) throw new Error('locked');
      entries = entries.filter((entry) => entry.id !== id);
      await persist();
      return true;
    },

    async reset() {
      MB.store.del(STORE_KEY);
      this.lock();
      return true;
    },

    hostOf(url) {
      try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
    },

    findForUrl(url) {
      if (!unlocked) return [];
      const host = this.hostOf(url);
      if (!host) return [];
      return entries.filter((entry) => {
        const entryHost = this.hostOf(entry.url);
        return entryHost && (entryHost === host || host.endsWith('.' + entryHost) || entryHost.endsWith('.' + host));
      });
    },

    async saveFromPage(data) {
      if (!unlocked) throw new Error('locked');
      const url = String(data?.url || '').trim();
      const host = this.hostOf(url);
      const row = normalizeEntry({
        title: host || 'Сайт',
        url,
        login: data?.login || '',
        password: data?.password || '',
        note: 'Сохранено автоматически',
      });
      // не дублировать
      const exists = entries.some((e) => e.url === url && e.login === row.login);
      if (exists) return null;
      entries = [row, ...entries];
      await persist();
      return { ...row };
    },

    async importBrowser(text) {
      if (!unlocked) throw new Error('locked');
      const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let added = 0;
      const existing = new Set(entries.map((e) => `${e.url}|${e.login}|${e.password}`));
      for (const line of lines) {
        // поддержка CSV: url,login,password  или JSON-массив
        let row = null;
        if (line.startsWith('{') || line.startsWith('[')) {
          try {
            const parsed = JSON.parse(line);
            const arr = Array.isArray(parsed) ? parsed : [parsed];
            for (const item of arr) {
              const entry = normalizeEntry({ title: item.title || item.name || this.hostOf(item.url || item.origin || ''), url: item.url || item.origin || '', login: item.login || item.username || item.user || '', password: item.password || item.pass || '' });
              const sig = `${entry.url}|${entry.login}|${entry.password}`;
              if (existing.has(sig)) continue;
              existing.add(sig);
              entries = [entry, ...entries];
              added += 1;
            }
            continue;
          } catch { /* fall through */ }
        }
        const parts = line.split(',');
        if (parts.length >= 3) {
          const url = parts[0].trim();
          const login = parts[1].trim();
          const password = parts.slice(2).join(',').trim();
          const entry = normalizeEntry({ title: this.hostOf(url) || 'Сайт', url, login, password });
          const sig = `${entry.url}|${entry.login}|${entry.password}`;
          if (existing.has(sig)) continue;
          existing.add(sig);
          entries = [entry, ...entries];
          added += 1;
        }
      }
      await persist();
      return added;
    },

    exportPayload() {
      const payload = readPayload();
      return payload ? JSON.stringify(payload, null, 2) : '';
    },

    async importPayload(text, password) {
      if (!unlocked) throw new Error('locked');
      const payload = JSON.parse(String(text || ''));
      const result = await decrypt(payload, String(password || ''));
      const existing = new Set(entries.map((entry) => `${entry.title}|${entry.login}|${entry.password}`));
      let added = 0;
      for (const entry of result.entries.map(normalizeEntry)) {
        const signature = `${entry.title}|${entry.login}|${entry.password}`;
        if (existing.has(signature)) continue;
        existing.add(signature);
        entries = [entry, ...entries];
        added += 1;
      }
      await persist();
      return added;
    },

    generate(options) {
      const opts = Object.assign({ length: 18, upper: true, digits: true, symbols: true }, options || {});
      const length = Math.max(6, Math.min(64, Number(opts.length) || 18));
      let pool = SETS.lower;
      if (opts.upper) pool += SETS.upper;
      if (opts.digits) pool += SETS.digits;
      if (opts.symbols) pool += SETS.symbols;
      const pick = (set) => set[Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * set.length)];
      const chars = [pick(SETS.lower)];
      if (opts.upper) chars.push(pick(SETS.upper));
      if (opts.digits) chars.push(pick(SETS.digits));
      if (opts.symbols) chars.push(pick(SETS.symbols));
      while (chars.length < length) chars.push(pick(pool));
      for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
      return chars.join('');
    },

    strength(password) {
      const value = String(password || '');
      if (!value) return { score: 0, label: 'пусто', percent: 0 };
      let points = 0;
      if (value.length >= 8) points += 1;
      if (value.length >= 12) points += 1;
      if (value.length >= 16) points += 1;
      if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points += 1;
      if (/\d/.test(value)) points += 1;
      if (/[^A-Za-z0-9]/.test(value)) points += 1;
      if (/^(.)\1+$/.test(value) || /^(123|qwerty|password|admin|0000)/i.test(value)) points = 1;
      const level = Math.max(0, Math.min(3, Math.round((points / 6) * 3)));
      return {
        score: level,
        label: ['очень слабый', 'слабый', 'хороший', 'надёжный'][level],
        percent: [18, 45, 74, 100][level],
      };
    },
  };
})();
