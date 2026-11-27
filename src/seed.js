// Datos iniciales de Éveil. Precios y duraciones: lista de nov 2026 que pasó Lia.
// Lo marcado en example_fields / "(ejemplo)" es dato de prueba: revisar y editar desde el panel.
import { toAbs, addDays, absDate } from './engine.js';

const SERVICES = [
  // category, name, aliases, price, duration, nail level, cycle, yellow, notice, example_fields
  ['manos', 'Belleza de manos', 'belleza de manos,manicura,manicuria,belleza manos', 25000, 60, 0, null, null, null, ''],
  ['manos', 'Semipermanente manos', 'semipermanente,semi,esmaltado semi', 36000, 90, 0, 21, 15, 20, 'ciclo'],
  ['manos', 'Kapping', 'kapping,capping,kaping', 41000, 90, 0, 21, 15, 20, 'ciclo'],
  ['manos', 'Soft gel', 'soft gel,softgel,soft', 48000, 120, 0, 21, 15, 20, 'ciclo'],
  ['manos', 'Esculpidas', 'esculpidas,esculpida,acrilicas,acrilico', 52000, 120, 0, 21, 15, 20, 'ciclo'],
  ['manos', 'Kapping + nail art simple', 'nail art simple,diseno simple', 46000, 105, 1, 21, 15, 20, 'precio,duración,ciclo'],
  ['manos', 'Kapping + nail art medio', 'nail art medio,diseno medio', 50000, 120, 2, 21, 15, 20, 'precio,duración,ciclo'],
  ['manos', 'Kapping + nail art avanzado', 'nail art avanzado,nail art complejo,diseno complejo,diseno avanzado,nail art 3d', 56000, 150, 3, 21, 15, 20, 'precio,duración,ciclo'],
  ['manos', 'Retiro', 'retiro', 12000, 30, 0, null, null, null, ''],
  ['pies', 'Belleza de pies', 'belleza de pies,pedicura,pedicuria,pies', 31000, 60, 0, null, null, null, ''],
  ['pies', 'Semipermanente pies', 'semipermanente,semi,esmaltado semi', 33500, 75, 0, 28, 21, 25, 'ciclo'],
  ['cejas', 'Perfilado de cejas', 'perfilado,cejas,depilacion de cejas', 22000, 30, 0, 21, 15, 18, 'ciclo'],
  ['cejas', 'Perfilado + tinte', 'perfilado y tinte,perfilado con tinte,tinte de cejas', 29000, 40, 0, 21, 15, 18, 'ciclo'],
  ['cejas', 'Laminado de cejas', 'laminado', 32000, 40, 0, 42, 35, 40, 'ciclo'],
  ['cejas', 'Brow Ritual (perfilado + laminado)', 'brow ritual,ritual', 49000, 70, 0, 42, 35, 40, 'duración,ciclo'],
  ['pestanas', 'Lifting + nutrición + btx', 'lifting,lifting de pestanas', 35000, 60, 0, 42, 35, 40, 'ciclo'],
  ['pestanas', 'Lifting + tinte + nutrición + btx', 'lifting con tinte,lifting y tinte,lifting + tinte', 38000, 60, 0, 42, 35, 40, 'ciclo'],
  ['pestanas', 'Extensiones pelo por pelo (clásicas)', 'extensiones,pelo por pelo,pxp,clasicas', 50000, 120, 0, 21, 15, 20, 'ciclo'],
  ['pestanas', 'Retoque pelo por pelo', 'retoque,refill de pestanas,service de pestanas', 30000, 75, 0, 21, 15, 20, 'precio,duración,ciclo'],
];

export function seed(E, { demo = true } = {}) {
  if (E.db.get('SELECT COUNT(*) n FROM services').n > 0) return false;
  E.db.tx(() => {
    SERVICES.forEach((s, i) => E.saveService({ description: '', category: s[0], name: s[1], aliases: s[2], price: s[3], duration: s[4], nail_art_level: s[5], cycle_days: s[6], yellow_day: s[7], notice_day: s[8], example_fields: s[9], sort: i }));
    const svc = E.listServices(); const id = n => svc.find(s => s.name === n).id;
    const DESC = {
      'Semipermanente manos': 'Esmaltado semipermanente sobre la uña natural, secado en cabina. Brillo intacto de 2 a 3 semanas.',
      'Kapping': 'Capa de gel (base rubber/builder) sobre la uña natural que la fortalece y nivela; ideal para uñas finas o que se quiebran. Se mantiene cada 3 semanas.',
      'Soft gel': 'Extensión con tips de gel flexible que dan largo y forma en el momento, más livianos que la esculpida. Mantenimiento cada 3 semanas.',
      'Esculpidas': 'Extensión construida a mano para lograr largo y forma a medida; la opción más resistente. Mantenimiento cada 3 semanas.',
      'Belleza de manos': 'Limpieza, limado, cutículas y esmaltado tradicional.',
      'Semipermanente pies': 'Belleza de pies con esmaltado semipermanente, dura más que en manos (3 a 4 semanas).',
      'Perfilado de cejas': 'Diseño y depilación de cejas según tu rostro.',
      'Laminado de cejas': 'Alisa y fija el pelo de la ceja hacia arriba para un efecto más lleno y prolijo. Dura de 6 a 8 semanas.',
      'Lifting + nutrición + btx': 'Curva tus pestañas naturales desde la raíz, con nutrición y botox capilar. Dura de 6 a 8 semanas.',
      'Extensiones pelo por pelo (clásicas)': 'Una extensión por cada pestaña natural, efecto natural con más largo y definición. Retoque cada 2 a 3 semanas.',
    };
    const nails = svc.filter(s => s.category === 'manos' || s.category === 'pies');
    const browsLashes = svc.filter(s => s.category === 'cejas' || s.category === 'pestanas').map(s => s.id);

    for (const [n, d] of Object.entries(DESC)) E.db.run('UPDATE services SET description=? WHERE name=?', [d, n]);
    const rocio = E.savePro({ name: 'Rocío', nail_art_max: 3, nail_art_first: 1, notes: 'Lunes a miércoles. Manos y pies excepto soft gel. Primera opción para nail art avanzado.',
      services: nails.filter(s => s.name !== 'Soft gel').map(s => s.id) });
    const bianca = E.savePro({ name: 'Bianca', nail_art_max: 1, notes: 'Jueves a sábado. Lunes a miércoles sólo si se habilita el día. Nail art hasta nivel 1 (simple) — editable.',
      services: nails.map(s => s.id) });
    const liana = E.savePro({ name: 'Liana', is_owner: 1, notes: 'Única en cejas y pestañas (lun a sáb). Manos y pies: miércoles y jueves para sus fijas.',
      services: [...browsLashes, ...['Belleza de manos', 'Semipermanente manos', 'Kapping', 'Retiro', 'Belleza de pies', 'Semipermanente pies'].map(id)] });

    const H = (pro, days, start, end, categories, kind = 'base', enabled = 1) => days.forEach(d => E.db.run('INSERT INTO pro_hours(pro_id, weekday, start, end, categories, kind, enabled, example) VALUES(?,?,?,?,?,?,?,1)', [pro.id, d, start, end, categories, kind, enabled]));
    H(rocio, [1, 2, 3], '10:00', '19:00', 'manos,pies');
    H(bianca, [4, 5, 6], '10:00', '19:00', 'manos,pies');
    H(bianca, [1, 2, 3], '10:00', '19:00', 'manos,pies', 'extra', 0); // días extra: apagados hasta activarlos
    H(liana, [1, 2, 3, 4, 5, 6], '10:00', '19:00', 'cejas,pestanas');
    H(liana, [3, 4], '10:00', '19:00', 'manos,pies');

    seedUsers(E);
    [['desc30', '30 % de descuento en cualquier servicio'], ['refill', 'Un refill gratis'], ['perfilado', 'Un perfilado gratis']].forEach((r, i) => E.saveReward({ id: r[0], name: r[1], active: 1, sort: i }));
  });
  if (demo) seedDemoClients(E);
  return true;
}

// Clientas de prueba con historial para ver el semáforo y el Club funcionando
export function seedDemoClients(E) {
  const now = E.now(), today = absDate(now), origClock = E.settings().sim_now ?? null;
  const svc = E.listServices(); const sid = n => svc.find(s => s.name === n).id;
  const pro = n => E.proByName(n).id;
  // fecha pasada exacta; si la profesional preferida no atiende ese día, usa otra apta o corre un día
  const past = (phone, first, last, service, proName, daysAgo, _unused, extra = {}) => {
    const c = E.upsertClientByPhone(phone, { first_name: first, last_name: last });
    E.updateClient({ id: c.id, ...extra });
    const sv = E.getService(sid(service)); const pros = E.capablePros(sv);
    let d, p;
    for (let k = 0; k < 7 && !p; k++) { d = addDays(today, -daysAgo + k); p = [pros.find(x => x.name === proName), ...pros].find(x => x && E.windows(x.id, d, sv.category).length); }
    E.setClock(toAbs(d, '09:00'));
    const r = E.book({ clientId: c.id, serviceId: sv.id, proId: p.id, start: toAbs(d, '11:00'), force: true });
    if (r.ok) {
      E.registerDeposit({ id: r.appointment.id, method: 'transferencia', notify: false });
      E.setClock(toAbs(d, '12:45'));
      E.checkout({ id: r.appointment.id, method: c.id % 2 ? 'efectivo' : 'transferencia', tip: c.id % 3 === 0 ? 2000 : 0, notes: 'Historial de prueba' });
    }
    E.setClock(origClock);
    return c;
  };
  E.db.tx(() => {
    past('5491155550101', 'Sofía', 'Gómez (prueba)', 'Semipermanente manos', 'Liana', 23, [3, 4], { fija_liana: 1 });
    const cam = E.upsertClientByPhone('5491155550102', { first_name: 'Camila', last_name: 'Ruiz (prueba)' });
    E.updateClient({ id: cam.id, club_member: 1 });
    [70, 56, 42, 28].forEach(n => past('5491155550102', 'Camila', 'Ruiz (prueba)', 'Lifting + nutrición + btx', 'Liana', n, [1, 2, 3, 4, 5, 6]));
    past('5491155550103', 'Valentina', 'Paz (prueba)', 'Kapping', 'Rocío', 16, [1, 2, 3]);
    past('5491155550104', 'Martina', 'Sosa (prueba)', 'Kapping', 'Bianca', 19, [4, 5, 6]);
    past('5491155550105', 'Julieta', 'Ríos (prueba)', 'Soft gel', 'Bianca', 24, [4, 5, 6]);
    past('5491155550106', 'Lucía', 'Fernández (prueba)', 'Perfilado de cejas', 'Liana', 5, [1, 2, 3, 4, 5, 6], { club_member: 1 });
    // fichas completas de ejemplo (cumpleaños, mail)
    const bd = (phone, daysFromNow, years, email) => { const c = E.upsertClientByPhone(phone); const d = addDays(today, daysFromNow); E.updateClient({ id: c.id, birthdate: `${Number(d.slice(0, 4)) - years}${d.slice(4)}`, email }); };
    bd('5491155550101', 3, 29, 'sofia.prueba@mail.com'); bd('5491155550102', 40, 34, 'camila.prueba@mail.com'); bd('5491155550103', 120, 25, null);
    // productos de ejemplo
    [['Sérum de pestañas post lifting', 18000, 10], ['Sérum de cejas post laminado', 16000, 8], ['Aceite de cutículas', 9000, 15]].forEach(([n, p, st]) => E.saveProduct({ name: n + ' (ejemplo)', price: p, stock: st, example: 1 }));
    const prods = E.listProducts(); const lianaId = pro('Liana');
    E.sellProduct({ productId: prods.find(x => /pestañas/.test(x.name)).id, qty: 1, method: 'transferencia', proId: lianaId });
    // una consulta que no reservó (aparece en "Contactos sin turno")
    const lead = E.upsertClientByPhone('5491155550107'); E.updateClient({ id: lead.id, first_name: 'Abril' });
    const conv = E.convForClient(lead.id); const saved = E.settings().sim_now ?? null;
    E.setClock(now - 3 * 1440); E.recordInbound(lead.phone, 'Hola! cuánto sale el lifting?'); E.saveState(conv.id, { serviceId: sid('Lifting + nutrición + btx') }); E.setClock(saved);
    // los avisos de reseña del historial ya "pasaron": no se reenvían
    E.db.run(`UPDATE jobs SET status='omitido', result='historial de prueba' WHERE kind='review'`);
  });
}

// Usuarios iniciales: Lia y Mariano administran; Rocío y Bianca sólo ven su agenda y editan sus horarios.
// En el servidor nadie puede entrar hasta que un administrador le asigne un PIN.
export function seedUsers(E) {
  if (E.db.get('SELECT COUNT(*) n FROM users').n) return;
  const pro = n => E.proByName(n)?.id || null;
  E.saveUser({ name: 'Lia', role: 'admin', pro_id: pro('Liana'), login: 'lia' });
  E.saveUser({ name: 'Mariano', role: 'admin', login: 'mariano' });
  E.saveUser({ name: 'Rocío', role: 'profesional', pro_id: pro('Rocío'), login: 'rocio', perms: { editar_horarios: true, editar_dias: true, ver_montos: false, marcar_asistencia: false } });
  E.saveUser({ name: 'Bianca', role: 'profesional', pro_id: pro('Bianca'), login: 'bianca', perms: { editar_horarios: true, editar_dias: true, ver_montos: false, marcar_asistencia: false } });
}

// ===================== Éveil real (catálogo, agendas y horarios de la turnera actual) =====================
import { CATEGORIES, CATALOG_SERVICES, PROS, PRO_SERVICES, SHIFTS } from './catalog.js';
import { KNOWN } from './legacy.js';
import { weekday } from './engine.js';
import { ROLE_PRESETS } from './catalog.js';

export function seedEveil(E, { demo = false, shiftsFrom = '2026-11-01' } = {}) {
  if (E.db.get('SELECT COUNT(*) n FROM services').n > 0) return false;
  const db = E.db;
  db.tx(() => {
    CATEGORIES.forEach(([id, name, h], i) => db.run('INSERT INTO categories(id, name, sort, hours_as, active) VALUES(?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET name=excluded.name, sort=excluded.sort, hours_as=excluded.hours_as, active=1', [id, name, i, h || null]));
    CATALOG_SERVICES.forEach(([cat, name, price, dur, desc, cyc, lvl = 0, confirm = false, retired = false], i) => {
      const k = KNOWN.find(([re]) => re.test(name));
      E.saveService({ category: cat, name, aliases: k ? k[1] : name.toLowerCase(), description: desc, price, duration: dur, nail_art_level: lvl, cycle_days: cyc?.[0] ?? null, yellow_day: cyc?.[1] ?? null, notice_day: cyc?.[2] ?? null,
        example_fields: confirm ? 'precio,duración' : '', active: retired ? 0 : 1, sort: i, visible: retired ? 0 : 1, more_info: desc ? 1 : 0 });
    });
    const svcs = E.listServices(true);
    for (const p of PROS) E.savePro({ ...p, active: p.active ?? 1, services: svcs.filter(PRO_SERVICES[p.name]).map(s => s.id), commission_pct: 40 });
    for (const [name, days, start, end, until] of SHIFTS) { const pro = E.proByName(name); E.addShifts({ pro_id: pro.id, mode: 'range', from: shiftsFrom, to: until, weekdays: days, start, end }); }
    const pid = n => E.proByName(n)?.id;
    if (!db.get('SELECT COUNT(*) n FROM users').n) {
      const U = (name, login, role, agendas, pro) => { E.saveUser({ name, role, login, pro_id: pro || null, perms: ROLE_PRESETS[role] }); db.run('UPDATE users SET agendas=? WHERE login=?', [agendas ? JSON.stringify(agendas) : null, login]); };
      U('Mariano', 'mariano', 'admin', null); U('Liana', 'liana', 'admin', null, pid('Liana'));
      U('Rocío', 'rocio', 'profesional', [pid('Rocío')], pid('Rocío')); U('Bianca', 'bianca', 'profesional', [pid('Bianca')], pid('Bianca'));
    }
    [['desc30', '30 % de descuento en cualquier servicio'], ['refill', 'Un refill gratis'], ['perfilado', 'Un perfilado gratis']].forEach((r, i) => E.saveReward({ id: r[0], name: r[1], active: 1, sort: i }));
    E.saveProductFull({ name: 'Gift Card Cumpleaños', price: 117000, stock: 100, code: 'ART-0001' }); E.db.run("UPDATE products SET online=1 WHERE code='ART-0001'");
    E.applyPrepSeed();
  });
  if (demo) seedEveilDemo(E);
  return true;
}

// Clientas y movimientos de PRUEBA para la demo (no se usan con datos reales)
export function seedEveilDemo(E) {
  E.setSetting('mp_enabled', true); // en la demo el pago con Mercado Pago se simula
  const now = E.now(), today = absDate(now), orig = E.settings().sim_now ?? null;
  const sid = n => E.listServices(true).find(s => s.name === n).id, pid = n => E.proByName(n).id;
  const C = (ph, first, last, extra = {}) => { const c = E.createClient({ first_name: first, last_name: last + ' (prueba)', phone: ph, email: extra.email || '', birthdate: extra.birthdate || '' }); E.updateClient({ id: c.id, ...extra.upd }); return c.id; };
  const dayFor = (pro, from, dir) => { let d = from; for (let i = 0; i < 14; i++) { if (E.dayWindows(pid(pro), d).length) return d; d = addDays(d, dir); } return from; };
  const appt = (cid, pro, names, d, t, { pay = 'sena', status = null, by = 'staff:Liana', created = null } = {}) => {
    E.setClock(created != null ? created : toAbs(d, '09:00') - 3 * 1440);
    const r = E.bookMulti({ clientId: cid, serviceIds: names.map(sid), proId: pid(pro), start: toAbs(d, t), by, force: true, quiet: true }); E.setClock(orig);
    if (!r.ok) return null; const a = r.appointment;
    if (pay === 'sena' || pay === 'total') { if (created == null) E.setClock(toAbs(d, '09:00') - 2 * 1440); E.addCobro({ appointment_id: a.id, amount: a.deposit_amount, account: 'transferencia', kind: 'sena', by: 'Liana' }); E.setClock(orig); }
    if (pay === 'total') { E.setClock(toAbs(d, '13:00')); E.addCobro({ appointment_id: a.id, amount: E.getAppt(a.id).balance_cash, account: 'efectivo', kind: 'saldo', by: 'Liana', tip: a.id % 3 ? 0 : 2000 }); E.completeAppt(a.id); E.setClock(orig); }
    if (status) E.setStatus(a.id, status, null, 'Liana');
    return a.id;
  };
  E.db.tx(() => {
    const sofi = C('1155550101', 'Sofía', 'Gómez', { email: 'sofia.prueba@mail.com', birthdate: `1996${addDays(today, 3).slice(4)}`, upd: { fija_liana: 1 } });
    const cami = C('1155550102', 'Camila', 'Ruiz', { birthdate: '1991-03-14', upd: { club_member: 1 } });
    const vale = C('1155550103', 'Valentina', 'Paz', { email: 'vale.prueba@mail.com' });
    const marti = C('1155550104', 'Martina', 'Sosa', {});
    const juli = C('1155550105', 'Julieta', 'Ríos', { birthdate: `1999${today.slice(4)}` });
    const lu = C('1155550106', 'Lucía', 'Fernández', { upd: { club_member: 1 } });
    // historial
    const back = n => addDays(today, -n);
    appt(sofi, 'Liana', ['Esmaltado semipermanente'], dayFor('Liana', back(23), -1), '10:00', { pay: 'total' });
    [70, 49, 28].forEach(n => appt(cami, 'Liana', ['Lifting de pestañas + Nutrición & Botox'], dayFor('Liana', back(n), -1), '15:00', { pay: 'total' }));
    appt(vale, 'Rocío', ['Kapping con esmaltado semipermanente', 'French'], dayFor('Rocío', back(16), -1), '11:00', { pay: 'total' });
    appt(marti, 'Bianca', ['Kapping con esmaltado semipermanente'], dayFor('Bianca', back(19), -1), '11:00', { pay: 'total' });
    appt(juli, 'Bianca', ['Soft Gel con esmaltado semipermanente'], dayFor('Bianca', back(9), -1), '14:00', { pay: 'sena', status: 'ausente' });
    // próximos
    const d1 = dayFor('Liana', today, 1), d2 = dayFor('Rocío', addDays(today, 1), 1), d3 = dayFor('Bianca', addDays(today, 1), 1);
    appt(lu, 'Liana', ['Esmaltado semipermanente'], d1, '17:00', { pay: 'sena', created: now - 180 });
    appt(sofi, 'Liana', ['Brow Ritual (Perfilado + Laminado + Nutrición & Botox)'], dayFor('Liana', addDays(today, 2), 1), '10:00', { pay: 'sena', created: now - 60 * 26 });
    appt(vale, 'Rocío', ['Mantenimiento de kapping'], d2, '11:00', { pay: 'sena', created: now - 60 * 5 });
    appt(marti, 'Bianca', ['Esmaltado semipermanente en manos y pies'], d3, '15:00', { pay: 'none', by: 'cliente', created: now - 40 });
    const web = appt(juli, 'Bianca', ['Belleza de pies con esmaltado semipermanente'], d3, '10:00', { pay: 'none', by: 'cliente', created: now - 20 });
    if (web) E.attachReceipt({ appointment_id: web, dataUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="160"><rect width="300" height="160" fill="#F5F0EA"/><text x="20" y="50" font-size="16">Comprobante de PRUEBA</text><text x="20" y="90" font-size="22">$ 19.500</text><text x="20" y="125" font-size="13">Alias eveilestudio</text></svg>') });
    // venta, gasto y caja de ejemplo
    E.createOrder({ clientId: sofi, sellerProId: pid('Liana'), items: [{ productId: E.listProducts()[0].id, qty: 1 }], payments: [{ account: 'mercadopago', amount: 117000 }], by: 'Liana' });
    E.saveExpense({ day: today, cat_id: E.listExpenseCats().find(c => c.name === 'Insumos').id, account: 'efectivo', amount: 25000, note: 'Algodón y acetona (prueba)' }, 'Mariano');
    // una consulta por WhatsApp que no reservó
    const ab = C('1155550107', 'Abril', ''); const conv = E.convForClient(ab); E.setClock(now - 3 * 1440); E.recordInbound('5491155550107', 'Hola! cuánto sale el lifting?'); E.saveState(conv.id, { serviceId: sid('Lifting de pestañas + Nutrición & Botox') }); E.setClock(orig);
    E.db.run(`UPDATE jobs SET status='omitido', result='historial de prueba' WHERE kind IN ('review','sena_vencida') AND due_at<?`, [now]);
  });
}
