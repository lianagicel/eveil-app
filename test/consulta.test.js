// Horario fuera de agenda: Alba consulta a las chicas por WhatsApp; si una dice SI, se agenda y se le avisa a la clienta.
// Y las dueñas entrenan a Alba hablándole normal.
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs, addDays } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { createLia } from '../src/lia.js';

const mk = () => { const clock = { v: toAbs('2026-11-26', '09:00') }; const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init(); seedEveil(E);
  E.saveSettings({ ai_enabled: true, staff_phones: 'Liana 1121590355\nMariano 1167198066\nBianca 1134024729\nRocío 1173609458', trainer_phones: '1167198066, 1121590355' }); E.clock_ = clock; return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;
const lastOut = (E, phone) => { const c = E.listClients(phone)[0]; return E.messages(E.convForClient(c.id).id).filter(m => m.direction === 'out').at(-1)?.body; };

test('a las 21 no hay agenda: consulta a las chicas, Rocío dice SI y la clienta queda reservada', async () => {
  const E = mk(); const svc = sid(E, 'Esmaltado semipermanente'); const d = addDays('2026-11-26', 2);
  let step = 0;
  const ai = async ({ messages }) => { step++;
    if (step === 1) return { content: [{ type: 'tool_use', id: 'a', name: 'buscar_horarios', input: { servicio_id: svc, fecha: d, hora: '21:00' } }] };
    if (step === 2) { const o = JSON.parse(messages.at(-1).content[0].content); assert.match(o.hora_pedida, /consultar_equipo/); return { content: [{ type: 'tool_use', id: 'b', name: 'consultar_equipo', input: { servicio_id: svc, fecha: d, hora: '21:00' } }] }; }
    const o = JSON.parse(messages.at(-1).content[0].content); assert.ok(o.ok, JSON.stringify(o));
    return { content: [{ type: 'text', text: 'Dejame que lo consulto con las chicas y te confirmo 😊' }] }; };
  const lia = createLia(E, { ai });
  E.upsertClientByPhone('5491144440000', { first_name: 'Ana', last_name: 'Paz' });
  const r = await lia.handleInbound('5491144440000', 'semi el sábado a las 21?');
  assert.match(r.reply, /consulto/);
  const req = E.db.get('SELECT * FROM staff_requests'); const asked = JSON.parse(req.asked).map(x => x.name);
  assert.ok(asked.includes('Rocío'), asked.join());
  assert.match(lastOut(E, '5491173609458'), /Esmaltado semipermanente para Ana Paz, el sábado a las 21/);
  const r2 = await lia.handleInbound('5491173609458', 'Si');
  assert.strictEqual(r2.engine, 'consulta-equipo'); assert.match(r2.reply, /agendé/);
  const a = E.db.get(`SELECT * FROM appointments WHERE client_id=(SELECT id FROM clients WHERE phone='5491144440000')`);
  assert.ok(a && a.start_min === toAbs(d, '21:00') && a.pro_id === E.proByName('Rocío').id);
  assert.match(lastOut(E, '5491144440000'), /Rocío te puede tomar/);
  // si otra contesta después, no se agenda de nuevo
  const r3 = await lia.handleInbound('5491134024729', 'si');
  assert.notStrictEqual(r3.engine, 'consulta-equipo');
});

test('todas dicen que no: se le avisa a la clienta y se ofrece lo más cercano', async () => {
  const E = mk(); const svc = sid(E, 'Esmaltado semipermanente'); const d = addDays('2026-11-26', 2);
  const c = E.upsertClientByPhone('5491144440001', { first_name: 'Eva' }); const conv = E.convForClient(c.id);
  const out = E.askStaff({ convId: conv.id, serviceIds: [svc], start: toAbs(d, '21:00') }); assert.ok(out.ok);
  const lia = createLia(E, { ai: async () => ({ content: [{ type: 'text', text: 'x' }] }) });
  for (const n of out.consultadas) { const ph = E.proPhone(n); await lia.handleInbound(ph, 'no puedo'); }
  assert.strictEqual(E.db.get('SELECT status FROM staff_requests').status, 'sin_lugar');
  assert.match(lastOut(E, '5491144440001'), /no llegan/);
});

test('Mariano corrige hablando normal: Alba guarda la regla', async () => {
  const E = mk(); let step = 0;
  const ai = async ({ system, tools, messages }) => { step++;
    if (step === 1) { assert.match(system, /MARIANO, DUEÑO/); assert.ok(tools.some(t => t.name === 'guardar_correccion'));
      return { content: [{ type: 'tool_use', id: 'g', name: 'guardar_correccion', input: { regla: 'Nunca decir que no hay un horario sin consultar con las chicas' } }] }; }
    return { content: [{ type: 'text', text: 'Anotado ✅' }] }; };
  const r = await createLia(E, { ai }).handleInbound('5491167198066', 'no, eso está mal, nunca le digas que no hay sin preguntarle a las chicas');
  assert.match(r.reply, /Anotado/); assert.match(E.settings().team_rules, /consultar con las chicas/);
  // y una clienta no tiene esa herramienta
  let toolsSeen; const ai2 = async ({ tools }) => { toolsSeen = tools; return { content: [{ type: 'text', text: 'Hola!' }] }; };
  await createLia(E, { ai: ai2 }).handleInbound('5491155550000', 'hola'); assert.ok(!toolsSeen.some(t => t.name === 'guardar_correccion'));
});

test('a las 8:56 pide "para las 9": está libre pero es ya mismo → le pregunta a la profe, no dice que no hay', async () => {
  const E = mk(); const svc = sid(E, 'Kapping con esmaltado semipermanente');
  // un día y hora real libre; el reloj queda 4 minutos antes
  let slot; for (let i = 1; i < 20 && !slot; i++) slot = E.findSlots({ serviceId: svc, date: addDays('2026-11-26', i) }).slots[0];
  E.clock_.v = slot.start - 4;
  const c = E.upsertClientByPhone('5491144449999', { first_name: 'Yenny' }); const conv = E.convForClient(c.id);
  const { makeTools } = await import('../src/lia.js'); const T = makeTools(E, conv.id);
  const r = T.horarios({ servicio_id: svc, fecha: slot.date, hora: slot.time });
  assert.match(r.hora_pedida, /YA MISMO/);
  const ask = E.askStaff({ convId: conv.id, serviceIds: [svc], start: slot.start }); assert.ok(ask.ok, JSON.stringify(ask));
  assert.ok(ask.consultadas.includes(slot.proName));
});

test('Mariano: "nueva prueba" borra la charla vieja y Alba no la lee más', async () => {
  const E = mk(); const ph = '5491167198066'; let seen;
  const ai = async ({ messages }) => { seen = JSON.stringify(messages); return { content: [{ type: 'text', text: 'Hola!' }] }; };
  const lia = createLia(E, { ai });
  await lia.handleInbound(ph, 'quiero kapping con Rocío el viernes a las 16');
  const r = await lia.handleInbound(ph, 'nueva prueba'); assert.match(r.reply, /de cero/);
  E.clock_.v += 1; await lia.handleInbound(ph, 'hola, quería saber precios de pestañas');
  assert.ok(!/viernes a las 16/.test(seen), 'leyó la charla vieja'); assert.match(seen, /pestañas/);
});

test('con las dueñas, una pausa de más de 1 hora corta la práctica anterior', async () => {
  const E = mk(); const ph = '5491167198066'; let seen;
  const lia = createLia(E, { ai: async ({ messages }) => { seen = JSON.stringify(messages); return { content: [{ type: 'text', text: 'ok' }] }; } });
  await lia.handleInbound(ph, 'quiero kapping el viernes a las 16'); E.clock_.v += 90;
  await lia.handleInbound(ph, 'hola, precio de semi?'); assert.ok(!/viernes a las 16/.test(seen));
});
