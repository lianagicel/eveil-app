// Arreglos de diciembre: diseños sin descuento, datos opcionales, no repetir preguntas, reintentar la IA
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs, addDays } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { createLia, makeTools } from '../src/lia.js';

const mk = () => { const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => toAbs('2026-11-26', '09:00') }).init(); seedEveil(E); E.setSetting('ai_enabled', true); return E; };
const svc = (E, n) => E.listServices(true).find(s => s.name === n);
const firstSlot = (E, id) => { for (let i = 1; i < 20; i++) { const s = E.findSlots({ serviceId: id, date: addDays('2026-11-26', i) }).slots[0]; if (s) return s; } };

test('French sin descuento en efectivo; en caja el 10% sólo sobre el semi', () => {
  const E = mk(); const fr = svc(E, 'French'), semi = svc(E, 'Esmaltado semipermanente');
  assert.strictEqual(E.cashOf(fr), fr.price); assert.strictEqual(E.cashOf(semi), Math.round(semi.price * 0.9));
  const c = E.createClient({ first_name: 'A', phone: '1144441112' }); const sl = firstSlot(E, semi.id);
  const r = E.bookMulti({ clientId: c.id, serviceIds: [semi.id, fr.id], proId: sl.proId, start: sl.start, force: true }); assert.ok(r.ok);
  assert.strictEqual(E.apptMoney(E.getAppt(r.appointment.id)).cash_total, Math.round(semi.price * 0.9) + fr.price);
});

test('con el nombre alcanza: los demás datos se piden una vez y si no los da se reserva igual', () => {
  const E = mk(); const c = E.createClient({ first_name: 'Caro', phone: '1155553333' }); const T = makeTools(E, E.convForClient(c.id).id);
  const s = svc(E, 'Esmaltado semipermanente'); const sl = firstSlot(E, s.id);
  T.horarios({ servicio_id: s.id, fecha: sl.date });
  assert.strictEqual(T.reservar(1, true).error, 'FALTAN_DATOS');
  assert.ok(T.reservar(1, true).ok, 'no reservó al segundo intento');
});

test('sin nombre no se reserva', () => {
  const E = mk(); const c = E.upsertClientByPhone('5491155555555', {}); const T = makeTools(E, E.convForClient(c.id).id);
  const s = svc(E, 'Esmaltado semipermanente'); const sl = firstSlot(E, s.id);
  T.horarios({ servicio_id: s.id, fecha: sl.date }); T.guardarDatos({ no_quiere: true });
  assert.deepStrictEqual(T.reservar(1, true).faltan, ['nombre']);
});

test('no repite "qué día y horario" si la clienta no contestó', async () => {
  const E = mk(); let n = 0;
  const texts = ['Listo! Qué día y horario te queda más cómodo? ⏰', 'Dale! Qué días y en qué horarios podés venir? Así te busco lo que más te quede cómodo ⏰', 'Ah perfecto, entonces no hace falta retiro 🤍 Qué día y en qué horario podés venir? ⏰'];
  const lia = createLia(E, { retryDelays: [], ai: async () => ({ content: [{ type: 'text', text: texts[n++] }] }) });
  assert.match((await lia.handleInbound('5491100000005', 'semi')).reply, /Qué día/);
  assert.ok(!(await lia.handleInbound('5491100000005', 'trabajo')).reply);
  assert.strictEqual((await lia.handleInbound('5491100000005', 'uñas naturales')).reply, 'Ah perfecto, entonces no hace falta retiro 🤍');
});

test('la IA falla una vez: reintenta y no manda "ya te respondo"', async () => {
  const E = mk(); let n = 0;
  const lia = createLia(E, { retryDelays: [1, 1], ai: async () => { if (++n === 1) throw new Error('overloaded'); return { content: [{ type: 'text', text: 'Hola! Sí, hacemos laminado 🤍' }] }; } });
  const r = await lia.handleInbound('5491100000004', 'hacen laminado?');
  assert.doesNotMatch(r.reply || '', /ya te respondo/i);
});
