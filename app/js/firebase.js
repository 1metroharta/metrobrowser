/* Metrobrowser — аккаунт (Firebase Auth + Realtime Database).
   B1.5.3.4: имя при регистрации, необязательный аватар, смена пароля
   только со старым паролем, сброс пароля письмом, профиль в базе. */
(function () {
  'use strict';

  const firebaseConfig = {
    apiKey: 'AIzaSyCkngMNbPff7sUunIVfasgdod0RO0deH0Q',
    authDomain: 'metroididid20142901.firebaseapp.com',
    databaseURL: 'https://metroididid20142901-default-rtdb.firebaseio.com',
    projectId: 'metroididid20142901',
    storageBucket: 'metroididid20142901.firebasestorage.app',
    messagingSenderId: '482889736690',
    appId: '1:482889736690:web:d5ee453ddd8f59e5f94b6b',
    measurementId: 'G-JF387N5HFB',
  };

  const state = (window.MBFirebase = window.MBFirebase || {});

  state.user = null;
  state.profile = null;
  state.ready = false;
  state.listeners = [];
  state.api = state.api || null;

  const AVATAR_KEYS = ['dino', 'robot', 'train', 'cat', 'rocket', 'fox', 'panda', 'owl'];
  const randomAvatar = () => AVATAR_KEYS[Math.floor(Math.random() * AVATAR_KEYS.length)];

  const cacheKey = (uid) => `mb:profile:${uid}`;

  const readCache = (uid) => {
    try {
      const raw = localStorage.getItem(cacheKey(uid));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const writeCache = (uid, profile) => {
    try {
      localStorage.setItem(cacheKey(uid), JSON.stringify(profile));
    } catch {
      /* приватный режим */
    }
  };

  const clearCache = (uid) => {
    try {
      localStorage.removeItem(cacheKey(uid));
    } catch {
      /* ничего */
    }
  };

  const friendly = (error) => {
    const code = String(error?.code || '');
    if (code.includes('auth/email-already-in-use')) return 'Этот e-mail уже зарегистрирован';
    if (code.includes('auth/invalid-email')) return 'Некорректный e-mail';
    if (code.includes('auth/weak-password')) return 'Слишком простой пароль: минимум 6 символов';
    if (code.includes('auth/user-not-found')) return 'Аккаунт с таким e-mail не найден';
    if (code.includes('auth/wrong-password') || code.includes('auth/invalid-credential')) return 'Неверный e-mail или пароль';
    if (code.includes('auth/too-many-requests')) return 'Слишком много попыток. Попробуйте позже';
    if (code.includes('auth/requires-recent-login')) return 'Нужен повторный вход: введите текущий пароль';
    if (code.includes('auth/network-request-failed')) return 'Нет связи с сервером аккаунтов';
    if (code.includes('auth/user-disabled')) return 'Аккаунт заблокирован';
    if (code.includes('permission-denied') || code.includes('PERMISSION_DENIED')) {
      return 'База профилей закрыта правилами Firebase';
    }
    return error?.message || 'Не удалось выполнить действие';
  };

  const notify = () => {
    state.listeners.forEach((fn) => {
      try {
        fn(state.user, state.profile);
      } catch {
        /* подписчик упал — не мешаем остальным */
      }
    });
  };

  const loadProfile = async (user) => {
    if (!user) {
      state.profile = null;
      return null;
    }
    const cached = readCache(user.uid);
    if (cached) state.profile = cached;
    try {
      const { ref, get } = state.api;
      const snapshot = await get(ref(state.db, `users/${user.uid}`));
      const value = snapshot.exists() ? snapshot.val() : null;
      const profile = {
        name: String(value?.name || user.displayName || '').trim() || String(user.email || '').split('@')[0],
        avatar: String(value?.avatar || cached?.avatar || randomAvatar()),
        photo: String(value?.photo || cached?.photo || ''),
        email: user.email || '',
        verified: Boolean(user.emailVerified),
      };
      state.profile = profile;
      writeCache(user.uid, profile);
    } catch {
      if (!state.profile) {
        state.profile = {
          name: String(user.displayName || String(user.email || '').split('@')[0]),
          avatar: randomAvatar(),
          photo: '',
          email: user.email || '',
          verified: Boolean(user.emailVerified),
        };
      }
      state.profile.verified = Boolean(user.emailVerified);
    }
    return state.profile;
  };

  const saveProfile = async (patch) => {
    const user = state.auth?.currentUser;
    if (!user) throw new Error('Сначала войдите в аккаунт');
    const next = { ...(state.profile || {}), ...patch };
    state.profile = next;
    writeCache(user.uid, next);
    notify();
    try {
      const { ref, update } = state.api;
      if (patch.name) await state.api.updateProfile(user, { displayName: patch.name });
      await update(ref(state.db, `users/${user.uid}`), {
        name: next.name || '',
        avatar: next.avatar || '',
        photo: next.photo || '',
        email: user.email || '',
        updatedAt: Date.now(),
      });
    } catch (error) {
      state.lastWriteError = friendly(error);
      throw error;
    }
    return next;
  };

  const load = async () => {
    state.loading = new Promise(async (resolve) => {
      try {
        const appModule = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
        const authModule = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
        const dbModule = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');
        const app = appModule.initializeApp(firebaseConfig);
        const auth = authModule.getAuth(app);
        const db = dbModule.getDatabase(app);
        state.app = app;
        state.auth = auth;
        state.db = db;
        state.api = {
          ref: dbModule.ref,
          set: dbModule.set,
          get: dbModule.get,
          update: dbModule.update,
          remove: dbModule.remove,
          updateProfile: authModule.updateProfile,
          EmailAuthProvider: authModule.EmailAuthProvider,
          reauthenticateWithCredential: authModule.reauthenticateWithCredential,
        };

        authModule.onAuthStateChanged(auth, async (user) => {
          state.user = user;
          await loadProfile(user);
          state.ready = true;
          notify();
          resolve();
        });

        /* Автопроверка подтверждения e-mail: письмо приходит, вход не нужен. */
        setInterval(async () => {
          if (state.user && !state.user.emailVerified) {
            try {
              await authModule.reload(state.user);
            } catch {
              /* сеть */
            }
            if (state.user.emailVerified) {
              if (state.profile) state.profile.verified = true;
              notify();
            }
          }
        }, 6000);
      } catch (error) {
        console.error('Firebase init failed', error);
        state.error = error;
        state.ready = true;
        notify();
        resolve();
      }
    });
    return state.loading;
  };

  const ready = () => state.loading || Promise.resolve();

  state.onAuth = (fn) => {
    state.listeners.push(fn);
    if (state.ready) fn(state.user, state.profile);
  };

  state.displayName = () => {
    const profile = state.profile;
    if (profile?.name) return profile.name;
    if (state.user?.displayName) return state.user.displayName;
    return String(state.user?.email || '').split('@')[0] || 'Гость';
  };

  state.signUp = async ({ name, email, password, avatar, photo }) => {
    await ready();
    if (!String(name || '').trim()) throw new Error('Укажите имя');
    const { createUserWithEmailAndPassword, sendEmailVerification, updateProfile } =
      await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const { ref, set } = state.api;
    const cred = await createUserWithEmailAndPassword(state.auth, String(email).trim(), password);
    const cleanName = String(name).trim().slice(0, 60);
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      /* имя всё равно сохранено в базе */
    }
    const profile = {
      name: cleanName,
      email: String(email).trim(),
      avatar: String(avatar || randomAvatar()),
      photo: String(photo || ''),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    try {
      await set(ref(state.db, `users/${cred.user.uid}`), profile);
    } catch (error) {
      state.lastWriteError = friendly(error);
    }
    writeCache(cred.user.uid, { ...profile, verified: false });
    state.profile = { ...profile, verified: false };
    try {
      await sendEmailVerification(cred.user);
    } catch {
      /* письмо можно отправить позже */
    }
    return cred.user;
  };

  state.signIn = async (email, password) => {
    await ready();
    const { signInWithEmailAndPassword } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const cred = await signInWithEmailAndPassword(state.auth, String(email).trim(), password);
    state.user = cred.user;
    await loadProfile(cred.user);
    notify();
    return cred.user;
  };

  state.signOut = async () => {
    await ready();
    const { signOut } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    await signOut(state.auth);
    state.profile = null;
  };

  state.resetPassword = async (email) => {
    await ready();
    if (!String(email || '').trim()) throw new Error('Введите e-mail');
    const { sendPasswordResetEmail } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    await sendPasswordResetEmail(state.auth, String(email).trim());
  };

  state.changePassword = async (currentPassword, newPassword) => {
    await ready();
    const user = state.auth?.currentUser;
    if (!user) throw new Error('Сначала войдите в аккаунт');
    if (!currentPassword) throw new Error('Введите старый пароль');
    if (String(newPassword || '').length < 6) throw new Error('Новый пароль минимум 6 символов');
    const { updatePassword } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const { EmailAuthProvider, reauthenticateWithCredential } = state.api;
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  };

  state.sendVerification = async () => {
    await ready();
    const user = state.auth?.currentUser;
    if (!user) return;
    const { sendEmailVerification } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    await sendEmailVerification(user);
  };

  state.updateProfile = async ({ name, avatar, photo }) => {
    await ready();
    return saveProfile({ name, avatar, photo });
  };

  state.deleteAccount = async (password) => {
    await ready();
    const user = state.auth?.currentUser;
    if (!user) throw new Error('Сначала войдите в аккаунт');
    if (!password) throw new Error('Введите пароль');
    const { deleteUser } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const { EmailAuthProvider, reauthenticateWithCredential } = state.api;
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
    const uid = user.uid;
    try {
      await state.api.remove(state.api.ref(state.db, `users/${uid}`));
    } catch {
      /* профиль мог быть уже удалён */
    }
    await deleteUser(user);
    clearCache(uid);
    state.profile = null;
  };

  state.avatars = AVATAR_KEYS;
  state.randomAvatar = randomAvatar;
  state.friendly = friendly;
  state.raw = {};

  load();
})();
