/* Дополнительные данные для линии маршрута */

import { cached, fetchJson } from './util.js';

const QUOTES = [
  ['Дорогу осилит идущий.', 'римская поговорка'],
  ['Лучшее время посадить дерево было 20 лет назад. Следующее лучшее — сегодня.', 'китайская мудрость'],
  ['Простота — высшая ступень искусства.', 'Брюс Ли'],
  ['Тот, кто не рискует, не пьёт шампанского.', 'пословица'],
  ['Всё гениальное просто, и всё простое гениально.', 'Йозеф Геббельс / народное'],
  ['Мы то, что мы делаем постоянно. Совершенство — не действие, а привычка.', 'Аристотель'],
  ['Не бойтесь медленно идти, бойтесь стоять на месте.', 'китайская мудрость'],
  ['Свет не там, где светло, а там, где ты смотришь.', 'А. Грин'],
];

export function quoteOfDay() {
  const day = Math.floor(Date.now() / 86400000);
  const [text, who] = QUOTES[day % QUOTES.length];
  return { text, who };
}

export async function currencies() {
  return cached('fx:v2', async () => {
    const data = await fetchJson('https://open.er-api.com/v6/latest/USD', { timeoutMs: 7000 });
    const rates = data?.rates || {};
    if (!rates.RUB) throw new Error('нет курса');
    const rub = Number(rates.RUB);
    const per = (code) => (rates[code] ? (rub / Number(rates[code])).toFixed(2) : '—');
    return { usd: rub.toFixed(2), eur: per('EUR'), cny: per('CNY'), at: Date.now() };
  });
}

export async function onThisDay() {
  return cached('otd:v2', async () => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const data = await fetchJson(`https://ru.wikipedia.org/api/rest_v1/feed/onthisday/events/${mm}/${dd}`, {
      timeoutMs: 7000,
    });
    const events = (data?.events || []).filter((item) => item.text && item.text.length > 24);
    return {
      items: events.slice(-4).reverse().map((item) => ({
        year: item.year,
        text: String(item.text).replace(/\s+/g, ' ').slice(0, 190),
        url: item.pages?.[0]?.content_urls?.desktop?.page || 'https://ru.wikipedia.org',
      })),
    };
  });
}

export async function randomFact() {
  return cached('fact:v2', async () => {
    const data = await fetchJson('https://ru.wikipedia.org/api/rest_v1/page/random/summary', {
      timeoutMs: 6000,
    });
    if (!data?.extract) throw new Error('пусто');
    return {
      title: data.title,
      text: String(data.extract).replace(/\s+/g, ' ').slice(0, 240),
      url: data.content_urls?.desktop?.page || 'https://ru.wikipedia.org',
    };
  });
}
