// Éveil Estudio — motor de reglas (turnera, fichas, seguimientos, Éveil Club)
// Funciona igual en el servidor (node:sqlite) y en la demo (SQLite en el navegador).
// Todas las horas son hora local de Buenos Aires, guardadas como "minutos absolutos".

export const DAY = 1440;
export const ACTIVE = ['pendiente_sena', 'confirmado', 'realizado'];
export const STATUS_LABEL = { pendiente_sena: 'Pendiente de seña', confirmado: 'Confirmado', realizado: 'Realizado', cancelado: 'Cancelado', ausente: 'Ausente' };
export const WD = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const CATS = [
  { id: 'manos', name: 'Manos' }, { id: 'pies', name: 'Pies' },
  { id: 'cejas', name: 'Cejas' }, { id: 'pestanas', name: 'Pestañas' },
];

export function dayNum(d) { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 864e5; }
export function dateFromDay(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
export function hm(t) { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); }
export function toAbs(d, t) { return dayNum(d) * DAY + hm(t); }
export function absDate(a) { return dateFromDay(Math.floor(a / DAY)); }
export function absTime(a) { const m = ((a % DAY) + DAY) % DAY; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
export function weekday(d) { return new Date(dayNum(d) * 864e5).getUTCDay(); }
export function addDays(d, n) { return dateFromDay(dayNum(d) + n); }
export function realNowAbs() { return Math.floor(Date.now() / 60000) - 180; } // UTC-3, Argentina sin horario de verano
export function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
export function money(n) { return '$' + Math.round(n).toLocaleString('es-AR').replace(/,/g, '.'); }
export function prettyDate(d) { const [, m, dd] = d.split('-'); return `${WD[weekday(d)]} ${Number(dd)}/${Number(m)}`; }
export function prettySlot(start) { return `el ${prettyDate(absDate(start))} a las ${absTime(start)}`; }
export const lc = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
export const catEmoji = c => (c === 'manos' || c === 'pies' || c === 'combos') ? '💅' : '✨';
export function humanDur(m) {
  const H = ['', 'una hora', 'dos horas', 'tres horas'], h = Math.floor(m / 60), r = m % 60;
  if (!h) return r === 30 ? 'media hora' : `${r} minutos`;
  return H[h] + (r === 0 ? '' : r === 30 ? ' y media' : r === 15 ? ' y cuarto' : ` y ${r} minutos`);
}
export function hourLabel(start) { const t = absTime(start); return t.endsWith(':00') ? String(Number(t.slice(0, 2))) : t.replace(/^0/, ''); }
// Como lo diría una persona: "hoy a las 15", "mañana a las 10:30", "el jueves a las 12", "el martes 9/12 a las 10"
export function humanSlot(start, now) {
  const d = absDate(start), diff = dayNum(d) - dayNum(absDate(now)), h = `a las ${hourLabel(start)}`;
  if (diff === 0) return `hoy ${h}`;
  if (diff === 1) return `mañana ${h}`;
  if (diff > 1 && diff < 7) return `el ${WD[weekday(d)]} ${h}`;
  return `el ${prettyDate(d)} ${h}`;
}
export function cleanPhone(p) { return String(p || '').replace(/\D/g, ''); }

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS services(
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, aliases TEXT DEFAULT '',
  price INTEGER NOT NULL, duration INTEGER NOT NULL, nail_art_level INTEGER DEFAULT 0,
  cycle_days INTEGER, yellow_day INTEGER, notice_day INTEGER,
  example_fields TEXT DEFAULT '', active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS professionals(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, active INTEGER DEFAULT 1,
  nail_art_max INTEGER DEFAULT 0, nail_art_first INTEGER DEFAULT 0, is_owner INTEGER DEFAULT 0, notes TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS pro_services(pro_id INTEGER, service_id INTEGER, PRIMARY KEY(pro_id, service_id));
CREATE TABLE IF NOT EXISTS pro_hours(
  id INTEGER PRIMARY KEY, pro_id INTEGER NOT NULL, weekday INTEGER NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL,
  categories TEXT, kind TEXT DEFAULT 'base', enabled INTEGER DEFAULT 1, example INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS pro_exceptions(
  id INTEGER PRIMARY KEY, pro_id INTEGER, date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  start TEXT, end TEXT, type TEXT NOT NULL, categories TEXT, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS clients(
  id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, first_name TEXT, last_name TEXT, wa_profile TEXT,
  fija_liana INTEGER DEFAULT 0, club_member INTEGER DEFAULT 0, club_joined_at INTEGER,
  followup_optin INTEGER DEFAULT 1, opted_out_at INTEGER, notes TEXT DEFAULT '', created_at INTEGER);
CREATE TABLE IF NOT EXISTS client_cycles(client_id INTEGER, service_id INTEGER, cycle_days INTEGER, notice_day INTEGER, PRIMARY KEY(client_id, service_id));
CREATE TABLE IF NOT EXISTS appointments(
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, pro_id INTEGER NOT NULL, service_id INTEGER NOT NULL,
  date TEXT NOT NULL, start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, status TEXT NOT NULL,
  price INTEGER, deposit_amount INTEGER DEFAULT 0, deposit_paid INTEGER DEFAULT 0, deposit_paid_at INTEGER, deposit_method TEXT,
  source TEXT, team_notes TEXT DEFAULT '', created_at INTEGER, updated_at INTEGER, completed_at INTEGER);
CREATE INDEX IF NOT EXISTS appt_pro ON appointments(pro_id, date);
CREATE INDEX IF NOT EXISTS appt_client ON appointments(client_id);
CREATE TRIGGER IF NOT EXISTS appt_no_overlap_ins BEFORE INSERT ON appointments
WHEN NEW.status IN ('pendiente_sena','confirmado','realizado')
BEGIN
  SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.pro_id = NEW.pro_id
    AND a.status IN ('pendiente_sena','confirmado','realizado') AND a.start_min < NEW.end_min AND a.end_min > NEW.start_min);
END;
CREATE TRIGGER IF NOT EXISTS appt_no_overlap_upd BEFORE UPDATE OF start_min, end_min, pro_id, status ON appointments
WHEN NEW.status IN ('pendiente_sena','confirmado','realizado')
BEGIN
  SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.pro_id = NEW.pro_id AND a.id <> NEW.id
    AND a.status IN ('pendiente_sena','confirmado','realizado') AND a.start_min < NEW.end_min AND a.end_min > NEW.start_min);
END;
CREATE TABLE IF NOT EXISTS stamps(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, appointment_id INTEGER NOT NULL UNIQUE, day TEXT NOT NULL, created_at INTEGER, UNIQUE(client_id, day));
CREATE TABLE IF NOT EXISTS rewards(id TEXT PRIMARY KEY, name TEXT NOT NULL, active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS redemptions(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, reward_id TEXT NOT NULL, appointment_id INTEGER NOT NULL UNIQUE, stamps_used INTEGER NOT NULL, redeemed_at INTEGER);
CREATE TABLE IF NOT EXISTS conversations(
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL UNIQUE, paused INTEGER DEFAULT 0, handoff_reason TEXT, attention TEXT,
  state TEXT DEFAULT '{}', last_in INTEGER, last_out INTEGER, intent_at INTEGER, updated_at INTEGER);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL, direction TEXT NOT NULL, author TEXT, body TEXT,
  template TEXT, template_params TEXT, status TEXT, wa_id TEXT, job_id INTEGER UNIQUE, created_at INTEGER);
CREATE TABLE IF NOT EXISTS jobs(
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE, client_id INTEGER, appointment_id INTEGER,
  service_id INTEGER, conversation_id INTEGER, due_at INTEGER NOT NULL, status TEXT DEFAULT 'programado',
  attempts INTEGER DEFAULT 0, result TEXT, created_at INTEGER, done_at INTEGER);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status, due_at);
CREATE TABLE IF NOT EXISTS appointment_items(id INTEGER PRIMARY KEY, appointment_id INTEGER NOT NULL, service_id INTEGER NOT NULL, price INTEGER NOT NULL, created_at INTEGER);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, appointment_id INTEGER, sale_id INTEGER, client_id INTEGER, pro_id INTEGER,
  kind TEXT NOT NULL, method TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT DEFAULT '', day TEXT NOT NULL, created_at INTEGER);
CREATE INDEX IF NOT EXISTS pay_day ON payments(day);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, stock INTEGER DEFAULT 0, active INTEGER DEFAULT 1, example INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, qty INTEGER NOT NULL, unit_price INTEGER NOT NULL, client_id INTEGER, pro_id INTEGER, method TEXT, day TEXT, created_at INTEGER);
`;

// Plantillas de WhatsApp para fuera de la ventana de 24 h (requieren aprobación de Meta)
export const TEMPLATES = {
  eveil_mantenimiento: { category: 'UTILITY (Meta puede reclasificarla como MARKETING)', body: '¡Hola, {{1}}! ¿Cómo estás? Ya pasaron {{2}} días de tu {{3}} ✨ Para que te siga quedando impecable, ¿te agendo el mantenimiento? Tengo lugar {{4}}. Contestame y te lo reservo.' },
  eveil_resena: { category: 'MARKETING', body: '¡Hola, {{1}}! 💛 ¿Cómo te quedaron estos días? Si te gustó, nos ayudarías un montón dejándonos una reseña acá: {{2}} — {{3}} ¡Gracias por elegirnos!' },
  eveil_consulta: { category: 'MARKETING', body: '¡Hola, {{1}}! ¿Pudiste pensar lo de tu {{2}}? Me queda lugar {{3}}. Si te sirve, contestame y te lo reservo 😊' },
  eveil_ausente: { category: 'UTILITY', body: '¡Hola, {{1}}! Hoy te esperábamos para tu {{2}} y no llegaste, ¿está todo bien? 💛 Si querés lo reprogramamos: tengo lugar {{3}}. Contestame y lo coordinamos.' },
  eveil_recontacto: { category: 'MARKETING', body: '¡Hola, {{1}}! ¿Cómo estás? Te escribo de Éveil porque hace unos días nos consultaste por {{2}} 😊 Esta semana tengo lugar {{3}}. ¿Te guardo alguno?' },
  eveil_recordatorio: { category: 'UTILITY', body: '¡Hola, {{1}}! Te recuerdo tu turno {{2}} para {{3}} con {{4}} 💛 Estamos en {{5}}. {{6}} Abonando en efectivo tenés {{7}}% de descuento. ¿Me confirmás que venís? Podés hacerlo acá: {{8}} ¡Te esperamos!' },
  eveil_seguimiento: { category: 'UTILITY (Meta puede pedir MARKETING si invita a volver)', body: '¡Hola, {{1}}! Te escribimos de Éveil Estudio 💛 {{2}} Podés respondernos por acá cuando quieras.' },
  eveil_consulta2: { category: 'MARKETING', body: 'Hola, {{1}}. Te dejo un dato sobre {{2}}: {{3}} Esta semana tengo {{4}}. ¿Te guardo alguno?' },
  eveil_consulta3: { category: 'MARKETING', body: 'Hola, {{1}}. Te escribo por última vez por lo de {{2}}, para no molestarte. Cuando quieras coordinar, escribime por acá y te busco un lugar 💛' },
  eveil_sena_pendiente: { category: 'UTILITY', body: 'Hola, {{1}}. Te escribimos del equipo de Éveil: reservaste {{2}} pero todavía no nos llegó la seña de {{3}}. Te guardamos el lugar un rato más. Podés pagarla acá: {{4}} o transferir al alias eveilestudio y mandarnos el comprobante por este chat.' },
  eveil_turno_liberado: { category: 'UTILITY', body: 'Hola, {{1}}. Como no nos llegó la seña, tuvimos que liberar el horario de {{2}} del {{3}}. Si lo querés igual, tengo {{4}}. ¿Te guardo alguno?' },
  eveil_consulta_turno: { category: 'UTILITY', body: 'Hola {{1}}! Una clienta pide {{2}}, {{3}}, fuera de tu agenda. Estás para tomarlo? Respondé SI o NO (aviso de Alba, Éveil)' },
  eveil_alerta_equipo: { category: 'UTILITY', body: '⚠️ {{1}} — {{2}}. Servicio: {{3}}. Alba dejó de responder ese chat: escribile vos. Panel: {{4}} (aviso automático de Éveil)' },
  eveil_cuidados: { category: 'UTILITY', body: 'Hola, {{1}}. Te dejo los cuidados para tu {{2}} 💛 {{3}} Cualquier duda, escribinos por acá.' },
  eveil_demora: { category: 'UTILITY', body: 'Hola, {{1}}. Te escribo para avisarte que {{2}} viene con unos {{3}} minutos de demora con el turno anterior. Si preferís llegar un poquito más tarde, perfecto. Perdón por el cambio 💛' },
  eveil_recibo: { category: 'UTILITY', body: '¡Gracias por venir, {{1}}! 💛 Te dejo el detalle de hoy: {{2}}. {{3}}. Total abonado: {{4}}. ¡Te esperamos pronto!' },
  eveil_sena_confirmada: { category: 'UTILITY', body: '¡Recibimos tu seña, {{1}}! 🙌 Tu turno de {{2}}, {{3}}, ya quedó confirmado. ¡Te esperamos!' },
};
function renderTemplate0(name, params, body = null) { return (body || TEMPLATES[name]?.body || '{{1}}').replace(/\{\{(\d+)\}\}/g, (_, i) => params[i - 1] ?? ''); }
export function renderTemplate(name, params, body = null) { return renderTemplate0(name, params, body).replace(/,\s*([.!?])/g, '$1').replace(/^\s*,\s*/, '').replace(/\s{2,}/g, ' '); }

export const DEFAULT_SETTINGS = {
  studio_name: 'Éveil Estudio', address: 'Av. Dorrego 1711, Palermo Hollywood (timbre 6 1)',
  high_season: false, recurrent_threshold: 2, consulta_followup_hours: 4, followup_after_think: false,
  deposit_percent: 50, cash_discount: 10, bank_alias: 'eveilestudio', bank_holder: 'Gisel Núñez', noshow_delay_min: 60, reminder_hour: '11:00', reminder_enabled: true, lead_days: 30,
  slot_step: 30, min_lead_min: 60, search_days: 14,
  review_delay_min: 120, review_last_hour: '21:00',
  review_message: '¡Hola, {nombre}! 🤍 ¿Cómo te quedaron estos días? Si te gustó, nos ayudarías un montón dejándonos una reseña acá: {link}\n\n{club}',
  review_club_invite: '¿Ya conocés el Éveil Club? Es nuestra tarjeta de sellos: sumás uno por visita y al quinto te llevás un premio 🎁 Si te querés sumar, contestame "me sumo" y listo.',
  review_club_member: 'Con esta visita ya llevás {sellos} de {meta} sellos en el Éveil Club ✨',
  assistant_name: 'Alba',
  google_review_url: 'https://g.page/r/EJEMPLO-EVEIL/review',
  stamps_needed: 5, reward_mode: 'choice', single_reward: 'desc30',
  kb_text: `POLÍTICAS (texto de ejemplo, editalo):
- Para reservar se pide una seña del 50 % del precio de lista por transferencia. El resto se abona en el turno; en efectivo hay 10 % de descuento.
- Tolerancia de llegada: 15 minutos (ejemplo).
- Cambios o cancelaciones: avisar con 24 h de anticipación para conservar la seña (ejemplo).
- No hacemos servicios a domicilio.
CUIDADOS:
- Lifting y laminado: no mojar ni maquillar la zona por 24 h; evitar vapor y sauna ese día.
- Semipermanente / kapping: usar guantes para limpiar con productos fuertes; no usar las uñas como herramienta.
- Extensiones pelo por pelo: no frotar los ojos, peinarlas a diario, retoque cada 2 a 3 semanas.`,
  maintenance_hour: '11:00', quiet_from: '21:00', quiet_to: '09:30', wa_live: false, ai_enabled: false,
  studio_hours_text: 'lunes a sábado de 10 a 19 (horario de prueba)',
};

// ---------- Adaptadores de base de datos ----------
function clean(params) { return (params || []).map(v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v); }
export function nodeAdapter(db) {
  let depth = 0;
  const A = {
    exec: sql => db.exec(sql),
    all: (sql, p) => db.prepare(sql).all(...clean(p)),
    get: (sql, p) => db.prepare(sql).get(...clean(p)),
    run: (sql, p) => { const r = db.prepare(sql).run(...clean(p)); return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) }; },
    tx(fn) {
      if (depth) return fn();
      db.exec('BEGIN IMMEDIATE'); depth++;
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; } finally { depth--; }
    },
  };
  return A;
}
export function sqlJsAdapter(db, onWrite) {
  let depth = 0;
  const rows = (sql, p) => { const st = db.prepare(sql); st.bind(clean(p)); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; };
  const A = {
    exec: sql => { db.exec(sql); onWrite && onWrite(); },
    all: rows, get: (sql, p) => rows(sql, p)[0],
    run: (sql, p) => { db.run(sql, clean(p)); const changes = db.getRowsModified(); const lastId = rows('SELECT last_insert_rowid() AS id')[0].id; if (!depth) onWrite && onWrite(); return { changes, lastId }; },
    tx(fn) {
      if (depth) return fn();
      db.exec('BEGIN IMMEDIATE'); depth++;
      try { const r = fn(); db.exec('COMMIT'); depth--; onWrite && onWrite(); return r; } catch (e) { depth--; try { db.exec('ROLLBACK'); } catch {} throw e; }
    },
  };
  return A;
}

import { extend } from './engine2.js';
import { extend3 } from './engine3.js';
import { extend4 } from './engine4.js';
import { extend5 } from './engine5.js';
import { extend6 } from './engine6.js';
import { extend7 } from './engine7.js';
export { normAR, fmtDate, longDay } from './engine2.js';
// ---------- Motor ----------
export function createEngine(db, opts = {}) {
  const E = {};
  const all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  E.db = db;

  E.init = () => {
    db.exec(SCHEMA);
    // migraciones: columnas nuevas en bases ya creadas
    const addCol = (t, c, def) => { if (!all(`PRAGMA table_info(${t})`).some(r => r.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
    addCol('clients', 'dni', 'TEXT'); addCol('clients', 'email', 'TEXT'); addCol('clients', 'birthdate', 'TEXT');
    addCol('professionals', 'commission_pct', 'INTEGER DEFAULT 40'); addCol('professionals', 'slot_step', 'INTEGER');
    addCol('messages', 'job_id', 'INTEGER'); addCol('messages', 'media_id', 'INTEGER');
    addCol('appointments', 'gcal_dirty', 'INTEGER DEFAULT 0'); addCol('appointments', 'gcal_event_id', 'TEXT'); addCol('appointments', 'gcal_cal_id', 'TEXT');
    addCol('professionals', 'gcal_id', 'TEXT'); addCol('services', 'description', "TEXT DEFAULT ''");
    addCol('clients', 'legacy_id', 'TEXT'); addCol('clients', 'phone_valid', 'INTEGER DEFAULT 1'); addCol('clients', 'legacy_visits', 'INTEGER DEFAULT 0');
    addCol('clients', 'legacy_last_visit', 'TEXT'); addCol('clients', 'source', 'TEXT');
    db.exec(`CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0, hours_as TEXT, active INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'profesional', pro_id INTEGER, login TEXT UNIQUE, pin_hash TEXT, perms TEXT DEFAULT '{}', active INTEGER DEFAULT 1, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);`);
    if (!get('SELECT COUNT(*) n FROM categories').n) [['manos', 'Manos', null], ['pies', 'Pies', null], ['combos', 'Combos (manos y pies)', 'manos'], ['cejas', 'Cejas', null], ['pestanas', 'Pestañas', null], ['cosmetologia', 'Cosmetología', null]]
      .forEach(([id, name, h], i) => run('INSERT INTO categories(id, name, sort, hours_as) VALUES(?,?,?,?)', [id, name, i, h]));
    // cualquier alta o cambio de turno queda marcado para sincronizar con Google Calendar
    db.exec(`CREATE TRIGGER IF NOT EXISTS appt_gcal_ins AFTER INSERT ON appointments BEGIN UPDATE appointments SET gcal_dirty=1 WHERE id=NEW.id; END;
      CREATE TRIGGER IF NOT EXISTS appt_gcal_upd AFTER UPDATE OF start_min, end_min, pro_id, status, team_notes, deposit_paid ON appointments BEGIN UPDATE appointments SET gcal_dirty=1 WHERE id=NEW.id; END;`);
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    const al = get("SELECT value FROM settings WHERE key='bank_alias'"); if (al && /PRUEBA/.test(al.value)) E.setSetting('bank_alias', 'eveilestudio');
    return E;
  };

  // ----- ajustes y reloj -----
  E.settings = () => { const o = {}; for (const r of all('SELECT key, value FROM settings')) o[r.key] = JSON.parse(r.value); return o; };
  E.setSetting = (k, v) => { run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]); return true; };
  E.saveSettings = obj => { db.tx(() => { for (const [k, v] of Object.entries(obj)) E.setSetting(k, v); }); return E.settings(); };
  E.now = () => { if (opts.now) return opts.now(); const r = get("SELECT value FROM settings WHERE key='sim_now'"); const v = r && JSON.parse(r.value); return v != null ? v : realNowAbs(); };
  E.setClock = abs => E.setSetting('sim_now', abs);
  E.clock = () => { const n = E.now(); return { abs: n, date: absDate(n), time: absTime(n), label: `${prettyDate(absDate(n))} ${absTime(n)}` }; };

  // ----- categorías (editables). hours_as: qué horario usa (los combos usan el de manos) -----
  E.listCategories = () => all('SELECT * FROM categories WHERE active=1 ORDER BY sort, name');
  E.saveCategory = c => {
    const id = c.id || norm(c.name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    run('INSERT INTO categories(id, name, sort, hours_as, active) VALUES(?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET name=excluded.name, sort=excluded.sort, hours_as=excluded.hours_as, active=1', [id, c.name, c.sort ?? 99, c.hours_as || null]);
    return E.listCategories();
  };
  E.deleteCategory = id => { if (get('SELECT COUNT(*) n FROM services WHERE category=? AND active=1', [id]).n) return { ok: false, reason: 'TIENE_SERVICIOS' }; run('UPDATE categories SET active=0 WHERE id=?', [id]); return { ok: true }; };
  E.hoursCat = cat => { const c = get('SELECT hours_as FROM categories WHERE id=?', [cat]); return (c && c.hours_as) || cat; };

  // ----- catálogo -----
  E.listServices = (includeInactive = false) => all(`SELECT * FROM services ${includeInactive ? '' : 'WHERE active=1'} ORDER BY sort, id`);
  E.getService = id => get('SELECT * FROM services WHERE id=?', [id]);
  E.saveService = s => {
    const f = ['category', 'name', 'aliases', 'description', 'price', 'duration', 'nail_art_level', 'cycle_days', 'yellow_day', 'notice_day', 'example_fields', 'active', 'sort'];
    const vals = f.map(k => s[k] === '' ? null : s[k]);
    if (s.id) { run(`UPDATE services SET ${f.map(k => k + '=?').join(',')} WHERE id=?`, [...vals, s.id]); return E.getService(s.id); }
    const def = { aliases: '', description: '', nail_art_level: 0, example_fields: '', active: 1, sort: 999 };
    const r = run(`INSERT INTO services(${f.join(',')}) VALUES(${f.map(() => '?').join(',')})`, f.map(k => s[k] ?? def[k] ?? null));
    return E.getService(r.lastId);
  };

  // ----- profesionales -----
  E.listPros = () => all('SELECT * FROM professionals ORDER BY id').map(p => ({ ...p,
    services: all('SELECT service_id FROM pro_services WHERE pro_id=?', [p.id]).map(r => r.service_id),
    hours: all('SELECT * FROM pro_hours WHERE pro_id=? ORDER BY weekday, start', [p.id]),
    exceptions: all('SELECT * FROM pro_exceptions WHERE pro_id=? ORDER BY date_from', [p.id]) }));
  E.getPro = id => E.listPros().find(p => p.id === Number(id));
  E.proByName = name => get('SELECT * FROM professionals WHERE lower(name)=lower(?)', [name]);
  E.savePro = p => db.tx(() => {
    let id = p.id;
    const after = () => run('UPDATE professionals SET commission_pct=?, slot_step=?, gcal_id=? WHERE id=?', [p.commission_pct ?? 40, p.slot_step || null, (p.gcal_id || '').trim() || null, id]);
    if (id) run('UPDATE professionals SET name=?, active=?, nail_art_max=?, nail_art_first=?, is_owner=?, notes=? WHERE id=?', [p.name, p.active ?? 1, p.nail_art_max ?? 0, p.nail_art_first ?? 0, p.is_owner ?? 0, p.notes ?? '', id]);
    else id = run('INSERT INTO professionals(name, active, nail_art_max, nail_art_first, is_owner, notes) VALUES(?,?,?,?,?,?)', [p.name, p.active ?? 1, p.nail_art_max ?? 0, p.nail_art_first ?? 0, p.is_owner ?? 0, p.notes ?? '']).lastId;
    after();
    if (Array.isArray(p.services)) { run('DELETE FROM pro_services WHERE pro_id=?', [id]); for (const s of p.services) run('INSERT INTO pro_services VALUES(?,?)', [id, s]); }
    return E.getPro(id);
  });
  E.saveHours = h => {
    if (h.id) run('UPDATE pro_hours SET weekday=?, start=?, end=?, categories=?, kind=?, enabled=? WHERE id=?', [h.weekday, h.start, h.end, h.categories || null, h.kind || 'base', h.enabled ?? 1, h.id]);
    else run('INSERT INTO pro_hours(pro_id, weekday, start, end, categories, kind, enabled) VALUES(?,?,?,?,?,?,?)', [h.pro_id, h.weekday, h.start, h.end, h.categories || null, h.kind || 'base', h.enabled ?? 1]);
    return true;
  };
  E.deleteHours = id => { run('DELETE FROM pro_hours WHERE id=?', [id]); return true; };
  // type: extra_day (habilita un día puntual) | block (bloqueo de horas) | vacation (rango de días)
  E.addException = x => run('INSERT INTO pro_exceptions(pro_id, date_from, date_to, start, end, type, categories, note) VALUES(?,?,?,?,?,?,?,?)',
    [x.pro_id ?? null, x.date_from, x.date_to || x.date_from, x.start || null, x.end || null, x.type, x.categories || null, x.note || '']).lastId;
  E.deleteException = id => { run('DELETE FROM pro_exceptions WHERE id=?', [id]); return true; };

  const catOk = (cats, cat) => !cats || cats.split(',').map(s => s.trim()).includes(cat);
  function merge(iv) { iv.sort((a, b) => a[0] - b[0]); const o = []; for (const x of iv) { const l = o[o.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else o.push([...x]); } return o; }
  function subtract(iv, b) { const o = []; for (const [s, e] of iv) { if (b[1] <= s || b[0] >= e) { o.push([s, e]); continue; } if (b[0] > s) o.push([s, b[0]]); if (b[1] < e) o.push([b[1], e]); } return o; }

  // Ventanas de trabajo reales de una profesional para un día y una categoría
  E.windows = (proId, d, cat) => {
    const pro = get('SELECT * FROM professionals WHERE id=?', [proId]);
    if (!pro || !pro.active) return [];
    let w = all('SELECT * FROM pro_hours WHERE pro_id=? AND weekday=? AND enabled=1', [proId, weekday(d)])
      .filter(h => catOk(h.categories, cat)).map(h => [toAbs(d, h.start), toAbs(d, h.end)]);
    const ex = all('SELECT * FROM pro_exceptions WHERE (pro_id=? OR pro_id IS NULL) AND date_from<=? AND date_to>=?', [proId, d, d]);
    for (const x of ex) if (x.type === 'extra_day' && x.pro_id === proId && catOk(x.categories, cat)) w.push([toAbs(d, x.start || '10:00'), toAbs(d, x.end || '19:00')]);
    w = merge(w);
    for (const x of ex) if (x.type === 'block' || x.type === 'vacation') w = subtract(w, x.start ? [toAbs(d, x.start), toAbs(d, x.end)] : [toAbs(d, '00:00'), toAbs(d, '24:00')]);
    return w;
  };
  E.capablePros = svc => all(`SELECT p.* FROM professionals p JOIN pro_services ps ON ps.pro_id=p.id WHERE ps.service_id=? AND p.active=1 AND p.nail_art_max >= ? ORDER BY p.id`, [svc.id, svc.nail_art_level || 0]);
  const busy = (proId, d) => all(`SELECT start_min, end_min FROM appointments WHERE pro_id=? AND date=? AND status IN ('pendiente_sena','confirmado','realizado')`, [proId, d]);

  // Regla de orden: 1) hace el servicio y tiene lugar real, 2) preferencia de la clienta, 3) prioridades del estudio
  E.findSlots = ({ serviceId, clientId = null, proId = null, date = null, fromDate = null, days = null, part = null, minLead = null } = {}) => {
    const svc = E.getService(serviceId); if (!svc) return { slots: [], reason: 'NO_SERVICE' };
    const S = E.settings(), now = E.now();
    const client = clientId ? get('SELECT * FROM clients WHERE id=?', [clientId]) : null;
    let pros = E.capablePros(svc);
    const capable = pros.map(p => p.name);
    if (proId) { const p = pros.find(x => x.id === Number(proId)); if (!p) return { slots: [], reason: 'PRO_CANT', capable }; pros = [p]; }
    const hc = E.hoursCat(svc.category); const isNails = hc === 'manos' || hc === 'pies';
    const fija = !!(client && client.fija_liana);
    const tier = p => {
      if (proId) return 0;
      if (svc.nail_art_level >= 3 && p.nail_art_first) return 0;
      if (isNails && fija && p.is_owner) return 0;
      if (isNails && S.high_season && p.is_owner && !fija) return 2; // temporada alta: Liana queda para sus fijas
      return 1;
    };
    const start = date || fromDate || absDate(now);
    const nd = date ? 1 : (days || S.search_days);
    const out = [];
    for (let i = 0; i < nd; i++) {
      const d = addDays(start, i);
      for (const p of pros) {
        const b = busy(p.id, d);
        for (const [ws, we] of E.windows(p.id, d, hc)) {
          for (let t = ws; t + svc.duration <= we; t += (p.slot_step || S.slot_step)) {
            if (t < now + (minLead ?? S.min_lead_min)) continue;
            const m = t % DAY;
            if (part === 'manana' && m >= 13 * 60) continue;
            if (part === 'tarde' && m < 13 * 60) continue;
            if (b.some(x => x.start_min < t + svc.duration && x.end_min > t)) continue;
            out.push({ proId: p.id, proName: p.name, serviceId: svc.id, serviceName: svc.name, date: d, time: absTime(t), start: t, end: t + svc.duration, tier: tier(p) });
          }
        }
      }
    }
    out.sort((a, b) => a.tier - b.tier || a.start - b.start || a.proId - b.proId);
    return { slots: out, reason: out.length ? null : (proId ? 'PRO_SIN_LUGAR' : 'SIN_LUGAR'), capable };
  };
  // Hasta dos opciones distintas entre sí (otro día o al menos 2 h de diferencia)
  E.offerSlots = (q, n = 2) => {
    const r = E.findSlots(q); const pick = [];
    for (const s of r.slots) { if (pick.length >= n) break; if (pick.every(p => p.date !== s.date || Math.abs(p.start - s.start) >= 120)) pick.push(s); }
    for (const s of r.slots) { if (pick.length >= n) break; if (!pick.includes(s)) pick.push(s); }
    return { ...r, slots: pick };
  };

  // ----- turnos -----
  const apptSQL = `SELECT a.*, c.first_name, c.last_name, c.phone, p.name AS pro_name, s.name AS service_name, s.category
    FROM appointments a JOIN clients c ON c.id=a.client_id JOIN professionals p ON p.id=a.pro_id JOIN services s ON s.id=a.service_id`;
  const withMoney = a => a && { ...a, time: absTime(a.start_min), end_time: absTime(a.end_min), status_label: STATUS_LABEL[a.status], ...E.apptMoney(a) };
  E.getAppt = id => withMoney(get(apptSQL + ' WHERE a.id=?', [id]));
  E.agenda = d => all(apptSQL + ' WHERE a.date=? ORDER BY a.start_min', [d]).map(withMoney);
  E.agendaRange = (from, to) => all(apptSQL + ' WHERE a.date>=? AND a.date<=? ORDER BY a.start_min', [from, to]).map(a => ({ ...a, time: absTime(a.start_min) }));

  E.book = ({ clientId, serviceId, proId, start, source = 'recepcion', notes = '', force = false }) => {
    const svc = E.getService(serviceId); if (!svc) return { ok: false, reason: 'NO_SERVICE' };
    if (!E.capablePros(svc).some(p => p.id === Number(proId))) return { ok: false, reason: 'PRO_CANT' };
    const S = E.settings(), now = E.now(), end = start + svc.duration, d = absDate(start);
    if (!force) {
      if (start < now) return { ok: false, reason: 'PASADO' };
      if (!E.windows(proId, d, E.hoursCat(svc.category)).some(w => start >= w[0] && end <= w[1])) return { ok: false, reason: 'FUERA_DE_HORARIO' };
    }
    const deposit = Math.round(svc.price * S.deposit_percent / 100 / 100) * 100;
    const status = deposit > 0 ? 'pendiente_sena' : 'confirmado';
    try {
      const id = db.tx(() => run(`INSERT INTO appointments(client_id, pro_id, service_id, date, start_min, end_min, status, price, deposit_amount, source, team_notes, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [clientId, proId, serviceId, d, start, end, status, svc.price, deposit, source, notes, now, now]).lastId);
      E.scheduleReminder(id);
      return { ok: true, appointment: E.getAppt(id) };
    } catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
  };
  // Recordatorio el día anterior (si el turno se reserva con menos de 12 h de margen, no se manda)
  E.scheduleReminder = id => {
    const a = get('SELECT * FROM appointments WHERE id=?', [id]); const S = E.settings(); if (!a || !S.reminder_enabled) return false;
    const due = toAbs(addDays(a.date, -1), S.reminder_hour);
    if (due < E.now() || a.start_min - E.now() < 12 * 60) return false;
    return E.schedule({ kind: 'reminder', key: `reminder:${id}:${a.start_min}`, client_id: a.client_id, appointment_id: id, service_id: a.service_id, due_at: due });
  };
  E.moveAppt = ({ id, start, proId, force = true }) => {
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    const svc = E.getService(a.service_id); const pid = Number(proId || a.pro_id);
    if (!E.capablePros(svc).some(p => p.id === pid)) return { ok: false, reason: 'PRO_CANT' };
    if (!force && !E.windows(pid, absDate(start), E.hoursCat(svc.category)).some(w => start >= w[0] && start + svc.duration <= w[1])) return { ok: false, reason: 'FUERA_DE_HORARIO' };
    try { db.tx(() => run('UPDATE appointments SET start_min=?, end_min=?, date=?, pro_id=?, updated_at=? WHERE id=?', [start, start + svc.duration, absDate(start), pid, E.now(), id])); }
    catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
    E.scheduleReminder(id);
    return { ok: true, appointment: E.getAppt(id) };
  };
  E.setStatus = (id, status, notes) => {
    if (status === 'realizado') return E.completeAppt(id, notes);
    if (!['cancelado', 'ausente', 'confirmado', 'pendiente_sena'].includes(status)) return { ok: false, reason: 'ESTADO_INVALIDO' };
    try { run('UPDATE appointments SET status=?, updated_at=? WHERE id=?', [status, E.now(), id]); } catch (e) { if (/SLOT_TAKEN/.test(e.message)) return { ok: false, reason: 'SLOT_TAKEN' }; throw e; }
    if (notes != null) run('UPDATE appointments SET team_notes=? WHERE id=?', [notes, id]);
    if (status === 'ausente') { const a = E.getAppt(id); E.schedule({ kind: 'noshow', key: `noshow:${id}`, client_id: a.client_id, appointment_id: id, service_id: a.service_id, due_at: E.outOfQuiet(E.now() + E.settings().noshow_delay_min) }); }
    return { ok: true, appointment: E.getAppt(id) };
  };
  E.setApptNotes = (id, notes) => { run('UPDATE appointments SET team_notes=? WHERE id=?', [notes, id]); return true; };
  E.registerDeposit = ({ id, amount, method = 'transferencia', notify = true }) => {
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    db.tx(() => {
      run(`UPDATE appointments SET deposit_paid=1, deposit_amount=?, deposit_method=?, deposit_paid_at=?, status=CASE WHEN status='pendiente_sena' THEN 'confirmado' ELSE status END, updated_at=? WHERE id=?`,
        [amount ?? a.deposit_amount, method, E.now(), E.now(), id]);
      E.addPayment({ appointment_id: id, client_id: a.client_id, pro_id: a.pro_id, kind: 'sena', method, amount: amount ?? a.deposit_amount });
    });
    const b = E.getAppt(id);
    if (notify) E.notifySena(b.id);
    return { ok: true, appointment: b };
  };

  // Al marcar realizado: historial, sello, pedido de reseña y aviso de mantenimiento
  E.completeAppt = (id, notes) => db.tx(() => {
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    if (!['pendiente_sena', 'confirmado'].includes(a.status)) return { ok: false, reason: 'YA_' + a.status.toUpperCase() };
    const now = E.now(), S = E.settings();
    run('UPDATE appointments SET status=?, completed_at=?, updated_at=? WHERE id=?', ['realizado', now, now, id]);
    if (notes) run('UPDATE appointments SET team_notes=? WHERE id=?', [notes, id]);
    const client = get('SELECT * FROM clients WHERE id=?', [a.client_id]);
    let stamp = false;
    if (client.club_member) stamp = run('INSERT OR IGNORE INTO stamps(client_id, appointment_id, day, created_at) VALUES(?,?,?,?)', [a.client_id, id, a.date, now]).changes === 1;
    // reseña: mismo día de la visita
    const last = toAbs(absDate(now), S.review_last_hour); // mismo día en que se marca realizado
    const due = Math.max(now, Math.min(now + S.review_delay_min, last));
    E.schedule({ kind: 'review', key: `review:${a.client_id}:${a.date}`, client_id: a.client_id, appointment_id: id, due_at: due });
    // mantenimiento
    const svc = E.getService(a.service_id), cyc = E.cycleFor(a.client_id, svc);
    if (cyc) {
      run(`UPDATE jobs SET status='reemplazado', done_at=? WHERE kind='maintenance' AND client_id=? AND status='programado' AND service_id IN (SELECT id FROM services WHERE category=?)`, [now, a.client_id, svc.category]);
      E.schedule({ kind: 'maintenance', key: `maint:${id}`, client_id: a.client_id, appointment_id: id, service_id: svc.id, due_at: toAbs(addDays(a.date, cyc.notice_day), S.maintenance_hour) });
    }
    return { ok: true, appointment: E.getAppt(id), stamp, club: E.clubStatus(a.client_id) };
  });
  E.cycleFor = (clientId, svc) => {
    const o = get('SELECT * FROM client_cycles WHERE client_id=? AND service_id=?', [clientId, svc.id]);
    const cycle = o?.cycle_days || svc.cycle_days; if (!cycle) return null;
    const notice = o?.notice_day || svc.notice_day || Math.max(1, cycle - 1);
    return { cycle_days: cycle, notice_day: Math.min(notice, cycle), yellow_day: Math.min(svc.yellow_day || Math.round(cycle * 0.7), cycle), custom: !!o };
  };
  E.setClientCycle = ({ client_id, service_id, cycle_days, notice_day }) => {
    if (!cycle_days) run('DELETE FROM client_cycles WHERE client_id=? AND service_id=?', [client_id, service_id]);
    else run('INSERT INTO client_cycles VALUES(?,?,?,?) ON CONFLICT(client_id, service_id) DO UPDATE SET cycle_days=excluded.cycle_days, notice_day=excluded.notice_day', [client_id, service_id, cycle_days, notice_day || null]);
    return true;
  };

  // ----- clientas -----
  E.upsertClientByPhone = (phone, data = {}) => {
    const ph = cleanPhone(phone); if (!ph) throw new Error('Falta el teléfono');
    let c = get('SELECT * FROM clients WHERE phone=?', [ph]);
    if (!c) { run('INSERT OR IGNORE INTO clients(phone, first_name, last_name, wa_profile, created_at) VALUES(?,?,?,?,?)', [ph, data.first_name || null, data.last_name || null, data.wa_profile || null, E.now()]); c = get('SELECT * FROM clients WHERE phone=?', [ph]); }
    else if ((data.first_name && !c.first_name) || (data.last_name && !c.last_name)) { run('UPDATE clients SET first_name=COALESCE(first_name,?), last_name=COALESCE(last_name,?) WHERE id=?', [data.first_name || null, data.last_name || null, c.id]); c = get('SELECT * FROM clients WHERE id=?', [c.id]); }
    return c;
  };
  E.updateClient = c => {
    const f = ['first_name', 'last_name', 'dni', 'email', 'birthdate', 'fija_liana', 'club_member', 'followup_optin', 'notes', 'debe_pagar', 'sena_exempt'].filter(k => k in c);
    if (f.length) run(`UPDATE clients SET ${f.map(k => k + '=?').join(',')} WHERE id=?`, [...f.map(k => c[k]), c.id]);
    if ('club_member' in c) run('UPDATE clients SET club_joined_at=CASE WHEN club_member=1 THEN COALESCE(club_joined_at, ?) ELSE club_joined_at END WHERE id=?', [E.now(), c.id]);
    if ('followup_optin' in c) run('UPDATE clients SET opted_out_at=CASE WHEN followup_optin=0 THEN ? ELSE NULL END WHERE id=?', [E.now(), c.id]);
    return E.getClient(c.id);
  };
  E.optOut = clientId => E.updateClient({ id: clientId, followup_optin: 0 });
  E.tagsFor = c => {
    const S = E.settings();
    const visits = get(`SELECT COUNT(DISTINCT date) n FROM appointments WHERE client_id=? AND status='realizado'`, [c.id]).n + (c.legacy_visits || 0);
    const t = [visits >= S.recurrent_threshold ? 'Recurrente' : 'Nueva'];
    if (c.fija_liana) t.push('Fija de Liana');
    if (c.club_member) t.push('Miembro Éveil Club');
    if (!c.followup_optin) t.push('Sin seguimientos');
    if (c.phone_valid === 0) t.push('Sin WhatsApp válido');
    return { tags: t, visits };
  };
  E.getClient = id => {
    const c = get('SELECT * FROM clients WHERE id=?', [id]); if (!c) return null;
    const history = all(apptSQL + ' WHERE a.client_id=? ORDER BY a.start_min DESC', [id]).map(a => ({ ...a, time: absTime(a.start_min), status_label: STATUS_LABEL[a.status], ...E.apptMoney(a) }));
    const cycles = all('SELECT cc.*, s.name FROM client_cycles cc JOIN services s ON s.id=cc.service_id WHERE client_id=?', [id]);
    return { ...c, ...E.tagsFor(c), history, cycles, club: E.clubStatus(id), name: [c.first_name, c.last_name].filter(Boolean).join(' ') };
  };
  E.listClients = (q = '') => {
    const n = '%' + q.toLowerCase() + '%';
    return all(`SELECT * FROM clients WHERE lower(COALESCE(first_name,'')||' '||COALESCE(last_name,'')) LIKE ? OR phone LIKE ? ORDER BY lower(COALESCE(first_name, phone))`, [n, n])
      .map(c => ({ ...c, ...E.tagsFor(c), name: [c.first_name, c.last_name].filter(Boolean).join(' ') }));
  };

  // ----- semáforo de mantenimiento -----
  E.maintenanceBoard = ({ weekOnly = false } = {}) => {
    const now = E.now(), today = absDate(now), weekEnd = addDays(today, 7);
    const rows = all(`SELECT a.*, s.category, s.name AS service_name, c.first_name, c.last_name, c.phone, c.followup_optin, p.name AS pro_name
      FROM appointments a JOIN services s ON s.id=a.service_id JOIN clients c ON c.id=a.client_id JOIN professionals p ON p.id=a.pro_id
      WHERE a.status='realizado' ORDER BY a.start_min DESC`);
    const seen = new Set(), out = [];
    for (const a of rows) {
      const k = a.client_id + ':' + a.category; if (seen.has(k)) continue; seen.add(k);
      const svc = E.getService(a.service_id), cyc = E.cycleFor(a.client_id, svc); if (!cyc) continue;
      const days = dayNum(today) - dayNum(a.date);
      const next = get(`SELECT a.* FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.client_id=? AND s.category=? AND a.status IN ('pendiente_sena','confirmado') AND a.start_min > ? ORDER BY a.start_min LIMIT 1`, [a.client_id, a.category, a.start_min]);
      const color = next ? 'reservada' : days >= cyc.cycle_days ? 'rojo' : days >= cyc.yellow_day ? 'amarillo' : 'verde';
      const job = get(`SELECT status, done_at, result FROM jobs WHERE dedupe_key=?`, ['maint:' + a.id]);
      const r = { client_id: a.client_id, name: [a.first_name, a.last_name].filter(Boolean).join(' ') || a.phone, phone: a.phone, service: a.service_name, pro: a.pro_name,
        done_date: a.date, days, ...cyc, color, notice_date: addDays(a.date, cyc.notice_day), due_date: addDays(a.date, cyc.cycle_days),
        next_appt: next ? `${prettyDate(next.date)} ${absTime(next.start_min)}` : null, job_status: job?.status || null, optin: !!a.followup_optin };
      if (weekOnly && (next || r.due_date < addDays(today, -14) || (r.notice_date >= weekEnd && r.color === 'verde'))) continue;
      out.push(r);
    }
    const order = { rojo: 0, amarillo: 1, verde: 2, reservada: 3 };
    return out.sort((a, b) => order[a.color] - order[b.color] || a.due_date.localeCompare(b.due_date));
  };

  // ----- Éveil Club -----
  E.listRewards = () => all('SELECT * FROM rewards ORDER BY sort');
  E.saveReward = r => { run('INSERT INTO rewards(id,name,active,sort) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, active=excluded.active', [r.id, r.name, r.active ?? 1, r.sort ?? 9]); return E.listRewards(); };
  // Si la clienta tiene mail y los mails están activos, la confirmación le llega por mail: no se repite por WhatsApp (cada mensaje de Meta cuesta)
  // Mensajes de WhatsApp que ya salieron hace poco a esta conversación (para no repetir y no gastar de más)
  E.recentTpl = (convId, tpl, mins) => !!get('SELECT 1 FROM messages WHERE conversation_id=? AND direction=\'out\' AND template=? AND created_at>=?', [convId, tpl, E.now() - mins]);
  // Turnos activos de la clienta en el mismo día (si vino a hacerse dos servicios, va UN solo mensaje)
  E.sameDayAppts = a => all(apptSQL + ` WHERE a.client_id=? AND a.date=? AND a.deleted_at IS NULL AND a.status IN ('pendiente_sena','confirmado') ORDER BY a.start_min, a.id`, [a.client_id, a.date]).map(withMoney);
  E.notifySena = apptId => {
    const b = E.getAppt(apptId); if (!b || E.emailCovers(b.client_id)) return false;
    const conv = E.convForClient(b.client_id); if (E.recentTpl(conv.id, 'eveil_sena_confirmada', 60)) return false;
    const day = E.sameDayAppts(b); const first = day[0] || b;
    const svcs = [...new Set((day.length ? day : [b]).map(x => lc(x.service_name)))].join(' y ');
    const when = humanSlot(first.start_min, E.now());
    return E.sendToConv(conv.id, { author: 'auto', text: `¡Recibimos tu seña${b.first_name ? ', ' + b.first_name : ''}! 🙌 Tu turno de ${svcs} ${when} ya quedó *confirmado*. ¡Te esperamos!`,
      template: 'eveil_sena_confirmada', params: [b.first_name || '', svcs, when] });
  };
  E.emailCovers = clientId => { const c = get('SELECT email FROM clients WHERE id=?', [clientId]); return !!(E.settings().email_live && c && /@/.test(c.email || '')); };
  E.clubStatus = clientId => {
    const S = E.settings(); const c = get('SELECT club_member FROM clients WHERE id=?', [clientId]);
    const total = get('SELECT COUNT(*) n FROM stamps WHERE client_id=?', [clientId]).n;
    const used = get('SELECT COALESCE(SUM(stamps_used),0) n FROM redemptions WHERE client_id=?', [clientId]).n;
    const available = total - used;
    const active = E.listRewards().filter(r => r.active);
    const options = S.reward_mode === 'single' ? active.filter(r => r.id === S.single_reward) : active;
    const redemptions = all('SELECT r.*, w.name AS reward_name FROM redemptions r JOIN rewards w ON w.id=r.reward_id WHERE client_id=? ORDER BY redeemed_at DESC', [clientId]);
    return { member: !!c?.club_member, total, used, available, needed: S.stamps_needed, can_redeem: available >= S.stamps_needed && options.length > 0, options, mode: S.reward_mode, redemptions };
  };
  E.redeem = ({ clientId, rewardId, appointmentId }) => db.tx(() => {
    const st = E.clubStatus(clientId);
    if (!st.member) return { ok: false, reason: 'NO_ES_MIEMBRO' };
    if (st.available < st.needed) return { ok: false, reason: 'SELLOS_INSUFICIENTES' };
    if (!st.options.some(o => o.id === rewardId)) return { ok: false, reason: 'PREMIO_NO_DISPONIBLE' };
    const a = get('SELECT * FROM appointments WHERE id=? AND client_id=?', [appointmentId, clientId]);
    if (!a || ['cancelado', 'ausente'].includes(a.status)) return { ok: false, reason: 'TURNO_INVALIDO' };
    try { run('INSERT INTO redemptions(client_id, reward_id, appointment_id, stamps_used, redeemed_at) VALUES(?,?,?,?,?)', [clientId, rewardId, appointmentId, st.needed, E.now()]); }
    catch (e) { if (/UNIQUE/.test(e.message)) return { ok: false, reason: 'TURNO_YA_USADO' }; throw e; }
    return { ok: true, club: E.clubStatus(clientId) };
  });

  // ----- conversaciones / mensajes -----
  E.convForClient = clientId => {
    let c = get('SELECT * FROM conversations WHERE client_id=?', [clientId]);
    if (!c) { run('INSERT OR IGNORE INTO conversations(client_id, state, updated_at) VALUES(?,?,?)', [clientId, '{}', E.now()]); c = get('SELECT * FROM conversations WHERE client_id=?', [clientId]); }
    return { ...c, state: JSON.parse(c.state || '{}') };
  };
  E.getConv = id => { const c = get('SELECT * FROM conversations WHERE id=?', [id]); return c && { ...c, state: JSON.parse(c.state || '{}') }; };
  E.saveState = (convId, state) => run('UPDATE conversations SET state=?, updated_at=? WHERE id=?', [JSON.stringify(state), E.now(), convId]);
  E.recordInbound = (phone, text, waProfile, waId) => {
    const client = E.upsertClientByPhone(phone, { wa_profile: waProfile });
    if (waProfile && !client.wa_profile) run('UPDATE clients SET wa_profile=? WHERE id=?', [waProfile, client.id]);
    const conv = E.convForClient(client.id);
    if (waId && get('SELECT 1 FROM messages WHERE wa_id=?', [waId])) return { duplicate: true, conv, client }; // Meta reintenta webhooks
    run('INSERT INTO messages(conversation_id, direction, author, body, status, wa_id, created_at) VALUES(?,?,?,?,?,?,?)', [conv.id, 'in', 'clienta', text, 'recibido', waId || null, E.now()]);
    // Si pasaron más de 8 h desde el último mensaje, arranca una consulta nueva (se olvida servicio, horarios ofrecidos, etc.)
    if (conv.last_in != null && E.now() - conv.last_in > 8 * 60) { const st = E.getConv(conv.id).state || {};
      for (const k of ['serviceId', 'proId', 'offered', 'catMenu', 'wantQ', 'unknown', 'confirmFirst', 'pendingName']) delete st[k]; E.saveState(conv.id, st); }
    run('UPDATE conversations SET last_in=?, updated_at=? WHERE id=?', [E.now(), E.now(), conv.id]);
    return { conv: E.getConv(conv.id), client: get('SELECT * FROM clients WHERE id=?', [client.id]) };
  };
  E.inWindow = conv => conv.last_in != null && E.now() - conv.last_in < 24 * 60;
  // Dentro de 24 h: texto libre. Fuera: sólo plantilla aprobada.
  E.humanize = t => String(t).replace(/[¿¡]+\s*/g, '').replace(/(?:💛|🧡|💜|💙|💚|❤️|❤|♥️)/gu, '🤍').replace(/\*\*(.+?)\*\*/g, '*$1*');
  E.sendToConv = (convId, { text, author = 'lia', template = null, params = null, jobId = null, image = null }) => {
    const conv = E.getConv(convId); const S = E.settings();
    if (get('SELECT phone_valid FROM clients WHERE id=?', [conv.client_id])?.phone_valid === 0) {
      run('INSERT INTO messages(conversation_id, direction, author, body, status, created_at) VALUES(?,?,?,?,?,?)', [convId, 'out', author, text, 'sin_telefono_valido', E.now()]);
      return { ok: false, reason: 'SIN_TELEFONO' };
    }
    const inside = E.inWindow(conv);
    // Alba y los mensajes automáticos escriben como una persona por WhatsApp: sin ¿ ni ¡ de apertura
    if (author !== 'recepcion' && text) text = E.humanize(text);
    let body = text, tpl = null;
    if (!inside) {
      if (!template) { run('INSERT INTO messages(conversation_id, direction, author, body, status, created_at) VALUES(?,?,?,?,?,?)', [convId, 'out', author, text, 'bloqueado_fuera_de_ventana', E.now()]); return { ok: false, reason: 'FUERA_DE_VENTANA' }; }
      tpl = template; body = renderTemplate(template, params, TEMPLATES[template] ? null : E.broadcastTemplateBody?.(Number(String(template).split('_').pop())));
    }
    const status = S.wa_live ? 'pendiente_envio' : 'simulado';
    const id = run('INSERT INTO messages(conversation_id, direction, author, body, template, template_params, status, job_id, created_at, media_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [convId, 'out', author, body, tpl, tpl ? JSON.stringify(params) : null, status, jobId, E.now(), image]).lastId;
    run('UPDATE conversations SET last_out=?, updated_at=? WHERE id=?', [E.now(), E.now(), convId]);
    opts.onOutbound && opts.onOutbound(id);
    return { ok: true, id, template: tpl, body };
  };
  E.messages = convId => all('SELECT * FROM messages WHERE conversation_id=? ORDER BY id', [convId]);
  E.inbox = () => all(`SELECT v.*, c.first_name, c.last_name, c.phone, c.wa_profile,
      (SELECT body FROM messages m WHERE m.conversation_id=v.id ORDER BY id DESC LIMIT 1) AS last_body
      FROM conversations v JOIN clients c ON c.id=v.client_id ORDER BY v.updated_at DESC`).map(v => ({ ...v, state: undefined, name: [v.first_name, v.last_name].filter(Boolean).join(' ') || v.wa_profile || '+' + v.phone }));
  E.handoff = (convId, reason) => { run('UPDATE conversations SET paused=1, handoff_reason=?, attention=?, updated_at=? WHERE id=?', [reason, 'Derivada a recepción', E.now(), convId]); E.cancelConsulta(convId, 'recepción tomó el caso'); return true; };
  E.resumeConv = convId => { run(`UPDATE conversations SET paused=0, handoff_reason=NULL, attention=NULL, state=json_set(COALESCE(state,'{}'), '$.unknown', 0) WHERE id=?`, [convId]); return true; };
  E.setAttention = (convId, text) => run('UPDATE conversations SET attention=? WHERE id=?', [text, convId]);
  E.staffSend = (convId, text) => { run('UPDATE conversations SET paused=1, attention=NULL WHERE id=?', [convId]); E.cancelConsulta(convId, 'recepción tomó el caso'); return E.sendToConv(convId, { text, author: 'recepcion' }); };

  // ----- tareas programadas (idempotentes) -----
  E.schedule = ({ kind, key, client_id, appointment_id = null, service_id = null, conversation_id = null, due_at }) =>
    run('INSERT OR IGNORE INTO jobs(kind, dedupe_key, client_id, appointment_id, service_id, conversation_id, due_at, created_at) VALUES(?,?,?,?,?,?,?,?)',
      [kind, key, client_id, appointment_id, service_id, conversation_id, due_at, E.now()]).changes === 1;
  E.markIntent = convId => {
    const conv = E.getConv(convId); const S = E.settings();
    let intent = conv.intent_at;
    if (!intent || E.now() - intent > 7 * DAY) { intent = E.now(); run('UPDATE conversations SET intent_at=? WHERE id=?', [intent, convId]); }
    E.schedule({ kind: 'consulta', key: `consulta:${convId}:${intent}`, client_id: conv.client_id, conversation_id: convId, due_at: E.outOfQuiet(intent + S.consulta_followup_hours * 60) });
  };
  // No escribir de noche: si cae en horario de silencio, pasa a la mañana
  E.outOfQuiet = t => { const S = E.settings(), m = ((t % DAY) + DAY) % DAY, f = hm(S.quiet_from), to = hm(S.quiet_to);
    if (m >= f) return toAbs(addDays(absDate(t), 1), S.quiet_to); if (m < to) return toAbs(absDate(t), S.quiet_to); return t; };
  E.cancelConsulta = (convId, why) => run(`UPDATE jobs SET status='cancelado', result=?, done_at=? WHERE kind IN ('consulta','consulta2','consulta3') AND conversation_id=? AND status='programado'`, [why, E.now(), convId]);
  E.clearIntent = convId => { E.cancelConsulta(convId, 'reservó'); run('UPDATE conversations SET intent_at=NULL WHERE id=?', [convId]); };
  E.listJobs = (limit = 100) => all(`SELECT j.*, c.first_name, c.last_name, c.phone FROM jobs j LEFT JOIN clients c ON c.id=j.client_id ORDER BY j.due_at DESC LIMIT ?`, [limit]);

  const hasFutureBooking = (clientId, category, since) => !!get(`SELECT 1 FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.client_id=? AND a.status IN ('pendiente_sena','confirmado')
    ${category ? 'AND s.category=?' : ''} AND (a.start_min >= ? OR a.created_at >= ?)`, category ? [clientId, category, E.now(), since] : [clientId, E.now(), since]);
  const slotsText = s => { const n = E.now(); if (s.length < 2) return `${humanSlot(s[0].start, n)} con ${s[0].proName}`;
    const sameDay = absDate(s[0].start) === absDate(s[1].start);
    if (s[0].proName === s[1].proName) return sameDay ? `${humanSlot(s[0].start, n)} o a las ${hourLabel(s[1].start)} con ${s[0].proName}` : `${humanSlot(s[0].start, n)} o ${humanSlot(s[1].start, n)} con ${s[0].proName}`;
    return `${humanSlot(s[0].start, n)} con ${s[0].proName}, o ${humanSlot(s[1].start, n)} con ${s[1].proName}`; };
  E.slotLabel = start => humanSlot(start, E.now());
  E.slotsText = slotsText;

  const handlers = E.coreHandlers = {
    maintenance(j) {
      const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const svc = E.getService(j.service_id);
      if (!c.followup_optin) return ['omitido', 'no acepta seguimientos'];
      const appt = get('SELECT * FROM appointments WHERE id=?', [j.appointment_id]);
      if (hasFutureBooking(c.id, svc.category, appt.completed_at || 0)) return ['omitido', 'ya tiene nueva cita'];
      if (get(`SELECT 1 FROM jobs WHERE kind='maintenance' AND appointment_id=? AND status='enviado'`, [j.appointment_id])) return ['omitido', 'aviso ya enviado'];
      const conv = E.convForClient(c.id);
      const off = E.offerSlots({ serviceId: svc.id, clientId: c.id, fromDate: absDate(E.now()) });
      const days = dayNum(absDate(E.now())) - dayNum(appt.date);
      const nombre = c.first_name || '';
      let text, opciones;
      if (off.slots.length) { opciones = slotsText(off.slots); text = `¡Hola${nombre ? ', ' + nombre : ''}! ¿Cómo estás? Ya pasaron ${days} días de tu ${lc(svc.name)} ${catEmoji(svc.category)} Para que te siga quedando impecable, ¿te agendo el mantenimiento? Tengo ${opciones}.`; }
      else { opciones = 'en los próximos días'; text = `¡Hola${nombre ? ', ' + nombre : ''}! ¿Cómo estás? Ya pasaron ${days} días de tu ${lc(svc.name)} ${catEmoji(svc.category)} ¿Qué día te queda cómodo para el mantenimiento? Así te busco un lugar.`; }
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_mantenimiento', params: [nombre, String(days), lc(svc.name), opciones], jobId: j.id });
      E.saveState(conv.id, { ...conv.state, serviceId: svc.id, offered: off.slots, origin: 'mantenimiento', awaitingName: false });
      return ['enviado', (r.template ? 'plantilla ' + r.template : 'texto') + ` · ${off.slots.length} horario(s)`];
    },
    review(j) {
      // Seguimiento a los 2-3 días: primero se pregunta cómo le fue; la reseña y el club van después en la charla (los maneja Alba según la respuesta)
      if (E.settings().review_followup !== false && j.appointment_id) { const a = E.getAppt(j.appointment_id); const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]);
        if (a && c) { const conv = E.convForClient(c.id); const days = Math.max(1, Math.round((E.now() - a.start_min) / 1440));
          const svc = (E.apptServices ? E.apptServices(a).map(x => x.name) : [a.service_name]).join(' + ').toLowerCase();
          const body = `Hace ${days === 1 ? 'un día' : days + ' días'} te hiciste ${svc} con ${a.pro_name} 🤍 ¿Cómo te quedó? ¿Qué te pareció la experiencia?`;
          E.saveState(conv.id, { ...conv.state, followup: { apptId: a.id, service: svc, pro: a.pro_name, days, at: E.now() } });
          const r = E.sendToConv(conv.id, { text: `¡Hola${c.first_name ? ', ' + c.first_name : ''}! ¿Cómo estás? ${body}`, author: 'auto', template: 'eveil_seguimiento', params: [c.first_name || '', body], jobId: j.id });
          return ['enviado', 'seguimiento ' + (r.template ? 'plantilla ' + r.template : 'texto')]; } }
      const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const S = E.settings(); const st = E.clubStatus(c.id);
      const club = st.member && st.available === 0 && st.redemptions.length ? '¡Que disfrutes tu premio del Éveil Club! 🎁 Con tu próxima visita arrancás una tarjeta nueva.'
        : st.member ? S.review_club_member.replace('{sellos}', Math.min(st.available, st.needed)).replace('{meta}', st.needed) + (st.can_redeem ? ' ¡Ya tenés tu premio para la próxima visita! 🎁' : '') : S.review_club_invite;
      const text = S.review_message.replace('{nombre}', c.first_name || '').replace('{link}', S.google_review_url).replace('{club}', club);
      const conv = E.convForClient(c.id);
      if (!st.member) E.saveState(conv.id, { ...conv.state, clubInvite: true });
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_resena', params: [c.first_name || '', S.google_review_url, club], jobId: j.id });
      return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
    },
    reminder(j) {
      const a = E.getAppt(j.appointment_id); const S = E.settings();
      if (!a || !['pendiente_sena', 'confirmado'].includes(a.status)) return ['omitido', 'el turno ya no está activo'];
      if (!j.dedupe_key.endsWith(':' + a.start_min)) return ['omitido', 'el turno se movió (hay otro recordatorio)'];
      const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]); const conv = E.convForClient(c.id);
      const when = humanSlot(a.start_min, E.now());
      const sena = a.status === 'pendiente_sena' ? `Ah, la seña de ${money(a.deposit_amount)} todavía nos figura pendiente (alias ${S.bank_alias}).` : '';
      const text = `¡Hola${c.first_name ? ', ' + c.first_name : ''}! Te escribo para recordarte que ${when} te esperamos para tu ${lc(a.service_name)} con ${a.pro_name} 🤍 Estamos en ${S.address}. ${sena ? sena + ' ' : ''}Si te surge algo, avisanos por acá así lo reacomodamos.`;
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_recordatorio', params: [c.first_name || '', lc(a.service_name), when, a.pro_name, S.address, sena || '¡Ya está todo listo!'], jobId: j.id });
      return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
    },
    noshow(j) {
      const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const svc = E.getService(j.service_id);
      if (!c.followup_optin) return ['omitido', 'no acepta seguimientos'];
      if (hasFutureBooking(c.id, null, j.created_at)) return ['omitido', 'ya reprogramó'];
      const conv = E.convForClient(c.id);
      const off = E.offerSlots({ serviceId: svc.id, clientId: c.id });
      const opciones = off.slots.length ? slotsText(off.slots) : null;
      const nombre = c.first_name || '';
      const text = `¡Hola${nombre ? ', ' + nombre : ''}! Hoy te esperábamos para tu ${lc(svc.name)} y no llegaste, ¿está todo bien? 🤍 ` + (opciones ? `Si querés lo reprogramamos: tengo ${opciones}.` : '¿Qué día te queda bien para reprogramarlo?');
      E.saveState(conv.id, { ...conv.state, serviceId: svc.id, offered: off.slots, origin: 'ausente' });
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_ausente', params: [nombre, lc(svc.name), opciones || 'esta semana'], jobId: j.id });
      return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
    },
    recontacto(j) {
      const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]);
      if (!c.followup_optin) return ['omitido', 'no acepta seguimientos'];
      const conv = E.convForClient(c.id); const svc = conv.state.serviceId && E.getService(conv.state.serviceId);
      const nombre = c.first_name || '';
      const off = svc ? E.offerSlots({ serviceId: svc.id, clientId: c.id }) : { slots: [] };
      const opciones = off.slots.length ? slotsText(off.slots) : null;
      const text = svc ? `¡Hola${nombre ? ', ' + nombre : ''}! ¿Cómo estás? Te escribo de Éveil porque hace unos días nos consultaste por ${lc(svc.name)} 😊 ` + (opciones ? `Esta semana tengo ${opciones}, ¿te guardo alguno?` : '¿Qué día te quedaría cómodo? Así te busco un lugar.')
        : `¡Hola${nombre ? ', ' + nombre : ''}! ¿Cómo estás? Te escribo de Éveil 😊 Si tenés ganas de darte una vuelta, contame qué te gustaría hacerte y te paso horarios.`;
      E.saveState(conv.id, { ...conv.state, offered: off.slots, origin: 'recontacto' });
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_recontacto', params: [nombre, svc ? lc(svc.name) : 'un turno', opciones || 'esta semana'], jobId: j.id });
      return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
    },
    consulta(j) {
      const conv = E.getConv(j.conversation_id); const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const S = E.settings();
      if (conv.paused) return ['omitido', 'recepción tomó el caso'];
      if (!c.followup_optin) return ['omitido', 'pidió que no la contacten'];
      if (hasFutureBooking(c.id, null, j.created_at)) return ['omitido', 'ya reservó'];
      if (conv.state.thinking && !S.followup_after_think) return ['omitido', 'dijo que lo iba a pensar'];
      const svc = conv.state.serviceId && E.getService(conv.state.serviceId);
      if (!svc) return ['omitido', 'sin servicio definido'];
      const off = E.offerSlots({ serviceId: svc.id, clientId: c.id, proId: conv.state.proId || null });
      const opciones = off.slots.length ? slotsText(off.slots) : null;
      const text = opciones ? `¡Hola${c.first_name ? ', ' + c.first_name : ''}! ¿Pudiste pensar lo de tu ${lc(svc.name)}? Me quedan ${opciones}, ¿te reservo alguno? 😊`
        : `¡Hola${c.first_name ? ', ' + c.first_name : ''}! ¿Pudiste pensar lo de tu ${lc(svc.name)}? Decime qué día te queda cómodo y te busco un lugar 😊`;
      E.saveState(conv.id, { ...conv.state, offered: off.slots, followupSent: true });
      // cadencia de seguimiento: a las 24-48 h un dato de valor nuevo, a los 4-5 días un cierre suave (cada uno se cancela si reserva o pide que no le escriban)
      E.schedule({ kind: 'consulta2', key: `consulta2:${conv.id}:${conv.intent_at}`, client_id: c.id, conversation_id: conv.id, due_at: E.outOfQuiet(E.now() + 36 * 60) });
      const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_consulta', params: [c.first_name || '', lc(svc.name), opciones || 'esta semana'], jobId: j.id });
      return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
    },
  };
  // Cada tarea se "reclama" con un UPDATE condicional: aunque corran dos procesos a la vez, sólo uno la ejecuta.
  E.runJobs = () => {
    const due = all(`SELECT * FROM jobs WHERE status='programado' AND due_at<=? ORDER BY due_at`, [E.now()]);
    const done = [];
    for (const j of due) {
      if (run(`UPDATE jobs SET status='procesando', attempts=attempts+1 WHERE id=? AND status='programado'`, [j.id]).changes !== 1) continue;
      try {
        const [status, result] = db.tx(() => get('SELECT 1 FROM messages WHERE job_id=?', [j.id]) ? ['omitido', 'mensaje ya enviado (reintento)'] : (E.extraHandlers[j.kind] || handlers[j.kind])(j));
        run('UPDATE jobs SET status=?, result=?, done_at=? WHERE id=?', [status, result, E.now(), j.id]);
        done.push({ id: j.id, kind: j.kind, status, result });
      } catch (e) { run(`UPDATE jobs SET status='error', result=?, done_at=? WHERE id=?`, [String(e.message), E.now(), j.id]); done.push({ id: j.id, kind: j.kind, status: 'error', result: e.message }); }
    }
    return done;
  };
  E.retryJob = id => run(`UPDATE jobs SET status='programado' WHERE id=? AND status='error'`, [id]).changes === 1;


  // ======================= COBROS, CAJA, VENTAS, REPORTES =======================
  const PAY_IN = "('sena','saldo','propina','venta','ajuste')";
  E.addPayment = ({ appointment_id = null, sale_id = null, client_id = null, pro_id = null, kind, method = 'efectivo', amount, note = '' }) =>
    run('INSERT INTO payments(appointment_id, sale_id, client_id, pro_id, kind, method, amount, note, day, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [appointment_id, sale_id, client_id, pro_id, kind, method, Math.round(Number(amount) || 0), note, absDate(E.now()), E.now()]).lastId;
  E.cashPrice = n => Math.round(n * (100 - E.settings().cash_discount) / 100);
  // Los diseños (French, efectos, relieves, nail art) no tienen descuento en efectivo: mismo precio pague como pague
  E.isDesign = svc => !!svc && ((svc.nail_art_level || 0) > 0 || /dise[ñn]o|french|efecto|aurora|relieve|3d|nail ?art|deco/i.test(svc.name || ''));
  E.cashOf = svc => E.isDesign(svc) ? svc.price : E.cashPrice(svc.price);
  // Precio de lista (servicio + extras), precio efectivo, lo cobrado y los dos saldos
  E.apptMoney = a => {
    const items = all('SELECT i.*, s.name, s.nail_art_level FROM appointment_items i JOIN services s ON s.id=i.service_id WHERE appointment_id=? ORDER BY i.id', [a.id]);
    const list = (a.price || 0) + items.reduce((t, i) => t + i.price, 0);
    const mainSvc = get('SELECT * FROM services WHERE id=?', [a.service_id]);
    const designs = (mainSvc && E.isDesign(mainSvc) ? (a.price || 0) : 0) + items.filter(i => E.isDesign(i)).reduce((t, i) => t + i.price, 0);
    const cash = E.cashPrice(list - designs) + designs;
    const paid = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE appointment_id=? AND kind IN ('sena','saldo','gift')`, [a.id]).n;
    const tips = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE appointment_id=? AND kind='propina'`, [a.id]).n;
    // si el saldo se pagó en efectivo con el descuento, el turno queda saldado; ausentes y cancelados no deben nada
    const cashSaldo = get(`SELECT 1 FROM payments WHERE appointment_id=? AND kind='saldo' AND method='efectivo' LIMIT 1`, [a.id]);
    const closed = ['ausente', 'cancelado'].includes(a.status) || (cashSaldo && paid >= cash);
    return { items, list_total: list, cash_total: cash, paid, tips, balance: closed ? 0 : Math.max(0, list - paid), balance_cash: closed ? 0 : Math.max(0, cash - paid) };
  };
  E.addItem = (apptId, serviceId) => { const s = E.getService(serviceId); run('INSERT INTO appointment_items(appointment_id, service_id, price, created_at) VALUES(?,?,?,?)', [apptId, serviceId, s.price, E.now()]); return E.getAppt(apptId); };
  E.removeItem = itemId => { run('DELETE FROM appointment_items WHERE id=?', [itemId]); return true; };
  // Cobrar el saldo (+ propina opcional) y marcar asistió en un solo paso
  E.checkout = ({ id, amount = null, method = 'efectivo', tip = 0, tipMethod = null, notes = null }) => db.tx(() => {
    const a = E.getAppt(id); if (!a) return { ok: false, reason: 'NO_EXISTE' };
    if (!['pendiente_sena', 'confirmado'].includes(a.status)) return { ok: false, reason: 'YA_' + a.status.toUpperCase() };
    const due = method === 'efectivo' ? a.balance_cash : a.balance;
    const amt = amount == null ? due : Number(amount);
    if (amt > 0) E.addPayment({ appointment_id: id, client_id: a.client_id, pro_id: a.pro_id, kind: 'saldo', method, amount: amt });
    if (Number(tip) > 0) E.addPayment({ appointment_id: id, client_id: a.client_id, pro_id: a.pro_id, kind: 'propina', method: tipMethod || method, amount: tip });
    return E.completeAppt(id, notes);
  });
  E.addCashMove = ({ kind = 'retiro', amount, method = 'efectivo', note = '' }) => E.addPayment({ kind, method, amount: kind === 'retiro' ? -Math.abs(amount) : amount, note });
  // Caja diaria: se "abre" y "cierra" sola con los movimientos del día
  E.dailyCash = day => {
    const rows = all(`SELECT p.*, c.first_name, c.last_name, pr.name AS pro_name, s.name AS service_name, pd.name AS product_name FROM payments p
      LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN professionals pr ON pr.id=p.pro_id LEFT JOIN appointments a ON a.id=p.appointment_id
      LEFT JOIN services s ON s.id=a.service_id LEFT JOIN sales sl ON sl.id=p.sale_id LEFT JOIN products pd ON pd.id=sl.product_id WHERE p.day=? ORDER BY p.id`, [day]);
    const byMethod = {}; for (const r of rows) byMethod[r.method] = (byMethod[r.method] || 0) + r.amount;
    const opening = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE method='efectivo' AND day<?`, [day]).n;
    return { day, rows, byMethod, total: rows.reduce((t, r) => t + r.amount, 0), cash_opening: opening, cash_closing: opening + (byMethod.efectivo || 0) };
  };
  // Productos y ventas
  E.listProducts = () => all('SELECT p.*, (SELECT COALESCE(SUM(qty),0) FROM sales WHERE product_id=p.id) AS sold FROM products p ORDER BY active DESC, name');
  E.saveProduct = p => { if (p.id) run('UPDATE products SET name=?, price=?, stock=?, active=? WHERE id=?', [p.name, p.price, p.stock, p.active ?? 1, p.id]); else run('INSERT INTO products(name, price, stock, active, example) VALUES(?,?,?,?,?)', [p.name, p.price, p.stock || 0, 1, p.example || 0]); return E.listProducts(); };
  E.sellProduct = ({ productId, qty = 1, method = 'efectivo', clientId = null, proId = null }) => db.tx(() => {
    const pr = get('SELECT * FROM products WHERE id=?', [productId]); if (!pr) return { ok: false, reason: 'NO_EXISTE' };
    if (pr.stock < qty) return { ok: false, reason: 'SIN_STOCK' };
    run('UPDATE products SET stock=stock-? WHERE id=?', [qty, productId]);
    const sid = run('INSERT INTO sales(product_id, qty, unit_price, client_id, pro_id, method, day, created_at) VALUES(?,?,?,?,?,?,?,?)', [productId, qty, pr.price, clientId, proId, method, absDate(E.now()), E.now()]).lastId;
    E.addPayment({ sale_id: sid, client_id: clientId, pro_id: proId, kind: 'venta', method, amount: pr.price * qty });
    return { ok: true, stock: pr.stock - qty };
  });
  E.salesReport = ({ from, to }) => {
    const products = all(`SELECT p.id, p.name, p.stock, p.price, COALESCE(SUM(s.qty),0) units, COALESCE(SUM(s.qty*s.unit_price),0) total FROM products p
      LEFT JOIN sales s ON s.product_id=p.id AND s.day>=? AND s.day<=? WHERE p.active=1 GROUP BY p.id ORDER BY units DESC, p.name`, [from, to]);
    const sellers = all(`SELECT pr.id, pr.name, COALESCE(SUM(s.qty),0) units, COALESCE(SUM(s.qty*s.unit_price),0) total FROM professionals pr
      LEFT JOIN sales s ON s.pro_id=pr.id AND s.day>=? AND s.day<=? WHERE pr.active=1 GROUP BY pr.id ORDER BY total DESC`, [from, to]);
    // Clientas que más compraron PRODUCTOS (nada que ver con servicios)
    const topClients = all(`SELECT c.id, c.first_name, c.last_name, SUM(s.qty) units, SUM(s.qty*s.unit_price) total FROM sales s JOIN clients c ON c.id=s.client_id
      WHERE s.day>=? AND s.day<=? GROUP BY c.id ORDER BY total DESC, units DESC LIMIT 5`, [from, to]).map(c => ({ ...c, name: [c.first_name, c.last_name].filter(Boolean).join(' ') }));
    return { products, sellers, units: products.reduce((t, p) => t + p.units, 0), total: products.reduce((t, p) => t + p.total, 0),
      top: { sellers: sellers.filter(x => x.units).slice(0, 5), products: products.filter(x => x.units).slice(0, 5), clients: topClients } };
  };
  // Minutos disponibles de una profesional en un día (todas sus categorías)
  E.availableMinutes = (proId, d) => merge([...new Set(E.listCategories().map(c => c.hours_as || c.id))].flatMap(c => E.windows(proId, d, c))).reduce((t, [s, e]) => t + e - s, 0);
  E.report = ({ from, to }) => {
    const S = E.settings();
    const appts = all(`SELECT a.*, p.commission_pct FROM appointments a JOIN professionals p ON p.id=a.pro_id WHERE a.date>=? AND a.date<=?`, [from, to]).map(a => ({ ...a, ...E.apptMoney(a) }));
    const count = st => appts.filter(a => a.status === st).length;
    const status = { asistio: count('realizado'), asistira: count('confirmado'), pendientes: count('pendiente_sena'), no_asistio: count('ausente'), no_asistira: count('cancelado'), total: appts.length };
    const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    const pros = all('SELECT * FROM professionals WHERE active=1 ORDER BY id').map(p => {
      const mine = appts.filter(a => a.pro_id === p.id);
      const live = mine.filter(a => ['pendiente_sena', 'confirmado', 'realizado'].includes(a.status));
      const booked = live.reduce((t, a) => t + a.end_min - a.start_min, 0);
      const avail = days.reduce((t, d) => t + E.availableMinutes(p.id, d), 0);
      const done = mine.filter(a => a.status === 'realizado');
      const pct = p.commission_pct ?? 40;
      const tips = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind='propina' AND pro_id=? AND day>=? AND day<=?`, [p.id, from, to]).n;
      return { id: p.id, name: p.name, turnos: live.length, ocupacion: avail ? Math.round(booked / avail * 100) : 0, horas: Math.round(booked / 6) / 10, horas_disponibles: Math.round(avail / 6) / 10,
        proyectado: live.reduce((t, a) => t + a.list_total, 0), cobrado: mine.reduce((t, a) => t + a.paid, 0),
        comision_pct: pct, comision: Math.round(done.reduce((t, a) => t + a.cash_total, 0) * pct / 100), propinas: tips };
    });
    // Top clientas por SERVICIOS: turnos del mes que no se cancelaron ni faltó (igual que el ranking de la turnera anterior)
    const byClient = new Map();
    for (const a of appts.filter(a => ['realizado', 'confirmado', 'pendiente_sena'].includes(a.status) && a.client_id)) {
      const k = a.status === 'realizado' ? 'vino' : 'agendado';
      const c = byClient.get(a.client_id) || { id: a.client_id, visitas: 0, vino: 0, agendado: 0, total: 0, svc: {} };
      c.visitas++; c[k]++; c.total += a.list_total;
      const sv = E.getService(a.service_id); if (sv) c.svc[sv.name] = (c.svc[sv.name] || 0) + 1;
      byClient.set(a.client_id, c);
    }
    const topClientes = [...byClient.values()].sort((a, b) => b.visitas - a.visitas || b.total - a.total).slice(0, 5).map(c => {
      const cl = get('SELECT first_name, last_name FROM clients WHERE id=?', [c.id]) || {};
      const fav = Object.entries(c.svc).sort((a, b) => b[1] - a[1])[0];
      return { id: c.id, name: [cl.first_name, cl.last_name].filter(Boolean).join(' '), visitas: c.visitas, vino: c.vino, agendado: c.agendado, total: c.total, servicio: fav ? fav[0] : '' };
    });
    const sum = k => pros.reduce((t, p) => t + p[k], 0);
    const availAll = pros.reduce((t, p) => t + p.horas_disponibles, 0), bookedAll = sum('horas');
    const ventas = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind='venta' AND day>=? AND day<=?`, [from, to]).n;
    const ingresos = get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind IN ${PAY_IN} AND day>=? AND day<=?`, [from, to]).n;
    const retiros = -get(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE kind='retiro' AND day>=? AND day<=?`, [from, to]).n;
    const comisiones = sum('comision'), propinas = sum('propinas');
    return { from, to, status, top_clientes: topClientes, pros: pros.sort((a, b) => b.ocupacion - a.ocupacion),
      global: { turnos: sum('turnos'), ocupacion: availAll ? Math.round(bookedAll / availAll * 100) : 0, proyectado: sum('proyectado'), cobrado: sum('cobrado'), comisiones, propinas },
      caja: { ingresos, ventas, egresos: comisiones + propinas, comisiones, propinas, ganancia: ingresos - comisiones - propinas, retiros } };
  };
  E.yearChart = year => Array.from({ length: 12 }, (_, m) => {
    const from = `${year}-${String(m + 1).padStart(2, '0')}-01`, to = `${year}-${String(m + 1).padStart(2, '0')}-31`;
    const r = {}; for (const x of all('SELECT status, COUNT(*) n FROM appointments WHERE date>=? AND date<=? GROUP BY status', [from, to])) r[x.status] = x.n;
    return { month: m + 1, ...r };
  });
  // Cumpleaños y contactos sin turno
  E.birthdays = () => {
    const today = absDate(E.now()), y = Number(today.slice(0, 4));
    return all(`SELECT id, first_name, last_name, phone, birthdate FROM clients WHERE birthdate IS NOT NULL AND birthdate<>''`).map(c => {
      let next = `${y}${c.birthdate.slice(4)}`; if (next < today) next = `${y + 1}${c.birthdate.slice(4)}`;
      return { ...c, name: [c.first_name, c.last_name].filter(Boolean).join(' '), next, in_days: dayNum(next) - dayNum(today), age_turning: Number(next.slice(0, 4)) - Number(c.birthdate.slice(0, 4)) };
    }).sort((a, b) => a.in_days - b.in_days);
  };
  E.leads = () => all(`SELECT c.*, v.id AS conv_id, COALESCE(v.last_in, c.created_at) AS last_in, v.state, v.paused,
      (SELECT COUNT(*) FROM appointments a WHERE a.client_id=c.id AND a.status IN ('pendiente_sena','confirmado','realizado')) AS live_appts
      FROM clients c LEFT JOIN conversations v ON v.client_id=c.id
      WHERE (v.last_in IS NOT NULL OR c.source='registro_turnera') AND COALESCE(c.legacy_visits,0)=0 ORDER BY COALESCE(v.last_in, c.created_at) DESC`)
    .filter(c => !c.live_appts).map(c => { const st = JSON.parse(c.state || '{}'); const svc = st.serviceId && E.getService(st.serviceId);
      const last = get(`SELECT kind, status, done_at FROM jobs WHERE client_id=? AND kind IN ('consulta','recontacto') ORDER BY id DESC LIMIT 1`, [c.id]);
      return { id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.wa_profile || '', phone: c.phone, last_in: c.last_in, days: Math.floor((E.now() - c.last_in) / DAY),
        interest: svc ? svc.name : (c.source === 'registro_turnera' ? 'Se registró en la turnera anterior y no reservó' : null), optin: !!c.followup_optin && c.phone_valid !== 0, phone_valid: c.phone_valid !== 0,
        last_followup: last ? `${last.kind}: ${last.status}` : null }; });
  E.recontact = clientId => {
    const key = `recontacto:${clientId}:${absDate(E.now())}`;
    if (!E.schedule({ kind: 'recontacto', key, client_id: clientId, due_at: E.now() })) return { ok: false, reason: 'YA_PROGRAMADO_HOY' };
    const r = E.runJobs().find(j => j.kind === 'recontacto'); return { ok: r?.status === 'enviado', result: r?.result };
  };


  // ----- usuarios y permisos -----
  E.listUsers = () => all('SELECT id, name, role, pro_id, login, perms, active, agendas, email, (pin_hash IS NOT NULL) AS has_pin FROM users ORDER BY role, name').map(u => ({ ...u, perms: JSON.parse(u.perms || '{}') }));
  E.getUser = id => { const u = get('SELECT * FROM users WHERE id=?', [id]); return u && { ...u, perms: JSON.parse(u.perms || '{}') }; };
  E.userByLogin = login => { const u = get('SELECT * FROM users WHERE lower(login)=lower(?) AND active=1', [login]); return u && { ...u, perms: JSON.parse(u.perms || '{}') }; };
  E.saveUser = u => {
    const f = [u.name, u.role || 'profesional', u.pro_id || null, (u.login || '').trim() || null, JSON.stringify(u.perms || {}), u.active ?? 1];
    let id = u.id;
    if (id) run('UPDATE users SET name=?, role=?, pro_id=?, login=?, perms=?, active=? WHERE id=?', [...f, id]);
    else id = run('INSERT INTO users(name, role, pro_id, login, perms, active, created_at) VALUES(?,?,?,?,?,?,?)', [...f, E.now()]).lastId;
    if (u.pin_hash) run('UPDATE users SET pin_hash=? WHERE id=?', [u.pin_hash, id]);
    if (u.active === 0) run('DELETE FROM sessions WHERE user_id=?', [id]);
    return E.listUsers().find(x => x.id === id);
  };
  E.createSession = (token, userId, days = 30) => run('INSERT INTO sessions(token, user_id, expires_at) VALUES(?,?,?)', [token, userId, Date.now() + days * 864e5]);
  E.userBySession = token => { const s2 = get('SELECT * FROM sessions WHERE token=? AND expires_at>?', [token, Date.now()]); if (!s2) return null; const u = E.getUser(s2.user_id); return u && u.active ? u : null; };
  E.deleteSession = token => run('DELETE FROM sessions WHERE token=?', [token]);

  // ----- Google Calendar: turnos pendientes de sincronizar -----
  E.gcalPending = (limit = 50) => all(`SELECT a.*, c.first_name, c.last_name, s.name AS service_name, p.name AS pro_name, p.gcal_id FROM appointments a
    JOIN clients c ON c.id=a.client_id JOIN services s ON s.id=a.service_id JOIN professionals p ON p.id=a.pro_id WHERE a.gcal_dirty=1 AND a.date>=? ORDER BY a.id LIMIT ?`, [addDays(absDate(E.now()), -7), limit]).map(a => { const u = get('SELECT role, perms FROM users WHERE pro_id=? AND active=1 ORDER BY role LIMIT 1', [a.pro_id]);
      const show_money = !u || u.role === 'admin' || !!JSON.parse(u.perms || '{}').ver_montos; return { ...a, ...E.apptMoney(a), show_money }; });
  E.gcalDone = (id, eventId, calId) => run('UPDATE appointments SET gcal_dirty=0, gcal_event_id=?, gcal_cal_id=? WHERE id=?', [eventId, calId, id]);
  return extend7(extend6(extend5(extend4(extend3(extend(E))))));
}
