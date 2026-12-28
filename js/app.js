/**
 * JARVIS 2 — Main Application Controller
 */

const JarvisApp = (() => {
  let currentView = 'home';
  let lastReport = null;

  // ---------- Navigation ----------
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

    // Hide all views
    document.querySelectorAll('[data-view-panel]').forEach(p => {
      p.style.display = 'none';
    });

    const panel = document.querySelector(`[data-view-panel="${view}"]`);
    if (panel) panel.style.display = 'block';

    if (view === 'diagnostics') {
      renderDiagnosticsPlaceholder();
    }
  }

  // ---------- Clock ----------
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

      // Greeting by time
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

  // ---------- Diagnostics UI ----------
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
      container.innerHTML = `
        <div class="diag-intro">
          <p>Настоящая самодиагностика. Каждая проверка выполняется реальным тестом.</p>
          <button class="diag-btn primary" id="runDiagBtn">Запустить полную диагностику</button>
        </div>`;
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

    let html = `
      <div class="diag-header">
        <div class="diag-score">${report.overall}%</div>
        <div class="diag-score-label">SYSTEM HEALTH</div>
        <div class="diag-time">${new Date(report.timestamp).toLocaleString('ru-RU')}</div>
      </div>
      <div class="diag-grid">`;

    modules.forEach(m => {
      const r = report.results[m.key] || { status: 'unknown', message: 'Нет данных' };
      const s = statusLabel(r.status);
      html += `
        <div class="diag-card">
          <div class="diag-card-title">${m.title}</div>
          <div class="diag-card-status ${s.class}">${s.text}</div>
          <div class="diag-card-msg">${r.message}</div>
        </div>`;
    });

    html += `</div>`;

    if (report.issues && report.issues.length) {
      html += `<div class="diag-issues"><div class="panel-title">Обнаруженные проблемы</div><ul>`;
      report.issues.forEach(i => {
        html += `<li><strong>${i.module}</strong>: ${i.message}</li>`;
      });
      html += `</ul></div>`;
    } else {
      html += `<div class="diag-issues"><div class="panel-title">Проблем не обнаружено</div></div>`;
    }

    html += `
      <div class="diag-actions">
        <button class="diag-btn primary" id="runDiagBtn">Повторить диагностику</button>
        <button class="diag-btn" id="healBtn">Попытаться исправить</button>
        <button class="diag-btn" id="historyBtn">История</button>
      </div>`;

    container.innerHTML = html;

    document.getElementById('runDiagBtn')?.addEventListener('click', runDiagnostics);
    document.getElementById('healBtn')?.addEventListener('click', runSelfHeal);
    document.getElementById('historyBtn')?.addEventListener('click', showHistory);
  }

  async function runDiagnostics() {
    const container = document.getElementById('diagnostics-content');
    if (container) {
      container.innerHTML = `<div class="diag-loading">Выполняю реальные проверки модулей...</div>`;
    }

    // AI config can be extended later from settings
    const aiConfig = JSON.parse(localStorage.getItem('jarvis_ai_config') || '{}');

    try {
      lastReport = await window.JarvisDiagnostics.runFullDiagnostics(aiConfig);
      renderReport(lastReport);
      updateHomeStatus(lastReport);
    } catch (e) {
      if (container) {
        container.innerHTML = `<div class="diag-error">Ошибка диагностики: ${e.message}</div>`;
      }
    }
  }

  async function runSelfHeal() {
    if (!lastReport) {
      await runDiagnostics();
      return;
    }
    const container = document.getElementById('diagnostics-content');
    if (container) {
      container.innerHTML = `<div class="diag-loading">Пытаюсь безопасно восстановить модули...</div>`;
    }

    const aiConfig = JSON.parse(localStorage.getItem('jarvis_ai_config') || '{}');
    try {
      const result = await window.JarvisDiagnostics.attemptSelfHeal(lastReport, aiConfig);
      lastReport = result.after;

      let msg = '<div class="diag-heal-log"><div class="panel-title">Выполненные действия</div><ul>';
      if (result.healed.length === 0) {
        msg += '<li>Безопасных автоматических исправлений не потребовалось или они недоступны.</li>';
      } else {
        result.healed.forEach(a => {
          msg += `<li>${a.action}: ${a.result} — ${a.message}</li>`;
        });
      }
      msg += '</ul></div>';

      renderReport(lastReport);
      const cont = document.getElementById('diagnostics-content');
      if (cont) cont.insertAdjacentHTML('afterbegin', msg);
      updateHomeStatus(lastReport);
    } catch (e) {
      if (container) {
        container.innerHTML = `<div class="diag-error">Ошибка восстановления: ${e.message}</div>`;
      }
    }
  }

  function showHistory() {
    const history = window.JarvisDiagnostics.getHistory();
    const container = document.getElementById('diagnostics-content');
    if (!container) return;

    let html = `<div class="diag-history"><div class="panel-title">История диагностик</div>`;
    if (!history.length) {
      html += '<p>История пуста.</p>';
    } else {
      html += '<ul>';
      history.forEach(h => {
        html += `<li>${new Date(h.timestamp).toLocaleString('ru-RU')} — ${h.overall}% (${h.issuesCount} проблем)</li>`;
      });
      html += '</ul>';
    }
    html += `<button class="diag-btn" id="backDiagBtn">Назад</button></div>`;
    container.innerHTML = html;
    document.getElementById('backDiagBtn')?.addEventListener('click', () => renderReport(lastReport));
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

  // ---------- Init ----------
  function init() {
    const menuButton = document.getElementById('menuButton');
    const app = document.getElementById('app');
    if (menuButton && app) {
      menuButton.addEventListener('click', () => app.classList.toggle('sidebar-hidden'));
    }

    initNavigation();
    startClock();

    // Auto-run light check on load (optional)
    setTimeout(() => {
      if (window.JarvisDiagnostics) {
        window.JarvisDiagnostics.checkInternet().then(r => {
          const el = document.getElementById('status-net');
          if (el) {
            const s = statusLabel(r.status);
            el.textContent = s.text.toUpperCase();
            el.className = s.class;
          }
        });
      }
    }, 800);
  }

  return { init, runDiagnostics, switchView };
})();

document.addEventListener('DOMContentLoaded', () => {
  JarvisApp.init();
});
