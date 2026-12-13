// Éveil — cuarta capa: administración.
// Liquidación de las chicas (Rocío los miércoles, Bianca los sábados), costo real por servicio,
// tablero del mes con punto de equilibrio, control de Mercado Pago y facturación semanal en ARCA.
import { DAY, absDate, addDays, weekday, dayNum, norm, money } from './engine.js';
import { fmtDate } from './engine2.js';

const ING_STUDIO = "('sena','saldo','venta','ajuste')"; // plata del estudio (las propinas son de las chicas)
const MP_IN = "('sena','saldo','propina','venta','ajuste')"; // todo lo que entra por Mercado Pago
const monday = d => addDays(d, -((weekday(d) + 6) % 7));
const eom = ym => addDays(addDays(ym + '-28', 4).slice(0, 8) + '01', -1);
const WDL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const short = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// Consumo estimado de insumos: [insumo, servicios que rinde un envase]
export const SUPPLY_YIELD = { 'Base coat': 40, 'Top coat': 40, 'Base niveladora': 30, 'Primer': 80, 'Deshidratador': 80, 'Polygel': 20, 'Gel constructor': 25, 'Tips soft gel': 25,
  'Removedor / acetona': 30, 'Aceite de cutículas': 60, 'Palitos de naranjo': 50, 'Limas': 25, 'Pulidores': 25, 'Algodón': 40, 'Guantes': 50, 'Pegamento de extensiones': 25,
  'Pestañas pelo por pelo': 3, 'Parches de gel': 25, 'Kit de lifting': 20, 'Kit de laminado': 20, 'Tinte de cejas': 30 };
const NAIL_BASE = ['Palitos de naranjo', 'Limas', 'Pulidores', 'Algodón', 'Aceite de cutículas'];
const SEMI = ['Base coat', 'Top coat', 'Deshidratador', 'Primer'];
// Qué insumos usa cada servicio (aproximado; se corrige en la pantalla de costos)
export function supplyUsesFor(svc) {
  const n = norm(svc.name), u = {}, add = (list, k = 1) => list.forEach(x => { u[x] = (u[x] || 0) + k; });
  const nails = ['manos', 'pies', 'combos'].includes(svc.category);
  if (nails) {
    if (/french|aurora|relieve|reconstruccion/.test(n)) return u; // extras: gasto mínimo
    const parts = svc.category === 'combos' ? 2 : 1; add(NAIL_BASE, parts); add(['Guantes']);
    if (/kapping/.test(n)) add(['Base niveladora', 'Top coat', 'Deshidratador', 'Primer']);
    if (/esculpid/.test(n)) add(['Polygel', 'Primer', 'Deshidratador', 'Top coat', 'Base coat']);
    if (/soft gel/.test(n)) add(['Tips soft gel', 'Gel constructor', 'Primer', 'Deshidratador', 'Top coat', 'Base coat']);
    if (/semipermanente/.test(n)) add(SEMI, svc.category === 'combos' && !/kapping/.test(n) ? 2 : 1);
    if (/mantenimiento|retiro/.test(n)) add(['Removedor / acetona']);
  }
  if (svc.category === 'pestanas') {
    if (/lifting de pestanas/.test(n)) add(['Kit de lifting', 'Parches de gel']);
    if (/pelo por pelo/.test(n)) add(['Pegamento de extensiones', 'Pestañas pelo por pelo', 'Parches de gel']);
  }
  if (svc.category === 'cejas') {
    if (/laminado|brow ritual|full brows/.test(n)) add(['Kit de laminado']);
    if (/tinte/.test(n)) add(['Tinte de cejas']);
  }
  return u;
}
export const FIXED_SEED = [['Alquiler', 'Alquiler'], ['Expensas', null], ['Luz, gas e internet', 'Servicios (luz, gas, internet)'], ['Contador', null], ['Monotributo / impuestos', null], ['Publicidad', 'Publicidad'], ['Sistemas y suscripciones', null]];

export function extend4(E) {
  const db = E.db, all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  const S = () => E.settings();
  const init3 = E.init;
  E.init = () => {
    init3();
    const addCol = (t, c, d) => { if (!all(`PRAGMA table_info(${t})`).some(r => r.name === c)) { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); return true; } return false; };
    const newPayDay = addCol('professionals', 'payout_weekday', 'INTEGER');
    addCol('appointments', 'payout_id', 'INTEGER'); addCol('payments', 'payout_id', 'INTEGER'); addCol('expenses', 'payout_id', 'INTEGER'); addCol('expenses', 'advance_id', 'INTEGER');
    addCol('supplies', 'unit_cost', 'INTEGER DEFAULT 0'); addCol('supplies', 'yield_est', 'REAL');
    db.exec(`
      CREATE TABLE IF NOT EXISTS payouts(id INTEGER PRIMARY KEY, pro_id INTEGER NOT NULL, date_from TEXT, date_to TEXT NOT NULL, commission INTEGER, tips INTEGER, advances INTEGER, total INTEGER NOT NULL,
        account TEXT, detail TEXT, paid_by TEXT, paid_at INTEGER, undone_at INTEGER);
      CREATE TABLE IF NOT EXISTS pro_advances(id INTEGER PRIMARY KEY, pro_id INTEGER NOT NULL, day TEXT NOT NULL, amount INTEGER NOT NULL, account TEXT, note TEXT DEFAULT '', payout_id INTEGER, created_by TEXT, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS service_supplies(service_id INTEGER NOT NULL, supply_id INTEGER NOT NULL, uses REAL NOT NULL DEFAULT 1, PRIMARY KEY(service_id, supply_id));
      CREATE TABLE IF NOT EXISTS fixed_costs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER DEFAULT 0, cat_id INTEGER, active INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, week_from TEXT NOT NULL, week_to TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, test INTEGER DEFAULT 0, cbte_tipo INTEGER, pto_vta INTEGER, number INTEGER,
        cae TEXT, cae_vto TEXT, cuit TEXT, detail TEXT, error TEXT, created_by TEXT, created_at INTEGER);`);
    // Rocío cobra los miércoles (trabaja lun a mié) y Bianca los sábados (jue a sáb). Liana es la dueña: no se liquida.
    void newPayDay; E.ensureAdminSeed();
    for (const [k, v] of Object.entries({ liq_start: monday(absDate(E.now())), liq_free_reward_full: false, arca_cbte_tipo: 11, arca_pto_vta: 0, arca_cuit: '', arca_include_tips: true, invoice_concept: 'Servicios de estética' }))
      run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    for (const s of all('SELECT id, name FROM supplies WHERE yield_est IS NULL')) if (SUPPLY_YIELD[s.name]) run('UPDATE supplies SET yield_est=? WHERE id=?', [SUPPLY_YIELD[s.name], s.id]);
    if (!get('SELECT COUNT(*) n FROM fixed_costs').n) for (const [n, cat] of FIXED_SEED) run('INSERT INTO fixed_costs(name, amount, cat_id) VALUES(?,?,?)', [n, 0, cat ? (get('SELECT id FROM expense_cats WHERE name=?', [cat]) || {}).id || null : null]);
    if (!get("SELECT 1 FROM settings WHERE key='adm_perm_added'")) { for (const u of all("SELECT id, perms FROM users WHERE role='profesional'")) { let p = []; try { p = JSON.parse(u.perms || '[]'); } catch { } if (Array.isArray(p) && !p.includes('adm.mi_liquidacion')) run('UPDATE users SET perms=? WHERE id=?', [JSON.stringify([...p, 'adm.mi_liquidacion']), u.id]); } E.setSetting('adm_perm_added', true); }
    return E;
  };
  // Las agendas y servicios se cargan después de crear la base: esto se completa apenas existen
  E.ensureAdminSeed = () => {
    if (!get("SELECT 1 FROM settings WHERE key='payday_seeded'") && get("SELECT 1 FROM professionals WHERE name IN ('Rocío','Rocio','Bianca')")) {
      run("UPDATE professionals SET payout_weekday=3 WHERE name IN ('Rocío','Rocio') AND payout_weekday IS NULL");
      run("UPDATE professionals SET payout_weekday=6 WHERE name='Bianca' AND payout_weekday IS NULL"); E.setSetting('payday_seeded', true);
    }
    E.seedServiceSupplies();
  };
  E.seedServiceSupplies = () => {
    if (get("SELECT 1 FROM settings WHERE key='svc_supplies_seeded'") || !get('SELECT 1 FROM services LIMIT 1') || !get('SELECT 1 FROM supplies LIMIT 1')) return;
    const sup = Object.fromEntries(all('SELECT id, name FROM supplies').map(s => [s.name, s.id]));
    for (const s of all('SELECT id, name, category FROM services')) for (const [n, k] of Object.entries(supplyUsesFor(s))) if (sup[n]) run('INSERT OR IGNORE INTO service_supplies(service_id, supply_id, uses) VALUES(?,?,?)', [s.id, sup[n], k]);
    E.setSetting('svc_supplies_seeded', true);
  };

  // ======================= Liquidación de las chicas =======================
  // Regla del estudio: 40 % del precio en efectivo de cada servicio (si hubo descuento, sobre el precio con descuento),
  // si la clienta no vino: 40 % de la seña que dejó; gift card: como un servicio normal; + propinas − adelantos.
  const reward = id => get('SELECT r.reward_id, w.name FROM redemptions r JOIN rewards w ON w.id=r.reward_id WHERE r.appointment_id=?', [id]);
  E.commissionLine = (a, pct) => {
    const svc = E.apptServices(a).map(s => s.name).join(' + ');
    const c = get('SELECT first_name, last_name FROM clients WHERE id=?', [a.client_id]) || {};
    const line = { appointment_id: a.id, date: a.date, fecha: fmtDate(a.date), clienta: [c.first_name, c.last_name].filter(Boolean).join(' '), servicio: svc, status: a.status, pct, base: 0, nota: '', alerta: '' };
    if (a.status === 'realizado') {
      line.base = a.cash_total; const rw = reward(a.id);
      if (rw?.reward_id === 'desc30') line.nota = 'Premio Éveil Club: 30 % de descuento';
      else if (rw && a.cash_total > 0) { // premio gratis
        if (S().liq_free_reward_full) line.nota = `${rw.name} (Éveil Club): se le paga como un servicio normal`;
        else { line.base = 0; line.nota = `${rw.name} (Éveil Club): sin cargo`; line.alerta = 'Servicio gratis del Club: con la regla actual no cobra comisión.'; }
      } else if (a.cash_total === 0) { line.nota = 'Servicio sin cargo'; line.alerta = 'Este servicio quedó en $0: no cobra comisión.'; }
      else if (a.list_total < (E.getService(a.service_id)?.price || 0) + a.items.reduce((t, i) => t + (E.getService(i.service_id)?.price || 0), 0)) line.nota = 'Con descuento';
      if (get(`SELECT 1 FROM payments WHERE appointment_id=? AND kind='gift'`, [a.id])) line.nota = [line.nota, 'Pagó con gift card'].filter(Boolean).join(' · ');
    } else if (a.status === 'ausente') {
      line.base = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE appointment_id=? AND kind='sena'`, [a.id]).n; line.nota = 'No vino: 40 % de la seña que dejó';
    }
    line.comision = Math.round(line.base * pct / 100);
    return line;
  };
  // Período a liquidar: hasta el próximo día de cobro (o hoy si no tiene día fijo). Incluye lo que haya quedado sin liquidar de antes.
  E.payoutPeriod = proId => { E.ensureAdminSeed();
    const p = E.getPro(proId), today = absDate(E.now()), wd = p.payout_weekday;
    const to = wd == null ? today : addDays(today, (wd - weekday(today) + 7) % 7);
    const last = get('SELECT date_to FROM payouts WHERE pro_id=? AND undone_at IS NULL ORDER BY date_to DESC LIMIT 1', [proId]);
    const from = last ? addDays(last.date_to, 1) : (wd == null ? S().liq_start : [S().liq_start, addDays(to, -6)].sort().pop());
    return { from, to, today, due: to === today, weekday: wd, day_label: wd == null ? '' : WDL[wd] };
  };
  E.payoutPreview = (proId, upto = null) => {
    const p = E.getPro(proId); const per = E.payoutPeriod(proId), start = S().liq_start, pct = p.commission_pct ?? 40;
    // si quedó sin pagar un día de liquidación anterior, se liquida hasta ese día (lo atrasado primero)
    if (!upto && per.weekday != null && get(`SELECT 1 FROM appointments WHERE pro_id=? AND status IN ('realizado','ausente') AND deleted_at IS NULL AND payout_id IS NULL AND date>=? AND date<=? LIMIT 1`, [proId, start, addDays(per.to, -7)])) {
      per.to = addDays(per.to, -7); per.due = true; per.atrasada = true; per.from = [start, addDays(per.to, -6)].sort().pop(); }
    const to = upto || per.to;
    const appts = all(`SELECT id FROM appointments WHERE pro_id=? AND status IN ('realizado','ausente') AND deleted_at IS NULL AND payout_id IS NULL AND date>=? AND date<=? ORDER BY start_min`, [proId, start, to]).map(r => E.getAppt(r.id));
    const lines = appts.map(a => E.commissionLine(a, pct)).filter(l => l.comision > 0 || l.alerta);
    const tips = all(`SELECT p.*, c.first_name FROM payments p LEFT JOIN clients c ON c.id=p.client_id WHERE p.kind='propina' AND p.pro_id=? AND p.payout_id IS NULL AND p.day>=? AND p.day<=? ORDER BY p.id`, [proId, start, to])
      .map(t => ({ id: t.id, fecha: fmtDate(t.day), clienta: t.first_name || '', amount: t.amount, metodo: t.method }));
    const adv = all('SELECT * FROM pro_advances WHERE pro_id=? AND payout_id IS NULL ORDER BY day', [proId]).map(x => ({ ...x, fecha: fmtDate(x.day) }));
    const commission = lines.reduce((t, l) => t + l.comision, 0), tipsT = tips.reduce((t, x) => t + x.amount, 0), advT = adv.reduce((t, x) => t + x.amount, 0);
    const pending = all(`SELECT id, date FROM appointments WHERE pro_id=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL AND date>=? AND date<? ORDER BY date`, [proId, start, per.today]);
    const first = [per.from, ...lines.map(l => l.date)].sort()[0];
    return { pro: { id: p.id, name: p.name, pct, owner: !!p.is_owner }, period: { ...per, to, label: `${short(first)} al ${short(to)}` },
      lines, tips, advances: adv, servicios: lines.filter(l => l.status === 'realizado').length, ausentes: lines.filter(l => l.status === 'ausente').length,
      base: lines.reduce((t, l) => t + l.base, 0), commission, tips_total: tipsT, advances_total: advT, total: commission + tipsT - advT,
      sin_marcar: pending.length, alertas: lines.filter(l => l.alerta).map(l => `${l.fecha} · ${l.clienta}: ${l.alerta}`) };
  };
  // Lo que ven en el Home: a quién le toca hoy y si quedó algo atrasado
  E.payoutsDue = () => (E.ensureAdminSeed(), all('SELECT id FROM professionals WHERE active=1 AND COALESCE(is_owner,0)=0 AND payout_weekday IS NOT NULL ORDER BY payout_weekday').map(r => {
    const pv = E.payoutPreview(r.id); return { pro_id: r.id, name: pv.pro.name, day: pv.period.day_label, to: pv.period.to, due: pv.period.due, total: pv.total, servicios: pv.servicios, sin_marcar: pv.sin_marcar,
      atrasada: !!pv.period.atrasada }; }));
  E.payoutText = pv => {
    const L = [`*Liquidación ${pv.pro.name}* · ${pv.period.label}`, ''];
    for (const l of pv.lines) L.push(`${l.fecha} · ${l.clienta} · ${l.servicio}${l.status === 'ausente' ? ' (no vino, seña)' : ''}: ${money(l.base)} → ${money(l.comision)}`);
    L.push('', `Servicios: ${pv.servicios}${pv.ausentes ? ` · No vinieron: ${pv.ausentes}` : ''}`, `${pv.pro.pct} % sobre ${money(pv.base)} = *${money(pv.commission)}*`);
    if (pv.tips_total) L.push(`Propinas: ${money(pv.tips_total)}`);
    if (pv.advances_total) L.push(`Adelantos: −${money(pv.advances_total)}`);
    L.push(`*Total: ${money(pv.total)}*`); return L.join('\n');
  };
  const expenseCat = name => (get('SELECT id FROM expense_cats WHERE name=?', [name]) || {}).id || run('INSERT INTO expense_cats(name) VALUES(?)', [name]).lastId;
  E.payPro = ({ proId, account = 'efectivo', by = 'staff', upto = null }) => db.tx(() => {
    const pv = E.payoutPreview(proId, upto); if (pv.pro.owner) return { ok: false, reason: 'DUENA' };
    if (!pv.lines.length && !pv.tips.length && !pv.advances.length) return { ok: false, reason: 'NADA_PARA_LIQUIDAR' };
    const from = [pv.period.from, ...pv.lines.map(l => l.date)].sort()[0];
    const id = run('INSERT INTO payouts(pro_id, date_from, date_to, commission, tips, advances, total, account, detail, paid_by, paid_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      [proId, from, pv.period.to, pv.commission, pv.tips_total, pv.advances_total, pv.total, account, JSON.stringify({ lines: pv.lines, tips: pv.tips, advances: pv.advances, text: E.payoutText(pv) }), by, E.now()]).lastId;
    for (const l of pv.lines) run('UPDATE appointments SET payout_id=? WHERE id=?', [id, l.appointment_id]);
    for (const t of pv.tips) run('UPDATE payments SET payout_id=? WHERE id=?', [id, t.id]);
    for (const x of pv.advances) run('UPDATE pro_advances SET payout_id=? WHERE id=?', [id, x.id]);
    if (pv.total > 0) run('INSERT INTO expenses(day, cat_id, account, amount, note, pro_id, operator, created_at, payout_id) VALUES(?,?,?,?,?,?,?,?,?)', [absDate(E.now()), expenseCat('Sueldos y comisiones'), account, pv.total, `Liquidación ${pv.pro.name} ${pv.period.label}`, proId, by, E.now(), id]);
    return { ok: true, id, total: pv.total, text: E.payoutText(pv) };
  });
  E.undoPayout = ({ id, by = 'staff' }) => db.tx(() => {
    const p = get('SELECT * FROM payouts WHERE id=? AND undone_at IS NULL', [id]); if (!p) return { ok: false, reason: 'NO_EXISTE' };
    if (get('SELECT 1 FROM payouts WHERE pro_id=? AND id>? AND undone_at IS NULL', [p.pro_id, id])) return { ok: false, reason: 'HAY_POSTERIORES' };
    run('UPDATE appointments SET payout_id=NULL WHERE payout_id=?', [id]); run('UPDATE payments SET payout_id=NULL WHERE payout_id=?', [id]); run('UPDATE pro_advances SET payout_id=NULL WHERE payout_id=?', [id]);
    run('DELETE FROM expenses WHERE payout_id=?', [id]); run('UPDATE payouts SET undone_at=?, paid_by=paid_by||? WHERE id=?', [E.now(), ' · deshecha por ' + by, id]); return { ok: true };
  });
  E.listPayouts = (proId = null) => all(`SELECT * FROM payouts WHERE undone_at IS NULL ${proId ? 'AND pro_id=?' : ''} ORDER BY id DESC LIMIT 60`, proId ? [proId] : [])
    .map(p => ({ ...p, pro_name: (E.getPro(p.pro_id) || {}).name, label: `${short(p.date_from || p.date_to)} al ${short(p.date_to)}`, paid: fmtDate(absDate(p.paid_at)), detail: JSON.parse(p.detail || '{}') }));
  E.addAdvance = ({ proId, amount, account = 'efectivo', note = '', by = 'staff' }) => db.tx(() => {
    const amt = Math.round(Number(amount) || 0); if (amt <= 0) return { ok: false, reason: 'MONTO' }; const p = E.getPro(proId);
    const id = run('INSERT INTO pro_advances(pro_id, day, amount, account, note, created_by, created_at) VALUES(?,?,?,?,?,?,?)', [proId, absDate(E.now()), amt, account, note, by, E.now()]).lastId;
    run('INSERT INTO expenses(day, cat_id, account, amount, note, pro_id, operator, created_at, advance_id) VALUES(?,?,?,?,?,?,?,?,?)', [absDate(E.now()), expenseCat('Sueldos y comisiones'), account, amt, `Adelanto ${p.name}${note ? ' – ' + note : ''}`, proId, by, E.now(), id]);
    return { ok: true, id };
  });
  E.deleteAdvance = id => { const x = get('SELECT * FROM pro_advances WHERE id=?', [id]); if (!x || x.payout_id) return { ok: false, reason: 'YA_LIQUIDADO' };
    run('DELETE FROM expenses WHERE advance_id=?', [id]); run('DELETE FROM pro_advances WHERE id=?', [id]); return { ok: true }; };
  E.setPayoutDay = ({ proId, weekday: w }) => { run('UPDATE professionals SET payout_weekday=? WHERE id=?', [w === '' || w == null ? null : Number(w), proId]); return E.payoutsDue(); };
  // Liquidación propia (lo que ve cada chica): sólo lo suyo
  E.myPayout = proId => ({ preview: E.payoutPreview(proId), history: E.listPayouts(proId).slice(0, 12) });
  // Los reportes usan la misma regla: Liana no cobra comisión y los descuentos/ausentes se calculan igual
  const rt = E.reportTurnos;
  E.reportTurnos = args => { const r = rt(args);
    for (const ag of r.agendas) { const p = E.getPro(ag.id); if (!p) continue;
      const com = p.is_owner ? 0 : all(`SELECT id FROM appointments WHERE pro_id=? AND status IN ('realizado','ausente') AND deleted_at IS NULL AND date>=? AND date<=?`, [p.id, args.from, args.to]).reduce((t, x) => t + E.commissionLine(E.getAppt(x.id), p.commission_pct ?? 40).comision, 0);
      // pagar la liquidación o un adelanto no es un gasto de la agenda (ya está contado como comisión)
      const pg = get('SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE pro_id=? AND day>=? AND day<=? AND (payout_id IS NOT NULL OR advance_id IS NOT NULL)', [p.id, args.from, args.to]).n;
      ag.gastos -= pg; ag.utilidad += pg; ag.para_centro += pg + ag.para_profesional - com; ag.para_profesional = com; if (p.is_owner) ag.comision_pct = 0; }
    for (const k of ['gastos', 'utilidad']) r.totals[k] = r.agendas.reduce((t, a) => t + a[k], 0);
    r.totals.para_profesional = r.agendas.reduce((t, a) => t + a.para_profesional, 0); r.totals.para_centro = r.agendas.reduce((t, a) => t + a.para_centro, 0); return r; };
  // El 30 % del Club se aplica al precio del turno (así el cobro, la caja y la comisión quedan iguales)
  const redeem0 = E.redeem;
  E.redeem = args => { const r = redeem0(args); if (r.ok && args.rewardId === 'desc30') {
    run('UPDATE appointments SET price=ROUND(price*0.7) WHERE id=?', [args.appointmentId]); run('UPDATE appointment_items SET price=ROUND(price*0.7) WHERE appointment_id=?', [args.appointmentId]);
    E.log(args.appointmentId, 'Éveil Club', 'Aplicó el premio', '30 % de descuento en el precio'); } return r; };

  // ======================= Costo real por servicio =======================
  // El consumo nunca es exacto (una gotita por uña): se arranca con un estimado y cada envase que se termina lo corrige solo.
  const usesBySupply = (from, to) => { // usos de cada insumo según los servicios realizados entre dos momentos
    const out = {}; const map = {}; for (const r of all('SELECT * FROM service_supplies')) (map[r.service_id] ||= []).push(r);
    for (const a of all(`SELECT id, service_id FROM appointments WHERE status='realizado' AND deleted_at IS NULL AND COALESCE(completed_at, start_min)>=? AND COALESCE(completed_at, start_min)<=?`, [from, to])) {
      const ids = [a.service_id, ...all('SELECT service_id FROM appointment_items WHERE appointment_id=?', [a.id]).map(i => i.service_id)];
      for (const sid of ids) for (const r of map[sid] || []) out[r.supply_id] = (out[r.supply_id] || 0) + r.uses;
    }
    return out;
  };
  E.supplyYields = () => (E.ensureAdminSeed(), all('SELECT * FROM supplies WHERE active=1 ORDER BY category, name').map(s => {
    const mv = all(`SELECT kind, created_at FROM supply_moves WHERE supply_id=? AND kind IN ('abrir','terminar') AND created_at>? ORDER BY created_at`, [s.id, E.now() - 365 * DAY]);
    const firstOpen = mv.find(m => m.kind === 'abrir'), fins = mv.filter(m => firstOpen && m.kind === 'terminar' && m.created_at > firstOpen.created_at);
    let real = null, uses = 0;
    if (fins.length) { uses = usesBySupply(firstOpen.created_at, fins[fins.length - 1].created_at)[s.id] || 0; if (uses > 0) real = Math.round(uses / fins.length * 10) / 10; }
    const est = s.yield_est || null, n = fins.length;
    const used = real == null ? est : est == null || n >= 3 ? real : Math.round((est * (3 - n) + real * n) / 3 * 10) / 10;
    return { id: s.id, category: s.category, name: s.name, unit: s.unit, unit_cost: s.unit_cost || 0, yield_est: est, yield_real: real, envases_terminados: n, usos_medidos: Math.round(uses * 10) / 10, yield: used,
      fuente: real == null ? 'estimado' : n >= 3 ? 'real' : 'mezcla', costo_por_uso: used && s.unit_cost ? Math.round(s.unit_cost / used) : null };
  }));
  E.saveSupplyCost = ({ id, unit_cost, yield_est }) => { run('UPDATE supplies SET unit_cost=?, yield_est=? WHERE id=?', [Math.max(0, Math.round(Number(unit_cost) || 0)), yield_est === '' || yield_est == null ? null : Math.max(0.1, Number(yield_est)), id]); return E.supplyYields(); };
  E.serviceSupplies = serviceId => all('SELECT ss.supply_id, ss.uses, s.name, s.unit FROM service_supplies ss JOIN supplies s ON s.id=ss.supply_id WHERE ss.service_id=? ORDER BY s.name', [serviceId]);
  E.saveServiceSupplies = ({ serviceId, items }) => db.tx(() => { run('DELETE FROM service_supplies WHERE service_id=?', [serviceId]);
    for (const i of items || []) if (Number(i.uses) > 0) run('INSERT INTO service_supplies(service_id, supply_id, uses) VALUES(?,?,?)', [serviceId, i.supply_id, Number(i.uses)]); return E.serviceSupplies(serviceId); });
  // Horas que se pueden atender en el mes (todas las agendas activas) → cuánto "cuesta" cada hora de los gastos fijos
  const monthHours = ym => { let m = 0; for (const p of all('SELECT id FROM professionals WHERE active=1')) for (let d = ym + '-01'; d <= eom(ym); d = addDays(d, 1)) m += E.dayWindows(p.id, d).reduce((t, [s, e]) => t + e - s, 0); return m / 60; };
  E.serviceCosts = () => { E.ensureAdminSeed();
    const Y = Object.fromEntries(E.supplyYields().map(y => [y.id, y])), ym = absDate(E.now()).slice(0, 7);
    const fixed = all('SELECT COALESCE(SUM(amount),0) n FROM fixed_costs WHERE active=1')[0].n, hours = monthHours(ym), perHour = hours ? Math.round(fixed / hours) : 0;
    const pct = (get('SELECT commission_pct FROM professionals WHERE COALESCE(is_owner,0)=0 AND active=1 LIMIT 1') || {}).commission_pct ?? 40;
    const missing = new Set();
    const rows = all("SELECT s.*, c.name AS cat_name FROM services s LEFT JOIN categories c ON c.id=s.category WHERE s.active=1 AND COALESCE(s.visible,1)=1 ORDER BY c.sort, s.sort, s.name").map(s => {
      const sup = E.serviceSupplies(s.id).map(x => { const y = Y[x.supply_id] || {}; if (!y.unit_cost) missing.add(x.name); return { ...x, costo: y.yield && y.unit_cost ? Math.round(x.uses * y.unit_cost / y.yield) : 0, fuente: y.fuente }; });
      const cash = E.cashPrice(s.price), insumos = sup.reduce((t, x) => t + x.costo, 0), fijo = Math.round(perHour * s.duration / 60), com = Math.round(cash * pct / 100);
      return { id: s.id, categoria: s.cat_name || s.category, servicio: s.name, minutos: s.duration, precio: s.price, efectivo: cash, insumos, insumos_detalle: sup, comision: com, fijos: fijo,
        gana_estudio_chicas: cash - com - insumos - fijo, gana_estudio_liana: cash - insumos - fijo, margen_pct: cash ? Math.round((cash - com - insumos - fijo) / cash * 100) : 0, por_hora: s.duration ? Math.round((cash - com - insumos - fijo) / s.duration * 60) : 0 };
    });
    return { rows, fixed_total: fixed, hours: Math.round(hours), per_hour: perHour, pct, missing_prices: [...missing].sort() };
  };

  // ======================= Gastos fijos y tablero del mes =======================
  E.listFixedCosts = () => all('SELECT f.*, c.name AS cat FROM fixed_costs f LEFT JOIN expense_cats c ON c.id=f.cat_id WHERE f.active=1 ORDER BY f.id');
  E.saveFixedCost = f => { if (f.id) run('UPDATE fixed_costs SET name=?, amount=?, cat_id=?, active=? WHERE id=?', [f.name, Math.round(Number(f.amount) || 0), f.cat_id || null, f.active ?? 1, f.id]);
    else run('INSERT INTO fixed_costs(name, amount, cat_id) VALUES(?,?,?)', [f.name, Math.round(Number(f.amount) || 0), f.cat_id || null]); return E.listFixedCosts(); };
  const commissionsIn = (from, to) => { let t = 0; const byDay = {};
    for (const p of all('SELECT * FROM professionals WHERE COALESCE(is_owner,0)=0')) for (const r of all(`SELECT id FROM appointments WHERE pro_id=? AND status IN ('realizado','ausente') AND deleted_at IS NULL AND date>=? AND date<=?`, [p.id, from, to])) {
      const a = E.getAppt(r.id), c = E.commissionLine(a, p.commission_pct ?? 40).comision; t += c; byDay[a.date] = (byDay[a.date] || 0) + c; }
    return { total: t, byDay }; };
  // Ticket promedio por turno realizado: lo que pagó cada clienta por su turno (sin propinas). Si el turno vino de la
  // turnera anterior sin pagos cargados, cuenta el precio de lista.
  const ticketTurno = (from, to) => { const rows = all(`SELECT * FROM appointments WHERE status='realizado' AND deleted_at IS NULL AND date>=? AND date<=?`, [from, to]);
    if (!rows.length) return 0; const tot = rows.reduce((t, a) => { const m = E.apptMoney(a); return t + (m.paid || m.list_total); }, 0); return Math.round(tot / rows.length); };
  E.monthBoard = (ym = absDate(E.now()).slice(0, 7)) => {
    const from = ym + '-01', to = eom(ym), today = absDate(E.now()), upto = today < to ? today : to;
    const sumPay = (k, a, b) => get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind IN ${k} AND day>=? AND day<=?`, [a, b]).n;
    const ingresos = sumPay(ING_STUDIO, from, to), propinas = sumPay("('propina')", from, to);
    const porMetodo = all(`SELECT method, SUM(amount) n FROM payments WHERE kind IN ${ING_STUDIO} AND day>=? AND day<=? GROUP BY method ORDER BY n DESC`, [from, to]);
    const com = commissionsIn(from, to);
    const fixedList = E.listFixedCosts(), fixedCats = new Set(fixedList.map(f => f.cat_id).filter(Boolean));
    const expensesBy = cat => get('SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE cat_id=? AND day>=? AND day<=? AND payout_id IS NULL AND advance_id IS NULL', [cat, from, to]).n;
    const fijos = fixedList.map(f => { const real = f.cat_id ? expensesBy(f.cat_id) : 0; return { id: f.id, name: f.name, planeado: f.amount, real, usado: Math.max(f.amount, real) }; });
    const fijosT = fijos.reduce((t, f) => t + f.usado, 0);
    const varRows = all(`SELECT e.day, e.amount, e.cat_id, c.name cat FROM expenses e LEFT JOIN expense_cats c ON c.id=e.cat_id WHERE e.day>=? AND e.day<=? AND e.payout_id IS NULL AND e.advance_id IS NULL`, [from, to])
      .filter(e => !fixedCats.has(e.cat_id));
    const variables = varRows.reduce((t, e) => t + e.amount, 0), varByCat = {}; for (const e of varRows) varByCat[e.cat || 'Otros'] = (varByCat[e.cat || 'Otros'] || 0) + e.amount;
    // Punto de equilibrio: el día en que lo que te queda (cobrado − comisiones − gastos variables) cubre los gastos fijos del mes
    let acc = 0, breakeven = null; const curve = [];
    for (let d = from; d <= upto; d = addDays(d, 1)) {
      acc += sumPay(ING_STUDIO, d, d) - (com.byDay[d] || 0) - varRows.filter(e => e.day === d).reduce((t, e) => t + e.amount, 0);
      curve.push({ day: d, acumulado: acc }); if (breakeven == null && fijosT > 0 && acc >= fijosT) breakeven = d;
    }
    // Si todavía no llegó: cuánto falta y si alcanzan los turnos ya agendados del resto del mes
    const futuros = all(`SELECT a.id, a.pro_id FROM appointments a WHERE a.status IN ('pendiente_sena','confirmado') AND a.deleted_at IS NULL AND a.date>? AND a.date<=?`, [today, to]).map(r => { const a = E.getAppt(r.id), p = E.getPro(r.pro_id);
      return Math.max(0, a.cash_total - a.paid) - (p.is_owner ? 0 : Math.round(a.cash_total * (p.commission_pct ?? 40) / 100)); });
    const agendado = futuros.reduce((t, x) => t + x, 0);
    const resultado = ingresos - com.total - fijosT - variables;
    const realizados = get(`SELECT COUNT(*) n FROM appointments WHERE status='realizado' AND deleted_at IS NULL AND date>=? AND date<=?`, [from, to]).n;
    const ausentes = get(`SELECT COUNT(*) n FROM appointments WHERE status='ausente' AND deleted_at IS NULL AND date>=? AND date<=?`, [from, to]).n;
    const prevYm = addDays(from, -1).slice(0, 7), prevI = sumPay(ING_STUDIO, prevYm + '-01', eom(prevYm)), prevN = get(`SELECT COUNT(*) n FROM appointments WHERE status='realizado' AND deleted_at IS NULL AND date>=? AND date<=?`, [prevYm + '-01', eom(prevYm)]).n;
    const occ = E.reportTurnos({ from, to }).totals;
    return { ym, from, to, today, cerrado: today > to, ingresos, propinas, por_metodo: porMetodo, comisiones: com.total, fijos, fijos_total: fijosT, fijos_cargados: fixedList.some(f => f.amount > 0),
      variables, variables_por_rubro: Object.entries(varByCat).map(([k, n]) => ({ rubro: k, total: n })).sort((a, b) => b.total - a.total), resultado,
      equilibrio: breakeven ? { dia: breakeven, label: `Cubriste los gastos fijos el ${Number(breakeven.slice(8))} de este mes` } : { dia: null, falta: Math.max(0, fijosT - acc), agendado, alcanza: fijosT - acc <= agendado },
      curva: curve, turnos: realizados, ausentes, ticket: ticketTurno(from, to), ticket_anterior: ticketTurno(prevYm + '-01', eom(prevYm)), ocupacion: occ.ocupacion,
      vs_anterior: { ym: prevYm, ingresos: prevI, turnos: prevN, ingresos_pct: prevI ? Math.round((ingresos - prevI) / prevI * 100) : null } };
  };

  // ======================= Mercado Pago: control y facturación semanal =======================
  E.mpIncome = ({ from, to }) => all(`SELECT p.*, c.first_name, c.last_name FROM payments p LEFT JOIN clients c ON c.id=p.client_id WHERE p.method='mercadopago' AND p.kind IN ${MP_IN} AND p.day>=? AND p.day<=? ORDER BY p.day, p.id`, [from, to])
    .map(p => ({ id: p.id, day: p.day, fecha: fmtDate(p.day), clienta: [p.first_name, p.last_name].filter(Boolean).join(' '), kind: p.kind, amount: p.amount, mp_id: /^mp:/.test(p.legacy_ref || '') ? p.legacy_ref.slice(3) : null, appointment_id: p.appointment_id }));
  // Compara lo que se acreditó en Mercado Pago (mp: lista que trae el servidor) con lo que está registrado en la turnera
  E.mpReconcile = ({ from, to, mp = [] }) => {
    const app = E.mpIncome({ from, to }), used = new Set(), matched = [], onlyMp = [];
    const day = p => String(p.date_approved || p.date_created || '').slice(0, 10);
    for (const m of mp.filter(x => x.status === 'approved')) {
      let hit = app.find(a => !used.has(a.id) && a.mp_id && String(a.mp_id) === String(m.id));
      if (!hit) hit = app.find(a => !used.has(a.id) && !a.mp_id && a.amount === Math.round(m.transaction_amount) && Math.abs(dayNum(a.day) - dayNum(day(m) || a.day)) <= 1);
      const row = { mp_id: m.id, fecha: fmtDate(day(m)), monto: Math.round(m.transaction_amount), neto: Math.round(m.net_received_amount ?? m.transaction_details?.net_received_amount ?? m.transaction_amount),
        detalle: m.description || m.external_reference || '', pagador: [m.payer?.first_name, m.payer?.last_name].filter(Boolean).join(' ') || m.payer?.email || '' };
      if (hit) { used.add(hit.id); matched.push({ ...row, clienta: hit.clienta, payment_id: hit.id }); } else onlyMp.push(row);
    }
    const onlyApp = app.filter(a => !used.has(a.id));
    const bruto = mp.filter(x => x.status === 'approved').reduce((t, m) => t + Math.round(m.transaction_amount), 0), neto = [...matched, ...onlyMp].reduce((t, r) => t + r.neto, 0);
    return { from, to, matched, only_mp: onlyMp, only_app: onlyApp, ok: !onlyMp.length && !onlyApp.length, bruto, neto, comisiones_mp: bruto - neto, en_turnera: app.reduce((t, a) => t + a.amount, 0) };
  };
  // Semanas de lunes a domingo con lo que entró por Mercado Pago, lo ya facturado y lo que falta
  E.invoiceWeeks = (n = 8) => {
    const st = S(), today = absDate(E.now()), out = [];
    for (let i = 0, w = monday(today); i < n; i++, w = addDays(w, -7)) {
      const to = addDays(w, 6), rows = E.mpIncome({ from: w, to }).filter(r => st.arca_include_tips || r.kind !== 'propina');
      const total = rows.reduce((t, r) => t + r.amount, 0), tips = rows.filter(r => r.kind === 'propina').reduce((t, r) => t + r.amount, 0);
      const inv = all(`SELECT * FROM invoices WHERE week_from=? AND status='emitida' ORDER BY id`, [w]).map(x => ({ ...x, emitida: fmtDate(absDate(x.created_at)) }));
      const invoiced = inv.reduce((t, x) => t + x.amount, 0);
      out.push({ from: w, to, label: `Semana del ${short(w)} al ${short(to)}`, cerrada: to < today, count: rows.length, total, propinas: tips, facturado: invoiced, pendiente: total - invoiced, invoices: inv, rows });
    }
    return out;
  };
  // Datos de la factura (la emite el servidor contra ARCA; acá sólo se arma y se guarda el resultado)
  E.invoiceDraft = weekFrom => { const w = E.invoiceWeeks(12).find(x => x.from === weekFrom); if (!w) return null; const st = S();
    return { week_from: w.from, week_to: w.to, amount: w.pendiente, cbte_tipo: Number(st.arca_cbte_tipo) || 11, concepto: st.invoice_concept, cerrada: w.cerrada }; };
  E.recordInvoice = ({ week_from, week_to, amount, result = {}, error = null, test = false, by = 'staff' }) =>
    run('INSERT INTO invoices(week_from, week_to, amount, status, test, cbte_tipo, pto_vta, number, cae, cae_vto, cuit, detail, error, created_by, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [week_from, week_to, amount, error ? 'error' : 'emitida', test ? 1 : 0, result.cbte_tipo || null, result.pto_vta || null, result.number || null, result.cae || null, result.cae_vto || null, result.cuit || null, JSON.stringify(result.raw || {}), error, by, E.now()]).lastId;
  E.listInvoices = () => all('SELECT * FROM invoices ORDER BY id DESC LIMIT 100').map(x => ({ ...x, emitida: fmtDate(absDate(x.created_at)) }));
  // Lo que se muestra en el Home los domingos y lunes
  E.adminAlerts = () => {
    const today = absDate(E.now()), out = [];
    for (const d of E.payoutsDue()) if (d.due && !d.atrasada && d.total > 0) out.push({ kind: 'liq', text: `Hoy toca liquidar a ${d.name}: ${money(d.total)}${d.sin_marcar ? ` (ojo: ${d.sin_marcar} turno(s) sin marcar asistencia)` : ''}`, pro_id: d.pro_id });
      else if (d.atrasada && d.total > 0) out.push({ kind: 'liq', text: `Quedó pendiente la liquidación de ${d.name}: ${money(d.total)}`, pro_id: d.pro_id });
    if ([0, 1].includes(weekday(today))) { const w = E.invoiceWeeks(2).find(x => x.to <= today && x.to >= addDays(today, -1)) || E.invoiceWeeks(1)[0]; if (w && w.pendiente > 0) out.push({ kind: 'fact', text: `Facturación de la ${w.label.toLowerCase()}: ${money(w.pendiente)} de Mercado Pago para revisar y facturar` }); }
    return out;
  };
  return E;
}
