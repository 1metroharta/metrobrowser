/* Поделиться: панель, копирование ссылки, отправка в MetroChat. */

import { CHAT_URL, el, shareLink, state } from './state.js';

let toastTimer = 0;

export function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('is-visible'), 2600);
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function openSheet() {
  const link = shareLink();
  el.sheetQuery.textContent = state.q ? `«${state.q}»` : location.href;
  el.sheetLink.value = link;
  el.sheetChat.href = `${CHAT_URL}?share=${encodeURIComponent(link)}&text=${encodeURIComponent(
    state.q ? `Нашёл в MetroSearch: ${state.q}` : 'Нашёл в MetroSearch',
  )}`;
  el.sheet.hidden = false;
  el.sheetLink.focus({ preventScroll: true });
  el.sheetLink.select();
}

export function closeSheet() {
  el.sheet.hidden = true;
  el.shareBtn?.focus({ preventScroll: true });
}

export function bindShare() {
  el.shareBtn?.addEventListener('click', () => {
    el.shareBtn.classList.remove('planish');
    void el.shareBtn.offsetWidth;
    el.shareBtn.classList.add('planish');
    openSheet();
  });

  el.sheet?.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-sheet]')) {
      closeSheet();
      return;
    }
    if (event.target.closest('[data-copy-link]')) {
      copy(el.sheetLink.value).then((ok) =>
        toast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'),
      );
      return;
    }
    if (event.target.closest('#sheetChat')) {
      copy(el.sheetLink.value).then((ok) => {
        if (ok) toast('Ссылка в буфере — выберите чат в MetroChat');
      });
    }
  });

  el.sheetNative?.addEventListener('click', async () => {
    const link = shareLink();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MetroSearch',
          text: state.q ? `MetroSearch: ${state.q}` : 'MetroSearch',
          url: link,
        });
        return;
      } catch {
        /* пользователь отменил */
      }
    }
    const ok = await copy(link);
    toast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать');
  });
}

export function sheetIsOpen() {
  return el.sheet ? !el.sheet.hidden : false;
}
