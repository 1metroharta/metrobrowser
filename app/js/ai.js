/* Metrobrowser — Metro AI (B1.5.3.4).
   Настоящая нейросеть без API-ключа и без регистрации: публичный
   openai-совместимый шлюз Pollinations. Модель переписывает текст целиком,
   а не добавляет смайлик в начало. */
(function () {
  'use strict';

  const MB = window.MB;
  if (!MB) return;

  const ENDPOINT = 'https://text.pollinations.ai/openai';
  /* Рабочие модели шлюза: у каждой свой пул мощностей, поэтому перегрузка
     одной не значит, что не ответит другая. */
  const MODELS = ['openai', 'openai-fast', 'gpt-oss'];
  const TIMEOUT = 25000;
  /* Сколько всего ждём ответа, даже если шлюз просит подождать. */
  const DEADLINE = 90000;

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

  /* Ошибка с кодом ответа: по 429 понятно, что шлюз просит подождать. */
  const httpError = (response) => {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    const retry = Number(response.headers.get('retry-after'));
    if (Number.isFinite(retry) && retry > 0) error.retryAfter = retry * 1000;
    return error;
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

  const askModel = (model) => async (messages) => {
    const response = await withTimeout(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0.7, referrer: 'metrobrowser' }),
    });
    if (!response.ok) throw httpError(response);
    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content ?? data?.content ?? data?.text;
    const text = tidy(reply);
    if (!text) throw new Error('Пустой ответ нейросети');
    return text;
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* Шлюз отвечает 429 («слишком часто») и 503 («сервис на пределе,
     повторите через 10 секунд»). Оба случая — повод подождать и повторить,
     а не показывать «нет интернета». */
  const pauseFor = (error, pass) => {
    if (error?.status === 503) return 6000;
    if (error?.status === 429) {
      return Math.min(error.retryAfter || 0, 8000) || (pass === 0 ? 4000 : 6000);
    }
    return 0;
  };

  const ask = async (messages) => {
    let lastError = null;
    let busy = false;
    const started = Date.now();
    /* Три круга по всем моделям: сеть на телефоне моргает, а у моделей
       разные пулы мощностей. */
    for (let pass = 0; pass < 3; pass += 1) {
      for (const model of MODELS) {
        if (Date.now() - started > DEADLINE) break;
        try {
          const text = await askModel(model)(messages);
          if (text) return text;
        } catch (error) {
          lastError = error;
          const pause = pauseFor(error, pass);
          if (pause && Date.now() - started + pause < DEADLINE) {
            busy = true;
            await sleep(pause);
          }
        }
      }
      if (pass < 2 && Date.now() - started < DEADLINE) await sleep(1500);
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Нет подключения к интернету. Проверьте сеть и повторите.');
    }
    if (busy) {
      throw new Error('Нейросеть сейчас перегружена. Подождите минуту и попробуйте снова.');
    }
    if (lastError?.name === 'AbortError') {
      throw new Error('Нейросеть не ответила. Попробуйте ещё раз через минуту.');
    }
    throw new Error('Нейросеть сейчас перегружена. Попробуйте ещё раз через минуту.');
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
