// Éveil — espacio físico del estudio: 3 mesas de manicura y 2 camillas (pies, pestañas, cejas, faciales).
// Aunque haya profesionales libres, no se dan más turnos en simultáneo que puestos haya.
// Excepción: la misma clienta puede hacerse dos servicios a la vez en el mismo puesto (ej. pies + pestañas en la camilla).
import { absDate, absTime, toAbs } from './engine.js';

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
    if (!q.force || q.checkStations) { const { duration } = E.comboOf(q.serviceIds); const p = db.get('SELECT extra_min FROM professionals WHERE id=?', [q.proId]);
      const dur = Number(q.duration) || duration + ((p && p.extra_min) || 0);
      if (!guard(q.serviceIds, q.clientId, q.start, q.start + dur)) return { ok: false, reason: 'SIN_PUESTO' }; }
    return bookMulti0(q);
  };
  const book0 = E.book;
  E.book = q => {
    if (!q.force || q.checkStations) { const s = E.getService(q.serviceId); if (s && !guard([q.serviceId], q.clientId, q.start, q.start + s.duration)) return { ok: false, reason: 'SIN_PUESTO' }; }
    return book0(q);
  };
  E.stationLabel = st => st === 'mesa' ? 'mesa de manicura' : st === 'camilla' ? 'camilla' : 'puesto';
  void absTime;
  return E;
}
