// Lógica pura de tareas: normalizar, ordenar, armar y leer el payload, merge.
// Sin DOM, sin localStorage y sin la global LZString: las funciones de
// compresión se reciben por parámetro, para poder testearlo con Node.

export const PAYLOAD_VERSION = 1;
export const INVALID_MESSAGE = 'El mensaje no es válido o está incompleto';

export const MAX_TITLE = 100;

/** Prioridades: 0 = alta, 1 = media, 2 = baja. */
export const PRIORITY_LABELS = ['Alta', 'Media', 'Baja'];

/** TareaCash por defecto según la prioridad (alta, media, baja). */
export const DEFAULT_VALUES = [30, 20, 10];
export const MAX_VALUE = 9999;

/** Valor en TareaCash: entero entre 0 y 9999. Si no es válido devuelve `fallback`. */
export function cleanValue(value, fallback = null) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  const i = Math.round(n);
  return i >= 0 && i <= MAX_VALUE ? i : fallback;
}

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

/* ---------- Payload ---------- */

/**
 * Arma el objeto compacto: {"v":1,"de":"Papá","t":[["Tender la cama",0,1,30], ...]}.
 * Cada tarea es [titulo, prioridad, hecha, valor]. "de" solo se incluye si hay nombre.
 * `extra` agrega campos opcionales (s: saldo, p: premios, c: pedido de canje);
 * un parser viejo los ignora.
 */
export function buildPayloadObject(name, tasks, extra = {}) {
  const obj = { v: PAYLOAD_VERSION };
  const de = String(name ?? '').trim();
  if (de) obj.de = de;
  obj.t = sortTasks(tasks).map((t) => {
    const item = [t.title, t.priority, t.done ? 1 : 0];
    const value = cleanValue(t.value);
    if (value !== null) item.push(value);
    return item;
  });
  for (const [k, v] of Object.entries(extra)) if (v != null) obj[k] = v;
  return obj;
}

/** Serializa y comprime el payload con la función recibida (p. ej. LZString.compressToEncodedURIComponent). */
export function encodePayload(name, tasks, compress, extra = {}) {
  return compress(JSON.stringify(buildPayloadObject(name, tasks, extra)));
}

/**
 * Valida un objeto de payload ya parseado.
 * Devuelve { ok: true, from, tasks } o { ok: false, error }.
 * Descarta títulos vacíos, recorta los de más de 100 y si un título viene
 * repetido se queda con el último.
 */
export function parsePayloadObject(obj) {
  if (!obj || typeof obj !== 'object' || obj.v !== PAYLOAD_VERSION || !Array.isArray(obj.t)) {
    return { ok: false, error: INVALID_MESSAGE };
  }
  const byKey = new Map();
  for (const item of obj.t) {
    if (!Array.isArray(item)) continue;
    const title = cleanTitle(typeof item[0] === 'string' ? item[0] : '');
    if (!title) continue;
    const priority = [0, 1, 2].includes(item[1]) ? item[1] : 1;
    const done = item[2] === 1 || item[2] === true;
    const value = cleanValue(item[3]);
    const key = normalizeTitle(title);
    byKey.delete(key);
    byKey.set(key, { title, priority, done, value });
  }
  const from = typeof obj.de === 'string' ? obj.de.replace(/\s+/g, ' ').trim().slice(0, 30) : '';
  return { ok: true, from, tasks: [...byKey.values()], extra: obj };
}

/** Descomprime y parsea un payload. Nunca lanza: devuelve { ok:false, error } si algo falla. */
export function decodePayload(encoded, decompress) {
  try {
    const json = decompress(String(encoded ?? ''));
    if (!json) return { ok: false, error: INVALID_MESSAGE };
    return parsePayloadObject(JSON.parse(json));
  } catch {
    return { ok: false, error: INVALID_MESSAGE };
  }
}

/** Busca un link con "#i=<payload>" dentro de un texto. Devuelve el payload o null. */
export function extractPayload(text) {
  const m = /#i=([A-Za-z0-9+\-$%]+)/.exec(String(text ?? ''));
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/* ---------- Merge ---------- */

/**
 * Aplica la regla de sincronización: lo recibido manda.
 * - Si no existe, se agrega.
 * - Si existe, se reemplazan título, prioridad, hecha y valor.
 * - Las locales que no vienen quedan como están (nunca borra).
 * Con `keepLocalValue` (celular banco) el valor lo decide el banco: las que
 * ya existen conservan el suyo y las nuevas toman el valor por defecto de su
 * prioridad, sin importar el que traigan.
 * Si una tarea llega sin valor (app vieja), se conserva el local o se usa el
 * valor por defecto de su prioridad.
 * Devuelve { tasks, added, updated } sin modificar los arreglos originales.
 */
export function mergeTasks(local, incoming, { keepLocalValue = false, defaults = DEFAULT_VALUES } = {}) {
  const tasks = local.map((t) => ({ ...t }));
  const index = new Map(tasks.map((t, i) => [normalizeTitle(t.title), i]));
  let added = 0;
  let updated = 0;
  for (const inc of incoming) {
    const key = normalizeTitle(inc.title);
    const existing = index.has(key) ? tasks[index.get(key)] : null;
    const incValue = cleanValue(inc.value);
    let value;
    if (existing && (keepLocalValue || incValue === null)) value = existing.value;
    else if (keepLocalValue) value = defaults[inc.priority] ?? DEFAULT_VALUES[1];
    else value = incValue ?? defaults[inc.priority] ?? DEFAULT_VALUES[1];
    const task = { title: inc.title, priority: inc.priority, done: !!inc.done, value };
    if (existing) {
      tasks[index.get(key)] = task;
      updated++;
    } else {
      index.set(key, tasks.length);
      tasks.push(task);
      added++;
    }
  }
  return { tasks, added, updated };
}

/** Resumen para mostrar al terminar de importar. */
export function importSummary(from, added, updated) {
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const head = from ? `Recibido de ${from}` : 'Recibido';
  return `${head}: ${plural(added, 'nueva', 'nuevas')}, ${plural(updated, 'actualizada', 'actualizadas')}`;
}

/* ---------- Mensaje ---------- */

const PRIORITY_EMOJI = ['🔴', '🟡', '🟢'];

/**
 * Texto legible para WhatsApp: hechas primero, después pendientes por
 * prioridad, y al final el link de importación.
 */
export function buildMessage(name, tasks, link, { balanceLine = '' } = {}) {
  const sorted = sortTasks(tasks);
  const done = sorted.filter((t) => t.done);
  const pending = sorted.filter((t) => !t.done);
  const who = String(name ?? '').trim();
  const coins = (t) => (cleanValue(t.value) ? ` (🪙${t.value})` : '');
  const lines = [`📋 Tareas${who ? ` de ${who}` : ''} (${done.length}/${tasks.length} hechas)`];
  for (const t of done) lines.push(`✅ ${t.title}${coins(t)}`);
  for (const t of pending) lines.push(`⬜ ${PRIORITY_EMOJI[t.priority]} ${t.title}${coins(t)}`);
  if (balanceLine) lines.push('', balanceLine);
  lines.push('', 'Abrir en la app 👇', link);
  return lines.join('\n');
}
