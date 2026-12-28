/**
 * JARVIS 2 — Main Application Controller
 * Dialog + Voice + Diagnostics
 */

const JarvisApp = (() => {
  let currentView = 'home';
  let lastReport = null;
  let isProcessing = false;

  function initNavigation() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        if (view) switchView(view);
      });
    });
  }

  function switchView(view) {
    currentView = view;
    document.querySelectorAll('.nav-item').forEach(b => {
      b.classList.toggle('active', b.dataset.view === view);
    });
    document.querySelectorAll('[data-view-panel]').forEach(p => {
      p.style.display = 'none';
    });
    const panel = document.querySelector(`[data-view-panel="${view}"]`);
    if (panel) panel.style.display = 'block';
    if (view === 'diagnostics') renderDiagnosticsPlaceholder();
    if (view === 'dialog') {
      const input = document.getElementById('dialogInput');
      if (input) setTimeout(() => input.focus(), 200);
    }
  }

  function startClock() {
    function update() {
      const now = new Date();
      const clockEl = document.getElementById('clock');
      const dateEl = document.getElementById('date');
      if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString('ru-RU', {
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
      }
      if (dateEl) {
        dateEl.textContent = now.toLocaleDateString('ru-RU', {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        });
      }
      const h = now.getHours();
      let greet = 'Добрый день.';
      if (h < 5) greet = 'Доброй ночи.';
      else if (h < 12) greet = 'Доброе утро.';
      else if (h < 18) greet = 'Добрый день.';
      else greet = 'Добрый вечер.';
      const greetEl = document.getElementById('greeting');
      if (greetEl) greetEl.textContent = greet;
    }
    update();
    setInterval(update, 1000);
  }

  // ---------- Dialog ----------
  function appendMessage(role, text) {
    const box = document.getElementById('dialogMessages');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'msg msg-' + role;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function setVoiceStatus(status, detail) {
    const el = document.getElementById('voiceStatus');
    if (!el) return;
    const labels = {
      idle: 'Готов',
      listening: 'Слушаю…',
      processing: 'Обрабатываю…',
      speaking: 'Говорю…',
      error: detail || 'Ошибка'
    };
    el.textContent = labels[status] || status;
    el.dataset.status = status;
  }

  async function handleUserInput(text) {
    if (!text || isProcessing) return;
    isProcessing = true;
    appendMessage('user', text);
    setVoiceStatus('processing');

    const result = await window.JarvisAI.chat(text);

    appendMessage('assistant', result.text);
    if (result.status === 'ok') {
      window.JarvisVoice.speak(result.text);
    } else {
      setVoiceStatus('error', result.text);
      window.JarvisVoice.speak(result.text);
    }
    isProcessing = false;
  }

  function initDialog() {
    const form = document.getElementById('dialogForm');
    const input = document.getElementById('dialogInput');
    const micBtn = document.getElementById('micBtn');

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = (input && input.value || '').trim();
        if (!text) return;
        input.value = '';
        handleUserInput(text);
      });
    }

    if (micBtn) {
      micBtn.addEventListener('click', () => {
        const st = window.JarvisVoice.getStatus();
        if (st.isListening) {
          window.JarvisVoice.stopListening();
          setVoiceStatus('idle');
        } else {
          window.JarvisVoice.startListening();
        }
      });
    }

    if (window.JarvisVoice) {
      window.JarvisVoice.onResult((text) => handleUserInput(text));
      window.JarvisVoice.onStatus((status, detail) => setVoiceStatus(status, detail));
    }
  }

  // ---------- Diagnostics ----------
  function statusLabel(status) {
    const map = {
      ok: { text: 'Работает', class: 'status-ok' },
      warning: { text: 'Предупреждение', class: 'status-warn' },
      error: { text: 'Ошибка', class: 'status-error' },
      limited: { text: 'Ограничено', class: 'status-limited' },
      unknown: { text: 'Не проверено', class: 'status-unknown' }
    };
    return map[status] || map.unknown;
  }

  function renderDiagnosticsPlaceholder() {
    const container = document.getElementById('diagnostics-content');
    if (!container) return;
    if (!lastReport) {
      container.innerHTML = '<div class="diag-intro"><p>Настоящая самодиагностика.</p><button class="diag-btn primary" id="runDiagBtn">Запустить полную диагностику</button></div>';
      document.getElementById('runDiagBtn')?.addEventListener('click', runDiagnostics);
    } else {
      renderReport(lastReport);
    }
  }

  function renderReport(report) {
    const container = document.getElementById('diagnostics-content');
    if (!container) return;
    const modules = [
      { key: 'aiCore', title: 'AI Core' },
      { key: 'internet', title: 'Internet' },
      { key: 'voiceRecognition', title: 'Voice Recognition' },
      { key: 'tts', title: 'TTS Engine' },
      { key: 'microphone', title: 'Microphone' },
      { key: 'memory', title: 'Memory' },
      { key: 'serviceWorker', title: 'Offline Engine' },
      { key: 'battery', title: 'Battery' },
      { key: 'performance', title: 'Performance' },
      { key: 'apple', title: 'Apple Integration' }
    ];
    let html = '<div class="diag-header"><div class="diag-score">' + report.overall + '%</div><div class="diag-score-label">SYSTEM HEALTH</div><div class="diag-time">' + new Date(report.timestamp).toLocaleString('ru-RU') + '</div></div><div class="diag-grid">';
    modules.forEach(m => {
      const r = report.results[m.key] || { status: 'unknown', message: 'Нет данных' };
      const s = statusLabel(r.status);
      html += '<div class="diag-card"><div class="diag-card-title">' + m.title + '</div><div class="diag-card-status ' + s.class + '">' + s.text + '</div><div class="diag-card-msg">' + r.message + '</div></div>';
    });
    html += '</div>';
    if (report.issues && report.issues.length) {
      html += '<div class="diag-issues"><div class="panel-title">Обнаруженные проблемы</div><ul>';
      report.issues.forEach(i => { html += '<li><strong>' + i.module + '</strong>: ' + i.message + '</li>'; });
      html += '</ul></div>';
    }
    html += '<div class="diag-actions"><button class="diag-btn primary" id="runDiagBtn">Повторить</button><button class="diag-btn" id="healBtn">Исправить</button></div>';
    container.innerHTML = html;
    document.getElementById('runDiagBtn')?.addEventListener('click', runDiagnostics);
    document.getElementById('healBtn')?.addEventListener('click', runSelfHeal);
  }

  async function runDiagnostics() {
    const container = document.getElementById('diagnostics-content');
    if (container) container.innerHTML = '<div class="diag-loading">Выполняю проверки…</div>';
    const aiConfig = window.JarvisAI ? window.JarvisAI.loadConfig() : {};
    try {
      lastReport = await window.JarvisDiagnostics.runFullDiagnostics(aiConfig);
      renderReport(lastReport);
      updateHomeStatus(lastReport);
    } catch (e) {
      if (container) container.innerHTML = '<div class="diag-error">Ошибка: ' + e.message + '</div>';
    }
  }

  async function runSelfHeal() {
    if (!lastReport) return runDiagnostics();
    const container = document.getElementById('diagnostics-content');
    if (container) container.innerHTML = '<div class="diag-loading">Восстанавливаю…</div>';
    const aiConfig = window.JarvisAI ? window.JarvisAI.loadConfig() : {};
    try {
      const result = await window.JarvisDiagnostics.attemptSelfHeal(lastReport, aiConfig);
      lastReport = result.after;
      renderReport(lastReport);
      updateHomeStatus(lastReport);
    } catch (e) {
      if (container) container.innerHTML = '<div class="diag-error">Ошибка: ' + e.message + '</div>';
    }
  }

  function updateHomeStatus(report) {
    if (!report) return;
    const map = {
      'status-ai': report.results.aiCore,
      'status-voice': report.results.voiceRecognition,
      'status-memory': report.results.memory,
      'status-net': report.results.internet
    };
    for (const [id, r] of Object.entries(map)) {
      const el = document.getElementById(id);
      if (el && r) {
        const s = statusLabel(r.status);
        el.textContent = s.text.toUpperCase();
        el.className = s.class;
      }
    }
  }

  function initSettings() {
    const saveBtn = document.getElementById('saveAiBtn');
    if (!saveBtn || !window.JarvisAI) return;
    const cfg = window.JarvisAI.loadConfig();
    const endpointInput = document.getElementById('aiEndpoint');
    const keyInput = document.getElementById('aiKey');
    const modelInput = document.getElementById('aiModel');
    if (endpointInput) endpointInput.value = cfg.endpoint || 'https://api.openai.com/v1/chat/completions';
    if (keyInput) keyInput.value = cfg.apiKey || '';
    if (modelInput) modelInput.value = cfg.model || 'gpt-4o-mini';
    saveBtn.addEventListener('click', () => {
      window.JarvisAI.setConfig({
        endpoint: endpointInput?.value.trim(),
        apiKey: keyInput?.value.trim(),
        model: modelInput?.value.trim()
      });
      alert('Настройки ИИ сохранены');
    });
  }

  function init() {
    const menuButton = document.getElementById('menuButton');
    const app = document.getElementById('app');
    if (menuButton && app) {
      menuButton.addEventListener('click', () => app.classList.toggle('sidebar-hidden'));
    }
    initNavigation();
    startClock();
    initDialog();
    initSettings();
  }

  return { init, switchView, runDiagnostics };
})();

document.addEventListener('DOMContentLoaded', () => {
  JarvisApp.init();
});
