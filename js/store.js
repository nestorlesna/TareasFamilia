// Leer y guardar el estado en localStorage.
import { cleanTitle } from './sync.js';

const KEY = 'tareas-familia:v1';
const MAX_NAME = 30;

function emptyState() {
  return { name: '', tasks: [] };
}

function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks)) return emptyState();
  const tasks = [];
  for (const t of raw.tasks) {
    if (!t || typeof t !== 'object') continue;
    const title = cleanTitle(t.title);
    if (!title) continue;
    const priority = [0, 1, 2].includes(t.priority) ? t.priority : 1;
    tasks.push({ title, priority, done: t.done === true });
  }
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_NAME) : '';
  return { name, tasks };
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
    localStorage.setItem(KEY, JSON.stringify({ name: state.name, tasks: state.tasks }));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la app sigue funcionando en memoria.
  }
}

export { MAX_NAME };
