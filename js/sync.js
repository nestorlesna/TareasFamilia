// Lógica pura de tareas: normalizar, ordenar.
// Sin DOM ni localStorage, para poder testearlo con Node.

export const MAX_TITLE = 100;

/** Prioridades: 0 = alta, 1 = media, 2 = baja. */
export const PRIORITY_LABELS = ['Alta', 'Media', 'Baja'];

/** Limpia un título para guardarlo: espacios colapsados, sin bordes, máximo 100. */
export function cleanTitle(title) {
  return String(title ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE).trim();
}

/** Clave de una tarea: sin espacios de más, minúsculas y sin tildes. */
export function normalizeTitle(title) {
  return String(title ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Pendientes primero, después por prioridad, después alfabético. No modifica el original. */
export function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return normalizeTitle(a.title).localeCompare(normalizeTitle(b.title), 'es');
  });
}
