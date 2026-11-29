// Turns one utterance into a structured command.
// Works on Tamil script, Tanglish, English, Hindi and mixes of them.
import { tokenize, keys, matchesKey, norm } from './text.js';
import { numberGroups } from './numbers.js';

// ---- keyword lists (raw spellings; normalised at load) -------------------
const PAY_STRONG = keys(['kuduthaar', 'kuduthar', 'kudutharu', 'kuduthaan', 'kuduthan', 'kuduthanga', 'kuduthutaar',
  'kattinaar', 'kattinar', 'kattitaar', 'kattittaanga', 'paid', 'pays', 'payment', 'jama', 'vaangiyachu', 'vaangiyaachu',
  'vaangitten', 'vaangiten', 'received', 'receive', 'returned', 'settled', 'settle', 'vasool', 'vasul', 'mila', 'mile', 'mil', 'chukaya']);
const PAY_WEAK = keys(['diye', 'die', 'diya', 'diyaa', 'de', 'gave', 'pay']);
const CREDIT = keys(['udhaar', 'udhar', 'udaar', 'udhaari', 'kadan', 'credit', 'likh', 'likho', 'likhlo', 'ezhuthu', 'ezhudhu',
  'eluthu', 'note', 'kanakku', 'liya', 'liye', 'vaanginaar', 'vaanginar']);
const UNDO = keys(['cancel', 'kansal', 'kensal', 'undo', 'thappu', 'galat', 'delete', 'remove', 'rathu', 'ratthu', 'hatao', 'mitao']);
const SUMMARY = keys(['summary', 'sammary', 'samari', 'summery', 'hisaab', 'hisab', 'report']);
const TODAY = keys(['innaikku', 'inniki', 'innikku', 'indru', 'today', 'aaj']);
const TOTALISH = keys(['kanakku', 'total', 'evlo', 'kitna', 'mothama']);
const ABOVE = keys(['mela', 'mel', 'mele', 'above', 'over', 'more', 'jyada', 'zyada', 'zyaada', 'adhik', 'upar', 'thaandi']);
const WHO = keys(['yaar', 'yaaru', 'yaarukku', 'evanga', 'who', 'kaun', 'kis', 'kiske', 'kinke', 'list', 'customers', 'perukku', 'pending', 'baaki', 'bakki']);
const BALANCE = keys(['evvalavu', 'evlo', 'evalo', 'evvalo', 'how', 'much', 'kitna', 'kitne', 'balance', 'baaki', 'baki', 'bakki', 'pending']);
export const YES = keys(['aama', 'aamaa', 'aamam', 'ama', 'yes', 'yeah', 'ya', 'haan', 'han', 'haa', 'ha', 'ok', 'okay', 'oke', 'sari', 'seri',
  'correct', 'save', 'pannu', 'pannunga', 'theek', 'thik', 'bilkul', 'sure', 'confirm', 'anuppu', 'bhejo', 'send']);
export const NO = keys(['illa', 'illai', 'ille', 'no', 'nope', 'nahi', 'nahin', 'na', 'vendam', 'venam', 'venda', 'wrong', 'cancel', 'kansal', 'kensal', 'thappu', 'galat', 'mat']);

const RUPEE = keys(['rupaai', 'rupai', 'rupees', 'rupee', 'rupay', 'rupa', 'rs', 'ru', 'ruva', 'ruba', 'rubai', 'rupaye', 'rupiya', 'rupiye', 'inr', 'bucks']);
const QTY_UNITS = keys(['kilo', 'kg', 'kilos', 'litre', 'liter', 'litres', 'packet', 'packets', 'gram', 'grams', 'dozen', 'piece', 'pieces', 'bottle', 'paakettu']);
const FILLERS = keys(['ku', 'kku', 'ukku', 'ko', 'ka', 'ki', 'ke', 'ne', 'se', 'kitta', 'kitte', 'um', 'and', 'aur', 'la', 'le', 'oda',
  'per', 'for', 'to', 'from', 'of', 'the', 'a', 'an', 'give', 'given', 'i', 'naan', 'nan', 'en', 'my', 'mera', 'maine', 'ippo', 'ippa',
  'now', 'ab', 'avar', 'avaru', 'ivar', 'ivaru', 'is', 'he', 'she', 'has', 'have', 'irukku', 'iruku', 'hai', 'hain', 'sollu', 'sollunga',
  'karo', 'kar', 'dena', 'vanthu', 'vandhu', 'came', 'rice', 'items', 'item', 'saamaan', 'saaman', 'porul', 'saamaanam',
  'vaangi', 'vaangina', 'ellam', 'total', 'adhu', 'athu', 'idhu', 'ithu', 'that', 'this', 'yeh', 'woh', 'please', 'konjam',
  'ellarukkum', 'yaar', 'mothama', 'ah', 'aa', 'o', 'hmm', 'enna', 'what', 'tell', 'me', 'sollu', 'bolo', 'batao']);

// Canonical items. Tamil script, Tanglish, English and Hindi map to one id.
const ITEMS_RAW = {
  rice: ['arisi', 'rice', 'chawal', 'chaawal'],
  dal: ['paruppu', 'dal', 'daal', 'dhal', 'thuvaram'],
  oil: ['ennai', 'ennei', 'enney', 'oil', 'tel', 'tael'],
  sugar: ['sakkarai', 'sarkarai', 'sugar', 'cheeni', 'chini'],
  milk: ['paal', 'milk', 'doodh', 'dudh'],
  tea: ['tea', 'chai', 'theyilai', 'tee'],
  coffee: ['coffee', 'kaapi', 'kapi'],
  salt: ['uppu', 'salt', 'namak'],
  atta: ['atta', 'aata', 'maavu', 'flour', 'godhumai'],
  soap: ['soap', 'soppu', 'sopu', 'saabun', 'sabun'],
  egg: ['muttai', 'egg', 'eggs', 'anda', 'ande'],
  biscuit: ['biscuit', 'biskut', 'biscuits'],
  bread: ['bread', 'rotti'],
  onion: ['vengayam', 'onion', 'onions', 'pyaaz', 'pyaj'],
  tomato: ['thakkali', 'tomato', 'tamatar'],
  rava: ['rava', 'ravai', 'sooji', 'suji'],
};
const ITEMS = Object.entries(ITEMS_RAW).map(([id, words]) => [id, keys(words)]);

export function itemOf(n) {
  for (const [id, list] of ITEMS) if (matchesKey(n, list, 4)) return id;
  return null;
}

const ALL_KEYWORDS = [PAY_STRONG, PAY_WEAK, CREDIT, UNDO, SUMMARY, TODAY, TOTALISH, ABOVE, WHO, BALANCE, YES, NO, RUPEE, QTY_UNITS, FILLERS];
function isKeyword(n) {
  return ALL_KEYWORDS.some((list) => matchesKey(n, list));
}

const has = (tokens, list) => tokens.some((t) => matchesKey(t.n, list));

// Strip Tamil/Tanglish case suffixes from a name token ("annanukku" -> "annan").
function stripSuffixLatin(s) {
  if (s.length > 6 && s.endsWith('ukku')) return s.slice(0, -4);
  if (s.length > 5 && s.endsWith('kku')) return s.slice(0, -3);
  if (s.length > 5 && s.endsWith('kitta')) return s.slice(0, -5);
  if (s.length > 4 && s.endsWith('ku')) return s.slice(0, -2);
  return s;
}
function stripSuffixTamil(s) {
  if (s.endsWith('ுக்கு')) return s.slice(0, -'ுக்கு'.length) + '்';
  if (s.endsWith('க்கு')) return s.slice(0, -'க்கு'.length);
  if (s.endsWith('கிட்ட')) return s.slice(0, -'கிட்ட'.length);
  return s;
}

/** Pick the money amount among number groups. */
function pickAmount(groups, tokens) {
  const candidates = groups.filter((g) => {
    const next = tokens[g.end + 1];
    return !(next && matchesKey(next.n, QTY_UNITS)); // "2 kilo" is a quantity, not money
  });
  if (!candidates.length) return null;
  const nearRupee = candidates.filter((g) => {
    const next = tokens[g.end + 1]; const prev = tokens[g.start - 1];
    return (next && matchesKey(next.n, RUPEE)) || (prev && matchesKey(prev.n, RUPEE));
  });
  const pool = nearRupee.length ? nearRupee : candidates;
  return pool.reduce((a, b) => (b.value > a.value ? b : a));
}

export function parseYesNo(tokens) {
  for (const t of tokens) {
    if (YES.includes(t.n)) return 'yes';
    if (NO.includes(t.n)) return 'no';
  }
  return null;
}

/**
 * Parse an utterance.
 * @returns {{intent, amount, items, nameTokens, nameOrig, yesNo, tokens}}
 */
export function parse(text) {
  const tokens = tokenize(text);
  const groups = numberGroups(tokens);
  const amountGroup = pickAmount(groups, tokens);
  const amount = amountGroup ? amountGroup.value : null;
  const inGroup = new Set();
  for (const g of groups) for (let i = g.start; i <= g.end; i++) inGroup.add(i);

  // items
  const items = [];
  const itemIdx = new Set();
  tokens.forEach((t, i) => {
    if (inGroup.has(i)) return;
    const id = itemOf(t.n);
    if (id) { itemIdx.add(i); if (!items.includes(id)) items.push(id); }
  });

  // name: first run of up-to-3 consecutive "unknown" tokens
  const isNameTok = (t, i) => !inGroup.has(i) && !itemIdx.has(i) && t.latin.length >= 2 && !/^\d+$/.test(t.latin)
    && !isKeyword(norm(stripSuffixLatin(t.latin))) && !isKeyword(t.n);
  let nameTokens = [];
  let nameOrigParts = [];
  for (let i = 0; i < tokens.length; i++) {
    if (isNameTok(tokens[i], i)) {
      let j = i;
      while (j < tokens.length && j - i < 3 && isNameTok(tokens[j], j)) {
        nameTokens.push(stripSuffixLatin(tokens[j].latin));
        nameOrigParts.push(stripSuffixTamil(tokens[j].orig));
        j++;
      }
      break;
    }
  }
  nameTokens = nameTokens.filter((s) => s.length >= 2);
  const nameOrig = nameOrigParts.length ? nameOrigParts.join(' ') : null;

  // intent
  let intent = 'unknown';
  const strongPay = has(tokens, PAY_STRONG);
  const credit = has(tokens, CREDIT);
  const weakPay = has(tokens, PAY_WEAK) && !credit && !tokens.some((t) => t.n === 'ku' || t.n === 'kku' || t.n === norm('ko'));
  if (has(tokens, UNDO) && !amount) intent = 'undo';
  else if (has(tokens, SUMMARY) || (has(tokens, TODAY) && has(tokens, TOTALISH) && !nameTokens.length)) intent = 'summary';
  else if (amount && has(tokens, ABOVE) && (has(tokens, WHO) || !nameTokens.length)) intent = 'threshold';
  else if (amount && (strongPay || weakPay)) intent = 'payment';
  else if (amount) intent = 'credit';
  else if (nameTokens.length && strongPay) intent = 'payment'; // amount missing -> engine asks "evvalavu?"
  else if (nameTokens.length && credit) intent = 'credit';
  else if (nameTokens.length && (has(tokens, BALANCE) || tokens.length <= 3)) intent = 'balance';

  return {
    intent,
    amount,
    items,
    nameTokens,
    nameOrig,
    yesNo: parseYesNo(tokens),
    tokens: tokens.map((t) => t.n),
  };
}
