// Clienta bloqueada: no puede sacar turnos por la web ni por WhatsApp.
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs, addDays } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { createLia } from '../src/lia.js';

const mk = () => { const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => toAbs('2026-11-26', '09:00') }).init(); seedEveil(E); E.setSetting('ai_enabled', true); return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;

test('bloqueada: web y Alba no le dan turno; el panel sí si recepción lo fuerza', async () => {
  const E = mk(); const c = E.createClient({ first_name: 'Mala', last_name: 'Onda', phone: '1155551111', email: 'm@x.com' });
  E.updateClient({ id: c.id, blocked: true, blocked_reason: 'Irrespetuosa con el equipo' });
  assert.ok(E.isBlocked(c.id)); assert.strictEqual(E.getClient(c.id).blocked_reason, 'Irrespetuosa con el equipo');
  const svc = sid(E, 'Esmaltado semipermanente'); let slot;
  for (let i = 1; i < 20 && !slot; i++) slot = E.findSlots({ serviceId: svc, date: addDays('2026-11-26', i) }).slots[0];
  const [date, time] = [slot.date, slot.time];
  assert.strictEqual(E.publicBook({ proId: slot.proId, serviceIds: [svc], date, time, phone: '11 5555-1111', first_name: 'Mala', last_name: 'Onda', accept: true }).reason, 'NO_DISPONIBLE');
  assert.strictEqual(E.bookMulti({ clientId: c.id, serviceIds: [svc], proId: slot.proId, start: slot.start }).reason, 'CLIENTA_BLOQUEADA');
  assert.ok(E.bookMulti({ clientId: c.id, serviceIds: [svc], proId: slot.proId, start: slot.start, force: true }).ok);
  let called = false; const r = await createLia(E, { ai: async () => { called = true; return { content: [{ type: 'text', text: 'x' }] }; } }).handleInbound(E.getClient(c.id).phone, 'hola quiero turno');
  assert.strictEqual(r.engine, 'bloqueada'); assert.ok(!called); assert.strictEqual(E.convForClient(c.id).paused, 1);
  E.updateClient({ id: c.id, blocked: false }); assert.ok(!E.isBlocked(c.id));
});

test('bloqueada: "lo mismo que la última vez" no le muestra horarios', () => {
  const E = mk(); const c = E.createClient({ first_name: 'Mala', last_name: 'Onda', phone: '1155552222', birthdate: '1990-01-01' });
  E.updateClient({ id: c.id, blocked: true });
  const r = E.publicRepeat({ phone: '1155552222', birthdate: '1990-01-01' });
  if (r.ok) assert.deepStrictEqual(r.slots, []);
});
