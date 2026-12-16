// Administración: liquidación de las chicas, costo real por servicio, tablero del mes, Mercado Pago y ARCA
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs } from '../src/engine.js';
import { seedEveil } from '../src/seed.js';
import { callAs } from '../src/access.js';
import { buildTRA, buildCAERequest, parseCAEResponse, amounts, createArca, qrUrl } from '../src/arca.js';

const mk = (d = '2026-11-23', t = '09:00') => { const clock = { v: toAbs(d, t) }; const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init(); seedEveil(E); E.clock_ = clock; return E; };
const sid = (E, n) => E.listServices(true).find(s => s.name === n).id;
const book = (E, pro, svc, d, t, client = null) => { const c = client || E.createClient({ first_name: 'Clienta' + Math.floor(Math.random() * 1e6), phone: '11' + Math.floor(1e7 + Math.random() * 8e7) });
  const r = E.bookMulti({ clientId: c.id, serviceIds: [sid(E, svc)], proId: E.proByName(pro).id, start: toAbs(d, t) }); assert.ok(r.ok, JSON.stringify(r)); return r.appointment; };
const done = (E, a, account = 'efectivo', tip = 0) => { const x = E.getAppt(a.id); E.addCobro({ appointment_id: a.id, amount: account === 'efectivo' ? x.balance_cash : x.balance, account, tip }); E.setStatus(a.id, 'realizado'); };

test('Rocío se liquida los miércoles y Bianca los sábados; Liana no se liquida', () => {
  const E = mk('2026-11-23'); // lunes
  const due = E.payoutsDue(); assert.deepStrictEqual(due.map(d => [d.name, d.day]), [['Rocío', 'miércoles'], ['Bianca', 'sábado']]);
  assert.strictEqual(E.payoutPeriod(E.proByName('Rocío').id).to, '2026-11-25');
  assert.strictEqual(E.payoutPeriod(E.proByName('Bianca').id).to, '2026-11-28');
  E.clock_.v = toAbs('2026-11-25', '19:00'); assert.ok(E.payoutPeriod(E.proByName('Rocío').id).due);
});

test('liquidación: 40 % del precio en efectivo, descuento del Club, ausente con seña, gift card, propinas y adelantos', () => {
  const E = mk('2026-11-23'); const R = E.proByName('Rocío').id;
  // 1) semipermanente $36.000 → efectivo $32.400 → 40 % = $12.960, con propina de $2.000
  const a1 = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-23', '10:00'); E.addCobro({ appointment_id: a1.id, amount: 18000, account: 'mercadopago', kind: 'sena' }); done(E, a1, 'efectivo', 2000);
  // 2) premio del Club (30 %): el precio baja y la comisión es sobre el precio con descuento
  const c2 = E.createClient({ first_name: 'Sofi', phone: '1166667777' }); E.db.run('UPDATE clients SET club_member=1 WHERE id=?', [c2.id]);
  for (let i = 0; i < 5; i++) E.db.run('INSERT INTO stamps(client_id, appointment_id, day) VALUES(?,?,?)', [c2.id, 9000 + i, `2026-10-0${i + 1}`]);
  const a2 = book(E, 'Rocío', 'Kapping con esmaltado semipermanente', '2026-11-23', '14:00', c2);
  assert.ok(E.redeem({ clientId: c2.id, rewardId: 'desc30', appointmentId: a2.id }).ok);
  assert.strictEqual(E.getAppt(a2.id).list_total, 32200, '46.000 − 30 %'); done(E, a2);
  // 3) no vino: 40 % de la seña que dejó
  const a3 = book(E, 'Rocío', 'Esculpidas con esmaltado semipermanente', '2026-11-24', '10:00'); E.addCobro({ appointment_id: a3.id, amount: 29000, account: 'transferencia', kind: 'sena' });
  E.clock_.v = toAbs('2026-11-24', '13:00'); E.setStatus(a3.id, 'ausente');
  // 4) pagó con gift card: cuenta como un servicio normal
  const a4 = book(E, 'Rocío', 'Belleza de manos', '2026-11-24', '15:00'); E.db.run(`INSERT INTO payments(appointment_id, client_id, pro_id, kind, method, amount, day, created_at) VALUES(?,?,?,'gift','giftcard',27000,'2026-11-24',?)`, [a4.id, a4.client_id, R, E.now()]); E.setStatus(a4.id, 'realizado');
  // 5) turno cancelado: no suma. 6) turno de Bianca: no entra en la de Rocío
  const a5 = book(E, 'Rocío', 'Belleza de manos', '2026-11-25', '10:00'); E.cancelAppt({ id: a5.id, reason: 'no puede' });
  E.addAdvance({ proId: R, amount: 10000, note: 'pidió adelanto' });
  E.clock_.v = toAbs('2026-11-25', '19:00');
  const pv = E.payoutPreview(R);
  const byS = Object.fromEntries(pv.lines.map(l => [l.servicio, l.comision]));
  assert.strictEqual(byS['Esmaltado semipermanente'], 12960);
  assert.strictEqual(byS['Kapping con esmaltado semipermanente'], Math.round(E.cashPrice(32200) * 0.4));
  assert.strictEqual(byS['Esculpidas con esmaltado semipermanente'], 11600, '40 % de la seña de $29.000');
  assert.strictEqual(byS['Belleza de manos'], Math.round(E.cashPrice(27000) * 0.4), 'gift card = servicio normal');
  assert.strictEqual(pv.lines.length, 4); assert.strictEqual(pv.tips_total, 2000); assert.strictEqual(pv.advances_total, 10000);
  assert.strictEqual(pv.total, pv.commission + 2000 - 10000);
  assert.ok(E.adminAlerts().some(x => /Hoy toca liquidar a Rocío/.test(x.text)));
  // pagar: se cierra, queda como gasto y no vuelve a aparecer
  const r = E.payPro({ proId: R, account: 'efectivo', by: 'Liana' }); assert.ok(r.ok); assert.match(r.text, /Total: \$/);
  assert.strictEqual(E.payoutPreview(R).lines.length, 0); assert.strictEqual(E.payoutPreview(R).total, 0);
  const exp = E.db.all("SELECT * FROM expenses WHERE pro_id=?", [R]); assert.deepStrictEqual(exp.map(e => e.amount).sort((a, b) => a - b), [10000, pv.total].sort((a, b) => a - b));
  // los reportes no lo cuentan dos veces como gasto de la agenda
  const ag = E.reportTurnos({ from: '2026-11-01', to: '2026-11-30' }).agendas.find(a => a.agenda === 'Rocío');
  assert.strictEqual(ag.para_profesional, pv.commission); assert.strictEqual(ag.gastos, 0);
  // deshacer
  assert.ok(E.undoPayout({ id: r.id }).ok); assert.strictEqual(E.payoutPreview(R).total, pv.total);
  assert.strictEqual(E.db.all("SELECT * FROM expenses WHERE payout_id IS NOT NULL").length, 0);
});

test('si se pasó el miércoles sin pagar, se liquida hasta ese miércoles y avisa', () => {
  const E = mk('2026-11-23'); const R = E.proByName('Rocío').id; const a = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-24', '10:00'); done(E, a);
  E.clock_.v = toAbs('2026-11-27', '10:00'); const pv = E.payoutPreview(R);
  assert.strictEqual(pv.period.to, '2026-11-25'); assert.ok(pv.period.atrasada); assert.strictEqual(pv.lines.length, 1);
  assert.ok(E.adminAlerts().some(x => /Quedó pendiente la liquidación de Rocío/.test(x.text)));
  E.payPro({ proId: R }); assert.strictEqual(E.payoutPeriod(R).to, '2026-12-02'); assert.ok(!E.payoutPreview(R).period.atrasada);
});

test('premio gratis del Club: con la regla actual queda en $0 y avisa', () => {
  const E = mk('2026-11-23'); const c = E.createClient({ first_name: 'Ro', phone: '1177778888' }); E.db.run('UPDATE clients SET club_member=1 WHERE id=?', [c.id]);
  for (let i = 0; i < 5; i++) E.db.run('INSERT INTO stamps(client_id, appointment_id, day) VALUES(?,?,?)', [c.id, 8000 + i, `2026-10-0${i + 1}`]);
  const a = book(E, 'Rocío', 'Mantenimiento de semipermanente', '2026-11-23', '10:00', c); E.redeem({ clientId: c.id, rewardId: 'refill', appointmentId: a.id }); E.setStatus(a.id, 'realizado');
  const pv = E.payoutPreview(E.proByName('Rocío').id); assert.strictEqual(pv.lines[0].comision, 0); assert.ok(pv.alertas.length);
  E.setSetting('liq_free_reward_full', true); assert.ok(E.payoutPreview(E.proByName('Rocío').id).lines[0].comision > 0);
});

test('permisos: cada chica ve sólo su liquidación, sin datos de contacto', () => {
  const E = mk('2026-11-23'); const a = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-23', '10:00'); done(E, a);
  const roc = E.listUsers().find(u => u.login === 'rocio'); const me = callAs(E, roc, 'myPayout', [E.proByName('Bianca').id]);
  assert.strictEqual(me.preview.pro.name, 'Rocío', 'aunque pida la de otra, recibe la suya'); assert.strictEqual(me.preview.lines.length, 1);
  assert.throws(() => callAs(E, roc, 'payoutPreview', [E.proByName('Bianca').id]), /permiso/);
  assert.throws(() => callAs(E, roc, 'payPro', [{ proId: E.proByName('Rocío').id }]), /permiso/);
  assert.throws(() => callAs(E, roc, 'monthBoard', []), /permiso/);
});

test('costo por servicio: arranca estimado y se corrige con los envases que se terminan', () => {
  const E = mk('2026-11-02'); const Y = () => E.supplyYields().find(s => s.name === 'Base coat');
  const id = Y().id; E.saveSupplyCost({ id, unit_cost: 12000, yield_est: 40 });
  let row = E.serviceCosts().rows.find(r => r.servicio === 'Esmaltado semipermanente');
  assert.strictEqual(row.insumos_detalle.find(x => x.name === 'Base coat').costo, 300, '12.000 / 40 servicios');
  // se abre un frasco, se hacen 20 semipermanentes y se termina: rindió 20, no 40
  E.supplyMove({ id, kind: 'abrir' });
  for (let i = 0; i < 20; i++) { E.clock_.v = toAbs('2026-11-03', '09:00') + i * 1440; const d = new Date((E.clock_.v) * 60000).toISOString().slice(0, 10);
    const pro = ['Rocío', 'Bianca'].find(p => E.dayWindows(E.proByName(p).id, d).length); if (!pro) continue; const a = book(E, pro, 'Esmaltado semipermanente', d, '10:00'); E.clock_.v = toAbs(d, '12:00'); done(E, a); }
  const n = E.db.get("SELECT COUNT(*) n FROM appointments WHERE status='realizado'").n;
  E.clock_.v += 60; E.supplyMove({ id, kind: 'terminar' });
  const y = Y(); assert.strictEqual(y.envases_terminados, 1); assert.strictEqual(y.yield_real, n); assert.strictEqual(y.fuente, 'mezcla');
  assert.strictEqual(y.yield, Math.round((40 * 2 + n) / 3 * 10) / 10);
  row = E.serviceCosts().rows.find(r => r.servicio === 'Esmaltado semipermanente');
  assert.ok(row.insumos_detalle.find(x => x.name === 'Base coat').costo > 300, 'el costo real es mayor que el estimado');
  assert.strictEqual(row.comision, Math.round(E.cashPrice(36000) * 0.4));
  assert.strictEqual(row.gana_estudio_liana - row.gana_estudio_chicas, row.comision);
});

test('tablero del mes: punto de equilibrio con gastos fijos', () => {
  const E = mk('2026-11-02'); const fx = E.listFixedCosts(); E.saveFixedCost({ ...fx[0], amount: 50000 });
  const a = book(E, 'Liana', 'Full Brows (Perfilado + Laminado + Tinte + Nutrición & Botox)', '2026-11-03', '10:00'); E.clock_.v = toAbs('2026-11-03', '12:00'); done(E, a);
  let b = E.monthBoard('2026-11'); assert.strictEqual(b.equilibrio.dia, null); assert.strictEqual(b.fijos_total, 50000); assert.strictEqual(b.ingresos, E.cashPrice(55000));
  const r = book(E, 'Rocío', 'Esculpidas con esmaltado semipermanente', '2026-11-04', '10:00'); E.clock_.v = toAbs('2026-11-04', '13:00'); done(E, r);
  b = E.monthBoard('2026-11'); assert.strictEqual(b.equilibrio.dia, '2026-11-04'); assert.strictEqual(b.comisiones, Math.round(E.cashPrice(58000) * 0.4));
  assert.strictEqual(b.resultado, b.ingresos - b.comisiones - 50000);
});

test('Mercado Pago: semanas a facturar y control contra la cuenta', () => {
  const E = mk('2026-11-23'); const a = book(E, 'Liana', 'Perfilado de cejas', '2026-11-24', '10:00');
  E.addCobro({ appointment_id: a.id, amount: 12000, account: 'mercadopago', kind: 'sena' });
  E.db.run("UPDATE payments SET legacy_ref='mp:555' WHERE appointment_id=?", [a.id]);
  E.addCobro({ appointment_id: a.id, amount: 9600, account: 'efectivo' }); // el efectivo no se factura
  const b = book(E, 'Liana', 'Tinte de cejas', '2026-11-24', '15:00'); E.addCobro({ appointment_id: b.id, amount: 5500, account: 'mercadopago', kind: 'sena' });
  let w = E.invoiceWeeks(1)[0]; assert.strictEqual(w.total, 17500); assert.strictEqual(w.pendiente, 17500);
  E.recordInvoice({ week_from: w.from, week_to: w.to, amount: 17500, result: { cae: '1', number: 1, pto_vta: 3, cbte_tipo: 11 } });
  w = E.invoiceWeeks(1)[0]; assert.strictEqual(w.pendiente, 0);
  const c = E.reconcile = E.mpReconcile({ from: w.from, to: w.to, mp: [
    { id: 555, status: 'approved', date_approved: '2026-11-23T11:00:00', transaction_amount: 12000, net_received_amount: 11300 },
    { id: 777, status: 'approved', date_approved: '2026-11-23T12:00:00', transaction_amount: 5500, net_received_amount: 5100 },
    { id: 888, status: 'approved', date_approved: '2026-11-25T12:00:00', transaction_amount: 9000, net_received_amount: 8500, description: 'Sin registrar' },
    { id: 999, status: 'rejected', transaction_amount: 9000 }] });
  assert.strictEqual(c.matched.length, 2); assert.deepStrictEqual(c.only_mp.map(x => x.mp_id), [888]); assert.strictEqual(c.only_app.length, 0);
  assert.strictEqual(c.comisiones_mp, 26500 - 24900);
});

test('ARCA: pedido de acceso, factura C y B, respuesta y QR', async () => {
  assert.match(buildTRA('wsfe', Date.UTC(2026, 10, 29, 15, 0)), /<generationTime>2026-11-29T11:50:00-03:00<\/generationTime>.*<service>wsfe<\/service>/);
  assert.deepStrictEqual(amounts(121000, 6), { total: 121000, neto: 100000, iva: 21000, alic: [{ id: 5, base: 100000, importe: 21000 }] });
  const xml = buildCAERequest({ token: 'T', sign: 'S', cuit: '20123456789', ptoVta: 3, tipo: 11, number: 8, fecha: '2026-11-29', desde: '2026-11-23', hasta: '2026-11-29', total: 154000 });
  for (const s of ['<ar:CbteTipo>11</ar:CbteTipo>', '<ar:Concepto>2</ar:Concepto>', '<ar:DocTipo>99</ar:DocTipo>', '<ar:ImpTotal>154000.00</ar:ImpTotal>', '<ar:ImpIVA>0.00</ar:ImpIVA>', '<ar:FchServDesde>20261123</ar:FchServDesde>', '<ar:CondicionIVAReceptorId>5</ar:CondicionIVAReceptorId>']) assert.ok(xml.includes(s), s);
  assert.ok(!xml.includes('<ar:Iva>'));
  const ok = parseCAEResponse('<FECAESolicitarResult><FeDetResp><FECAEDetResponse><CbteDesde>8</CbteDesde><Resultado>A</Resultado><CAE>76123456789012</CAE><CAEFchVto>20261209</CAEFchVto></FECAEDetResponse></FeDetResp></FECAESolicitarResult>');
  assert.deepStrictEqual(ok, { ok: true, cae: '76123456789012', cae_vto: '2026-12-09', number: 8, obs: [] });
  assert.match(parseCAEResponse('<Errors><Err><Code>10016</Code><Msg>El campo CbteFch es inválido</Msg></Err></Errors>').error, /10016/);
  assert.match(qrUrl({ fecha: '2026-11-29', cuit: '20123456789', ptoVta: 3, tipo: 11, number: 8, total: 154000, cae: '76123456789012' }), /^https:\/\/www\.afip\.gob\.ar\/fe\/qr\/\?p=/);
  // emisión completa contra un ARCA simulado (firma con un certificado de prueba)
  let cert, key; try { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'c-')); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', d + '/k.pem', '-out', d + '/c.pem', '-subj', '/CN=test', '-days', '1'], { stdio: 'ignore' }); cert = fs.readFileSync(d + '/c.pem', 'utf8'); key = fs.readFileSync(d + '/k.pem', 'utf8'); } catch { return; }
  const calls = [];
  const fakeFetch = async (url, o) => { calls.push([url, o.headers.SOAPAction]); const t = url.includes('LoginCms') ? `<loginCmsReturn>${'<loginTicketResponse><credentials><token>TK</token><sign>SG</sign></credentials><header><expirationTime>2099-01-01T00:00:00-03:00</expirationTime></header></loginTicketResponse>'.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</loginCmsReturn>`
    : /UltimoAutorizado/.test(o.headers.SOAPAction) ? '<CbteNro>41</CbteNro>' : (assert.match(o.body, /<ar:Token>TK<\/ar:Token>.*<ar:CbteDesde>42<\/ar:CbteDesde>/s), '<FECAEDetResponse><CbteDesde>42</CbteDesde><Resultado>A</Resultado><CAE>70000000000001</CAE><CAEFchVto>20261209</CAEFchVto></FECAEDetResponse>');
    return { ok: true, status: 200, text: async () => t }; };
  const A = createArca({ cuit: '20123456789', cert, key, prod: false, ready: true }, { fetchImpl: fakeFetch });
  const r = await A.emit({ ptoVta: 3, tipo: 11, fecha: '2026-11-29', desde: '2026-11-23', hasta: '2026-11-29', total: 154000 });
  assert.strictEqual(r.cae, '70000000000001'); assert.strictEqual(r.number, 42); assert.strictEqual(calls.length, 3);
});

test('reclamos: se detectan, frenan a Alba, quedan en la ficha y le avisan a Liana', async () => {
  const { createLia } = await import('../src/lia.js'); const { detectComplaint } = await import('../src/engine5.js');
  assert.ok(detectComplaint('Hola, se me levantaron dos uñas', { recentService: true }));
  assert.strictEqual(detectComplaint('Hola, se me rompió una uña, ¿tienen turno?', { recentService: false }), null, 'sin servicio reciente es una venta, no un reclamo');
  assert.strictEqual(detectComplaint('me arde el ojo desde el lifting', { recentService: true }).gravedad, 'alta');
  assert.ok(detectComplaint('Quiero hacer un reclamo'));
  assert.strictEqual(detectComplaint('Hola! quiero turno para semipermanente'), null);
  const E = mk('2026-11-23'); E.saveSettings({ alert_phone: '54 9 11 5555-0000', alert_email: 'lia@ejemplo.com' });
  const c = E.createClient({ first_name: 'Anabel', phone: '5491164747177' });
  const a = book(E, 'Rocío', 'Kapping con esmaltado semipermanente', '2026-11-23', '10:00', c); E.clock_.v = toAbs('2026-11-23', '12:00'); done(E, a);
  E.clock_.v = toAbs('2026-11-25', '18:00');
  const lia = createLia(E);
  const r = await lia.handleInbound('5491164747177', 'Hola, se me levantaron dos uñas 😕');
  assert.strictEqual(r.engine, 'reclamo'); assert.match(r.reply, /Anabel, lamento mucho.*Liana/); assert.ok(r.conv.paused, 'Alba deja de responder');
  const [k] = E.listComplaints(); assert.strictEqual(k.name, 'Anabel'); assert.strictEqual(k.servicio.pro, 'Rocío');
  assert.deepStrictEqual(E.pendingStaffAlerts().map(x => [x.channel, x.to_addr]), [['whatsapp', '5491155550000'], ['email', 'lia@ejemplo.com']]);
  assert.match(E.pendingStaffAlerts()[0].text, /Anabel.*Kapping con esmaltado semipermanente con Rocío/);
  assert.ok(E.listNotes(c.id).some(n => /Reclamo/.test(n.text)));
  // la foto que manda después se suma al mismo reclamo (Alba ya no responde)
  const p = await lia.handleInbound('5491164747177', 'mirá', null, null, { mime: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AAAA' });
  assert.ok(p.paused); assert.strictEqual(E.listComplaints().length, 1);
  // se cierra y Alba vuelve
  E.resolveComplaint({ id: k.id, resolution: 'se las rehicimos sin cargo', resumeAlba: true });
  assert.strictEqual(E.listComplaints().length, 0); assert.ok(!E.getConv(k.conversation_id).paused);
  assert.ok(E.listNotes(c.id).some(n => /resuelto/.test(n.text)));
  // foto sin texto después de un servicio (sin IA): también le llega a Liana
  const f = await lia.handleInbound('5491164747177', '', null, null, { mime: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AAAA' });
  assert.match(f.reply, /Liana/); assert.strictEqual(E.listComplaints()[0].files.length, 1);
});

test('experiencia: preferencias y foto, repetir en un toque, demoras, cuidados, reseña a los 2 días, recibo y tope semanal', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = mk('2026-11-23'); E.setSetting('review_needs_ok', false); E.setSetting('review_after_days', 2); E.setSetting('receipt_wa', true); E.setSetting('review_followup', false);
  const c = E.createClient({ first_name: 'Ana', last_name: 'Paz', phone: '5491144445555' }); E.updateClient({ id: c.id, birthdate: '1990-05-10' });
  const a = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-23', '10:00', c);
  E.savePrefs({ appointmentId: a.id, prefs: { color: 'Nude rosado', forma: 'Almendra', charla: 'Prefiere estar tranquila' } });
  assert.ok(E.addResultPhoto({ appointmentId: a.id, dataUrl: 'data:image/jpeg;base64,AAAA', web_ok: true }).ok);
  E.clock_.v = toAbs('2026-11-23', '11:00'); done(E, a, 'efectivo', 0);
  // cuidados el mismo día, recibo enseguida, reseña a los 2 días
  const jobs = Object.fromEntries(E.db.all("SELECT kind, due_at FROM jobs WHERE client_id=?", [c.id]).map(j => [j.kind, j.due_at]));
  assert.ok(jobs.cuidados && jobs.recibo); assert.strictEqual(new Date(jobs.review * 60000).toISOString().slice(0, 10), '2026-11-25');
  E.clock_.v = toAbs('2026-11-23', '14:00'); E.runJobs();
  const msgs = E.messages(E.convForClient(c.id).id).map(m => m.body);
  assert.ok(msgs.some(m => /Total abonado/.test(m)), 'recibo'); assert.ok(msgs.some(m => /cuidados.*Aceite de cutículas/i.test(m)), 'cuidados');
  // lo ve la profesional antes del próximo turno, y la web muestra la foto en su portfolio
  const b = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-12-07', '10:00', c); const f = E.apptFull(b.id);
  assert.strictEqual(f.prefs.color, 'Nude rosado'); assert.strictEqual(f.photos.length, 1);
  assert.strictEqual(E.publicPros([sid(E, 'Esmaltado semipermanente')]).find(p => p.name === 'Rocío').portfolio.length, 1);
  E.cancelAppt({ id: b.id, reason: 'prueba' });
  // repetir en un toque desde la web (con teléfono + nacimiento)
  assert.strictEqual(E.publicRepeat({ phone: '11 4444 5555', birthdate: '1980-01-01' }).ok, false);
  const r = E.publicRepeat({ phone: '11 4444 5555', birthdate: '1990-05-10' }); assert.ok(r.ok); assert.strictEqual(r.pro.name, 'Rocío'); assert.strictEqual(r.slots.length, 2);
  const bk = E.publicBook({ proId: r.pro.id, serviceIds: r.service_ids, date: r.slots[0].date, time: r.slots[0].time, phone: r.phone, first_name: r.first_name, last_name: r.last_name, birthdate: r.birthdate, accept: true });
  assert.ok(bk.ok); assert.match(bk.cal.google, /calendar\.google\.com/); assert.match(bk.cal.ics, /^data:text\/calendar/);
  // demora: la clienta avisa por WhatsApp el día del turno
  const t = E.getAppt(bk.id); E.clock_.v = t.start_min - 30;
  const lia = createLia(E); const rep = await lia.handleInbound('5491144445555', 'Hola! llego 10 minutos tarde, perdón');
  assert.strictEqual(rep.engine, 'demora'); assert.match(rep.reply, /Rocío/); assert.match(E.getAppt(bk.id).late_note, /10 min tarde/); assert.strictEqual(E.lateToday().length, 1);
  // la profesional avisa que viene atrasada
  assert.ok(E.proDelay({ id: bk.id, minutes: 20 }).ok);
  // "lo mismo que la última vez" sin IA
  E.clock_.v = toAbs('2026-11-24', '09:00');
  const lm = await lia.handleInbound('5491144445555', 'quiero lo mismo que la última vez'); assert.match(lm.reply, /Esmaltado semipermanente con Rocío/);
  // tope semanal: el 4° mensaje opcional de la semana no sale
  const conv = E.convForClient(c.id).id;
  for (let i = 0; i < 4; i++) { E.schedule({ kind: 'recontacto', key: 'rx' + i, client_id: c.id, due_at: E.now() }); }
  const js = E.db.all("SELECT id FROM jobs WHERE kind='recontacto'");
  const sent = js.map(j => E.sendToConv(conv, { text: 'Hola ' + j.id, author: 'auto', jobId: j.id }).ok);
  assert.deepStrictEqual(sent.filter(Boolean).length, 3); assert.ok(E.messages(conv).some(m => m.status === 'omitido_tope'));
});

test('reseña: el equipo aprueba primero a quién se le manda', async () => {
  const E = mk('2026-11-23'); const c = E.createClient({ first_name: 'Bea', last_name: 'Sol', phone: '5491144446666' });
  const a = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-23', '10:00', c);
  E.clock_.v = toAbs('2026-11-23', '11:00'); done(E, a, 'efectivo', 0);
  const p = E.reviewsPending(); assert.equal(p.length, 1); assert.equal(p[0].name, 'Bea Sol');
  E.runJobs(); E.clock_.v += 3 * 1440; E.runJobs();
  assert.ok(!E.messages(E.convForClient(c.id).id).some(m => /te quedó/.test(m.body)), 'no se manda sin aprobar');
  E.reviewDecide({ id: p[0].id, ok: true }); E.clock_.v += 1; E.runJobs();
  assert.ok(E.messages(E.convForClient(c.id).id).some(m => /con Rocío 🤍 ¿Cómo te quedó/.test(m.body)), 'se manda el seguimiento al aprobar');
  const c2 = E.createClient({ first_name: 'Pesada', last_name: 'X', phone: '5491144447777' });
  const a2 = book(E, 'Rocío', 'Esmaltado semipermanente', '2026-11-30', '10:00', c2);
  E.clock_.v = toAbs('2026-11-30', '11:00'); done(E, a2, 'efectivo', 0);
  const q = E.reviewsPending().find(x => x.name === 'Pesada X'); E.reviewDecide({ id: q.id, ok: false }); E.clock_.v += 5 * 1440; E.runJobs();
  assert.ok(!E.messages(E.convForClient(c2.id).id).some(m => /te quedó/.test(m.body)), 'no se manda si se rechaza');
});
