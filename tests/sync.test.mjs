import { test } from 'node:test';
import assert from 'node:assert/strict';
import LZString from 'lz-string';
import {
  normalizeTitle,
  sortTasks,
  buildPayloadObject,
  encodePayload,
  decodePayload,
  parsePayloadObject,
  extractPayload,
  mergeTasks,
  importSummary,
  buildMessage,
  INVALID_MESSAGE,
  DEFAULT_VALUES,
  cleanValue,
} from '../js/sync.js';

const compress = LZString.compressToEncodedURIComponent;
const decompress = LZString.decompressFromEncodedURIComponent;

const T = (title, priority = 1, done = false, value = DEFAULT_VALUES[priority]) => ({ title, priority, done, value });

test('la normalización trata como iguales títulos con espacios, mayúsculas y tildes', () => {
  const a = normalizeTitle('Tender la cama');
  assert.equal(normalizeTitle('  tender  la CAMA '), a);
  assert.equal(normalizeTitle('Tendér la cama'), a);
  assert.equal(a, 'tender la cama');
});

test('el merge agrega las tareas nuevas', () => {
  const { tasks, added } = mergeTasks([T('Tender la cama', 0)], [T('Ordenar el cuarto', 1), T('Regar', 2)]);
  assert.equal(added, 2);
  assert.deepEqual(
    tasks.map((t) => t.title),
    ['Tender la cama', 'Ordenar el cuarto', 'Regar']
  );
});

test('el merge actualiza prioridad, estado y título de las existentes, incluido desmarcar', () => {
  const local = [T('Tender la cama', 0, true), T('Ordenar el cuarto', 1, false)];
  const incoming = [T('tender la CAMA', 2, false), T('Ordenar el cuarto', 0, true)];
  const { tasks, updated, added } = mergeTasks(local, incoming);
  assert.equal(added, 0);
  assert.equal(updated, 2);
  assert.deepEqual(tasks, [T('tender la CAMA', 2, false), T('Ordenar el cuarto', 0, true)]);
  // No modifica el arreglo original.
  assert.deepEqual(local[0], T('Tender la cama', 0, true));
});

test('el merge no borra las tareas locales que no vienen en el mensaje', () => {
  const local = [T('Tender la cama'), T('Lavarse los dientes', 0, true)];
  const { tasks } = mergeTasks(local, [T('Regar', 2)]);
  assert.equal(tasks.length, 3);
  assert.ok(tasks.some((t) => t.title === 'Lavarse los dientes' && t.done));
});

test('el conteo de nuevas y actualizadas es correcto', () => {
  const local = [T('A'), T('B'), T('C')];
  const incoming = [T('a', 0), T('B', 2, true), T('D'), T('E')];
  const { added, updated, tasks } = mergeTasks(local, incoming);
  assert.equal(added, 2);
  assert.equal(updated, 2);
  assert.equal(tasks.length, 5);
  assert.equal(importSummary('Papá', added, updated), 'Recibido de Papá: 2 nuevas, 2 actualizadas');
  assert.equal(importSummary('', 1, 1), 'Recibido: 1 nueva, 1 actualizada');
});

test('un payload inválido devuelve un error y no lanza', () => {
  const casos = [
    '',
    'basura!!!',
    compress('esto no es json'),
    compress(JSON.stringify({ v: 2, t: [] })),
    compress(JSON.stringify({ v: 1 })),
    compress('null'),
    null,
    undefined,
  ];
  for (const c of casos) {
    const r = decodePayload(c, decompress);
    assert.equal(r.ok, false, `debería fallar: ${c}`);
    assert.equal(r.error, INVALID_MESSAGE);
  }
  // Una función de descompresión que explota tampoco rompe.
  const r = decodePayload('x', () => {
    throw new Error('boom');
  });
  assert.equal(r.ok, false);
});

test('al parsear se descartan títulos vacíos y se recortan los largos', () => {
  const largo = 'x'.repeat(150);
  const r = parsePayloadObject({ v: 1, t: [['   ', 0, 0], [largo, 1, 1], ['Ok', 9, 0], 'nada'] });
  assert.equal(r.ok, true);
  assert.equal(r.tasks.length, 2);
  assert.equal(r.tasks[0].title.length, 100);
  assert.equal(r.tasks[1].priority, 1);
});

test('ida y vuelta: payload → comprimir → descomprimir → parsear da las mismas tareas', () => {
  const tasks = [T('Tender la cama', 0, true), T('Ordenar el cuarto', 1), T('Regar las plantas 🌱', 2), T('<img src=x>', 1, true)];
  const obj = buildPayloadObject('Papá', tasks);
  assert.equal(obj.v, 1);
  assert.equal(obj.de, 'Papá');
  assert.deepEqual(obj.t[0], ['Ordenar el cuarto', 1, 0, 20]);

  const encoded = encodePayload('Papá', tasks, compress);
  const link = `https://ejemplo.github.io/tareas/#i=${encoded}`;
  const r = decodePayload(extractPayload(`Mirá:\n${link}\nchau`), decompress);
  assert.equal(r.ok, true);
  assert.equal(r.from, 'Papá');
  assert.deepEqual(sortTasks(r.tasks), sortTasks(tasks));
});

test('sin nombre el payload no lleva "de"', () => {
  const obj = buildPayloadObject('  ', [T('A')]);
  assert.equal('de' in obj, false);
});

test('extractPayload devuelve null si no hay link', () => {
  assert.equal(extractPayload('un texto cualquiera'), null);
  assert.equal(extractPayload(''), null);
});

test('el orden es pendientes primero, después prioridad, después alfabético', () => {
  const tasks = [T('Zeta', 2), T('beta', 0, true), T('Alfa', 1), T('Ábaco', 1), T('Casa', 0), T('Árbol', 0, true)];
  assert.deepEqual(
    sortTasks(tasks).map((t) => t.title),
    ['Casa', 'Ábaco', 'Alfa', 'Zeta', 'Árbol', 'beta']
  );
});

test('el mensaje de WhatsApp tiene el formato esperado', () => {
  const tasks = [T('Ordenar el cuarto', 0), T('Tender la cama', 0, true), T('Regar las plantas', 2), T('Hacer los deberes', 1), T('Lavarse los dientes', 1, true)];
  const msg = buildMessage('Papá', tasks, 'https://x/#i=abc', { balanceLine: '💰 Saldo de Juan: 🪙120' });
  assert.equal(
    msg,
    [
      '📋 Tareas de Papá (2/5 hechas)',
      '✅ Tender la cama (🪙30)',
      '✅ Lavarse los dientes (🪙20)',
      '⬜ 🔴 Ordenar el cuarto (🪙30)',
      '⬜ 🟡 Hacer los deberes (🪙20)',
      '⬜ 🟢 Regar las plantas (🪙10)',
      '',
      '💰 Saldo de Juan: 🪙120',
      '',
      'Abrir en la app 👇',
      'https://x/#i=abc',
    ].join('\n')
  );
  assert.ok(buildMessage('', tasks, 'u').startsWith('📋 Tareas (2/5 hechas)'));
});

test('cleanValue acepta enteros de 0 a 9999 y rechaza lo demás', () => {
  assert.equal(cleanValue(20), 20);
  assert.equal(cleanValue('35'), 35);
  assert.equal(cleanValue(0), 0);
  assert.equal(cleanValue(-1), null);
  assert.equal(cleanValue(10000), null);
  assert.equal(cleanValue('abc', 5), 5);
  assert.equal(cleanValue(undefined), null);
});

test('el payload lleva el valor como 4.º elemento y un mensaje viejo sin valor sigue siendo válido', () => {
  const obj = buildPayloadObject('', [T('A', 0, false, 45)]);
  assert.deepEqual(obj.t[0], ['A', 0, 0, 45]);
  const viejo = parsePayloadObject({ v: 1, t: [['A', 0, 1]] });
  assert.equal(viejo.ok, true);
  assert.equal(viejo.tasks[0].value, null);
});

test('el merge usa el valor recibido, salvo en el banco (keepLocalValue)', () => {
  const local = [T('A', 1, false, 20)];
  const incoming = [T('A', 1, true, 999), T('B', 0, false, 50)];
  assert.equal(mergeTasks(local, incoming).tasks[0].value, 999);
  const banco = mergeTasks(local, incoming, { keepLocalValue: true }).tasks;
  assert.equal(banco[0].value, 20);
  assert.equal(banco[1].value, 30); // en el banco las nuevas toman el valor por defecto
});

test('si llega una tarea sin valor se conserva el local o se usa el de su prioridad', () => {
  const local = [T('A', 1, false, 25)];
  const { tasks } = mergeTasks(local, [{ title: 'A', priority: 1, done: true, value: null }, { title: 'B', priority: 2, done: false, value: null }]);
  assert.equal(tasks[0].value, 25);
  assert.equal(tasks[1].value, 10);
});
