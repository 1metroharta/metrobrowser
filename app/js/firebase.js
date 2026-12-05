/* Metrobrowser — вход в аккаунт (Firebase Auth + Realtime Database) */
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

  const state = (window.MBFirebase = window.MBFirebase || { user: null, ready: false, listeners: [] });

  const load = async () => {
    try {
      const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, signOut, updatePassword, deleteUser, reload } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
      const { getDatabase, ref, set, get } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');
      const app = initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const db = getDatabase(app);
      state.app = app;
      state.auth = auth;
      state.db = db;
      state.api = { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, signOut, updatePassword, deleteUser, reload, ref, set, get };

      onAuthStateChanged(auth, (user) => {
        state.user = user;
        state.ready = true;
        state.listeners.forEach((fn) => {
          try { fn(user); } catch { /* */ }
        });
      });

      // Автопроверка подтверждения email.
      setInterval(async () => {
        if (state.user && !state.user.emailVerified) {
          try { await reload(state.user); } catch { /* */ }
          if (state.user.emailVerified) {
            state.listeners.forEach((fn) => { try { fn(state.user); } catch {} });
          }
        }
      }, 5000);
    } catch (error) {
      console.error('Firebase init failed', error);
      state.ready = true;
      state.error = error;
    }
  };

  state.onAuth = (fn) => {
    state.listeners.push(fn);
    if (state.ready) fn(state.user);
  };

  state.signUp = async (email, password) => {
    const { createUserWithEmailAndPassword, sendEmailVerification } = state.api;
    const cred = await createUserWithEmailAndPassword(state.auth, email, password);
    await sendEmailVerification(cred.user);
    try {
      const { ref, set } = state.api;
      await set(ref(state.db, `users/${cred.user.uid}`), { email, createdAt: Date.now() });
    } catch { /* */ }
    return cred.user;
  };

  state.signIn = async (email, password) => {
    const { signInWithEmailAndPassword } = state.api;
    const cred = await signInWithEmailAndPassword(state.auth, email, password);
    return cred.user;
  };

  state.signOut = async () => {
    await state.api.signOut(state.auth);
  };

  state.changePassword = async (newPassword) => {
    await state.api.updatePassword(state.auth.currentUser, newPassword);
  };

  state.deleteAccount = async () => {
    await state.api.deleteUser(state.auth.currentUser);
  };

  load();
})();