// La app como la turnera actual: turnos con varios servicios, saldos, señas, web pública, caja y ventas
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { importLegacy } from '../src/legacy.js';

const mk = (clock = { v: toAbs('2026-11-26', '10:00') }) => { const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init(); seedEveil(E); E.clock_ = clock; return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;

test('catálogo, agendas y horarios reales', () => {
  const E = mk();
  assert.strictEqual(E.listServices().filter(s => s.visible).length, 40);
  assert.ok(E.listServices(true).some(s => s.name === 'Limpieza Facial Profunda' && !s.active));
  const P = n => E.getPro(E.proByName(n).id);
  assert.ok(!P('Bianca').services.includes(sid(E, 'Soft Gel con esmaltado semipermanente')));
  assert.ok(P('Rocío').services.includes(sid(E, 'Soft Gel con esmaltado semipermanente')));
  assert.ok(!P('Liana').services.includes(sid(E, 'Kapping en manos + semipermanente en pies')));
  assert.strictEqual(P('Cosmiatra').active, 0);
  assert.deepStrictEqual(E.dayView(E.proByName('Liana').id, '2026-11-26').breaks.map(b => b.from + '-' + b.to), ['13:00-14:00']);
  assert.strictEqual(E.dayWindows(E.proByName('Rocío').id, '2026-11-26').length, 0, 'Rocío no atiende jueves');
  assert.strictEqual(E.getPro(E.proByName('Liana').id).slot_step, 10);
});

test('saldos como en la turnera: seña, efectivo con 10 %, y servicio agregado en el momento', () => {
  const E = mk(); const c = E.createClient({ first_name: 'Juanita', phone: '1144445555' });
  const r = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Esmaltado semipermanente')], proId: E.proByName('Rocío').id, start: toAbs('2026-11-30', '10:00') });
  assert.ok(r.ok); assert.strictEqual(r.appointment.deposit_amount, 18000); assert.strictEqual(r.appointment.status, 'pendiente_sena');
  E.addCobro({ appointment_id: r.appointment.id, amount: 18000, account: 'transferencia', kind: 'sena' });
  let a = E.getAppt(r.appointment.id); assert.strictEqual(a.status, 'confirmado'); assert.strictEqual(a.balance, 18000); assert.strictEqual(a.balance_cash, 14400);
  E.addItemPrice({ apptId: a.id, serviceId: sid(E, 'Perfilado de cejas') });
  a = E.getAppt(a.id); assert.strictEqual(a.balance, 42000); assert.strictEqual(a.balance_cash, 36000);
  E.addCobro({ appointment_id: a.id, amount: 36000, account: 'efectivo' }); a = E.getAppt(a.id);
  assert.strictEqual(a.balance, 0, 'pagó el saldo en efectivo con descuento'); assert.strictEqual(a.balance_cash, 0);
});

test('varios servicios, superposición, cancelar → eliminados, repetir', () => {
  const E = mk(); const c = E.createClient({ first_name: 'Eva', phone: '1155556666' }); const L = E.proByName('Liana').id;
  const r = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Perfilado de cejas'), sid(E, 'Lifting de pestañas + Nutrición & Botox')], proId: L, start: toAbs('2026-11-27', '10:00') });
  assert.ok(r.ok); assert.strictEqual(r.appointment.end_min - r.appointment.start_min, 90); assert.strictEqual(r.appointment.list_total, 63000);
  assert.strictEqual(E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Perfilado de cejas')], proId: L, start: toAbs('2026-11-27', '11:00') }).reason, 'SLOT_TAKEN');
  assert.ok(!E.freeTimes({ proId: L, date: '2026-11-27', duration: 30 }).some(t => t.time === '10:30'));
  E.cancelAppt({ id: r.appointment.id, by: 'Liana', reason: 'prueba' });
  assert.ok(E.freeTimes({ proId: L, date: '2026-11-27', duration: 30 }).some(t => t.time === '10:30'), 'cancelar libera el horario');
  assert.strictEqual(E.deletedAppts({ from: '2026-11-01', to: '2026-11-30' }).length, 1);
  const rep = E.bookRepeat({ clientId: c.id, serviceIds: [sid(E, 'Esmaltado semipermanente')], proId: L, start: toAbs('2026-11-30', '15:00'), repeat: { everyDays: 21, count: 3 } });
  assert.strictEqual(rep.series.filter(x => x.ok).length, 4);
  assert.ok(E.apptFull(rep.appointment.id).log.some(l => l.action === 'Reservó'));
});

test('web pública: reserva, comprobante, seña acreditada, link de confirmación y cancelación con 48 h', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const B = E.proByName('Bianca').id;
  const info = E.publicInfo(); assert.strictEqual(info.alias, 'eveilestudio'); assert.ok(info.novedad.includes('10%'));
  assert.ok(E.publicPros([sid(E, 'Soft Gel con esmaltado semipermanente')]).every(p => p.name !== 'Bianca'));
  const days = E.publicDays({ proId: B, serviceIds: [sid(E, 'Belleza de pies')] }); assert.ok(days.length && days.every(d => [4, 5, 6].includes(new Date(d.date + 'T12:00Z').getUTCDay())));
  const t = E.publicTimes({ proId: B, serviceIds: [sid(E, 'Belleza de pies')], date: '2026-12-03' });
  const b = E.publicBook({ proId: B, serviceIds: [sid(E, 'Belleza de pies')], date: '2026-12-03', time: t[0], phone: '11 6000 7000', first_name: 'Clara', last_name: 'Web', email: 'c@w.com', birthdate: '1990-01-02', accept: true });
  assert.ok(b.ok); assert.strictEqual(b.deposit, 15500); assert.strictEqual(E.getAppt(b.id).booked_by, 'cliente');
  assert.strictEqual(E.publicBook({ proId: B, serviceIds: [sid(E, 'Belleza de pies')], date: '2026-12-03', time: t[0], phone: '1160007001', first_name: 'X', last_name: 'Y', accept: true }).reason, 'SLOT_TAKEN');
  E.publicReceipt({ token: b.token, dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }); assert.strictEqual(E.pendingReceipts().length, 1);
  E.acceptReceipt({ id: b.id, by: 'Liana' }); assert.strictEqual(E.getAppt(b.id).status, 'confirmado');
  assert.ok(E.publicMyAppts({ phone: '1160007000', birthdate: '1990-01-02' }).appts.length === 1);
  assert.ok(!E.publicMyAppts({ phone: '1160007000', birthdate: '1990-01-03' }).ok, 'pide fecha de nacimiento correcta');
  clock.v = toAbs('2026-12-02', '12:00'); assert.strictEqual(E.publicCancel(b.token).reason, 'FUERA_DE_PLAZO');
  assert.ok(E.confirmAttendance({ token: b.token }).ok);
});

test('seña vencida: se cancela sola y libera el horario', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const L = E.proByName('Liana').id; const c = E.createClient({ first_name: 'Sol', phone: '1166667777' });
  const r = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Perfilado de cejas')], proId: L, start: toAbs('2026-12-01', '10:00') });
  clock.v = toAbs('2026-11-29', '10:01'); E.runJobs();
  assert.ok(E.getAppt(r.appointment.id).deleted_at, 'se canceló 48 h antes');
});

test('caja con arqueo, gastos y ventas con stock', () => {
  const E = mk(); const g = E.listProducts()[0]; assert.strictEqual(g.code, 'ART-0001'); assert.strictEqual(g.price, 117000);
  E.openCash({ opening: 10000 });
  const o = E.createOrder({ items: [{ productId: g.id, qty: 2 }], payments: [{ account: 'efectivo', amount: 200000 }] });
  assert.strictEqual(o.order.status, 'Pago parcial'); assert.strictEqual(E.listProducts()[0].stock, 98);
  E.saveExpense({ cat_id: E.listExpenseCats()[0].id, account: 'efectivo', amount: 5000, note: 'algodón' });
  assert.strictEqual(E.cashState().current, 205000);
  const cl = E.closeCash({ counted: 204000 }); assert.strictEqual(cl.diff, -1000);
  const rv = E.reportVentas({ from: '2026-11-01', to: '2026-11-30', year: 2026 }); assert.strictEqual(rv.articulos[0].unidades, 2);
  E.deleteOrder({ id: o.order.id }); assert.strictEqual(E.listProducts()[0].stock, 100);
});

const REAL = '/tmp/real';
test('importación real: una clienta por fila, turnos con su número, conteos iguales', { skip: !fs.existsSync(REAL) }, () => {
  const E = mk(); const files = {}; for (const f of fs.readdirSync(REAL)) files[f] = fs.readFileSync(REAL + '/' + f, 'utf8');
  const R = importLegacy(E, files, { wipe: true });
  for (const k of ['clientas', 'turnos', 'cobros']) assert.ok(R.validacion_conteos[k].ok, k);
  assert.ok(R.validacion.every(x => x.turnos_antes === x.turnos_ahora && x.facturado_antes === x.facturado_ahora && x.cobrado_antes === x.cobrado_ahora));
  assert.strictEqual(R.no_asociadas.length, 0);
  assert.ok(E.db.get('SELECT 1 FROM appointments WHERE id=1152'));
});

test('observación → la asistente propone y manda los mensajes en su día', () => {
  const clock = { v: toAbs('2026-11-30', '12:00') }; const E = mk(clock); const c = E.createClient({ first_name: 'Anabel', last_name: 'Albrieu', phone: '1164747177' });
  const r = E.addNote({ clientId: c.id, text: 'Se hizo las uñas, se las viene a retirar en 3 días porque la operan. Escribirle en mes y medio para ver cómo está.' });
  assert.ok(r.ok); const d = r.suggestions.map(x => x.days + ':' + x.purpose);
  assert.ok(d.includes('3:retiro') && d.includes('45:como_esta') && r.suggestions.some(x => x.purpose === 'volver'), d.join(' '));
  const cs = r.suggestions.find(x => x.purpose === 'como_esta'); assert.match(cs.text, /Anabel/); assert.match(cs.text, /recuperaci/);
  const f = E.addFollowup({ clientId: c.id, date: cs.date, purpose: 'como_esta', text: cs.text });
  clock.v = toAbs(addD(cs.date, -1), '12:00'); assert.strictEqual(E.runJobs().filter(j => j.kind === 'followup').length, 0);
  clock.v = toAbs(cs.date, '11:05'); const j = E.runJobs().filter(x => x.kind === 'followup'); assert.strictEqual(j[0].status, 'enviado');
  assert.strictEqual(E.listFollowups({ clientId: c.id })[0].status, 'enviado');
  const m = E.messages(E.convForClient(c.id).id).pop(); assert.strictEqual(m.template, 'eveil_seguimiento');
  E.runJobs(); assert.strictEqual(E.messages(E.convForClient(c.id).id).length, 1, 'no se duplica');
  // "volver" no se manda si ya tiene turno
  const v = E.addFollowup({ clientId: c.id, date: addD(cs.date, 3), purpose: 'volver', text: '¡Hola! ¿Volvés?' });
  E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Esmaltado semipermanente')], proId: E.proByName('Liana').id, start: toAbs(addD(cs.date, 10), '10:00'), force: true });
  clock.v = toAbs(addD(cs.date, 3), '12:00'); E.runJobs(); assert.strictEqual(E.listFollowups({ clientId: c.id }).find(x => x.id === v.id).status, 'omitido');
});

test('seña por Mercado Pago: se acredita sola una vez y confirma el turno', () => {
  const E = mk(); const c = E.createClient({ first_name: 'Mia', phone: '1170001111' });
  const r = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Esmaltado semipermanente')], proId: E.proByName('Liana').id, start: toAbs('2026-12-04', '10:00') });
  const p = E.mpPreference(r.appointment.token); assert.strictEqual(p.body.items[0].unit_price, 18000); assert.match(p.body.notification_url, /webhook\/mercadopago$/);
  const pay = { id: 123, status: 'approved', transaction_amount: 18000, external_reference: p.body.external_reference };
  assert.ok(E.mpApplyPayment(pay).applied); assert.ok(!E.mpApplyPayment(pay).applied, 'el aviso repetido no duplica');
  const a = E.getAppt(r.appointment.id); assert.strictEqual(a.status, 'confirmado'); assert.strictEqual(a.paid, 18000); assert.strictEqual(a.balance_cash, 14400);
  assert.strictEqual(E.mpPreference(a.token), null);
});
const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

test('Alba lee el comprobante: acredita sola sólo si coincide todo, y nunca dos veces la misma operación', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const L = E.proByName('Liana').id;
  const c = E.createClient({ first_name: 'Paz', last_name: 'Ok', phone: '1171112222' }), d = E.createClient({ first_name: 'Ro', last_name: 'Dup', phone: '1171113333' });
  const a = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Perfilado de cejas')], proId: L, start: toAbs('2026-12-01', '10:00') }).appointment;
  const b = E.bookMulti({ clientId: d.id, serviceIds: [sid(E, 'Perfilado de cejas')], proId: L, start: toAbs('2026-12-01', '11:00') }).appointment;
  const bad = E.chatReceipt({ clientId: c.id, monto: 5000, destino: 'eveilestudio', fecha: '2026-11-26', numero_operacion: '111', legible: true });
  assert.ok(!bad.ok && bad.problemas.some(p => /monto/.test(p))); assert.strictEqual(E.getAppt(a.id).receipt_pending, 1);
  const ok = E.chatReceipt({ clientId: c.id, monto: '$ 12.000', destino: 'eveilestudio', titular: 'Gisel Núñez', fecha: '2026-11-26', numero_operacion: '987654', legible: true });
  assert.ok(ok.ok, JSON.stringify(ok)); assert.strictEqual(E.getAppt(a.id).status, 'confirmado'); assert.strictEqual(E.bankChecks().length, 1);
  const dup = E.chatReceipt({ clientId: d.id, monto: 12000, destino: 'eveilestudio', fecha: '2026-11-26', numero_operacion: '987654', legible: true });
  assert.ok(!dup.ok && dup.problemas.some(p => /ya se us/.test(p)));
  assert.ok(!E.chatReceipt({ clientId: d.id, monto: 12000, destino: 'otroalias', titular: 'Fulana', fecha: '2026-11-26', numero_operacion: '555', legible: true }).ok, 'destino equivocado');
  E.bankChecked({ id: a.id, ok: false }); assert.strictEqual(E.getAppt(a.id).status, 'pendiente_sena', 'si no entró la plata vuelve a pendiente');
});

test('recordatorio completo: dirección con campanita, indicaciones del servicio y 10% en efectivo', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const c = E.createClient({ first_name: 'Ana', phone: '1172223333' });
  const a = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Belleza de pies con esmaltado semipermanente')], proId: E.proByName('Bianca').id, start: toAbs('2026-12-04', '15:00') }).appointment;
  E.addCobro({ appointment_id: a.id, amount: a.deposit_amount, account: 'transferencia', kind: 'sena' });
  clock.v = toAbs('2026-12-03', '11:05'); E.runJobs();
  const m = E.messages(E.convForClient(c.id).id).find(x => x.template === 'eveil_recordatorio');
  assert.ok(m, 'no salió el recordatorio'); assert.match(m.body, /campanita/); assert.match(m.body, /ojotas/i); assert.match(m.body, /10% de descuento/); assert.match(m.body, /\/c\//);
  assert.match(E.renderMsg('recordatorio_manual', a.id).text, /ojotas/i);
});

test('gift card online: compra, activación con código y canje al cobrar (no suma dos veces en caja)', () => {
  const E = mk(); const g = E.publicGiftcards()[0]; assert.ok(g && g.price === 117000);
  const b = E.publicGiftBuy({ productId: g.id, buyer_name: 'Mamá Pérez', buyer_phone: '1173334444', recipient: 'Lu' }); assert.ok(b.ok);
  const p = E.mpGiftPreference(b.token); E.mpApplyPayment({ id: 77, status: 'approved', transaction_amount: 117000, external_reference: p.body.external_reference });
  const gc = E.publicGift(b.token); assert.strictEqual(gc.status, 'activa'); assert.match(gc.code, /^EVEIL-/);
  const c = E.createClient({ first_name: 'Lu', phone: '1174445555' });
  const a = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Brow Ritual (Perfilado + Laminado + Nutrición & Botox)')], proId: E.proByName('Liana').id, start: toAbs('2026-12-01', '10:00') }).appointment;
  const r = E.redeemGift({ code: gc.code.toLowerCase(), appointment_id: a.id }); assert.ok(r.ok); assert.strictEqual(r.amount, 49000);
  assert.strictEqual(E.getAppt(a.id).balance, 0); assert.strictEqual(E.checkGift(gc.code).balance, 68000);
  const caja = E.reportCaja({ from: '2026-11-01', to: '2026-12-31', year: 2026 }); assert.strictEqual(caja.totals.ingresos, 117000);
});

test('comunicado: público, mejor horario, envío escalonado sin horario de silencio', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock);
  for (let i = 0; i < 5; i++) E.createClient({ first_name: 'C' + i, phone: '11800000' + (10 + i) });
  const r = E.saveBroadcast({ title: 'Promo', text: '¡Hola, {nombre}! Tenemos novedades 💛', audience: { type: 'todas' }, per_hour: 2 }); assert.ok(r.ok);
  const pv = E.previewBroadcast(r.id); assert.strictEqual(pv.count, 5); assert.ok(pv.best.options.length >= 1);
  assert.ok(E.scheduleBroadcast({ id: r.id, start: toAbs('2026-11-26', '20:00') }).ok);
  const due = E.db.all('SELECT due_at FROM broadcast_recipients WHERE broadcast_id=? ORDER BY due_at', [r.id]).map(x => x.due_at % 1440);
  assert.ok(due.every(m => m >= 9 * 60 + 30 && m < 21 * 60), 'cayó en horario de silencio');
  clock.v = toAbs('2026-11-28', '12:00'); E.runJobs();
  const b = E.listBroadcasts()[0]; assert.strictEqual(b.counts.enviado, 5); assert.strictEqual(b.status, 'enviado');
  const msg = E.db.get("SELECT body FROM messages WHERE template LIKE 'eveil_comunicado_%' LIMIT 1").body; assert.match(msg, /^¡Hola, C\d!/);
});

test('biblioteca: Alba encuentra cómo asesorar uñas comidas', () => {
  const E = mk(); assert.match(E.searchKb('me como las uñas qué me conviene')[0].tema, /onicofagia/i);
});

test('insumos: las chicas abren y terminan, se ve el stock y el aviso de reponer; sólo admin carga ingresos', async () => {
  const E = mk(); const { callAs } = await import('../src/access.js');
  const rocio = E.listUsers().find(u => u.login === 'rocio'); const base = E.listSupplies().find(s => s.name === 'Base niveladora');
  E.supplyMove({ id: base.id, kind: 'ajuste', stock: 0, in_use: 0 }); E.supplyMove({ id: base.id, kind: 'ingreso', qty: 4, by: 'Liana' });
  assert.ok(callAs(E, rocio, 'supplyMove', [{ id: base.id, kind: 'abrir', by: 'Rocío' }]).ok);
  let b = E.listSupplies().find(s => s.id === base.id); assert.strictEqual(b.stock, 3); assert.strictEqual(b.in_use, 1);
  callAs(E, rocio, 'supplyMove', [{ id: base.id, kind: 'abrir' }]); callAs(E, rocio, 'supplyMove', [{ id: base.id, kind: 'terminar' }]);
  b = E.listSupplies().find(s => s.id === base.id); assert.strictEqual(b.stock, 2); assert.strictEqual(b.in_use, 1); assert.ok(b.low, 'con 2 y mínimo 2 avisa reponer');
  assert.throws(() => callAs(E, rocio, 'supplyMove', [{ id: base.id, kind: 'ingreso', qty: 10 }]), /permiso/);
  assert.ok(E.lowSupplies().some(s => s.id === base.id));
});

test('reserva web sin seña y la clienta nunca escribió: no se le manda nada por WhatsApp, sólo se libera', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const B = E.proByName('Bianca').id; const svc = [sid(E, 'Belleza de pies')];
  const t = E.publicTimes({ proId: B, serviceIds: svc, date: '2026-12-10' });
  const b = E.publicBook({ proId: B, serviceIds: svc, date: '2026-12-10', time: t[0], phone: '1160007777', first_name: 'Sin', last_name: 'Seña', birthdate: '1990-01-01', accept: true });
  clock.v = toAbs('2026-11-26', '11:01'); E.runJobs(); clock.v = toAbs('2026-11-26', '11:31'); E.runJobs();
  assert.ok(E.getAppt(b.id).deleted_at, 'a la hora y media se libera');
  const conv = E.convForClient(E.getAppt(b.id).client_id).id;
  assert.ok(!E.messages(conv).some(m => m.direction === 'out'), 'le mandó WhatsApp a alguien que nunca escribió');
});

test('reserva sin seña de alguien que escribió por WhatsApp: un recordatorio y después le ofrece otros horarios', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const B = E.proByName('Bianca').id; const svc = [sid(E, 'Belleza de pies')];
  const t = E.publicTimes({ proId: B, serviceIds: svc, date: '2026-12-10' });
  E.recordInbound('5491160007777', 'hola, reservé por la web');
  const b = E.publicBook({ proId: B, serviceIds: svc, date: '2026-12-10', time: t[0], phone: '1160007777', first_name: 'Sin', last_name: 'Seña', birthdate: '1990-01-01', accept: true });
  clock.v = toAbs('2026-11-26', '11:01'); E.runJobs(); assert.ok(!E.getAppt(b.id).deleted_at);
  const conv = E.convForClient(E.getAppt(b.id).client_id).id; assert.match(E.messages(conv).pop().body, /no nos llegó la seña/);
  clock.v = toAbs('2026-11-26', '11:31'); E.runJobs(); assert.ok(E.getAppt(b.id).deleted_at);
  assert.match(E.messages(conv).pop().body, /liberar el horario/);
});

test('el equipo está hablando con la clienta: no le cae el aviso de seña ni se libera el turno solo', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const B = E.proByName('Bianca').id; const svc = [sid(E, 'Belleza de pies')];
  const t = E.publicTimes({ proId: B, serviceIds: svc, date: '2026-12-10' });
  const r = E.recordInbound('5491160008888', 'hola, quiero dos turnos');
  E.sendToConv(r.conv.id, { text: 'Genial! Ya las agendo', author: 'equipo (celular)' });
  const b = E.publicBook({ proId: B, serviceIds: svc, date: '2026-12-10', time: t[0], phone: '1160008888', first_name: 'Flor', last_name: 'X', birthdate: '1990-01-01', accept: true });
  clock.v = toAbs('2026-11-26', '11:01'); E.runJobs(); clock.v = toAbs('2026-11-26', '11:31'); E.runJobs();
  assert.ok(!E.getAppt(b.id).deleted_at, 'se liberó un turno que manejaba el equipo');
  assert.ok(!E.messages(r.conv.id).some(m => /no nos llegó la seña|liberar el horario/.test(m.body || '')));
});

test('dos turnos el mismo día: UN recordatorio y UNA confirmación de seña; con mail, ningún WhatsApp', () => {
  const clock = { v: toAbs('2026-11-26', '10:00') }; const E = mk(clock); const c = E.createClient({ first_name: 'Ceci', phone: '1173334444' });
  const b1 = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Belleza de pies con esmaltado semipermanente')], proId: E.proByName('Bianca').id, start: toAbs('2026-12-04', '15:00') }).appointment;
  const b2 = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, 'Belleza de pies con esmaltado semipermanente')], proId: E.proByName('Bianca').id, start: toAbs('2026-12-04', '17:00') }).appointment;
  E.registerDeposit({ id: b1.id }); E.registerDeposit({ id: b2.id });
  const conv = E.convForClient(c.id).id; const n = t => E.messages(conv).filter(x => x.template === t).length;
  assert.strictEqual(n('eveil_sena_confirmada'), 1, 'confirmación repetida');
  clock.v = toAbs('2026-12-03', '11:05'); E.runJobs();
  assert.strictEqual(n('eveil_recordatorio'), 1, 'recordatorio repetido');
  assert.match(E.messages(conv).find(x => x.template === 'eveil_recordatorio').body, /15:00.*17:00/s);
  // Con mail: el recordatorio va sólo por mail
  const clock2 = { v: toAbs('2026-11-26', '10:00') }; const F = mk(clock2); F.setSetting('email_live', true);
  const d = F.createClient({ first_name: 'Mia', phone: '1174445555', email: 'mia@x.com' });
  const a = F.bookMulti({ clientId: d.id, serviceIds: [sid(F, 'Belleza de pies con esmaltado semipermanente')], proId: F.proByName('Bianca').id, start: toAbs('2026-12-04', '15:00') }).appointment;
  F.registerDeposit({ id: a.id }); clock2.v = toAbs('2026-12-03', '11:05'); F.runJobs();
  assert.strictEqual(F.messages(F.convForClient(d.id).id).filter(x => /eveil_recordatorio|eveil_sena_confirmada/.test(x.template || '')).length, 0);
});

test('a los 20 minutos sin respuesta, Alba escribe una sola vez "¿Pudiste ver?"', () => {
  const clock = { v: toAbs('2026-11-26', '12:00') }; const E = mk(clock); const c = E.createClient({ first_name: 'Sol', phone: '1175556666' });
  const conv = E.convForClient(c.id).id;
  E.sendToConv(conv, { text: 'Mañana tengo a las 10 o a las 15 con Rocío, ¿cuál te queda mejor?', author: 'lia' }); E.scheduleNudge(conv, 'Mañana tengo a las 10 o a las 15 con Rocío, ¿cuál te queda mejor?');
  clock.v += 21; E.runJobs(); clock.v += 30; E.runJobs();
  const n = E.messages(conv).filter(m => /Pudiste ver/.test(m.body));
  assert.strictEqual(n.length, 1); assert.match(n[0].body, /horarios/);
  // Si contestó, no se manda
  E.scheduleNudge(conv, 'x?'); // mismo día: no se duplica
  assert.strictEqual(E.db.all("SELECT * FROM jobs WHERE kind='nudge'").length, 1);
});
