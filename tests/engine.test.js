// End-to-end tests of the voice conversation, without a browser.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, buildReminders } from '../src/logic/engine.js';
import { seedState, balanceOf, todayTotals } from '../src/logic/store.js';
import { parse } from '../src/logic/parser.js';
import { lookupNumber, numberGroups } from '../src/logic/numbers.js';
import { tokenize } from '../src/logic/text.js';

/** Tiny conversation driver */
function convo(uiLang = 'ta', quick = false) {
  let ctx = { state: seedState(), pending: null, uiLang, quick };
  return {
    say(text) {
      const out = handle(text, ctx);
      ctx = { ...ctx, state: out.state, pending: out.pending };
      return out;
    },
    get state() { return ctx.state; },
    get pending() { return ctx.pending; },
  };
}

const amountOf = (s) => parse(s).amount;

test('numbers: digits, Tamil, Tamil script, English, Hindi', () => {
  assert.equal(amountOf('250'), 250);
  assert.equal(amountOf('irunooru ainbadhu'), 250);
  assert.equal(amountOf('இருநூற்று ஐம்பது'), 250);
  assert.equal(amountOf('two fifty'), 250);
  assert.equal(amountOf('two hundred and fifty'), 250);
  assert.equal(amountOf('one thousand five hundred'), 1500);
  assert.equal(amountOf('rendu aayiram'), 2000);
  assert.equal(amountOf('aayirathu irunooru'), 1200);
  assert.equal(amountOf('twelve fifty'), 1250);
  assert.equal(amountOf('nooru'), 100);
  assert.equal(amountOf('ainooru'), 500);
  assert.equal(amountOf('पांच सौ'), 500);
  assert.equal(amountOf('2,500 rupees'), 2500);
  assert.equal(amountOf('2 kilo arisi 120 rupaai'), 120, 'quantity is not money');
  assert.equal(lookupNumber('arun'), null, 'names are not numbers');
  assert.deepEqual(numberGroups(tokenize('Arun')), []);
});

test('Round 1 script, Tanglish: credit -> confirm -> saved with running total', () => {
  const c = convo();
  let out = c.say('Ramesh annan ku 250 rupaai udhaar, arisi um paruppum');
  assert.equal(out.reply.key, 'confirm_credit');
  assert.equal(out.pending.type, 'confirm');
  assert.deepEqual(out.pending.draft.items, ['rice', 'dal']);
  out = c.say('aama');
  assert.equal(out.reply.key, 'credit_saved');
  assert.equal(balanceOf(c.state, 'c1'), 640);
  assert.match(out.reply.text, /640/);
  assert.match(out.reply.sub, /Ramesh Annan, 250 rupees credit noted\. Total 640 rupees pending/);
});

test('Tamil script from the ta-IN recogniser works the same', () => {
  const c = convo();
  let out = c.say('ரமேஷ் அண்ணனுக்கு 250 ரூபாய் உதார் அரிசியும் பருப்பும்');
  assert.equal(out.reply.key, 'confirm_credit');
  assert.equal(out.pending.draft.customerId, 'c1');
  out = c.say('ஆமா');
  assert.equal(balanceOf(c.state, 'c1'), 640);
  assert.match(out.reply.text, /ரமேஷ் அண்ணன், 250 ரூபாய் உதார் குறிச்சாச்சு\. மொத்தம் 640 ரூபாய் பாக்கி/);
});

test('payment with ambiguous name -> "Ramesh annan aa, Ramesh Kumar aa?" -> one-word answer', () => {
  const c = convo();
  c.say('Ramesh annan ku 250 udhaar'); c.say('aama');
  let out = c.say('Ramesh 300 kuduthaar');
  assert.equal(out.reply.key, 'pick_q');
  assert.equal(out.choices.length, 2);
  out = c.say('annan');
  assert.equal(out.reply.key, 'confirm_payment');
  out = c.say('aama');
  assert.equal(out.reply.key, 'payment_saved');
  assert.equal(balanceOf(c.state, 'c1'), 340);
  assert.match(out.reply.sub, /300 rupees received\. Now 340 rupees pending/);
});

test('"who owes more than 1000" lists the right customers', () => {
  const c = convo();
  const out = c.say('Yaar yaar ku 1000 ku mela baaki irukku?');
  assert.equal(out.reply.key, 'threshold_list');
  assert.deepEqual(out.cards.map((x) => x.id).sort(), ['c3', 'c5']); // Lakshmi 1250, Fathima 1500
  const out2 = c.say('யார் யாருக்கு 1000 க்கு மேல பாக்கி இருக்கு');
  assert.equal(out2.cards.length, 2);
});

test('evening summary -> "aama" -> WhatsApp reminders', () => {
  const c = convo();
  c.say('Lakshmi akka ku 200 udhaar'); c.say('aama');
  c.say('Fathima 500 kuduthaanga'); c.say('aama');
  let out = c.say('Innaikku summary');
  assert.equal(out.reply.key, 'summary');
  assert.match(out.reply.sub, /gave 200 rupees credit and collected 500/);
  assert.equal(out.pending.type, 'reminders');
  out = c.say('aama');
  assert.equal(out.reply.key, 'reminders_ready');
  assert.ok(out.reminders.length >= 4);
  assert.match(out.reminders[0].url, /^https:\/\/wa\.me\/91\d+\?text=/);
  assert.equal(todayTotals(c.state).given, 200);
});

test('undo: "Adhu thappu, cancel pannu" removes the last entry after confirmation', () => {
  const c = convo();
  c.say('Murugan anna ku 120 udhaar'); c.say('aama');
  assert.equal(balanceOf(c.state, 'c4'), 1100);
  let out = c.say('Adhu thappu, cancel pannu');
  assert.equal(out.reply.key, 'undo_q');
  out = c.say('aama');
  assert.equal(out.reply.key, 'undo_done');
  assert.equal(balanceOf(c.state, 'c4'), 980);
});

test('new customer: asks before creating, then saves', () => {
  const c = convo();
  let out = c.say('Selvi akka ku 150 udhaar');
  assert.equal(out.reply.key, 'new_q');
  assert.match(out.reply.sub, /Save as Selvi Akka\?/);
  out = c.say('aama');
  assert.equal(out.reply.key, 'credit_saved');
  const selvi = c.state.customers.find((x) => x.name === 'Selvi Akka');
  assert.ok(selvi);
  assert.equal(balanceOf(c.state, selvi.id), 150);
});

test('new customer from Tamil script keeps the Tamil name for speech', () => {
  const c = convo();
  c.say('செல்வி அக்காவுக்கு 150 ரூபாய் உதார்');
  const out = c.say('ஆமா');
  const selvi = c.state.customers.find((x) => x.nameTa);
  assert.equal(out.reply.key, 'credit_saved');
  assert.ok(c.state.customers.length === 6, 'one customer added');
  assert.ok(selvi);
});

test('amounts above 5,000 need an explicit "aama" even in quick mode', () => {
  const c = convo('ta', true);
  let out = c.say('Fathima ku 6000 udhaar');
  assert.equal(out.reply.key, 'big_q');
  out = c.say('aama');
  assert.equal(out.reply.key, 'credit_saved');
  assert.equal(balanceOf(c.state, 'c5'), 7500);
});

test('quick mode saves small entries immediately', () => {
  const c = convo('ta', true);
  const out = c.say('Lakshmi akka ku 100 udhaar');
  assert.equal(out.reply.key, 'credit_saved');
});

test('correcting the amount during confirmation: "illa, 350"', () => {
  const c = convo();
  c.say('Ramesh annan ku 250 udhaar');
  let out = c.say('illa 350');
  assert.equal(out.reply.key, 'confirm_credit');
  assert.equal(out.pending.draft.amount, 350);
  out = c.say('aama');
  assert.equal(balanceOf(c.state, 'c1'), 740);
});

test('"illa" cancels, nothing saved', () => {
  const c = convo();
  c.say('Ramesh annan ku 250 udhaar');
  const out = c.say('illa');
  assert.equal(out.reply.key, 'cancelled');
  assert.equal(balanceOf(c.state, 'c1'), 390);
});

test('balance query', () => {
  const c = convo();
  const out = c.say('Lakshmi akka evvalavu baaki');
  assert.equal(out.reply.key, 'balance');
  assert.match(out.reply.sub, /1,250 rupees pending/);
});

test('missing amount -> asks, then completes', () => {
  const c = convo();
  let out = c.say('Murugan anna udhaar');
  assert.equal(out.reply.key, 'no_amount');
  out = c.say('nooru');
  assert.equal(out.reply.key, 'confirm_credit');
  assert.equal(out.pending.draft.amount, 100);
});

test('Hindi and English commands; reply language follows the speaker', () => {
  const c = convo('ta');
  let out = c.say('रमेश कुमार को 250 रुपये उधार');
  assert.equal(out.lang, 'hi');
  assert.equal(out.reply.key, 'confirm_credit');
  c.say('हाँ');
  assert.equal(balanceOf(c.state, 'c2'), 400);
  out = c.say('Fathima paid 500 rupees');
  assert.equal(out.lang, 'en');
  assert.equal(out.reply.key, 'confirm_payment');
});

test('accent / mishearing: "Lakshmi" vs "Latchmi", "Murugan" vs "Muruga"', () => {
  const c = convo();
  assert.equal(c.say('Latchmi akka ku 100 udhaar').pending.draft.customerId, 'c3');
  const c2 = convo();
  assert.equal(c2.say('Muruga anna ku 100 udhaar').pending.draft.customerId, 'c4');
});

test('gibberish is a failure (UI counts these for the keypad fallback)', () => {
  const c = convo();
  const out = c.say('hmm');
  assert.equal(out.failed, true);
});

test('reminder text is polite and in Tamil by default', () => {
  const r = buildReminders(seedState(), ['c3'], 'ta');
  assert.match(r[0].text, /வணக்கம் லக்ஷ்மி அக்கா/);
  assert.match(r[0].text, /1,250/);
});
