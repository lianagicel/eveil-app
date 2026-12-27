// Éveil — segunda capa del motor: todo lo que hace la turnera actual (doyTurnos) más lo nuestro.
// Franjas por fecha, turnos con varios servicios, eliminados, historial de cambios, cuentas contables,
// gastos, caja con arqueos, ventas con varios artículos, mensajes con variables, señas y web pública.
import { DAY, absDate, absTime, addDays, toAbs, hm, weekday, dayNum, norm, cleanPhone, WD, money, lc, humanSlot } from './engine.js';
import { ACCOUNTS, MESSAGES, ESTADOS, TERMS, ALL_PERMS, ROLE_PRESETS } from './catalog.js';

const LIVE = "('pendiente_sena','confirmado','realizado')";
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fmtDate = d => d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}` : '';
export const longDay = d => `${WD[weekday(d)]} ${Number(d.slice(8, 10))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const rnd = () => Array.from({ length: 22 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
function merge(iv) { iv.sort((a, b) => a[0] - b[0]); const o = []; for (const x of iv) { const l = o[o.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else o.push([...x]); } return o; }
function subtract(iv, b) { const o = []; for (const [s, e] of iv) { if (b[1] <= s || b[0] >= e) { o.push([s, e]); continue; } if (b[0] > s) o.push([s, b[0]]); if (b[1] < e) o.push([b[1], e]); } return o; }

export const SETTINGS2 = {
  branch: 'Palermo Hollywood', address_full: 'Av. Dorrego 1711, Palermo Hollywood, timbre 61 + campanita', whatsapp_display: '11-6615-2770',
  novedad: '10% de descuento abonando en efectivo', novedad_active: true, terms_active: true, terms_text: TERMS, terms_button: 'Acepto los Términos',
  final_text: '¡Listo! Tu turno quedó reservado. Para confirmarlo, transferí la seña al alias *eveilestudio* (a nombre de Gisel Núñez) y subí el comprobante. Te esperamos 🤍',
  banner_main: '', banner_secondary: '', public_url: 'https://turnos.eveilestudio.ar', admin_email: '', map_url: 'https://maps.google.com/?q=Av.+Dorrego+1711,+Palermo,+CABA',
  sena_required: true, sena_full_enabled: false, sena_full_discount: 0, sena_pay_in_store: false, sena_complete_online: false, sena_notice_days: 7,
  sena_autocancel: true, sena_autocancel_hours: 48, sena_short_window_min: 0, sena_web_minutes: 60, sena_grace_min: 30, cancel_min_hours: 48, confirm_link_until_min: 60,
  messages: MESSAGES, estados: ESTADOS, email_live: false, mp_enabled: false, mp_live: false, followup_hour: '11:00',
};

const bookedLabel = (a, st) => a.booked_by === 'cliente' ? 'Autogestión (Cliente)' : /^staff:/.test(a.booked_by || '') ? 'Staff – ' + a.booked_by.slice(6) : ['lia', 'whatsapp'].includes(a.booked_by || a.source) ? `WhatsApp (${st.assistant_name || 'asistente'})` : a.source === 'importado' ? 'Turnera anterior' : 'Staff';
export function extend(E) {
  const db = E.db, all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  const S = () => E.settings();

  // ---------------- migraciones ----------------
  const init1 = E.init;
  E.init = () => {
    init1();
    const addCol = (t, c, def) => { if (!all(`PRAGMA table_info(${t})`).some(r => r.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
    [['professionals', 'bio', "TEXT DEFAULT ''"], ['professionals', 'image', 'TEXT'], ['professionals', 'branch', "TEXT DEFAULT 'Palermo Hollywood'"], ['professionals', 'extra_min', 'INTEGER DEFAULT 0'],
     ['professionals', 'deposit_percent', 'INTEGER'], ['services', 'image', 'TEXT'], ['services', 'visible', 'INTEGER DEFAULT 1'], ['services', 'more_info', 'INTEGER DEFAULT 0'],
     ['clients', 'sena_exempt', 'INTEGER DEFAULT 0'], ['clients', 'debe_pagar', 'INTEGER DEFAULT 1'], ['clients', 'terms_accepted_at', 'INTEGER'], ['clients', 'legacy_extra', 'TEXT'],
     ['appointments', 'booked_by', 'TEXT'], ['appointments', 'reschedules', 'INTEGER DEFAULT 0'], ['appointments', 'deleted_at', 'INTEGER'], ['appointments', 'deleted_by', 'TEXT'],
     ['appointments', 'delete_reason', 'TEXT'], ['appointments', 'token', 'TEXT'], ['appointments', 'repeat_group', 'TEXT'], ['appointments', 'receipt_pending', 'INTEGER DEFAULT 0'],
     ['appointments', 'attendance_confirmed_at', 'INTEGER'], ['appointments', 'reminded_at', 'INTEGER'], ['appointments', 'legacy_attendance', 'TEXT'],
     ['payments', 'operator', 'TEXT'], ['payments', 'receipt_id', 'INTEGER'], ['payments', 'order_id', 'INTEGER'], ['payments', 'legacy_ref', 'TEXT'],
     ['products', 'code', 'TEXT'], ['products', 'image', 'TEXT'], ['sales', 'order_id', 'INTEGER'], ['users', 'agendas', 'TEXT'], ['users', 'pass_hash', 'TEXT'], ['users', 'email', 'TEXT'],
    ].forEach(([t, c, d]) => addCol(t, c, d));
    db.exec(`
      CREATE TABLE IF NOT EXISTS pro_shifts(id INTEGER PRIMARY KEY, pro_id INTEGER NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, created_at INTEGER);
      CREATE INDEX IF NOT EXISTS shifts_pd ON pro_shifts(pro_id, date);
      CREATE TABLE IF NOT EXISTS appt_log(id INTEGER PRIMARY KEY, appointment_id INTEGER NOT NULL, at INTEGER, who TEXT, action TEXT, detail TEXT);
      CREATE INDEX IF NOT EXISTS log_appt ON appt_log(appointment_id);
      CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, kind TEXT, mime TEXT, name TEXT, data TEXT, appointment_id INTEGER, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY, name TEXT NOT NULL, code INTEGER, active INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS expense_cats(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, active INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, day TEXT NOT NULL, cat_id INTEGER, account TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT DEFAULT '', pro_id INTEGER, operator TEXT, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS cash_sessions(id INTEGER PRIMARY KEY, day TEXT NOT NULL, opened_at INTEGER NOT NULL, opening INTEGER NOT NULL, closed_at INTEGER, expected INTEGER, counted INTEGER, diff INTEGER, note TEXT, operator TEXT, auto INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, day TEXT NOT NULL, client_id INTEGER, seller_pro_id INTEGER, total INTEGER NOT NULL, note TEXT DEFAULT '', operator TEXT, created_at INTEGER, deleted_at INTEGER);
      CREATE TABLE IF NOT EXISTS emails(id INTEGER PRIMARY KEY, kind TEXT, to_addr TEXT, subject TEXT, body TEXT, status TEXT, appointment_id INTEGER, error TEXT, created_at INTEGER, sent_at INTEGER);
      CREATE UNIQUE INDEX IF NOT EXISTS appt_token ON appointments(token);
      CREATE TABLE IF NOT EXISTS client_notes(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, appointment_id INTEGER, day TEXT NOT NULL, text TEXT NOT NULL, author TEXT, created_at INTEGER);
      CREATE INDEX IF NOT EXISTS notes_client ON client_notes(client_id);
      CREATE TABLE IF NOT EXISTS followups(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, note_id INTEGER, due_date TEXT NOT NULL, due_time TEXT, purpose TEXT NOT NULL, text TEXT NOT NULL,
        status TEXT DEFAULT 'programado', created_by TEXT, created_at INTEGER, sent_at INTEGER, result TEXT, version INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS mp_payments(id TEXT PRIMARY KEY, appointment_id INTEGER, status TEXT, amount INTEGER, raw TEXT, created_at INTEGER);`);
    if (!get('SELECT COUNT(*) n FROM accounts').n) ACCOUNTS.forEach(([k, n, c]) => run('INSERT INTO accounts(key, name, code) VALUES(?,?,?)', [k, n, c]));
    if (!get('SELECT COUNT(*) n FROM expense_cats').n) ['Insumos', 'Alquiler', 'Servicios (luz, gas, internet)', 'Sueldos y comisiones', 'Publicidad', 'Mantenimiento', 'Otros'].forEach(n => run('INSERT INTO expense_cats(name) VALUES(?)', [n]));
    for (const [k, v] of Object.entries(SETTINGS2)) run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    // mensajes nuevos que se agreguen en versiones futuras
    const m = S().messages || {}; let ch = false; for (const [k, v] of Object.entries(MESSAGES)) if (!m[k]) { m[k] = v; ch = true; } if (ch) E.setSetting('messages', m);
    run("UPDATE products SET code='ART-'||substr('0000'||id, -4) WHERE code IS NULL");
    return E;
  };

  // ---------------- historial de cambios ----------------
  E.log = (apptId, who, action, detail = '') => run('INSERT INTO appt_log(appointment_id, at, who, action, detail) VALUES(?,?,?,?,?)', [apptId, E.now(), who || 'sistema', action, detail]);

  // ---------------- franjas horarias por fecha ----------------
  E.listShifts = (proId, from, to) => all('SELECT * FROM pro_shifts WHERE pro_id=? AND date>=? AND date<=? ORDER BY date, start', [proId, from, to]);
  E.shiftSummary = proId => {
    const r = get('SELECT MIN(date) a, MAX(date) b, COUNT(*) n FROM pro_shifts WHERE pro_id=? AND date>=?', [proId, absDate(E.now())]);
    if (!r.n) return { text: 'Sin horarios cargados', until: null };
    const rows = all('SELECT date, start, end FROM pro_shifts WHERE pro_id=? AND date>=? AND date<=? ORDER BY date, start', [proId, absDate(E.now()), addDays(absDate(E.now()), 13)]);
    const by = {}; for (const x of rows) { const w = weekday(x.date); (by[w] = by[w] || new Set()).add(`${x.start}–${x.end}`); }
    const txt = [1, 2, 3, 4, 5, 6, 0].filter(w => by[w]).map(w => `${WD[w].slice(0, 3)} ${[...by[w]].sort().join(' y ')}`).join(' · ');
    return { text: txt || 'Sin horarios en las próximas 2 semanas', until: r.b };
  };
  // mode: range {from,to,weekdays,start,end} | single {date,start,end} | pattern {base_week (fecha de un lunes), year, from?, to?}
  E.addShifts = x => db.tx(() => {
    const ins = (d, s, e) => { if (!get('SELECT 1 FROM pro_shifts WHERE pro_id=? AND date=? AND start=? AND end=?', [x.pro_id, d, s, e])) run('INSERT INTO pro_shifts(pro_id, date, start, end, created_at) VALUES(?,?,?,?,?)', [x.pro_id, d, s, e, E.now()]); };
    let n = 0;
    if (x.mode === 'single') { ins(x.date, x.start, x.end); n = 1; }
    else if (x.mode === 'range') { for (let d = x.from; d <= x.to; d = addDays(d, 1)) if (x.weekdays.includes(weekday(d))) { ins(d, x.start, x.end); n++; } }
    else if (x.mode === 'pattern') {
      const monday = addDays(x.base_week, -((weekday(x.base_week) + 6) % 7));
      const base = all('SELECT date, start, end FROM pro_shifts WHERE pro_id=? AND date>=? AND date<=?', [x.pro_id, monday, addDays(monday, 6)]);
      if (!base.length) return { ok: false, reason: 'SEMANA_BASE_VACIA' };
      const from = x.from || `${x.year}-01-01`, to = x.to || `${x.year}-12-31`;
      for (let d = from; d <= to; d = addDays(d, 1)) for (const b of base.filter(b => weekday(b.date) === weekday(d))) { ins(d, b.start, b.end); n++; }
    }
    return { ok: true, n };
  });
  E.updateShift = x => { run('UPDATE pro_shifts SET date=?, start=?, end=? WHERE id=?', [x.date, x.start, x.end, x.id]); return true; };
  E.deleteShift = id => { run('DELETE FROM pro_shifts WHERE id=?', [id]); return true; };
  E.deleteShiftRange = ({ pro_id, from, to, weekdays = null }) => {
    const rows = all('SELECT id, date FROM pro_shifts WHERE pro_id=? AND date>=? AND date<=?', [pro_id, from, to]).filter(r => !weekdays || weekdays.includes(weekday(r.date)));
    db.tx(() => rows.forEach(r => run('DELETE FROM pro_shifts WHERE id=?', [r.id]))); return { ok: true, n: rows.length };
  };
  const hasShifts = proId => !!get('SELECT 1 FROM pro_shifts WHERE pro_id=? LIMIT 1', [proId]);
  const windows1 = E.windows;
  E.windows = (proId, d, cat) => {
    if (!hasShifts(proId)) return windows1(proId, d, cat);
    const pro = get('SELECT active FROM professionals WHERE id=?', [proId]); if (!pro || !pro.active) return [];
    let w = all('SELECT start, end FROM pro_shifts WHERE pro_id=? AND date=?', [proId, d]).map(h => [toAbs(d, h.start), toAbs(d, h.end)]);
    const ex = all('SELECT * FROM pro_exceptions WHERE (pro_id=? OR pro_id IS NULL) AND date_from<=? AND date_to>=?', [proId, d, d]);
    for (const x of ex) if (x.type === 'extra_day' && x.pro_id === proId) w.push([toAbs(d, x.start || '10:00'), toAbs(d, x.end || '19:00')]);
    w = merge(w);
    for (const x of ex) if (x.type === 'block' || x.type === 'vacation') w = subtract(w, x.start ? [toAbs(d, x.start), toAbs(d, x.end)] : [toAbs(d, '00:00'), toAbs(d, '24:00')]);
    return w;
  };
  E.dayWindows = (proId, d) => merge(E.listCategories().map(c => c.hours_as || c.id).filter((v, i, a) => a.indexOf(v) === i).flatMap(c => E.windows(proId, d, c)));

  // ---------------- agendas ----------------
  const savePro1 = E.savePro;
  E.savePro = p => { const r = savePro1(p); const id = r.id;
    const f = ['bio', 'image', 'branch', 'extra_min', 'deposit_percent', 'slot_step', 'active'].filter(k => k in p);
    if (f.length) run(`UPDATE professionals SET ${f.map(k => k + '=?').join(',')} WHERE id=?`, [...f.map(k => p[k] === '' ? null : p[k]), id]);
    return E.getPro(id); };
  const listPros1 = E.listPros;
  E.listPros = () => listPros1().map(p => ({ ...p, schedule: E.shiftSummary(p.id) }));
  E.getPro = id => E.listPros().find(p => p.id === Number(id));

  // ---------------- servicios ----------------
  const saveService1 = E.saveService;
  E.saveService = s => { const r = saveService1(s); const f = ['image', 'visible', 'more_info'].filter(k => k in s);
    if (f.length) run(`UPDATE services SET ${f.map(k => k + '=?').join(',')} WHERE id=?`, [...f.map(k => s[k]), r.id]); return E.getService(r.id); };
  E.renameCategory = (id, name) => { run('UPDATE categories SET name=? WHERE id=?', [name, id]); return E.listCategories(); };
  // Modificar precios masivo: categorías, aumento/descuento %, redondeo, y opcionalmente turnos ya agendados desde una fecha
  E.bulkPrice = ({ categories, pct, mode = 'aumento', round = 100, applyToBooked = false, fromDate = null }) => db.tx(() => {
    const k = mode === 'descuento' ? 1 - pct / 100 : 1 + pct / 100, r = Math.max(1, Number(round) || 1);
    const svcs = all(`SELECT * FROM services WHERE category IN (${categories.map(() => '?').join(',')})`, categories);
    const out = [];
    for (const s of svcs) {
      const np = Math.round(s.price * k / r) * r; run('UPDATE services SET price=? WHERE id=?', [np, s.id]); out.push({ id: s.id, name: s.name, before: s.price, after: np });
      if (applyToBooked) {
        const from = fromDate || absDate(E.now());
        run(`UPDATE appointments SET price=? WHERE service_id=? AND date>=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL`, [np, s.id, from]);
        run(`UPDATE appointment_items SET price=? WHERE service_id=? AND appointment_id IN (SELECT id FROM appointments WHERE date>=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL)`, [np, s.id, from]);
      }
    }
    return { ok: true, changed: out };
  });

  // ---------------- turnos con varios servicios ----------------
  // Teléfono de afuera de Argentina (con código de país distinto de 54): no se pide seña, porque muchas no pueden transferir desde el exterior
  E.isForeignPhone = ph => { const d = String(ph || '').replace(/\D/g, ''); return d.length >= 11 && !d.startsWith('54'); };
  const proDeposit = (proId, clientId, list) => {
    const st = S(); if (!st.sena_required) return 0;
    const c = clientId && get('SELECT sena_exempt, phone FROM clients WHERE id=?', [clientId]); if (c && c.sena_exempt) return 0;
    if (c && st.sena_foreign_exempt !== false && E.isForeignPhone(c.phone)) return 0;
    const p = get('SELECT deposit_percent FROM professionals WHERE id=?', [proId]);
    const pct = p && p.deposit_percent != null ? p.deposit_percent : st.deposit_percent;
    return Math.round(list * pct / 100 / 100) * 100;
  };
  E.depositFor = (proId, clientId, list) => proDeposit(proId, clientId, list);
  E.comboOf = serviceIds => { const svcs = serviceIds.map(id => E.getService(id)).filter(Boolean); return { svcs, duration: svcs.reduce((t, s) => t + s.duration, 0), price: svcs.reduce((t, s) => t + s.price, 0) }; };
  E.prosFor = serviceIds => {
    const svcs = serviceIds.map(id => E.getService(id)).filter(Boolean); if (!svcs.length) return [];
    return all('SELECT * FROM professionals WHERE active=1 ORDER BY id').filter(p => svcs.every(s => get('SELECT 1 FROM pro_services WHERE pro_id=? AND service_id=?', [p.id, s.id]) && p.nail_art_max >= (s.nail_art_level || 0)));
  };
  // Horarios libres de una agenda en un día para una duración (cada "frecuencia" minutos)
  E.freeTimes = ({ proId, date, duration, ignoreLead = false, excludeAppt = null }) => {
    const p = get('SELECT * FROM professionals WHERE id=?', [proId]); if (!p) return [];
    const step = p.slot_step || 10, dur = duration + (p.extra_min || 0), now = E.now(), st = S();
    const busy = all(`SELECT id, start_min, end_min FROM appointments WHERE pro_id=? AND date=? AND status IN ${LIVE} AND deleted_at IS NULL`, [proId, date]).filter(b => b.id !== excludeAppt);
    const out = [];
    for (const [ws, we] of E.dayWindows(proId, date)) for (let t = ws; t + dur <= we; t += step) {
      if (!ignoreLead && t < now + st.min_lead_min) continue;
      if (busy.some(b => b.start_min < t + dur && b.end_min > t)) continue;
      out.push({ start: t, time: absTime(t) });
    }
    return out;
  };
  E.freeDays = ({ proId, duration, from = null, days = 60 }) => {
    const start = from || absDate(E.now()), out = [];
    for (let i = 0; i < days; i++) { const d = addDays(start, i); const n = E.freeTimes({ proId, date: d, duration }).length; if (n) out.push({ date: d, n }); }
    return out;
  };
  // Día completo para la vista de agenda: cerrado, descansos, disponibles y turnos
  E.dayView = (proId, date) => {
    const p = get('SELECT * FROM professionals WHERE id=?', [proId]); const step = (p && p.slot_step) || 10;
    const win = E.dayWindows(proId, date);
    const appts = E.agenda(date).filter(a => a.pro_id === Number(proId) && !a.deleted_at);
    const free = [];
    for (const [ws, we] of win) for (let t = ws; t + step <= we; t += step) if (!appts.some(a => ['pendiente_sena', 'confirmado', 'realizado'].includes(a.status) && a.start_min < t + step && a.end_min > t)) free.push(t);
    const breaks = []; for (let i = 1; i < win.length; i++) breaks.push([win[i - 1][1], win[i][0]]);
    return { pro: p && { id: p.id, name: p.name, slot_step: step }, windows: win.map(([a, b]) => ({ start: a, end: b, from: absTime(a), to: absTime(b) })),
      breaks: breaks.map(([a, b]) => ({ from: absTime(a), to: absTime(b), start: a, end: b })), free: free.map(t => ({ start: t, time: absTime(t) })), appts };
  };

  const scheduleDeadline = id => {
    const a = get('SELECT * FROM appointments WHERE id=?', [id]); const st = S();
    if (!a || a.status !== 'pendiente_sena' || !st.sena_autocancel || a.source === 'importado') return false;
    let due = a.start_min - st.sena_autocancel_hours * 60;
    if (due <= (a.created_at || E.now())) { if (!st.sena_short_window_min) due = null; else due = (a.created_at || E.now()) + st.sena_short_window_min; } // reservó con menos de 48 h: sólo si se configuró un plazo corto
    // reserva hecha por la clienta (web o WhatsApp): la seña es obligatoria. A los 60 min sin pago, Alba le escribe para ayudarla a cerrar;
    // si en el tiempo de gracia tampoco paga ni manda comprobante, se libera el horario y le ofrece otros.
    if (['cliente', 'lia', 'whatsapp'].includes(a.booked_by) && st.sena_web_minutes) {
      const t0 = a.created_at || E.now(), rescue = t0 + st.sena_web_minutes;
      if (rescue < a.start_min) E.schedule({ kind: 'sena_rescate', key: `rescate:${id}:${a.start_min}`, client_id: a.client_id, appointment_id: id, due_at: rescue });
      due = Math.min(due ?? Infinity, rescue + (st.sena_grace_min || 0));
    }
    if (due == null) return false;
    if (due >= a.start_min) return false;
    return E.schedule({ kind: 'sena_vencida', key: `sena:${id}:${a.start_min}`, client_id: a.client_id, appointment_id: id, due_at: due });
  };
  E.bookMulti = ({ clientId, serviceIds, proId, start, duration = null, price = null, notes = '', by = 'staff', source = 'recepcion', force = false, quiet = false }) => {
    const { svcs, duration: d0, price: p0 } = E.comboOf(serviceIds); if (!svcs.length) return { ok: false, reason: 'NO_SERVICE' };
    if (!force && !E.prosFor(serviceIds).some(p => p.id === Number(proId))) return { ok: false, reason: 'PRO_CANT' };
    const pro = get('SELECT * FROM professionals WHERE id=?', [proId]);
    const dur = Number(duration) || (d0 + (pro.extra_min || 0)), date = absDate(start), now = E.now();
    if (!force) {
      if (start < now) return { ok: false, reason: 'PASADO' };
      if (!E.dayWindows(proId, date).some(w => start >= w[0] && start + dur <= w[1])) return { ok: false, reason: 'FUERA_DE_HORARIO' };
    }
    const list = price != null && price !== '' ? Number(price) : p0;
    const extrasSum = svcs.slice(1).reduce((t, s) => t + s.price, 0);
    const deposit = proDeposit(proId, clientId, list);
    const status = deposit > 0 ? 'pendiente_sena' : 'confirmado';
    try {
      const id = db.tx(() => {
        const id = run(`INSERT INTO appointments(client_id, pro_id, service_id, date, start_min, end_min, status, price, deposit_amount, source, team_notes, created_at, updated_at, booked_by, token)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [clientId, proId, svcs[0].id, date, start, start + dur, status, Math.max(0, list - extrasSum), deposit, source, notes, now, now, by, rnd()]).lastId;
        for (const s of svcs.slice(1)) run('INSERT INTO appointment_items(appointment_id, service_id, price, created_at) VALUES(?,?,?,?)', [id, s.id, s.price, now]);
        E.log(id, by === 'cliente' ? 'Clienta (autogestión)' : by.replace(/^staff:/, ''), 'Reservó', `${svcs.map(s => s.name).join(' + ')} · ${fmtDate(date)} ${absTime(start)}`);
        return id;
      });
      E.scheduleReminder(id); scheduleDeadline(id);
      if (!quiet) { E.queueEmail('turno_reservado', id); E.queueEmail('notifica_admin', id); E.scheduleEmailReminder(id); }
      return { ok: true, appointment: E.getAppt(id) };
    } catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
  };
  // "Repetir el turno cada…": verifica fechas sin reservar
  E.checkRepeat = ({ proId, start, duration, everyDays, count, excludeAppt = null }) => {
    const out = [];
    for (let i = 1; i <= count; i++) {
      const s = start + i * everyDays * DAY, d = absDate(s);
      const ok = E.dayWindows(proId, d).some(w => s >= w[0] && s + duration <= w[1]) && !get(`SELECT 1 FROM appointments WHERE pro_id=? AND status IN ${LIVE} AND deleted_at IS NULL AND start_min<? AND end_min>? AND id<>?`, [proId, s + duration, s, excludeAppt || 0]);
      out.push({ date: d, time: absTime(s), start: s, ok });
    }
    return out;
  };
  // reservas que hace la asistente por WhatsApp: mismo token, historial y vencimiento de seña
  const book1 = E.book;
  E.book = q => { const r = book1(q); if (r.ok) { const id = r.appointment.id;
    if (proDeposit(r.appointment.pro_id, q.clientId, 1e6) === 0) { run(`UPDATE appointments SET deposit_amount=0, status=CASE WHEN status='pendiente_sena' THEN 'confirmado' ELSE status END WHERE id=?`, [id]); r.appointment = E.getAppt(id); } run('UPDATE appointments SET token=COALESCE(token, ?), booked_by=COALESCE(booked_by, ?) WHERE id=?', [rnd(), q.source === 'recepcion' ? 'staff' : q.source || 'whatsapp', id]);
    E.log(id, q.source === 'recepcion' ? 'Recepción' : (S().assistant_name || 'Asistente') + ' (WhatsApp)', 'Reservó', `${r.appointment.service_name} · ${fmtDate(r.appointment.date)} ${r.appointment.time}`); scheduleDeadline(id); return { ...r, appointment: E.getAppt(id) }; } return r; };
  E.bookRepeat = (q) => {
    const first = E.bookMulti(q); if (!first.ok || !q.repeat) return first;
    const grp = 'R' + first.appointment.id; run('UPDATE appointments SET repeat_group=? WHERE id=?', [grp, first.appointment.id]);
    const res = [first];
    for (const r of E.checkRepeat({ proId: q.proId, start: q.start, duration: first.appointment.end_min - first.appointment.start_min, everyDays: q.repeat.everyDays, count: q.repeat.count })) {
      if (!r.ok) { res.push({ ok: false, date: r.date, reason: 'NO_DISPONIBLE' }); continue; }
      const b = E.bookMulti({ ...q, start: r.start, duration: first.appointment.end_min - first.appointment.start_min, quiet: true }); if (b.ok) run('UPDATE appointments SET repeat_group=? WHERE id=?', [grp, b.appointment.id]); res.push(b);
    }
    return { ok: true, appointment: first.appointment, series: res.map(r => ({ ok: r.ok, id: r.appointment?.id, date: r.appointment?.date || r.date, reason: r.reason })) };
  };
  E.apptServices = a => [{ service_id: a.service_id, name: a.service_name || E.getService(a.service_id)?.name, price: a.price }, ...E.apptMoney(a).items.map(i => ({ item_id: i.id, service_id: i.service_id, name: i.name, price: i.price }))];
  // Editar: agenda, fecha/hora, duración, servicios, precio, observaciones
  E.editAppt = ({ id, proId, start, duration, serviceIds = null, price = null, notes = null, by = 'staff', force = true }) => {
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    const pid = Number(proId || a.pro_id), st = start ?? a.start_min, dur = Number(duration) || (a.end_min - a.start_min);
    if (!force && !E.dayWindows(pid, absDate(st)).some(w => st >= w[0] && st + dur <= w[1])) return { ok: false, reason: 'FUERA_DE_HORARIO' };
    const moved = st !== a.start_min || pid !== a.pro_id;
    try {
      db.tx(() => {
        run('UPDATE appointments SET pro_id=?, start_min=?, end_min=?, date=?, updated_at=?, reschedules=reschedules+? WHERE id=?', [pid, st, st + dur, absDate(st), E.now(), moved ? 1 : 0, id]);
        if (serviceIds && serviceIds.length) {
          const svcs = serviceIds.map(x => E.getService(x));
          run('DELETE FROM appointment_items WHERE appointment_id=?', [id]);
          for (const s of svcs.slice(1)) run('INSERT INTO appointment_items(appointment_id, service_id, price, created_at) VALUES(?,?,?,?)', [id, s.id, s.price, E.now()]);
          const list = price != null && price !== '' ? Number(price) : svcs.reduce((t, s) => t + s.price, 0);
          run('UPDATE appointments SET service_id=?, price=? WHERE id=?', [svcs[0].id, Math.max(0, list - svcs.slice(1).reduce((t, s) => t + s.price, 0)), id]);
        } else if (price != null && price !== '') { const m = E.apptMoney({ id, price: 0 }); run('UPDATE appointments SET price=? WHERE id=?', [Math.max(0, Number(price) - m.list_total), id]); }
        if (notes != null) run('UPDATE appointments SET team_notes=? WHERE id=?', [notes, id]);
        E.log(id, by, moved ? 'Reprogramó' : 'Editó', moved ? `de ${fmtDate(a.date)} ${a.time} (${a.pro_name}) a ${fmtDate(absDate(st))} ${absTime(st)}` : '');
      });
    } catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
    if (moved) { E.scheduleReminder(id); scheduleDeadline(id); E.queueEmail('turno_reprogramado', id); E.scheduleEmailReminder(id); }
    return { ok: true, appointment: E.getAppt(id) };
  };
  // Cancelar = eliminar (libera el horario y va a "Turnos eliminados")
  E.cancelAppt = ({ id, by = 'staff', reason = '' }) => {
    const a = E.getAppt(id); if (!a || a.deleted_at) return { ok: false, reason: 'NO_EXISTE' };
    run('UPDATE appointments SET status=?, deleted_at=?, deleted_by=?, delete_reason=?, updated_at=? WHERE id=?', ['cancelado', E.now(), by, reason, E.now(), id]);
    run(`UPDATE jobs SET status='cancelado', result='turno cancelado', done_at=? WHERE appointment_id=? AND status='programado'`, [E.now(), id]);
    E.log(id, by, 'Canceló', reason); E.queueEmail('turno_cancelado', id);
    return { ok: true };
  };
  E.restoreAppt = ({ id, by = 'staff' }) => {
    try { run(`UPDATE appointments SET deleted_at=NULL, deleted_by=NULL, delete_reason=NULL, status=CASE WHEN deposit_paid=1 OR deposit_amount=0 THEN 'confirmado' ELSE 'pendiente_sena' END WHERE id=?`, [id]); }
    catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
    E.log(id, by, 'Restauró'); return { ok: true };
  };
  E.deletedAppts = ({ from, to, dni = '' }) => all(`SELECT a.*, c.first_name, c.last_name, c.dni FROM appointments a JOIN clients c ON c.id=a.client_id
      WHERE a.deleted_at IS NOT NULL AND a.date>=? AND a.date<=? ${dni ? 'AND c.dni LIKE ?' : ''} ORDER BY a.deleted_at DESC`, dni ? [from, to, '%' + dni + '%'] : [from, to])
    .map(a => ({ ...a, time: absTime(a.start_min), name: [a.first_name, a.last_name].filter(Boolean).join(' '), ...E.apptMoney(a), deleted_on: absDate(a.deleted_at) + ' ' + absTime(a.deleted_at) }));
  const setStatus1 = E.setStatus;
  E.setStatus = (id, status, notes, by = 'staff') => { const a = E.getAppt(id); const r = setStatus1(id, status, notes); if (r.ok && a && a.status !== status) E.log(id, by, 'Asistencia', `${(S().estados[a.status] || {}).title || a.status} → ${(S().estados[status] || {}).title || status}`); return r; };

  // Ficha completa del turno
  E.apptFull = id => {
    const a = E.getAppt(id); if (!a) return null;
    const c = get('SELECT id, first_name, last_name, dni, phone, email, phone_valid FROM clients WHERE id=?', [a.client_id]);
    const pays = all(`SELECT p.*, f.id AS file FROM payments p LEFT JOIN files f ON f.id=p.receipt_id WHERE p.appointment_id=? ORDER BY p.created_at`, [id])
      .map(p => ({ ...p, date: absDate(p.created_at), time: absTime(p.created_at), account_name: E.accountName(p.method) }));
    const log = all('SELECT * FROM appt_log WHERE appointment_id=? ORDER BY at', [id]).map(l => ({ ...l, date: absDate(l.at), time: absTime(l.at) }));
    const receipts = all('SELECT id, name, mime, created_at FROM files WHERE appointment_id=? ORDER BY id', [id]);
    return { ...a, client: { ...c, name: [c.first_name, c.last_name].filter(Boolean).join(' ') }, services: E.apptServices(a), payments: pays, log, receipts, notes: E.listNotes(a.client_id).slice(0, 10),
      booked_label: bookedLabel(a, S()),
      created_label: a.created_at ? fmtDate(absDate(a.created_at)) + ' ' + absTime(a.created_at) : '', duration: a.end_min - a.start_min };
  };

  // ---------------- cobros, comprobantes y cuentas ----------------
  E.listAccounts = () => all('SELECT * FROM accounts ORDER BY code, name');
  E.saveAccount = a => { run('INSERT INTO accounts(key, name, code, active) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET name=excluded.name, code=excluded.code, active=excluded.active', [a.key || norm(a.name).replace(/[^a-z0-9]+/g, '_'), a.name, a.code ?? 9, a.active ?? 1]); return E.listAccounts(); };
  E.accountName = k => (get('SELECT name FROM accounts WHERE key=?', [k]) || {}).name || (k === 'tarjeta' ? 'Tarjeta' : k);
  E.saveFile = ({ kind = 'comprobante', dataUrl, name = '', appointment_id = null }) => {
    const m = /^data:([^;]+);base64,/.exec(dataUrl || ''); if (!m) return null;
    if (dataUrl.length > 7_000_000) throw new Error('El archivo es muy grande (máximo 5 MB).');
    return run('INSERT INTO files(kind, mime, name, data, appointment_id, created_at) VALUES(?,?,?,?,?,?)', [kind, m[1], name, dataUrl, appointment_id, E.now()]).lastId;
  };
  E.getFile = id => get('SELECT * FROM files WHERE id=?', [id]);
  // Cobro de un turno (seña o saldo) con cuenta, operador y comprobante opcional
  E.addCobro = ({ appointment_id, amount, account = 'efectivo', kind = null, by = 'staff', note = '', receipt = null, tip = 0 }) => db.tx(() => {
    const a = E.getAppt(appointment_id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    const fid = receipt ? E.saveFile({ dataUrl: receipt, appointment_id, name: 'comprobante' }) : null;
    const k = kind || (a.paid === 0 && a.status === 'pendiente_sena' ? 'sena' : 'saldo');
    const pid = E.addPayment({ appointment_id, client_id: a.client_id, pro_id: a.pro_id, kind: k, method: account, amount, note });
    run('UPDATE payments SET operator=?, receipt_id=? WHERE id=?', [by, fid, pid]);
    if (Number(tip) > 0) { const t = E.addPayment({ appointment_id, client_id: a.client_id, pro_id: a.pro_id, kind: 'propina', method: account, amount: tip }); run('UPDATE payments SET operator=? WHERE id=?', [by, t]); }
    if (a.status === 'pendiente_sena' && a.paid + Number(amount) >= a.deposit_amount) run(`UPDATE appointments SET status='confirmado', deposit_paid=1, deposit_paid_at=?, deposit_method=?, receipt_pending=0 WHERE id=?`, [E.now(), account, appointment_id]);
    E.log(appointment_id, by, 'Cobro', `${k === 'sena' ? 'Seña' : 'Saldo'} ${money(amount)} · ${E.accountName(account)}`);
    return { ok: true, appointment: E.getAppt(appointment_id) };
  });
  E.deletePayment = ({ id, by = 'staff' }) => {
    const p = get('SELECT * FROM payments WHERE id=?', [id]); if (!p) return { ok: false };
    run('DELETE FROM payments WHERE id=?', [id]);
    if (p.appointment_id) { E.log(p.appointment_id, by, 'Borró cobro', `${money(p.amount)} · ${E.accountName(p.method)}`);
      if (p.kind === 'sena') { const a = E.getAppt(p.appointment_id); if (a && a.status === 'confirmado' && a.paid < a.deposit_amount) run(`UPDATE appointments SET status='pendiente_sena', deposit_paid=0 WHERE id=?`, [a.id]); } }
    return { ok: true };
  };
  E.attachReceipt = ({ appointment_id, dataUrl, by = 'cliente' }) => {
    const fid = E.saveFile({ dataUrl, appointment_id, name: 'comprobante de seña' }); if (!fid) return { ok: false, reason: 'ARCHIVO_INVALIDO' };
    run('UPDATE appointments SET receipt_pending=1 WHERE id=?', [appointment_id]);
    E.log(appointment_id, by === 'cliente' ? 'Clienta (autogestión)' : by, 'Subió comprobante'); return { ok: true, file: fid };
  };
  E.pendingReceipts = () => all(`SELECT a.id FROM appointments a WHERE a.receipt_pending=1 AND a.deleted_at IS NULL ORDER BY a.start_min`).map(r => {
    const a = E.getAppt(r.id); const f = get('SELECT id FROM files WHERE appointment_id=? ORDER BY id DESC LIMIT 1', [r.id]); return { ...a, file: f?.id }; });
  E.acceptReceipt = ({ id, by = 'staff', account = 'transferencia' }) => {
    const a = E.getAppt(id); const f = get('SELECT id FROM files WHERE appointment_id=? ORDER BY id DESC LIMIT 1', [id]);
    const r = E.registerDeposit({ id, amount: a.deposit_amount, method: account, notify: true });
    const p = get(`SELECT id FROM payments WHERE appointment_id=? AND kind='sena' ORDER BY id DESC LIMIT 1`, [id]); if (p) run('UPDATE payments SET operator=?, receipt_id=? WHERE id=?', [by, f?.id || null, p.id]);
    run('UPDATE appointments SET receipt_pending=0 WHERE id=?', [id]); E.log(id, by, 'Acreditó seña', `${money(a.deposit_amount)} con comprobante`); return r;
  };
  E.rejectReceipt = ({ id, by = 'staff', reason = '' }) => { run('UPDATE appointments SET receipt_pending=0 WHERE id=?', [id]); E.log(id, by, 'Rechazó comprobante', reason); return { ok: true }; };

  // ---------------- últimas reservas (Home) ----------------
  E.latestBookings = ({ limit = 20, offset = 0, proIds = null, paidOnly = false } = {}) => all(`SELECT a.id FROM appointments a WHERE a.deleted_at IS NULL ${paidOnly ? `AND NOT (a.status='pendiente_sena' AND a.start_min > ${Number(E.now())})` : ''} ${proIds ? `AND a.pro_id IN (${proIds.map(Number).join(',') || 0})` : ''} ORDER BY COALESCE(a.created_at, 0) DESC, a.id DESC LIMIT ? OFFSET ?`, [limit, offset])
    .map(r => { const a = E.getAppt(r.id); return { ...a, services: E.apptServices(a), ago_min: a.created_at ? E.now() - a.created_at : null, duration: a.end_min - a.start_min }; });
  // Reservas sin seña: no son turnos dados todavía. Quedan "en espera" con el horario guardado hasta que paguen o se libere solo.
  E.waitingDeposits = ({ proIds = null } = {}) => all(`SELECT a.id FROM appointments a WHERE a.deleted_at IS NULL AND a.status='pendiente_sena' AND a.start_min > ? ${proIds ? `AND a.pro_id IN (${proIds.map(Number).join(',') || 0})` : ''} ORDER BY a.created_at DESC, a.id DESC`, [E.now()])
    .map(r => { const a = E.getAppt(r.id); const j = k => get(`SELECT due_at, status FROM jobs WHERE appointment_id=? AND kind=? ORDER BY id DESC LIMIT 1`, [a.id, k]);
      const rel = j('sena_vencida'), res = j('sena_rescate');
      return { ...a, services: E.apptServices(a), ago_min: a.created_at ? E.now() - a.created_at : null, duration: a.end_min - a.start_min,
        release_at: rel && rel.status === 'programado' ? rel.due_at : null, rescue_at: res ? res.due_at : null, rescue_done: !!res && res.status !== 'programado' }; });
  // Sumar un servicio con su precio (o un extra suelto con precio a mano)
  E.addItemPrice = ({ apptId, serviceId, price = null, by = 'staff' }) => {
    const s = E.getService(serviceId); run('INSERT INTO appointment_items(appointment_id, service_id, price, created_at) VALUES(?,?,?,?)', [apptId, serviceId, price != null && price !== '' ? Number(price) : s.price, E.now()]);
    E.log(apptId, by, 'Agregó servicio', `${s.name} ${money(price ?? s.price)}`); return E.getAppt(apptId);
  };

  // ---------------- señas vencidas y confirmación de asistencia ----------------
  E.jobHandlers = E.jobHandlers || {};
  // Mensajes automáticos de seña: sólo a quien le escribió al WhatsApp del estudio en las últimas 24 h (gratis y con contexto).
  // A quien reservó por la web y nunca escribió, no se le manda nada. Uno por clienta cada 3 h.
  const waTalking = convId => !!get(`SELECT 1 FROM messages WHERE conversation_id=? AND direction='in' AND created_at>=? LIMIT 1`, [convId, E.now() - 24 * 60]);
  const AUTO_LIKE = { eveil_turno_liberado: '%liberar el horario%', eveil_sena_pendiente: '%no nos llegó la seña%' };
  const recentAuto = (convId, tpl) => !!get(`SELECT 1 FROM messages WHERE conversation_id=? AND direction='out' AND (template=? OR body LIKE ?) AND created_at>=? LIMIT 1`, [convId, tpl, AUTO_LIKE[tpl], E.now() - 180]);
  // Si alguien del equipo está hablando con la clienta (escribió a mano en las últimas 12 h) o el chat está pausado, los automáticos no se meten
  const teamTalking = convId => { const c = get('SELECT paused FROM conversations WHERE id=?', [convId]); if (c && c.paused) return true;
    return !!get(`SELECT 1 FROM messages WHERE conversation_id=? AND direction='out' AND author NOT IN ('lia','auto') AND created_at>=? LIMIT 1`, [convId, E.now() - 12 * 60]); };
  E.extraHandlers = {
    sena_vencida(j) {
      const a = E.getAppt(j.appointment_id); if (!a || a.deleted_at) return ['omitido', 'el turno ya no existe'];
      if (a.status !== 'pendiente_sena') return ['omitido', 'la seña ya está'];
      if (a.receipt_pending) return ['omitido', 'hay un comprobante por verificar'];
      { const cv = E.convForClient(a.client_id); if (teamTalking(cv.id)) { E.setAttention && E.setAttention(cv.id, `⏳ ${a.first_name || 'La clienta'} tiene un turno sin seña (${fmtDate(a.date)} ${a.time}): lo maneja el equipo`); return ['omitido', 'el equipo está hablando con la clienta: no se libera solo']; } }
      E.cancelAppt({ id: a.id, by: 'Sistema', reason: 'Seña no abonada a tiempo' });
      const conv = E.convForClient(a.client_id); const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]);
      if (!c.followup_optin || c.phone_valid === 0) return ['omitido', 'turno liberado (sin mensaje: no acepta o sin WhatsApp)'];
      if (!waTalking(conv.id)) return ['omitido', 'turno liberado (sin mensaje: no escribió por WhatsApp)'];
      if (recentAuto(conv.id, 'eveil_turno_liberado')) return ['omitido', 'turno liberado (ya se le avisó de otro)'];
      // le ofrece otros horarios reales: si contesta "la primera", Alba lo reserva
      const off = E.offerSlots({ serviceId: a.service_id, clientId: a.client_id, proId: a.pro_id });
      const alt = off.slots.length ? E.slotsText(off.slots) : null;
      E.saveState(conv.id, { ...conv.state, serviceId: a.service_id, proId: a.pro_id, offered: off.slots, origin: 'sena_liberada' });
      const text = `${a.first_name ? a.first_name + ', ' : ''}como no nos llegó la seña tuvimos que liberar el horario de ${lc(a.service_name)} del ${fmtDate(a.date)} a las ${a.time}. ` + (alt ? `Si lo querés igual, tengo ${alt}. ¿Te guardo alguno?` : '¿Querés que te busque otro día?');
      E.sendToConv(conv.id, { author: 'auto', text, template: 'eveil_turno_liberado', params: [a.first_name || '', lc(a.service_name), `${fmtDate(a.date)} ${a.time}`, alt || 'otro día'], jobId: j.id });
      return ['enviado', 'turno liberado y se ofrecieron otros horarios'];
    },
    email_reminder(j) { const a = E.getAppt(j.appointment_id); if (!a || a.deleted_at || !['pendiente_sena', 'confirmado'].includes(a.status)) return ['omitido', 'turno inactivo'];
      if (!j.dedupe_key.endsWith(':' + a.start_min)) return ['omitido', 'turno movido']; E.queueEmail('recordatorio', a.id); return ['enviado', 'email']; },
  };
  E.extraHandlers.sena_rescate = j => {
    const a = E.getAppt(j.appointment_id); const st = S();
    if (!a || a.deleted_at || a.status !== 'pendiente_sena') return ['omitido', 'ya pagó o ya no existe'];
    if (a.receipt_pending) return ['omitido', 'mandó comprobante'];
    if (!j.dedupe_key.endsWith(':' + a.start_min)) return ['omitido', 'el turno cambió'];
    const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]); if (c.phone_valid === 0) return ['omitido', 'sin WhatsApp válido'];
    const conv = E.convForClient(c.id); const link = `${st.public_url}/turno/${a.token}`, when = humanSlot(a.start_min, E.now());
    if (!waTalking(conv.id)) return ['omitido', 'no escribió por WhatsApp: no se le manda'];
    if (teamTalking(conv.id)) return ['omitido', 'el equipo está hablando con la clienta'];
    if (recentAuto(conv.id, 'eveil_sena_pendiente')) return ['omitido', 'ya se le recordó otra seña'];
    const name = 'Te escribimos de Éveil. ';
    const text = `Hola${c.first_name ? ', ' + c.first_name : ''}. ${name}Vi que reservaste ${lc(a.service_name)} ${when} con ${a.pro_name}, pero todavía no nos llegó la seña de ${money(a.deposit_amount - a.paid)}. Te guardo el lugar un rato más.\nPodés pagarla acá: ${link}${st.mp_enabled ? ' (Mercado Pago, con cualquier tarjeta)' : ''}\nO transferir al alias *${st.bank_alias}* (a nombre de ${st.bank_holder}) y mandarme el comprobante por acá.\n¿Te quedó alguna duda o preferís otro horario?`;
    E.saveState(conv.id, { ...conv.state, origin: 'sena_rescate', rescueAppt: a.id, serviceId: a.service_id });
    E.markIntent(conv.id);
    const r = E.sendToConv(conv.id, { author: 'auto', text, template: 'eveil_sena_pendiente', params: [c.first_name || '', lc(a.service_name) + ' ' + when, money(a.deposit_amount - a.paid), link], jobId: j.id });
    return [r.ok ? 'enviado' : 'omitido', r.ok ? 'recordatorio de seña' : r.reason];
  };
  E.scheduleEmailReminder = id => { const a = get('SELECT * FROM appointments WHERE id=?', [id]); if (!a) return; const due = toAbs(addDays(a.date, -1), S().reminder_hour || '11:00'); if (due > E.now()) E.schedule({ kind: 'email_reminder', key: `emailrem:${id}:${a.start_min}`, client_id: a.client_id, appointment_id: id, due_at: due }); };
  E.byToken = token => { const r = token && get('SELECT id FROM appointments WHERE token=?', [String(token)]); return r ? E.getAppt(r.id) : null; };
  E.confirmAttendance = ({ token, answer = 'si' }) => {
    const a = E.byToken(token); if (!a || a.deleted_at) return { ok: false, reason: 'NO_EXISTE' };
    if (a.start_min - E.now() < S().confirm_link_until_min) return { ok: false, reason: 'VENCIDO', appointment: a };
    if (answer === 'no') { E.setStatus(a.id, 'cancelado', null, 'Clienta (link)'); return { ok: true, status: 'cancelado' }; }
    run('UPDATE appointments SET attendance_confirmed_at=? WHERE id=?', [E.now(), a.id]);
    if (a.status === 'pendiente_sena' && (a.deposit_paid || !a.deposit_amount)) run(`UPDATE appointments SET status='confirmado' WHERE id=?`, [a.id]);
    E.log(a.id, 'Clienta (link)', 'Confirmó asistencia'); return { ok: true, status: 'confirmado', appointment: E.getAppt(a.id) };
  };

  // ---------------- mensajes con variables, emails ----------------
  E.msgVars = apptId => {
    const a = E.getAppt(apptId); const st = S(); if (!a) return {};
    const diff = dayNum(a.date) - dayNum(absDate(E.now()));
    const svcs = E.apptServices(a).map(s => s.name).join(' + ');
    return { '{$MARCA}': st.studio_name, '{$SUCURSAL}': st.branch, '{$CLIENTE_NOMBRE}': a.first_name || '', '{$TURNO_FECHA}': fmtDate(a.date),
      '{$TURNO_FECHA_DENTRO_DE}': diff === 0 ? 'hoy' : diff === 1 ? 'mañana' : `dentro de ${diff} días`, '{$TURNO_DIA}': longDay(a.date), '{$TURNO_HORA}': a.time,
      '{$TURNO_DIRECCION}': st.address_full, '{$TURNO_MAPA}': st.map_url, '{$TURNO_ZOOM}': '', '{$AGENDA}': a.pro_name, '{$SERVICIOS}': svcs,
      '{$URL_WEB}': st.public_url, '{$URL_CONFIRMA_ASIST}': `${st.public_url}/c/${a.token || ''}`, '{$INDICACIONES}': E.apptPrep ? E.apptPrep(a) : '', '{$DESCUENTO_EFECTIVO}': st.cash_discount + '%' };
  };
  E.renderMsg = (key, apptId, override = null) => {
    const m = override || S().messages[key]; if (!m) return { subject: '', text: '' };
    const v = E.msgVars(apptId); const rep = t => String(t || '').replace(/\{\$[A-Z_]+\}/g, k => v[k] ?? k).replace(/\n{2,}/g, '\n');
    return { subject: rep(m.subject), text: rep(m.text) };
  };
  E.previewMsg = (key, text) => { const a = get(`SELECT id FROM appointments WHERE deleted_at IS NULL ORDER BY start_min DESC LIMIT 1`); return a ? E.renderMsg(key, a.id, { ...S().messages[key], text }) : { text }; };
  E.saveMessage = (key, m) => { const all2 = S().messages; all2[key] = { ...all2[key], ...m }; E.setSetting('messages', all2); return all2[key]; };
  E.restoreMessage = key => { const all2 = S().messages; all2[key] = { ...MESSAGES[key] }; E.setSetting('messages', all2); return all2[key]; };
  E.queueEmail = (key, apptId) => {
    const st = S(); const m = st.messages[key]; if (!m || !m.active || m.channel !== 'email') return false;
    const a = get('SELECT a.*, c.email FROM appointments a JOIN clients c ON c.id=a.client_id WHERE a.id=?', [apptId]); if (!a || a.source === 'importado') return false;
    const to = key === 'notifica_admin' ? st.admin_email : a.email; if (!to || !/@/.test(to)) return false;
    const r = E.renderMsg(key, apptId);
    run('INSERT INTO emails(kind, to_addr, subject, body, status, appointment_id, created_at) VALUES(?,?,?,?,?,?,?)', [key, to, r.subject, r.text, st.email_live ? 'pendiente' : 'sin_configurar', apptId, E.now()]);
    return true;
  };
  E.pendingEmails = () => all(`SELECT * FROM emails WHERE status='pendiente' ORDER BY id LIMIT 20`);
  E.emailDone = (id, ok, err) => run('UPDATE emails SET status=?, error=?, sent_at=? WHERE id=?', [ok ? 'enviado' : 'error', err || null, E.now(), id]);
  E.listEmails = (limit = 50) => all('SELECT * FROM emails ORDER BY id DESC LIMIT ?', [limit]);
  // Recordatorio manual por WhatsApp: arma el texto y el link (se manda desde el celular del estudio)
  E.manualReminder = (apptId, by = 'staff') => {
    const a = E.getAppt(apptId); const r = E.renderMsg('recordatorio_manual', apptId); run('UPDATE appointments SET reminded_at=? WHERE id=?', [E.now(), apptId]);
    E.log(apptId, by, 'Recordatorio WhatsApp'); return { text: r.text, phone: a.phone, url: `https://wa.me/${a.phone}?text=${encodeURIComponent(r.text)}` };
  };

  // ---------------- gastos ----------------
  E.listExpenseCats = () => all('SELECT * FROM expense_cats WHERE active=1 ORDER BY name');
  E.saveExpenseCat = c => { if (c.id) run('UPDATE expense_cats SET name=?, active=? WHERE id=?', [c.name, c.active ?? 1, c.id]); else run('INSERT OR IGNORE INTO expense_cats(name) VALUES(?)', [c.name]); return E.listExpenseCats(); };
  E.listExpenses = ({ from, to }) => all(`SELECT e.*, c.name AS cat, p.name AS pro_name FROM expenses e LEFT JOIN expense_cats c ON c.id=e.cat_id LEFT JOIN professionals p ON p.id=e.pro_id WHERE e.day>=? AND e.day<=? ORDER BY e.day DESC, e.id DESC`, [from, to])
    .map(e => ({ ...e, account_name: E.accountName(e.account) }));
  E.saveExpense = (x, by = 'staff') => {
    const v = [x.day || absDate(E.now()), x.cat_id || null, x.account || 'efectivo', Math.round(Number(x.amount) || 0), x.note || '', x.pro_id || null];
    if (x.id) run('UPDATE expenses SET day=?, cat_id=?, account=?, amount=?, note=?, pro_id=? WHERE id=?', [...v, x.id]);
    else run('INSERT INTO expenses(day, cat_id, account, amount, note, pro_id, operator, created_at) VALUES(?,?,?,?,?,?,?,?)', [...v, by, E.now()]);
    return { ok: true };
  };
  E.deleteExpense = id => { run('DELETE FROM expenses WHERE id=?', [id]); return { ok: true }; };

  // ---------------- caja diaria con arqueos ----------------
  const cashIn = (fromAbs, toAbs2) => get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE method='efectivo' AND created_at>=? AND created_at<?`, [fromAbs, toAbs2]).n
    - get(`SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE account='efectivo' AND created_at>=? AND created_at<?`, [fromAbs, toAbs2]).n;
  E.cashState = () => {
    const open = get('SELECT * FROM cash_sessions WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1');
    const last = get('SELECT * FROM cash_sessions WHERE closed_at IS NOT NULL ORDER BY id DESC LIMIT 1');
    const cur = open ? open.opening + cashIn(open.opened_at, E.now() + 1) : null;
    return { status: open ? 'ABIERTA' : 'CERRADA', session: open, current: cur, suggested_opening: last ? (last.counted ?? last.expected) : 0,
      opened_label: open ? `${fmtDate(absDate(open.opened_at))} ${absTime(open.opened_at)}` : null };
  };
  E.openCash = ({ opening = null, by = 'staff' } = {}) => {
    if (get('SELECT 1 FROM cash_sessions WHERE closed_at IS NULL')) return { ok: false, reason: 'YA_ABIERTA' };
    const op = opening == null ? E.cashState().suggested_opening : Number(opening);
    run('INSERT INTO cash_sessions(day, opened_at, opening, operator) VALUES(?,?,?,?)', [absDate(E.now()), E.now(), op, by]); return { ok: true, state: E.cashState() };
  };
  E.closeCash = ({ counted = null, note = '', by = 'staff', auto = false } = {}) => {
    const o = get('SELECT * FROM cash_sessions WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1'); if (!o) return { ok: false, reason: 'NO_HAY_CAJA_ABIERTA' };
    const end = auto ? toAbs(o.day, '23:59') + 1 : E.now() + 1;
    const exp = o.opening + cashIn(o.opened_at, end), cnt = counted == null || counted === '' ? exp : Number(counted);
    run('UPDATE cash_sessions SET closed_at=?, expected=?, counted=?, diff=?, note=?, operator=COALESCE(operator,?), auto=? WHERE id=?', [end - 1, exp, cnt, cnt - exp, note, by, auto ? 1 : 0, o.id]);
    return { ok: true, expected: exp, counted: cnt, diff: cnt - exp };
  };
  // se abre sola al primer cobro en efectivo del día y se cierra sola al terminar el día (sin arqueo manual queda "cierre automático")
  E.autoCash = () => {
    const o = get('SELECT * FROM cash_sessions WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1'); const today = absDate(E.now());
    if (o && o.day < today) E.closeCash({ auto: true, note: 'Cierre automático', by: 'Sistema' });
    if (!get('SELECT 1 FROM cash_sessions WHERE closed_at IS NULL') && get(`SELECT 1 FROM payments WHERE method='efectivo' AND day=? LIMIT 1`, [today]) && !get('SELECT 1 FROM cash_sessions WHERE day=?', [today]))
      E.openCash({ by: 'Sistema' });
    return E.cashState();
  };
  E.cashManual = ({ kind, amount, note = '', by = 'staff' }) => { // ajuste manual (suma o resta) o retiro de efectivo
    const amt = kind === 'retiro' ? -Math.abs(Number(amount)) : Number(amount);
    const id = E.addPayment({ kind: kind === 'retiro' ? 'retiro' : 'ajuste', method: 'efectivo', amount: amt, note }); run('UPDATE payments SET operator=? WHERE id=?', [by, id]); return { ok: true };
  };
  E.cashHistory = (limit = 60) => all('SELECT * FROM cash_sessions ORDER BY id DESC LIMIT ?', [limit]).map(s => ({ ...s, opened: `${fmtDate(absDate(s.opened_at))} ${absTime(s.opened_at)}`, closed: s.closed_at ? `${fmtDate(absDate(s.closed_at))} ${absTime(s.closed_at)}` : '' }));

  // ---------------- movimientos (caja detalle y cobranzas) ----------------
  const KIND_LABEL = { sena: 'Cobranza Turno', saldo: 'Cobranza Turno', propina: 'Propina', venta: 'Cobranza Venta', retiro: 'Retiro de efectivo', ajuste: 'Ajuste manual', gasto: 'Gasto' };
  E.movements = ({ from, to, account = '', proId = '' }) => {
    const pays = all(`SELECT p.*, c.first_name, c.last_name, c.dni, pr.name AS pro_name FROM payments p LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN professionals pr ON pr.id=p.pro_id WHERE p.day>=? AND p.day<=?`, [from, to])
      .map(p => ({ id: 'p' + p.id, pay_id: p.id, at: p.created_at, type: KIND_LABEL[p.kind] || p.kind, kind: p.kind,
        concept: p.appointment_id ? `${p.kind === 'sena' ? 'Seña' : p.kind === 'propina' ? 'Propina' : 'Cobro'} Turno #${p.appointment_id}${p.dni ? ' – ' + p.dni : ''}` : p.order_id ? `Venta #${p.order_id}` : (p.note || KIND_LABEL[p.kind]),
        operator: p.operator || '', client: [p.first_name, p.last_name].filter(Boolean).join(' '), account: p.method, account_name: E.accountName(p.method), amount: p.amount, pro_id: p.pro_id, pro_name: p.pro_name || '', appointment_id: p.appointment_id }));
    const exps = E.listExpenses({ from, to }).map(e => ({ id: 'e' + e.id, exp_id: e.id, at: e.created_at || toAbs(e.day, '12:00'), type: 'Gasto', kind: 'gasto', concept: `${e.cat || 'Gasto'}${e.note ? ' – ' + e.note : ''}`, operator: e.operator || '', client: '',
      account: e.account, account_name: e.account_name, amount: -e.amount, pro_id: e.pro_id, pro_name: e.pro_name || '' }));
    let rows = [...pays, ...exps].filter(r => (!account || r.account === account) && (!proId || r.pro_id === Number(proId))).sort((a, b) => a.at - b.at);
    let bal = 0; rows = rows.map(r => ({ ...r, date: fmtDate(absDate(r.at)), time: absTime(r.at), balance: (bal += r.amount) }));
    const byAcc = {}; for (const r of rows) { const o = byAcc[r.account] || (byAcc[r.account] = { account: r.account, name: r.account_name, ingresos: 0, egresos: 0 }); if (r.amount >= 0) o.ingresos += r.amount; else o.egresos -= r.amount; }
    const accounts = Object.values(byAcc).map(o => ({ ...o, saldo: o.ingresos - o.egresos }));
    return { rows, accounts, totals: { ingresos: accounts.reduce((t, a) => t + a.ingresos, 0), egresos: accounts.reduce((t, a) => t + a.egresos, 0), saldo: accounts.reduce((t, a) => t + a.saldo, 0) } };
  };

  // ---------------- artículos y ventas ----------------
  E.saveProductFull = p => {
    if (p.id) { run('UPDATE products SET name=?, price=?, stock=?, active=?, image=COALESCE(?, image), code=COALESCE(?, code) WHERE id=?', [p.name, p.price, p.stock, p.active ?? 1, p.image || null, p.code || null, p.id]); if ('online' in p) run('UPDATE products SET online=?, description=? WHERE id=?', [p.online ? 1 : 0, p.description || '', p.id]); }
    else { const id = run('INSERT INTO products(name, price, stock, active, image) VALUES(?,?,?,?,?)', [p.name, p.price, p.stock || 0, 1, p.image || null]).lastId; run(`UPDATE products SET code=? WHERE id=?`, [p.code || 'ART-' + String(id).padStart(4, '0'), id]); }
    return E.listProducts();
  };
  E.bulkProductPrice = ({ ids, pct, mode = 'aumento', round = 100 }) => { const k = mode === 'descuento' ? 1 - pct / 100 : 1 + pct / 100;
    db.tx(() => ids.forEach(id => { const p = get('SELECT price FROM products WHERE id=?', [id]); if (p) run('UPDATE products SET price=? WHERE id=?', [Math.round(p.price * k / round) * round, id]); })); return E.listProducts(); };
  E.createOrder = ({ clientId = null, sellerProId = null, items, payments = [], note = '', by = 'staff' }) => db.tx(() => {
    for (const it of items) { const p = get('SELECT * FROM products WHERE id=?', [it.productId]); if (!p) return { ok: false, reason: 'NO_EXISTE' }; if (p.stock < it.qty) return { ok: false, reason: 'SIN_STOCK', product: p.name }; }
    const total = items.reduce((t, it) => t + Math.round(Number(it.price ?? get('SELECT price FROM products WHERE id=?', [it.productId]).price)) * it.qty, 0);
    const oid = run('INSERT INTO orders(day, client_id, seller_pro_id, total, note, operator, created_at) VALUES(?,?,?,?,?,?,?)', [absDate(E.now()), clientId, sellerProId, total, note, by, E.now()]).lastId;
    for (const it of items) { const p = get('SELECT * FROM products WHERE id=?', [it.productId]); const price = Math.round(Number(it.price ?? p.price));
      run('UPDATE products SET stock=stock-? WHERE id=?', [it.qty, p.id]);
      run('INSERT INTO sales(product_id, qty, unit_price, client_id, pro_id, method, day, created_at, order_id) VALUES(?,?,?,?,?,?,?,?,?)', [p.id, it.qty, price, clientId, sellerProId, payments[0]?.account || null, absDate(E.now()), E.now(), oid]); }
    for (const pay of payments.filter(x => Number(x.amount) > 0)) { const id = E.addPayment({ client_id: clientId, pro_id: sellerProId, kind: 'venta', method: pay.account, amount: pay.amount, note: `Venta #${oid}` }); run('UPDATE payments SET order_id=?, operator=? WHERE id=?', [oid, by, id]); }
    return { ok: true, order: E.getOrder(oid) };
  });
  E.payOrder = ({ id, account, amount, by = 'staff' }) => { const o = E.getOrder(id); const pid = E.addPayment({ client_id: o.client_id, pro_id: o.seller_pro_id, kind: 'venta', method: account, amount, note: `Venta #${id}` }); run('UPDATE payments SET order_id=?, operator=? WHERE id=?', [id, by, pid]); return E.getOrder(id); };
  E.deleteOrder = ({ id }) => db.tx(() => { for (const s of all('SELECT * FROM sales WHERE order_id=?', [id])) run('UPDATE products SET stock=stock+? WHERE id=?', [s.qty, s.product_id]);
    run('DELETE FROM sales WHERE order_id=?', [id]); run('DELETE FROM payments WHERE order_id=?', [id]); run('UPDATE orders SET deleted_at=? WHERE id=?', [E.now(), id]); return { ok: true }; });
  E.getOrder = id => { const o = get(`SELECT o.*, c.first_name, c.last_name, p.name AS seller FROM orders o LEFT JOIN clients c ON c.id=o.client_id LEFT JOIN professionals p ON p.id=o.seller_pro_id WHERE o.id=?`, [id]); if (!o) return null;
    const paid = get('SELECT COALESCE(SUM(amount),0) n FROM payments WHERE order_id=?', [id]).n;
    return { ...o, client: [o.first_name, o.last_name].filter(Boolean).join(' '), items: all('SELECT s.*, p.name, p.code FROM sales s JOIN products p ON p.id=s.product_id WHERE order_id=?', [id]), paid, balance: o.total - paid,
      status: paid >= o.total ? 'Pagada' : paid > 0 ? 'Pago parcial' : 'Pendiente de pago', date: fmtDate(o.day) }; };
  E.listOrders = ({ from, to }) => all('SELECT id FROM orders WHERE deleted_at IS NULL AND day>=? AND day<=? ORDER BY id DESC', [from, to]).map(r => E.getOrder(r.id));

  // ---------------- reportes (criterio devengo: por fecha del turno / de la venta) ----------------
  const apptsIn = (from, to) => all(`SELECT a.*, c.first_name, c.last_name, c.dni, c.phone, c.email, p.name AS pro_name, p.commission_pct, s.name AS service_name, s.category FROM appointments a
      JOIN clients c ON c.id=a.client_id JOIN professionals p ON p.id=a.pro_id JOIN services s ON s.id=a.service_id WHERE a.date>=? AND a.date<=? AND a.deleted_at IS NULL ORDER BY a.start_min`, [from, to])
    .map(a => ({ ...a, time: absTime(a.start_min), ...E.apptMoney(a) }));
  const live = a => ['pendiente_sena', 'confirmado', 'realizado'].includes(a.status);
  E.attendanceYear = year => Array.from({ length: 12 }, (_, m) => {
    const from = `${year}-${String(m + 1).padStart(2, '0')}-01`, to = `${year}-${String(m + 1).padStart(2, '0')}-31`; const r = { month: m + 1, total: 0 };
    for (const x of all('SELECT status, COUNT(*) n FROM appointments WHERE date>=? AND date<=? AND (deleted_at IS NULL OR status<>\'cancelado\' OR delete_reason IS NULL) GROUP BY status', [from, to])) { r[x.status] = x.n; r.total += x.n; }
    return r;
  });
  E.reportTurnos = ({ from, to }) => {
    const ap = apptsIn(from, to), days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    const gastos = all('SELECT pro_id, SUM(amount) n FROM expenses WHERE day>=? AND day<=? AND pro_id IS NOT NULL GROUP BY pro_id', [from, to]);
    const agendas = all('SELECT * FROM professionals ORDER BY id').map(p => {
      const mine = ap.filter(a => a.pro_id === p.id), lv = mine.filter(live);
      const used = lv.reduce((t, a) => t + a.end_min - a.start_min, 0), avail = days.reduce((t, d) => t + E.dayWindows(p.id, d).reduce((u, [s, e]) => u + e - s, 0), 0);
      const proy = lv.reduce((t, a) => t + a.list_total, 0), cob = mine.reduce((t, a) => t + a.paid, 0), g = (gastos.find(x => x.pro_id === p.id) || {}).n || 0;
      const pct = p.commission_pct ?? 40, com = Math.round(mine.filter(a => a.status === 'realizado').reduce((t, a) => t + a.cash_total, 0) * pct / 100);
      const tips = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind='propina' AND pro_id=? AND day>=? AND day<=?`, [p.id, from, to]).n;
      return { id: p.id, agenda: p.name, turnos: lv.length, horas_usadas: Math.round(used / 6) / 10, horas_disp: Math.round(avail / 6) / 10, ocupacion: avail ? Math.round(used / avail * 100) : 0,
        proyectado: proy, cobrado: cob, cobrado_pct: proy ? Math.round(cob / proy * 100) : 0, gastos: g, utilidad: cob - g, comision_pct: pct, para_profesional: com, propinas: tips, para_centro: cob - g - com };
    }).filter(x => x.turnos || x.cobrado);
    const tot = k => agendas.reduce((t, x) => t + x[k], 0);
    const totals = { agenda: 'Total', turnos: tot('turnos'), horas_usadas: Math.round(tot('horas_usadas') * 10) / 10, horas_disp: Math.round(tot('horas_disp') * 10) / 10, proyectado: tot('proyectado'), cobrado: tot('cobrado'),
      gastos: tot('gastos'), utilidad: tot('utilidad'), para_profesional: tot('para_profesional'), propinas: tot('propinas'), para_centro: tot('para_centro') };
    totals.ocupacion = totals.horas_disp ? Math.round(totals.horas_usadas / totals.horas_disp * 100) : 0; totals.cobrado_pct = totals.proyectado ? Math.round(totals.cobrado / totals.proyectado * 100) : 0;
    // servicios (los extras de un turno cuentan como servicio aparte; lo cobrado se reparte proporcional al precio)
    const sv = new Map();
    for (const a of ap.filter(live)) {
      const parts = [{ id: a.service_id, price: a.price, min: a.end_min - a.start_min - a.items.reduce((t, i) => t + (E.getService(i.service_id)?.duration || 0), 0) }, ...a.items.map(i => ({ id: i.service_id, price: i.price, min: E.getService(i.service_id)?.duration || 0 }))];
      for (const x of parts) { const s = E.getService(x.id); const o = sv.get(x.id) || { id: x.id, categoria: (get('SELECT name FROM categories WHERE id=?', [s.category]) || {}).name || s.category, servicio: s.name, cantidad: 0, minutos: 0, proyectado: 0, cobrado: 0 };
        o.cantidad++; o.minutos += Math.max(0, x.min); o.proyectado += x.price; o.cobrado += a.list_total ? Math.round(a.paid * x.price / a.list_total) : 0; sv.set(x.id, o); }
    }
    const servicios = [...sv.values()].map(o => ({ ...o, tiempo_prom: Math.round(o.minutos / o.cantidad), pendiente_pct: o.proyectado ? Math.round((o.proyectado - o.cobrado) / o.proyectado * 100) : 0 })).sort((a, b) => b.cantidad - a.cantidad || b.proyectado - a.proyectado);
    // clientas (sólo servicios)
    const cl = new Map();
    for (const a of ap.filter(live)) { const o = cl.get(a.client_id) || { id: a.client_id, clienta: [a.first_name, a.last_name].filter(Boolean).join(' '), dni: a.dni || '', email: a.email || '', telefono: a.phone_valid === 0 ? '' : a.phone, turnos: 0, facturado: 0, cobrado: 0, minutos: 0, ultima: '' };
      o.turnos++; o.facturado += a.list_total; o.cobrado += a.paid; o.minutos += a.end_min - a.start_min; if (a.date > o.ultima) o.ultima = a.date; cl.set(a.client_id, o); }
    const clientes = [...cl.values()].map(o => ({ ...o, pendiente: o.facturado - o.cobrado, tiempo_prom: Math.round(o.minutos / o.turnos), ultima_visita: fmtDate(o.ultima) })).sort((a, b) => b.turnos - a.turnos || b.facturado - a.facturado);
    // métodos de reserva
    const mt = new Map();
    for (const a of ap.filter(live)) { const k = bookedLabel(a, S());
      const o = mt.get(k) || { metodo: k, turnos: 0, proyectado: 0, cobrado: 0 }; o.turnos++; o.proyectado += a.list_total; o.cobrado += a.paid; mt.set(k, o); }
    const nlive = ap.filter(live).length;
    const metodos = [...mt.values()].map(o => ({ ...o, participacion: nlive ? Math.round(o.turnos / nlive * 100) : 0, ticket_prom: Math.round(o.proyectado / o.turnos) })).sort((a, b) => b.turnos - a.turnos);
    // tasa de conversión: registradas en el período vs. las que agendaron
    const reg = all(`SELECT c.* FROM clients c WHERE c.created_at>=? AND c.created_at<?`, [toAbs(from, '00:00'), toAbs(to, '00:00') + DAY]).map(c => {
      const f = get(`SELECT MIN(created_at) t, MIN(date) d FROM appointments WHERE client_id=?`, [c.id]);
      return { id: c.id, clienta: [c.first_name, c.last_name].filter(Boolean).join(' '), contacto: c.phone_valid === 0 ? (c.email || '') : '+' + c.phone, registro: fmtDate(absDate(c.created_at)),
        estado: f.d ? 'AGENDÓ' : 'SIN AGENDAR', primera_reserva: f.d ? fmtDate(f.d) : '', dias: f.t ? Math.max(0, Math.floor((f.t - c.created_at) / DAY)) : '' }; });
    const conversion = { registradas: reg.length, agendaron: reg.filter(r => r.estado === 'AGENDÓ').length, rows: reg };
    conversion.tasa = reg.length ? Math.round(conversion.agendaron / reg.length * 100) : 0;
    const estados = S().estados;
    const listado = ap.map(a => ({ id: a.id, fecha: fmtDate(a.date), hora: a.time, clienta: [a.first_name, a.last_name].filter(Boolean).join(' '), dni: a.dni || '', agenda: a.pro_name,
      servicio: E.apptServices(a).map(s => s.name).join(' + '), asistencia: (estados[a.status] || {}).title || a.status, proyectado: a.list_total, cobrado: a.paid,
      cobro: a.paid >= a.list_total ? 'Pagado' : a.paid > 0 ? 'Pago parcial' : 'Impago' }));
    const count = st => ap.filter(a => a.status === st).length;
    return { from, to, status: { asistio: count('realizado'), asistira: count('confirmado'), pendientes: count('pendiente_sena'), no_asistio: count('ausente'), no_asistira: count('cancelado'), total: ap.length },
      agendas: agendas.sort((a, b) => b.proyectado - a.proyectado), totals, servicios, clientes, metodos, conversion, listado };
  };
  const ING = "('sena','saldo','propina','venta','ajuste')"; // las gift cards se cuentan cuando se venden, no cuando se canjean
  E.reportCaja = ({ from, to, year }) => {
    const months = Array.from({ length: 12 }, (_, m) => { const f = `${year}-${String(m + 1).padStart(2, '0')}-01`, t = `${year}-${String(m + 1).padStart(2, '0')}-31`;
      const ing = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind IN ${ING} AND amount>0 AND day>=? AND day<=?`, [f, t]).n;
      const egr = get('SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE day>=? AND day<=?', [f, t]).n; return { month: m + 1, ingresos: ing, egresos: egr, ganancia: ing - egr }; });
    const rubros = all('SELECT c.name AS rubro, SUM(e.amount) total, COUNT(*) n FROM expenses e LEFT JOIN expense_cats c ON c.id=e.cat_id WHERE e.day>=? AND e.day<=? GROUP BY e.cat_id ORDER BY total DESC', [from, to]);
    const cuentas = E.listAccounts().map(a => { const ing = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE method=? AND kind IN ${ING} AND amount>0 AND day>=? AND day<=?`, [a.key, from, to]).n;
      const out = get('SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE account=? AND day>=? AND day<=?', [a.key, from, to]).n - get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE method=? AND amount<0 AND day>=? AND day<=?`, [a.key, from, to]).n;
      return { cuenta: a.name, ingresos: ing, egresos: out, ganancia: ing - out }; });
    const ingresos = cuentas.reduce((t, c) => t + c.ingresos, 0), egresos = rubros.reduce((t, r) => t + r.total, 0);
    return { months, rubros, cuentas, totals: { ingresos, egresos, ganancia: ingresos - egresos } };
  };
  E.reportVentas = ({ from, to, year }) => {
    const months = Array.from({ length: 12 }, (_, m) => { const f = `${year}-${String(m + 1).padStart(2, '0')}-01`, t = `${year}-${String(m + 1).padStart(2, '0')}-31`;
      const o = get('SELECT COUNT(*) n, COALESCE(SUM(total),0) f FROM orders WHERE deleted_at IS NULL AND day>=? AND day<=?', [f, t]);
      return { month: m + 1, ventas: o.n, facturado: o.f, cobranzas: get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind='venta' AND day>=? AND day<=?`, [f, t]).n }; });
    const vend = all(`SELECT COALESCE(p.name,'Sin asignar') AS vendedor, COUNT(DISTINCT o.id) ventas, SUM(s.qty) unidades, SUM(s.qty*s.unit_price) total FROM orders o JOIN sales s ON s.order_id=o.id LEFT JOIN professionals p ON p.id=o.seller_pro_id
      WHERE o.deleted_at IS NULL AND o.day>=? AND o.day<=? GROUP BY o.seller_pro_id ORDER BY total DESC`, [from, to]);
    const arts = all(`SELECT p.code, p.name AS articulo, SUM(s.qty) unidades, SUM(s.qty*s.unit_price) total FROM sales s JOIN products p ON p.id=s.product_id JOIN orders o ON o.id=s.order_id
      WHERE o.deleted_at IS NULL AND o.day>=? AND o.day<=? GROUP BY p.id ORDER BY unidades DESC, total DESC`, [from, to]);
    const cli = all(`SELECT c.id, TRIM(COALESCE(c.first_name,'')||' '||COALESCE(c.last_name,'')) AS clienta, COUNT(DISTINCT o.id) compras, SUM(s.qty) unidades, SUM(s.qty*s.unit_price) total FROM orders o JOIN sales s ON s.order_id=o.id JOIN clients c ON c.id=o.client_id
      WHERE o.deleted_at IS NULL AND o.day>=? AND o.day<=? GROUP BY c.id ORDER BY total DESC`, [from, to]);
    return { months, vendedores: vend, articulos: arts, clientes: cli };
  };

  // ---------------- clientas: listados ----------------
  E.lastRegistered = (limit = 100) => all('SELECT * FROM clients ORDER BY created_at DESC, id DESC LIMIT ?', [limit]).map(c => ({ ...c, name: [c.first_name, c.last_name].filter(Boolean).join(' '), registered: c.created_at ? fmtDate(absDate(c.created_at)) : '',
    has_appt: !!get('SELECT 1 FROM appointments WHERE client_id=? LIMIT 1', [c.id]) }));
  // Recontacto: clientas cuya última visita fue hace N días o más y no tienen turno futuro
  E.recontactList = ({ minDays = 30, maxDays = 365 } = {}) => {
    const today = absDate(E.now());
    return all(`SELECT c.*, (SELECT MAX(date) FROM appointments a WHERE a.client_id=c.id AND a.status='realizado') AS last_appt FROM clients c`).map(c => {
      const last = [c.last_appt, c.legacy_last_visit].filter(Boolean).sort().pop(); if (!last) return null;
      const days = dayNum(today) - dayNum(last); if (days < minDays || days > maxDays) return null;
      if (get(`SELECT 1 FROM appointments WHERE client_id=? AND date>=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL`, [c.id, today])) return null;
      const ls = get(`SELECT s.name FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.client_id=? AND a.status='realizado' ORDER BY a.start_min DESC LIMIT 1`, [c.id]);
      return { id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' '), phone: c.phone, phone_valid: c.phone_valid !== 0, last: fmtDate(last), days, service: ls?.name || '', optin: !!c.followup_optin };
    }).filter(Boolean).sort((a, b) => a.days - b.days);
  };
  E.searchClients = (q = '', limit = 30) => { const n = '%' + norm(q) + '%', d = '%' + String(q).replace(/\D/g, '') + '%';
    return all(`SELECT * FROM clients WHERE lower(COALESCE(first_name,'')||' '||COALESCE(last_name,'')) LIKE ? ${String(q).replace(/\D/g, '').length >= 3 ? 'OR dni LIKE ? OR phone LIKE ?' : ''} ORDER BY lower(COALESCE(first_name,'')) LIMIT ?`,
      String(q).replace(/\D/g, '').length >= 3 ? [n, d, d, limit] : [n, limit]).map(c => ({ id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' '), dni: c.dni, phone: c.phone_valid === 0 ? '' : c.phone, email: c.email })); };
  E.createClient = ({ first_name, last_name = '', phone = '', dni = '', email = '', birthdate = '' }) => {
    const ph = cleanPhone(phone); const key = ph ? normAR(ph) : 'sin-tel-' + rnd().slice(0, 10);
    const ex = get('SELECT id FROM clients WHERE phone=?', [key]); if (ex) return { ok: true, id: ex.id, existed: true };
    const id = run('INSERT INTO clients(phone, first_name, last_name, dni, email, birthdate, phone_valid, created_at, source) VALUES(?,?,?,?,?,?,?,?,?)', [key, first_name, last_name || null, dni || null, email || null, birthdate || null, ph ? 1 : 0, E.now(), 'panel']).lastId;
    return { ok: true, id };
  };

  // ---------------- usuarios: contraseñas, agendas visibles y permisos ----------------
  E.userPerms = u => { if (!u) return []; if (u.role === 'admin') { const p = Array.isArray(u.perms) ? u.perms : null; return p && p.length ? p : ROLE_PRESETS.admin; } return Array.isArray(u.perms) ? u.perms : (ROLE_PRESETS[u.role] || []); };
  E.userAgendas = u => { if (!u) return []; const a = u.agendas ? JSON.parse(u.agendas) : null; return a && a.length ? a.map(Number) : (u.role === 'admin' ? all('SELECT id FROM professionals').map(r => r.id) : (u.pro_id ? [u.pro_id] : [])); };
  E.permCatalog = () => ({ all: ALL_PERMS, presets: ROLE_PRESETS });


  // ---------------- observaciones de la clienta y seguimientos que manda la asistente ----------------
  E.listNotes = clientId => all('SELECT * FROM client_notes WHERE client_id=? ORDER BY day DESC, id DESC', [clientId]).map(n => ({ ...n, date: fmtDate(n.day) }));
  E.addNote = ({ clientId, text, appointmentId = null, day = null, by = 'staff' }) => {
    if (!String(text || '').trim()) return { ok: false, reason: 'VACIO' };
    const id = run('INSERT INTO client_notes(client_id, appointment_id, day, text, author, created_at) VALUES(?,?,?,?,?,?)', [clientId, appointmentId, day || absDate(E.now()), String(text).trim(), by, E.now()]).lastId;
    return { ok: true, id, suggestions: E.suggestFollowups({ clientId, text, day: day || absDate(E.now()) }) };
  };
  E.deleteNote = id => { run('DELETE FROM client_notes WHERE id=?', [id]); return { ok: true }; };
  const PURPOSE = { como_esta: 'Preguntar cómo está', volver: 'Invitarla a volver', retiro: 'Recordar retiro / próximo turno', libre: 'Mensaje libre' };
  E.followupPurposes = () => PURPOSE;
  // Lee la observación y propone cuándo escribirle (ej.: "en 3 días", "mes y medio", "en 2 semanas")
  E.suggestFollowups = ({ clientId, text, day }) => {
    const t = norm(text), base = day || absDate(E.now()), out = [];
    const W = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, diez: 10, quince: 15 };
    const n = x => W[x] ?? Number(x);
    const push = (days, purpose, why) => { if (days > 0 && days < 400 && !out.some(o => o.days === days)) out.push({ days, date: addDays(base, days), purpose, why }); };
    for (const m of t.matchAll(/(\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|diez|quince)\s*(dia|dias|semana|semanas|mes|meses)/g)) {
      const k = n(m[1]), u = m[2].startsWith('dia') ? 1 : m[2].startsWith('semana') ? 7 : 30; const d = k * u;
      push(d, /retir|sacar|volver a venir|turno/.test(t) && d <= 10 ? 'retiro' : 'como_esta', m[0]);
    }
    if (/mes y medio/.test(t)) push(45, 'como_esta', 'mes y medio');
    if (/\bopera|operacion|cirug|internad|internac|reposo|parto|embaraz/.test(t)) { const last = out.filter(o => o.purpose === 'como_esta').pop(); if (last) push(last.days + 14, 'volver', 'después de ver cómo está'); else { push(14, 'como_esta', 'cuidado de salud'); push(45, 'volver', 'para volver'); } }
    return out.slice(0, 4).map(o => ({ ...o, text: E.draftFollowup({ clientId, purpose: o.purpose, note: text }) }));
  };
  // Borrador del mensaje (sin IA). Con IA el servidor lo reescribe a partir de la observación.
  E.draftFollowup = ({ clientId, purpose, note = '' }) => {
    const c = get('SELECT first_name FROM clients WHERE id=?', [clientId]) || {}; const n = c.first_name ? ', ' + c.first_name.split(' ')[0] : '';
    const last = get(`SELECT s.name FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.client_id=? AND a.status='realizado' ORDER BY a.start_min DESC LIMIT 1`, [clientId]);
    const salud = /\bopera|operacion|cirug|internad|internac|reposo|recuper/.test(norm(note));
    if (purpose === 'como_esta') return salud ? `¡Hola${n}! ¿Cómo estás? Te escribo de Éveil porque nos quedamos pensando en vos 🤍 ¿Cómo va la recuperación? Esperamos que todo haya salido muy bien.` : `¡Hola${n}! ¿Cómo estás? Te escribo de Éveil para saber cómo te fue y si quedaste contenta 🤍`;
    if (purpose === 'volver') return `¡Hola${n}! ¿Cómo andás? ${salud ? 'Ojalá ya estés recuperada del todo. ' : ''}Si tenés ganas de volver a mimarte${last ? ' con tu ' + lc(last.name) : ''}, contame qué día te queda cómodo y te busco un lugar ✨`;
    if (purpose === 'retiro') return `¡Hola${n}! Te escribo de Éveil para recordarte lo que habíamos hablado${last ? ' de tu ' + lc(last.name) : ''}. ¿Te reservo un horario? Decime qué día te queda bien.`;
    return `¡Hola${n}! Te escribo de Éveil 🤍 `;
  };
  E.listFollowups = ({ clientId = null, status = null } = {}) => all(`SELECT f.*, c.first_name, c.last_name, c.phone, c.phone_valid, c.followup_optin FROM followups f JOIN clients c ON c.id=f.client_id
      WHERE (? IS NULL OR f.client_id=?) AND (? IS NULL OR f.status=?) ORDER BY CASE f.status WHEN 'programado' THEN 0 ELSE 1 END, f.due_date, f.id`, [clientId, clientId, status, status])
    .map(f => ({ ...f, name: [f.first_name, f.last_name].filter(Boolean).join(' '), date: fmtDate(f.due_date), purpose_label: PURPOSE[f.purpose] || f.purpose }));
  const scheduleFollowup = f => E.schedule({ kind: 'followup', key: `fu:${f.id}:${f.version}`, client_id: f.client_id, due_at: E.outOfQuiet(toAbs(f.due_date, f.due_time || S().followup_hour || '11:00')) });
  E.addFollowup = ({ clientId, noteId = null, date, time = null, purpose = 'libre', text, by = 'staff' }) => {
    if (!date || !String(text || '').trim()) return { ok: false, reason: 'FALTAN_DATOS' };
    const id = run('INSERT INTO followups(client_id, note_id, due_date, due_time, purpose, text, created_by, created_at) VALUES(?,?,?,?,?,?,?,?)', [clientId, noteId, date, time, purpose, String(text).trim(), by, E.now()]).lastId;
    scheduleFollowup(get('SELECT * FROM followups WHERE id=?', [id])); return { ok: true, id };
  };
  E.updateFollowup = ({ id, date, time = null, text, purpose }) => {
    const f = get('SELECT * FROM followups WHERE id=?', [id]); if (!f || f.status !== 'programado') return { ok: false, reason: 'NO_EDITABLE' };
    run(`UPDATE jobs SET status='reemplazado', done_at=? WHERE dedupe_key=? AND status='programado'`, [E.now(), `fu:${id}:${f.version}`]);
    run('UPDATE followups SET due_date=?, due_time=?, text=?, purpose=?, version=version+1 WHERE id=?', [date || f.due_date, time, text ?? f.text, purpose || f.purpose, id]);
    scheduleFollowup(get('SELECT * FROM followups WHERE id=?', [id])); return { ok: true };
  };
  E.cancelFollowup = id => { const f = get('SELECT * FROM followups WHERE id=?', [id]); if (!f) return { ok: false };
    run(`UPDATE followups SET status='cancelado' WHERE id=?`, [id]); run(`UPDATE jobs SET status='cancelado', done_at=? WHERE dedupe_key=? AND status='programado'`, [E.now(), `fu:${id}:${f.version}`]); return { ok: true }; };
  E.extraHandlers.followup = j => {
    const m = /^fu:(\d+):(\d+)$/.exec(j.dedupe_key); const f = m && get('SELECT * FROM followups WHERE id=?', [Number(m[1])]);
    if (!f || f.status !== 'programado' || String(f.version) !== m[2]) return ['omitido', 'seguimiento cambiado o cancelado'];
    const c = get('SELECT * FROM clients WHERE id=?', [f.client_id]);
    const done = (st, why) => { run('UPDATE followups SET status=?, result=?, sent_at=? WHERE id=?', [st, why, E.now(), f.id]); return [st === 'enviado' ? 'enviado' : 'omitido', why]; };
    if (!c.followup_optin) return done('omitido', 'no acepta mensajes');
    if (c.phone_valid === 0) return done('omitido', 'sin WhatsApp válido');
    if (f.purpose === 'volver' && get(`SELECT 1 FROM appointments WHERE client_id=? AND date>=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL`, [c.id, absDate(E.now())])) return done('omitido', 'ya tiene turno');
    const conv = E.convForClient(c.id);
    const r = E.sendToConv(conv.id, { text: f.text, author: 'auto', template: 'eveil_seguimiento', params: [c.first_name || '', f.text.replace(/^¡?Hola[^!]*!\s*/i, '')], jobId: j.id });
    E.saveState(conv.id, { ...conv.state, origin: 'seguimiento', followupPurpose: f.purpose });
    return done(r.ok ? 'enviado' : 'omitido', r.ok ? (r.template ? 'plantilla ' + r.template : 'texto') : (r.reason || 'no se pudo enviar'));
  };

  // ---------------- seña con Mercado Pago (Checkout Pro) ----------------
  E.mpPreference = token => {
    const a = E.byToken(token); const st = S(); if (!a || a.deleted_at || a.status !== 'pendiente_sena') return null;
    const amount = Math.max(0, a.deposit_amount - a.paid); if (!amount) return null;
    let due = a.start_min - st.sena_autocancel_hours * 60; if (due <= E.now()) due = a.start_min;
    const iso = abs => { const d = absDate(abs), t = absTime(abs); return `${d}T${t}:00.000-03:00`; };
    return { appointment_id: a.id, body: { items: [{ id: 'sena-' + a.id, title: `Seña ${E.apptServices(a).map(s => s.name).join(' + ')} · ${fmtDate(a.date)} ${a.time}`.slice(0, 250), quantity: 1, unit_price: amount, currency_id: 'ARS' }],
      payer: a.email ? { email: a.email } : undefined, external_reference: 'eveil-' + a.id + '-' + a.token, statement_descriptor: 'EVEIL ESTUDIO',
      back_urls: { success: `${st.public_url}/turno/${a.token}`, pending: `${st.public_url}/turno/${a.token}`, failure: `${st.public_url}/turno/${a.token}` }, auto_return: 'approved',
      notification_url: `${st.public_url}/webhook/mercadopago`, expires: true, expiration_date_to: iso(due), date_of_expiration: iso(due) } };
  };
  // Pago informado por Mercado Pago (siempre se vuelve a consultar a su API antes de llamar acá). Idempotente por id de pago.
  E.mpApplyPayment = p => {
    const m = /^eveil-(\d+)-/.exec(p.external_reference || ''); if (!m) return { ok: false, reason: 'REFERENCIA' };
    const id = Number(m[1]); const prev = get('SELECT * FROM mp_payments WHERE id=?', [String(p.id)]);
    run('INSERT INTO mp_payments(id, appointment_id, status, amount, raw, created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status', [String(p.id), id, p.status, Math.round(p.transaction_amount || 0), JSON.stringify({ status_detail: p.status_detail }), E.now()]);
    if (p.status !== 'approved' || (prev && prev.status === 'approved')) return { ok: true, applied: false };
    if (get('SELECT 1 FROM payments WHERE legacy_ref=?', ['mp:' + p.id])) return { ok: true, applied: false };
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    if (a.deleted_at) { E.log(id, 'Mercado Pago', 'Pago recibido con el turno cancelado', money(p.transaction_amount)); E.addPayment({ appointment_id: id, client_id: a.client_id, pro_id: a.pro_id, kind: 'sena', method: 'mercadopago', amount: p.transaction_amount, note: 'MP ' + p.id + ' · turno cancelado: revisar' }); return { ok: true, applied: true, warning: 'turno cancelado' }; }
    E.registerDeposit({ id, amount: Math.round(p.transaction_amount), method: 'mercadopago', notify: true });
    const pay = get(`SELECT id FROM payments WHERE appointment_id=? AND kind='sena' ORDER BY id DESC LIMIT 1`, [id]); run('UPDATE payments SET operator=?, legacy_ref=?, note=? WHERE id=?', ['Mercado Pago', 'mp:' + p.id, 'Pago MP #' + p.id, pay.id]);
    run('UPDATE appointments SET receipt_pending=0 WHERE id=?', [id]);
    E.log(id, 'Mercado Pago', 'Seña acreditada automáticamente', money(p.transaction_amount) + ' · pago #' + p.id);
    return { ok: true, applied: true };
  };

  // ---------------- web pública ----------------
  E.publicInfo = () => { const st = S(); return { studio: st.studio_name, branch: st.branch, address: st.address_full, whatsapp: st.whatsapp_display, whatsapp_link: 'https://wa.me/5491166152770',
    novedad: st.novedad_active ? st.novedad : '', banner_main: st.banner_main, banner_secondary: st.banner_secondary, terms_active: st.terms_active, terms_text: st.terms_text, terms_button: st.terms_button,
    final_text: st.final_text, mp_enabled: !!st.mp_enabled, estados_btn: { si: st.estados?.confirmado?.button || 'Asistiré', no: st.estados?.cancelado?.button || 'No asistiré' }, confirm_until: st.confirm_link_until_min, deposit_percent: st.deposit_percent, alias: st.bank_alias, holder: st.bank_holder, cash_discount: st.cash_discount, cancel_min_hours: st.cancel_min_hours, map_url: st.map_url,
    categories: E.listCategories().filter(c => get('SELECT 1 FROM services WHERE category=? AND active=1 AND visible=1', [c.id])),
    services: all('SELECT id, category, name, price, duration, description, image, more_info FROM services WHERE active=1 AND visible=1 ORDER BY sort, id') }; };
  E.publicPros = serviceIds => E.prosFor(serviceIds).map(p => ({ id: p.id, name: p.name, bio: p.bio, image: p.image, branch: p.branch }));
  E.publicDays = ({ proId, serviceIds, from = null }) => { const { duration } = E.comboOf(serviceIds); return E.freeDays({ proId, duration, from, days: 62 }); };
  E.publicTimes = ({ proId, serviceIds, date }) => { const { duration } = E.comboOf(serviceIds); return E.freeTimes({ proId, date, duration }).map(t => t.time); };
  E.publicBook = ({ proId, serviceIds, date, time, phone, first_name, last_name, email, birthdate, accept }) => {
    const st = S(); if (st.terms_active && !accept) return { ok: false, reason: 'TERMINOS' };
    const raw = String(phone || '').trim(), intl = /^(\+|00)/.test(raw) && !/^(\+|00)\s*54/.test(raw);
    const ph = intl ? raw.replace(/\D/g, '').replace(/^00/, '') : normAR(cleanPhone(phone)); if (ph.length < (intl ? 10 : 12)) return { ok: false, reason: 'TELEFONO' };
    if (!first_name || !last_name) return { ok: false, reason: 'NOMBRE' };
    if (!E.prosFor(serviceIds).some(p => p.id === Number(proId))) return { ok: false, reason: 'PRO_CANT' };
    if (!E.publicTimes({ proId, serviceIds, date }).includes(time)) return { ok: false, reason: 'SLOT_TAKEN' };
    let c = get('SELECT * FROM clients WHERE phone=?', [ph]);
    if (!c) { run('INSERT INTO clients(phone, first_name, last_name, email, birthdate, created_at, source, terms_accepted_at) VALUES(?,?,?,?,?,?,?,?)', [ph, first_name.trim(), last_name.trim(), email || null, birthdate || null, E.now(), 'web', E.now()]); c = get('SELECT * FROM clients WHERE phone=?', [ph]); }
    else run('UPDATE clients SET first_name=COALESCE(first_name,?), last_name=COALESCE(last_name,?), email=COALESCE(email,?), birthdate=COALESCE(birthdate,?), terms_accepted_at=? WHERE id=?', [first_name.trim(), last_name.trim(), email || null, birthdate || null, E.now(), c.id]);
    const r = E.bookMulti({ clientId: c.id, serviceIds, proId, start: toAbs(date, time), by: 'cliente', source: 'web' });
    if (!r.ok) return r; const a = r.appointment;
    let due = a.start_min - st.sena_autocancel_hours * 60; if (due <= (a.created_at || E.now())) due = st.sena_short_window_min ? (a.created_at || E.now()) + st.sena_short_window_min : a.start_min;
    if (st.sena_web_minutes) due = Math.min(due, (a.created_at || E.now()) + st.sena_web_minutes);
    const pay_until = due >= a.start_min ? '' : (due - E.now() <= 120 ? `en los próximos ${due - E.now()} minutos` : absDate(due) === absDate(E.now()) ? 'hoy antes de las ' + absTime(due) : `antes del ${longDay(absDate(due))} a las ${absTime(due)}`);
    return { ok: true, pay_until, token: a.token, id: a.id, date: fmtDate(a.date), day: longDay(a.date), time: a.time, pro: a.pro_name, services: E.apptServices(a).map(s => s.name), total: a.list_total, cash_total: a.cash_total,
      deposit: a.deposit_amount, alias: st.bank_alias, holder: st.bank_holder, status: a.status };
  };
  E.publicAppt = token => { const a = E.byToken(token); if (!a) return null; const st = S();
    return { token, id: a.id, date: fmtDate(a.date), iso: a.date, day: longDay(a.date), time: a.time, pro: a.pro_name, pro_id: a.pro_id, service_ids: E.apptServices(a).map(s => s.service_id), services: E.apptServices(a).map(s => s.name),
      total: a.list_total, cash_total: a.cash_total, deposit: a.deposit_amount, paid: a.paid, status: a.status, status_label: ({ pendiente_sena: 'Pendiente de seña', confirmado: 'Confirmado', realizado: 'Realizado', cancelado: 'Cancelado', ausente: 'No asistió' })[a.status], deleted: !!a.deleted_at, receipt_pending: !!a.receipt_pending,
      can_change: !a.deleted_at && ['pendiente_sena', 'confirmado'].includes(a.status) && a.start_min - E.now() >= st.cancel_min_hours * 60,
      can_confirm: !a.deleted_at && ['pendiente_sena', 'confirmado'].includes(a.status) && a.start_min - E.now() >= st.confirm_link_until_min, confirmed: !!a.attendance_confirmed_at }; };
  E.publicMyAppts = ({ phone, birthdate }) => {
    const c = get('SELECT * FROM clients WHERE phone=?', [normAR(cleanPhone(phone))]); if (!c || !c.birthdate || c.birthdate !== birthdate) return { ok: false, reason: 'NO_COINCIDE' };
    const rows = all(`SELECT token FROM appointments WHERE client_id=? AND date>=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') ORDER BY start_min`, [c.id, absDate(E.now())]);
    for (const r of rows) if (!r.token) { /* turnos importados sin token */ }
    all(`SELECT id FROM appointments WHERE client_id=? AND token IS NULL`, [c.id]).forEach(r => run('UPDATE appointments SET token=? WHERE id=?', [rnd(), r.id]));
    // Historial: los últimos turnos a los que vino (lo que veía en la turnera anterior)
    const history = all(`SELECT token FROM appointments WHERE client_id=? AND deleted_at IS NULL AND status='realizado' ORDER BY start_min DESC LIMIT 12`, [c.id]).map(r => E.publicAppt(r.token)).filter(Boolean).map(a => ({ day: a.day, services: a.services, pro: a.pro }));
    return { ok: true, name: c.first_name, history, appts: all(`SELECT token FROM appointments WHERE client_id=? AND date>=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') ORDER BY start_min`, [c.id, absDate(E.now())]).map(r => E.publicAppt(r.token)) };
  };
  E.publicCancel = token => { const p = E.publicAppt(token); if (!p) return { ok: false, reason: 'NO_EXISTE' }; if (!p.can_change) return { ok: false, reason: 'FUERA_DE_PLAZO' };
    return E.cancelAppt({ id: p.id, by: 'Clienta (autogestión)', reason: 'Cancelado por la clienta' }); };
  E.publicReschedule = ({ token, date, time }) => { const p = E.publicAppt(token); if (!p) return { ok: false, reason: 'NO_EXISTE' }; if (!p.can_change) return { ok: false, reason: 'FUERA_DE_PLAZO' };
    const a = E.getAppt(p.id); const dur = a.end_min - a.start_min;
    if (!E.freeTimes({ proId: a.pro_id, date, duration: dur, excludeAppt: a.id }).some(t => t.time === time)) return { ok: false, reason: 'SLOT_TAKEN' };
    return E.editAppt({ id: a.id, start: toAbs(date, time), by: 'Clienta (autogestión)', force: false }); };
  E.publicReceipt = ({ token, dataUrl }) => { const a = E.byToken(token); if (!a || a.deleted_at) return { ok: false, reason: 'NO_EXISTE' }; return E.attachReceipt({ appointment_id: a.id, dataUrl }); };

  return E;
}
export function normAR(ph) { // 11 6615 2770 / 1166152770 / 5491166152770 → 5491166152770
  ph = String(ph || '').replace(/\D/g, ''); if (!ph) return '';
  if (ph.startsWith('549')) return ph; if (ph.startsWith('54')) return '549' + ph.slice(2).replace(/^0/, '');
  ph = ph.replace(/^0/, ''); if (/^(\d{2,4})15(\d{6,8})$/.test(ph) && ph.length === 12) ph = ph.replace(/^(\d{2,4})15/, '$1');
  return ph.length === 10 ? '549' + ph : ph;
}
