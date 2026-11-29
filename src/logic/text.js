// Text helpers: Tamil / Devanagari -> Latin transliteration, a loose
// "phonetic key" normaliser, and a tokenizer.
//
// Why: Chrome's ta-IN recogniser returns Tamil script ("ரமேஷ் அண்ணனுக்கு"),
// en-IN returns Tanglish ("Ramesh annan ku"), and hi-IN returns Devanagari.
// Everything is converted to Latin and then to a loose key so that all three
// forms of the same word compare equal.

const TA_VOWELS = { 'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ii', 'உ': 'u', 'ஊ': 'uu', 'எ': 'e', 'ஏ': 'ee', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au' };
const TA_CONS = { 'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'nj', 'ட': 't', 'ண': 'n', 'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n', 'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 'sh' };
const TA_SIGNS = { 'ா': 'aa', 'ி': 'i', 'ீ': 'ii', 'ு': 'u', 'ூ': 'uu', 'ெ': 'e', 'ே': 'ee', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au' };
const TA_VIRAMA = '்';

const DV_VOWELS = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri', 'ऑ': 'o' };
const DV_CONS = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h' };
const DV_SIGNS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o' };
const DV_VIRAMA = '्';
const DV_NUKTA = '़';

function translitWord(word) {
  let out = '';
  let endsWithInherentA = false; // for Hindi schwa deletion
  let forceF = false; // Tamil aytham + pa = "f" (ஃபாத்திமா)
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (TA_CONS[ch]) {
      let base = forceF && ch === 'ப' ? 'f' : TA_CONS[ch];
      forceF = false;
      const next = word[i + 1];
      if (next === TA_VIRAMA) { out += base; i++; }
      else if (TA_SIGNS[next]) { out += base + TA_SIGNS[next]; i++; }
      else out += base + 'a';
      endsWithInherentA = false;
    } else if (TA_VOWELS[ch]) { out += TA_VOWELS[ch]; endsWithInherentA = false; }
    else if (ch === 'ஃ') { forceF = word[i + 1] === 'ப'; if (!forceF) out += 'h'; }
    else if (TA_SIGNS[ch] || ch === TA_VIRAMA) { /* stray sign */ }
    else if (DV_CONS[ch]) {
      let j = i + 1;
      if (word[j] === DV_NUKTA) j++;
      let base = DV_CONS[ch];
      if (word[i + 1] === DV_NUKTA) base = { 'ज': 'z', 'फ': 'f', 'क': 'q', 'ड': 'r', 'ढ': 'rh' }[ch] || base;
      const next = word[j];
      if (next === DV_VIRAMA) { out += base; i = j; endsWithInherentA = false; }
      else if (DV_SIGNS[next]) { out += base + DV_SIGNS[next]; i = j; endsWithInherentA = false; }
      else { out += base + 'a'; i = j - 1; endsWithInherentA = true; }
    } else if (DV_VOWELS[ch]) { out += DV_VOWELS[ch]; endsWithInherentA = false; }
    else if (ch === 'ं' || ch === 'ँ') { out += 'n'; endsWithInherentA = false; }
    else if (ch === 'ः') { out += 'h'; endsWithInherentA = false; }
    else if (ch === DV_NUKTA || DV_SIGNS[ch] || ch === DV_VIRAMA) { /* stray sign */ }
    else { out += ch; endsWithInherentA = false; }
  }
  // Hindi: final inherent "a" is not pronounced (रमेश -> ramesh, not ramesha)
  if (endsWithInherentA && out.length > 2) out = out.slice(0, -1);
  return out;
}

/** Transliterate any Tamil / Devanagari in the string to Latin. Latin passes through. */
export function toLatin(str) {
  if (!str) return '';
  return str.normalize('NFC').split(/(\s+)/).map(translitWord).join('');
}

export const hasTamil = (s) => /[஀-௿]/.test(s || '');
export const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s || '');

/**
 * Loose phonetic key. Collapses spelling differences that speech engines and
 * people produce for the same word: th/t/dh/d, b/p, g/k, j/s, o/u, doubled
 * letters, long vowels. Used only for comparison, never for display.
 */
export function norm(s) {
  let x = toLatin(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  x = x.replace(/chh/g, 's').replace(/zh/g, 'l').replace(/sh/g, 's').replace(/ch/g, 's')
    .replace(/th/g, 't').replace(/dh/g, 't').replace(/ph/g, 'p').replace(/bh/g, 'p')
    .replace(/kh/g, 'k').replace(/gh/g, 'k').replace(/jh/g, 's');
  x = x.replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k').replace(/j/g, 's')
    .replace(/z/g, 's').replace(/w/g, 'v').replace(/f/g, 'p').replace(/q/g, 'k')
    .replace(/x/g, 'ks').replace(/c/g, 'k').replace(/o/g, 'u');
  x = x.replace(/([a-z])\1+/g, '$1');
  return x.trim().replace(/\s+/g, ' ');
}

/** Split an utterance into tokens: { orig, latin, n } */
export function tokenize(text) {
  let s = (text || '').normalize('NFC').replace(/₹/g, ' ').replace(/(\d),(?=\d)/g, '$1');
  // separate digits from attached letters: "250க்கு" -> "250 க்கு", "rs250" -> "rs 250"
  s = s.replace(/(\d)(?=[^\d\s])/g, '$1 ').replace(/([^\d\s])(?=\d)/g, '$1 ');
  return s.split(/[\s,.!?।;:"'()\-–—/]+/).filter(Boolean).map((orig) => {
    const latin = toLatin(orig).toLowerCase().replace(/[^a-z0-9]/g, '');
    return { orig, latin, n: norm(latin) };
  }).filter((t) => t.latin.length > 0);
}

/** Make a list of raw keywords comparable with token.n */
export const keys = (arr) => arr.map(norm);

/** token.n matches a keyword exactly, or by prefix for keywords of `minPrefix`+ chars */
export function matchesKey(n, list, minPrefix = 5) {
  for (const k of list) {
    if (n === k) return true;
    if (k.length >= minPrefix && n.startsWith(k)) return true;
  }
  return false;
}

export const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
