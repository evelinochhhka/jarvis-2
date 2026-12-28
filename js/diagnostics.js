/**
 * JARVIS 2 — Diagnostics & Self-Monitoring Module
 * Real checks only. No simulated "all good" messages.
 */

const Diagnostics = (() => {
  const STORAGE_KEY = 'jarvis_diagnostics_history';
  const MAX_HISTORY = 30;

  // ---------- Real tests ----------

  async function checkInternet() {
    const start = performance.now();
    try {
      if (!navigator.onLine) {
        return { status: 'error', message: 'Нет подключения к сети', latency: null };
      }
      // Real request with timeout
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch('https://www.cloudflare.com/cdn-cgi/trace', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeout);
      const latency = Math.round(performance.now() - start);
      if (res.ok) {
        return { status: 'ok', message: `Подключение есть (${latency} мс)`, latency };
      }
      return { status: 'error', message: `Сервер ответил ${res.status}`, latency };
    } catch (e) {
      return { status: 'error', message: 'Нет доступа к сети или таймаут', latency: null };
    }
  }

  async function checkMemory() {
    try {
      const testKey = '__jarvis_diag_test__';
      const testValue = Date.now().toString();
      localStorage.setItem(testKey, testValue);
      const read = localStorage.getItem(testKey);
      localStorage.removeItem(testKey);

      if (read !== testValue) {
        return { status: 'error', message: 'Ошибка чтения/записи localStorage' };
      }

      // Rough quota check
      let used = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        used += (localStorage.getItem(k) || '').length + k.length;
      }
      const usedKB = Math.round(used / 1024);

      return {
        status: 'ok',
        message: `Чтение/запись в порядке. Занято ~${usedKB} КБ`,
        usedKB
      };
    } catch (e) {
      return { status: 'error', message: 'Хранилище недоступно или переполнено' };
    }
  }

  function checkVoiceRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return { status: 'limited', message: 'Web Speech API не поддерживается в этом браузере' };
    }
    return { status: 'ok', message: 'Распознавание речи доступно' };
  }

  function checkTTS() {
    if (!window.speechSynthesis) {
      return { status: 'error', message: 'speechSynthesis недоступен' };
    }
    const voices = speechSynthesis.getVoices();
    // voices may be empty until voiceschanged
    return {
      status: 'ok',
      message: voices.length > 0
        ? `TTS доступен (${voices.length} голосов)`
        : 'TTS доступен (голоса загружаются)'
    };
  }

  function checkMicrophonePermission() {
    // We cannot force permission here, only report current state if possible
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { status: 'limited', message: 'getUserMedia недоступен' };
    }
    return { status: 'unknown', message: 'Разрешение микрофона будет запрошено при первом использовании' };
  }

  async function checkAICore(config = {}) {
    // Real test only if endpoint + key are configured
    if (!config.endpoint || !config.apiKey) {
      return {
        status: 'unknown',
        message: 'ИИ не настроен (нет endpoint или API-ключа)'
      };
    }
    const start = performance.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`
        },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 5
        }),
        signal: controller.signal
      });
      clearTimeout(timeout);
      const latency = Math.round(performance.now() - start);
      if (res.ok) {
        return { status: 'ok', message: `Модель отвечает (${latency} мс)`, latency };
      }
      const text = await res.text().catch(() => '');
      return { status: 'error', message: `Ошибка ИИ: ${res.status}`, detail: text.slice(0, 120) };
    } catch (e) {
      return { status: 'error', message: 'ИИ недоступен или таймаут' };
    }
  }

  async function checkBattery() {
    if (!navigator.getBattery) {
      return { status: 'limited', message: 'Battery API недоступен в этом окружении' };
    }
    try {
      const battery = await navigator.getBattery();
      const level = Math.round(battery.level * 100);
      const charging = battery.charging ? 'заряжается' : 'не заряжается';
      return {
        status: level < 15 && !battery.charging ? 'warning' : 'ok',
        message: `Заряд ${level}% (${charging})`,
        level,
        charging: battery.charging
      };
    } catch (e) {
      return { status: 'limited', message: 'Не удалось получить данные батареи' };
    }
  }

  function checkPerformance() {
    const mem = performance.memory; // Chrome only
    if (mem) {
      const usedMB = Math.round(mem.usedJSHeapSize / 1048576);
      const totalMB = Math.round(mem.jsHeapSizeLimit / 1048576);
      return {
        status: usedMB / totalMB > 0.85 ? 'warning' : 'ok',
        message: `JS-память ~${usedMB} / ${totalMB} МБ`
      };
    }
    return { status: 'unknown', message: 'Детальная память JS недоступна в этом браузере' };
  }

  function checkServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return { status: 'limited', message: 'Service Worker не поддерживается' };
    }
    return navigator.serviceWorker.getRegistration().then(reg => {
      if (reg) {
        return { status: 'ok', message: 'Service Worker активен (офлайн-кэш)' };
      }
      return { status: 'warning', message: 'Service Worker не зарегистрирован' };
    }).catch(() => ({
      status: 'error',
      message: 'Ошибка проверки Service Worker'
    }));
  }

  function checkAppleIntegrations() {
    // In pure PWA we have almost no deep Apple access
    return {
      status: 'limited',
      message: 'Глубокие Apple-интеграции недоступны в PWA (нужно нативное приложение)'
    };
  }

  // ---------- Full run ----------

  async function runFullDiagnostics(aiConfig = {}) {
    const results = {};

    results.internet = await checkInternet();
    results.memory = await checkMemory();
    results.voiceRecognition = checkVoiceRecognition();
    results.tts = checkTTS();
    results.microphone = checkMicrophonePermission();
    results.aiCore = await checkAICore(aiConfig);
    results.battery = await checkBattery();
    results.performance = checkPerformance();
    results.serviceWorker = await checkServiceWorker();
    results.apple = checkAppleIntegrations();

    // Calculate overall score (only from real checked items)
    const weights = {
      internet: 15,
      memory: 15,
      voiceRecognition: 10,
      tts: 10,
      aiCore: 20,
      battery: 5,
      performance: 5,
      serviceWorker: 10,
      apple: 5,
      microphone: 5
    };

    let score = 0;
    let maxScore = 0;

    for (const [key, weight] of Object.entries(weights)) {
      const r = results[key];
      if (!r) continue;
      maxScore += weight;
      if (r.status === 'ok') score += weight;
      else if (r.status === 'warning' || r.status === 'unknown') score += weight * 0.5;
      else if (r.status === 'limited') score += weight * 0.3;
      // error = 0
    }

    const overall = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;

    const report = {
      timestamp: new Date().toISOString(),
      overall,
      results,
      issues: collectIssues(results)
    };

    saveHistory(report);
    return report;
  }

  function collectIssues(results) {
    const issues = [];
    for (const [name, r] of Object.entries(results)) {
      if (r.status === 'error' || r.status === 'warning') {
        issues.push({ module: name, status: r.status, message: r.message });
      }
    }
    return issues;
  }

  // ---------- Self-healing (safe actions only) ----------

  async function attemptSelfHeal(report, aiConfig = {}) {
    const actions = [];
    const results = report.results;

    // 1. Service Worker issues → try re-register
    if (results.serviceWorker && results.serviceWorker.status !== 'ok') {
      try {
        if ('serviceWorker' in navigator) {
          await navigator.serviceWorker.register('./sw.js');
          actions.push({ action: 're-register-sw', result: 'success', message: 'Service Worker перерегистрирован' });
        }
      } catch (e) {
        actions.push({ action: 're-register-sw', result: 'failed', message: e.message });
      }
    }

    // 2. Memory test failed → try clear test keys and retry
    if (results.memory && results.memory.status === 'error') {
      try {
        // Remove possible leftover test keys
        Object.keys(localStorage).forEach(k => {
          if (k.startsWith('__jarvis_diag')) localStorage.removeItem(k);
        });
        const recheck = await checkMemory();
        actions.push({
          action: 'repair-memory',
          result: recheck.status === 'ok' ? 'success' : 'failed',
          message: recheck.message
        });
      } catch (e) {
        actions.push({ action: 'repair-memory', result: 'failed', message: e.message });
      }
    }

    // 3. Soft reload of speechSynthesis voices
    if (results.tts && results.tts.status !== 'ok') {
      try {
        speechSynthesis.getVoices(); // trigger load
        actions.push({ action: 'reload-tts-voices', result: 'success', message: 'Голоса TTS перезапрошены' });
      } catch (e) {
        actions.push({ action: 'reload-tts-voices', result: 'failed', message: e.message });
      }
    }

    // Re-run diagnostics after healing attempts
    const newReport = await runFullDiagnostics(aiConfig);

    return {
      healed: actions,
      before: report,
      after: newReport
    };
  }

  // ---------- History ----------

  function saveHistory(report) {
    try {
      const history = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      history.unshift({
        timestamp: report.timestamp,
        overall: report.overall,
        issuesCount: report.issues.length
      });
      if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
      // ignore storage errors
    }
  }

  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  // Public API
  return {
    runFullDiagnostics,
    attemptSelfHeal,
    getHistory,
    checkInternet,
    checkMemory,
    checkAICore
  };
})();

// Export for modules
if (typeof window !== 'undefined') {
  window.JarvisDiagnostics = Diagnostics;
}
