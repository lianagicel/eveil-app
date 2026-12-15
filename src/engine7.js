// Éveil — espacio físico del estudio: 3 mesas de manicura y 2 camillas (pies, pestañas, cejas, faciales).
// Aunque haya profesionales libres, no se dan más turnos en simultáneo que puestos haya.
// Excepción: la misma clienta puede hacerse dos servicios a la vez en el mismo puesto (ej. pies + pestañas en la camilla).
import { absDate, absTime, toAbs } from './engine.js';

const LIVE = "('pendiente_sena','confirmado','realizado')";
export const DEFAULT_STATIONS = { mesa: 3, camilla: 2 };
export const DEFAULT_STATION_MAP = { manos: 'mesa', pies: 'camilla', pestanas: 'camilla', cejas: 'camilla', cosmetologia: 'camilla' };

export function extend7(E) {
  const db = E.db, all = (s, p) => db.all(s, p);
  const cfg = () => { const st = E.settings(); return { cap: { ...DEFAULT_STATIONS, ...(st.stations || {}) }, map: { ...DEFAULT_STATION_MAP, ...(st.station_map || {}) } }; };

  // Puesto que ocupa un servicio. Combos: si incluye pies, va a camilla (manos solas → mesa).
  const stationOfSvc = (s, map) => {
    if (!s) return null;
    if (s.category === 'combos') return /pies/i.test(s.name) ? (map.pies || 'camilla') : (map.manos || 'mesa');
    return map[s.category] || null;
  };
  E.stationOf = serviceIds => {
    const { map } = cfg(); const st = (Array.isArray(serviceIds) ? serviceIds : [serviceIds]).map(id => stationOfSvc(E.getService(id), map)).filter(Boolean);
    return st.includes('camilla') ? 'camilla' : st[0] || null;
  };

  // Turnos de ese día con su puesto
  const dayLoad = date => {
    const rows = all(`SELECT a.id, a.client_id, a.start_min, a.end_min, a.service_id FROM appointments a WHERE a.date=? AND a.status IN ${LIVE} AND a.deleted_at IS NULL`, [date]);
    const items = all(`SELECT i.appointment_id, i.service_id FROM appointment_items i JOIN appointments a ON a.id=i.appointment_id WHERE a.date=?`, [date]);
    return rows.map(r => ({ ...r, station: E.stationOf([r.service_id, ...items.filter(i => i.appointment_id === r.id).map(i => i.service_id)]) }));
  };

  // ¿Hay un puesto libre de ese tipo en todo el intervalo [start, end)?
  E.stationFree = ({ station, start, end, clientId = null, excludeAppt = null, load = null }) => {
    if (!station) return true;
    const { cap } = cfg(); const n = cap[station]; if (!n) return true;
    const L = (load || dayLoad(absDate(start))).filter(a => a.station === station && a.id !== excludeAppt && a.start_min < end && a.end_min > start);
    if (clientId && L.some(a => a.client_id === Number(clientId))) return true; // ya está en ese puesto: comparte
    const pts = [start, ...L.map(a => a.start_min).filter(t => t > start && t < end)];
    return pts.every(p => new Set(L.filter(a => a.start_min <= p && a.end_min > p).map(a => a.client_id)).size < n);
  };
  E.stationsDay = date => { const { cap } = cfg(); return { capacity: cap, appts: dayLoad(date) }; };

  // Alba y las búsquedas internas
  const find0 = E.findSlots;
  E.findSlots = q => {
    const r = find0(q); if (!r.slots || !r.slots.length) return r;
    const station = E.stationOf([q.serviceId]); if (!station) return r;
    const loads = {};
    const slots = r.slots.filter(s => E.stationFree({ station, start: s.start, end: s.end, clientId: q.clientId, load: loads[s.date] || (loads[s.date] = dayLoad(s.date)) }));
    return { ...r, slots, reason: slots.length ? null : (r.reason || (q.proId ? 'PRO_SIN_LUGAR' : 'SIN_LUGAR')), sin_puesto: slots.length < r.slots.length };
  };

  // Horarios libres: si se sabe qué servicio es, se descuentan los puestos ocupados
  const free0 = E.freeTimes;
  E.freeTimes = q => {
    const out = free0(q); const ids = q.serviceIds; if (!ids || !ids.length || !out.length) return out;
    const station = E.stationOf(ids); if (!station) return out;
    const p = db.get('SELECT extra_min FROM professionals WHERE id=?', [q.proId]); const dur = q.duration + ((p && p.extra_min) || 0);
    const load = dayLoad(q.date);
    return out.filter(t => E.stationFree({ station, start: t.start, end: t.start + dur, clientId: q.clientId, excludeAppt: q.excludeAppt, load }));
  };
  E.publicTimes = ({ proId, serviceIds, date }) => { const { duration } = E.comboOf(serviceIds); return E.freeTimes({ proId, date, duration, serviceIds }).map(t => t.time); };
  const days0 = E.publicDays;
  E.publicDays = q => days0(q).filter(d => E.publicTimes({ proId: q.proId, serviceIds: q.serviceIds, date: d.date }).length);
  const resch0 = E.publicReschedule;
  E.publicReschedule = q => {
    const p = E.publicAppt(q.token); if (p) { const a = E.getAppt(p.id); const start = toAbs(q.date, q.time);
      if (!E.stationFree({ station: E.stationOf(p.service_ids), start, end: start + (a.end_min - a.start_min), clientId: a.client_id, excludeAppt: a.id })) return { ok: false, reason: 'SLOT_TAKEN' }; }
    return resch0(q);
  };

  // Reservas: sin forzar, no se pasa de los puestos. Forzado (recepción en el panel) queda a criterio del equipo.
  const guard = (serviceIds, clientId, start, end, excludeAppt = null) => E.stationFree({ station: E.stationOf(serviceIds), start, end, clientId, excludeAppt });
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
