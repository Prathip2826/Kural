// Ledger state, kept in localStorage. Pure functions: every change returns a new state.

const KEY = 'kadai-kural:v1';
const DAY = 86400000;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Five demo customers with history from earlier days, so "today" starts at zero. */
export function seedState(now = Date.now()) {
  const customers = [
    { id: 'c1', name: 'Ramesh Annan', nameTa: 'ரமேஷ் அண்ணன்', phone: '919000000001' },
    { id: 'c2', name: 'Ramesh Kumar', nameTa: 'ரமேஷ் குமார்', phone: '919000000002' },
    { id: 'c3', name: 'Lakshmi Akka', nameTa: 'லக்ஷ்மி அக்கா', phone: '919000000003' },
    { id: 'c4', name: 'Murugan Anna', nameTa: 'முருகன் அண்ணா', phone: '919000000004' },
    { id: 'c5', name: 'Fathima', nameTa: 'பாத்திமா', phone: '919000000005' },
  ];
  const e = (customerId, type, amount, daysAgo, items = []) => ({
    id: uid(), customerId, type, amount, items, ts: now - daysAgo * DAY - 3600000, text: '(demo data)',
  });
  const entries = [
    e('c1', 'credit', 540, 4, ['rice', 'dal']), e('c1', 'payment', 150, 2),
    e('c2', 'credit', 150, 3, ['milk']),
    e('c3', 'credit', 800, 6, ['rice', 'oil']), e('c3', 'credit', 450, 2, ['sugar']),
    e('c4', 'credit', 980, 5, ['atta', 'oil']),
    e('c5', 'credit', 2000, 9, ['rice']), e('c5', 'payment', 500, 3),
  ];
  return { customers, entries, settings: { shopName: 'Annai Stores' } };
}

export function loadState(storage) {
  try {
    const raw = storage?.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (Array.isArray(s.customers) && Array.isArray(s.entries)) return s;
    }
  } catch { /* corrupted storage -> reseed */ }
  return seedState();
}

export function saveState(storage, state) {
  try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* storage full / private mode */ }
}

export const getCustomer = (state, id) => state.customers.find((c) => c.id === id);

export function balanceOf(state, customerId) {
  return state.entries.filter((e) => e.customerId === customerId)
    .reduce((s, e) => s + (e.type === 'credit' ? e.amount : -e.amount), 0);
}

/** [{ c, bal }] sorted by balance, highest first */
export function customersWithBalance(state) {
  return state.customers.map((c) => ({ c, bal: balanceOf(state, c.id) })).sort((a, b) => b.bal - a.bal);
}

export function addCustomer(state, { name, nameTa, phone = '' }) {
  const customer = { id: uid(), name, nameTa: nameTa || undefined, phone };
  return { state: { ...state, customers: [...state.customers, customer] }, customer };
}

export function addEntry(state, { customerId, type, amount, items = [], text = '', now = Date.now() }) {
  const entry = { id: uid(), customerId, type, amount, items, ts: now, text };
  return { state: { ...state, entries: [...state.entries, entry] }, entry };
}

export function removeEntry(state, entryId) {
  return { ...state, entries: state.entries.filter((e) => e.id !== entryId) };
}

/** Most recent entry made in the app (demo seed entries can't be undone by voice). */
export function lastEntry(state) {
  const real = state.entries.filter((e) => e.text !== '(demo data)');
  return real.reduce((a, b) => (!a || b.ts >= a.ts ? b : a), null);
}

export function todayTotals(state, now = Date.now()) {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  const start = d.getTime();
  let given = 0; let got = 0;
  for (const e of state.entries) {
    if (e.ts < start) continue;
    if (e.type === 'credit') given += e.amount; else got += e.amount;
  }
  return { given, got };
}
