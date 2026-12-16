// Éveil — espacio físico del estudio: 3 mesas de manicura y 2 camillas (pies, pestañas, cejas, faciales).
// Aunque haya profesionales libres, no se dan más turnos en simultáneo que puestos haya.
// Excepción: la misma clienta puede hacerse dos servicios a la vez en el mismo puesto (ej. pies + pestañas en la camilla).
import { absDate, absTime, toAbs, humanSlot } from './engine.js';

const LIVE = "('pendiente_sena','confirmado','realizado')";
export const DEFAULT_STATIONS = { mesa: 3, camilla: 2 };
export const DEFAULT_STATION_MAP = { manos: 'mesa', pies: 'camilla', pestanas: 'camilla', cejas: 'camilla', cosmetologia: 'camilla' }; // faciales hoy no se ofrecen

export function extend7(E) {
  const db = E.db, all = (s, p) => db.all(s, p);
  const cfg = () => { const st = E.settings(); return { cap: { ...DEFAULT_STATIONS, ...(st.stations || {}) }, map: { ...DEFAULT_STATION_MAP, ...(st.station_map || {}) } }; };

  // Puesto que ocupa un servicio suelto
  const stationOfSvc = (s, map) => !s ? null : s.category === 'combos' ? 'combo' : (map[s.category] || null);
  const PIES_MIN = 60;
  // Tramos de un turno: cada servicio en orden con su duración; un combo manos + pies usa primero una mesa (manos) y después una camilla (la última hora, pies)
  const segments = (svcIds, start, end, map) => {
    const out = []; let t = start;
    for (const id of svcIds) { const s = E.getService(id); if (!s) continue; const st = stationOfSvc(s, map);
      if (st === 'combo') { const pm = /pies/i.test(s.name) ? Math.min(PIES_MIN, s.duration) : 0;
        out.push({ station: map.manos || 'mesa', start: t, end: t + s.duration - pm }); if (pm) out.push({ station: map.pies || 'camilla', start: t + s.duration - pm, end: t + s.duration }); }
      else if (st) out.push({ station: st, start: t, end: t + s.duration });
      t += s.duration; }
    if (out.length) out[out.length - 1].end = Math.max(out[out.length - 1].end, end); // minutos extra de la profesional, al final
    return out.filter(x => x.end > x.start);
  };
  E.stationOf = serviceIds => { const { map } = cfg(); const st = [...new Set(segments(Array.isArray(serviceIds) ? serviceIds : [serviceIds], 0, 0, map).map(x => x.station))]; return st.length === 1 ? st[0] : st.length ? st.join('+') : null; };

  // Tramos ocupados ese día
  const dayLoad = date => {
    const { map } = cfg();
    const rows = all(`SELECT a.id, a.client_id, a.start_min, a.end_min, a.service_id FROM appointments a WHERE a.date=? AND a.status IN ${LIVE} AND a.deleted_at IS NULL`, [date]);
    const items = all(`SELECT i.appointment_id, i.service_id FROM appointment_items i JOIN appointments a ON a.id=i.appointment_id WHERE a.date=? ORDER BY i.id`, [date]);
    return rows.flatMap(r => segments([r.service_id, ...items.filter(i => i.appointment_id === r.id).map(i => i.service_id)], r.start_min, r.end_min, map).map(g => ({ ...g, id: r.id, client_id: r.client_id })));
  };

  // ¿Hay un puesto libre de ese tipo en todo el intervalo [start, end)?
  E.stationFree = ({ station, start, end, clientId = null, excludeAppt = null, load = null }) => {
    if (!station) return true;
    const { cap } = cfg(); const n = cap[station]; if (!n) return true;
    const L = (load || dayLoad(absDate(start))).filter(a => a.station === station && a.id !== excludeAppt && a.start < end && a.end > start);
    if (clientId && L.some(a => a.client_id === Number(clientId))) return true; // ya está en ese puesto: comparte (pies + pestañas/cejas a la vez)
    const pts = [start, ...L.map(a => a.start).filter(t => t > start && t < end)];
    return pts.every(p => new Set(L.filter(a => a.start <= p && a.end > p).map(a => a.client_id)).size < n);
  };
  // Todos los tramos de unos servicios entran
  E.servicesFit = ({ serviceIds, start, end, clientId = null, excludeAppt = null, load = null }) => {
    const { map } = cfg(); const ld = load || dayLoad(absDate(start));
    return segments(serviceIds, start, end, map).every(g => E.stationFree({ station: g.station, start: g.start, end: g.end, clientId, excludeAppt, load: ld }));
  };
  E.stationsDay = date => { const { cap } = cfg(); return { capacity: cap, segments: dayLoad(date) }; };

  // Alba y las búsquedas internas
  const find0 = E.findSlots;
  E.findSlots = q => {
    const r = find0(q); if (!r.slots || !r.slots.length) return r;
    const loads = {};
    const slots = r.slots.filter(s => E.servicesFit({ serviceIds: [q.serviceId], start: s.start, end: s.end, clientId: q.clientId, load: loads[s.date] || (loads[s.date] = dayLoad(s.date)) }));
    return { ...r, slots, reason: slots.length ? null : (r.reason || (q.proId ? 'PRO_SIN_LUGAR' : 'SIN_LUGAR')), sin_puesto: slots.length < r.slots.length };
  };

  // Horarios libres: si se sabe qué servicio es, se descuentan los puestos ocupados
  const free0 = E.freeTimes;
  E.freeTimes = q => {
    const out = free0(q); const ids = q.serviceIds; if (!ids || !ids.length || !out.length) return out;
    const p = db.get('SELECT extra_min FROM professionals WHERE id=?', [q.proId]); const dur = q.duration + ((p && p.extra_min) || 0);
    const load = dayLoad(q.date);
    return out.filter(t => E.servicesFit({ serviceIds: ids, start: t.start, end: t.start + dur, clientId: q.clientId, excludeAppt: q.excludeAppt, load }));
  };
  E.publicTimes = ({ proId, serviceIds, date }) => { const { duration } = E.comboOf(serviceIds); return E.freeTimes({ proId, date, duration, serviceIds }).map(t => t.time); };
  const days0 = E.publicDays;
  E.publicDays = q => days0(q).filter(d => E.publicTimes({ proId: q.proId, serviceIds: q.serviceIds, date: d.date }).length);
  const resch0 = E.publicReschedule;
  E.publicReschedule = q => {
    const p = E.publicAppt(q.token); if (p) { const a = E.getAppt(p.id); const start = toAbs(q.date, q.time);
      if (!E.servicesFit({ serviceIds: p.service_ids, start, end: start + (a.end_min - a.start_min), clientId: a.client_id, excludeAppt: a.id })) return { ok: false, reason: 'SLOT_TAKEN' }; }
    return resch0(q);
  };

  // Reservas: sin forzar, no se pasa de los puestos. Forzado (recepción en el panel) queda a criterio del equipo.
  const guard = (serviceIds, clientId, start, end, excludeAppt = null) => E.servicesFit({ serviceIds, start, end, clientId, excludeAppt });
  const bookMulti0 = E.bookMulti;
  E.bookMulti = q => {
    if (!q.force && E.isBlocked(q.clientId)) return { ok: false, reason: 'CLIENTA_BLOQUEADA' };
    if (!q.force || q.checkStations) { const { duration } = E.comboOf(q.serviceIds); const p = db.get('SELECT extra_min FROM professionals WHERE id=?', [q.proId]);
      const dur = Number(q.duration) || duration + ((p && p.extra_min) || 0);
      if (!guard(q.serviceIds, q.clientId, q.start, q.start + dur)) return { ok: false, reason: 'SIN_PUESTO' }; }
    return bookMulti0(q);
  };
  const book0 = E.book;
  E.book = q => {
    if (!q.force && E.isBlocked(q.clientId)) return { ok: false, reason: 'CLIENTA_BLOQUEADA' };
    if (!q.force || q.checkStations) { const s = E.getService(q.serviceId); if (s && !guard([q.serviceId], q.clientId, q.start, q.start + s.duration)) return { ok: false, reason: 'SIN_PUESTO' }; }
    return book0(q);
  };
  // ---------- Consultas al equipo: horario fuera de agenda ----------
  const init6 = E.init;
  E.init = () => { init6(); db.exec(`CREATE TABLE IF NOT EXISTS staff_requests(id INTEGER PRIMARY KEY, conversation_id INTEGER, client_id INTEGER, service_ids TEXT, start_min INTEGER, end_min INTEGER,
      asked TEXT, declined TEXT DEFAULT '[]', status TEXT DEFAULT 'pendiente', pro_id INTEGER, appointment_id INTEGER, created_at INTEGER, updated_at INTEGER)`);
    const cols = all('PRAGMA table_info(clients)').map(c => c.name);
    if (!cols.includes('blocked')) db.exec('ALTER TABLE clients ADD COLUMN blocked INTEGER DEFAULT 0');
    if (!cols.includes('blocked_reason')) db.exec('ALTER TABLE clients ADD COLUMN blocked_reason TEXT');
    return E; };
  // ---------- Clientas bloqueadas: no pueden sacar turnos (web ni WhatsApp). Recepción desde el panel sí puede, si lo decide. ----------
  E.isBlocked = clientId => !!(clientId && db.get('SELECT blocked FROM clients WHERE id=?', [clientId])?.blocked);
  const upd0 = E.updateClient;
  E.updateClient = c => { if ('blocked' in c || 'blocked_reason' in c) db.run('UPDATE clients SET blocked=COALESCE(?, blocked), blocked_reason=COALESCE(?, blocked_reason) WHERE id=?', ['blocked' in c ? (c.blocked ? 1 : 0) : null, 'blocked_reason' in c ? (c.blocked_reason || '') : null, c.id]); return upd0(c); };
  const blockedPhone = phone => { const raw = String(phone || '').replace(/\D/g, ''); return raw.length >= 8 && !!db.get('SELECT 1 FROM clients WHERE blocked=1 AND substr(phone, -8)=?', [raw.slice(-8)]); };
  const rep0 = E.publicRepeat;
  if (rep0) E.publicRepeat = q => { const r = rep0(q); if (r && r.ok && blockedPhone(q.phone)) return { ...r, slots: [] }; return r; };
  const pbook0 = E.publicBook;
  E.publicBook = q => { const raw = String(q.phone || '').replace(/\D/g, ''); const c = raw.length >= 8 && db.get('SELECT id, blocked FROM clients WHERE blocked=1 AND substr(phone, -8)=?', [raw.slice(-8)]);
    const byMail = q.email && db.get('SELECT id FROM clients WHERE blocked=1 AND lower(email)=lower(?)', [String(q.email).trim()]);
    if (c || byMail) return { ok: false, reason: 'NO_DISPONIBLE' }; return pbook0(q); };
  const digits = x => String(x || '').replace(/\D/g, '');
  // Teléfonos de las profesionales (Configuración → equipo por WhatsApp)
  E.proPhone = name => { for (const line of String(E.settings().staff_phones || '').split(/[\n,;]+/)) { const m = /^\s*([^\d:]+?)\s*:?\s*([\d\s+()-]{8,})\s*$/.exec(line);
    if (m && m[1].trim().toLowerCase() === String(name).toLowerCase()) { let d = digits(m[2]); if (d.length === 10) d = '549' + d; return d; } } return null; };
  E.askStaff = ({ convId, serviceIds, start, proName = null }) => {
    const conv = E.getConv(convId); const c = E.getClient(conv.client_id);
    const { duration, svcs } = E.comboOf(serviceIds); if (!svcs.length) return { ok: false, error: 'Servicio inexistente' };
    const end = start + duration; const date = absDate(start);
    if (start < E.now() + 3) return { ok: false, error: 'Ese horario ya pasó' };
    if (!E.servicesFit({ serviceIds, start, end, clientId: c.id })) return { ok: false, error: 'SIN_PUESTO: a esa hora no hay mesa/camilla libre. Ofrecé los horarios más cercanos.' };
    let pros = E.prosFor(serviceIds); if (proName) pros = pros.filter(p => p.name.toLowerCase() === String(proName).toLowerCase());
    pros = pros.filter(p => !db.get(`SELECT 1 FROM appointments WHERE pro_id=? AND status IN ${LIVE} AND deleted_at IS NULL AND start_min<? AND end_min>?`, [p.id, end, start]) && E.proPhone(p.name));
    if (!pros.length) return { ok: false, error: 'SIN_CANDIDATAS: ninguna profesional que hace ese servicio está libre a esa hora. Ofrecé los horarios más cercanos.' };
    const open = db.get(`SELECT * FROM staff_requests WHERE conversation_id=? AND status='pendiente' AND start_min=?`, [convId, start]);
    if (open) return { ok: true, ya_consultado: true, consultadas: JSON.parse(open.asked).map(x => x.name) };
    const asked = pros.map(p => ({ id: p.id, name: p.name, phone: E.proPhone(p.name) }));
    const now = E.now(); const id = db.run(`INSERT INTO staff_requests(conversation_id, client_id, service_ids, start_min, end_min, asked, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)`,
      [convId, c.id, JSON.stringify(serviceIds), start, end, JSON.stringify(asked), now, now]).lastId;
    const who = [c.first_name, c.last_name].filter(Boolean).join(' ') || 'una clienta nueva';
    const svcTxt = svcs.map(x => x.name).join(' + '), when = humanSlot(start, now);
    for (const p of asked) { const pc = E.upsertClientByPhone(p.phone, {}); const pconv = E.convForClient(pc.id);
      const soonTxt = start - now <= 90 ? `, o sea en ${start - now} minutos` : ', fuera de tu agenda';
      E.sendToConv(pconv.id, { text: `Hola ${p.name}! 🤍 ${who} pide ${svcTxt} ${when}${soonTxt}. Estás para tomarlo? Respondeme SI o NO`, author: 'auto', template: 'eveil_consulta_turno', params: [p.name, `${svcTxt} para ${who}`, when] }); }
    E.setAttention(convId, `⏳ Consultando a ${asked.map(x => x.name).join(' y ')} por ${when}`);
    return { ok: true, id, consultadas: asked.map(x => x.name), cuando: when };
  };
  E.openStaffRequestFor = phone => { const d = digits(phone);
    return db.all(`SELECT * FROM staff_requests WHERE status='pendiente' AND created_at>? ORDER BY id DESC`, [E.now() - 24 * 60])
      .map(r => ({ ...r, askedL: JSON.parse(r.asked), declinedL: JSON.parse(r.declined || '[]') }))
      .find(r => r.askedL.some(a => a.phone.slice(-8) === d.slice(-8) && !r.declinedL.includes(a.id))) || null; };
  // Respuesta de una profesional: sí → se agenda y se le avisa a la clienta; no → si nadie puede, se le avisa también
  E.answerStaffRequest = (req, phone, yes) => {
    const me = req.askedL.find(a => a.phone.slice(-8) === digits(phone).slice(-8)); const c = E.getClient(req.client_id); const S = E.settings();
    const now = E.now(); const when = humanSlot(req.start_min, now);
    if (yes) {
      const r = E.bookMulti({ clientId: c.id, serviceIds: JSON.parse(req.service_ids), proId: me.id, start: req.start_min, by: `staff:${me.name} (WhatsApp)`, source: 'lia', force: true, checkStations: true });
      if (!r.ok) { db.run(`UPDATE staff_requests SET status='fallo', updated_at=? WHERE id=?`, [now, req.id]); E.setAttention(req.conversation_id, `⚠️ ${me.name} aceptó ${when} pero no se pudo agendar (${r.reason}): resolvelo a mano`);
        return { pro: `Gracias! No lo pude agendar (${r.reason === 'SIN_PUESTO' ? 'no hay mesa/camilla libre' : r.reason === 'SLOT_TAKEN' ? 'se te pisa con otro turno' : r.reason}). Lo ve recepción 🙏` }; }
      db.run(`UPDATE staff_requests SET status='tomado', pro_id=?, appointment_id=?, updated_at=? WHERE id=?`, [me.id, r.appointment.id, now, req.id]);
      E.setAttention(req.conversation_id, null);
      const a = r.appointment; const fn = c.first_name ? ', ' + c.first_name : '';
      const sena = a.status === 'pendiente_sena' ? ` Para confirmarlo se abona la seña de $${Number(a.deposit_amount).toLocaleString('es-AR')} al alias *${S.bank_alias}* (a nombre de ${S.bank_holder}) y me mandás el comprobante por acá 💸` : '';
      E.sendToConv(req.conversation_id, { text: `Buenísimo${fn}! ${me.name} te puede tomar ${when} ⏰ Ya te lo dejé reservado ✨${sena}`, author: 'lia' });
      for (const o of req.askedL) if (o.id !== me.id && !req.declinedL.includes(o.id)) { const oc = E.upsertClientByPhone(o.phone, {}); E.sendToConv(E.convForClient(oc.id).id, { text: `Ya lo tomó ${me.name}, gracias igual! 🤍`, author: 'auto' }); }
      return { pro: `Genial, te lo agendé ✅ ${when}${c.first_name ? ' con ' + c.first_name : ''}` };
    }
    const dec = [...req.declinedL, me.id]; db.run(`UPDATE staff_requests SET declined=?, updated_at=? WHERE id=?`, [JSON.stringify(dec), now, req.id]);
    if (req.askedL.every(a => dec.includes(a.id))) { db.run(`UPDATE staff_requests SET status='sin_lugar', updated_at=? WHERE id=?`, [now, req.id]); E.setAttention(req.conversation_id, null);
      const st = E.getConv(req.conversation_id).state || {}; E.saveState(req.conversation_id, { ...st, staffNo: { start: req.start_min, at: now } });
      E.sendToConv(req.conversation_id, { text: `Te cuento${c.first_name ? ', ' + c.first_name : ''}: ${when} las chicas no llegan 😕 Querés que te busque el horario más cercano?`, author: 'lia' }); }
    return { pro: 'Dale, gracias! 🤍' };
  };

  // Agenda del día para Alba: quién trabaja, de qué hora a qué hora y qué está ocupado (sin nombres de clientas)
  E.agendaView = date => {
    const pros = all('SELECT * FROM professionals WHERE active=1 ORDER BY id');
    return pros.map(p => { const w = E.dayWindows(p.id, date); if (!w.length) return { profesional: p.name, trabaja: false };
      const busy = all(`SELECT start_min, end_min FROM appointments WHERE pro_id=? AND date=? AND status IN ${LIVE} AND deleted_at IS NULL ORDER BY start_min`, [p.id, date]);
      return { profesional: p.name, trabaja: true, horario: w.map(([a, b]) => absTime(a) + '-' + absTime(b)).join(', '), ocupado: busy.map(b => absTime(b.start_min) + '-' + absTime(b.end_min)) }; })
      .concat([{ puestos: { mesas: cfg().cap.mesa, camillas: cfg().cap.camilla } }]);
  };
  E.stationLabel = st => st === 'mesa' ? 'mesa de manicura' : st === 'camilla' ? 'camilla' : 'puesto';
  void absTime;
  return E;
}
