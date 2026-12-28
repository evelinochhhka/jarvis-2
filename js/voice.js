/**
 * JARVIS 2 — Voice Engine
 * Speech recognition + Text-to-Speech
 * Designed for iOS Safari / PWA limitations
 */

const VoiceEngine = (() => {
  let recognition = null;
  let isListening = false;
  let isSpeaking = false;
  let onResultCallback = null;
  let onStatusCallback = null;
  let preferredVoice = null;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function setStatus(status, detail = '') {
    if (typeof onStatusCallback === 'function') {
      onStatusCallback(status, detail);
    }
  }

  function initRecognition() {
    if (!SpeechRecognition) {
      return false;
    }
    recognition = new SpeechRecognition();
    recognition.lang = 'ru-RU';           // primary
    recognition.interimResults = false;
    recognition.continuous = false;       // safer on iOS
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      setStatus('listening', 'Слушаю…');
    };

    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript.trim();
      setStatus('processing', text);
      if (typeof onResultCallback === 'function' && text) {
        onResultCallback(text);
      }
    };

    recognition.onerror = (event) => {
      isListening = false;
      let msg = 'Ошибка распознавания';
      if (event.error === 'not-allowed') msg = 'Нет доступа к микрофону';
      if (event.error === 'no-speech') msg = 'Речь не обнаружена';
      if (event.error === 'aborted') msg = 'Слушание прервано';
      setStatus('error', msg);
    };

    recognition.onend = () => {
      isListening = false;
      if (!isSpeaking) setStatus('idle');
    };

    return true;
  }

  function startListening() {
    if (isSpeaking) stopSpeaking();
    if (!recognition && !initRecognition()) {
      setStatus('error', 'Распознавание речи не поддерживается');
      return false;
    }
    if (isListening) return true;
    try {
      recognition.start();
      return true;
    } catch (e) {
      setStatus('error', e.message || 'Не удалось начать слушание');
      return false;
    }
  }

  function stopListening() {
    if (recognition && isListening) {
      try { recognition.stop(); } catch {}
    }
    isListening = false;
  }

  // ---------- TTS ----------

  function loadVoices() {
    const voices = speechSynthesis.getVoices();
    // Prefer Russian male-sounding or high-quality voices
    preferredVoice =
      voices.find(v => v.lang.startsWith('ru') && /male|milena|yuri|pavel|dmitri/i.test(v.name)) ||
      voices.find(v => v.lang.startsWith('ru')) ||
      voices.find(v => v.lang.startsWith('uk')) ||
      voices[0] ||
      null;
  }

  if (typeof speechSynthesis !== 'undefined') {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  function speak(text, opts = {}) {
    if (!window.speechSynthesis) {
      setStatus('error', 'Синтез речи недоступен');
      return;
    }
    stopSpeaking();
    stopListening();

    // Clean markdown and technical symbols for natural speech
    const clean = text
      .replace(/[*_`#~>\[\]()]/g, ' ')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!clean) return;

    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = opts.lang || 'ru-RU';
    utter.rate = opts.rate || 0.95;
    utter.pitch = opts.pitch || 1;
    if (preferredVoice) utter.voice = preferredVoice;

    utter.onstart = () => {
      isSpeaking = true;
      setStatus('speaking', 'Говорю…');
    };
    utter.onend = () => {
      isSpeaking = false;
      setStatus('idle');
    };
    utter.onerror = () => {
      isSpeaking = false;
      setStatus('idle');
    };

    speechSynthesis.speak(utter);
  }

  function stopSpeaking() {
    if (window.speechSynthesis) {
      speechSynthesis.cancel();
    }
    isSpeaking = false;
  }

  function getStatus() {
    return {
      recognitionSupported: !!SpeechRecognition,
      ttsSupported: !!window.speechSynthesis,
      isListening,
      isSpeaking,
      voiceName: preferredVoice ? preferredVoice.name : null
    };
  }

  function onResult(cb) { onResultCallback = cb; }
  function onStatus(cb) { onStatusCallback = cb; }

  return {
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    getStatus,
    onResult,
    onStatus,
    initRecognition
  };
})();

if (typeof window !== 'undefined') {
  window.JarvisVoice = VoiceEngine;
}
