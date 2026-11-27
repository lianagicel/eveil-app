// Importador de la turnera anterior (exportaciones .tsv). Corre igual en el servidor y en el navegador.
// Reconoce cada archivo por sus columnas: clientes, últimos registrados, listado de turnos,
// ranking de servicios, recontacto (historial de visitas) y tasa de conversión.
import { toAbs, absDate, norm } from './engine.js';

export function parseTSV(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim());
  const head = lines.shift().split('\t').map(h => h.trim());
  return { head, rows: lines.map(l => { const c = l.split('\t'); const o = {}; head.forEach((h, i) => o[h] = (c[i] ?? '').trim()); return o; }) };
}
const kindOf = head => {
  const h = new Set(head);
  if (h.has('ID Turno') && h.has('Servicios')) return 'turnos';
  if (h.has('ID Servicio') && h.has('Descripción')) return 'servicios';
  if (h.has('clienteCodigo') && h.has('turno_fecha')) return 'recontacto';
  if (h.has('Convirtió')) return 'conversion';
  if (h.has('alta_fecha')) return 'registrados';
  if (h.has('codigo') && h.has('nacimiento') && h.has('debe_pagar')) return 'clientes';
  if (h.has('Dias') && h.has('nacimiento')) return 'cumpleanos';
  if (h.has('Agenda') && h.has('Ocupacion')) return 'rentabilidad';
  if (h.has('ID Usuario') && h.has('Cantidad Turnos')) return 'ranking_clientes';
  return null;
};

// Teléfono argentino → formato de WhatsApp (549 + área + número). Devuelve null si no es usable.
export function normPhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  const intl = d.startsWith('+'); d = d.replace(/\D/g, '');
  if (!d) return null;
  if (intl && !d.startsWith('54')) return d.length >= 10 ? d : null;       // extranjero con +
  if (d.startsWith('549') && d.length === 13) return d;
  if (d.startsWith('54') && !d.startsWith('549') && d.length === 12) return '549' + d.slice(2);
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.startsWith('15') && d.length === 10) d = '11' + d.slice(2);          // 15 xxxx-xxxx sin área → CABA
  if (d.startsWith('9') && d.length === 11) d = d.slice(1);
  if (d.length === 10 && !d.startsWith('0')) return '549' + d;
  return null;
}
const isoDate = s => { const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null); };
const titleName = s => String(s || '').trim().replace(/\s+/g, ' ');
const splitName = full => { const w = titleName(full).split(' '); return { first: w[0] || '', last: w.slice(1).join(' ') }; };

// Alias para que el asistente entienda cómo lo escriben las clientas + ciclo de mantenimiento
export const KNOWN = [
  [/^esmaltado semipermanente$/i, 'semi,semipermanente,esmaltado semi', [21, 15, 20]],
  [/^kapping con esmaltado/i, 'kapping,capping,kaping', [21, 15, 20]],
  [/^mantenimiento de kapping/i, 'mantenimiento de kapping,service de kapping,retoque de kapping', [21, 15, 20]],
  [/^mantenimiento de semipermanente/i, 'mantenimiento de semi,mantenimiento de semipermanente', [21, 15, 20]],
  [/^mantenimiento de esculpidas/i, 'mantenimiento de esculpidas,service de esculpidas', [21, 15, 20]],
  [/^soft gel/i, 'soft gel,softgel,soft', [21, 15, 20]],
  [/^esculpidas/i, 'esculpidas,esculpida,acrilicas', [21, 15, 20]],
  [/^belleza de manos con esmaltado tradicional/i, 'esmaltado tradicional,tradicional', null],
  [/^belleza de manos$/i, 'belleza de manos,manicura,manicuria', null],
  [/^belleza de pies con esmaltado semipermanente/i, 'semi en pies,semipermanente en pies,semi pies,pies semi', [28, 21, 25]],
  [/^belleza de pies con esmaltado tradicional/i, 'pies tradicional,tradicional en pies', null],
  [/^belleza de pies$/i, 'belleza de pies,pedicura,pedicuria', null],
  [/^esmaltado semipermanente en manos y pies/i, 'manos y pies,semi manos y pies,semi en manos y pies', [21, 15, 20]],
  [/^esmaltado tradicional en manos y pies/i, 'tradicional manos y pies', null],
  [/^perfilado de cejas con tinte/i, 'perfilado con tinte,tinte de cejas', [21, 15, 18]],
  [/^perfilado de cejas$/i, 'perfilado,cejas', [21, 15, 18]],
  [/^brow ritual/i, 'brow ritual,ritual', [42, 35, 40]],
  [/^laminado de cejas con botox/i, 'laminado,laminado de cejas', [42, 35, 40]],
  [/^laminado de cejas con tinte/i, 'laminado con tinte', [42, 35, 40]],
  [/^lifting de pestañas \+ nutrici/i, 'lifting,lifting de pestanas', [42, 35, 40]],
  [/^lifting de pestañas \+ tinte/i, 'lifting con tinte,lifting y tinte', [42, 35, 40]],
  [/pelo por pelo/i, 'pelo por pelo,extensiones,pxp', [21, 15, 20]],
  [/^limpieza facial/i, 'limpieza facial,facial', null],
  [/^retiro de otro/i, 'retiro,retiro de otro profesional', null],
  [/^retiro de nuestro/i, 'retiro de nuestro servicio', null],
];
const CAT_MAP = { 'manos': 'manos', 'pies': 'pies', 'cejas': 'cejas', 'pestañas': 'pestanas', 'pestanas': 'pestanas', 'combos (manos y pies)': 'combos', 'cosmetología': 'cosmetologia', 'cosmetologia': 'cosmetologia' };
const PRO_MAP = { rocio: 'Rocío', 'rocío': 'Rocío', bianca: 'Bianca', liana: 'Liana', cosmiatra: 'Cosmiatra' };

// Archivo de caja detalle: columnas flexibles (Fecha/Hora/Tipo/Concepto/Operador/Cliente/Cuenta/Importe)
const pickCol = (r, ...names) => { for (const n of names) for (const k of Object.keys(r)) if (norm(k) === norm(n)) return r[k]; return ''; };
const accountOf = s => { const n = norm(s); return /efectivo|caja/.test(n) ? 'efectivo' : /mercado|mp\b/.test(n) ? 'mercadopago' : /banco|transf|cbu|alias/.test(n) ? 'transferencia' : /tarjeta|debito|credito/.test(n) ? 'mercadopago' : 'efectivo'; };
const ATT = { 'asistio': 'realizado', 'no asistio': 'ausente', 'asistira': 'confirmado', 'no asistira': 'cancelado' };

export function importLegacy(E, files, { replaceCatalog = null, wipe = false, inferHours = null, today = null } = {}) {
  const T = {}; const R = { archivos: {}, clientes: 0, clientes_archivo: 0, clientes_creadas_desde_otros: [], telefonos_compartidos: 0, sin_whatsapp: 0, nacimientos_descartados: 0, servicios: 0,
    turnos: 0, turnos_archivo: 0, turnos_superpuestos: [], cobros: 0, cobros_archivo: 0, no_asociadas: [], visitas_historicas: 0, registradas_sin_turno: 0, avisos: [], fuera_de_regla: [] };
  for (const [name, text] of Object.entries(files)) { const t = parseTSV(text); let k = kindOf(t.head);
    if (!k && t.head.some(h => /importe/i.test(h)) && t.head.some(h => /cuenta/i.test(h))) k = 'caja';
    R.archivos[name] = k || 'no reconocido'; if (k) T[k] = (T[k] || []).concat(t.rows); }
  if (!T.clientes && !T.turnos) throw new Error('No encontré el archivo de clientes ni el listado de turnos');
  today = today || absDate(E.now());
  const db = E.db;
  const realCatalog = !!db.get("SELECT 1 FROM services WHERE name='Full Brows (Perfilado + Laminado + Tinte + Nutrición & Botox)'");
  if (replaceCatalog == null) replaceCatalog = !realCatalog;
  if (inferHours == null) inferHours = !db.get('SELECT 1 FROM pro_shifts LIMIT 1');

  db.tx(() => {
    if (wipe) for (const t of ['appointment_items', 'payments', 'stamps', 'redemptions', 'messages', 'conversations', 'jobs', 'appt_log', 'files', 'emails', 'orders', 'expenses', 'cash_sessions', 'appointments', 'client_cycles', 'sales', 'clients']) db.run(`DELETE FROM ${t}`);
    // ---------- catálogo ----------
    const svcByName = new Map();
    if (T.servicios && replaceCatalog) {
      db.run('UPDATE services SET active=0');
      for (const r of T.servicios) {
        const cat = CAT_MAP[norm(r['Categoría'])] || norm(r['Categoría']).replace(/[^a-z]+/g, '_');
        if (!E.listCategories().some(c => c.id === cat)) E.saveCategory({ id: cat, name: r['Categoría'].trim() });
        const qty = Number(r['Cantidad Ventas']) || 1, price = Math.round(Number(r['Total Facturado']) / qty / 100) * 100, dur = Math.round(Number(r['Tiempo Promedio (Min)']) || 60);
        const name = titleName(r['Descripción']); const k = KNOWN.find(([re]) => re.test(name));
        const exists = db.get('SELECT id FROM services WHERE name=? AND category=?', [name, cat]);
        const data = { category: cat, name, aliases: k ? k[1] : norm(name), price, duration: dur, nail_art_level: 0, cycle_days: k?.[2]?.[0] ?? null, yellow_day: k?.[2]?.[1] ?? null, notice_day: k?.[2]?.[2] ?? null, example_fields: k?.[2] ? 'ciclo' : '', active: 1, sort: 100 + R.servicios };
        exists ? E.saveService({ ...E.getService(exists.id), ...data, id: exists.id }) : E.saveService(data); R.servicios++;
      }
      const rule = { 'Rocío': s2 => ['manos', 'pies', 'combos'].includes(s2.category) && !/soft gel/i.test(s2.name), 'Bianca': s2 => ['manos', 'pies', 'combos'].includes(s2.category), 'Liana': s2 => s2.category !== 'cosmetologia' };
      for (const p of E.listPros()) if (rule[p.name]) E.savePro({ ...p, services: E.listServices().filter(rule[p.name]).map(s2 => s2.id) });
    }
    // nombres: preferir el servicio activo; los que existen en dos categorías se resuelven por el nombre exacto
    for (const s2 of db.all('SELECT * FROM services ORDER BY active DESC, sort')) { const k = norm(s2.name); if (!svcByName.has(k)) svcByName.set(k, s2); const k2 = norm(s2.name.replace(/\s*\(pies\)$/i, '')); if (!svcByName.has(k2)) svcByName.set(k2, s2); }
    // nombres viejos de la turnera anterior (antes de renombrar los servicios) → servicio actual
    const OLD = { 'belleza de manos con esmaltado semipermanente': 'Esmaltado semipermanente', 'belleza de manos y pies con esmaltado semipermanente': 'Esmaltado semipermanente en manos y pies',
      'belleza de manos y pies con esmaltado tradicional': 'Esmaltado tradicional en manos y pies', 'belleza de manos + esmaltado tradicional': 'Belleza de manos con esmaltado tradicional',
      'mantenimiento de kapping con semipermanente': 'Mantenimiento de kapping', 'mantenimiento de esmaltado semipermanente': 'Mantenimiento de semipermanente',
      'mantenimiento esculpidas con semipermanente': 'Mantenimiento de esculpidas', 'esculpidas + esmaltado': 'Esculpidas con esmaltado semipermanente', 'esculpidas': 'Esculpidas con esmaltado semipermanente',
      'semipermanente': 'Esmaltado semipermanente', 'kapping': 'Kapping con esmaltado semipermanente', 'tinte': 'Tinte de cejas',
      'full brows (perfilado + lamiando + tinte + nutricion & botox)': 'Full Brows (Perfilado + Laminado + Tinte + Nutrición & Botox)',
      'laminado de cejas + botox & nutricion': 'Laminado de cejas con botox & nutrición', 'foxy - pestanas pelo por pelo': 'Personalizado - Pestañas pelo por pelo' };
    for (const [k, v] of Object.entries(OLD)) { const s2 = db.get('SELECT * FROM services WHERE name=? ORDER BY active DESC LIMIT 1', [v]); if (s2 && !svcByName.has(norm(k))) svcByName.set(norm(k), s2); }
    const names = [...svcByName.keys()].sort((a, b) => b.length - a.length);
    // servicio que ya no se ofrece (ej. de una cosmiatra anterior): se crea inactivo para no perder el historial
    const retired = (name, total, cat) => { const nm = titleName(name); let s2 = db.get('SELECT * FROM services WHERE name=?', [nm]);
      if (!s2) { E.saveService({ category: cat, name: nm, aliases: norm(nm), price: total || 0, duration: 60, nail_art_level: 0, example_fields: '', active: 0, sort: 900 }); s2 = db.get('SELECT * FROM services WHERE name=?', [nm]); R.avisos.push(`Se creó el servicio "${nm}" (inactivo, sólo para el historial).`); }
      svcByName.set(norm(nm), s2); names.unshift(norm(nm)); names.sort((a, b) => b.length - a.length); return s2; };
    const splitServices = str => { let rest = norm(str); const out = [];
      while (rest) { const hit = names.find(n => rest === n || rest.startsWith(n + ' +') || rest.startsWith(n + ' ')); if (!hit) { out.push({ unknown: rest }); break; }
        out.push(svcByName.get(hit)); rest = rest.slice(hit.length).replace(/^\s*\+\s*/, '').trim(); } return out; };
    const proId = name => { const n = PRO_MAP[norm(name)] || titleName(name); let p = E.proByName(n);
      if (!p) { E.savePro({ name: n, notes: 'Creada al importar.', services: E.listServices(true).filter(s2 => s2.category === 'cosmetologia').map(s2 => s2.id) }); p = E.proByName(n); R.avisos.push(`Se creó la agenda "${n}".`); }
      return p.id; };

    // ---------- clientas: una por fila, sin unir ni descartar ----------
    const byCode = new Map(), byDni = new Map(), byPhone = new Map(), byName = new Map();
    const registered = new Map((T.registrados || []).map(r => [r.codigo, isoDate(r.alta_fecha)]));
    const insertClient = (r, origin) => {
      const code = r.codigo || '';
      const dni = String(r.dni || '').replace(/\D/g, '');
      const raw = [r.tel_area, r.telefono].filter(Boolean).join('');
      const phone = normPhone(raw);
      const nm = splitName(r.nombre);
      let bd = isoDate(r.nacimiento);
      if (bd && (bd >= today.slice(0, 4) + '-01-01' || bd < '1900-01-01')) { bd = null; R.nacimientos_descartados++; }
      const email = (r.correo || '').trim();
      const filler = (/cavallo/i.test(email) && !/cavallo/i.test(nm.last)) || /evia/i.test(email);
      const shared = phone && byPhone.has(phone);
      if (shared) R.telefonos_compartidos++;
      const usable = phone && !shared && !filler;
      const key = usable ? phone : `sin-tel-${code || dni || Math.random().toString(36).slice(2)}`;
      if (db.get('SELECT 1 FROM clients WHERE phone=?', [key])) return db.get('SELECT * FROM clients WHERE phone=?', [key]);
      const extra = JSON.stringify({ telefono_original: raw || '', debe_pagar: r.debe_pagar, valido: r.valido, observaciones: r.observaciones || '', compartido: shared ? phone : '', relleno: filler });
      db.run(`INSERT INTO clients(phone, first_name, last_name, dni, email, birthdate, legacy_id, phone_valid, created_at, source, notes, debe_pagar, legacy_extra) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [key, nm.first, nm.last || null, dni || null, email || null, bd, code || null, usable ? 1 : 0, registered.get(code) ? toAbs(registered.get(code), '12:00') : toAbs('2021-01-01', '12:00'),
         origin, r.observaciones || '', r.debe_pagar === '0' ? 0 : 1, extra]);
      const c = db.get('SELECT * FROM clients WHERE phone=?', [key]);
      if (!usable) R.sin_whatsapp++;
      if (code) byCode.set(code, c); if (dni && !byDni.has(dni)) byDni.set(dni, c); if (phone && !byPhone.has(phone)) byPhone.set(phone, c);
      const nk = norm(r.nombre); if (nk && !byName.has(nk)) byName.set(nk, c);
      return c;
    };
    for (const r of T.clientes || []) { insertClient(r, 'turnera_anterior'); R.clientes++; }
    R.clientes_archivo = (T.clientes || []).length;
    // otras planillas: se asocian a la ficha existente; si no existe, se crea y se lista
    const find = ({ codigo, dni, telefono, nombre }) => (codigo && byCode.get(String(codigo))) || (dni && byDni.get(String(dni).replace(/\D/g, ''))) || (telefono && byPhone.get(normPhone(telefono))) || (nombre && byName.get(norm(nombre)));
    const findOrCreate = (r, where) => { const c = find(r); if (c) return c;
      const n = insertClient({ codigo: r.codigo, dni: r.dni, nombre: r.nombre, telefono: r.telefono, correo: r.correo, nacimiento: r.nacimiento }, 'creada_al_importar');
      R.clientes_creadas_desde_otros.push(`${where}: ${titleName(r.nombre) || r.dni || r.codigo}`); return n; };
    for (const r of T.registrados || []) findOrCreate({ codigo: r.codigo, dni: r.dni, nombre: r.nombre, telefono: r.telefono, correo: r.correo }, 'Últimos registrados');

    // ---------- turnos: se conserva el número original ----------
    db.exec('DROP TRIGGER IF EXISTS appt_no_overlap_ins; DROP TRIGGER IF EXISTS appt_no_overlap_upd;');
    const turnoIds = new Set();
    for (const r of (T.turnos || []).slice().sort((a, b) => (a.Fecha + a.Hora).localeCompare(b.Fecha + b.Hora))) {
      const tid = Number(r['ID Turno']); if (turnoIds.has(tid)) continue; turnoIds.add(tid); R.turnos_archivo++;
      const c = findOrCreate({ dni: r['DNI Cliente'], nombre: r['Nombre Cliente'], telefono: r['Teléfono Cliente'], correo: r['Email Cliente'], nacimiento: r['Nacimiento Cliente'] }, `Turno #${tid}`);
      let parts = splitServices(r.Servicios); let known = parts.filter(p => !p.unknown);
      if (!known.length && !/\+/.test(r.Servicios)) { retired(r.Servicios, Math.round(Number(r.Precio) || 0), /facial|dermapen|microneedling|lips|peeling|dermaplaning|hydra/i.test(r.Servicios) ? 'cosmetologia' : 'manos'); parts = splitServices(r.Servicios); known = parts.filter(p => !p.unknown); }
      if (!known.length) { R.no_asociadas.push(`Turno #${tid}: no reconocí el servicio "${r.Servicios}"`); continue; }
      if (parts.some(p => p.unknown)) R.avisos.push(`Turno #${tid}: parte del servicio no reconocida ("${parts.find(p => p.unknown).unknown}")`);
      const main = known[0], extras = known.slice(1);
      const pid = proId(r.Agenda), date = r.Fecha, start = toAbs(date, r.Hora.slice(0, 5));
      const dur = known.reduce((t, s2) => t + s2.duration, 0);
      const total = Math.round(Number(r.Precio) || 0), paid = Math.round(Number(r.Cobranza) || 0);
      const mainPrice = Math.max(0, total - extras.reduce((t, s2) => t + s2.price, 0));
      const att = ATT[norm(r.Asistencia)];
      const past = date < today;
      const status = att || (past ? 'realizado' : paid > 0 ? 'confirmado' : 'pendiente_sena');
      const notes = (past && !att ? 'Asistencia no registrada en la turnera anterior (se tomó como asistió). ' : '') + (r.Observaciones || '');
      const pro = E.getPro(pid); for (const s2 of known) if (!pro.services.includes(s2.id)) R.fuera_de_regla.push(`#${tid} ${date} ${r.Hora.slice(0, 5)} · ${pro.name} hizo "${s2.name}"`);
      const over = db.get(`SELECT id FROM appointments WHERE pro_id=? AND status IN ('pendiente_sena','confirmado','realizado') AND start_min<? AND end_min>? LIMIT 1`, [pid, start + dur, start]);
      if (over && ['pendiente_sena', 'confirmado', 'realizado'].includes(status)) R.turnos_superpuestos.push(`#${tid} se superpone con #${over.id} (${pro.name}, ${date} ${r.Hora.slice(0, 5)})`);
      db.run(`INSERT OR REPLACE INTO appointments(id, client_id, pro_id, service_id, date, start_min, end_min, status, price, deposit_amount, deposit_paid, source, team_notes, created_at, updated_at, completed_at, booked_by, legacy_attendance, token)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [tid, c.id, pid, main.id, date, start, start + dur, status, mainPrice, Math.round(total / 2 / 100) * 100, paid > 0 ? 1 : 0, 'importado', notes.trim(), null, E.now(),
          status === 'realizado' ? start + dur : null, null, r.Asistencia || '', Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)]);
      for (const s2 of extras) db.run('INSERT INTO appointment_items(appointment_id, service_id, price, created_at) VALUES(?,?,?,?)', [tid, s2.id, s2.price, E.now()]);
      if (paid > 0 && !T.caja) { db.run(`INSERT INTO payments(appointment_id, client_id, pro_id, kind, method, amount, note, day, created_at, operator, legacy_ref) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, [tid, c.id, pid, 'sena', 'transferencia', paid, 'importado (columna Cobranza)', date, start - 1440, 'Turnera anterior', 'turno']); R.cobros++; }
      R.turnos++;
    }
    db.exec(`CREATE TRIGGER IF NOT EXISTS appt_no_overlap_ins BEFORE INSERT ON appointments WHEN NEW.status IN ('pendiente_sena','confirmado','realizado') BEGIN
      SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.pro_id = NEW.pro_id AND a.status IN ('pendiente_sena','confirmado','realizado') AND a.start_min < NEW.end_min AND a.end_min > NEW.start_min); END;
      CREATE TRIGGER IF NOT EXISTS appt_no_overlap_upd BEFORE UPDATE OF start_min, end_min, pro_id, status ON appointments WHEN NEW.status IN ('pendiente_sena','confirmado','realizado') BEGIN
      SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.pro_id = NEW.pro_id AND a.id <> NEW.id AND a.status IN ('pendiente_sena','confirmado','realizado') AND a.start_min < NEW.end_min AND a.end_min > NEW.start_min); END;`);

    // ---------- caja detalle: cada cobro con su cuenta ----------
    for (const r of T.caja || []) {
      R.cobros_archivo++;
      const fecha = pickCol(r, 'Fecha y hora', 'Fecha', 'fecha'), hora = pickCol(r, 'Hora', 'hora');
      const d = isoDate(fecha) || today, t = (hora || (fecha.match(/(\d{1,2}:\d{2})/) || [])[1] || '12:00').slice(0, 5);
      const amount = Math.round(Number(String(pickCol(r, 'Importe', 'Monto')).replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0);
      const concept = pickCol(r, 'Concepto', 'Detalle'), tipo = pickCol(r, 'Tipo'), cuenta = accountOf(pickCol(r, 'Cuenta', 'Cuenta contable', 'Medio'));
      const operador = pickCol(r, 'Operador', 'Usuario'); const m = concept.match(/#\s*(\d+)/);
      if (amount < 0 || /gasto|egreso|retiro/i.test(tipo)) {
        if (/retiro/i.test(tipo + concept)) db.run(`INSERT INTO payments(kind, method, amount, note, day, created_at, operator, legacy_ref) VALUES('retiro',?,?,?,?,?,?,?)`, [cuenta, -Math.abs(amount), concept, d, toAbs(d, t), operador, 'caja']);
        else db.run('INSERT INTO expenses(day, cat_id, account, amount, note, operator, created_at) VALUES(?,?,?,?,?,?,?)', [d, null, cuenta, Math.abs(amount), concept || tipo, operador, toAbs(d, t)]);
        R.cobros++; continue;
      }
      if (m) {
        const a = db.get('SELECT * FROM appointments WHERE id=?', [Number(m[1])]);
        if (!a) { // turno borrado en la turnera anterior (seña que quedó cobrada): entra igual a la caja
          db.run(`INSERT INTO payments(kind, method, amount, note, day, created_at, operator, legacy_ref) VALUES('ajuste',?,?,?,?,?,?,?)`, [cuenta, amount, `${concept} (turno eliminado en la turnera anterior)`, d, toAbs(d, t), operador, 'caja']);
          R.cobros_sin_turno = (R.cobros_sin_turno || 0) + 1; R.cobros++; continue; }
        const first = !db.get('SELECT 1 FROM payments WHERE appointment_id=?', [a.id]);
        const kind = /propina/i.test(tipo + concept) ? 'propina' : first && d < a.date ? 'sena' : 'saldo';
        db.run(`INSERT INTO payments(appointment_id, client_id, pro_id, kind, method, amount, note, day, created_at, operator, legacy_ref) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, [a.id, a.client_id, a.pro_id, kind, cuenta, amount, concept, d, toAbs(d, t), operador, 'caja']);
        if (kind === 'sena') db.run('UPDATE appointments SET deposit_paid=1, deposit_method=? WHERE id=?', [cuenta, a.id]);
      } else db.run(`INSERT INTO payments(kind, method, amount, note, day, created_at, operator, legacy_ref) VALUES(?,?,?,?,?,?,?,?)`, [/venta/i.test(tipo) ? 'venta' : 'ajuste', cuenta, amount, concept || tipo, d, toAbs(d, t), operador, 'caja']);
      R.cobros++;
    }
    if (!T.caja) R.cobros_archivo = R.cobros;

    // ---------- historial de visitas (recontacto) ----------
    const hist = new Map();
    for (const r of T.recontacto || []) {
      if (turnoIds.has(Number(r.turnoCodigo))) continue;
      const c = findOrCreate({ codigo: r.clienteCodigo, nombre: r.nombre, dni: r.dni, correo: r.correo, telefono: r.telefono }, 'Recontacto');
      const d = isoDate(r.turno_fecha); if (!d || d >= today) continue;
      const h = hist.get(c.id) || new Set(); h.add(d); hist.set(c.id, h);
    }
    for (const [cid, days] of hist) { const last = [...days].sort().pop(); db.run('UPDATE clients SET legacy_visits=?, legacy_last_visit=? WHERE id=?', [days.size, last, cid]); R.visitas_historicas += days.size; }
    // ---------- se registraron y nunca reservaron ----------
    for (const r of T.conversion || []) if (r['Convirtió'] === 'No') {
      const c = findOrCreate({ codigo: r['ID Cliente'], dni: r.DNI, nombre: r['Nombre Cliente'], correo: r.Email, telefono: r['Teléfono'] }, 'Tasa de conversión');
      db.run(`UPDATE clients SET source='registro_turnera', created_at=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM appointments WHERE client_id=?)`, [toAbs(r['Fecha Registro'], '12:00'), c.id, c.id]);
      R.registradas_sin_turno++;
    }
    for (const r of T.conversion || []) { const c = find({ codigo: r['ID Cliente'], dni: r.DNI }); if (c && r['Fecha Registro']) db.run('UPDATE clients SET created_at=? WHERE id=?', [toAbs(r['Fecha Registro'], '12:00'), c.id]); }
    db.run(`UPDATE jobs SET status='omitido', result='importación' WHERE status='programado' AND due_at<?`, [E.now()]);
  });

  // ---------- horarios (sólo si no hay franjas cargadas) ----------
  if (inferHours && T.turnos) R.avisos.push('No había horarios cargados: revisá Agendas → Horarios.');
  // ---------- validación ----------
  R.validacion_conteos = { clientas: { archivo: R.clientes_archivo, app: R.clientes, ok: R.clientes_archivo === R.clientes },
    turnos: { archivo: R.turnos_archivo, app: R.turnos, ok: R.turnos_archivo === R.turnos }, cobros: { archivo: R.cobros_archivo, app: R.cobros, ok: R.cobros_archivo === R.cobros } };
  if (T.rentabilidad && T.turnos) {
    const dates = T.turnos.map(r => r.Fecha).sort(); const rep = E.reportTurnos({ from: dates[0].slice(0, 8) + '01', to: dates[0].slice(0, 8) + '31' });
    R.validacion = T.rentabilidad.filter(r => r.Agenda).map(r => {
      const p = rep.agendas.find(x => norm(x.agenda) === norm(PRO_MAP[norm(r.Agenda)] || r.Agenda)) || {};
      return { profesional: r.Agenda, turnos_antes: Number(r['Cantidad Turnos']), turnos_ahora: p.turnos ?? 0, facturado_antes: Math.round(Number(r['Total Facturado'])), facturado_ahora: p.proyectado ?? 0,
        cobrado_antes: Math.round(Number(r['Total Cobrado'])), cobrado_ahora: p.cobrado ?? 0 };
    });
  }
  return R;
}
