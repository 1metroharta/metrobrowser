/* Пасхалки: 67, MetroDown и MetroSearch 1998 */

import { el } from './state.js';
import { toast } from './share.js';

const clean = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'SELECT', 'OPTION']);
let saved = null;

function paint67() {
  if (saved) return;
  const walker = document.createTreeWalker(el.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
      if (parent.closest('#toast')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const list = [];
  let node = walker.nextNode();
  while (node) {
    list.push([node, node.nodeValue]);
    node = walker.nextNode();
  }
  saved = list;
  for (const [textNode] of list) textNode.nodeValue = textNode.nodeValue.replace(/\S+/g, '67');
}

function restore67() {
  if (!saved) return;
  for (const [textNode, value] of saved) textNode.nodeValue = value;
  saved = null;
}

export function resetEggs() {
  el.html.classList.remove('egg-67', 'egg-1998');
  el.body.classList.remove('is-flipped');
  restore67();
}

export function bindEggs() {
  el.input?.addEventListener('input', () => {
    const word = clean(el.input.value);
    if (!word) return;

    if (word === '67') {
      el.input.value = '67';
      el.html.classList.add('egg-67');
      paint67();
      toast('6 7 — весь текст теперь 67');
      return;
    }

    if (word === 'metrodown') {
      el.input.value = '';
      el.body.classList.toggle('is-flipped');
      toast(el.body.classList.contains('is-flipped') ? 'MetroDown — экран перевёрнут' : 'Всё вернулось на место');
      return;
    }

    if (word === 'metrosearch 1998' || word === 'metrosearch1998') {
      el.input.value = '';
      el.html.classList.add('egg-1998');
      toast('MetroSearch 1998 — добро пожаловать в девяностые');
    }
  });

  window.addEventListener('popstate', () => {
    if (!new URLSearchParams(location.search).get('q')) resetEggs();
  });
}
