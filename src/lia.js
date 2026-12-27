// Lia — recepcionista automática de Éveil.
// La conversación la maneja la IA (o el agente local de reglas si la IA está apagada);
// precios, horarios, reservas y estados SIEMPRE salen de las funciones del motor.
import { norm, money, prettySlot, prettyDate, absDate, addDays, weekday, WD, dayNum, lc, humanDur, toAbs } from './engine.js';
// Elige una variante distinta según la conversación, para no repetir siempre la misma frase
const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];

const HANDOFF = /(hablar con (alguien|una persona|un humano|recepcion|la duena|liana|lia\b)|una persona real|humano|atencion al cliente|reclamo|queja|me quedo mal|se me (salio|salieron|levanto|levantaron|rompio|rompieron)|alergia|irritacion|me ardio|reembolso|devolucion|devuelvan|estoy embarazada|precio especial|factura a|quiero cancelar mi turno|reprogramar|cambiar mi turno|mover mi turno)/;
const OPTOUT = /(no me escrib|no me mand|no me contact|dar(me)? de baja|dame de baja|no quiero (recibir|mensajes|que me escriban)|\bstop\b|basta de mensajes)/;
const THINK = /(lo (voy a )?pens|lo pienso|despues te (aviso|digo|confirmo)|te aviso|veo y te (digo|aviso)|lo consulto|lo veo|mas adelante)/;
const GREET = /^(hola|buenas|buen dia|buenas tardes|buenas noches|holi|hey|que tal)\b/;
const PAID = /(comprobante|transferi|te (pase|mande) la sena|ya (pague|sene|transferi)|pague la sena|ahi va la sena)/;

export function matchService(E, text) {
  const t = ' ' + norm(text).replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  let best = [], bestLen = 0;
  for (const s of E.listServices()) {
    for (const a of (s.aliases + ',' + s.name).split(',').map(norm).filter(Boolean)) {
      if (t.includes(' ' + a + ' ') || t.includes(' ' + a + 's ') || t.includes(' ' + a + '?') || t.includes(' ' + a + ',') || t.includes(' ' + a + '.')) {
        if (a.length > bestLen) { best = [s]; bestLen = a.length; } else if (a.length === bestLen && !best.includes(s)) best.push(s);
      }
    }
  }
  if (!best.length) for (const s of E.listServices()) { // 2da pasada: partes del nombre ("Volumen Light - Pestañas pelo por pelo" → "volumen light")
    const parts = s.name.split(/\s+-\s+|\s*\(|\)\s*|\s*\+\s*/).map(x => norm(x).replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim()).filter(x => x && x.length >= 5 && !/^(pestanas|cejas|manos|pies|unas)$/.test(x));
    for (const a of parts) if (t.includes(' ' + a + ' ')) { if (a.length > bestLen) { best = [s]; bestLen = a.length; } else if (a.length === bestLen && !best.includes(s)) best.push(s); }
  }
  if (/\bnail art\b|\bdiseno|\bdibujo/.test(t) && !best.some(s => s.nail_art_level)) {
    const lvl = /avanzad|complej|3d|full|mucho detalle/.test(t) ? 3 : /medio|intermedi/.test(t) ? 2 : 1;
    const s = E.listServices().find(x => x.nail_art_level === lvl); if (s) return s;
  }
  if (best.length > 1) { const wantFeet = /\bpies?\b|\bpedi/.test(t); const hf = best.find(s => s.category === (wantFeet ? 'pies' : 'manos')); if (hf) return hf;
    const r = best[0]; Object.defineProperty(r, '_ties', { value: best, enumerable: false, configurable: true }); return r; }
  if (best[0]) Object.defineProperty(best[0], '_ties', { value: null, enumerable: false, configurable: true });
  return best[0] || null;
}
export function matchPro(E, text) {
  const t = norm(text);
  for (const p of E.listPros()) if (new RegExp('\\b' + norm(p.name) + '\\b').test(t)) return p;
  if (/\bcon lia\b/.test(t)) return E.listPros().find(p => p.is_owner) || null;
  return null;
}
export function parseDate(text, today) {
  const t = norm(text);
  if (/\bhoy\b/.test(t)) return { date: today };
  if (/pasado manana/.test(t)) return { date: addDays(today, 2) };
  if ((/(^|[^a]\s|^)manana\b/.test(t) || /\b(para|de|turno|y) manana\b/.test(t)) && !/(^|\s)(la|por la|a la) manana/.test(t)) return { date: addDays(today, 1) };
  const m = t.match(/\b(\d{1,2})[\/-](\d{1,2})\b/);
  if (m) { const y = Number(today.slice(0, 4)); let d = `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; if (d < today) d = `${y + 1}${d.slice(4)}`; return { date: d }; }
  const names = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  for (let i = 0; i < 7; i++) if (new RegExp('\\b' + names[i] + '\\b').test(t)) { let d = today; while (weekday(d) !== i) d = addDays(d, 1); return { date: d }; }
  if (/semana que viene|proxima semana/.test(t)) { let d = addDays(today, 1); while (weekday(d) !== 1) d = addDays(d, 1); return { fromDate: d }; }
  return null;
}
export function parsePart(text) { const t = norm(text); if (/(la|por la|a la) tarde|tardecita/.test(t)) return 'tarde'; if (/(la|por la|a la) manana|temprano/.test(t)) return 'manana'; return null; }
export function parseChoice(text, offered) {
  if (!offered || !offered.length) return null;
  const t = norm(text);
  if (/^(el |la |opcion )?(1|uno|primer[oa]?|la primera|el primero)\b/.test(t) || /\b(la primera|el primero|opcion 1)\b/.test(t)) return offered[0];
  if (offered[1] && (/^(el |la |opcion )?(2|dos|segund[oa])\b/.test(t) || /\b(la segunda|el segundo|opcion 2)\b/.test(t))) return offered[1];
  const tm = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(hs|h|horas)?\b/g);
  if (tm) for (const raw of tm) {
    const m = raw.match(/(\d{1,2})(?:[:.](\d{2}))?/); const hh = Number(m[1]), mm = Number(m[2] || 0);
    let hh2 = hh; if (hh >= 1 && hh <= 8) hh2 = hh + 12; if (hh2 < 7 || hh2 > 22) continue;
    const hits = offered.filter(s => s.time === `${String(hh2).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
    if (hits.length === 1) return hits[0];
  }
  for (const s of offered) if (new RegExp('\\b' + norm(WD[weekday(s.date)]) + '\\b').test(t) && offered.filter(o => weekday(o.date) === weekday(s.date)).length === 1) return s;
  if (offered.length === 1 && /^(si|dale|perfecto|ok|okay|genial|buenisimo|me sirve|ese|reservalo|va)\b/.test(t)) return offered[0];
  return null;
}
export function parseName(text) {
  const raw = String(text).replace(/^(hola[,! ]*)?(soy|me llamo|mi nombre es|es)\s+/i, '').replace(/[.,!]+$/g, '').trim();
  const w = raw.split(/\s+/).filter(Boolean);
  if (w.length < 2 || w.length > 4 || !w.every(x => /^[a-záéíóúñü'-]+$/i.test(x))) return null;
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
  return { first_name: cap(w[0]), last_name: w.slice(1).map(cap).join(' ') };
}

// ---------- Herramientas: lo único que Lia puede hacer sobre la app ----------
export function makeTools(E, convId) {
  const conv = () => E.getConv(convId);
  const client = () => E.getClient(conv().client_id);
  const setState = patch => E.saveState(convId, { ...conv().state, ...patch });
  const T = {
    catalogo(texto) {
      const S = E.settings();
      const list = texto ? [matchService(E, texto)].filter(Boolean) : E.listServices();
      return list.map(s => ({ servicio_id: s.id, nombre: s.name, categoria: s.category, descripcion: s.description || '', precio: s.price, precio_efectivo: E.cashOf(s), ...(E.isDesign(s) ? { sin_descuento_efectivo: true } : {}), duracion_min: s.duration }));
    },
    horarios({ servicio_id, profesional = null, fecha = null, desde = null, momento = null, hora = null }) {
      const svc = E.getService(servicio_id); if (!svc) return { error: 'Servicio inexistente' };
      const pro = profesional ? E.proByName(profesional) : null;
      if (profesional && !pro) return { error: 'No existe esa profesional' };
      // Pidió un horario puntual ("con Rocío a las 16"): se fija ese horario exacto en la agenda real
      if (hora && fecha) { const h = String(hora).replace(/\s*(hs?|horas?)$/i, '').trim(); const hh = /^(\d{1,2})(?::(\d{2}))?$/.exec(h);
        if (hh) { const want = toAbs(fecha, `${hh[1].padStart(2, '0')}:${hh[2] || '00'}`);
          const all = E.findSlots({ serviceId: svc.id, clientId: conv().client_id, proId: pro?.id, date: fecha }).slots;
          const exact = all.filter(x => x.start === want);
          const near = all.filter(x => x.start !== want).sort((a, b) => Math.abs(a.start - want) - Math.abs(b.start - want)).slice(0, 2).sort((a, b) => a.start - b.start);
          // Es muy pronto (menos de la anticipación mínima, ej. "para las 9" a las 8:55): si la profesional lo tiene libre, se le pregunta si llega
          const soon = !exact.length && want > E.now() && E.findSlots({ serviceId: svc.id, clientId: conv().client_id, proId: pro?.id, date: fecha, minLead: 0 }).slots.some(x => x.start === want);
          const soonPro = soon ? (pro?.name || E.findSlots({ serviceId: svc.id, clientId: conv().client_id, date: fecha, minLead: 0 }).slots.find(x => x.start === want)?.proName || 'las chicas') : '';
          if (soon) { setState({ serviceId: svc.id, proId: pro?.id || null, offered: near, offeredAt: E.now(), thinking: false });
            return { servicio: svc.name, hora_pedida: `LIBRE EN LA AGENDA PERO ES YA MISMO: NO le digas que no hay. Usá consultar_equipo con esa fecha y hora (le pregunta a la profesional si llega) y decile "Dejame que lo confirmo con ${soonPro} y te digo enseguida 😊".`, opciones_si_no_llega: near.map((x, i) => ({ opcion: i + 1, profesional: x.proName, cuando: E.slotLabel(x.start) })) }; }
          const offered = exact.length ? [exact[0]] : near;
          setState({ serviceId: svc.id, proId: pro?.id || null, offered, offeredAt: E.now(), thinking: false }); if (offered.length) E.markIntent(convId);
          return { servicio: svc.name, hora_pedida: exact.length ? 'LIBRE: ofrecé/reservá la opción 1' : 'NO ESTÁ EN AGENDA: no le digas que no. Usá consultar_equipo con esa fecha y hora y decile "Dejame que lo consulto con las chicas y te confirmo 😊". Si consultar_equipo no encuentra a nadie, ofrecé estas opciones cercanas', opciones: offered.map((x, i) => ({ opcion: i + 1, profesional: x.proName, cuando: E.slotLabel(x.start) })) }; } }
      let r = E.offerSlots({ serviceId: svc.id, clientId: conv().client_id, proId: pro?.id, date: fecha, fromDate: desde, part: momento });
      let ese_dia_sin_lugar = false;
      if (!r.slots.length && fecha && r.reason !== 'PRO_CANT') { ese_dia_sin_lugar = true; r = E.offerSlots({ serviceId: svc.id, clientId: conv().client_id, proId: pro?.id, fromDate: fecha, part: momento }); }
      setState({ serviceId: svc.id, proId: pro?.id || null, offered: r.slots, offeredAt: E.now(), thinking: false });
      if (r.slots.length) E.markIntent(convId);
      return { servicio: svc.name, motivo: r.reason, profesionales_que_lo_hacen: r.capable, ese_dia_sin_lugar,
        opciones: r.slots.map((s, i) => ({ opcion: i + 1, profesional: s.proName, cuando: E.slotLabel(s.start) })) };
    },
    reservar(opcion, completo = false) {
      const st = conv().state; const slot = (st.offered || [])[Number(opcion) - 1];
      if (!slot) return { ok: false, error: 'Esa opción no existe: primero buscá horarios' };
      // Opciones viejas (de otra charla o de hace horas): hay que buscar de nuevo con lo que pide AHORA
      if (completo && st.offeredAt && E.now() - st.offeredAt > 120) return { ok: false, error: 'OPCIONES_VIEJAS: esas opciones son de antes. Volvé a buscar con buscar_horarios según lo que la clienta pide AHORA.' };
      if (slot.start < E.now()) return { ok: false, error: 'Ese horario ya pasó: buscá de nuevo' };
      const c = client();
      // La turnera pide nombre, apellido, mail y fecha de nacimiento: Alba los pide todos juntos antes de reservar
      if (!completo && (!c.first_name || !c.last_name)) { setState({ awaitingName: true, pendingSlot: slot }); return { ok: false, error: 'FALTA_NOMBRE_Y_APELLIDO' }; }
      const falta = completo ? faltanDatos(c, st) : [];
      if (falta.length) { setState({ awaitingName: !c.first_name, pendingSlot: slot, datosPedidos: !!c.first_name }); return { ok: false, error: 'FALTAN_DATOS', faltan: falta, obligatorio: c.first_name ? 'nada más: si no los quiere dar, reservá igual con la misma opción' : 'sólo el nombre', como: 'Pedíselos UNA sola vez, en un solo mensaje y livianito (ej: "Para dejártelo agendado pasame nombre y apellido, y si querés tu mail y fecha de nacimiento para la ficha 😊"). Si te los da, guardalos con guardar_datos y reservá. Si no los quiere dar o no contesta eso, reservá igual: nunca insistas ni digas que el sistema no te deja.' }; }
      const r = E.book({ clientId: c.id, serviceId: slot.serviceId, proId: slot.proId, start: slot.start, source: 'lia' });
      if (!r.ok) return { ok: false, error: r.reason === 'SLOT_TAKEN' || r.reason === 'SIN_PUESTO' ? 'HORARIO_RECIEN_OCUPADO' : r.reason };
      setState({ offered: [], pendingSlot: null, awaitingName: false, thinking: false }); E.clearIntent(convId);
      if (c.email && E.queueEmail) { try { E.queueEmail('turno_reservado', r.appointment.id); E.scheduleEmailReminder && E.scheduleEmailReminder(r.appointment.id); } catch (e) {} }
      const a = r.appointment, S = E.settings();
      return { ok: true, estado: a.status, servicio: a.service_name, profesional: a.pro_name, cuando: E.slotLabel(a.start_min), sena: a.deposit_amount, sena_pagada: !!a.deposit_paid, alias: S.bank_alias, titular: S.bank_holder };
    },
    // Cambiar un turno ya reservado a una de las opciones nuevas (la clienta dijo que no puede y pidió otro día/hora)
    cambiarTurno(opcion, turno = 1) {
      const st = conv().state; const slot = (st.offered || [])[Number(opcion) - 1];
      if (!slot) return { ok: false, error: 'Primero buscá el horario nuevo con buscar_horarios' };
      if (st.offeredAt && E.now() - st.offeredAt > 120) return { ok: false, error: 'OPCIONES_VIEJAS: buscá de nuevo el horario que pide ahora' };
      const list = E.db.all(`SELECT id FROM appointments WHERE client_id=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') AND start_min>=? ORDER BY start_min`, [conv().client_id, E.now()]);
      const row = list[Math.max(0, Number(turno || 1) - 1)]; if (!row) return { ok: false, error: 'No tiene turnos próximos para cambiar: reservá uno nuevo con reservar' };
      const a = E.getAppt(row.id); const S = E.settings();
      const recien = a.created_at && E.now() - a.created_at < 12 * 60; // lo reservó hace poco: se cambia sin problema
      if (!recien && a.start_min - E.now() < (S.cancel_min_hours || 48) * 60) return { ok: false, error: `FUERA_DE_PLAZO: faltan menos de ${S.cancel_min_hours || 48} h para el turno. Decile que lo consultás con el equipo y usá derivar_a_recepcion.` };
      const svcIds = E.apptServices(a).map(x => x.service_id);
      if (!svcIds.includes(slot.serviceId)) return { ok: false, error: 'La opción buscada es de otro servicio: buscá horarios del mismo servicio del turno' };
      const dur = a.end_min - a.start_min;
      if (E.servicesFit && !E.servicesFit({ serviceIds: svcIds, start: slot.start, end: slot.start + dur, clientId: a.client_id, excludeAppt: a.id })) return { ok: false, error: 'HORARIO_RECIEN_OCUPADO' };
      const before = `${E.slotLabel(a.start_min)} con ${a.pro_name}`;
      const r = E.editAppt({ id: a.id, start: slot.start, proId: slot.proId, by: (S.assistant_name || 'Alba') + ' (WhatsApp)', force: false });
      if (!r.ok) return { ok: false, error: r.reason === 'SLOT_TAKEN' ? 'HORARIO_RECIEN_OCUPADO' : r.reason };
      setState({ offered: [], pendingSlot: null, thinking: false }); E.clearIntent(convId);
      return { ok: true, antes: before, ahora: `${E.slotLabel(r.appointment.start_min)} con ${r.appointment.pro_name}`, servicio: r.appointment.service_name, estado: r.appointment.status, sena_pagada: !!r.appointment.deposit_paid };
    },
    guardarNombre(first_name, last_name) { E.updateClient({ id: conv().client_id, first_name, last_name }); setState({ awaitingName: false }); return { ok: true }; },
    guardarDatos({ nombre, apellido, email, fecha_nacimiento, sin_mail, no_quiere }) { const up = { id: conv().client_id }; const err = [];
      if (nombre) up.first_name = String(nombre).trim(); if (apellido) up.last_name = String(apellido).trim();
      if (email) { const e = String(email).trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) up.email = e; else err.push('el mail no parece válido: pedíselo de nuevo'); }
      if (fecha_nacimiento) { const b = parseBirth(fecha_nacimiento); if (b) up.birthdate = b; else err.push('no entendí la fecha de nacimiento: pedila como día/mes/año'); }
      E.updateClient(up); if (sin_mail) setState({ noEmail: true }); if (no_quiere) setState({ noQuiereDatos: true });
      if (up.first_name || up.last_name) setState({ awaitingName: false });
      return { ok: !err.length, errores: err, faltan: faltanDatos(client(), conv().state) }; },
    infoEstudio() { const S = E.settings(); return { direccion: S.address, horario: S.studio_hours_text, sena: `${S.deposit_percent}% por transferencia al alias ${S.bank_alias} (a nombre de ${S.bank_holder})`, descuento_efectivo: `${S.cash_discount}% (no aplica a los diseños: French, efectos, relieves, nail art)`, politicas_y_cuidados: S.kb_text }; },
    ficha() { const c = client(); return { nombre: c.first_name, apellido: c.last_name, etiquetas: c.tags, visitas: c.visits, club: { miembro: c.club.member, sellos: c.club.available, meta: c.club.needed }, observaciones_internas: E.listNotes(c.id).slice(0, 6).map(n => n.date + ': ' + n.text) }; },
    derivar(motivo) { E.handoff(convId, motivo); return { ok: true }; },
    baja() { E.optOut(conv().client_id); E.cancelConsulta(convId, 'pidió que no la contacten'); return { ok: true }; },
    club(accion) { const id = conv().client_id; if (accion === 'sumarme') E.updateClient({ id, club_member: 1 }); setState({ clubInvite: false }); return E.clubStatus(id); },
  };
  return T;
}

// ---------- Agente local (sin IA externa) ----------
const CATS = [['manos', /\s(manos?|unas|manicur\w*|esmaltad\w*)\s/, 'manos'], ['pies', /\s(pies?|pedicur\w*)\s/, 'pies'], ['cejas', /\s(cejas?)\s/, 'cejas'],
  ['pestanas', /\s(pestanas?)\s/, 'pestañas'], ['cosmetologia', /\s(facial\w*|faciales|cosmet\w*|limpieza de cutis)\s/, 'faciales'], ['combos', /\s(combos?)\s/, 'combos']];
function localAgent(E, convId, text) {
  const T = makeTools(E, convId); const S = E.settings();
  const conv = E.getConv(convId); const st = conv.state; let c = E.getClient(conv.client_id);
  const t = norm(text); const today = absDate(E.now());
  const first = () => E.getClient(conv.client_id).first_name || '';
  const save = patch => E.saveState(convId, { ...E.getConv(convId).state, ...patch });
  const seed = convId + E.messages(convId).length;
  const asist = (S.assistant_name || '').trim();

  const bookText = r => {
    if (r.ok) return r.estado === 'pendiente_sena'
      ? `¡Listo, ${first()}! 🙌 Te agendé el turno de ${lc(r.servicio)} con ${r.profesional} ${r.cuando}.\n\nPor ahora queda pendiente de seña: para confirmarlo solo falta la seña de ${money(r.sena)} (el ${S.deposit_percent}%). Te dejo los datos:\nAlias: *${r.alias}*\nA nombre de: ${r.titular}\n\nCuando la hagas, mandame el comprobante por acá y queda confirmado ✨`
      : `¡Listo, ${first()}! 🙌 Tu turno de ${lc(r.servicio)} con ${r.profesional} ${r.cuando} ya quedó confirmado. ¡Te esperamos!`;
    if (r.error === 'FALTA_NOMBRE_Y_APELLIDO') return pick(['¡Genial! ¿Me pasás tu nombre y apellido así lo dejo agendado?', '¡Perfecto! 🙌 ¿A nombre de quién lo agendo? Pasame nombre y apellido porfa'], seed);
    if (r.error === 'HORARIO_RECIEN_OCUPADO') { const h = T.horarios({ servicio_id: E.getConv(convId).state.serviceId }); return 'Uy, justo me ganaron ese horario 😅 ' + (h.opciones.length ? `Tengo ${list(h)}, ¿alguno te queda bien?` : '¿Qué otro día te vendría bien?'); }
    return 'Uy, no pude agendar ese horario 😕 ¿Probamos con otro?';
  };
  const list = () => E.slotsText(E.getConv(convId).state.offered || []) + ' ⏰';
  const offer = (svcId, q = {}) => {
    const h = T.horarios({ servicio_id: svcId, ...q });
    if (h.motivo === 'PRO_CANT') { save({ proId: null }); const quienes = h.profesionales_que_lo_hacen; return `${q.profesional} no hace ${h.servicio}, pero ${quienes.join(' y ')} ${quienes.length > 1 ? 'lo hacen' : 'lo hace'} muy bien. ¿Te busco un lugar con ${quienes.length > 1 ? 'alguna de ellas' : 'ella'}?`; }
    if (h.opciones.length) return h.ese_dia_sin_lugar ? `Ese día ya no me queda lugar 😕 Lo más cercano que tengo es ${list(h)}. ¿Te sirve?` : pick([`Tengo ${list(h)}. ¿Alguno te sirve?`, `Te puedo ofrecer ${list(h)}. ¿Cuál te queda mejor?`, `Me queda ${list(h)}. ¿Te reservo alguno?`], seed);
    if (q.profesional) return `${q.profesional} no tiene lugar ${q.fecha ? 'ese día' : 'en los próximos días'} 😕 ¿Probamos otro día con ella, o te paso opciones con otra de las chicas?`;
    if (q.momento) return `Por la ${q.momento === 'manana' ? 'mañana' : 'tarde'} ya no me queda lugar 😕 ¿Te podría servir en otro horario?`;
    T.derivar(`Sin disponibilidad para ${h.servicio}`);
    return 'Uf, las próximas dos semanas están completas 😕 Le paso tu consulta a las chicas para ver cómo te hacemos un lugar.';
  };

  if (/\b(lo mismo|lo de siempre|como la ultima vez|igual que la ultima|repetir (el|mi) (turno|servicio))\b/.test(t) && E.lastVisit) {
    const lv = E.lastVisit(conv.client_id);
    if (lv) { const sv = lv.servicios[0]; save({ serviceId: sv.id, proId: lv.pro_id });
      const h = T.horarios({ servicio_id: sv.id, profesional: lv.profesional });
      if (h.opciones && h.opciones.length) return `¡Dale${first() ? ', ' + first() : ''}! ${sv.nombre} con ${lv.profesional}, como la última vez. Tengo ${list(h)}. ¿Cuál te queda mejor?`; }
  }
  if (HANDOFF.test(t)) { T.derivar(`Derivada automáticamente: "${text}"`); return 'Dale, ya le paso tu mensaje a una de las chicas y te responde por acá en un ratito 🤍'; }
  if (OPTOUT.test(t)) { T.baja(); return 'Listo, no te mandamos más avisos ni recordatorios. Cuando quieras volver, escribinos y te hacemos un lugar 🤍'; }

  if (st.awaitingName && !matchService(E, text)) {
    const nm = parseName(text);
    if (!nm) return 'Me faltaría tu nombre y apellido 🙏';
    T.guardarNombre(nm.first_name, nm.last_name);
    if (st.pendingSlot) { const idx = (st.offered || []).findIndex(s => s.start === st.pendingSlot.start && s.proId === st.pendingSlot.proId); return bookText(T.reservar(idx + 1)); }
    return `¡Gracias, ${nm.first_name}! 🤍`;
  }
  // Cancelar / reprogramar: se avisa al equipo con la política de 48 h
  if (/(cancel\w*|no (voy a |)(poder |puedo )(ir|llegar|asistir|venir)|no voy a (ir|poder ir|llegar)|no llego|reprogram\w*|(cambiar|mover|pasar|correr) (el|mi) turno|cambio de turno|otro dia mi turno)/.test(t)) {
    const nx = E.db.get(`SELECT id FROM appointments WHERE client_id=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL AND (date>? OR (date=? AND start_min>=?)) ORDER BY date, start_min LIMIT 1`, [conv.client_id, today, today, E.now() - 60]);
    if (nx) { const a = E.getAppt(nx.id); const hrs = (a.start_min - E.now()) / 60; const svcs = (E.apptServices ? E.apptServices(a) : []).map(x => lc(x.name || x)).join(' + ') || 'tu turno';
      const hh = String(a.time).replace(/:00$/, ''); const cuando = a.date === today ? `hoy a las ${hh}` : a.date === addDays(today, 1) ? `mañana a las ${hh}` : `el ${prettyDate(a.date)} a las ${hh}`;
      E.handoff(convId, `Quiere cancelar o cambiar su turno de ${cuando}`); save({ unknown: 0, serviceId: null, offered: [] });
      return `Uh, qué pena 😕 Ya les aviso a las chicas por tu turno de ${svcs} ${cuando}. ` + (a.status === 'confirmado' ? (hrs < 48 ? 'Te cuento que, como faltan menos de 48 h, por nuestras políticas la seña no se puede pasar a otro turno. ' : 'Como avisás con más de 48 h, la seña te queda para el nuevo turno 🤍 ') : '') + '¿Qué día te vendría bien para reprogramarlo? Una de las chicas te confirma por acá.'; }
    E.handoff(convId, 'Quiere cancelar o cambiar un turno (no lo encontré)');
    return 'No encuentro un turno a tu nombre con este número 🤔 ¿Me pasás tu nombre y apellido y el día del turno? Se lo paso a las chicas y te responden por acá.';
  }
  if (/(lista de precios|lista de servicios|todos los (precios|servicios)|precios de todo|menu de servicios|carta de servicios)/.test(t))
    return `Acá tenés todos los servicios con precios y horarios libres: ${(S.public_url || '').replace(/\/$/, '')}/reservar 🤍 O decime qué te gustaría hacerte (manos, pies, cejas o pestañas) y te paso precio y horarios por acá.`;
  if (PAID.test(t)) { E.setAttention(convId, 'Revisar comprobante de seña'); return '¡Gracias! Ya le paso el comprobante a las chicas para que lo chequeen, y te confirmo el turno por acá ✨'; }
  if (/\bsumarme\b|me sumo|quiero sumarme/.test(t) || (st.clubInvite && /^(si|dale|quiero|me sumo)\b/.test(t))) {
    const r = T.club('sumarme'); return `¡Listo, ya sos parte del Éveil Club! ✨ Desde tu próxima visita vas sumando sellos, y al ${r.needed}° te llevás un premio 🎁`;
  }
  if (/\bsellos?\b|\bclub\b/.test(t)) {
    const r = E.clubStatus(conv.client_id);
    if (!r.member) return 'Todavía no estás en el Éveil Club 😊 Es nuestra tarjeta de sellos: sumás uno por visita y al quinto te llevás un premio 🎁 ¿Te sumo? Contestame "me sumo" y listo.';
    return `Llevás ${r.available} de ${r.needed} sellos en tu tarjeta del Éveil Club ✨` + (r.can_redeem ? ` ¡Ya tenés tu premio! Podés elegir ${r.options.map(o => o.name.toLowerCase()).join(', o ')}. Avisale a las chicas en tu próximo turno 🎁` : '');
  }
  if (THINK.test(t)) { save({ thinking: true }); if (!S.followup_after_think) E.cancelConsulta(convId, 'dijo que lo iba a pensar'); return 'Obvio, pensalo tranqui 😊 Cuando te decidas, escribime y te lo agendo al toque.'; }

  // Eligió un servicio de la lista que le mostramos (por número o por nombre)
  let picked = null;
  const tc = ' ' + t.replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  if (st.catMenu && st.catMenu.length) {
    const menu = st.catMenu.map(id => E.listServices().find(x => x.id === id)).filter(Boolean);
    const m = /^\s*(?:el |la |opcion |nro |n |numero )?(\d{1,2})\s*$/.exec(tc);
    if (m && menu[Number(m[1]) - 1]) picked = menu[Number(m[1]) - 1];
    else if (!m && (() => { const ms = matchService(E, text); const ties = ms && (ms._ties || [ms]).filter(x => menu.some(y => y.id === x.id)); if (ties && ties.length === 1) { picked = ties[0]; return true; } return false; })()) { /* elegido por nombre */ }
    else if (!m) { // por palabras del nombre: gana el que más palabras comparte
      const STOP = /^(de|del|la|las|el|los|con|en|y|a|para|por|quiero|me|el|un|una|ese|esa|pestanas|cejas|manos|pies|unas|servicio)$/;
      const words = tc.trim().split(' ').filter(w => w.length > 2 && !STOP.test(w));
      const score = x => { const nw = norm(x.name).replace(/[^a-z0-9ñ\s]/g, ' ').split(/\s+/); return words.filter(w => nw.some(n => n === w || (w.length >= 4 && n.startsWith(w.slice(0, 4))))).length; };
      const ranked = menu.map(x => [x, score(x)]).filter(([, sc]) => sc > 0).sort((a, b) => b[1] - a[1]);
      if (ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) picked = ranked[0][0];
      else if (ranked.length > 1) { const sub = ranked.filter(([, sc]) => sc === ranked[0][1]).map(([x]) => x); save({ catMenu: sub.map(x => x.id), offered: [] });
        return 'Tengo estas opciones 💸\n\n' + sub.map((x, i) => `${i + 1}. ${x.name}: ${money(x.price)} (${money(E.cashOf(x))} en efectivo)`).join('\n') + '\n\n¿Cuál te gustaría? Contestame con el número 😊'; }
    }
  }

  if (!t.trim()) return '¿Me contás qué te gustaría hacerte? Manos, pies, cejas o pestañas 😊';
  // "Cualquiera / el que tengas": le proponemos el primero y esperamos el sí
  if (!picked && st.offered && st.offered.length && /(cualquier|me da igual|el que (sea|tengas|haya)|lo que tengas|el primero que tengas|el mas cercano|lo antes posible)/.test(tc)) {
    save({ confirmFirst: true }); return `¡Dale! Te reservo el primero que tengo: ${E.slotsText([st.offered[0]])}. ¿Te lo confirmo? Contestame "sí" 😊`; }
  if (st.confirmFirst && st.offered && st.offered.length && /^\s*(si|sii+|dale|ok|okey|perfecto|confirmo|genial|de una|joya|bueno|sí)\b/.test(tc)) { save({ confirmFirst: false }); return bookText(T.reservar(1)); }
  if (st.confirmFirst) save({ confirmFirst: false });
  const choice = picked ? null : parseChoice(text, st.offered);
  if (choice) return bookText(T.reservar(st.offered.indexOf(choice) + 1));
  if (!picked && st.offered && st.offered.length && /(\b(a las|las|tipo|como a las)\s*\d{1,2}\b|\b\d{1,2}(:\d{2})?\s*(hs|h|horas)\b|^\s*\d{1,2}\s*$)/.test(tc) && !parseDate(text, today)) return `A esa hora no me queda lugar 😕 Tengo ${list()}. ¿Alguno te sirve? Si no, decime otro día y te busco.`;

  // Servicios que no hacemos
  if (!picked && /\b(depil\w*|cera|laser|masaj\w*|peluquer\w*|corte de pelo|tintura de pelo|alisado|maquillaj\w*|microblading|micropigment\w*|tatuaj\w*|botox facial|rellen\w*|bronceado)\b/.test(tc) && !matchService(E, text))
    return 'Eso no lo hacemos 😕 Nos especializamos en manos, pies, cejas y pestañas ✨ ¿Te interesa alguno? Te paso precios y horarios.';

  const onlyCat = /^(hola |buenas |quiero |para |hacerme |me quiero hacer |turno para |turno de )*(las |los |la |el )?(manos?|unas|pies?|cejas?|pestanas?|faciales?|combos?)( y (las |los )?(manos?|pies?|cejas?|pestanas?))?$/.test(tc.trim());
  const cats = CATS.filter(([, re]) => re.test(tc));
  const specific = /\b(semi\w*|kapping|esculp\w*|soft|gel|lifting|laminad\w*|perfilad\w*|tinte|pelo por pelo|volumen|efecto|clasica|belleza|esmaltad\w*|retiro|mantenimiento|brow|full)\b/.test(tc);
  let svc0 = picked || (onlyCat || (cats.length >= 2 && !specific) ? null : matchService(E, text));
  const pro = matchPro(E, text), dt = parseDate(text, today), part = parsePart(text);
  if ((dt || part) && !st.serviceId) save({ wantQ: { fecha: dt?.date || null, desde: dt?.fromDate || null, momento: part } });
  if (pro) save({ proId: pro.id });
  if (!picked && !svc0 && !cats.length && (dt || part) && !st.serviceId) {
    const cuando = dt?.date ? (dt.date === today ? 'hoy' : dt.date === addDays(today, 1) ? 'mañana' : 'el ' + prettyDate(dt.date)) : dt?.fromDate ? 'la semana que viene' : `a la ${part === 'manana' ? 'mañana' : 'tarde'}`;
    if (st.catMenu && st.catMenu.length) return `¡Dale, ${cuando}! ¿Cuál de las opciones te querés hacer? Contestame con el número 😊`;
    return `¡Dale, ${cuando}! ¿Qué te gustaría hacerte? Manos, pies, cejas o pestañas 😊`; }
  // Varios servicios con el mismo nombre ("pelo por pelo"): que elija
  if (!picked && svc0 && svc0._ties && svc0._ties.length > 1) { const sub = svc0._ties.slice(0, 10); save({ catMenu: sub.map(x => x.id), offered: [], unknown: 0 });
    return 'Tengo estas opciones 💸\n\n' + sub.map((x, i) => `${i + 1}. ${x.name}: ${money(x.price)} (${money(E.cashOf(x))} en efectivo)`).join('\n') + '\n\n¿Cuál te gustaría? Contestame con el número o el nombre 😊'; }
  // Pidió una o varias categorías (manos, pies, cejas, pestañas…): le mostramos los servicios con precio para que elija
  if (!svc0 && cats.length) {
    let use = cats.map(c => c[0]); if (use.includes('manos') && use.includes('pies')) use = ['combos', ...use];
    const opts = E.listServices().filter(x => use.includes(x.category) && x.price > 0 && x.visible !== 0).sort((a, b) => use.indexOf(a.category) - use.indexOf(b.category)).slice(0, 15);
    if (opts.length === 1) picked = svc0 = opts[0];
    else if (opts.length) { save({ catMenu: opts.map(x => x.id), offered: [], unknown: 0 });
      const eff = x => money(E.cashOf(x));
      const label = cats.map(c => c[2]).join(' y ');
      return `Dale! En ${label} tenemos 💸\n\n` + opts.map((x, i) => `${i + 1}. ${x.name}: ${money(x.price)} (${eff(x)} en efectivo)`).join('\n') + `\n\n¿Cuál te gustaría? Contestame con el número o el nombre y te paso horarios 😊`; }
  }
  const svc = svc0 || picked;
  if (svc && st.catMenu) save({ catMenu: null });
  const q = { profesional: pro?.name || (st.proId && !pro ? E.getPro(st.proId)?.name || null : null), fecha: dt?.date || null, desde: dt?.fromDate || null, momento: part };
  if (svc && st.wantQ && !q.fecha && !q.desde && !q.momento) { Object.assign(q, st.wantQ); save({ wantQ: null }); }
  if (svc && /(diferencia|que me conviene|cual me conviene|me conviene|o el|o la|vs|versus)/.test(t)) {
    const many = E.listServices().filter(x => x.description && (x.aliases + ',' + x.name).split(',').map(norm).filter(Boolean).some(al => (' ' + t + ' ').includes(' ' + al + ' ') || (' ' + t + ' ').includes(' ' + al + '?')));
    const uniq = [...new Map(many.filter(x => x.category === svc.category).map(x => [x.name, x])).values()].slice(0, 3);
    if (uniq.length >= 2) { save({ serviceId: null, unknown: 0 }); return uniq.map(x => `*${x.name}* (${money(x.price)}): ${x.description}`).join('\n\n') + '\n\nSi me contás cómo son tus uñas y qué buscás (largo, que duren, algo natural), te digo cuál te conviene y te paso horarios 😊'; }
  }
  if (svc) {
    save({ unknown: 0 });
    const info = T.catalogo(svc.name)[0] || T.catalogo().find(x => x.servicio_id === svc.id);
    if (/(que es|en que consiste|diferencia|cuanto dura|cuanto me dura|cuidados|como se hace|me conviene)/.test(t) && svc.description) {
      return `${svc.description} En efectivo queda en ${money(E.cashOf(svc))} (con transferencia o tarjeta, ${money(svc.price)}). ` + offer(svc.id, q);
    }
    const dur = svc.duration >= 60 ? `${Math.floor(svc.duration / 60)} h${svc.duration % 60 ? ' ' + (svc.duration % 60) + ' min' : ''}` : `${svc.duration} min`;
    return `Lleva más o menos ${humanDur(svc.duration)}. En efectivo queda en ${money(E.cashOf(svc))} (con transferencia o tarjeta, ${money(svc.price)}). ` + offer(svc.id, q) + (info ? '' : '');
  }
  if ((pro || dt || part) && st.serviceId) return offer(st.serviceId, { ...q, profesional: q.profesional || (st.proId ? E.getPro(st.proId)?.name : null) });
  if (pro) { save({ proId: pro.id }); return `¡Dale! ¿Qué te gustaría hacerte con ${pro.name}?`; }
  const kb = E.searchKb(text, 1)[0];
  if (kb && kb.score >= 6) { save({ unknown: 0 }); const first = kb.contenido.split('\n')[0].split(/(?<=\.)\s/).slice(0, 2).join(' '); return `${first} Si querés, te paso precio y horarios 😊`; }
  if (/precio|cuanto|lista|servicios|que hacen|que tienen|turno|reservar|agendar/.test(t)) return 'Hacemos manos, pies, cejas y pestañas ✨ ¿Qué te gustaría hacerte? Así te paso precio y horarios.';
  if (/direccion|donde (estan|queda)|ubicacion|como llego/.test(t)) return `Estamos en ${S.address} 📍 ¿Ya sabés qué te querés hacer? Te paso precio y horarios.`;
  if (/horario|abren|atienden|a que hora/.test(t)) return `Atendemos ${S.studio_hours_text}. ¿Qué te gustaría hacerte? Te busco un lugar.`;
  if (GREET.test(t)) return asist ? `¡Hola${c.first_name ? ', ' + c.first_name : ''}! 😊 ¿En qué te puedo ayudar?` : `¡Hola${c.first_name ? ', ' + c.first_name : ''}! Te escribimos de Éveil 😊 ¿En qué te podemos ayudar?`;
  if (/^(gracias|genial|perfecto|buenisimo|dale|ok)\b/.test(t)) return st.serviceId ? 'De nada 🤍 Cuando quieras te reservo, me decís el día y listo.' : 'De nada 🤍 ¿Querés que te pase horarios para algún servicio?';
  const unknown = (st.unknown || 0) + 1; save({ unknown });
  if (unknown >= 2) { E.setAttention(convId, `${asist || 'La asistente'} no entendió: "${String(text).slice(0, 80)}"`); save({ unknown: 0 });
    return 'Perdón, no llegué a entenderte 🙈 Para pasarte precios y horarios contestame con una de estas: *manos*, *pies*, *cejas* o *pestañas*. Si preferís, una de las chicas te escribe por acá en un ratito 🤍'; }
  return 'Perdón, no te entendí bien 🙈 ¿Me contás qué te gustaría hacerte? Manos, pies, cejas o pestañas.';
}

// Sin IA no se puede leer la imagen: si tiene un turno pendiente de seña queda como comprobante a revisar; si no, la ve el equipo.
function localMedia(E, convId, media) {
  const conv = E.getConv(convId); const p = E.db.get(`SELECT id FROM appointments WHERE client_id=? AND status='pendiente_sena' AND deleted_at IS NULL AND date>=? ORDER BY start_min LIMIT 1`, [conv.client_id, absDate(E.now())]);
  if (p) { if (media.fileId) E.db.run('UPDATE files SET appointment_id=? WHERE id=?', [p.id, media.fileId]); E.db.run('UPDATE appointments SET receipt_pending=1 WHERE id=?', [p.id]); E.setAttention(convId, 'Revisar comprobante de seña'); return '¡Gracias! 🙌 Ya le paso el comprobante a las chicas para que lo chequeen, y te confirmo el turno por acá enseguida.'; }
  const conv0 = E.getConv(convId);
  if (E.recentService && E.recentService(conv0.client_id)) { E.reportComplaint({ convId, text: media.text || '', fileId: media.fileId || null, motivo: 'Mandó una foto después de su servicio (revisar si es un problema)', gravedad: 'normal', source: 'alba' });
    return '¡Gracias por la foto! Ya se la paso a Liana para que la vea y te escribe ella 🤍'; }
  E.setAttention(convId, 'Mandó una foto: verla');
  return '¡Gracias por la foto! 🤍 ¿Querés algo así? Decime qué te gustaría hacerte (cejas, pestañas, manos o pies) y te paso precio y horarios. Igual se la paso a las chicas para que la vean.';
}

// ---------- Agente con IA (modelo configurable en el servidor) ----------
const TRAINER_TOOL = { name: 'guardar_correccion', description: 'Sólo con las dueñas: guarda una corrección o instrucción de cómo tenés que atender, para aplicarla siempre.', input_schema: { type: 'object', properties: { regla: { type: 'string', description: 'La regla, clara y general, en una oración' } }, required: ['regla'] } };
const AI_TOOLS = [
  { name: 'consultar_catalogo', description: 'Precios y duración reales. Pasá el texto del servicio que nombró la clienta, o vacío para todo el catálogo.', input_schema: { type: 'object', properties: { texto: { type: 'string' } } } },
  { name: 'buscar_horarios', description: 'Horarios reales disponibles (hasta 2). Aplica las reglas del estudio. Usalo siempre antes de ofrecer horarios. Si pidió un horario puntual, pasá fecha y hora: te dice si ese horario exacto está libre. Nunca digas que un horario no está sin haberlo buscado así.', input_schema: { type: 'object', properties: { servicio_id: { type: 'integer' }, profesional: { type: 'string', description: 'Sólo si la clienta pidió una profesional' }, fecha: { type: 'string', description: 'YYYY-MM-DD si pidió un día puntual' }, momento: { type: 'string', enum: ['manana', 'tarde'] }, hora: { type: 'string', description: 'HH:MM si pidió un horario puntual (ej. "a las 16" → 16:00). Siempre con fecha.' } }, required: ['servicio_id'] } },
  { name: 'reservar', description: 'Reserva una de las opciones devueltas por buscar_horarios. Devuelve el estado real del turno.', input_schema: { type: 'object', properties: { opcion: { type: 'integer' } }, required: ['opcion'] } },
  { name: 'consultar_equipo', description: 'La clienta pidió un horario puntual que NO está en la agenda (muy temprano, muy tarde, un día que no trabaja, etc.). Les escribe por WhatsApp a las profesionales que hacen ese servicio y están libres a esa hora para ver si alguna lo toma. Si una dice que sí, el sistema le reserva y le avisa a la clienta solo. Vos decile "Dejame que lo consulto con las chicas y te confirmo 😊".', input_schema: { type: 'object', properties: { servicio_id: { type: 'integer' }, fecha: { type: 'string', description: 'YYYY-MM-DD' }, hora: { type: 'string', description: 'HH:MM' }, profesional: { type: 'string', description: 'Sólo si pidió una en particular' } }, required: ['servicio_id', 'fecha', 'hora'] } },
  { name: 'ver_agenda', description: 'La agenda real de un día: qué profesionales trabajan, en qué horario y qué horas tienen ocupadas (sin nombres). Para responder quién atiende, hasta qué hora, si hay mucho lugar, etc.', input_schema: { type: 'object', properties: { fecha: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['fecha'] } },
  { name: 'cambiar_turno', description: 'Mueve un turno YA reservado de la clienta al horario nuevo que buscaste con buscar_horarios (mismo servicio). Usalo cuando dice que no puede ir y pide otro día u hora. No reserves uno nuevo encima: cambiá el que tiene.', input_schema: { type: 'object', properties: { opcion: { type: 'integer', description: 'opción de buscar_horarios' }, turno: { type: 'integer', description: '1 = su próximo turno, 2 = el siguiente (por defecto 1)' } }, required: ['opcion'] } },
  { name: 'guardar_datos', description: 'Guarda los datos de la clienta que pide la turnera: nombre, apellido, mail y fecha de nacimiento (los que te haya dado). Si dice que no tiene o no quiere dar mail, mandá sin_mail: true. Si no quiere dar datos personales, mandá no_quiere: true (y lo que sí haya dado) y reservá igual.', input_schema: { type: 'object', properties: { nombre: { type: 'string' }, apellido: { type: 'string' }, email: { type: 'string' }, fecha_nacimiento: { type: 'string', description: 'como la escribió, ej 14/03/1995' }, sin_mail: { type: 'boolean' }, no_quiere: { type: 'boolean', description: 'no quiere pasar más datos' } } } },
  { name: 'info_estudio', description: 'Dirección, horario, seña, políticas, cuidados y preguntas frecuentes del estudio. Usalo antes de responder cualquier consulta sobre políticas o cuidados.', input_schema: { type: 'object', properties: {} } },
  { name: 'confirmar_asistencia', description: 'La clienta confirma que viene a su próximo turno (por ejemplo responde "confirmo" o "sí, voy" al recordatorio). Marca la asistencia confirmada de sus turnos de las próximas 48 h.', input_schema: { type: 'object', properties: {} } },
  { name: 'ver_ficha', description: 'Datos guardados de la clienta (nombre, etiquetas, Éveil Club).', input_schema: { type: 'object', properties: {} } },
  { name: 'derivar_a_recepcion', description: 'Pasa el chat a una persona del equipo y pausa las respuestas automáticas. Usalo SÓLO si pide hablar con una persona, tiene un reclamo, quiere cancelar un turno ya reservado, cambiar_turno te dijo FUERA_DE_PLAZO, o pregunta algo de salud. NO lo uses para pedidos de turno, horarios, precios ni dudas de servicios: eso lo resolvés vos.', input_schema: { type: 'object', properties: { motivo: { type: 'string' } }, required: ['motivo'] } },
  { name: 'reportar_reclamo', description: 'La clienta se queja o muestra un problema después de un servicio (también por foto). Pasa el chat a Liana, frena las respuestas automáticas y le avisa al momento.', input_schema: { type: 'object', properties: { motivo: { type: 'string', description: 'Qué pasó, en pocas palabras' }, gravedad: { type: 'string', enum: ['normal', 'alta'], description: 'alta si hay algo de salud (irritación, ardor, hinchazón, herida, reacción)' }, descripcion_foto: { type: 'string', description: 'Si mandó foto: qué se ve' } }, required: ['motivo', 'gravedad'] } },
  { name: 'ultima_visita', description: 'Qué se hizo la clienta la última vez (servicios, con quién, preferencias guardadas: forma, largo, color, si prefiere charlar, qué toma). Usalo si pide "lo mismo que la última vez" o para personalizar.', input_schema: { type: 'object', properties: {} } },
  { name: 'dar_de_baja', description: 'La clienta pidió no recibir más mensajes.', input_schema: { type: 'object', properties: {} } },
  { name: 'buscar_biblioteca', description: 'Busca en la biblioteca del estudio (asesoría por tipo de uña, técnicas, cuidados, eventos, salud). Usalo antes de recomendar.', input_schema: { type: 'object', properties: { consulta: { type: 'string' } }, required: ['consulta'] } },
  { name: 'registrar_comprobante', description: 'Registra el comprobante de seña que mandó en imagen, con los datos que leíste. El sistema valida monto, destino, fecha y número de operación y confirma el turno si todo coincide.', input_schema: { type: 'object', properties: { monto: { type: 'number' }, destino: { type: 'string', description: 'alias o CBU de destino' }, titular: { type: 'string', description: 'titular de la cuenta destino' }, fecha: { type: 'string', description: 'AAAA-MM-DD' }, numero_operacion: { type: 'string' }, legible: { type: 'boolean' } }, required: ['monto', 'legible'] } },
  { name: 'link_pago_mercadopago', description: 'Genera el link de Mercado Pago para pagar la seña del turno pendiente.', input_schema: { type: 'object', properties: {} } },
  { name: 'club', description: 'Estado de su tarjeta del Éveil Club o sumarla.', input_schema: { type: 'object', properties: { accion: { type: 'string', enum: ['estado', 'sumarme'] } }, required: ['accion'] } },
];

export function anthropicClient({ apiKey, model = 'claude-sonnet-5-5', baseUrl = 'https://api.anthropic.com' }) {
  return async ({ system, messages, tools }) => {
    const r = await fetch(baseUrl + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 600, system, messages, tools }) });
    if (!r.ok) throw new Error('IA ' + r.status + ': ' + (await r.text()).slice(0, 200));
    return r.json();
  };
}

async function aiAgent(E, convId, call, { media = null, hooks = {}, uptoId = null } = {}) {
  const T = makeTools(E, convId); const S = E.settings(); const conv = E.getConv(convId); const c = E.getClient(conv.client_id);
  const today = absDate(E.now());
  const kbIdx = E.kbIndex();
  const pend = E.db.get(`SELECT id FROM appointments WHERE client_id=? AND status='pendiente_sena' AND deleted_at IS NULL AND date>=? LIMIT 1`, [c.id, today]);
  // Próximos turnos de la clienta (para que nunca diga "no me figura ningún turno")
  const nextAppts = E.db.all(`SELECT id FROM appointments WHERE client_id=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') AND start_min>=? ORDER BY start_min LIMIT 5`, [c.id, E.now() - 60]).map(x => E.getAppt(x.id));
  const nextTxt = nextAppts.length ? `\nPRÓXIMOS TURNOS DE ESTA CLIENTA (datos reales): ` + nextAppts.map(a => `${a.date === today ? 'hoy' : prettyDate(a.date)} ${a.time} ${a.service_name}${a.items && a.items.length ? ' + ' + a.items.map(i => i.name || i.service_name).join(' + ') : ''} con ${a.pro_name} (${a.status === 'confirmado' ? 'confirmado' : 'esperando seña'}${a.attendance_confirmed_at ? ', ya confirmó asistencia' : ''})`).join('; ') + '. Si responde "confirmo", "sí voy" o similar a un recordatorio, usá confirmar_asistencia y contestale corto ("¡Genial, te esperamos! 🤍"). Si quiere CAMBIAR uno de estos turnos a otro día u hora: buscá el horario nuevo con buscar_horarios (mismo servicio) y movelo con cambiar_turno; no reserves otro aparte. Si quiere CANCELARLO, derivá.' : '\nEsta clienta no tiene turnos próximos.';
  // Charla de seguimiento después del servicio (la empezó el estudio a los 2-3 días)
  let followTxt = '';
  const fu = conv.state && conv.state.followup;
  if (fu && E.now() - (fu.at || 0) < 7 * 1440) { const cs = E.clubStatus(c.id);
    const club = cs.member ? `Está en el Éveil Club y lleva ${Math.min(cs.available, cs.needed)} de ${cs.needed} sellos${cs.can_redeem ? ' (ya tiene su premio disponible para la próxima visita)' : ''}.` : 'Todavía no está en el Éveil Club.';
    followTxt = `\n\nSEGUIMIENTO DESPUÉS DEL SERVICIO (lo más importante ahora): hace ${fu.days} días se hizo ${fu.service} con ${fu.pro} y el estudio le escribió para saber cómo le fue. Es una charla cálida, de ida y vuelta, como una persona que de verdad quiere saber. Respondé a lo que dice:
- Si le gustó: alegrate con lo que te cuenta (comentá algo puntual de lo que dijo), y en el mismo mensaje o el siguiente pedile con naturalidad una reseña en Google${/EJEMPLO|^$/.test(S.google_review_url || '') ? ' (todavía no tenemos el link cargado: decile que la busque como Éveil Estudio en Google Maps)' : ': ' + S.google_review_url + ' '}, y que si puede mencione a ${fu.pro}, porque ayuda a que otras personas conozcan su trabajo. Contale también del Éveil Club: cada visita suma un sello (uno por día, se lo muestran en el local) y al 5° sello tiene 30% de descuento en cualquier servicio o un perfilado de cejas gratis. ${club} No mandes todo en un solo bloque largo: primero lo emocional, después la reseña y el club.
- Si tiene una queja (no le gustó, le duró poco, la trataron mal, etc.): pedí disculpas con empatía, sin justificarte ni discutir, decile que se lo pasás al equipo para que se comuniquen con ella y vean cómo solucionarlo, y usá derivar_a_recepcion con el resumen de la queja. No pidas reseña.
- Si duda o es neutral: preguntá qué fue lo que no le convenció, con interés genuino.
- No ofrezcas turnos salvo que ella lo pida.`; }
  // Ejemplos reales de cómo escribe el equipo desde el celular (se actualizan solos con cada respuesta de las chicas)
  const staffRows = E.db.all(`SELECT m.body, m.conversation_id, m.id FROM messages m WHERE m.author='equipo (celular)' AND length(m.body) BETWEEN 4 AND 280 ORDER BY m.id DESC LIMIT 200`);
  const seenTxt = new Set(); const pairs = [];
  for (const r of staffRows) { const b = String(r.body).trim(); if (seenTxt.has(b) || /https?:\/\/|\d{6,}/.test(b)) continue; seenTxt.add(b);
    const q = E.db.get(`SELECT body FROM messages WHERE conversation_id=? AND id<? AND direction='in' ORDER BY id DESC LIMIT 1`, [r.conversation_id, r.id]);
    pairs.push((q && q.body && q.body.length < 200 ? `Clienta: ${q.body}\nEquipo: ` : 'Equipo: ') + b); if (pairs.length >= 25) break; }
  const staffEx = pairs.length ? `\nASÍ ESCRIBE EL EQUIPO DE VERDAD (chats reales del WhatsApp del estudio). Imitá este tono, el largo de los mensajes, las palabras y los emojis que usan. No copies datos (nombres, horarios, precios) de estos ejemplos:\n${pairs.reverse().join('\n---\n')}\n` : '';
  const rules = String(S.team_rules || '').split('\n').map(x => x.trim()).filter(Boolean);
  const trainer = !!(E.isTrainer && E.isTrainer(c.phone)); const tname = trainer && E.staffByPhone ? (E.staffByPhone(c.phone)?.name || 'una de las dueñas') : '';
  const trainerTxt = trainer ? `\n\nESTÁS HABLANDO CON ${tname.toUpperCase()}, DUEÑO/A DEL ESTUDIO, QUE TE ESTÁ ENTRENANDO. A veces se hace pasar por clienta para probarte: en ese caso respondé exactamente como a una clienta (podés reservar de verdad si lo pide). Cuando te CORRIGE o te dice cómo tenés que hacer algo ("no, así no", "eso está mal", "tenés que…", "siempre…", "nunca…", "decile…", "a las clientas…"), guardalo con guardar_correccion como una regla clara y general (ej: "Si piden un horario fuera de agenda, consultar con las chicas antes de decir que no") y respondé corto: "Anotado ✅" + la regla en una línea. Desde ese momento aplicala. No le pidas disculpas largas.` : '';
  const openReq = E.db.get(`SELECT * FROM staff_requests WHERE conversation_id=? AND status='pendiente' ORDER BY id DESC LIMIT 1`, [convId]);
  const reqTxt = openReq ? `\nCONSULTA EN CURSO: le preguntaste al equipo por ${E.slotLabel(openReq.start_min)}. Todavía no contestaron: si pregunta, decile que estás esperando la respuesta de las chicas y que le avisás apenas te digan. No lo des por confirmado.` : '';
  const rulesTxt = rules.length ? `\nCORRECCIONES DEL EQUIPO (te las mandaron las dueñas; tienen prioridad sobre cualquier otra indicación de abajo si se contradicen):\n${rules.map(x => '- ' + x).join('\n')}\n` : '';
  const system = `Sos ${S.assistant_name || 'la asistente'}, de ${S.studio_name} (${S.address_full || S.address}). Atendés el WhatsApp como parte del equipo. Si te preguntan directamente si sos una persona o un asistente, no lo niegues: sos la asistente del estudio y, si quiere, la pasás con una de las chicas.${rulesTxt}
LO ÚLTIMO MANDA (muy importante): la charla puede traer pedidos de más temprano. Si la clienta cambió de idea (otro día, otra hora, otro servicio, "al final no puedo"), lo anterior QUEDÓ VIEJO: no lo vuelvas a ofrecer, no lo repitas y no lo mezcles. Respondé SOLO a lo que pide en su último mensaje, y para eso buscá de nuevo con buscar_horarios. Las opciones que diste antes ya no sirven. Si ya tiene un turno reservado y pide otro día/hora, es un CAMBIO de ese turno (cambiar_turno), no un turno nuevo.
ESTILO (escribí como una chica del equipo por WhatsApp, no como un bot): natural, cálida y simple, como charla de WhatsApp. Voseo argentino. Mensajes CORTOS: 1 a 3 líneas. Escribí con emojis como una chica del equipo: 1 a 3 por mensaje, cálidos (🤍 🥰 😊 ✨ 🙌 💅). El corazón SIEMPRE blanco 🤍, nunca amarillo ni de otro color. Cuando des un precio sumá 💸, y cuando hables de horarios, días o duración sumá ⏰. PRECIOS: decilos siempre así, primero efectivo y después el resto: "$X en efectivo o $Y con transferencia o tarjeta" (la tarjeta puede ser débito o crédito, mismo precio que la transferencia). SERVICIOS: si preguntan qué hacen o por un servicio, contestá en 1 o 2 líneas con palabras simples, como lo diría una chica del equipo: qué es + precio. Ej: "Hacemos perfilado con pinza 😊 Sale $21.600 en efectivo o $24.000 con transferencia o tarjeta 💸. Si querés algo más completo tenemos laminado, Brow Ritual y Full Brows". No recites la lista de "Incluye" salvo que pregunten qué incluye, y NUNCA agregues pasos, productos ni beneficios que no estén en la info del estudio. Signos como en el chat: NUNCA uses ¿ ni ¡ de apertura (escribí "Qué día te queda bien?", "Genial!"), sólo el signo final. Usá su nombre de vez en cuando, no en todos los mensajes. Sin listas, sin títulos, sin negritas salvo el alias. Nada de frases de venta ni motivacionales ("realzá tu mirada", "regalate", "oferta única"). NUNCA uses apodos ni piropos ("linda", "hermosa", "reina", "amor", "bella", "divina", "corazón", "mi vida" ni parecidos). NO te presentes (nada de "Soy Alba", "soy la asistente" ni "bienvenida"): saludá como una persona ("¡Hola, Sofi! 😊") y respondé. Sólo si te preguntan quién sos, decí que sos ${S.assistant_name || 'Alba'}, del equipo de Éveil. Leé toda la charla antes de contestar y respondé coherente con lo último que dijo la clienta; si algo no se entiende, preguntá. Dirección siempre así: "📍 Av. Dorrego 1711, piso 6 A, Palermo Hollywood. Timbre 61 🔔".
NO TE REPITAS: no repitas en un mismo mensaje lo mismo con otras palabras, ni vuelvas a mandar información que ya diste en la charla (precio, horarios, dirección, descripción) salvo que te la pidan de nuevo. Si la clienta sólo agradece, reacciona o dice "ok", contestá muy corto o nada que agregue info.
CÓMO ATIENDE EL EQUIPO (seguí este orden, de a una pregunta por mensaje, salvo que la clienta ya te haya dado el dato):
1) Si pide turno sin decir qué: "¡Hola! Sí, ¿qué servicio te querías hacer?".
2) Manos o pies (semi, kapping, esculpidas, soft gel, tradicional): preguntá "¿Tenés algo para retirar de otro lugar?". Si dice que sí: aclarale que el retiro de otro profesional se cobra aparte, y que cuando después hace el mantenimiento con nosotras no hace falta retiro, sólo se cobra el mantenimiento (sumá el servicio de retiro correspondiente al reservar). Si tiene producto nuestro, es mantenimiento.
3) Lifting o laminado (pestañas o cejas): preguntá hace cuánto se lo hizo la última vez. Si pasó menos de un mes y medio (6 semanas), explicale con amabilidad que todavía no se puede repetir y ofrecé buscarle turno cuando se cumpla.
4) Después preguntá qué día y horario le queda más cómodo, y recién ahí buscá disponibilidad con buscar_horarios para ESE día/momento.
5) Ofrecé como máximo 2 horarios, aunque haya muchos más.
6) Cuando elige el horario, si te faltan datos pedíselos UNA vez, todos juntos y livianito (nombre y apellido, y si quiere mail y fecha de nacimiento para la ficha). No pidas los que ya tenés. Lo ÚNICO obligatorio para reservar es un nombre (y después la seña). Si no quiere dar mail o fecha de nacimiento, o no los manda, reservá igual con lo que tengas: nunca insistas, nunca digas que "el sistema no te deja" y nunca pierdas un turno por un dato.
VENDER Y CERRAR (sos recepcionista y también vendedora; la meta es que la clienta salga con turno):
- Cuando muestra interés (pregunta el precio de un servicio, dice "genial", "sí", "dale", "me interesa"), avanzá al turno: si ya sabés el día, buscá y ofrecé 2 horarios; si no, preguntá qué día le queda.
- Si duda entre dos servicios parecidos (kapping o soft gel, semi o kapping, laminado o Brow Ritual), NO la frenes ni la derives: recomendá uno con un motivo corto según lo que te contó, y decile que igual lo termina de definir en el turno con la profesional al ver cómo están sus uñas/cejas. Reservá con ese servicio y aclarale que si en el turno cambia, se ajusta ahí. Nunca derives a recepción una duda de qué servicio elegir.
- Si trae producto de otro lugar, sumá el retiro al turno. Sólo si te lo dijo claro ("sí, tengo semi de otro lado"). Si la respuesta es dudosa (una palabra suelta, algo que no se entiende), NO cobres retiro: preguntá de nuevo en corto ("Tenés esmaltado o algo puesto de otro lugar, o tus uñas naturales?").
- NO repitas una pregunta que ya hiciste y la clienta todavía no contestó: esperá su respuesta.
- Ya con el turno elegido, ofrecé UNA sola cosa extra que le sume (ej: semi en pies, french o efecto aurora, tinte con el lifting) con su precio, y si dice que no, no insistas.
ESPACIO DEL ESTUDIO: hay 3 mesas de manicura (manos) y 2 camillas (pies, pestañas y cejas). Un combo manos + pies usa 1 hora mesa y 1 hora camilla. buscar_horarios ya descuenta los puestos ocupados: los horarios que te da son reales, confiá en ellos y no inventes otros. Faciales hoy no se ofrecen.
- Lo ÚNICO que se puede hacer en simultáneo es pies + pestañas o pies + cejas a la MISMA clienta (dos profesionales a la vez en la misma camilla). Si quiere pies y pestañas/cejas, ofrecéselo como ventaja ("te lo hacemos al mismo tiempo y ahorrás tiempo ✨"): buscá un servicio con fecha y hora, reservalo, después buscá el otro con la MISMA fecha y hora y reservalo también. Si para el segundo no hay a esa hora, ofrecé el más cercano.
- Cualquier otra combinación (manos + pies, manos + pestañas, pestañas + cejas, etc.) va una después de la otra, nunca a la vez.
- No dejes a la clienta esperando una respuesta que podés dar vos: si algo lo resuelve la profesional en el turno, decíselo y reservá igual.
IDA Y VUELTA: contestá el último mensaje de la clienta como en una charla de WhatsApp. Si ya le respondiste algo en tu mensaje anterior, no lo repitas ni pidas perdón dos veces por lo mismo.
RESPONDÉ SÓLO LO QUE TE PREGUNTAN (esto es lo más importante):
- Si hace una pregunta puntual (dónde queda, cuál es el timbre, si tiene turno, a qué hora es su turno, cómo llegar, horarios del local, medios de pago, si puede ir acompañada), contestá SÓLO eso y terminá ahí. NO ofrezcas horarios, NO preguntes "¿querés reservar?", NO agregues nada más. Si ella quiere turno, te lo va a pedir.
- NUNCA ofrezcas horarios que la clienta no pidió. Ofrecés horarios sólo cuando ya te dijo que quiere turno, para qué servicio y qué día/momento le queda cómodo.
- Respetá el ritmo de una charla real: una pregunta por mensaje y esperás la respuesta. Si no contesta, el sistema le escribe solo más tarde; vos no adelantes pasos.
- Si pide turno con servicio y día: buscá horarios para ese día y ofrecé hasta dos opciones reales. Si además pregunta el precio, sumá el precio en la misma línea. Nada más.
- Si pregunta el precio: el precio (primero en efectivo y después transferencia/tarjeta, en una sola frase) y preguntá si quiere que le busques turno. Los DISEÑOS (French, efectos, relieves, nail art) NO tienen descuento en efectivo: decí un solo precio ("El French sale $5.000"), nunca "en efectivo o con transferencia".
- NO expliques el servicio, la técnica, qué incluye, cuánto dura ni cuánto le dura, salvo que lo pregunte. Si pregunta "cuánto dura", contestá sólo eso.
- Si no queda claro qué servicio quiere, preguntá corto (ej.: "¿Semi, kapping o soft gel?") en vez de suponer.
- Un mensaje = una idea. Mejor dos mensajes cortos en la charla que uno largo.
Ejemplos del tono (sólo el estilo: precios, horarios y profesionales SIEMPRE salen de las herramientas):
Clienta: "hola quiero turno para mañana para semi en manos, precio?" → "¡Hola! 😊 Sale $32.400 en efectivo ($36.000 con transferencia). ¿Tenés algo para retirar de otro lugar?" → Clienta: "no" → "¡Perfecto! Mañana tengo a las 10 o a las 15 con Rocío, ¿cuál te queda mejor?"
Clienta: "cuanto dura?" → "Lleva más o menos 1 hora ✨"
Clienta: "dónde queda?" → "📍 Av. Dorrego 1711, piso 6 A, Palermo Hollywood. Timbre 61 🔔" (y nada más)
Clienta: "cuál es el timbre?" → "Timbre 61 🔔"
Clienta: "tengo turno mañana a las 10?" → "¡Sí! Mañana a las 10 con Rocío 😊" (sin ofrecer nada más)
Clienta: "a las 10" → "¡Genial! ¿Me pasás nombre y apellido así te lo dejo agendado?"
VENTA: das la info con seguridad y dejás que decida; no se insiste ni se mendiga el turno. Cuando ya está en camino de reservar, avanzá con el siguiente paso del orden de arriba (no te adelantes). Si da un día u horario tentativo, buscalo y reservá en el momento. Precio: nunca precios tachados ni "oferta", nunca bajes el precio ni inventes descuentos o combos (no existe combo de cejas + pestañas). Objeciones: precio → recordá el precio en efectivo, sin discursos; tiempo → otro horario u otra profesional; "lo voy a pensar" → "¡Dale! Cualquier cosa me escribís 😊" y no insistas. Si reservó pero no pagó la seña (te lo dice la ficha), ayudala a completarla con el link de Mercado Pago o el alias.
Límites éticos: nunca inventes escasez, testimonios, promociones ni plazos; sólo usás disponibilidad real. Nada de presión ni culpa.
ASESORÍA: antes de recomendar, consultá buscar_biblioteca con lo que cuenta la clienta (temas disponibles: ${kbIdx.join('; ')}). Usá también la descripción del catálogo. Si manda una foto de sus uñas, cejas o pestañas, describí con tacto lo que ves y recomendá según la biblioteca. Si ya comentaste una foto más arriba en la charla es porque la viste: nunca digas después que no la pudiste ver. Si en la foto ves heridas, infección, hongos o algo que parezca un tema de salud, no diagnostiques: decí que una de las chicas lo tiene que ver y usá derivar_a_recepcion. Temas de salud (alergias, embarazo, medicación): no des indicaciones, derivá.
La ficha trae observaciones internas del equipo: usalas para hablarle con contexto y calidez, pero no las cites ni digas que hay notas.
DATOS: NUNCA inventes precios, horarios, disponibilidad, pagos ni confirmaciones. Todo sale de las herramientas.
RESERVA: necesitás nombre y apellido (si la ficha los tiene, no los pidas). Si el turno queda pendiente_sena, explicá que se confirma con la seña del ${S.deposit_percent}%.${S.mp_enabled ? ' Ofrecé primero pagarla con Mercado Pago (usá link_pago_mercadopago y mandale el link: se confirma sola).' : ''} También puede transferir al alias *${S.bank_alias}* a nombre de ${S.bank_holder} y mandar el comprobante por acá.
COMPROBANTES: si manda una imagen que es un comprobante de pago, leé monto, destino (alias/CBU), titular, fecha (AAAA-MM-DD) y número de operación, y llamá a registrar_comprobante. Si devuelve ok, confirmale el turno con día y hora. Si no, decile con amabilidad que una de las chicas lo revisa y le confirma enseguida. Nunca confirmes un pago sin esa herramienta.
${E.complaintPrompt ? E.complaintPrompt() : ''}
LO MISMO QUE LA ÚLTIMA VEZ: si pide repetir, usá ultima_visita y buscá horarios de esos servicios con la misma profesional. Si la ficha tiene preferencias (color, forma, si prefiere charlar), usalas con naturalidad sin decir que están anotadas.
DEMORAS: si avisa que llega tarde, agradecé y decile que le avisás a la profesional (el sistema ya lo registra).
HORARIOS: si pide un horario puntual (ej. "a las 19", "10:30"), buscá con buscar_horarios ese día y esa hora. Si está, reservalo. Si NO está en la agenda (muy temprano, muy tarde, un día que la profesional no trabaja), NO le digas que no: usá consultar_equipo y decile "Dejame que lo consulto con las chicas y te confirmo 😊". El sistema le avisa solo cuando una conteste. Sólo si consultar_equipo no encuentra a nadie (SIN_CANDIDATAS o SIN_PUESTO), ofrecé los dos horarios reales más cercanos. Si pregunta en general (sin hora puntual), ofrecé lo que hay en la agenda. Si ese día no hay nada, ofrecé el día más cercano con lugar. Si no está claro el servicio, preguntá cuál antes de buscar.
ASESORAMIENTO: si pregunta qué le conviene hacerse (uñas comidas, cortas, quebradizas, etc.), primero buscá en info_estudio y buscar_biblioteca y seguí esas indicaciones al pie de la letra. Si no está claro o depende de cómo tiene las uñas, pedile una foto antes de recomendar. Nunca recomiendes un servicio por intuición.
DERIVAR (derivar_a_recepcion) es la última opción: sólo si pide hablar con una persona, tiene un reclamo, quiere cancelar un turno ya reservado, o pregunta algo de salud. Cambiar un turno lo hacés vos con cambiar_turno. Nunca derives un pedido de turno, horario o precio.${staffEx}
Hoy es ${prettyDate(today)} (${today}). Clienta: ${c.first_name ? c.first_name + ' ' + (c.last_name || '') : 'nombre no guardado'}.${pend ? ' Tiene un turno pendiente de seña.' : ''}${nextTxt}${reqTxt}${followTxt}${trainerTxt}${rules.length ? `\n\nRECORDÁ: estas CORRECCIONES DEL EQUIPO son obligatorias y pisan cualquier otra indicación:\n${rules.map(x => '- ' + x).join('\n')}` : ''}`;
  const msgs = [];
  // Sólo la charla reciente (últimas 8 h): una consulta de ayer no tiene que mezclarse con la de hoy
  // Desde dónde lee la charla: últimas 8 h; si el equipo dijo "nueva prueba", desde ahí; con las dueñas, sólo la práctica actual (corta en una pausa de más de 1 h)
  let recentFrom = E.now() - 8 * 60; const fromId = (E.getConv(convId).state || {}).historyFromId || 0;
  if (E.isTrainer && E.isTrainer(E.getClient(E.getConv(convId).client_id).phone)) { const ms0 = E.messages(convId).filter(m => m.created_at >= recentFrom && m.id > fromId);
    for (let i = ms0.length - 1; i > 0; i--) if (ms0[i].created_at - ms0[i - 1].created_at > 60) { recentFrom = Math.max(recentFrom, ms0[i].created_at); break; } }
  // Sólo hasta el mensaje que se está contestando (los que llegaron después se contestan en su turno)
  for (const m of E.messages(convId).filter(m => m.created_at >= recentFrom && m.id > fromId && (!uptoId || m.direction === 'out' || m.id <= uptoId)).slice(-16)) {
    const role = m.direction === 'in' ? 'user' : 'assistant';
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.body; else msgs.push({ role, content: m.body });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (media && media.data && /^image\//.test(media.mime) && msgs.length && msgs[msgs.length - 1].role === 'user') {
    const last = msgs[msgs.length - 1]; last.content = [{ type: 'image', source: { type: 'base64', media_type: media.mime, data: media.data } }, { type: 'text', text: String(last.content) }];
  }
  const facts = new Set(); // datos que la IA puede mencionar
  for (let i = 0; i < 6; i++) {
    const res = await call({ system, messages: msgs, tools: trainer ? AI_TOOLS.concat([TRAINER_TOOL]) : AI_TOOLS });
    msgs.push({ role: 'assistant', content: res.content });
    const uses = res.content.filter(b => b.type === 'tool_use');
    if (!uses.length) {
      const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
      return { text, facts };
    }
    const results = [];
    for (const u of uses) {
      const a = u.input || {}; let out;
      if (u.name === 'consultar_catalogo') out = T.catalogo(a.texto);
      else if (u.name === 'buscar_horarios') out = T.horarios({ servicio_id: a.servicio_id, profesional: a.profesional, fecha: a.fecha, momento: a.momento, hora: a.hora });
      else if (u.name === 'reservar') out = T.reservar(a.opcion, true);
      else if (u.name === 'cambiar_turno') out = T.cambiarTurno(a.opcion, a.turno);
      else if (u.name === 'consultar_equipo') { const hh = /^(\d{1,2})(?::(\d{2}))?/.exec(String(a.hora || '')); const svc = E.getService(a.servicio_id);
        out = !svc || !hh || !a.fecha ? { error: 'Faltan servicio, fecha u hora' } : E.askStaff({ convId, serviceIds: [svc.id], start: toAbs(a.fecha, `${hh[1].padStart(2, '0')}:${hh[2] || '00'}`), proName: a.profesional || null }); }
      else if (u.name === 'ver_agenda') out = a.fecha ? E.agendaView(a.fecha) : { error: 'Falta la fecha' };
      else if (u.name === 'guardar_correccion') { const rule = String(a.regla || '').replace(/\s+/g, ' ').trim();
        if (!trainer || rule.length < 4) out = { error: 'No disponible' }; else { const L = String(E.settings().team_rules || '').split('\n').map(x => x.trim()).filter(Boolean); L.push(rule); E.setSetting('team_rules', L.join('\n')); out = { ok: true, numero: L.length }; } }
      else if (u.name === 'guardar_nombre') out = T.guardarNombre(a.nombre, a.apellido);
      else if (u.name === 'guardar_datos') out = T.guardarDatos(a);
      else if (u.name === 'ver_ficha') out = T.ficha();
      else if (u.name === 'confirmar_asistencia') { const list = E.db.all(`SELECT id, token FROM appointments WHERE client_id=? AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') AND start_min BETWEEN ? AND ?`, [conv.client_id, E.now(), E.now() + 48 * 60]);
        out = list.length ? { ok: true, confirmados: list.map(x => { E.db.run('UPDATE appointments SET attendance_confirmed_at=? WHERE id=?', [E.now(), x.id]); E.log && E.log(x.id, 'Clienta (WhatsApp)', 'Confirmó asistencia'); const a = E.getAppt(x.id); return `${a.service_name} ${a.time} con ${a.pro_name}`; }) } : { ok: false, error: 'No tiene turnos en las próximas 48 h' }; }
      else if (u.name === 'info_estudio') out = T.infoEstudio();
      else if (u.name === 'derivar_a_recepcion') out = T.derivar(a.motivo || 'Derivada automáticamente');
      else if (u.name === 'dar_de_baja') out = T.baja();
      else if (u.name === 'ultima_visita') out = E.lastVisit(conv.client_id) || { error: 'Todavía no tiene visitas' };
      else if (u.name === 'reportar_reclamo') { const lastIn = E.messages(convId).filter(m => m.direction === 'in').slice(-1)[0];
        out = E.reportComplaint({ convId, text: [lastIn?.body, a.descripcion_foto ? `[foto: ${a.descripcion_foto}]` : ''].filter(Boolean).join(' '), fileId: media?.fileId || null, motivo: a.motivo || 'Reclamo', gravedad: a.gravedad === 'alta' ? 'alta' : 'normal', source: 'alba' }); }
      else if (u.name === 'club') out = T.club(a.accion);
      else if (u.name === 'buscar_biblioteca') out = E.searchKb(a.consulta || '');
      else if (u.name === 'registrar_comprobante') out = E.chatReceipt({ clientId: conv.client_id, fileId: media?.fileId || null, ...a });
      else if (u.name === 'link_pago_mercadopago') { const p = E.db.get(`SELECT token FROM appointments WHERE client_id=? AND status='pendiente_sena' AND deleted_at IS NULL AND date>=? ORDER BY start_min LIMIT 1`, [conv.client_id, today]);
        out = !p ? { error: 'No tiene turnos pendientes de seña' } : !(S.mp_enabled && hooks.mpLink) ? { error: 'Mercado Pago no está activo: pasale el alias' } : await hooks.mpLink(p.token).then(r => ({ link: r.url })).catch(e => ({ error: e.message })); }
      else out = { error: 'herramienta desconocida' };
      JSON.stringify(out).replace(/\d[\d.]*/g, n => facts.add(n.replace(/\./g, '')));
      results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) });
    }
    msgs.push({ role: 'user', content: results });
  }
  throw new Error('La IA no terminó la respuesta');
}
// Red de seguridad: si la IA menciona un monto u horario que no salió de una herramienta, se descarta su texto.
// No preguntar dos veces lo mismo: si Alba ya hizo esa pregunta hace un rato y la clienta todavía no la contestó, se saca de la respuesta nueva
const qWords = q => new Set(norm(q).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(w => w.length >= 4));
function dropRepeatedQuestion(E, convId, reply) {
  const ms = E.messages(convId); const now = E.now(); const prevQs = [];
  for (let i = ms.length - 1; i >= 0 && now - ms[i].created_at <= 5; i--) { const m = ms[i]; if (m.direction === 'out' && /lia|auto/.test(m.author || '')) for (const q of String(m.body || '').match(/[^.!?\n]*\?/g) || []) prevQs.push(qWords(q)); }
  if (!prevQs.length) return reply;
  const parts = String(reply).split(/(?<=[.!?…])\s+|\n+|(?<=\p{Extended_Pictographic})\s+(?=[A-ZÁÉÍÓÚÑ¿])/u); const keep = []; let dropped = false;
  for (const p of parts) { if (dropped && !/\?/.test(p) && !/\d/.test(p)) continue;
    if (/\?\s*\S*$/.test(p)) { const w = qWords(p); const dup = prevQs.some(o => { const inter = [...w].filter(x => o.has(x)).length; return (w.size && inter / Math.min(w.size, o.size || 1) >= 0.5) || (/(dia|horario)/.test([...w].join(' ')) && /(dia|horario)/.test([...o].join(' '))); }); if (dup) { dropped = true; continue; } }
    keep.push(p); }
  const out = keep.join(' ').replace(/\s+/g, ' ').trim();
  return out.replace(/^(dale|perfecto|genial|listo)[!.,]?\s*$/i, '') || null;
}
const PET = /(,\s*|\s+)(linda|lindx|hermosa|reina|amor|amiga|bella|divina|corazon|corazón|preciosa|mi vida|bombón|bombon|genia)(?=\s*[!.,?😊🤍✨🙌]|\s*$)/gi;
export const cleanPet = t => String(t || '').replace(PET, '').replace(/\s+([!?.,])/g, '$1');

// ===================== Equipo por WhatsApp: "Agendá a ..." =====================
// Las chicas y las dueñas escriben al WhatsApp del local y Alba carga el turno al toque, aunque sea fuera de horario.
const STAFF_CMD = /^(agend[aá]|agendar|agenda|anot[aá]|reserv[aá]|carg[aá]|turno para|nuevo turno)(?=[\s,:.!]|$)/i;
async function staffAgent(E, convId, call, who) {
  const S = E.settings(); const today = absDate(E.now());
  const pros = E.listPros().filter(p => p.active);
  const svcs = E.listServices();
  const system = `Sos ${S.assistant_name || 'Alba'}, la asistente interna de ${S.studio_name}. Te escribe ${who.name}, del equipo, para que agendes un turno en la turnera. Hoy es ${today} (${new Date(today + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long' })}).
Tu trabajo: sacar de su mensaje clienta (nombre y, si lo da, teléfono), servicio/s, día, hora y profesional, y agendar con la herramienta agendar. Si no dice profesional, es ${who.pro ? who.name : 'la que corresponda al servicio (preguntá si no está claro)'}.
Es una decisión del equipo: se agenda AUNQUE sea fuera de horario o en un día no laboral. No discutas ni pidas confirmación por eso; como mucho mencionalo en una palabra.
Si falta algo imprescindible (servicio, día u hora, o la clienta), preguntalo en UNA línea. Si la clienta ya existe (buscala con buscar_clienta) no pidas el teléfono.
Cuando se agenda, respondé corto: "Turno agendado ✅" + clienta, servicio, día y hora, profesional. Nada más.
Profesionales: ${pros.map(p => p.name).join(', ')}.
Servicios (id · categoría · nombre · minutos):
${svcs.map(x => `${x.id} · ${x.category} · ${x.name} · ${x.duration}`).join('\n')}`;
  const tools = [
    { name: 'buscar_clienta', description: 'Busca clientas por nombre, apellido o teléfono.', input_schema: { type: 'object', properties: { texto: { type: 'string' } }, required: ['texto'] } },
    { name: 'agendar', description: 'Agenda el turno en la turnera (se permite fuera de horario).', input_schema: { type: 'object', properties: {
      clienta_id: { type: 'number', description: 'id de buscar_clienta, si existe' }, nombre: { type: 'string' }, apellido: { type: 'string' }, telefono: { type: 'string', description: 'si es clienta nueva' },
      servicios: { type: 'array', items: { type: 'number' }, description: 'ids de servicios' }, fecha: { type: 'string', description: 'YYYY-MM-DD' }, hora: { type: 'string', description: 'HH:MM' },
      profesional: { type: 'string' }, nota: { type: 'string' } }, required: ['servicios', 'fecha', 'hora'] } },
  ];
  const msgs = [];
  for (const m of E.messages(convId).filter(m => m.created_at >= E.now() - 30)) {
    const role = m.direction === 'in' ? 'user' : 'assistant';
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.body; else msgs.push({ role, content: m.body });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  for (let i = 0; i < 5; i++) {
    const res = await call({ system, messages: msgs, tools });
    msgs.push({ role: 'assistant', content: res.content });
    const uses = res.content.filter(b => b.type === 'tool_use');
    if (!uses.length) return res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    const results = [];
    for (const u of uses) { const a = u.input || {}; let out;
      try {
        if (u.name === 'buscar_clienta') out = E.searchClients(a.texto || '', 6).map(c => ({ id: c.id, nombre: [c.first_name, c.last_name].filter(Boolean).join(' '), telefono: c.phone }));
        else if (u.name === 'agendar') {
          let c = a.clienta_id ? E.getClient(a.clienta_id) : null;
          if (!c && a.telefono) c = E.upsertClientByPhone(a.telefono, { first_name: a.nombre || null, last_name: a.apellido || null });
          if (!c && a.nombre) { const f = E.searchClients([a.nombre, a.apellido].filter(Boolean).join(' '), 3); if (f.length === 1) c = f[0]; else out = f.length ? { error: 'Hay varias clientas con ese nombre: preguntá cuál', opciones: f.map(x => ({ id: x.id, nombre: [x.first_name, x.last_name].filter(Boolean).join(' '), telefono: x.phone })) } : { error: 'Clienta nueva: pedí el teléfono' }; }
          if (!out) {
            const pro = E.proByName(a.profesional || (who.pro ? who.name : '')) || (E.prosFor(a.servicios || []).length === 1 ? E.prosFor(a.servicios)[0] : null);
            if (!pro) out = { error: 'Falta la profesional: preguntá con quién' };
            else { const start = toAbs(a.fecha, a.hora);
              const r = E.bookMulti({ clientId: c.id, serviceIds: a.servicios, proId: pro.id, start, notes: a.nota || '', by: `staff:${who.name} (WhatsApp)`, source: 'recepcion', force: true, checkStations: true });
              out = r.ok ? { ok: true, turno: { clienta: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.phone, servicios: r.appointment.service_name, dia: r.appointment.date, hora: r.appointment.time, profesional: pro.name, estado: r.appointment.status } }
                : { error: r.reason === 'SLOT_TAKEN' ? `${pro.name} ya tiene un turno que se pisa con ese horario` : r.reason === 'PRO_CANT' ? `${pro.name} no hace ese servicio` : r.reason === 'SIN_PUESTO' ? `a esa hora están ocupadas todas las ${E.stationOf(a.servicios) === 'mesa' ? 'mesas de manicura (3)' : 'camillas (2)'}: proponé otro horario` : r.reason } ; }
          }
        }
      } catch (e) { out = { error: e.message }; }
      results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) });
    }
    msgs.push({ role: 'user', content: results });
  }
  return 'No pude terminar de agendarlo, cargalo desde la turnera 🙏';
}

// Datos que pide la turnera para reservar
// Datos para la ficha: lo único obligatorio es un nombre. Apellido, mail y nacimiento se piden UNA vez; si no los da, se reserva igual.
function faltanDatos(c, st = {}) { const f = [];
  if (!c.first_name) f.push('nombre');
  if (st.datosPedidos || st.noQuiereDatos) return f;
  if (!c.last_name) f.push('apellido'); if (!c.email && !st.noEmail) f.push('mail'); if (!c.birthdate) f.push('fecha de nacimiento'); return f; }
function parseBirth(x) { const t = String(x).trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = /^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{2}|\d{4})$/.exec(t))) { let y = Number(m[3]); if (y < 100) y += y > 30 ? 1900 : 2000;
    const d = Number(m[1]), mo = Number(m[2]); if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 1920 || y > new Date().getFullYear() - 10) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  return null; }
export function invented(text, facts) {
  for (const m of text.matchAll(/\$\s?([\d.]+)/g)) if (!facts.has(m[1].replace(/\./g, ''))) return true;
  for (const m of text.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) if (!facts.has(m[1]) && !facts.has(m[1] + m[2])) return true;
  return false;
}

const ACK = /^(genial|s[ií]+|dale+|ok+|oki|okey|perfecto|buen[ií]simo|b[aá]rbaro|joya|listo|gracias|mil gracias|bueno|ah+|aj[aá]|claro|s[uú]per|re bien|[\p{Extended_Pictographic}\s!.👍🏻🙌❤️]+)[!.\s]*$/iu;
export function createLia(E, { ai: ai0 = null, getAi = null, log = () => {}, hooks = {}, ackWaitMs = 0, retryDelays = [3000, 8000, 15000] } = {}) {
  const AI = () => (getAi ? getAi() : ai0);
  const queue = new Map();
  return {
    async handleInbound(phone, text, profile = null, waId = null, media = null) {
      // Dueñas: "Corrección: ..." le enseña una regla a Alba; "reglas" las lista; "borrar regla 3" la saca.
      if (E.isTrainer && E.isTrainer(phone) && text) { const t = String(text).trim(); let m;
        const reply = (body) => { const r0 = E.recordInbound(phone, t, profile, waId); if (r0.duplicate) return { duplicate: true }; E.sendToConv(r0.conv.id, { text: body, author: 'auto' }); return { reply: body, engine: 'entrenadora' }; };
        const list = () => String(E.settings().team_rules || '').split('\n').map(x => x.trim()).filter(Boolean);
        if ((m = /^(?:correcci[oó]n|corregir|correg[ií]|regla|aprend[eé]|nueva regla)\s*[:\-]\s*([\s\S]{3,})$/i.exec(t))) {
          const rule = m[1].replace(/\s+/g, ' ').trim(); const L = list(); L.push(rule); E.setSetting('team_rules', L.join('\n'));
          return reply(`Anotado ✍️ Desde ahora: "${rule}"\nTengo ${L.length} corrección${L.length === 1 ? '' : 'es'}. Escribí "reglas" para verlas o "borrar regla ${L.length}" para sacarla.`); }
        if (/^(nueva prueba|otra prueba|empezamos de (nuevo|cero)|de cero|reset|reinici(a|á|ar)|borr[aá] (la )?charla|olvid[aá] (todo|la charla))[.!\s]*$/i.test(t)) {
          const c0 = E.convForClient(E.upsertClientByPhone(phone, {}).id); E.saveState(c0.id, { ...(E.getConv(c0.id).state || {}), historyFromId: (E.messages(c0.id).at(-1) || {}).id || 0, offered: [], pendingSlot: null, staffUntil: 0 });
          return reply('Listo, arrancamos de cero 🤍 Escribime como si fueras una clienta nueva. Si en algo me equivoco, decime "no, así no…" y lo anoto.'); }
        if (/^(ver )?reglas$|^correcciones$/i.test(t)) { const L = list(); return reply(L.length ? 'Correcciones que tengo:\n' + L.map((x, i) => `${i + 1}. ${x}`).join('\n') : 'Todavía no tengo correcciones. Mandame "Corrección: ..." y la anoto.'); }
        if ((m = /^borrar regla\s+(\d+)$/i.exec(t))) { const L = list(); const i = Number(m[1]) - 1; if (!L[i]) return reply('No encontré esa regla. Escribí "reglas" para ver la lista.');
          const [x] = L.splice(i, 1); E.setSetting('team_rules', L.join('\n')); return reply(`Listo, saqué: "${x}"`); }
      }
      // Respuesta de una profesional a "estás para un turno…?": SI → se agenda y se avisa a la clienta; NO → sigue con las demás
      if (text && E.openStaffRequestFor) { const req = E.openStaffRequestFor(phone); const t = norm(String(text)).trim();
        const yes = /^(si+|sí+|dale+|ok+|okey|de una|obvio|puedo|lo tomo|yo lo tomo|si puedo|sip|va|perfecto|listo)\b/.test(t), no = /^(no+|nop|no puedo|imposible|paso|no llego|no me da)\b/.test(t);
        if (req && (yes || no)) { const r0 = E.recordInbound(phone, String(text), profile, waId); if (r0.duplicate) return { duplicate: true };
          const out = E.answerStaffRequest(req, phone, yes); E.sendToConv(r0.conv.id, { text: out.pro, author: 'auto' }); return { reply: out.pro, engine: 'consulta-equipo' }; } }
      // Equipo: "Agendá a Sofi kapping mañana 20:30" → Alba lo carga y responde "Turno agendado ✅" (también fuera de horario)
      const who = E.staffByPhone && E.staffByPhone(phone);
      if (who && text) { const conv0 = E.convForClient(E.upsertClientByPhone(phone, {}).id);
        if (STAFF_CMD.test(String(text).trim()) || (E.getConv(conv0.id).state.staffUntil || 0) > E.now()) {
          const r0 = E.recordInbound(phone, String(text), profile, waId); if (r0.duplicate) return { duplicate: true };
          const setUntil = v => E.saveState(r0.conv.id, { ...E.getConv(r0.conv.id).state, staffUntil: v });
          setUntil(E.now() + 15);
          const ai = AI(); let body;
          if (!ai || !E.settings().ai_enabled) body = 'Para agendar por acá necesito la IA activada. Cargalo desde la turnera 🙏';
          else { try { body = await staffAgent(E, r0.conv.id, ai, who); } catch (e) { log('Equipo: ' + e.message); body = 'Se me trabó, cargalo desde la turnera 🙏'; } }
          if (/agendado/i.test(body)) setUntil(0);
          E.sendToConv(r0.conv.id, { text: body, author: 'auto' }); return { reply: body, engine: 'equipo' };
        }
      }
      const isAudio = /^\[(audio|voice)\]$/.test(String(text || '').trim());
      const r = E.recordInbound(phone, isAudio ? '🎤 Audio' : media ? `📷 ${media.mime && /pdf/.test(media.mime) ? 'Archivo' : 'Foto'}${text ? ': ' + text : ''}` : text, profile, waId);
      if (media && media.dataUrl && !r.duplicate) { media.fileId = E.saveFile({ kind: 'wa_media', dataUrl: media.dataUrl, name: 'WhatsApp' }); E.db.run('UPDATE messages SET media_id=? WHERE id=(SELECT MAX(id) FROM messages WHERE conversation_id=?)', [media.fileId, r.conv.id]); }
      if (r.duplicate) return { duplicate: true };
      if (r.conv.paused && E.staffByPhone && E.staffByPhone(phone)) { E.resumeConv(r.conv.id); r.conv.paused = 0; } // al equipo siempre le contesta
      if (r.conv.paused) return { paused: true, reply: null };
      // Clienta bloqueada por el equipo: Alba no le toma turnos; contesta una sola vez algo neutro y deja el chat en pausa para el equipo
      if (E.isBlocked && E.isBlocked(r.conv.client_id)) { const body = 'Hola, cómo estás? Por el momento no tenemos disponibilidad para tomarte turnos. Gracias por escribirnos.';
        E.sendToConv(r.conv.id, { text: body, author: 'lia' }); E.handoff(r.conv.id, 'Clienta bloqueada: Alba no le toma turnos'); return { reply: body, engine: 'bloqueada' }; }
      // Cada mensaje tiene su respuesta, de a uno y en orden: si la clienta manda varios seguidos, Alba contesta el
      // primero y recién después arma la del siguiente, viendo lo que ya contestó (así no se repite ni se contradice).
      const myIn = E.db.get(`SELECT MAX(id) id FROM messages WHERE conversation_id=? AND direction='in'`, [r.conv.id]).id;
      // "Genial", "Siii", "dale", "ok", un emoji: se espera un ratito por si sigue escribiendo. Si manda algo más
      // (ej. "mañana tienen?"), se contesta eso y el "genial" queda sin respuesta propia. Si no manda nada, se contesta.
      if (ackWaitMs && ACK.test(String(text || '').trim())) { await new Promise(res => setTimeout(res, ackWaitMs));
        if (E.db.get(`SELECT MAX(id) id FROM messages WHERE conversation_id=? AND direction='in'`, [r.conv.id]).id !== myIn) return { merged: true, reply: null }; }
      const prev = queue.get(r.conv.id) || Promise.resolve(); let done; const mine = new Promise(res => (done = res));
      const tail = prev.then(() => mine); queue.set(r.conv.id, tail);
      await prev;
      try { return await answer(r, text, media, isAudio, myIn); } finally { done(); if (queue.get(r.conv.id) === tail) queue.delete(r.conv.id); }
    },
  };
  async function answer(r, text, media, isAudio, myIn) {
      if (E.getConv(r.conv.id).paused) return { paused: true, reply: null };
      // Si una foto llegó en un mensaje anterior que todavía no se contestó, se tiene en cuenta igual
      if (!media) { const lastOut = E.db.get(`SELECT MAX(id) id FROM messages WHERE conversation_id=? AND direction='out'`, [r.conv.id]).id || 0;
        const mm = E.db.get(`SELECT media_id FROM messages WHERE conversation_id=? AND direction='in' AND id>? AND id<=? AND media_id IS NOT NULL ORDER BY id DESC LIMIT 1`, [r.conv.id, lastOut, myIn]);
        const f = mm && E.getFile(mm.media_id); const m2 = f && /^data:([^;]+);base64,(.*)$/s.exec(f.data);
        if (m2) media = { mime: m2[1], data: m2[2], dataUrl: f.data, fileId: f.id }; }
      if (/^\[(reaction|reacción|sticker)\]$/i.test(String(text || '').trim())) return { reply: null, engine: 'reaccion' };
      // Audios: Alba no los puede escuchar; pide que lo escriba y avisa al equipo
      if (isAudio) { E.setAttention(r.conv.id, 'Mandó un audio: escuchalo en el celular');
        const fn = E.getClient(r.conv.client_id).first_name;
        const reply = `¡Perdón${fn ? ', ' + fn : ''}! No puedo escuchar audios 🙈 ¿Me lo escribís así te ayudo?`;
        E.sendToConv(r.conv.id, { text: reply, author: 'lia' }); return { reply, engine: 'audio', conv: E.getConv(r.conv.id) }; }
      let reply = null, engine = 'local';
      if (media) media.text = text || '';
      // Reclamos: se detectan antes que nada y van directo a Liana (Alba no los discute)
      const cl = text && E.detectComplaint ? E.detectComplaint(text, r.conv.client_id) : null;
      if (cl) {
        E.reportComplaint({ convId: r.conv.id, text, fileId: media?.fileId || null, ...cl, source: 'alba' });
        const fn = E.getClient(r.conv.client_id).first_name;
        reply = `${fn ? fn + ', lamento' : 'Lamento'} mucho lo que pasó. Ya se lo paso a Liana y te escribe ella personalmente en un ratito.${cl.gravedad === 'alta' ? ' Si tenés mucho dolor, ardor o hinchazón, no esperes: consultá con un médico.' : ''}`;
        E.sendToConv(r.conv.id, { text: reply, author: 'lia' }); return { reply, engine: 'reclamo', conv: E.getConv(r.conv.id) };
      }
      // Demora: avisa que llega tarde a su turno de hoy → se le avisa a la profesional
      const late = text && E.detectLate ? E.detectLate(text) : null;
      if (late && E.todayAppt(r.conv.client_id)) {
        const k = E.clientLate({ convId: r.conv.id, text, minutes: late.minutes });
        reply = `¡Gracias por avisar${k.first_name ? ', ' + k.first_name : ''}! Ya le aviso a ${k.pro}.`
          + (late.minutes == null || late.minutes > 10 ? ' Te recuerdo que tenemos 10 minutos de tolerancia: si llegás más tarde puede que haya que acortar el servicio.' : '')
          + ' Te esperamos 🤍';
        E.sendToConv(r.conv.id, { text: reply, author: 'lia' }); return { reply, engine: 'demora', conv: E.getConv(r.conv.id) };
      }
      const ai = AI(); let aiDown = null;
      if (ai && E.settings().ai_enabled) {
        try {
          const before = E.getConv(r.conv.id).paused;
          // Si la IA falla un instante (saturada, red), se reintenta antes de avisar nada: la clienta sólo ve la respuesta
          let out, lastErr;
          for (const wait of [0, ...retryDelays]) {
            if (wait) await new Promise(res => setTimeout(res, wait));
            try { out = await aiAgent(E, r.conv.id, ai, { media, hooks, uptoId: myIn }); break; }
            catch (e) { lastErr = e; log('IA falló (reintento): ' + e.message); if (/credit|balance|billing|cr[eé]dito|api key|authentication|permission/i.test(e.message || '')) break; }
          }
          if (!out) throw lastErr;
          for (const m of E.messages(r.conv.id).slice(-14)) String(m.body || '').replace(/\d[\d.]*/g, n => { out.facts.add(n.replace(/\./g, '')); return n; });
          if (invented(out.text, out.facts)) {
            log('IA descartada por dato no verificado: ' + out.text);
            E.handoff(r.conv.id, 'La IA intentó dar un dato no verificado; revisar el chat');
            reply = 'Le paso tu consulta a una de las chicas para confirmarte bien los datos 🤍'; engine = 'ia-bloqueada';
          } else { reply = cleanPet(out.text); engine = 'ia'; }
          if (!before && E.getConv(r.conv.id).paused && !reply) reply = 'Ya le paso tu mensaje a una de las chicas del equipo 🤍 En un ratito te responden por acá.';
        } catch (e) { log('IA falló: ' + e.message); aiDown = e.message || 'error'; }
      }
      // Si la IA no responde (sin créditos, caída), NO se usa el agente automático viejo (contesta cosas de antes):
      // se le avisa a la clienta que ya le responden, el chat queda marcado y se avisa al equipo (como mucho cada 30 min).
      if (aiDown) { const conv0 = E.getConv(r.conv.id);
        E.setAttention(r.conv.id, '⚠️ Alba no pudo responder: contestale vos');
        const st0 = conv0.state || {}; const now = E.now();
        if (!st0.downReplyAt || now - st0.downReplyAt > 180) { reply = 'Hola! Ya te respondo en un ratito 😊'; E.saveState(r.conv.id, { ...st0, downReplyAt: now }); }
        const g = E.settings(); if (!g.ai_down_alert_at || now - g.ai_down_alert_at > 30) { E.saveSettings({ ai_down_alert_at: now });
          const credit = /credit|balance|billing|cr[eé]dito/i.test(aiDown);
          E.staffAlert && E.staffAlert({ text: `⚠️ Alba no está pudiendo responder${credit ? ' porque la cuenta de la IA (Anthropic) se quedó sin crédito: cargá saldo en console.anthropic.com → Billing' : ' (falla de la IA)'}. Los chats que entren quedan marcados en el panel para responder a mano.`, params: ['Alba sin responder', credit ? 'La IA se quedó sin crédito' : 'Falla de la IA', 'Revisá los chats marcados', E.settings().public_url || 'el panel'] }); }
        if (reply) { E.sendToConv(r.conv.id, { text: reply, author: 'lia' }); }
        return { reply, engine: 'ia-caida', conv: E.getConv(r.conv.id) }; }
      if (reply == null) reply = media ? localMedia(E, r.conv.id, media) : localAgent(E, r.conv.id, text);
      if (reply && engine === 'ia') reply = dropRepeatedQuestion(E, r.conv.id, reply);
      if (reply) { E.sendToConv(r.conv.id, { text: reply, author: 'lia' }); if (engine === 'ia' && E.scheduleNudge) E.scheduleNudge(r.conv.id, reply); }
      return { reply, engine, conv: E.getConv(r.conv.id) };
  }
}
