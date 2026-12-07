/* Metrobrowser — Metro AI (B1.5.3.4).
   Настоящая нейросеть без API-ключа и без регистрации: публичный
   openai-совместимый шлюз Pollinations. Модель переписывает текст целиком,
   а не добавляет смайлик в начало. */
(function () {
  'use strict';

  const MB = window.MB;
  if (!MB) return;

  const ENDPOINT = 'https://text.pollinations.ai/openai';
  const FALLBACK = 'https://text.pollinations.ai/';
  const BACKUP = 'https://ai.hackclub.com/chat/completions';
  const MODEL = 'openai';
  const TIMEOUT = 26000;

  const SYSTEM = [
    'Ты — Metro AI, встроенный редактор текста в браузере Metrobrowser.',
    'Ты всегда возвращаешь только готовый текст: без пояснений, без вступлений,',
    'без кавычек вокруг ответа, без списка того, что изменил.',
    'Никогда не добавляй смайлики и эмодзи, если пользователь прямо не попросил об этом.',
    'Пиши на том же языке, что и исходный текст, и сохраняй его смысл.',
  ].join(' ');

  /* Каждое действие — настоящее задание нейросети, а не строка-заглушка. */
  const TASKS = {
    improve: {
      label: 'Улучшить',
      hint:
        'Перепиши текст так, чтобы он стал живым, грамотным и выразительным: точные слова, ' +
        'ровный ритм, ясные предложения. Смысл, факты и язык сохрани. Не добавляй смайлики.',
    },
    fix: {
      label: 'Исправить',
      hint:
        'Исправь орфографию, пунктуацию и согласование. Ничего не переписывай без необходимости ' +
        'и не меняй смысл. Верни только исправленный текст.',
    },
    shorten: {
      label: 'Сократить',
      hint:
        'Сократи текст примерно на 40 процентов, оставив самую важную мысль и факты. ' +
        'Верни только сокращённый текст.',
    },
    official: {
      label: 'Официально',
      hint:
        'Перепиши текст в спокойном официально-деловом стиле: без разговорных оборотов, ' +
        'без смайликов, вежливо и чётко. Смысл сохрани.',
    },
    friendly: {
      label: 'Дружелюбно',
      hint:
        'Перепиши текст теплее и дружелюбнее, как будто пишешь хорошему знакомому. ' +
        'Без смайликов и без панибратства. Смысл и факты сохрани.',
    },
    continue: {
      label: 'Продолжить',
      hint:
        'Продолжи текст ещё двумя-тремя предложениями в том же стиле и на ту же тему. ' +
        'Верни только продолжение, без повтора исходного текста.',
    },
  };

  const messagesFor = (task, text) => [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `${TASKS[task].hint}\n\nТекст:\n${text}` },
  ];

  const messagesForPrompt = (instruction, text) => [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: text
        ? `Задание: ${instruction}\n\nТекст:\n${text}`
        : `Задание: ${instruction}`,
    },
  ];

  const tidy = (value) => {
    let text = String(value == null ? '' : value).trim();
    text = text.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '').trim();
    if (/^".*"$/s.test(text) && text.length > 2) text = text.slice(1, -1).trim();
    return text;
  };

  const withTimeout = async (url, options) => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), TIMEOUT);
    try {
      return await fetch(url, { ...options, signal: controller ? controller.signal : undefined });
    } finally {
      clearTimeout(timer);
    }
  };

  const askOpenAI = async (messages) => {
    const response = await withTimeout(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.7, referrer: 'metrobrowser' }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content ?? data?.content ?? data?.text;
    const text = tidy(reply);
    if (!text) throw new Error('Пустой ответ нейросети');
    return text;
  };

  /* Второй адрес сервиса: простой GET с текстом запроса. Нужен, если
     POST-шлюз недоступен у провайдера. */
  const askPlain = async (messages) => {
    const prompt = messages.map((item) => item.content).join('\n\n');
    const response = await withTimeout(
      `${FALLBACK}${encodeURIComponent(prompt)}?model=${MODEL}&referrer=metrobrowser`,
      { method: 'GET', headers: { Accept: 'text/plain' } },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = tidy(await response.text());
    if (!text) throw new Error('Пустой ответ нейросети');
    return text;
  };

  /* Третий, независимый шлюз: если оба адреса выше лежат, Metro AI
     всё равно отвечает — раньше в этом случае писал «нет интернета». */
  const askBackup = async (messages) => {
    const response = await withTimeout(BACKUP, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages, temperature: 0.7 }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content ?? data?.message?.content ?? data?.text;
    const text = tidy(reply);
    if (!text) throw new Error('Пустой ответ нейросети');
    return text;
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const ask = async (messages) => {
    let lastError = null;
    /* Две попытки по кругу: сеть на телефоне часто отваливается на
       долю секунды, и раньше это сразу превращалось в «нет интернета». */
    for (let pass = 0; pass < 2; pass += 1) {
      for (const request of [askOpenAI, askPlain, askBackup]) {
        try {
          const text = await request(messages);
          if (text) return text;
        } catch (error) {
          lastError = error;
        }
      }
      if (pass === 0) await sleep(700);
    }
    if (lastError?.name === 'AbortError') {
      throw new Error('Нейросеть не ответила. Попробуйте ещё раз через минуту.');
    }
    throw new Error(
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'Нет подключения к интернету. Проверьте сеть и повторите.'
        : 'Нейросеть сейчас перегружена. Попробуйте ещё раз через минуту.',
    );
  };

  MB.ai = {
    tasks: TASKS,
    labels: () => Object.keys(TASKS).map((key) => ({ key, label: TASKS[key].label })),
    run: (task, text) => {
      const clean = String(text || '').trim();
      if (!clean) return Promise.reject(new Error('Введите текст'));
      if (!TASKS[task]) return Promise.reject(new Error('Выберите действие'));
      return ask(messagesFor(task, clean));
    },
    custom: (instruction, text) => {
      const prompt = String(instruction || '').trim();
      if (!prompt) return Promise.reject(new Error('Напишите задание для Metro AI'));
      return ask(messagesForPrompt(prompt, String(text || '').trim()));
    },
  };
})();
