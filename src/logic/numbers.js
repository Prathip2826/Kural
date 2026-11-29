// Spoken-number parsing for Tamil, English and Hindi.
// "250", "irunooru ainbadhu", "இருநூற்று ஐம்பது", "two fifty",
// "two hundred and fifty", "rendu aayiram" all work.
import { norm } from './text.js';

const EXACT_RAW = {
  1: ['onnu', 'ondru', 'onru', 'oru', 'one', 'ek'],
  2: ['rendu', 'randu', 'irandu', 'two'],
  3: ['moonu', 'moondru', 'munru', 'three', 'tiin'],
  4: ['naalu', 'naangu', 'four', 'chaar', 'char'],
  5: ['anju', 'ainthu', 'aindhu', 'five', 'paanch', 'panch'],
  6: ['aaru', 'six'],
  7: ['ezhu', 'seven'],
  8: ['ettu', 'eight'],
  9: ['ombodhu', 'onbadhu', 'onpathu', 'nine'],
  10: ['pathu', 'paththu', 'ten', 'das'],
  11: ['eleven', 'pathinonnu'], 12: ['twelve', 'pannendu', 'pannirendu'],
  13: ['thirteen', 'pathimoonu'], 14: ['fourteen', 'pathinaalu'],
  15: ['fifteen', 'pathinanju', 'pathinainthu'], 16: ['sixteen', 'pathinaaru'],
  17: ['seventeen', 'pathinezhu'], 18: ['eighteen', 'pathinettu'], 19: ['nineteen', 'pathombodhu'],
  20: ['twenty', 'iruvathu', 'irupathu', 'bees'], 25: ['pachees'],
  30: ['thirty', 'muppathu'], 40: ['forty', 'naarpathu'],
  50: ['fifty', 'aimpathu', 'ainbadhu', 'ambathu', 'pachaas'],
  60: ['sixty', 'arubathu'], 70: ['seventy', 'ezhubathu'],
  80: ['eighty', 'enbathu', 'embathu'], 90: ['ninety', 'thonnooru'],
  100: ['nooru', 'hundred', 'sau'],
  1000: ['aayiram', 'thousand', 'hazaar', 'hazar'],
  100000: ['lakh', 'laksham', 'latcham'],
  200: ['irunooru'], 300: ['munnooru'], 400: ['naanooru'], 500: ['ainooru', 'ainnooru'],
  600: ['aranooru'], 700: ['ezhunooru'], 800: ['ennooru'], 900: ['thollaayiram'],
  2000: ['rendaayiram', 'irandaayiram'], 3000: ['moovaayiram'], 4000: ['naalaayiram'],
  5000: ['anjaayiram', 'ainthaayiram'], 10000: ['pathaayiram'],
};

// Prefix stems for Tamil compound forms ("irunootri", "aayirathu", "aimpathanju"...)
const STEMS_RAW = [
  [100, 'nutr'], [1000, 'ayira'], [200, 'irunu'], [300, 'munur'], [300, 'munut'],
  [400, 'nanur'], [400, 'nalunu'], [500, 'ainur'], [500, 'ainut'], [600, 'aranu'],
  [700, 'elunu'], [800, 'enur'], [800, 'enut'], [900, 'tulay'],
  [2000, 'rentay'], [2000, 'irantay'], [3000, 'muvay'], [4000, 'nalay'],
  [5000, 'ansay'], [5000, 'aintay'], [10000, 'patay'],
  [20, 'iruvat'], [20, 'irupat'], [30, 'mupat'], [40, 'narpat'], [40, 'nalpat'],
  [50, 'aimpat'], [50, 'ainpat'], [50, 'ampat'], [60, 'arupat'], [70, 'elupat'],
  [80, 'enpat'], [80, 'empat'], [90, 'tunur'],
];

const EXACT = new Map();
for (const [v, words] of Object.entries(EXACT_RAW)) for (const w of words) EXACT.set(norm(w), Number(v));
const STEMS = STEMS_RAW.map(([v, s]) => [v, norm(s)]).sort((a, b) => b[1].length - a[1].length);
const MULT_WORDS = new Set(['nooru', 'hundred', 'sau', 'aayiram', 'thousand', 'hazaar', 'hazar', 'lakh', 'laksham', 'latcham'].map(norm));

function kindOf(v, n) {
  if (v === 100 && (MULT_WORDS.has(n) || n.startsWith('nutr'))) return 'hund';
  if (v === 1000 && (MULT_WORDS.has(n) || n.startsWith('ayira'))) return 'thou';
  if (v === 100000) return 'lakh';
  if (v < 10) return 'unit';
  if (v < 20) return 'teen';
  if (v < 100) return 'tens';
  return 'value';
}

/** Look up one normalised token. Returns { v, kind } or null. */
export function lookupNumber(n) {
  if (/^\d+$/.test(n)) return { v: Number(n), kind: 'digit' };
  if (EXACT.has(n)) { const v = EXACT.get(n); return { v, kind: kindOf(v, n) }; }
  for (const [v, s] of STEMS) {
    if (n.startsWith(s) && n.length - s.length <= 4) return { v, kind: kindOf(v, n) };
  }
  return null;
}

const CONNECTORS = new Set(['and', 'um', 'aur'].map(norm));

/**
 * Find number groups in a token list.
 * Returns [{ value, start, end, digit }]
 */
export function numberGroups(tokens) {
  const groups = [];
  let cur = null;
  const close = () => {
    if (cur) groups.push({ value: cur.total + cur.current, start: cur.start, end: cur.end, digit: false });
    cur = null;
  };
  for (let i = 0; i < tokens.length; i++) {
    const num = lookupNumber(tokens[i].n);
    if (!num) {
      if (cur && CONNECTORS.has(tokens[i].n) && tokens[i + 1] && lookupNumber(tokens[i + 1].n)?.kind !== 'digit' && lookupNumber(tokens[i + 1].n)) continue;
      close();
      continue;
    }
    if (num.kind === 'digit') { close(); groups.push({ value: num.v, start: i, end: i, digit: true }); continue; }
    if (!cur) cur = { total: 0, current: 0, last: null, start: i, end: i };
    const { v, kind } = num;
    if (kind === 'hund') cur.current = (cur.current || 1) * 100;
    else if (kind === 'thou') { cur.total += (cur.current || 1) * 1000; cur.current = 0; }
    else if (kind === 'lakh') { cur.total += (cur.current || 1) * 100000; cur.current = 0; }
    else if ((kind === 'tens' || kind === 'teen') && (cur.last === 'unit' || cur.last === 'teen') && cur.current > 0 && cur.current < 20) {
      cur.current = cur.current * 100 + v; // Indian style: "two fifty" = 250, "twelve fifty" = 1250
    } else cur.current += v;
    cur.last = kind;
    cur.end = i;
  }
  close();
  return groups.filter((g) => g.value > 0);
}
