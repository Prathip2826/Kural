// Thin wrappers over the browser Web Speech API (no keys, no backend).

const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const recognitionSupported = !!SR;
export const synthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * Listen for one utterance (tap-to-talk).
 * Resolves { text, confidence, error } — error is e.g. 'no-speech', 'not-allowed', 'network'.
 * If nothing is heard within `timeoutMs` we stop and report 'no-speech'.
 */
export function listenOnce({ lang, onInterim, timeoutMs = 6000 }) {
  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = ''; let lastInterim = ''; let confidence = 0; let error = null; let heard = false; let timer;

  const promise = new Promise((resolve) => {
    rec.onresult = (e) => {
      heard = true; clearTimeout(timer);
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { finalText += r[0].transcript; confidence = r[0].confidence; } else interim += r[0].transcript;
      }
      lastInterim = interim;
      onInterim?.((finalText + ' ' + interim).trim());
    };
    rec.onspeechstart = () => { heard = true; clearTimeout(timer); };
    rec.onerror = (e) => { error = e.error; };
    rec.onend = () => {
      clearTimeout(timer);
      // Some Android builds end without marking the result final: use the interim text.
      const text = (finalText || lastInterim).trim();
      resolve({ text, confidence: finalText ? confidence : 0, error: text ? null : error || 'no-speech' });
    };
    timer = setTimeout(() => { if (!heard) { error = 'no-speech'; try { rec.abort(); } catch { /* noop */ } } }, timeoutMs);
    try { rec.start(); } catch { clearTimeout(timer); resolve({ text: '', confidence: 0, error: 'start-failed' }); }
  });

  return { promise, stop: () => { try { rec.stop(); } catch { /* noop */ } } };
}

function pickVoice(lang) {
  if (!synthesisSupported) return null;
  const voices = window.speechSynthesis.getVoices();
  const exact = voices.filter((v) => v.lang?.toLowerCase() === lang.toLowerCase());
  const prefix = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  const pool = exact.length ? exact : prefix;
  return pool.find((v) => /google/i.test(v.name)) || pool[0] || null;
}

export function hasVoiceFor(lang) {
  return !!pickVoice(lang);
}

// Warm up the voice list (Chrome loads it asynchronously).
if (synthesisSupported) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

/** Speak and resolve when finished (with a safety timeout). */
export function speak(text, lang) {
  return new Promise((resolve) => {
    if (!synthesisSupported || !text) return resolve();
    const s = window.speechSynthesis;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/["“”]/g, ''));
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = 0.95;
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(safety); resolve(); } };
    const safety = setTimeout(finish, 2000 + text.length * 110);
    u.onend = finish;
    u.onerror = finish;
    s.speak(u);
  });
}

export function stopSpeaking() {
  if (synthesisSupported) window.speechSynthesis.cancel();
}
