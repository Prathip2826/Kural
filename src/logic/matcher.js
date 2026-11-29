// Fuzzy customer matching: handles accents, misheard letters and
// Tamil-script vs English spellings ("ரமேஷ்" == "Ramesh" == "Rameshu").
import { norm, tokenize } from './text.js';

export function lev(a, b) {
  if (a === b) return 0;
  const m = a.length; const n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

const tolerance = (s) => (s.length <= 3 ? 0 : s.length <= 6 ? 1 : 2);
export const HONORIFICS = new Set(['annan', 'anna', 'anne', 'akka', 'amma', 'sir', 'madam', 'bhai', 'bhaiya', 'didi', 'thambi',
  'mama', 'maama', 'paati', 'thatha', 'aunty', 'uncle', 'ji', 'chithi', 'periyappa'].map(norm));

/**
 * @param {string[]} nameTokens Latin tokens from the parser
 * @returns {{status:'match', customer} | {status:'ambiguous', candidates} | {status:'none'}}
 */
export function matchCustomer(nameTokens, customers) {
  const s = nameTokens.map(norm).filter(Boolean);
  if (!s.length) return { status: 'none' };
  const scored = [];
  for (const c of customers) {
    const ct = norm(c.name).split(' ');
    const d1 = lev(s[0], ct[0]);
    if (d1 > tolerance(ct[0])) continue;
    let score = d1;
    if (s[1]) {
      if (ct[1]) {
        const d2 = lev(s[1], ct[1]);
        if (d2 > tolerance(ct[1])) continue; // "Ramesh annan" must not match "Ramesh Kumar"
        score += d2;
      } else if (!HONORIFICS.has(s[1])) score += 1;
    }
    scored.push({ c, score });
  }
  if (!scored.length) return { status: 'none' };
  scored.sort((a, b) => a.score - b.score);
  if (scored.length === 1) return { status: 'match', customer: scored[0].c };
  const best = scored[0].score;
  const tied = scored.filter((x) => x.score === best);
  if (tied.length === 1 && (scored[1].score - best >= 2 || (best === 0 && s.length > 1))) {
    return { status: 'match', customer: scored[0].c };
  }
  return { status: 'ambiguous', candidates: scored.slice(0, 3).map((x) => x.c) };
}

const ORDINALS = [
  ['mudhal', 'modhal', 'first', 'pehla', 'pehle', 'onnu', 'one'],
  ['rendaavadhu', 'irandaavadhu', 'second', 'doosra', 'dusra', 'rendu', 'two'],
  ['moonaavadhu', 'third', 'teesra', 'moonu', 'three'],
].map((l) => l.map(norm));

/** One-word answer to "Ramesh annan aa, Ramesh Kumar aa?" */
export function pickFromAnswer(text, candidates) {
  const ans = tokenize(text).map((t) => t.n);
  for (let i = 0; i < Math.min(candidates.length, ORDINALS.length); i++) {
    if (ans.some((a) => ORDINALS[i].includes(a))) return candidates[i];
  }
  const tokenLists = candidates.map((c) => norm(c.name).split(' '));
  const shared = tokenLists.reduce((acc, l) => acc.filter((x) => l.includes(x)));
  let best = null; let bestScore = Infinity;
  candidates.forEach((c, i) => {
    const distinct = tokenLists[i].filter((x) => !shared.includes(x));
    for (const d of distinct) for (const a of ans) {
      // strip Tanglish/Tamil question marker: "annan aa" or "annana"
      const a2 = a.endsWith('a') && a.length > 3 && !d.endsWith('a') ? a.slice(0, -1) : a;
      const sc = Math.min(lev(a, d), lev(a2, d));
      if (sc <= tolerance(d) && sc < bestScore) { best = c; bestScore = sc; }
    }
  });
  return best;
}
