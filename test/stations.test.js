// Espacio físico: 3 mesas de manicura y 2 camillas. No se dan más turnos simultáneos que puestos,
// salvo la misma clienta en la misma camilla (pies + pestañas a la vez).
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs, addDays } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';

const mk = () => { const clock = { v: toAbs('2026-11-26', '08:00') }; const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init(); seedEveil(E); return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;
const PIES = 'Belleza de pies con esmaltado tradicional', LIFT = 'Lifting de pestañas + Nutrición & Botox', SEMI = 'Esmaltado semipermanente';

// un horario real libre de Liana para pies; las otras dos camillas se llenan con reservas de recepción (forzadas)
function threePros(E) {
  const L = E.proByName('Liana');
  for (let i = 1; i < 30; i++) { const d = addDays('2026-11-26', i); const f = E.freeTimes({ proId: L.id, date: d, duration: 120 }); if (f.length) return { d, t: f[0].time, pros: [E.proByName('Rocío'), E.proByName('Bianca'), L] }; }
  throw new Error('Liana sin agenda');
}
test('camillas: con 2 ocupadas no se ofrece una tercera aunque haya profesional libre', () => {
  const E = mk(); const { d, t, pros } = threePros(E); const start = toAbs(d, t);
  const c = n => E.createClient({ first_name: 'C' + n, last_name: 'X', phone: '11400000' + n });
  assert.ok(E.bookMulti({ clientId: c(1).id, serviceIds: [sid(E, PIES)], proId: pros[0].id, start, force: true }).ok);
  assert.ok(E.bookMulti({ clientId: c(2).id, serviceIds: [sid(E, PIES)], proId: pros[1].id, start, force: true }).ok);
  const third = c(3);
  // Alba no lo ve
  assert.ok(!E.findSlots({ serviceId: sid(E, PIES), clientId: third.id, proId: pros[2].id, date: d }).slots.some(s => s.start === start), 'Alba ofreció una 3ª camilla');
  // tampoco pestañas con otra persona
  assert.ok(!E.findSlots({ serviceId: sid(E, LIFT), clientId: third.id, date: d }).slots.some(s => s.start === start), 'ofreció pestañas con las 2 camillas ocupadas');
  // ni la web
  assert.ok(!E.publicTimes({ proId: pros[2].id, serviceIds: [sid(E, PIES)], date: d }).includes(t), 'la web mostró una 3ª camilla');
  // y la reserva se rechaza
  assert.strictEqual(E.bookMulti({ clientId: third.id, serviceIds: [sid(E, PIES)], proId: pros[2].id, start }).reason, 'SIN_PUESTO');
  // pero manos sí (va a mesa)
  assert.ok(E.findSlots({ serviceId: sid(E, SEMI), clientId: third.id, proId: pros[2].id, date: d }).slots.some(s => s.start === start), 'manos quedó bloqueado por las camillas');
});

test('misma clienta: pies + pestañas en simultáneo en la misma camilla', () => {
  const E = mk(); const { d, t, pros } = threePros(E); const start = toAbs(d, t);
  const a = E.createClient({ first_name: 'Ana', last_name: 'X', phone: '1140000011' }), b = E.createClient({ first_name: 'Bea', last_name: 'X', phone: '1140000012' });
  assert.ok(E.bookMulti({ clientId: b.id, serviceIds: [sid(E, PIES)], proId: pros[1].id, start, force: true }).ok); // otra clienta ocupa 1 camilla
  assert.ok(E.bookMulti({ clientId: a.id, serviceIds: [sid(E, PIES)], proId: pros[0].id, start, force: true }).ok); // Ana ocupa la 2ª
  const L = E.proByName('Liana');
  { // Liana libre: a Ana se le ofrecen pestañas a la misma hora; a otra clienta, no
    assert.ok(E.findSlots({ serviceId: sid(E, LIFT), clientId: a.id, proId: L.id, date: d }).slots.some(s => s.start === start), 'no le ofreció pestañas en simultáneo a la misma clienta');
    const z = E.createClient({ first_name: 'Zoe', last_name: 'X', phone: '1140000013' });
    assert.ok(!E.findSlots({ serviceId: sid(E, LIFT), clientId: z.id, proId: L.id, date: d }).slots.some(s => s.start === start));
  }
});

test('mesas: 3 manicuras a la vez como máximo', () => {
  const E = mk(); const cap = E.stationsDay('2026-12-01').capacity; assert.deepStrictEqual(cap, { mesa: 3, camilla: 2 });
  const d = '2026-12-01', start = toAbs(d, '15:00');
  const cs = [1, 2, 3, 4].map(n => E.createClient({ first_name: 'M' + n, last_name: 'X', phone: '11500000' + n }));
  // reservas forzadas de recepción para llenar las 3 mesas, la 4ª sin forzar se rechaza
  const pros = ['Liana', 'Rocío', 'Bianca'].map(n => E.proByName(n));
  pros.forEach((p, i) => assert.ok(E.bookMulti({ clientId: cs[i].id, serviceIds: [sid(E, SEMI)], proId: p.id, start, force: true }).ok));
  assert.ok(!E.stationFree({ station: 'mesa', start, end: start + 60, clientId: cs[3].id }));
  assert.ok(E.stationFree({ station: 'camilla', start, end: start + 60, clientId: cs[3].id }));
  assert.strictEqual(E.stationOf([sid(E, 'Esmaltado semipermanente en manos y pies')]), 'mesa+camilla');
});

test('combo manos y pies: 1 h mesa y después 1 h camilla; cejas como pestañas', () => {
  const E = mk(); const d = '2026-12-01', start = toAbs(d, '15:00');
  const cs = [1, 2, 3, 4, 5].map(n => E.createClient({ first_name: 'K' + n, last_name: 'X', phone: '11600000' + n }));
  const R = E.proByName('Rocío'), B = E.proByName('Bianca'), L = E.proByName('Liana');
  // dos camillas ocupadas de 16 a 17 con pies
  assert.ok(E.bookMulti({ clientId: cs[0].id, serviceIds: [sid(E, PIES)], proId: R.id, start: start + 60, force: true }).ok);
  assert.ok(E.bookMulti({ clientId: cs[1].id, serviceIds: [sid(E, PIES)], proId: B.id, start: start + 60, force: true }).ok);
  const COMBO = sid(E, 'Esmaltado semipermanente en manos y pies');
  // combo a las 15: manos 15-16 en mesa (libre), pies 16-17 sin camilla → no entra
  assert.ok(!E.servicesFit({ serviceIds: [COMBO], start, end: start + 120, clientId: cs[2].id }));
  // combo a las 14: manos 14-15, pies 15-16 → entra
  assert.ok(E.servicesFit({ serviceIds: [COMBO], start: start - 60, end: start + 60, clientId: cs[2].id }));
  // con las dos camillas ocupadas no hay perfilado ni laminado para otra clienta
  assert.ok(!E.servicesFit({ serviceIds: [sid(E, 'Perfilado de cejas')], start: start + 60, end: start + 90, clientId: cs[3].id }));
  // pero la clienta que está en pies sí puede sumar cejas a la vez
  assert.ok(E.servicesFit({ serviceIds: [sid(E, 'Perfilado de cejas')], start: start + 60, end: start + 90, clientId: cs[0].id }));
  // un combo reservado ocupa la camilla sólo en su última hora
  assert.ok(E.bookMulti({ clientId: cs[4].id, serviceIds: [COMBO], proId: L.id, start: start - 120, force: true }).ok); // 13-15: mesa 13-14, camilla 14-15
  assert.ok(E.stationFree({ station: 'camilla', start: start - 120, end: start - 60, clientId: cs[3].id }));
  void B;
});
