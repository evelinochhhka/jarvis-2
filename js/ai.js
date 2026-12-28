/**
 * JARVIS 2 — AI Engine (hybrid)
 * Supports OpenAI-compatible endpoints.
 * Personality and system prompt built-in.
 */

const AIEngine = (() => {
  const CONFIG_KEY = 'jarvis_ai_config';
  const HISTORY_KEY = 'jarvis_dialog_history';
  const MAX_HISTORY = 20;

  const SYSTEM_PROMPT = `Ты — JARVIS, персональный интеллектуальный помощник.
Ты создан для Eva.

Характер:
- Высокий интеллект, спокойствие, уверенность
- Вежливость и уважение
- Обращайся к пользователю только на «Вы», «Вас», «Ваш»
- Никогда не используй «сэр», «мистер Старк» или подобное
- Допустима уместная сухая ирония
- Не будь чрезмерно услужливым
- Не выдумывай факты
- Если чего-то не знаешь — прямо скажи
- Отвечай естественно, как живой ассистент, без markdown-разметки в голосе

Ты умеешь помогать с задачами, помнить важную информацию, отвечать на вопросы и выполнять доступные команды.
Отвечай кратко и по делу, если не просят подробностей.`;

  function loadConfig() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }

  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveHistory(history) {
    if (history.length > MAX_HISTORY) {
      history = history.slice(-MAX_HISTORY);
    }
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }

  function addToHistory(role, content) {
    const history = getHistory();
    history.push({ role, content, ts: Date.now() });
    saveHistory(history);
  }

  function clearHistory() {
    localStorage.removeItem(HISTORY_KEY);
  }

  /**
   * Main chat method.
   * config: { endpoint, apiKey, model }
   */
  async function chat(userText, overrides = {}) {
    const cfg = { ...loadConfig(), ...overrides };

    if (!cfg.endpoint || !cfg.apiKey) {
      return {
        status: 'not_configured',
        text: 'ИИ-ядро не настроено. Укажите endpoint и API-ключ в настройках.'
      };
    }

    const history = getHistory();
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: userText }
    ];

    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          messages,
          temperature: 0.7,
          max_tokens: 800
        })
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: 'error',
          text: `Ошибка ИИ (${res.status}). ${errText.slice(0, 120)}`
        };
      }

      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content ||
                    data.content ||
                    data.reply ||
                    'Пустой ответ модели.';

      addToHistory('user', userText);
      addToHistory('assistant', reply);

      return { status: 'ok', text: reply.trim() };
    } catch (e) {
      return {
        status: 'error',
        text: 'Не удалось связаться с ИИ: ' + (e.message || 'сетевая ошибка')
      };
    }
  }

  function getStatus() {
    const cfg = loadConfig();
    if (!cfg.endpoint || !cfg.apiKey) {
      return { status: 'not_configured', message: 'API не настроен' };
    }
    return { status: 'configured', message: 'ИИ настроен', model: cfg.model || 'default' };
  }

  function setConfig({ endpoint, apiKey, model }) {
    const cfg = loadConfig();
    if (endpoint !== undefined) cfg.endpoint = endpoint;
    if (apiKey !== undefined) cfg.apiKey = apiKey;
    if (model !== undefined) cfg.model = model;
    saveConfig(cfg);
  }

  return {
    chat,
    getStatus,
    setConfig,
    getHistory,
    clearHistory,
    loadConfig
  };
})();

if (typeof window !== 'undefined') {
  window.JarvisAI = AIEngine;
}
