/* Фильтр нецензурных слов: поиск и тексты перед отправкой в чат */

const RU = [
  'хуй', 'хуя', 'хую', 'хуе', 'хуё', 'нахуй', 'похуй', 'хуйн',
  'пизд', 'бляд', 'блядь', 'блят', 'бля',
  'ебат', 'ебал', 'ебан', 'ебуч', 'еби', 'заеб', 'уеб', 'наеб', 'выеб', 'отъеб',
  'мудак', 'мудил', 'мудоз', 'долбо', 'долба', 'сука', 'сучк', 'сучон',
  'пидор', 'пидар', 'педик', 'гандон', 'шлюх', 'жоп', 'срак', 'манда', 'мандо',
  'говно', 'говнюк', 'хер', 'хрен', 'уроню', 'курва',
];

const EN = ['fuck', 'fucking', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'pussy'];

const MAP = {
  '0': 'о', '1': 'и', '3': 'е', '4': 'ч', '6': 'б', '8': 'в', '@': 'а', '$': 's',
  a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в',
};

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .split('')
    .map((char) => MAP[char] ?? char)
    .join('')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1')
    .trim();
}

function stemOf(word) {
  return (word.length > 4 ? word.slice(0, word.length - 1) : word).replace(/[.,!?;:]/g, '');
}

const RU_STEMS = RU.map(stemOf);

export function isProfane(text) {
  const norm = normalize(text);
  if (!norm) return false;
  const words = norm.split(' ');
  for (const word of words) {
    if (word.length < 3) continue;
    if (RU_STEMS.some((stem) => word.startsWith(stem))) return true;
    if (EN.some((stem) => word.startsWith(stem))) return true;
  }
  return false;
}

export function censor(text) {
  const raw = String(text || '');
  if (!isProfane(raw)) return raw;
  return raw
    .split(/(\s+)/)
    .map((chunk) => (isProfane(chunk) ? '*'.repeat(Math.min(6, Math.max(3, chunk.length))) : chunk))
    .join('');
}

export function guard(text) {
  const value = String(text || '').trim();
  if (!value) return { ok: false, reason: 'empty', value };
  if (isProfane(value)) return { ok: false, reason: 'profane', value: censor(value) };
  return { ok: true, value };
}
