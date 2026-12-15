// Leer y guardar el estado en localStorage.
// Los campos de TareaCash son opcionales: los datos viejos siguen sirviendo.
import { cleanTitle, cleanValue, DEFAULT_VALUES } from './sync.js';
import { sanitizeAccount, sanitizeRewards, sanitizeHistory, DEFAULT_REWARDS, DEFAULT_BONUS } from './wallet.js';

const KEY = 'tareas-familia:v1';
export const MAX_NAME = 30;

export function emptyState() {
  return {
    name: '',
    tasks: [],
    values: [...DEFAULT_VALUES], // TareaCash por defecto: alta, media, baja
    bonus: DEFAULT_BONUS, // bonus por día completo
    sound: true,
    bank: null, // { enabled, pinHash, accounts: { clave: cuenta } } (solo en el celular banco)
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    wallet: null, // lo que el banco le informó a este celular: { amount, from, at, history, streak }
    goal: '', // nombre del premio elegido como meta
  };
}

const cleanName = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '');

function sanitize(raw) {
  const state = emptyState();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks)) return state;

  if (Array.isArray(raw.values) && raw.values.length === 3) {
    state.values = raw.values.map((v, i) => cleanValue(v, DEFAULT_VALUES[i]));
  }
  for (const t of raw.tasks) {
    if (!t || typeof t !== 'object') continue;
    const title = cleanTitle(t.title);
    if (!title) continue;
    const priority = [0, 1, 2].includes(t.priority) ? t.priority : 1;
    const value = cleanValue(t.value, state.values[priority]);
    state.tasks.push({ title, priority, done: t.done === true, value });
  }
  state.name = cleanName(raw.name);
  state.bonus = cleanValue(raw.bonus, DEFAULT_BONUS);
  state.sound = raw.sound !== false;
  if (Array.isArray(raw.rewards)) state.rewards = sanitizeRewards(raw.rewards);
  state.goal = typeof raw.goal === 'string' ? raw.goal.slice(0, 60) : '';

  const b = raw.bank;
  if (b && typeof b === 'object' && typeof b.pinHash === 'string') {
    const accounts = {};
    if (b.accounts && typeof b.accounts === 'object') {
      for (const [k, acc] of Object.entries(b.accounts)) {
        const clean = sanitizeAccount(acc);
        if (clean) accounts[k] = clean;
      }
    }
    state.bank = { enabled: b.enabled !== false, pinHash: b.pinHash, accounts };
  }

  const w = raw.wallet;
  if (w && typeof w === 'object' && cleanValue(w.amount) !== null) {
    state.wallet = {
      amount: cleanValue(w.amount),
      from: cleanName(w.from),
      at: Number(w.at) || 0,
      history: sanitizeHistory(w.history),
      streak: cleanValue(w.streak, 0),
    };
  }
  return state;
}

export function loadState() {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return emptyState();
    return sanitize(JSON.parse(text));
  } catch {
    return emptyState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la app sigue funcionando en memoria.
  }
}
