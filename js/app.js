// Arranque, eventos y render.
import { loadState, saveState, MAX_NAME } from './store.js';
import { cleanTitle, normalizeTitle, sortTasks, buildMessage, PRIORITY_LABELS, MAX_TITLE } from './sync.js';
import { $, el, showDialog, confirmDialog, toast } from './ui.js';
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

function prioritySelect(value) {
  const select = el('select', { attrs: { 'aria-label': 'Prioridad' } });
  ['🔴 Alta', '🟡 Media', '🟢 Baja'].forEach((label, i) => {
    select.append(el('option', { value: String(i), text: label, selected: i === value }));
  });
  return select;
}

async function addTask(rawTitle, priority) {
  const title = cleanTitle(rawTitle);
  if (!title) return false;
  const idx = indexOfTitle(title);
  if (idx >= 0) {
    const existing = state.tasks[idx];
    const ok = await confirmDialog(
      `Ya existe la tarea «${existing.title}». ¿Querés actualizarla con prioridad ${PRIORITY_LABELS[priority]}?`,
      'Actualizar'
    );
    if (!ok) return false;
    existing.title = title;
    existing.priority = priority;
    commit();
    toast('Tarea actualizada');
    return true;
  }
  state.tasks.push({ title, priority, done: false });
  commit();
  return true;
}

async function editTask(key) {
  const task = state.tasks.find((t) => normalizeTitle(t.title) === key);
  if (!task) return;
  const input = el('input', { type: 'text', value: task.title, maxLength: MAX_TITLE, attrs: { 'aria-label': 'Título' } });
  const select = prioritySelect(task.priority);
  const value = await showDialog({
    title: 'Editar tarea',
    body: el('div', { class: 'dlg-form' }, [input, select]),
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

/* ---------- Eventos ---------- */

$('#addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#newTitle');
  const select = $('#newPriority');
  if (!cleanTitle(input.value)) {
    input.focus();
    return;
  }
  const added = await addTask(input.value, Number(select.value));
  if (added) {
    input.value = '';
    select.value = '1';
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
