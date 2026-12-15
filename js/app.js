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

/* ---------- Render ---------- */

function render() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  $('#heading').textContent = state.name ? `Tareas de ${state.name}` : 'Tareas';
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

function toggleTask(key) {
  const task = state.tasks.find((t) => normalizeTitle(t.title) === key);
  if (!task) return;
  task.done = !task.done;
  commit();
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

function currentMessage() {
  return buildMessage(state.name, state.tasks, importLink(state.name, state.tasks));
}

async function send() {
  if (!state.tasks.length) {
    toast('No hay tareas para enviar');
    return;
  }
  await shareText(currentMessage());
}

async function copyMessage() {
  if (!state.tasks.length) {
    toast('No hay tareas para copiar');
    return;
  }
  const text = currentMessage();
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
  if (!result || !result.ok || result.tasks.length === 0) {
    await alertDialog(INVALID_MESSAGE, 'No se pudo importar');
    return;
  }
  const { from, tasks } = result;
  const n = tasks.length;
  const what = n === 1 ? '1 tarea' : `${n} tareas`;
  const preview = el(
    'ul',
    { class: 'preview-list' },
    sortTasks(tasks).map((t) => el('li', { text: `${t.done ? '✅' : '⬜'} ${t.title}` }))
  );
  const value = await showDialog({
    title: 'Recibir tareas',
    message: `${from ? `${from} te envió` : 'Te enviaron'} ${what}. ¿Importar?`,
    body: preview,
    buttons: [
      { label: 'Cancelar', value: null },
      { label: 'Importar', value: 'import', variant: 'primary', primary: true },
    ],
  });
  if (value !== 'import') return;
  const merged = mergeTasks(state.tasks, tasks, { defaults: state.values });
  state.tasks = merged.tasks;
  commit();
  toast(importSummary(from, merged.added, merged.updated));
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
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
