import React, { useEffect, useRef, useState } from 'react';
import { loadState, saveState, seedState, todayTotals, customersWithBalance, getCustomer } from './logic/store.js';
import { handle, saveDirect, notHeardReply, buildReminders } from './logic/engine.js';
import { nameFor } from './logic/replies.js';
import { listenOnce, speak, stopSpeaking, recognitionSupported, hasVoiceFor } from './speech.js';

const LANGS = {
  ta: { code: 'ta-IN', label: 'தமிழ்' },
  en: { code: 'en-IN', label: 'English' },
  hi: { code: 'hi-IN', label: 'हिंदी' },
};

// On-screen labels (the voice replies live in logic/replies.js)
const UI = {
  ta: {
    listening: 'கேக்குறேன்…', tap: 'மைக்கை தொட்டு பேசுங்க', thinking: 'யோசிக்கிறேன்…', speaking: 'சொல்றேன்…',
    today: 'இன்னைக்கு', given: 'உதார் கொடுத்தது', got: 'வசூல்', records: 'கணக்கு', yes: 'ஆமா', no: 'இல்ல',
    pending: 'பாக்கி', close: 'மூடு', send: 'வாட்ஸ்அப் அனுப்பு', keypad: 'கீபேட்', credit: 'உதார்', payment: 'வரவு',
    hint: 'உதா: "ரமேஷ் அண்ணனுக்கு 250 ரூபாய் உதார்"', newName: 'புது பெயர்', type: 'டைப் பண்ணுங்க…',
  },
  en: {
    listening: 'Listening…', tap: 'Tap the mic and speak', thinking: 'Thinking…', speaking: 'Speaking…',
    today: 'Today', given: 'Credit given', got: 'Collected', records: 'Records', yes: 'Yes', no: 'No',
    pending: 'Pending', close: 'Close', send: 'Send on WhatsApp', keypad: 'Keypad', credit: 'Credit', payment: 'Payment',
    hint: 'Try: "Ramesh annan ku 250 rupaai udhaar"', newName: 'New name', type: 'Type a command…',
  },
  hi: {
    listening: 'सुन रहा हूँ…', tap: 'माइक दबाकर बोलिए', thinking: 'सोच रहा हूँ…', speaking: 'बोल रहा हूँ…',
    today: 'आज', given: 'उधार दिया', got: 'वसूल', records: 'हिसाब', yes: 'हाँ', no: 'नहीं',
    pending: 'बाकी', close: 'बंद', send: 'व्हाट्सऐप भेजें', keypad: 'कीपैड', credit: 'उधार', payment: 'जमा',
    hint: 'जैसे: "रमेश को 250 रुपये उधार"', newName: 'नया नाम', type: 'यहाँ लिखिए…',
  },
};

const MIC_HELP = {
  unsupported: {
    ta: 'இந்த பிரவுசரில் குரல் வசதி இல்லை. Android-ல் Google Chrome-ல் திறங்க.',
    en: 'Voice input is not supported in this browser. Please open this page in Google Chrome (Android or desktop).',
  },
  denied: {
    ta: 'மைக் அனுமதி இல்லை. மேலே அட்ரஸ் பாரில் 🔒 தொட்டு, Microphone → Allow செய்து, பக்கத்தை ரீலோட் பண்ணுங்க.',
    en: 'Microphone is blocked. Tap the 🔒 icon in the address bar → Microphone → Allow, then reload the page.',
  },
  nomic: {
    ta: 'மைக் கிடைக்கல. மைக் இணைச்சிருக்கா பாருங்க.',
    en: 'No microphone found. Please check that a microphone is connected.',
  },
  network: {
    ta: 'குரல் புரிஞ்சுக்க இன்டர்நெட் தேவை. நெட் ஆன் பண்ணுங்க.',
    en: 'Chrome needs an internet connection for speech recognition. Please check your connection.',
  },
};

const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN');
const MAX_FAILS = 3;

export default function App() {
  const [state, setState] = useState(() => loadState(window.localStorage));
  const [uiLang, setUiLang] = useState(() => localStorage.getItem('kk:lang') || 'ta');
  const [quick, setQuick] = useState(() => localStorage.getItem('kk:quick') === '1');
  const [status, setStatus] = useState('idle'); // idle | listening | thinking | speaking
  const [live, setLive] = useState('');
  const [reply, setReply] = useState(null);
  const [cards, setCards] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [pending, setPending] = useState(null);
  const [choices, setChoices] = useState(null);
  const [showRecords, setShowRecords] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [debug, setDebug] = useState({});
  const [micError, setMicError] = useState(recognitionSupported ? null : 'unsupported');
  const [typed, setTyped] = useState('');

  // refs so async voice callbacks always see the latest values
  const R = useRef({});
  R.current = { state, uiLang, quick, pending };
  const fails = useRef(0);
  const rec = useRef(null);
  const userStopped = useRef(false);

  const L = UI[uiLang];

  useEffect(() => { saveState(localStorage, state); }, [state]);
  useEffect(() => { localStorage.setItem('kk:lang', uiLang); }, [uiLang]);
  useEffect(() => { localStorage.setItem('kk:quick', quick ? '1' : '0'); }, [quick]);

  async function sayReply(r) {
    if (!r) return;
    setStatus('speaking');
    await speak(r.text, LANGS[r.lang]?.code || LANGS[R.current.uiLang].code);
  }

  function countFail() {
    fails.current += 1;
    if (fails.current >= MAX_FAILS) setShowKeypad(true);
  }

  /** Feed one utterance (spoken, typed or tapped) to the engine. */
  async function process(text, { confidence = null, fromVoice = false } = {}) {
    setLive(text);
    setStatus('thinking');
    const { state: st, uiLang: ul, quick: q, pending: pd } = R.current;
    const out = handle(text, { state: st, pending: pd, uiLang: ul, quick: q });
    R.current.state = out.state; R.current.pending = out.pending;
    setState(out.state);
    setPending(out.pending);
    setChoices(out.choices);
    setReply(out.reply);
    if (out.cards) { setCards(out.cards); setReminders([]); }
    if (out.reminders) { setReminders(out.reminders); setCards([]); } else if (out.reply.key === 'summary') setReminders([]);
    setDebug({ transcript: text, confidence, parsed: out.parsed, replyLang: out.lang, pending: out.pending });
    if (out.failed) countFail(); else fails.current = 0;
    await sayReply(out.reply);
    // A question was asked: keep the mic open for the answer (hands-free).
    if (out.pending && fromVoice && fails.current < MAX_FAILS) return startListening();
    setStatus('idle');
  }

  async function startListening() {
    if (!recognitionSupported) { setMicError('unsupported'); return; }
    stopSpeaking();
    userStopped.current = false;
    setStatus('listening');
    setLive('');
    const h = listenOnce({ lang: LANGS[R.current.uiLang].code, onInterim: setLive, timeoutMs: 6000 });
    rec.current = h;
    const res = await h.promise;
    rec.current = null;
    if (userStopped.current) { setStatus('idle'); return; }
    if (res.error === 'not-allowed' || res.error === 'service-not-allowed') { setMicError('denied'); setStatus('idle'); return; }
    if (res.error === 'audio-capture') { setMicError('nomic'); setStatus('idle'); return; }
    if (res.error === 'network') { setMicError('network'); setStatus('idle'); return; }
    const lowConfidence = res.confidence > 0 && res.confidence < 0.6;
    if (!res.text || lowConfidence) {
      setDebug((d) => ({ ...d, transcript: res.text || '(nothing heard)', confidence: res.confidence, error: res.error || (lowConfidence ? 'low-confidence' : null) }));
      countFail();
      const r = notHeardReply(R.current.uiLang);
      setReply(r);
      await sayReply(r);
      if (fails.current >= MAX_FAILS) { setStatus('idle'); return; }
      return startListening(); // keep the mic open
    }
    setMicError(null);
    await process(res.text, { confidence: res.confidence, fromVoice: true });
  }

  function onMic() {
    if (status === 'listening') { userStopped.current = true; rec.current?.stop(); return; }
    startListening();
  }

  function tapChoice(word) {
    process(word, { fromVoice: recognitionSupported && !micError });
  }

  function keypadSave({ customerId, newName, type, amount }) {
    const out = saveDirect({ state: R.current.state, uiLang: R.current.uiLang }, { customerId, newName, type, amount });
    setState(out.state); setPending(null); setChoices(null); setReply(out.reply); setCards(out.cards || []);
    fails.current = 0;
    sayReply(out.reply).then(() => setStatus('idle'));
  }

  function resetDemo() {
    const s = seedState();
    setState(s); setPending(null); setChoices(null); setReply(null); setCards([]); setReminders([]); setLive('');
    fails.current = 0;
  }

  const totals = todayTotals(state);
  const statusText = status === 'listening' ? L.listening : status === 'thinking' ? L.thinking : status === 'speaking' ? L.speaking : L.tap;
  const pickCandidates = Array.isArray(choices) ? choices.map((id) => getCustomer(state, id)).filter(Boolean) : [];

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="brand-ta">கடை குரல்</span>
          <span className="brand-en">Kadai Kural</span>
        </div>
        <div className="langs" role="group" aria-label="Language">
          {Object.entries(LANGS).map(([k, v]) => (
            <button key={k} className={k === uiLang ? 'on' : ''} onClick={() => setUiLang(k)}>{v.label}</button>
          ))}
        </div>
      </header>

      <section className="today" aria-label={L.today}>
        <div>
          <div className="t-label">{L.today} · {L.given}</div>
          <div className="t-num credit">{rupee(totals.given)}</div>
        </div>
        <div>
          <div className="t-label">{L.today} · {L.got}</div>
          <div className="t-num payment">{rupee(totals.got)}</div>
        </div>
        <button className="records-btn" onClick={() => setShowRecords(true)}>📒 {L.records}</button>
      </section>

      {micError && (
        <div className="mic-error" role="alert">
          <p>{MIC_HELP[micError].ta}</p>
          <p>{MIC_HELP[micError].en}</p>
        </div>
      )}

      <main className="talk">
        <p className={'live ' + (live ? '' : 'placeholder')}>{live || L.hint}</p>

        {reply && (
          <div className="reply">
            <p className="reply-main">{reply.text}</p>
            {reply.sub && <p className="reply-sub">{reply.sub}</p>}
          </div>
        )}

        {choices === 'yesno' && (
          <div className="choices">
            <button className="yes" onClick={() => tapChoice(uiLang === 'ta' ? 'aama' : uiLang === 'hi' ? 'haan' : 'yes')}>✓ {L.yes}</button>
            <button className="no" onClick={() => tapChoice(uiLang === 'ta' ? 'illa' : uiLang === 'hi' ? 'nahi' : 'no')}>✗ {L.no}</button>
          </div>
        )}
        {pickCandidates.length > 0 && (
          <div className="choices">
            {pickCandidates.map((c) => <button key={c.id} onClick={() => tapChoice(c.name)}>{nameFor(c, uiLang)}</button>)}
          </div>
        )}

        {cards.length > 0 && (
          <div className="cards">
            {cards.map((c) => (
              <div key={c.id} className="card">
                <span className="card-name">{nameFor(c, uiLang)}</span>
                <span className={'card-bal ' + (c.bal > 0 ? 'credit' : 'payment')}>{rupee(c.bal)}</span>
              </div>
            ))}
          </div>
        )}

        {reminders.length > 0 && (
          <div className="reminders">
            {reminders.map((r) => (
              <a key={r.id} className="wa" href={r.url} target="_blank" rel="noreferrer">
                <span>💬 {nameFor(r, uiLang)} · {rupee(r.bal)}</span>
                <span className="wa-go">{L.send} →</span>
              </a>
            ))}
          </div>
        )}
      </main>

      <footer className="mic-zone">
        <button
          className={'mic ' + status}
          onClick={onMic}
          disabled={!recognitionSupported || micError === 'denied'}
          aria-label={statusText}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" /></svg>
        </button>
        <p className="status">{statusText}</p>
        <div className="mini">
          <button onClick={() => setShowKeypad(true)}>⌨ {L.keypad}</button>
          <button onClick={() => setDebugOpen((v) => !v)}>⚙ debug</button>
        </div>
      </footer>

      {(debugOpen || !recognitionSupported) && (
        <section className="debug">
          <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { process(typed.trim()); setTyped(''); } }}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={L.type} aria-label="Type a command" />
            <button type="submit">▶</button>
          </form>
          {debugOpen && (
            <>
              <label className="toggle">
                <input type="checkbox" checked={quick} onChange={(e) => setQuick(e.target.checked)} />
                Quick mode (skip read-back for amounts ≤ ₹5,000)
              </label>
              <div className="debug-row">
                <span>voice for {LANGS[uiLang].code}: {hasVoiceFor(LANGS[uiLang].code) ? 'yes' : 'not installed (text shown instead)'}</span>
                <button onClick={resetDemo}>Reset demo data</button>
              </div>
              <pre>{JSON.stringify(debug, null, 2)}</pre>
            </>
          )}
        </section>
      )}

      {showRecords && (
        <Records state={state} uiLang={uiLang} L={L} onClose={() => setShowRecords(false)} />
      )}
      {showKeypad && (
        <Keypad state={state} uiLang={uiLang} L={L} onClose={() => { setShowKeypad(false); fails.current = 0; }} onSave={keypadSave} />
      )}
    </div>
  );
}

function Records({ state, uiLang, L, onClose }) {
  const [open, setOpen] = useState(null);
  const rows = customersWithBalance(state);
  return (
    <div className="sheet" role="dialog" aria-label={L.records}>
      <div className="sheet-head">
        <h2>📒 {L.records}</h2>
        <button onClick={onClose}>{L.close}</button>
      </div>
      <ul className="rec-list">
        {rows.map(({ c, bal }) => {
          const r = buildReminders(state, [c.id], uiLang)[0];
          const entries = state.entries.filter((e) => e.customerId === c.id).sort((a, b) => b.ts - a.ts);
          return (
            <li key={c.id}>
              <button className="rec-row" onClick={() => setOpen(open === c.id ? null : c.id)}>
                <span>{nameFor(c, uiLang)}</span>
                <span className={bal > 0 ? 'credit' : 'payment'}>{rupee(bal)}</span>
              </button>
              {open === c.id && (
                <div className="rec-detail">
                  {entries.map((e) => (
                    <div key={e.id} className="rec-entry">
                      <span>{new Date(e.ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      <span>{e.type === 'credit' ? L.credit : L.payment}{e.items?.length ? ` · ${e.items.join(', ')}` : ''}</span>
                      <span className={e.type === 'credit' ? 'credit' : 'payment'}>{e.type === 'credit' ? '+' : '−'}{rupee(e.amount)}</span>
                    </div>
                  ))}
                  {r && <a className="wa" href={r.url} target="_blank" rel="noreferrer"><span>💬 {L.send}</span></a>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Shown after 3 failed voice attempts (or on demand): pick a customer, punch the amount. */
function Keypad({ state, uiLang, L, onClose, onSave }) {
  const [cid, setCid] = useState(null);
  const [newName, setNewName] = useState('');
  const [amt, setAmt] = useState('');
  const press = (k) => setAmt((a) => (k === '⌫' ? a.slice(0, -1) : (a + k).replace(/^0+/, '').slice(0, 6)));
  const ok = (cid || newName.trim()) && Number(amt) > 0;
  const save = (type) => { if (ok) { onSave({ customerId: cid, newName: cid ? null : newName, type, amount: Number(amt) }); onClose(); } };
  return (
    <div className="sheet" role="dialog" aria-label={L.keypad}>
      <div className="sheet-head">
        <h2>⌨ {L.keypad}</h2>
        <button onClick={onClose}>{L.close}</button>
      </div>
      <div className="kp-customers">
        {state.customers.map((c) => (
          <button key={c.id} className={cid === c.id ? 'on' : ''} onClick={() => { setCid(c.id); setNewName(''); }}>{nameFor(c, uiLang)}</button>
        ))}
        <input placeholder={L.newName} value={newName} onChange={(e) => { setNewName(e.target.value); setCid(null); }} />
      </div>
      <div className="kp-amount">{amt ? rupee(amt) : '₹0'}</div>
      <div className="kp-grid">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}
      </div>
      <div className="kp-actions">
        <button className="credit-btn" disabled={!ok} onClick={() => save('credit')}>+ {L.credit}</button>
        <button className="payment-btn" disabled={!ok} onClick={() => save('payment')}>− {L.payment}</button>
      </div>
    </div>
  );
}
