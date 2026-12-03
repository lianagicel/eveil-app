// Casos de prueba obligatorios. Corren en node (npm test) y dentro de la demo (pestaña Pruebas).
// makeEngine(clock) debe devolver un motor nuevo, vacío, con E.now() = clock.v
import { toAbs, absDate, weekday, addDays } from './engine.js';
import { seed } from './seed.js';
import { createLia } from './lia.js';

const MON = '2026-11-30', TUE = '2026-12-01', WED = '2026-12-02', SAT = '2026-12-05';
const START = toAbs('2026-11-29', '20:00'); // domingo a la noche

function check(cond, msg) { if (!cond) throw new Error(msg); }

export const SCENARIOS = [
  ['Nail art avanzado un martes ofrece a Rocío', async ({ E }) => {
    const svc = E.listServices().find(s => s.nail_art_level === 3);
    const r = E.findSlots({ serviceId: svc.id, date: TUE });
    check(r.slots.length > 0, 'no hubo horarios');
    check(r.slots.every(s => s.proName === 'Rocío'), 'apareció otra profesional');
    // aunque Bianca tenga el día habilitado y el nivel subido, Rocío va primero
    const b = E.proByName('Bianca'); E.addException({ pro_id: b.id, date_from: TUE, type: 'extra_day' }); E.savePro({ ...E.getPro(b.id), nail_art_max: 3 });
    const r2 = E.offerSlots({ serviceId: svc.id, date: TUE });
    check(r2.slots[0].proName === 'Rocío', 'Rocío no quedó primera');
    return `ofrecido: ${r2.slots.map(s => s.proName + ' ' + s.time).join(', ')}`;
  }],
  ['Soft gel jamás se ofrece con Rocío', async ({ E, lia }) => {
    const svc = E.listServices().find(s => s.name === 'Soft gel');
    const all = E.findSlots({ serviceId: svc.id, fromDate: MON, days: 14 });
    check(all.slots.length > 0 && all.slots.every(s => s.proName !== 'Rocío'), 'Rocío apareció en soft gel');
    check(E.findSlots({ serviceId: svc.id, proId: E.proByName('Rocío').id }).reason === 'PRO_CANT', 'Rocío figuró como apta');
    check(!E.book({ clientId: E.upsertClientByPhone('5491100000001').id, serviceId: svc.id, proId: E.proByName('Rocío').id, start: toAbs(MON, '10:00') }).ok, 'se pudo reservar soft gel con Rocío');
    const res = await lia.handleInbound('5491100000002', 'Hola! cuánto sale el soft gel con Rocío?');
    check(/no hace Soft gel/.test(res.reply), 'Lia no aclaró que Rocío no lo hace: ' + res.reply);
    return 'Lia: ' + res.reply;
  }],
  ['Bianca un lunes sólo aparece si ese lunes fue habilitado', async ({ E }) => {
    const svc = E.listServices().find(s => s.name === 'Kapping'); const b = E.proByName('Bianca');
    check(!E.findSlots({ serviceId: svc.id, date: MON }).slots.some(s => s.proId === b.id), 'Bianca apareció sin habilitar');
    E.addException({ pro_id: b.id, date_from: MON, type: 'extra_day', note: 'prueba' });
    check(E.findSlots({ serviceId: svc.id, date: MON }).slots.some(s => s.proId === b.id), 'Bianca no apareció con el lunes habilitado');
    check(!E.findSlots({ serviceId: svc.id, date: addDays(MON, 7) }).slots.some(s => s.proId === b.id), 'el lunes siguiente también quedó habilitado');
    return 'lunes 30/11 habilitado → aparece; lunes 7/12 no';
  }],
  ['Clienta fija de Liana: prioridad miércoles o jueves para manos', async ({ E }) => {
    E.setSetting('high_season', true);
    const svc = E.listServices().find(s => s.name === 'Semipermanente manos');
    const fija = E.upsertClientByPhone('5491100000010', { first_name: 'Ana', last_name: 'Fija' }); E.updateClient({ id: fija.id, fija_liana: 1 });
    const nueva = E.upsertClientByPhone('5491100000011', { first_name: 'Eva', last_name: 'Nueva' });
    const a = E.offerSlots({ serviceId: svc.id, clientId: fija.id, fromDate: MON });
    check(a.slots[0].proName === 'Liana' && [3, 4].includes(weekday(a.slots[0].date)), 'la fija no recibió a Liana mié/jue');
    const b = E.offerSlots({ serviceId: svc.id, clientId: nueva.id, fromDate: MON });
    check(b.slots[0].proName !== 'Liana', 'temporada alta: a una nueva le ofreció Liana primero');
    const pref = E.offerSlots({ serviceId: svc.id, clientId: nueva.id, proId: E.proByName('Liana').id, fromDate: MON });
    check(pref.slots.length && pref.slots.every(s => s.proName === 'Liana'), 'no respetó la preferencia por Liana');
    return `fija → ${a.slots.map(s => s.proName + ' ' + s.date).join(', ')} · nueva → ${b.slots[0].proName}`;
  }],
  ['Lifting un sábado se ofrece con Liana', async ({ E }) => {
    const svc = E.listServices().find(s => s.name.startsWith('Lifting +'));
    const r = E.findSlots({ serviceId: svc.id, date: SAT });
    check(r.slots.length && r.slots.every(s => s.proName === 'Liana'), 'no hubo Liana el sábado');
    return `${r.slots.length} horarios con Liana el sábado`;
  }],
  ['Dos intentos simultáneos no toman el mismo horario', async ({ E, E2 }) => {
    const svc = E.listServices().find(s => s.name === 'Kapping'); const pro = E.proByName('Rocío');
    const c1 = E.upsertClientByPhone('5491100000020'), c2 = E.upsertClientByPhone('5491100000021');
    const t = toAbs(TUE, '15:00');
    const r1 = E.book({ clientId: c1.id, serviceId: svc.id, proId: pro.id, start: t, source: 'lia' });
    const r2 = (E2 || E).book({ clientId: c2.id, serviceId: svc.id, proId: pro.id, start: t + 30, source: 'recepcion' });
    check(r1.ok && !r2.ok && r2.reason === 'SLOT_TAKEN', 'se superpusieron');
    let raw = false; try { E.db.run(`INSERT INTO appointments(client_id, pro_id, service_id, date, start_min, end_min, status) VALUES(?,?,?,?,?,?, 'confirmado')`, [c2.id, pro.id, svc.id, TUE, t, t + 90]); raw = true; } catch (e) { raw = !/SLOT_TAKEN/.test(e.message); }
    check(!raw, 'la base aceptó un INSERT directo superpuesto');
    return 'la segunda reserva y un INSERT directo fueron rechazados por la base (SLOT_TAKEN)';
  }],
  ['Kapping: amarillo al día 15 y aviso al día 20 sin duplicar', async ({ E, clock }) => {
    E.setSetting('sena_autocancel', false); // acá se prueba el aviso, no la seña
    const svc = E.listServices().find(s => s.name === 'Kapping'); const pro = E.proByName('Rocío');
    const c = E.upsertClientByPhone('5491100000030', { first_name: 'Mía', last_name: 'Kapping' });
    const c2 = E.upsertClientByPhone('5491100000031', { first_name: 'Ema', last_name: 'Reservó' });
    const a = E.book({ clientId: c.id, serviceId: svc.id, proId: pro.id, start: toAbs(MON, '10:00') }).appointment;
    const a2 = E.book({ clientId: c2.id, serviceId: svc.id, proId: pro.id, start: toAbs(MON, '12:00') }).appointment;
    clock.v = toAbs(MON, '14:00'); E.completeAppt(a.id); E.completeAppt(a2.id);
    E.recordInbound(c.phone, 'gracias!'); // conversación previa
    const color = d => { clock.v = toAbs(addDays(MON, d), '09:00'); return E.maintenanceBoard().find(r => r.client_id === c.id).color; };
    check(color(14) === 'verde', 'día 14 no es verde'); check(color(15) === 'amarillo', 'día 15 no es amarillo');
    // Ema reserva su próximo kapping antes del aviso
    clock.v = toAbs(addDays(MON, 16), '10:00'); check(E.book({ clientId: c2.id, serviceId: svc.id, proId: pro.id, start: toAbs(addDays(MON, 21), '10:00') }).ok, 'no reservó Ema');
    clock.v = toAbs(addDays(MON, 19), '18:00'); check(E.runJobs().filter(j => j.kind === 'maintenance').length === 0, 'avisó antes del día 20');
    clock.v = toAbs(addDays(MON, 20), '11:05'); const run1 = E.runJobs().filter(j => j.kind === 'maintenance');
    const mine = run1.find(j => E.db.get('SELECT client_id FROM jobs WHERE id=?', [j.id]).client_id === c.id);
    const ema = run1.find(j => E.db.get('SELECT client_id FROM jobs WHERE id=?', [j.id]).client_id === c2.id);
    check(mine && mine.status === 'enviado', 'no se envió el aviso del día 20');
    check(ema && ema.status === 'omitido', 'a Ema (ya reservó) le llegó aviso');
    const conv = E.convForClient(c.id); const out = E.messages(conv.id).filter(m => m.template === 'eveil_mantenimiento' || /días (de|desde) tu/.test(m.body));
    check(out.length === 1 && out[0].template === 'eveil_mantenimiento', 'fuera de ventana debía usar plantilla');
    check(conv.state.offered.length >= 1 && conv.state.offered.length <= 2, 'no ofreció 1-2 horarios reales');
    E.runJobs(); E.db.run(`UPDATE jobs SET status='programado' WHERE dedupe_key=?`, ['maint:' + a.id]); E.runJobs(); // reintento forzado
    check(E.messages(conv.id).filter(m => /días (de|desde) tu/.test(m.body)).length === 1, 'el reintento duplicó el mensaje');
    check(color(21) === 'rojo', 'día 21 no es rojo');
    return out[0].body;
  }],
  ['Visita completada: reseña, sello y un solo premio a los 5', async ({ E, clock }) => {
    E.setSetting('review_needs_ok', false); E.setSetting('review_after_days', 2); E.setSetting('review_followup', false); // escenario con envío automático (sin aprobación)
    const svc = E.listServices().find(s => s.name.startsWith('Lifting +')); const pro = E.proByName('Liana');
    const c = E.upsertClientByPhone('5491100000040', { first_name: 'Caro', last_name: 'Club' }); E.updateClient({ id: c.id, club_member: 1 });
    const ids = [];
    for (let i = 0; i < 6; i++) { const d = addDays(MON, i * 7); clock.v = toAbs(d, '08:00'); const a = E.book({ clientId: c.id, serviceId: svc.id, proId: pro.id, start: toAbs(d, '10:00') }).appointment; ids.push(a.id); }
    for (let i = 0; i < 4; i++) { clock.v = toAbs(addDays(MON, i * 7), '11:30'); E.completeAppt(ids[i]); }
    check(E.clubStatus(c.id).available === 4, 'no tenía 4 sellos');
    E.recordInbound(c.phone, 'hola');
    clock.v = toAbs(addDays(MON, 28), '11:30'); const r = E.completeAppt(ids[4]);
    check(r.stamp && r.club.available === 5 && r.club.can_redeem, 'no sumó el 5° sello');
    const job = E.db.get(`SELECT * FROM jobs WHERE dedupe_key=?`, [`review:${c.id}:${addDays(MON, 28)}`]);
    check(job && absDate(job.due_at) === addDays(MON, 30), 'la reseña no quedó para 2 días después');
    clock.v = job.due_at; E.runJobs();
    const msg = E.messages(E.convForClient(c.id).id).filter(m => m.direction === 'out').pop();
    check(/g\.page/.test(msg.body) && /5 de 5/.test(msg.body) && /Éveil Club/.test(msg.body), 'el mensaje no tiene link o sellos: ' + msg.body);
    const ok = E.redeem({ clientId: c.id, rewardId: 'desc30', appointmentId: ids[5] });
    check(ok.ok, 'no pudo canjear: ' + ok.reason);
    check(!E.redeem({ clientId: c.id, rewardId: 'perfilado', appointmentId: ids[5] }).ok, 'canjeó dos veces');
    // otra clienta sin club: no suma sello y la invitación aparece en la reseña
    const n = E.upsertClientByPhone('5491100000041', { first_name: 'Noe', last_name: 'SinClub' });
    clock.v = toAbs(addDays(MON, 30), '08:00');
    const na = E.book({ clientId: n.id, serviceId: svc.id, proId: pro.id, start: toAbs(addDays(MON, 30), '10:00') }).appointment;
    clock.v = toAbs(addDays(MON, 30), '11:30'); check(!E.completeAppt(na.id).stamp, 'sumó sello sin ser miembro');
    return 'reseña: ' + msg.body.replace(/\n+/g, ' ');
  }],
  ['Chat de punta a punta: consulta → horario → nombre → reserva pendiente de seña', async ({ E, lia, clock }) => {
    const phone = '5491100000050';
    const r1 = await lia.handleInbound(phone, 'Hola! cuánto sale el kapping?');
    check(/\$41\.000/.test(r1.reply) && /a las \d/.test(r1.reply) && /\?$/.test(r1.reply), 'no dio precio + horarios: ' + r1.reply);
    const r2 = await lia.handleInbound(phone, 'la primera');
    check(/nombre y apellido/.test(r2.reply), 'no pidió nombre');
    const r3 = await lia.handleInbound(phone, 'Paula Benítez');
    check(/pendiente de seña/.test(r3.reply), 'no informó seña pendiente: ' + r3.reply);
    const c = E.listClients('5491100000050'); check(c.length === 1 && c[0].first_name === 'Paula', 'ficha duplicada o sin nombre');
    const appt = E.getClient(c[0].id).history[0]; check(appt.status === 'pendiente_sena' && appt.source === 'lia', 'el turno no quedó pendiente de seña');
    const r4 = await lia.handleInbound(phone, 'quiero también semipermanente en pies');
    check(!/nombre y apellido/.test(r4.reply), 'volvió a pedir el nombre');
    const r5 = await lia.handleInbound(phone, 'quiero hablar con una persona');
    check(E.convForClient(c[0].id).paused === 1, 'no pausó el chat');
    const r6 = await lia.handleInbound(phone, 'hola?'); check(r6.paused && !r6.reply, 'Lia respondió con el chat pausado');
    clock.v += 5 * 60; check(!E.runJobs().some(j => j.kind === 'consulta' && j.status === 'enviado'), 'hizo seguimiento con recepción a cargo');
    return [r1.reply, r3.reply].join(' | ');
  }],
  ['Consulta de noche: el seguimiento espera a la mañana', async ({ E, lia, clock }) => {
    clock.v = toAbs(MON, '20:30'); await lia.handleInbound('5491100000070', 'precio del kapping?');
    const j = E.db.get(`SELECT due_at FROM jobs WHERE kind='consulta'`);
    check(j.due_at === toAbs(TUE, '09:30'), 'no corrió el aviso a la mañana');
    return 'consulta 20:30 → seguimiento martes 09:30';
  }],
  ['Consulta sin reserva: un solo seguimiento a las 4 h', async ({ E, lia, clock }) => {
    clock.v = toAbs(MON, '11:00'); const phone = '5491100000060';
    await lia.handleInbound(phone, 'hola, precio del lifting?');
    clock.v += 3 * 60; check(E.runJobs().length === 0, 'escribió antes de las 4 h');
    clock.v += 61; const j = E.runJobs(); check(j.length === 1 && j[0].status === 'enviado', 'no hizo el seguimiento');
    clock.v += 5 * 60; E.runJobs(); await lia.handleInbound(phone, 'mmm');
    clock.v += 5 * 60; E.runJobs();
    const conv = E.convForClient(E.listClients(phone)[0].id);
    check(E.messages(conv.id).filter(m => m.author === 'auto').length === 1, 'hubo más de un seguimiento');
    clock.v = toAbs(TUE, '11:00'); const p2 = '5491100000061';
    await lia.handleInbound(p2, 'precio del lifting?'); await lia.handleInbound(p2, 'lo voy a pensar');
    clock.v += 5 * 60; E.runJobs();
    check(E.messages(E.convForClient(E.listClients(p2)[0].id).id).filter(m => m.author === 'auto').length === 0, 'insistió después de "lo voy a pensar"');
    return 'seguimiento: ' + E.messages(conv.id).find(m => m.author === 'auto').body;
  }],
  ['Cobro: saldo, servicio agregado, propina y comisión 40 % sobre precio en efectivo', async ({ E, clock }) => {
    const sv = E.listServices(); const semi = sv.find(s => s.name === 'Semipermanente manos'), perf = sv.find(s => s.name === 'Belleza de manos');
    const c = E.upsertClientByPhone('5491100000080', { first_name: 'Sol', last_name: 'Cobro' }); const pro = E.proByName('Rocío');
    const a = E.book({ clientId: c.id, serviceId: semi.id, proId: pro.id, start: toAbs(MON, '10:00') }).appointment;
    check(a.deposit_amount === 18000, 'la seña no es el 50 % de lista');
    E.registerDeposit({ id: a.id, method: 'transferencia', notify: false });
    const b = E.addItem(a.id, perf.id); // vino por una cosa y se hizo otra más
    check(b.list_total === 61000 && b.cash_total === 54900, 'mal el total de lista/efectivo');
    check(b.balance === 43000 && b.balance_cash === 36900, `mal el saldo: ${b.balance} / ${b.balance_cash}`);
    clock.v = toAbs(MON, '12:00');
    const r = E.checkout({ id: a.id, method: 'efectivo', tip: 3000 }); check(r.ok, 'no cerró el cobro');
    const rep = E.report({ from: '2026-11-29', to: MON }); const ro = rep.pros.find(p => p.name === 'Rocío');
    check(ro.cobrado === 54900 && ro.propinas === 3000, 'mal cobrado/propinas: ' + JSON.stringify(ro));
    check(ro.comision === Math.round(54900 * 0.4), 'la comisión no es 40 % del precio en efectivo');
    check(rep.status.asistio === 1 && rep.caja.ingresos === 57900 && rep.caja.ganancia === 57900 - ro.comision - 3000, 'mal la caja: ' + JSON.stringify(rep.caja));
    check(ro.ocupacion > 0 && ro.ocupacion <= 100, 'ocupación inválida');
    const day = E.dailyCash(MON); check(day.byMethod.efectivo === 39900, 'caja diaria efectivo mal: ' + JSON.stringify(day.byMethod));
    return `lista $61.000 · efectivo $54.900 · seña $18.000 · saldo efectivo $36.900 · comisión $${ro.comision} · propina $3.000 · ganancia dueños $${rep.caja.ganancia}`;
  }],
  ['No asistió: Lia le escribe para reprogramar (una sola vez)', async ({ E, clock }) => {
    const sv = E.listServices().find(s => s.name === 'Kapping'); const c = E.upsertClientByPhone('5491100000090', { first_name: 'Ana', last_name: 'Falta' });
    const a = E.book({ clientId: c.id, serviceId: sv.id, proId: E.proByName('Rocío').id, start: toAbs(MON, '10:00') }).appointment;
    clock.v = toAbs(MON, '11:00'); E.setStatus(a.id, 'ausente');
    clock.v = toAbs(MON, '12:05'); const r = E.runJobs(); check(r.some(j => j.kind === 'noshow' && j.status === 'enviado'), 'no salió el recontacto');
    E.runJobs(); const msgs = E.messages(E.convForClient(c.id).id).filter(m => m.author === 'auto');
    check(msgs.length === 1 && /no llegaste/.test(msgs[0].body), 'mensaje de ausente mal o duplicado');
    check(E.convForClient(c.id).state.offered.length > 0, 'no ofreció horarios para reprogramar');
    return msgs[0].body;
  }],
  ['Ventas: el stock baja solo y entra en caja', async ({ E }) => {
    E.saveProduct({ name: 'Sérum test', price: 18000, stock: 2 }); const p = E.listProducts()[0];
    check(E.sellProduct({ productId: p.id, qty: 2, method: 'efectivo', proId: E.proByName('Liana').id }).stock === 0, 'no bajó el stock');
    check(E.sellProduct({ productId: p.id, qty: 1 }).reason === 'SIN_STOCK', 'vendió sin stock');
    const rep = E.salesReport({ from: '2026-11-01', to: '2026-12-31' });
    check(rep.total === 36000 && rep.sellers.find(x => x.name === 'Rocío').units === 0, 'reporte de ventas mal');
    return 'vendió 2, stock 0, Rocío figura con 0 ventas';
  }],
  ['Contactos sin turno quedan registrados para recontactar', async ({ E, lia, clock }) => {
    await lia.handleInbound('5491100000100', 'hola precio del laminado');
    await lia.handleInbound('5491100000101', 'hola cuanto el kapping'); await lia.handleInbound('5491100000101', 'la primera'); await lia.handleInbound('5491100000101', 'Eva Reserva');
    const L = E.leads(); check(L.length === 1 && L[0].phone === '5491100000100' && /Laminado/.test(L[0].interest), 'lista de contactos sin turno mal');
    clock.v += 3 * 1440; const r = E.recontact(L[0].id); check(r.ok, 'no envió el recontacto');
    check(!E.recontact(L[0].id).ok, 'permitió dos recontactos el mismo día');
    return 'sin turno: +' + L[0].phone + ' (' + L[0].interest + ')';
  }],
  ['Recordatorio el día anterior: sale una vez y sigue al turno si se mueve', async ({ E, clock }) => {
    E.setSetting('sena_autocancel', false);
    const sv = E.listServices().find(s => s.name === 'Kapping'); const c = E.upsertClientByPhone('5491100000300', { first_name: 'Rita', last_name: 'Recuerdo' });
    const a = E.book({ clientId: c.id, serviceId: sv.id, proId: E.proByName('Rocío').id, start: toAbs(WED, '15:00') }).appointment;
    E.moveAppt({ id: a.id, start: toAbs(WED, '17:00') });
    clock.v = toAbs(TUE, '11:05'); const r = E.runJobs().filter(j => j.kind === 'reminder');
    check(r.filter(j => j.status === 'enviado').length === 1, 'no salió exactamente un recordatorio: ' + JSON.stringify(r));
    const m = E.messages(E.convForClient(c.id).id).find(x => x.author === 'auto');
    check(/a las 17/.test(m.body) && /seña/.test(m.body), 'el recordatorio no tiene la hora nueva o la seña: ' + m.body);
    const b = E.book({ clientId: c.id, serviceId: sv.id, proId: E.proByName('Rocío').id, start: toAbs(addDays(MON, 7), '10:00') }).appointment;
    E.setStatus(b.id, 'cancelado'); clock.v = toAbs(addDays(MON, 6), '11:05');
    check(E.runJobs().some(j => j.kind === 'reminder' && j.status === 'omitido'), 'avisó un turno cancelado');
    return m.body;
  }],
];

export async function runScenarios(makeEngine) {
  const results = [];
  for (const [name, fn] of SCENARIOS) {
    const clock = { v: START };
    const E = makeEngine(clock); seed(E, { demo: false });
    const lia = createLia(E);
    try { const detail = await fn({ E, E2: E.second ? E.second() : null, lia, clock }); results.push({ name, ok: true, detail }); }
    catch (e) { results.push({ name, ok: false, detail: e.message }); }
  }
  return results;
}
