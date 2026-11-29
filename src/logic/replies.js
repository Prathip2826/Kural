// Spoken replies in Tamil, English and Hindi.
// Tamil replies use Tamil script so the ta-IN voice pronounces them naturally.
import { hasTamil, hasDevanagari, tokenize, keys } from './text.js';

const inr = (n) => Number(n).toLocaleString('en-IN');

export function nameFor(c, lang) {
  if (!c) return '';
  return lang === 'ta' && c.nameTa ? c.nameTa : c.name;
}

const KIND = {
  ta: { credit: 'உதார்', payment: 'வரவு' },
  en: { credit: 'credit', payment: 'payment' },
  hi: { credit: 'उधार', payment: 'जमा' },
};

const balText = {
  ta: (b) => (b > 0 ? `${inr(b)} ரூபாய் பாக்கி` : b < 0 ? `${inr(-b)} ரூபாய் அட்வான்ஸ்` : 'கணக்கு முடிஞ்சது, பாக்கி இல்ல'),
  en: (b) => (b > 0 ? `${inr(b)} rupees pending` : b < 0 ? `${inr(-b)} rupees in advance` : 'account settled, nothing pending'),
  hi: (b) => (b > 0 ? `${inr(b)} रुपये बाकी` : b < 0 ? `${inr(-b)} रुपये एडवांस` : 'हिसाब पूरा, कुछ बाकी नहीं'),
};

const T = {
  ta: {
    confirm_credit: (p) => `${p.name}, ${inr(p.amt)} ரூபாய் உதார். சரியா?`,
    confirm_payment: (p) => `${p.name} கிட்ட ${inr(p.amt)} ரூபாய் வாங்கியது. சரியா?`,
    big_q: (p) => `${inr(p.amt)} ரூபாய், பெரிய தொகை. ${p.name}, ${p.kind}. சரியா? "ஆமா" சொல்லுங்க.`,
    credit_saved: (p) => `${p.name}, ${inr(p.amt)} ரூபாய் உதார் குறிச்சாச்சு. மொத்தம் ${balText.ta(p.bal)}.`,
    payment_saved: (p) => `${p.name}, ${inr(p.amt)} ரூபாய் வாங்கியாச்சு. இப்போ ${balText.ta(p.bal)}.`,
    new_q: (p) => `புது கஸ்டமரா? ${p.name} னு சேவ் பண்ணட்டுமா? ${inr(p.amt)} ரூபாய் ${p.kind}.`,
    new_q_noamt: (p) => `புது கஸ்டமரா? ${p.name} னு சேவ் பண்ணட்டுமா?`,
    pick_q: (p) => `${p.opts.join(' ஆ, ')} ஆ?`,
    not_heard: () => 'சரியா கேக்கல, திரும்ப சொல்லுங்க.',
    yes_no: () => '"ஆமா" இல்லன்னா "இல்ல" சொல்லுங்க.',
    no_amount: () => 'எவ்வளவு ரூபாய்? சொல்லுங்க.',
    no_name: () => 'யாருக்கு? பெயர் சொல்லுங்க.',
    not_found: (p) => `${p.name} னு யாரும் கணக்குல இல்ல.`,
    balance: (p) => `${p.name}, ${balText.ta(p.bal)}.`,
    threshold_list: (p) => `${p.n} பேருக்கு ${inr(p.thr)} ரூபாய்க்கு மேல பாக்கி: ${p.list}.`,
    threshold_none: (p) => `${inr(p.thr)} ரூபாய்க்கு மேல யாருக்கும் பாக்கி இல்ல.`,
    summary: (p) => `இன்னைக்கு ${inr(p.given)} ரூபாய் உதார் கொடுத்திருக்கீங்க, ${inr(p.got)} ரூபாய் வசூல் ஆச்சு. அதிக பாக்கி: ${p.top}. ${p.n} பேருக்கு ரிமைண்டர் அனுப்பலாமா?`,
    summary_clear: (p) => `இன்னைக்கு ${inr(p.given)} ரூபாய் உதார், ${inr(p.got)} ரூபாய் வசூல். யாருக்கும் பாக்கி இல்ல.`,
    reminders_ready: (p) => `${p.n} பேருக்கு ரிமைண்டர் ரெடி. வாட்ஸ்அப் பட்டனை தொடுங்க.`,
    later: () => 'சரி, அப்புறம் அனுப்பலாம்.',
    undo_q: (p) => `கடைசி என்ட்ரி: ${p.name}, ${inr(p.amt)} ரூபாய் ${p.kind}. கேன்சல் பண்ணட்டுமா?`,
    undo_done: (p) => `கேன்சல் பண்ணியாச்சு. ${p.name}, இப்போ ${balText.ta(p.bal)}.`,
    nothing_to_undo: () => 'கேன்சல் பண்ண எந்த என்ட்ரியும் இல்ல.',
    cancelled: () => 'சரி, சேவ் பண்ணல.',
    unknown: () => 'புரியல. இப்படி சொல்லுங்க: "ரமேஷ் அண்ணனுக்கு 250 ரூபாய் உதார்".',
    reminder_msg: (p) => `வணக்கம் ${p.name}, ${p.shop} கடையில் உங்கள் பாக்கி ₹${inr(p.bal)}. வசதிப்படும்போது கொடுங்க. நன்றி 🙏`,
  },
  en: {
    confirm_credit: (p) => `${p.name}, ${inr(p.amt)} rupees credit. Correct?`,
    confirm_payment: (p) => `${p.name} paid ${inr(p.amt)} rupees. Correct?`,
    big_q: (p) => `${inr(p.amt)} rupees is a big amount. ${p.name}, ${p.kind}. Correct? Say "yes".`,
    credit_saved: (p) => `${p.name}, ${inr(p.amt)} rupees credit noted. Total ${balText.en(p.bal)}.`,
    payment_saved: (p) => `${p.name}, ${inr(p.amt)} rupees received. Now ${balText.en(p.bal)}.`,
    new_q: (p) => `New customer? Save as ${p.name}? ${inr(p.amt)} rupees ${p.kind}.`,
    new_q_noamt: (p) => `New customer? Save as ${p.name}?`,
    pick_q: (p) => `${p.opts.join(' or ')}?`,
    not_heard: () => "Sorry, I didn't catch that. Please say it again.",
    yes_no: () => 'Please say "yes" or "no".',
    no_amount: () => 'How many rupees?',
    no_name: () => 'For whom? Please say the name.',
    not_found: (p) => `No customer called ${p.name}.`,
    balance: (p) => `${p.name}, ${balText.en(p.bal)}.`,
    threshold_list: (p) => `${p.n} customers owe more than ${inr(p.thr)} rupees: ${p.list}.`,
    threshold_none: (p) => `Nobody owes more than ${inr(p.thr)} rupees.`,
    summary: (p) => `Today you gave ${inr(p.given)} rupees credit and collected ${inr(p.got)} rupees. Highest pending: ${p.top}. Send reminders to ${p.n} customers?`,
    summary_clear: (p) => `Today: ${inr(p.given)} rupees credit, ${inr(p.got)} rupees collected. Nobody has pending dues.`,
    reminders_ready: (p) => `${p.n} reminders ready. Tap the WhatsApp buttons to send.`,
    later: () => 'Okay, you can send them later.',
    undo_q: (p) => `Last entry: ${p.name}, ${inr(p.amt)} rupees ${p.kind}. Cancel it?`,
    undo_done: (p) => `Cancelled. ${p.name}, now ${balText.en(p.bal)}.`,
    nothing_to_undo: () => 'There is no entry to cancel.',
    cancelled: () => 'Okay, not saved.',
    unknown: () => 'I did not understand. Try: "Ramesh annan 250 rupees credit".',
    reminder_msg: (p) => `Hello ${p.name}, your pending balance at ${p.shop} is ₹${inr(p.bal)}. Please pay when convenient. Thank you 🙏`,
  },
  hi: {
    confirm_credit: (p) => `${p.name}, ${inr(p.amt)} रुपये उधार। सही है?`,
    confirm_payment: (p) => `${p.name} से ${inr(p.amt)} रुपये मिले। सही है?`,
    big_q: (p) => `${inr(p.amt)} रुपये बड़ी रकम है। ${p.name}, ${p.kind}। सही है? "हाँ" बोलिए।`,
    credit_saved: (p) => `${p.name}, ${inr(p.amt)} रुपये उधार लिख लिया। कुल ${balText.hi(p.bal)}।`,
    payment_saved: (p) => `${p.name}, ${inr(p.amt)} रुपये मिल गए। अब ${balText.hi(p.bal)}।`,
    new_q: (p) => `नया ग्राहक? ${p.name} नाम से सेव करूँ? ${inr(p.amt)} रुपये ${p.kind}।`,
    new_q_noamt: (p) => `नया ग्राहक? ${p.name} नाम से सेव करूँ?`,
    pick_q: (p) => `${p.opts.join(' या ')}?`,
    not_heard: () => 'ठीक से सुनाई नहीं दिया, फिर से बोलिए।',
    yes_no: () => '"हाँ" या "नहीं" बोलिए।',
    no_amount: () => 'कितने रुपये? बोलिए।',
    no_name: () => 'किसके लिए? नाम बोलिए।',
    not_found: (p) => `${p.name} नाम का कोई ग्राहक नहीं है।`,
    balance: (p) => `${p.name}, ${balText.hi(p.bal)}।`,
    threshold_list: (p) => `${p.n} लोगों के ${inr(p.thr)} रुपये से ज़्यादा बाकी हैं: ${p.list}।`,
    threshold_none: (p) => `${inr(p.thr)} रुपये से ज़्यादा किसी का बाकी नहीं है।`,
    summary: (p) => `आज आपने ${inr(p.given)} रुपये उधार दिए, ${inr(p.got)} रुपये वसूल हुए। सबसे ज़्यादा बाकी: ${p.top}। ${p.n} लोगों को रिमाइंडर भेजूँ?`,
    summary_clear: (p) => `आज ${inr(p.given)} रुपये उधार, ${inr(p.got)} रुपये वसूल। किसी का बाकी नहीं।`,
    reminders_ready: (p) => `${p.n} रिमाइंडर तैयार हैं। व्हाट्सऐप बटन दबाइए।`,
    later: () => 'ठीक है, बाद में भेज देंगे।',
    undo_q: (p) => `आखिरी एंट्री: ${p.name}, ${inr(p.amt)} रुपये ${p.kind}। कैंसल करूँ?`,
    undo_done: (p) => `कैंसल कर दिया। ${p.name}, अब ${balText.hi(p.bal)}।`,
    nothing_to_undo: () => 'कैंसल करने के लिए कोई एंट्री नहीं है।',
    cancelled: () => 'ठीक है, सेव नहीं किया।',
    unknown: () => 'समझ नहीं आया। ऐसे बोलिए: "रमेश को 250 रुपये उधार"।',
    reminder_msg: (p) => `नमस्ते ${p.name}, ${p.shop} पर आपका बाकी ₹${inr(p.bal)} है। सुविधा से चुका दीजिए। धन्यवाद 🙏`,
  },
};

/**
 * Render a reply. Param values may be:
 *  - a customer object  -> its name in that language
 *  - a function(lang)   -> called with the language
 *  - 'credit'/'payment' under key "kind" -> translated
 */
export function t(key, lang, params = {}) {
  const L = T[lang] ? lang : 'en';
  const p = {};
  for (const [k, v] of Object.entries(params)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'name' in v) p[k] = nameFor(v, L);
    else if (typeof v === 'function') p[k] = v(L);
    else if (k === 'kind') p[k] = KIND[L][v] || v;
    else p[k] = v;
  }
  return T[L][key](p);
}

const TA_MARK = keys(['ku', 'kku', 'annan', 'akka', 'rupaai', 'kuduthaar', 'kuduthanga', 'irukku', 'mela', 'yaar', 'innaikku', 'aama',
  'illa', 'pannu', 'thappu', 'arisi', 'paruppu', 'evvalavu', 'evlo', 'kitta', 'vaangiyachu', 'sollu', 'ennai', 'um']);
const HI_MARK = keys(['ko', 'ne', 'ka', 'hai', 'diye', 'diya', 'kitna', 'kaun', 'aaj', 'haan', 'nahi', 'chawal', 'rupaye', 'bhai', 'se',
  'upar', 'zyada', 'likh', 'mila', 'jama', 'galat', 'udhaar diya']);
const EN_MARK = keys(['paid', 'rupees', 'credit', 'who', 'above', 'today', 'yes', 'no', 'rice', 'how', 'much', 'balance', 'more',
  'than', 'undo', 'give', 'gave', 'owes', 'owe', 'received', 'the', 'for']);

/** Reply in the language the shopkeeper used most; ties go to the selected UI language. */
export function detectReplyLang(text, uiLang = 'ta') {
  if (hasTamil(text)) return 'ta';
  if (hasDevanagari(text)) return 'hi';
  const toks = tokenize(text).map((x) => x.n);
  const count = (list) => toks.filter((x) => list.includes(x)).length;
  const scores = { ta: count(TA_MARK), hi: count(HI_MARK), en: count(EN_MARK) };
  const max = Math.max(scores.ta, scores.hi, scores.en);
  if (max === 0) return uiLang;
  const winners = Object.keys(scores).filter((k) => scores[k] === max);
  return winners.length === 1 ? winners[0] : (winners.includes(uiLang) ? uiLang : winners[0]);
}

export const fmtList = (rows) => (L) => rows.map((r) => `${nameFor(r.c, L)} ${inr(r.bal)}`).join(', ');
