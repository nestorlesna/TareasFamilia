// Arranque, eventos y render.
import { loadState, saveState, MAX_NAME } from './store.js';
import {
  cleanTitle,
  normalizeTitle,
  sortTasks,
  buildMessage,
  extractPayload,
  decodePayload,
  mergeTasks,
  importSummary,
  cleanValue,
  PRIORITY_LABELS,
  MAX_TITLE,
  MAX_VALUE,
  INVALID_MESSAGE,
} from './sync.js';
import { $, el, showDialog, confirmDialog, alertDialog, toast } from './ui.js';
import { importLink, shareText, copyText } from './share.js';
import { flyCoins, confetti, ding } from './fx.js';
import {
  accountKey,
  newAccount,
  computeCredits,
  applyCredits,
  dayKey,
  activeStreak,
  balanceLine,
  walletPayload,
  rewardsPayload,
  parseWalletPayload,
  sanitizeRewards,
  cleanReward,
  addMovement,
  redeem,
  requestPayload,
  parseRequest,
  DEFAULT_BONUS,
} from './wallet.js';

let state = loadState();

const list = $('#list');
const empty = $('#empty');
const menu = $('#menu');

/* ---------- Estado ---------- */

function commit() {
  saveState(state);
  render();
}

function indexOfTitle(title) {
  const key = normalizeTitle(title);
  return state.tasks.findIndex((t) => normalizeTitle(t.title) === key);
}

const isBank = () => !!state.bank?.enabled;
const accounts = () => (state.bank ? Object.values(state.bank.accounts) : []);

/* ---------- Render ---------- */

function renderCashCard() {
  const card = $('#cashCard');
  card.textContent = '';
  if (isBank()) {
    const list = accounts();
    card.append(el('div', { class: 'cash-sub', text: '🏦 Modo banco' }));
    if (!list.length) {
      card.append(el('div', { class: 'cash-sub', text: 'Las cuentas se crean solas al importar las tareas de alguien.' }));
    }
    for (const acc of list) {
      const streak = activeStreak(acc);
      card.append(
        el('div', { class: 'cash-row' }, [
          el('span', { text: acc.name }),
          el('span', { class: 'cash-amount', text: `🪙${acc.balance}` }),
          streak ? el('span', { class: 'cash-streak', text: `🔥${streak}` }) : null,
        ])
      );
    }
    card.hidden = false;
    return;
  }
  if (state.wallet) {
    const w = state.wallet;
    card.append(
      el('div', { class: 'cash-row' }, [
        el('span', { class: 'cash-amount', text: `🪙${w.amount}` }),
        el('span', { class: 'cash-sub', text: 'TareaCash' }),
        w.streak ? el('span', { class: 'cash-streak', text: `🔥${w.streak} ${w.streak === 1 ? 'día' : 'días'}` }) : null,
      ])
    );
    const goal = state.rewards.find((r) => normalizeTitle(r.name) === normalizeTitle(state.goal));
    if (goal) {
      const pct = goal.cost ? Math.min(100, Math.round((w.amount / goal.cost) * 100)) : 100;
      const missing = goal.cost - w.amount;
      card.append(
        el('div', { class: 'cash-sub', text: `Meta: ${rewardLabel(goal)} · ${missing > 0 ? `te faltan 🪙${missing}` : '¡ya te alcanza! Pedilo 🎉'}` }),
        el('div', { class: 'goal-bar', attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) } }, [
          el('span', { attrs: { style: `width:${pct}%` } }),
        ])
      );
    } else {
      card.append(el('div', { class: 'cash-sub', text: 'Tocá acá para ver los premios y elegir tu meta ⭐' }));
    }
    card.hidden = false;
    return;
  }
  card.hidden = true;
}

function render() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  $('#heading').textContent = (isBank() ? '🏦 ' : '') + (state.name ? `Tareas de ${state.name}` : 'Tareas');
  document.querySelectorAll('.bank-only').forEach((b) => (b.hidden = !isBank()));
  $('#soundBtn').textContent = state.sound ? '🔊 Sonido: sí' : '🔇 Sonido: no';
  renderCashCard();
  $('#progress').textContent = `${done}/${total} hechas`;

  list.textContent = '';
  for (const task of sortTasks(state.tasks)) {
    const key = normalizeTitle(task.title);
    list.append(
      el('li', { class: `task p${task.priority}${task.done ? ' done' : ''}`, dataset: { key } }, [
        el(
          'button',
          {
            type: 'button',
            class: 'check',
            dataset: { act: 'toggle' },
            attrs: { role: 'checkbox', 'aria-checked': String(task.done), 'aria-label': 'Hecha' },
          },
          el('span', { text: '✓', attrs: { 'aria-hidden': 'true' } })
        ),
        el('button', { type: 'button', class: 'task-title', text: task.title, dataset: { act: 'edit' } }),
        el('span', { class: 'coins', text: `🪙${task.value}`, attrs: { 'aria-label': `${task.value} TareaCash` } }),
        el('span', { class: 'prio', text: PRIORITY_LABELS[task.priority] }),
        el('button', {
          type: 'button',
          class: 'del',
          text: '🗑️',
          dataset: { act: 'delete' },
          attrs: { 'aria-label': 'Borrar tarea' },
        }),
      ])
    );
  }
  empty.hidden = total > 0;
}

/* ---------- Diálogos de tarea ---------- */

function valueInput(value) {
  return el('label', { class: 'value-field' }, [
    el('span', { text: '🪙', attrs: { 'aria-hidden': 'true' } }),
    el('input', {
      type: 'number',
      value: String(value),
      min: '0',
      max: String(MAX_VALUE),
      step: '1',
      attrs: { inputmode: 'numeric', 'aria-label': 'Valor en TareaCash' },
    }),
  ]);
}

/** Al cambiar la prioridad, el valor sigue al de la prioridad salvo que se haya escrito uno a mano. */
function linkValueToPriority(select, input) {
  let touched = false;
  input.addEventListener('input', () => (touched = true));
  select.addEventListener('change', () => {
    if (!touched) input.value = String(state.values[Number(select.value)]);
  });
  return () => (touched = false);
}

function prioritySelect(value) {
  const select = el('select', { attrs: { 'aria-label': 'Prioridad' } });
  ['🔴 Alta', '🟡 Media', '🟢 Baja'].forEach((label, i) => {
    select.append(el('option', { value: String(i), text: label, selected: i === value }));
  });
  return select;
}

async function addTask(rawTitle, priority, value) {
  const title = cleanTitle(rawTitle);
  if (!title) return false;
  const idx = indexOfTitle(title);
  if (idx >= 0) {
    const existing = state.tasks[idx];
    const ok = await confirmDialog(
      `Ya existe la tarea «${existing.title}». ¿Querés actualizarla con prioridad ${PRIORITY_LABELS[priority]} y 🪙${value}?`,
      'Actualizar'
    );
    if (!ok) return false;
    existing.title = title;
    existing.priority = priority;
    existing.value = value;
    commit();
    toast('Tarea actualizada');
    return true;
  }
  state.tasks.push({ title, priority, done: false, value });
  commit();
  return true;
}

async function editTask(key) {
  const task = state.tasks.find((t) => normalizeTitle(t.title) === key);
  if (!task) return;
  const input = el('input', { type: 'text', value: task.title, maxLength: MAX_TITLE, attrs: { 'aria-label': 'Título' } });
  const select = prioritySelect(task.priority);
  const valueField = valueInput(task.value);
  const valueEl = valueField.querySelector('input');
  linkValueToPriority(select, valueEl);
  const value = await showDialog({
    title: 'Editar tarea',
    body: el('div', { class: 'dlg-form' }, [input, el('div', { class: 'edit-row' }, [select, valueField])]),
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Guardar', value: 'save', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'save') return;
  const title = cleanTitle(input.value);
  if (!title) {
    toast('El título no puede quedar vacío');
    return;
  }
  const other = indexOfTitle(title);
  if (other >= 0 && state.tasks[other] !== task) {
    toast('Ya hay otra tarea con ese título');
    return;
  }
  task.title = title;
  task.priority = Number(select.value);
  task.value = cleanValue(valueEl.value, state.values[task.priority]);
  commit();
}

async function deleteTask(key) {
  const task = state.tasks.find((t) => normalizeTitle(t.title) === key);
  if (!task) return;
  if (!(await confirmDialog(`¿Borrar la tarea «${task.title}»?`, 'Borrar', 'danger'))) return;
  state.tasks = state.tasks.filter((t) => t !== task);
  commit();
}

const sound = (kind) => state.sound && ding(kind);

/** Festejo: confeti y sonido. */
function celebrate(emoji) {
  confetti(emoji);
  sound('win');
}

function toggleTask(key) {
  const task = state.tasks.find((t) => normalizeTitle(t.title) === key);
  if (!task) return;
  task.done = !task.done;
  const li = [...list.children].find((x) => x.dataset.key === key);
  const rect = li?.querySelector('.check').getBoundingClientRect();
  commit();
  if (!task.done) return;
  flyCoins(rect, $('#cashCard'), task.value ? `+🪙${task.value}` : '');
  sound('coin');
  if (state.tasks.every((t) => t.done)) {
    setTimeout(() => {
      celebrate();
      toast(isBank() ? '¡Todas hechas! 🎉' : '¡Todas hechas! 🎉 Mandáselas al banco para cobrar.');
    }, 400);
  }
}

/* ---------- Acciones generales ---------- */

function uncheckAll() {
  if (!state.tasks.some((t) => t.done)) {
    toast('No hay tareas hechas');
    return;
  }
  state.tasks.forEach((t) => (t.done = false));
  commit();
  toast('Todas las tareas quedaron pendientes');
}

async function deleteDone() {
  const count = state.tasks.filter((t) => t.done).length;
  if (!count) {
    toast('No hay tareas hechas');
    return;
  }
  const msg = count === 1 ? '¿Borrar la tarea hecha?' : `¿Borrar las ${count} tareas hechas?`;
  if (!(await confirmDialog(msg, 'Borrar', 'danger'))) return;
  state.tasks = state.tasks.filter((t) => !t.done);
  commit();
}

async function editName() {
  const input = el('input', {
    type: 'text',
    value: state.name,
    maxLength: MAX_NAME,
    placeholder: 'Ej.: Papá, Mamá, Juan',
    attrs: { 'aria-label': 'Mi nombre' },
  });
  const value = await showDialog({
    title: 'Mi nombre',
    message: 'Se incluye en el mensaje que enviás. Es opcional.',
    body: input,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Guardar', value: 'save', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'save') return;
  state.name = input.value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  commit();
}

/* ---------- Enviar ---------- */

/** En el banco, a quién va el mensaje (para incluir su saldo). undefined = cancelado. */
async function chooseRecipient() {
  const list = accounts();
  if (!isBank() || list.length === 0) return null;
  if (list.length === 1) return list[0];
  const value = await showDialog({
    title: '¿Para quién?',
    message: 'El mensaje incluye el saldo de esa persona.',
    body: el(
      'div',
      { class: 'menu-items' },
      list.map((a) => el('button', { type: 'button', class: 'btn', text: `${a.name} · 🪙${a.balance}`, dataset: { value: accountKey(a.name) } }))
    ),
    buttons: [{ label: 'Cancelar', value: null }],
  });
  return value ? state.bank.accounts[value] : undefined;
}

function currentMessage(recipient) {
  const extra = {};
  let line = '';
  if (isBank()) {
    extra.p = rewardsPayload(state.rewards);
    if (recipient) {
      extra.s = walletPayload(recipient);
      line = balanceLine(recipient);
    }
  }
  return buildMessage(state.name, state.tasks, importLink(state.name, state.tasks, extra), { balanceLine: line });
}

async function send() {
  if (!state.tasks.length) {
    toast('No hay tareas para enviar');
    return;
  }
  const recipient = await chooseRecipient();
  if (recipient === undefined) return;
  await shareText(currentMessage(recipient));
}

async function copyMessage() {
  if (!state.tasks.length) {
    toast('No hay tareas para copiar');
    return;
  }
  const recipient = await chooseRecipient();
  if (recipient === undefined) return;
  const text = currentMessage(recipient);
  if (await copyText(text)) {
    toast('Texto copiado. Pegalo en WhatsApp.');
    return;
  }
  // No se pudo copiar: mostramos el texto seleccionado para copiarlo a mano.
  const ta = el('textarea', { class: 'copy-area', value: text, readOnly: true, attrs: { 'aria-label': 'Mensaje' } });
  const shown = showDialog({
    title: 'Copiar texto',
    message: 'Mantené apretado el texto y elegí «Copiar».',
    body: ta,
    buttons: [{ label: 'Listo', value: true, variant: 'primary', primary: true }],
  });
  requestAnimationFrame(() => ta.select());
  await shown;
}

/* ---------- Recibir ---------- */

/** Punto de entrada único para las tres formas de recibir: hash, share target y pegar. */
async function importFromText(text) {
  const encoded = extractPayload(text);
  const result = encoded ? decodePayload(encoded, LZString.decompressFromEncodedURIComponent) : null;
  const request = result?.ok ? parseRequest(result.extra.c) : null;
  if (!result || !result.ok || (result.tasks.length === 0 && !request)) {
    await alertDialog(INVALID_MESSAGE, 'No se pudo importar');
    return;
  }
  if (isBank()) {
    await bankImport(result, request);
    return;
  }
  if (result.tasks.length === 0) {
    await alertDialog('Es un pedido de canje: hay que abrirlo en el celular del banco.', 'Pedido de canje');
    return;
  }
  const { from, tasks, extra } = result;
  const wallet = parseWalletPayload(extra.s);
  const n = tasks.length;
  const what = n === 1 ? '1 tarea' : `${n} tareas`;
  const preview = el(
    'ul',
    { class: 'preview-list' },
    sortTasks(tasks).map((t) => el('li', { text: `${t.done ? '✅' : '⬜'} ${t.title}` }))
  );
  const value = await showDialog({
    title: 'Recibir tareas',
    message: `${from ? `${from} te envió` : 'Te enviaron'} ${what}.${wallet ? `\n💰 Tu saldo: 🪙${wallet.amount}` : ''}\n¿Importar?`,
    body: preview,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Importar', value: 'import', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'import') return;
  const merged = mergeTasks(state.tasks, tasks, { defaults: state.values });
  state.tasks = merged.tasks;
  const before = state.wallet?.amount ?? 0;
  if (wallet) state.wallet = { amount: wallet.amount, from, at: Date.now(), history: wallet.history, streak: wallet.streak };
  if (Array.isArray(extra.p)) state.rewards = sanitizeRewards(extra.p);
  commit();
  toast(importSummary(from, merged.added, merged.updated) + (wallet ? ` · Saldo 🪙${wallet.amount}` : ''));
  if (wallet && wallet.amount > before) {
    const goal = state.rewards.find((r) => normalizeTitle(r.name) === normalizeTitle(state.goal));
    if (goal && before < goal.cost && wallet.amount >= goal.cost) {
      celebrate('🎁');
      setTimeout(() => toast(`¡Ya te alcanza para ${rewardLabel(goal)}! Pedilo en 🎁 Premios`), 3600);
    } else {
      flyCoins($('#cashCard').getBoundingClientRect(), null, `+🪙${wallet.amount - before}`);
      sound('coin');
    }
  }
}

/** Pide el nombre de la cuenta cuando el mensaje no lo trae. */
async function askAccountName() {
  const list = accounts();
  if (list.length === 1) return list[0].name;
  const input = el('input', { type: 'text', maxLength: MAX_NAME, placeholder: 'Ej.: Juan', attrs: { 'aria-label': 'Nombre' } });
  const value = await showDialog({
    title: '¿De quién es este mensaje?',
    message: 'El mensaje no trae nombre. Decime a qué cuenta acreditar las TareaCash.',
    body: input,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Seguir', value: 'ok', variant: 'primary', primary: true },
    ],
  });
  const name = input.value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  return value === 'ok' && name ? name : null;
}

/** Importar en el celular banco: además del merge, acredita las tareas que pasan a hechas. */
async function bankImport({ from, tasks }, request) {
  const name = from || (await askAccountName());
  if (!name) return;
  const key = accountKey(name);
  if (tasks.length) await bankImportTasks(key, name, tasks);
  if (request) await handleRequest(key, name, request);
}

async function bankImportTasks(key, name, tasks) {
  const account = state.bank.accounts[key] || newAccount(name);

  const credits = computeCredits(state.tasks, tasks);
  const merged = mergeTasks(state.tasks, tasks, { keepLocalValue: true, defaults: state.values });
  const allDone = merged.tasks.length > 0 && merged.tasks.every((t) => t.done);
  const result = applyCredits(account, credits, { allDone, today: dayKey(), bonus: state.bonus });
  const total = result.credited + result.dayBonus + result.streakBonus;

  const doneCount = tasks.filter((t) => t.done).length;
  const lines = [`${account.name} te envió ${tasks.length === 1 ? '1 tarea' : `${tasks.length} tareas`} (${doneCount} hechas).`];
  if (result.credited) lines.push(`Se acreditan 🪙${result.credited}.`);
  if (result.dayBonus) lines.push(`⭐ ¡Día completo! Bonus 🪙${result.dayBonus}.`);
  if (result.streakBonus) lines.push(`🔥 ¡Racha de ${result.streak} días! Bonus 🪙${result.streakBonus}.`);
  if (!total) lines.push('No hay nada nuevo para acreditar.');
  const known = new Set(state.tasks.map((t) => normalizeTitle(t.title)));
  const newOnes = tasks.filter((t) => !known.has(normalizeTitle(t.title)));
  if (newOnes.length) lines.push(`${newOnes.length === 1 ? 'Hay 1 tarea nueva' : `Hay ${newOnes.length} tareas nuevas`}: se agrega${newOnes.length === 1 ? '' : 'n'} con el valor por defecto y no suma${newOnes.length === 1 ? '' : 'n'} esta vez.`);
  lines.push('¿Importar?');

  const creditedKeys = new Set(credits.map((c) => normalizeTitle(c.title)));
  const preview = el(
    'ul',
    { class: 'preview-list' },
    sortTasks(tasks).map((t) => {
      const mine = state.tasks.find((x) => normalizeTitle(x.title) === normalizeTitle(t.title));
      const plus = creditedKeys.has(normalizeTitle(t.title)) && mine?.value ? `  +🪙${mine.value}` : '';
      return el('li', { text: `${t.done ? '✅' : '⬜'} ${t.title}${plus}` });
    })
  );
  const value = await showDialog({
    title: 'Recibir tareas',
    message: lines.join('\n'),
    body: preview,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Importar', value: 'import', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'import') return;
  state.tasks = merged.tasks;
  state.bank.accounts[key] = result.account;
  commit();
  toast(importSummary(account.name, merged.added, merged.updated) + (total ? ` · +🪙${total}` : ''));
  if (result.dayBonus || result.streakBonus) celebrate('⭐');
  else if (total) {
    flyCoins($('#cashCard').getBoundingClientRect(), null, `+🪙${total}`);
    sound('coin');
  }
}

/** Revisa si la app se abrió con un link (#i=...) o desde "Compartir" (?text=...&url=...). */
async function checkIncoming() {
  const params = new URLSearchParams(location.search);
  const shared = ['title', 'text', 'url'].map((k) => params.get(k) || '').join('\n').trim();
  const hasHash = location.hash.startsWith('#i=');
  if (!hasHash && !shared) return;
  const source = hasHash ? location.hash : shared;
  // Limpiar hash y parámetros para que recargar no vuelva a importar.
  history.replaceState(null, '', location.pathname);
  await importFromText(source);
}

async function pasteDialog() {
  const ta = el('textarea', {
    placeholder: 'Pegá acá el mensaje completo o solo el link',
    attrs: { 'aria-label': 'Mensaje recibido' },
  });
  const value = await showDialog({
    title: 'Recibir / Pegar tareas',
    message: 'Copiá el mensaje de WhatsApp y pegalo acá.',
    body: ta,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Importar', value: 'import', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'import') return;
  await importFromText(ta.value);
}

/* ---------- Premios y canjes ---------- */

const fmtDate = (at) => {
  if (!at) return '';
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};
const fmtDelta = (n) => (n >= 0 ? `+🪙${n}` : `−🪙${-n}`);
const rewardLabel = (r) => `${r.emoji} ${r.name}`;

function historyList(history) {
  if (!history.length) return el('p', { class: 'muted', text: 'Todavía no hay movimientos.' });
  return el(
    'ul',
    { class: 'history' },
    [...history].reverse().map((h) =>
      el('li', {}, [
        el('span', { class: h.delta >= 0 ? 'plus' : 'minus', text: fmtDelta(h.delta) }),
        el('span', { class: 'h-reason', text: h.reason }),
        el('span', { class: 'h-date', text: fmtDate(h.at) }),
      ])
    )
  );
}

/** Pide un pedido de canje que viene del hijo. */
async function handleRequest(key, name, request) {
  const account = state.bank.accounts[key] || newAccount(name);
  // El precio lo decide el banco: si el premio está en la lista, vale lo de la lista.
  const known = state.rewards.find((r) => normalizeTitle(r.name) === normalizeTitle(request.name));
  const reward = known || request;
  if (account.balance < reward.cost) {
    await alertDialog(
      `${account.name} pidió ${rewardLabel(reward)} (🪙${reward.cost}), pero tiene 🪙${account.balance}. No le alcanza.`,
      '🎁 Pedido de canje'
    );
    return;
  }
  const value = await showDialog({
    title: '🎁 Pedido de canje',
    message:
      `${account.name} quiere canjear ${rewardLabel(reward)} por 🪙${reward.cost}.` +
      (known ? '' : '\n(No está en tu lista de premios.)') +
      `\nSaldo: 🪙${account.balance} → 🪙${account.balance - reward.cost}.\n\n¿Aprobar?`,
    buttons: [
      { label: 'Rechazar', value: null },
      { label: 'Aprobar', value: 'ok', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'ok') return;
  await doRedeem(key, account, reward);
}

async function doRedeem(key, account, reward) {
  const r = redeem(account, reward);
  if (!r.ok) {
    toast(`No le alcanza: tiene 🪙${account.balance}`);
    return;
  }
  state.bank.accounts[key] = r.account;
  commit();
  celebrate('🎁');
  const notify = await confirmDialog(
    `Listo: ${rewardLabel(reward)} para ${account.name}. Le quedan 🪙${r.account.balance}.\n\n¿Le avisás con el saldo actualizado?`,
    'Enviar'
  );
  if (notify) await shareText(currentMessage(r.account));
}

/** El banco elige una cuenta (si hay una sola, esa). Devuelve la clave o null. */
async function chooseAccountKey(title) {
  const list = accounts();
  if (!list.length) {
    toast('Todavía no hay cuentas: se crean al importar tareas');
    return null;
  }
  if (list.length === 1) return accountKey(list[0].name);
  return showDialog({
    title,
    body: el(
      'div',
      { class: 'menu-items' },
      list.map((a) => el('button', { type: 'button', class: 'btn', text: `${a.name} · 🪙${a.balance}`, dataset: { value: accountKey(a.name) } }))
    ),
    buttons: [{ label: 'Cancelar', value: null }],
  });
}

async function bankRedeem(reward) {
  const key = await chooseAccountKey(`¿Quién canjea ${rewardLabel(reward)}?`);
  if (!key) return;
  const account = state.bank.accounts[key];
  if (account.balance < reward.cost) {
    toast(`No le alcanza: ${account.name} tiene 🪙${account.balance}`);
    return;
  }
  const ok = await confirmDialog(
    `¿Canjear ${rewardLabel(reward)} para ${account.name}?\nSaldo: 🪙${account.balance} → 🪙${account.balance - reward.cost}.`,
    'Canjear'
  );
  if (ok) await doRedeem(key, account, reward);
}

async function adjustAccount(key) {
  const account = state.bank.accounts[key];
  const amount = el('input', { type: 'number', min: '1', max: String(MAX_VALUE), placeholder: 'Cantidad', attrs: { inputmode: 'numeric', 'aria-label': 'Cantidad' } });
  const reason = el('input', { type: 'text', maxLength: 60, placeholder: 'Motivo (ej.: ayudó con la compra)', attrs: { 'aria-label': 'Motivo' } });
  const value = await showDialog({
    title: `± Ajuste para ${account.name}`,
    message: `Saldo actual: 🪙${account.balance}`,
    body: el('div', { class: 'dlg-form' }, [amount, reason]),
    buttons: [
      { label: 'Cancelar', value: null },
      { label: '➖ Restar', value: 'minus', variant: 'danger' },
      { label: '➕ Sumar', value: 'plus', variant: 'primary', primary: true },
    ],
  });
  if (!value) return;
  const n = cleanValue(amount.value);
  if (!n) {
    toast('Poné una cantidad');
    return;
  }
  const why = reason.value.trim() || 'Ajuste manual';
  state.bank.accounts[key] = addMovement(account, value === 'plus' ? n : -n, `✍️ ${why}`);
  commit();
  toast(`${account.name}: 🪙${state.bank.accounts[key].balance}`);
}

async function showHistory(title, history) {
  await showDialog({ title, body: historyList(history), buttons: [{ label: 'Cerrar', value: null, primary: true }] });
}

/** Alta o edición de un premio. index = -1 para uno nuevo. */
async function editReward(index) {
  const r = state.rewards[index] || { emoji: '🎁', name: '', cost: 50 };
  const emoji = el('input', { type: 'text', value: r.emoji, maxLength: 8, attrs: { 'aria-label': 'Emoji' } });
  const name = el('input', { type: 'text', value: r.name, maxLength: 60, placeholder: 'Ej.: 1 hora de Play', attrs: { 'aria-label': 'Premio' } });
  const cost = el('input', { type: 'number', value: String(r.cost), min: '0', max: String(MAX_VALUE), attrs: { inputmode: 'numeric', 'aria-label': 'Precio' } });
  const buttons = [
    { label: 'Cancelar', value: null },
    { label: 'Guardar', value: 'save', variant: 'primary', primary: true },
  ];
  if (index >= 0) buttons.unshift({ label: 'Borrar', value: 'delete', variant: 'danger' });
  const value = await showDialog({
    title: index >= 0 ? 'Editar premio' : 'Nuevo premio',
    body: el('div', { class: 'dlg-form' }, [
      el('div', { class: 'edit-row' }, [el('div', { class: 'emoji-field' }, emoji), name]),
      el('label', { class: 'field-row' }, [el('span', { text: 'Precio en 🪙' }), cost]),
    ]),
    buttons,
  });
  if (value === 'delete') {
    if (await confirmDialog(`¿Borrar el premio ${rewardLabel(r)}?`, 'Borrar', 'danger')) {
      state.rewards.splice(index, 1);
      commit();
    }
    return;
  }
  if (value !== 'save') return;
  const clean = cleanReward({ emoji: emoji.value, name: name.value, cost: cost.value });
  if (!clean) {
    toast('Falta el nombre o el precio');
    return;
  }
  const dup = state.rewards.findIndex((x) => normalizeTitle(x.name) === normalizeTitle(clean.name));
  if (dup >= 0 && dup !== index) {
    toast('Ya hay un premio con ese nombre');
    return;
  }
  if (index >= 0) state.rewards[index] = clean;
  else state.rewards.push(clean);
  commit();
}

function rewardRow(r, i, actions) {
  return el('li', { class: 'reward' }, [
    el('span', { class: 'r-emoji', text: r.emoji }),
    el('span', { class: 'r-name', text: r.name }),
    el('span', { class: 'coins', text: `🪙${r.cost}` }),
    ...actions.map((a) => el('button', { type: 'button', class: `btn small ${a.variant || ''}`, text: a.label, dataset: { value: `${a.act}:${i}` }, attrs: a.aria ? { 'aria-label': a.aria } : {} })),
  ]);
}

/** Panel del banco: cuentas, movimientos, ajustes y premios. */
async function bankPanel() {
  for (;;) {
    const body = el('div', { class: 'panel' });
    const list = accounts();
    if (!list.length) body.append(el('p', { class: 'muted', text: 'Las cuentas se crean solas cuando importás las tareas de alguien.' }));
    for (const a of list) {
      const key = accountKey(a.name);
      const streak = activeStreak(a);
      body.append(
        el('div', { class: 'account' }, [
          el('div', { class: 'cash-row' }, [
            el('strong', { text: a.name }),
            el('span', { class: 'cash-amount', text: `🪙${a.balance}` }),
            streak ? el('span', { class: 'cash-streak', text: `🔥${streak}` }) : null,
          ]),
          el('div', { class: 'row-buttons' }, [
            el('button', { type: 'button', class: 'btn small', text: '📜 Movimientos', dataset: { value: `hist:${key}` } }),
            el('button', { type: 'button', class: 'btn small', text: '± Ajuste', dataset: { value: `adjust:${key}` } }),
          ]),
        ])
      );
    }
    body.append(el('h3', { text: '🎁 Premios' }));
    body.append(
      el(
        'ul',
        { class: 'rewards' },
        state.rewards.map((r, i) =>
          rewardRow(r, i, [
            { act: 'redeem', label: 'Canjear', variant: 'primary' },
            { act: 'editr', label: '✏️', aria: `Editar ${r.name}` },
          ])
        )
      )
    );
    body.append(el('button', { type: 'button', class: 'btn', text: '➕ Agregar premio', dataset: { value: 'addr:-1' } }));

    const value = await showDialog({ title: '🏦 TareaCash', body, buttons: [{ label: 'Cerrar', value: null, primary: true }] });
    if (!value) return;
    const [act, arg] = value.split(/:(.*)/s);
    if (act === 'hist') await showHistory(`📜 ${state.bank.accounts[arg].name}`, state.bank.accounts[arg].history);
    else if (act === 'adjust') await adjustAccount(arg);
    else if (act === 'redeem') await bankRedeem(state.rewards[Number(arg)]);
    else if (act === 'editr') await editReward(Number(arg));
    else if (act === 'addr') await editReward(-1);
  }
}

/** El hijo pide un canje: arma un mensaje para el banco. */
async function requestReward(reward) {
  if (state.wallet && state.wallet.amount < reward.cost) {
    await alertDialog(`Te faltan 🪙${reward.cost - state.wallet.amount} para ${rewardLabel(reward)}. ¡Seguí haciendo tareas! 💪`, 'Todavía no');
    return;
  }
  const ok = await confirmDialog(`¿Pedir ${rewardLabel(reward)} por 🪙${reward.cost}? Se lo mandás al banco para que lo apruebe.`, 'Pedir');
  if (!ok) return;
  const who = state.name || 'Alguien';
  const link = importLink(state.name, state.tasks, { c: requestPayload(reward) });
  await shareText(`🎁 ${who} quiere canjear: ${rewardLabel(reward)} (🪙${reward.cost})\n\nAbrir en la app 👇\n${link}`);
}

/** Panel del hijo: saldo, premios para pedir, meta y movimientos. */
async function kidPanel() {
  for (;;) {
    const body = el('div', { class: 'panel' });
    const w = state.wallet;
    body.append(
      w
        ? el('div', { class: 'cash-row' }, [
            el('span', { class: 'cash-amount', text: `🪙${w.amount}` }),
            el('span', { class: 'muted', text: 'TareaCash' }),
            w.streak ? el('span', { class: 'cash-streak', text: `🔥${w.streak}` }) : null,
          ])
        : el('p', { class: 'muted', text: 'Todavía no recibiste tu saldo. Llega cuando el banco te manda las tareas.' })
    );
    body.append(el('h3', { text: '🎁 Premios' }));
    if (!state.rewards.length) body.append(el('p', { class: 'muted', text: 'No hay premios cargados.' }));
    body.append(
      el(
        'ul',
        { class: 'rewards' },
        state.rewards.map((r, i) =>
          rewardRow(r, i, [
            { act: 'goal', label: normalizeTitle(state.goal) === normalizeTitle(r.name) ? '⭐' : '☆', aria: `Elegir ${r.name} como meta` },
            { act: 'req', label: 'Pedir', variant: 'primary' },
          ])
        )
      )
    );
    if (w) {
      body.append(el('h3', { text: '📜 Últimos movimientos' }));
      body.append(historyList(w.history));
    }
    const value = await showDialog({ title: '🪙 Mis TareaCash', body, buttons: [{ label: 'Cerrar', value: null, primary: true }] });
    if (!value) return;
    const [act, arg] = value.split(':');
    const reward = state.rewards[Number(arg)];
    if (act === 'req') await requestReward(reward);
    else if (act === 'goal') {
      state.goal = normalizeTitle(state.goal) === normalizeTitle(reward.name) ? '' : reward.name;
      commit();
    }
  }
}

const cashPanel = () => (isBank() ? bankPanel() : kidPanel());

/* ---------- Modo banco ---------- */

async function hashPin(pin) {
  const data = new TextEncoder().encode('tareas-familia:' + pin);
  if (window.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (const b of data) h = ((h << 5) + h + b) | 0;
  return 'djb2:' + h;
}

function pinInput(label) {
  return el('input', {
    type: 'password',
    maxLength: 4,
    placeholder: label,
    attrs: { inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', 'aria-label': label },
  });
}

async function checkPin() {
  const input = pinInput('PIN');
  const value = await showDialog({
    title: 'PIN del banco',
    message: 'Ingresá el PIN de 4 números.',
    body: input,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Aceptar', value: 'ok', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'ok') return false;
  if ((await hashPin(input.value)) === state.bank.pinHash) return true;
  toast('PIN incorrecto');
  return false;
}

async function bankMenu() {
  if (isBank()) {
    const value = await showDialog({
      title: '🏦 Modo banco',
      message: 'Este celular es el banco: suma las TareaCash al importar tareas hechas y descuenta los canjes.\n\n¿Querés desactivarlo? Las cuentas no se borran.',
      buttons: [
        { label: 'Cancelar', value: null },
        { label: 'Desactivar', value: 'off', variant: 'danger' },
      ],
    });
    if (value !== 'off' || !(await checkPin())) return;
    state.bank.enabled = false;
    commit();
    toast('Modo banco desactivado');
    return;
  }
  if (state.bank?.pinHash) {
    if (!(await checkPin())) return;
    state.bank.enabled = true;
    commit();
    toast('Modo banco activado 🏦');
    return;
  }
  const p1 = pinInput('PIN nuevo');
  const p2 = pinInput('Repetir PIN');
  const value = await showDialog({
    title: '🏦 Activar modo banco',
    message:
      'Activalo solo en el celular de quien lleva la cuenta (papá o mamá). Este celular va a sumar las TareaCash cuando importe tareas hechas, y a descontar los canjes.\n\nElegí un PIN de 4 números para que nadie más lo pueda desactivar.',
    body: el('div', { class: 'dlg-form' }, [p1, p2]),
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Activar', value: 'ok', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'ok') return;
  if (!/^\d{4}$/.test(p1.value)) {
    toast('El PIN tiene que ser de 4 números');
    return;
  }
  if (p1.value !== p2.value) {
    toast('Los PIN no coinciden');
    return;
  }
  state.bank = { enabled: true, pinHash: await hashPin(p1.value), accounts: state.bank?.accounts || {} };
  commit();
  toast('Modo banco activado 🏦');
}

async function editValues() {
  const field = (label, value) => {
    const input = el('input', { type: 'number', value: String(value), min: '0', max: String(MAX_VALUE), attrs: { inputmode: 'numeric' } });
    return { input, row: el('label', { class: 'field-row' }, [el('span', { text: label }), input]) };
  };
  const fields = [field('🔴 Alta', state.values[0]), field('🟡 Media', state.values[1]), field('🟢 Baja', state.values[2]), field('⭐ Bonus día completo', state.bonus)];
  const value = await showDialog({
    title: '⚙️ Valores de TareaCash',
    message: 'Valor por defecto de las tareas nuevas según su prioridad, y el bonus cuando están todas hechas.',
    body: el('div', { class: 'dlg-form' }, fields.map((f) => f.row)),
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Guardar', value: 'save', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'save') return;
  state.values = fields.slice(0, 3).map((f, i) => cleanValue(f.input.value, state.values[i]));
  state.bonus = cleanValue(fields[3].input.value, DEFAULT_BONUS);
  commit();
  $('#newValue').value = String(state.values[Number($('#newPriority').value)]);
  toast('Valores guardados');
}

/* ---------- Eventos ---------- */

const resetNewValue = linkValueToPriority($('#newPriority'), $('#newValue'));
$('#newValue').value = String(state.values[1]);

$('#addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#newTitle');
  const select = $('#newPriority');
  const valueEl = $('#newValue');
  if (!cleanTitle(input.value)) {
    input.focus();
    return;
  }
  const priority = Number(select.value);
  const added = await addTask(input.value, priority, cleanValue(valueEl.value, state.values[priority]));
  if (added) {
    input.value = '';
    select.value = '1';
    valueEl.value = String(state.values[1]);
    resetNewValue();
  }
  input.focus();
});

list.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const key = btn.closest('li').dataset.key;
  const act = btn.dataset.act;
  if (act === 'toggle') toggleTask(key);
  else if (act === 'edit') editTask(key);
  else if (act === 'delete') deleteTask(key);
});

$('#sendBtn').addEventListener('click', send);
$('#cashCard').addEventListener('click', cashPanel);
$('#receiveBtn').addEventListener('click', pasteDialog);
window.addEventListener('hashchange', checkIncoming);

$('#menuBtn').addEventListener('click', () => menu.showModal());

menu.addEventListener('click', (e) => {
  // Tocar fuera del menú (en el fondo) lo cierra.
  if (e.target === menu) {
    menu.close();
    return;
  }
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  menu.close();
  const actions = {
    'uncheck-all': uncheckAll,
    'delete-done': deleteDone,
    name: editName,
    copy: copyMessage,
    bank: bankMenu,
    values: editValues,
    cash: cashPanel,
    sound: () => {
      state.sound = !state.sound;
      commit();
      if (state.sound) ding();
    },
  };
  actions[btn.dataset.action]?.();
});

// Si otra pestaña cambia los datos, recargarlos.
window.addEventListener('storage', () => {
  state = loadState();
  render();
});

render();
checkIncoming();

// PWA: registrar el service worker (offline e instalable).
function showUpdateBanner() {
  if ($('#updateBanner')) return;
  document.body.append(
    el('div', { id: 'updateBanner', class: 'update-banner', attrs: { role: 'status' } }, [
      el('span', { text: '✨ Hay una versión nueva' }),
      el('button', { type: 'button', class: 'btn primary small', text: 'Actualizar', onClick: () => location.reload() }),
    ])
  );
}

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  // Cuando se activa un service worker nuevo, avisar (salvo en la primera instalación).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showUpdateBanner();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        // La app instalada puede quedar abierta días: buscar versiones nuevas al volver a ella.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}
