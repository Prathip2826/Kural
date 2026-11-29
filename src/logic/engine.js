// The conversation engine. Pure: (utterance, context) -> (new state, reply, follow-up question).
// The React UI only handles mic/speaker and rendering; all decisions live here, which is
// why the whole voice flow can be unit-tested in Node (see tests/).
import { parse } from './parser.js';
import { matchCustomer, pickFromAnswer } from './matcher.js';
import * as S from './store.js';
import { t, detectReplyLang, nameFor, fmtList } from './replies.js';
import { titleCase, hasTamil } from './text.js';

export const BIG_AMOUNT = 5000;
const YES_NO_TYPES = new Set(['confirm', 'new', 'undo', 'reminders']);

function reply(key, lang, params) {
  return { key, lang, text: t(key, lang, params), sub: lang === 'en' ? null : t(key, 'en', params) };
}

function res(env, key, params = {}, extra = {}) {
  const pending = extra.pending ?? null;
  return {
    state: extra.state ?? env.state,
    pending,
    reply: reply(key, env.lang, params),
    cards: extra.cards ?? null,
    reminders: extra.reminders ?? null,
    saved: extra.saved ?? null,
    failed: !!extra.failed,
    choices: pending ? (pending.type === 'pick' ? pending.candidateIds : YES_NO_TYPES.has(pending.type) ? 'yesno' : null) : null,
  };
}

const card = (state, c) => ({ id: c.id, name: c.name, nameTa: c.nameTa, bal: S.balanceOf(state, c.id) });

function draftDisplayName(draft) {
  // "rameesh annan" (from Tamil script) -> "Ramesh Annan"
  const pretty = draft.nameTokens.join(' ').replace(/ee/g, 'e').replace(/ii/g, 'i').replace(/oo/g, 'o').replace(/uu/g, 'u');
  return titleCase(pretty);
}

function newCustomerShape(draft) {
  return { name: draftDisplayName(draft), nameTa: draft.nameOrig && hasTamil(draft.nameOrig) ? draft.nameOrig : undefined };
}

// ---------------------------------------------------------------------------

export function handle(text, ctx) {
  const parsed = parse(text);
  const lang = detectReplyLang(text, ctx.uiLang || 'ta');
  const env = { ...ctx, now: ctx.now ?? Date.now(), lang, parsed, text };
  let out = ctx.pending ? handlePending(env, ctx.pending) : null;
  if (!out) out = handleFresh(env);
  return { ...out, parsed, lang };
}

function handleFresh(env) {
  const { parsed: p, state } = env;
  switch (p.intent) {
    case 'undo': {
      const last = S.lastEntry(state);
      if (!last) return res(env, 'nothing_to_undo');
      const c = S.getCustomer(state, last.customerId);
      return res(env, 'undo_q', { name: c, amt: last.amount, kind: last.type }, { pending: { type: 'undo', entryId: last.id } });
    }
    case 'summary': {
      const { given, got } = S.todayTotals(state, env.now);
      const pend = S.customersWithBalance(state).filter((x) => x.bal > 0);
      if (!pend.length) return res(env, 'summary_clear', { given, got });
      return res(env, 'summary', { given, got, top: fmtList(pend.slice(0, 3)), n: pend.length }, {
        pending: { type: 'reminders', ids: pend.map((x) => x.c.id) },
        cards: pend.map((x) => card(state, x.c)),
      });
    }
    case 'threshold': {
      const thr = p.amount;
      const list = S.customersWithBalance(state).filter((x) => x.bal > thr);
      if (!list.length) return res(env, 'threshold_none', { thr }, { cards: [] });
      return res(env, 'threshold_list', { thr, n: list.length, list: fmtList(list) }, { cards: list.map((x) => card(state, x.c)) });
    }
    case 'credit':
    case 'payment':
    case 'balance':
      return proceed(env, { type: p.intent, amount: p.amount, items: p.items, nameTokens: p.nameTokens, nameOrig: p.nameOrig, text: env.text });
    default:
      return res(env, 'unknown', {}, { failed: true });
  }
}

/** Resolve name + amount, then confirm or save. */
function proceed(env, draft) {
  if (!draft.customerId && !draft.nameTokens?.length) return res(env, 'no_name', {}, { pending: { type: 'need_name', draft } });
  if (draft.type !== 'balance' && !draft.amount) return res(env, 'no_amount', {}, { pending: { type: 'need_amount', draft } });
  if (!draft.customerId) {
    const m = matchCustomer(draft.nameTokens, env.state.customers);
    if (m.status === 'ambiguous') {
      return res(env, 'pick_q', { opts: (L) => m.candidates.map((c) => nameFor(c, L)) },
        { pending: { type: 'pick', draft, candidateIds: m.candidates.map((c) => c.id) } });
    }
    if (m.status === 'none') {
      const shape = newCustomerShape(draft);
      if (draft.type === 'balance') return res(env, 'not_found', { name: shape });
      return res(env, 'new_q', { name: shape, amt: draft.amount, kind: draft.type }, { pending: { type: 'new', draft } });
    }
    draft = { ...draft, customerId: m.customer.id };
  }
  return confirmOrSave(env, draft, false);
}

function confirmOrSave(env, draft, confirmed) {
  const c = S.getCustomer(env.state, draft.customerId);
  if (draft.type === 'balance') {
    return res(env, 'balance', { name: c, bal: S.balanceOf(env.state, c.id) }, { cards: [card(env.state, c)] });
  }
  if (draft.amount > BIG_AMOUNT && !draft.bigOk) {
    return res(env, 'big_q', { name: c, amt: draft.amount, kind: draft.type }, { pending: { type: 'confirm', draft, big: true } });
  }
  if (!confirmed && !env.quick) {
    return res(env, draft.type === 'credit' ? 'confirm_credit' : 'confirm_payment', { name: c, amt: draft.amount },
      { pending: { type: 'confirm', draft } });
  }
  return save(env, draft);
}

function save(env, draft) {
  const { state, entry } = S.addEntry(env.state, {
    customerId: draft.customerId, type: draft.type, amount: draft.amount, items: draft.items || [], text: draft.text, now: env.now,
  });
  const c = S.getCustomer(state, draft.customerId);
  const bal = S.balanceOf(state, c.id);
  return res({ ...env, state }, draft.type === 'credit' ? 'credit_saved' : 'payment_saved', { name: c, amt: draft.amount, bal },
    { state, cards: [card(state, c)], saved: entry });
}

/** A brand-new full command while a question is open replaces the question. */
function isStandalone(p) {
  return ['summary', 'threshold', 'undo'].includes(p.intent)
    || (['credit', 'payment'].includes(p.intent) && p.amount && p.nameTokens.length > 0);
}

function reprompt(env, pending) {
  if (pending.type === 'pick') {
    const cands = pending.candidateIds.map((id) => S.getCustomer(env.state, id));
    return res(env, 'pick_q', { opts: (L) => cands.map((c) => nameFor(c, L)) }, { pending, failed: true });
  }
  const key = pending.type === 'need_name' ? 'no_name' : pending.type === 'need_amount' ? 'no_amount' : 'yes_no';
  return res(env, key, {}, { pending, failed: true });
}

function handlePending(env, pending) {
  const p = env.parsed;
  const yn = p.yesNo;
  if (!yn && isStandalone(p) && !(pending.type === 'undo' && p.intent === 'undo')) return null;

  switch (pending.type) {
    case 'confirm': {
      // "illa, 350" -> correct the amount and ask again
      if (p.amount && p.amount !== pending.draft.amount && yn !== 'yes') {
        return confirmOrSave(env, { ...pending.draft, amount: p.amount, bigOk: false }, false);
      }
      if (yn === 'yes') return confirmOrSave(env, { ...pending.draft, bigOk: pending.big || pending.draft.bigOk }, true);
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    case 'new': {
      if (yn === 'yes') {
        const { state, customer } = S.addCustomer(env.state, newCustomerShape(pending.draft));
        return confirmOrSave({ ...env, state }, { ...pending.draft, customerId: customer.id }, true);
      }
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    case 'pick': {
      const cands = pending.candidateIds.map((id) => S.getCustomer(env.state, id)).filter(Boolean);
      const chosen = pickFromAnswer(env.text, cands);
      if (chosen) return proceed(env, { ...pending.draft, customerId: chosen.id });
      if (yn === 'no' && pending.draft.type !== 'balance') {
        const shape = newCustomerShape(pending.draft);
        return res(env, 'new_q', { name: shape, amt: pending.draft.amount, kind: pending.draft.type }, { pending: { type: 'new', draft: pending.draft } });
      }
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    case 'undo': {
      if (yn === 'yes' || p.intent === 'undo') {
        const entry = env.state.entries.find((e) => e.id === pending.entryId);
        if (!entry) return res(env, 'nothing_to_undo');
        const state = S.removeEntry(env.state, entry.id);
        const c = S.getCustomer(state, entry.customerId);
        return res({ ...env, state }, 'undo_done', { name: c, bal: S.balanceOf(state, c.id) }, { state, cards: [card(state, c)] });
      }
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    case 'reminders': {
      if (yn === 'yes') {
        const reminders = buildReminders(env.state, pending.ids, env.lang);
        return res(env, 'reminders_ready', { n: reminders.length }, { reminders });
      }
      if (yn === 'no') return res(env, 'later');
      return reprompt(env, pending);
    }
    case 'need_name': {
      if (p.nameTokens.length) return proceed(env, { ...pending.draft, nameTokens: p.nameTokens, nameOrig: p.nameOrig });
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    case 'need_amount': {
      if (p.amount) return proceed(env, { ...pending.draft, amount: p.amount });
      if (yn === 'no') return res(env, 'cancelled');
      return reprompt(env, pending);
    }
    default:
      return null;
  }
}

/** Polite reminder per customer + a wa.me link prefilled with the text. */
export function buildReminders(state, ids, lang = 'ta') {
  const shop = state.settings?.shopName || 'our shop';
  return ids.map((id) => S.getCustomer(state, id)).filter(Boolean).map((c) => {
    const bal = S.balanceOf(state, c.id);
    const L = c.lang || lang;
    const text = t('reminder_msg', L, { name: c, shop, bal });
    const phone = (c.phone || '').replace(/\D/g, '');
    return { id: c.id, name: c.name, nameTa: c.nameTa, bal, text, url: `https://wa.me/${phone}?text=${encodeURIComponent(text)}` };
  }).filter((r) => r.bal > 0);
}

/** Manual fallback (number pad): save without voice. */
export function saveDirect(ctx, { customerId, newName, type, amount }) {
  let state = ctx.state;
  let id = customerId;
  if (!id && newName) {
    const r = S.addCustomer(state, { name: titleCase(newName.trim()) });
    state = r.state; id = r.customer.id;
  }
  const env = { ...ctx, state, now: ctx.now ?? Date.now(), lang: ctx.uiLang || 'ta', text: '(keypad)' };
  return { ...save(env, { customerId: id, type, amount, items: [], text: '(keypad)' }), parsed: null, lang: env.lang };
}

/** A canned "didn't hear you" reply for the UI. */
export const notHeardReply = (lang) => reply('not_heard', lang, {});
