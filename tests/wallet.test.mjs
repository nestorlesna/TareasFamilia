import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCredits,
  applyCredits,
  newAccount,
  addMovement,
  redeem,
  dayKey,
  previousDay,
  activeStreak,
  walletPayload,
  parseWalletPayload,
  parseRequest,
  requestPayload,
  sanitizeRewards,
  sanitizeAccount,
  STREAK_DAYS,
  STREAK_BONUS,
} from '../js/wallet.js';
import { mergeTasks } from '../js/sync.js';

const T = (title, done = false, value = 20, priority = 1) => ({ title, priority, done, value });

test('suma la tarea que estaba pendiente en el banco y llega hecha, con el valor del banco', () => {
  const banco = [T('Tender la cama', false, 30), T('Ordenar', false, 20)];
  const llega = [T('tender la CAMA', true, 999), T('Ordenar', false, 20)];
  assert.deepEqual(computeCredits(banco, llega), [{ title: 'Tender la cama', value: 30 }]);
});

test('importar dos veces el mismo mensaje no suma dos veces', () => {
  const banco = [T('A', false, 30)];
  const llega = [T('A', true)];
  assert.equal(computeCredits(banco, llega).length, 1);
  const despues = mergeTasks(banco, llega, { keepLocalValue: true }).tasks;
  assert.equal(computeCredits(despues, llega).length, 0);
});

test('una tarea que no existe en el banco no suma', () => {
  assert.deepEqual(computeCredits([T('A')], [T('Respirar', true, 1000)]), []);
});

test('desmarcar una tarea ya cobrada no descuenta y vuelve a poder sumar al día siguiente', () => {
  let banco = [T('A', true, 30)];
  assert.deepEqual(computeCredits(banco, [T('A', false)]), []);
  banco = [T('A', false, 30)]; // el padre desmarcó todo
  assert.equal(computeCredits(banco, [T('A', true)]).length, 1);
});

test('applyCredits acredita y registra movimientos', () => {
  const r = applyCredits(newAccount('Juan'), [{ title: 'A', value: 30 }, { title: 'B', value: 0 }], { today: '2026-12-15', at: 1 });
  assert.equal(r.credited, 30);
  assert.equal(r.account.balance, 30);
  assert.deepEqual(r.account.history, [{ at: 1, delta: 30, reason: '✅ A' }]);
  assert.equal(r.dayBonus, 0);
});

test('bonus de día completo una sola vez por día', () => {
  const credits = [{ title: 'A', value: 10 }];
  const r1 = applyCredits(newAccount('Juan'), credits, { allDone: true, today: '2026-12-15', bonus: 10 });
  assert.equal(r1.dayBonus, 10);
  assert.equal(r1.account.balance, 20);
  const r2 = applyCredits(r1.account, credits, { allDone: true, today: '2026-12-15', bonus: 10 });
  assert.equal(r2.dayBonus, 0);
  assert.equal(r2.account.balance, 30);
});

test('sin acreditaciones no hay bonus aunque esté todo hecho', () => {
  const r = applyCredits(newAccount('Juan'), [], { allDone: true, today: '2026-12-15' });
  assert.equal(r.dayBonus, 0);
});

test('la racha avanza con días seguidos, se corta si falta uno y da bonus cada 7 días', () => {
  const credits = [{ title: 'A', value: 10 }];
  let acc = newAccount('Juan');
  let day = '2026-12-01';
  let last;
  for (let i = 0; i < STREAK_DAYS; i++) {
    last = applyCredits(acc, credits, { allDone: true, today: day, bonus: 0 });
    acc = last.account;
    const [y, m, d] = day.split('-').map(Number);
    day = dayKey(new Date(y, m - 1, d + 1));
  }
  assert.equal(last.streak, STREAK_DAYS);
  assert.equal(last.streakBonus, STREAK_BONUS);
  assert.equal(activeStreak(acc, '2026-12-08'), STREAK_DAYS);
  assert.equal(activeStreak(acc, '2026-12-09'), 0);
  // Saltea un día: la racha vuelve a 1.
  const r = applyCredits(acc, credits, { allDone: true, today: '2026-12-09', bonus: 0 });
  assert.equal(r.streak, 1);
});

test('previousDay cruza meses y años', () => {
  assert.equal(previousDay('2026-03-01'), '2026-02-28');
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
});

test('canjear descuenta y no deja con saldo insuficiente', () => {
  const acc = addMovement(newAccount('Juan'), 100, 'inicio');
  const play = { emoji: '🎮', name: '1 hora de Play', cost: 80 };
  const ok = redeem(acc, play, 5);
  assert.equal(ok.ok, true);
  assert.equal(ok.account.balance, 20);
  assert.deepEqual(ok.account.history.at(-1), { at: 5, delta: -80, reason: '🎁 🎮 1 hora de Play' });
  assert.deepEqual(redeem(ok.account, play), { ok: false, error: 'insufficient' });
});

test('un ajuste negativo no deja el saldo por debajo de 0', () => {
  const acc = addMovement(addMovement(newAccount('Juan'), 10, 'a'), -50, 'castigo');
  assert.equal(acc.balance, 0);
  assert.equal(acc.history.at(-1).delta, -10);
});

test('el saldo viaja al hijo y se lee igual', () => {
  let acc = newAccount('Juan');
  for (let i = 1; i <= 8; i++) acc = addMovement(acc, i, `mov ${i}`, i);
  const s = walletPayload(acc, '2026-12-15');
  assert.equal(s.saldo, 36);
  assert.equal(s.mov.length, 5);
  const w = parseWalletPayload(JSON.parse(JSON.stringify(s)));
  assert.equal(w.amount, 36);
  assert.equal(w.para, 'Juan');
  assert.equal(w.history.at(-1).reason, 'mov 8');
  assert.equal(parseWalletPayload({ saldo: -3 }), null);
  assert.equal(parseWalletPayload(null), null);
});

test('pedido de canje: ida y vuelta y validación', () => {
  const play = { emoji: '🎮', name: '1 hora de Play', cost: 80 };
  assert.deepEqual(parseRequest(requestPayload(play)), play);
  assert.equal(parseRequest(['🎮', '', 80]), null);
  assert.equal(parseRequest('nada'), null);
});

test('los premios se limpian: sin nombre o precio inválido se descartan, repetidos también', () => {
  const r = sanitizeRewards([['📺', 'TV', 50], ['', 'Sin emoji', 10], ['x', '', 5], ['y', 'Caro', -1], { emoji: '📺', name: 'tv', cost: 1 }]);
  assert.deepEqual(r, [
    { emoji: '📺', name: 'TV', cost: 50 },
    { emoji: '🎁', name: 'Sin emoji', cost: 10 },
  ]);
});

test('una cuenta corrupta se descarta o se repara', () => {
  assert.equal(sanitizeAccount(null), null);
  assert.equal(sanitizeAccount({ balance: 5 }), null);
  const acc = sanitizeAccount({ name: 'Juan', balance: -4, history: 'x' });
  assert.equal(acc.balance, 0);
  assert.deepEqual(acc.history, []);
});
