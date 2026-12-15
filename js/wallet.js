// TareaCash: cuentas, acreditaciones, bonus, rachas y canjes.
// Módulo puro (sin DOM ni localStorage), igual que sync.js, para testearlo con Node.
import { normalizeTitle, cleanValue } from './sync.js';

export const DEFAULT_BONUS = 10; // bonus por día completo
export const STREAK_DAYS = 7; // cada cuántos días de racha hay premio extra
export const STREAK_BONUS = 50;
export const MAX_HISTORY = 50; // movimientos que guarda el banco por cuenta
export const SENT_HISTORY = 5; // movimientos que viajan en el mensaje
const MAX_REWARDS = 30;

export const DEFAULT_REWARDS = [
  { emoji: '📺', name: '1 hora de TV', cost: 50 },
  { emoji: '🎮', name: '1 hora de Play', cost: 80 },
  { emoji: '🍫', name: 'Un alfajor', cost: 30 },
  { emoji: '🍕', name: 'Elegir la cena del sábado', cost: 150 },
];

const cleanText = (s, max) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* ---------- Premios ---------- */

/** Acepta {emoji, name, cost} o [emoji, name, cost]. Devuelve null si no es válido. */
export function cleanReward(r) {
  const [emoji, name, cost] = Array.isArray(r) ? r : [r?.emoji, r?.name, r?.cost];
  const n = cleanText(name, 60);
  const c = cleanValue(cost);
  if (!n || c === null) return null;
  return { emoji: cleanText(emoji, 8) || '🎁', name: n, cost: c };
}

export function sanitizeRewards(list) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const clean = cleanReward(r);
    if (!clean) continue;
    const key = normalizeTitle(clean.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_REWARDS) break;
  }
  return out;
}

export const rewardsPayload = (rewards) => rewards.map((r) => [r.emoji, r.name, r.cost]);

/* ---------- Movimientos y cuentas ---------- */

/** Movimientos: {at, delta, reason}. También acepta [reason, delta, at]. */
export function sanitizeHistory(list) {
  const out = [];
  for (const h of Array.isArray(list) ? list : []) {
    const [reason, delta, at] = Array.isArray(h) ? h : [h?.reason, h?.delta, h?.at];
    const d = Number(delta);
    if (!Number.isInteger(d) || Math.abs(d) > 99999) continue;
    out.push({ at: Number(at) || 0, delta: d, reason: cleanText(reason, 120) });
  }
  return out.slice(-MAX_HISTORY);
}

export const accountKey = (name) => normalizeTitle(name);

export function newAccount(name) {
  return { name: cleanText(name, 30), balance: 0, history: [], lastBonusDay: '', streak: { count: 0, lastDay: '' } };
}

export function sanitizeAccount(acc) {
  if (!acc || typeof acc !== 'object') return null;
  const name = cleanText(acc.name, 30);
  if (!name) return null;
  const balance = Number.isInteger(acc.balance) && acc.balance >= 0 ? acc.balance : 0;
  const s = acc.streak && typeof acc.streak === 'object' ? acc.streak : {};
  return {
    name,
    balance,
    history: sanitizeHistory(acc.history),
    lastBonusDay: typeof acc.lastBonusDay === 'string' ? acc.lastBonusDay : '',
    streak: { count: cleanValue(s.count, 0), lastDay: typeof s.lastDay === 'string' ? s.lastDay : '' },
  };
}

/** Suma (o resta) al saldo y registra el movimiento. El saldo nunca baja de 0. No modifica el original. */
export function addMovement(account, delta, reason, at = Date.now()) {
  const balance = Math.max(0, account.balance + delta);
  const real = balance - account.balance;
  const history = [...account.history, { at, delta: real, reason: cleanText(reason, 120) }].slice(-MAX_HISTORY);
  return { ...account, balance, history };
}

/* ---------- Fechas ---------- */

/** Día local como 'AAAA-MM-DD'. */
export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function previousDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}

/** Racha vigente: cuenta si el último día completo fue hoy o ayer. */
export function activeStreak(account, today = dayKey()) {
  const { count, lastDay } = account.streak;
  return lastDay === today || lastDay === previousDay(today) ? count : 0;
}

/* ---------- Acreditar al importar ---------- */

/**
 * Tareas que suman: estaban pendientes en el banco y llegan hechas.
 * Las que no existen en el banco no suman. El valor es el del banco.
 */
export function computeCredits(local, incoming) {
  const pending = new Map(local.filter((t) => !t.done).map((t) => [normalizeTitle(t.title), t]));
  const credits = [];
  for (const inc of incoming) {
    if (!inc.done) continue;
    const mine = pending.get(normalizeTitle(inc.title));
    if (mine) credits.push({ title: mine.title, value: cleanValue(mine.value, 0) });
  }
  return credits;
}

/**
 * Aplica las acreditaciones de una importación a la cuenta.
 * Si después de importar todas las tareas del banco quedan hechas (`allDone`)
 * y hubo al menos una acreditación, da el bonus del día (una vez por día) y
 * avanza la racha; cada STREAK_DAYS días seguidos hay un bonus extra.
 */
export function applyCredits(account, credits, { allDone = false, today = dayKey(), bonus = DEFAULT_BONUS, at = Date.now() } = {}) {
  let acc = account;
  let credited = 0;
  for (const c of credits) {
    if (!c.value) continue;
    acc = addMovement(acc, c.value, `✅ ${c.title}`, at);
    credited += c.value;
  }
  let dayBonus = 0;
  let streakBonus = 0;
  if (allDone && credits.length > 0 && acc.lastBonusDay !== today) {
    const count = acc.streak.lastDay === previousDay(today) ? acc.streak.count + 1 : 1;
    acc = { ...acc, lastBonusDay: today, streak: { count, lastDay: today } };
    if (bonus > 0) {
      acc = addMovement(acc, bonus, '⭐ Día completo', at);
      dayBonus = bonus;
    }
    if (count % STREAK_DAYS === 0) {
      acc = addMovement(acc, STREAK_BONUS, `🔥 Racha de ${count} días`, at);
      streakBonus = STREAK_BONUS;
    }
  }
  return { account: acc, credited, dayBonus, streakBonus, streak: acc.streak.count };
}

/* ---------- Canjes ---------- */

export function redeem(account, reward, at = Date.now()) {
  if (account.balance < reward.cost) return { ok: false, error: 'insufficient' };
  return { ok: true, account: addMovement(account, -reward.cost, `🎁 ${reward.emoji} ${reward.name}`, at) };
}

/** Pedido de canje que manda el hijo: c = [emoji, nombre, costo]. */
export const requestPayload = (reward) => [reward.emoji, reward.name, reward.cost];
export const parseRequest = (c) => (Array.isArray(c) ? cleanReward(c) : null);

/* ---------- Saldo que viaja al celular del hijo ---------- */

export function walletPayload(account, today = dayKey()) {
  return {
    para: account.name,
    saldo: account.balance,
    mov: account.history.slice(-SENT_HISTORY).map((h) => [h.reason, h.delta, h.at]),
    racha: activeStreak(account, today),
  };
}

export function parseWalletPayload(s) {
  if (!s || typeof s !== 'object') return null;
  const amount = cleanValue(s.saldo);
  if (amount === null) return null;
  return { amount, para: cleanText(s.para, 30), history: sanitizeHistory(s.mov), streak: cleanValue(s.racha, 0) };
}

export const balanceLine = (account) => `💰 Saldo de ${account.name}: 🪙${account.balance}`;
