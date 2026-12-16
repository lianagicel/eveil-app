// La clienta cambia de idea: Alba no puede reservar con opciones viejas y mueve el turno que ya tiene.
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs, addDays } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { makeTools } from '../src/lia.js';

const mk = () => { const clock = { v: toAbs('2026-11-26', '09:00') }; const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init(); seedEveil(E); E.clock_ = clock; return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;

function setup() {
  const E = mk(); const c = E.createClient({ first_name: 'Ana', last_name: 'Paz', phone: '1144440000', email: 'ana@x.com', birthdate: '1995-03-14' });
  const conv = E.convForClient(c.id); return { E, c, T: makeTools(E, conv.id), conv };
}
const firstDay = (E, svc, from) => { for (let i = 0; i < 20; i++) { const d = addDays(from, i); const r = E.findSlots({ serviceId: svc, date: d }); if (r.slots.length) return { d, s: r.slots }; } };

test('opciones de hace horas no se reservan: hay que buscar de nuevo', () => {
  const { E, T } = setup(); const svc = sid(E, 'Esmaltado semipermanente');
  const { d } = firstDay(E, svc, '2026-11-27');
  assert.ok(T.horarios({ servicio_id: svc, fecha: d }).opciones.length);
  E.clock_.v += 5 * 60; // la clienta vuelve 5 horas después
  const r = T.reservar(1, true); assert.strictEqual(r.ok, false); assert.match(r.error, /OPCIONES_VIEJAS/);
});

test('ya reservó el viernes y pide el sábado: se mueve el mismo turno, no se duplica', () => {
  const { E, c, T } = setup(); const svc = sid(E, 'Esmaltado semipermanente');
  const a = firstDay(E, svc, '2026-12-04'); T.horarios({ servicio_id: svc, fecha: a.d });
  const r1 = T.reservar(1, true); assert.ok(r1.ok, JSON.stringify(r1));
  E.clock_.v += 3 * 60; // más tarde, "al final no puedo, tenés el sábado?"
  const b = firstDay(E, svc, addDays(a.d, 1)); T.horarios({ servicio_id: svc, fecha: b.d });
  const r2 = T.cambiarTurno(1); assert.ok(r2.ok, JSON.stringify(r2));
  const live = E.db.all(`SELECT * FROM appointments WHERE client_id=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado')`, [c.id]);
  assert.strictEqual(live.length, 1, 'quedaron dos turnos'); assert.strictEqual(live[0].date, b.d);
});

test('cambio a menos de 48 h de un turno viejo: lo pasa al equipo', () => {
  const { E, c, T } = setup(); const svc = sid(E, 'Esmaltado semipermanente');
  const a = firstDay(E, svc, '2026-11-27');
  const bk = E.bookMulti({ clientId: c.id, serviceIds: [svc], proId: a.s[0].proId, start: a.s[0].start }); assert.ok(bk.ok);
  E.db.run('UPDATE appointments SET created_at=? WHERE id=?', [E.now() - 10 * 1440, bk.appointment.id]); // lo reservó hace días
  const b = firstDay(E, svc, addDays(a.d, 1)); T.horarios({ servicio_id: svc, fecha: b.d });
  assert.match(T.cambiarTurno(1).error, /FUERA_DE_PLAZO/);
});
