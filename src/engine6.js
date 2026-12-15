// Éveil — experiencia de la clienta: preferencias y foto del resultado, "lo mismo que la última vez" en un toque,
// calendario y cómo llegar (foto de la puerta), demoras, cuidados después del servicio, reseña a los 2 días,
// recibo por WhatsApp, fotos de trabajos en la web y un tope de mensajes automáticos por semana.
import { DAY, absDate, absTime, addDays, toAbs, norm, money, lc, cleanPhone, humanSlot } from './engine.js';
import { fmtDate, longDay, normAR } from './engine2.js';
import { MESSAGES } from './catalog.js';
import { MSGS_V1 } from './msgs_v1.js';

// Cuidados para mandar el mismo día, según el servicio
export const CARE_SEED = [
  [/lifting/, 'Durante las próximas 24 h no mojes las pestañas, no uses máscara ni duermas boca abajo. Después, un poquito de sérum a la noche ayuda a que dure más.'],
  [/pelo por pelo/, 'Las primeras 24 h no las mojes ni uses vapor o sauna. Peinalas cada mañana con el cepillito, nada de máscara ni desmaquillantes con aceite, y no las frotes.'],
  [/laminado|brow ritual|full brows/, 'Durante 24 h no mojes las cejas ni uses maquillaje en la zona. Peinalas hacia arriba cada mañana y a la noche un poquito de aceite o sérum.'],
  [/tinte/, 'Durante 24 h evitá mojar la zona y los productos con aceite para que el color se fije bien.'],
  [/perfilado/, 'Hoy evitá maquillaje, sol directo y piletas en la zona. Si se enrojece un poquito, es normal y pasa en unas horas.'],
  [/kapping|esculpid|soft gel/, 'Usá guantes para limpiar y lavar, no uses las uñas como herramienta y poné aceite de cutículas a la noche. Si alguna se levanta, avisanos y no la tires.'],
  [/semipermanente/, 'Aceite de cutículas a la noche y guantes para limpiar. No las uses como herramienta ni te las quites: si se levanta alguna, avisanos.'],
  [/pies/, 'Si te hiciste esmaltado, esperá un ratito antes de ponerte zapatillas cerradas. Crema en los pies a la noche para mantener la hidratación.'],
  [/tradicional|belleza de manos/, 'El esmalte tradicional tarda en secar del todo: cuidalo las próximas horas. Aceite de cutículas a la noche para que te dure prolijo.'],
];
const OPTIONAL = new Set(['broadcast', 'consulta', 'consulta2', 'consulta3', 'maintenance', 'review', 'recontacto']); // los que cuentan para el tope semanal
const LATE = /\b(llego|llegando|voy|estoy yendo|estoy|vamos)\b.{0,25}\b(tarde|demorad\w*|atrasad\w*)\b|\bme (demoro|demore|atraso|atrase|retraso|retrase)\b|\bllego en \d+|\b\d+ ?(min|minutos) tarde\b|\ben \d+ ?(min|minutos) llego\b/;

export function extend6(E) {
  const db = E.db, all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  const S = () => E.settings();
  const init5 = E.init;
  E.init = () => {
    init5();
    const addCol = (t, c, d) => { if (!all(`PRAGMA table_info(${t})`).some(r => r.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); };
    addCol('clients', 'prefs', "TEXT DEFAULT '{}'"); addCol('services', 'care_text', "TEXT DEFAULT ''"); addCol('appointments', 'late_note', 'TEXT');
    db.exec(`CREATE TABLE IF NOT EXISTS result_photos(id INTEGER PRIMARY KEY, appointment_id INTEGER, client_id INTEGER NOT NULL, pro_id INTEGER, file_id INTEGER NOT NULL, web_ok INTEGER DEFAULT 0, by TEXT, created_at INTEGER);`);
    addCol('conversations', 'last_staff_echo', 'INTEGER');
    for (const [k, v] of Object.entries({ studio_wa: '5491166152770', door_image: null, msg_week_cap: 3, review_after_days: 2, review_hour: '11:30', care_delay_min: 120, care_enabled: true, receipt_wa: true,
      wa_test_mode: true, wa_test_numbers: '', wa_echo_pause_min: 360 }))
      run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    // la reseña ahora se pide a los 2 días: el texto deja de decir "hoy"
    if (!get("SELECT 1 FROM settings WHERE key='review_ok_v1'")) { E.setSetting('review_ok_v1', true); E.setSetting('review_needs_ok', true); E.setSetting('review_after_days', 0); E.setSetting('receipt_wa', false);
      run(`UPDATE jobs SET status='por_aprobar' WHERE kind='review' AND status='programado'`); }
    if (!get("SELECT 1 FROM settings WHERE key='review_fu_v1'")) { E.setSetting('review_fu_v1', true); E.setSetting('review_after_days', 2); E.setSetting('review_followup', true); }
    const rm = get("SELECT value FROM settings WHERE key='review_message'");
    if (rm && JSON.parse(rm.value).startsWith('¡Gracias por venir hoy')) E.setSetting('review_message', '¡Hola, {nombre}! 💛 ¿Cómo te quedaron estos días? Si te gustó, nos ayudarías un montón dejándonos una reseña acá: {link}\n\n{club}');
    E.ensureCareSeed();
    // Mensajes v2 (voz Éveil): se reemplazan sólo los que nadie editó
    if (!S().held_fix1) { // arreglo: avisos de turnos pagos que se descartaron por error
      for (const m of all(`SELECT e.id FROM emails e JOIN appointments a ON a.id=e.appointment_id WHERE e.status='omitido' AND e.kind IN ('turno_reservado','notifica_admin') AND a.deleted_at IS NULL AND a.status IN ('confirmado','realizado') AND a.start_min>? AND e.created_at>?`, [E.now(), E.now() - 3 * 1440]))
        run(`UPDATE emails SET status='espera_sena' WHERE id=?`, [m.id]);
      E.setSetting('held_fix1', true); }
    if (!S().msgs_v2) { const m = S().messages || {};
      for (const [k, v1] of Object.entries(MSGS_V1)) if (m[k] && MESSAGES[k] && m[k].text === v1.text && (m[k].subject || '') === v1.subject) m[k] = { ...m[k], subject: MESSAGES[k].subject, text: MESSAGES[k].text, title: MESSAGES[k].title };
      E.setSetting('messages', m); E.setSetting('msgs_v2', true); }
    return E;
  };
  // El mail de "turno confirmado" (y el aviso al estudio) espera a que entre la seña
  const HOLD = new Set(['turno_reservado', 'notifica_admin']);
  const queue0 = E.queueEmail;
  E.queueEmail = (key, apptId) => {
    const ok = queue0(key, apptId); if (!ok || !HOLD.has(key)) return ok;
    const a = get('SELECT status, booked_by FROM appointments WHERE id=?', [apptId]);
    // el aviso al estudio de un turno cargado por el equipo sale en el momento (aunque falte la seña)
    if (key === 'notifica_admin' && a && a.booked_by !== 'cliente') return ok;
    if (a && a.status === 'pendiente_sena') run(`UPDATE emails SET status='espera_sena' WHERE id=(SELECT MAX(id) FROM emails WHERE appointment_id=? AND kind=?)`, [apptId, key]);
    return ok;
  };
  E.releaseHeldEmails = () => {
    let n = 0;
    for (const m of all(`SELECT e.id, e.kind, e.appointment_id, a.status, a.deleted_at, a.start_min FROM emails e LEFT JOIN appointments a ON a.id=e.appointment_id WHERE e.status='espera_sena'`)) {
      // se descarta sólo si el turno se borró, se canceló o ya pasó; si quedó pago (confirmado o ya marcado como realizado) sale
      if (!m.status || m.deleted_at || ['cancelado', 'ausente'].includes(m.status) || m.start_min <= E.now()) { run(`UPDATE emails SET status='omitido' WHERE id=?`, [m.id]); continue; }
      if (m.status === 'pendiente_sena') continue;
      const r = E.renderMsg(m.kind, m.appointment_id); run('UPDATE emails SET subject=?, body=?, status=? WHERE id=?', [r.subject, r.text, S().email_live ? 'pendiente' : 'sin_configurar', m.id]); n++;
    }
    return n;
  };
  // Aviso al estudio de cada reserva confirmada (asunto pensado para la notificación del celular)
  E.adminEmail = apptId => {
    const a = E.getAppt(apptId); if (!a) return null; const st = S(); const h = x => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const m = E.apptMoney(a), svcs = E.apptServices(a).map(s => s.name).join(' + '), who = [a.first_name, a.last_name].filter(Boolean).join(' ').trim() || 'Clienta';
    const dur = a.end_min - a.start_min, dd = a.date.split('-'), short = `${longDay(a.date).split(' ')[0].slice(0, 3)} ${dd[2]}/${dd[1]} ${a.time}`;
    const pay = get(`SELECT amount, method FROM payments WHERE appointment_id=? AND kind='sena' ORDER BY id DESC LIMIT 1`, [a.id]);
    const via = pay ? (E.accountName ? E.accountName(pay.method) : pay.method) : (a.deposit_method || '');
    const prev = get(`SELECT COUNT(*) n FROM appointments WHERE client_id=? AND id<>? AND deleted_at IS NULL AND status IN ('realizado','confirmado','pendiente_sena')`, [a.client_id, a.id]).n;
    const origin = a.booked_by === 'cliente' ? (a.source === 'whatsapp' ? 'Reservó por WhatsApp' : 'Reservó desde la web') : 'Cargado en el panel';
    const base = (st.public_url || '').replace(/\/$/, ''), phone = String(a.phone || '').replace(/\D/g, '');
    const subject = `🗓️ Nueva reserva: ${who} · ${short} · ${a.pro_name}`;
    const row = (k, v) => `<tr><td style="padding:9px 0;border-top:1px solid #EFEAE3;color:#8A8578;width:110px;vertical-align:top">${k}</td><td style="padding:9px 0;border-top:1px solid #EFEAE3">${v}</td></tr>`;
    const senaTxt = m.paid > 0 ? `<b>${money(m.paid)}</b>${via ? ' por ' + h(via) : ''}<br><span style="font-size:13px;color:#8A8578">${m.balance > 0 ? 'Resta abonar ' + money(m.balance) + ' en el local' : 'Pagó el total'}</span>` : a.deposit_amount > 0 ? 'Pendiente' : 'Sin seña';
    const badge = a.status === 'confirmado' ? (m.paid > 0 ? '✓ Reserva confirmada · seña pagada' : '✓ Reserva confirmada') : '⏳ Esperando seña';
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(subject)}</title></head><body style="margin:0;padding:0;background:#F5F0EA">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0EA"><tr><td align="center" style="padding:28px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#2E3440">
<tr><td align="center" style="padding:0 0 18px"><div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:9px">ÉVEIL</div><div style="font-size:11px;letter-spacing:3px;color:#8A8578;text-transform:uppercase;margin-top:4px">Aviso para el equipo</div></td></tr>
<tr><td style="background:#fff;border-radius:14px;padding:26px 26px 22px;border-top:3px solid #6B6B3B">
<div style="display:inline-block;background:#EEF0E4;color:#4E5A22;font-size:12px;font-weight:600;padding:5px 11px;border-radius:999px">${badge}</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;margin:14px 0 4px">${h(who)}</div><div style="font-size:14px;color:#8A8578;margin-bottom:18px">${origin}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5">
${row('Cuándo', `<b>${h(longDay(a.date))} · ${a.time} hs</b>`)}${row('Servicio', `${h(svcs)}<br><span style="font-size:13px;color:#8A8578">${dur} min</span>`)}${row('Con', h(a.pro_name))}${row('Seña', senaTxt)}${row('Clienta', prev ? `Ya vino antes <span style="font-size:13px;color:#8A8578">· ${prev} turno${prev > 1 ? 's' : ''} previo${prev > 1 ? 's' : ''}</span>` : 'Nueva 🌱 <span style="font-size:13px;color:#8A8578">· primera vez en Éveil</span>')}
</table><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr>
<td style="padding-right:8px"><a href="${h(base + '/?turno=' + a.id)}" style="display:inline-block;background:#6B6B3B;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px">Ver en el panel</a></td>
${phone ? `<td><a href="https://wa.me/${phone}" style="display:inline-block;background:#fff;color:#4E5A22;text-decoration:none;padding:11px 18px;border-radius:999px;font-size:14px;border:1px solid #6B6B3B">Escribirle por WhatsApp</a></td>` : ''}
</tr></table></td></tr>
<tr><td align="center" style="padding:18px 10px 0;font-size:12px;line-height:1.6;color:#8A8578">Te llega porque este mail está cargado en Configuración → Asistente y WhatsApp.</td></tr>
</table></td></tr></table></body></html>`;
    const text = `${badge}\n${who} · ${origin}\nCuándo: ${longDay(a.date)} ${a.time} hs\nServicio: ${svcs} (${dur} min)\nCon: ${a.pro_name}\nSeña: ${m.paid > 0 ? money(m.paid) + (via ? ' por ' + via : '') : 'pendiente'}\nVer en el panel: ${base}/?turno=${a.id}`;
    return { subject, html, text };
  };
  // Diseño del mail (colores de la web): el texto sigue siendo editable desde el panel
  E.emailHtml = ({ subject = '', text = '' }) => {
    const st = S(); const h = x => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const C = { bg: '#F5F0EA', ink: '#2E3440', olive: '#6B6B3B', oak: '#C4A27A', muted: '#8A8578' };
    const lines = String(text).split('\n').map(l => l.trim()).filter(Boolean); const url = /^https?:\/\/\S+$/;
    const body = lines.map((l, i) => {
      const lab = /^(.{2,40}?):\s*(https?:\/\/\S+)$/.exec(l);
      if (lab) return `<tr><td style="padding:18px 0 6px"><a href="${h(lab[2])}" style="display:inline-block;background:${C.olive};color:#fff;text-decoration:none;padding:13px 26px;border-radius:999px;font-size:15px;letter-spacing:.3px">${h(lab[1])}</a></td></tr>`;
      if (url.test(l)) return /maps|goo\.gl/.test(l) ? `<tr><td style="padding:0 0 10px"><a href="${h(l)}" style="color:${C.olive};font-size:14px">Cómo llegar →</a></td></tr>` : `<tr><td style="padding:0 0 10px"><a href="${h(l)}" style="color:${C.olive};font-size:14px;word-break:break-all">${h(l)}</a></td></tr>`;
      const linked = h(l).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" style="color:${C.olive}">${u}</a>`);
      if (i === 0) return `<tr><td style="padding:0 0 6px;font-size:17px">${linked}</td></tr>`;
      if (i === 1) return `<tr><td style="padding:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:${C.ink}">${linked}</td></tr>`;
      return `<tr><td style="padding:0 0 8px;font-size:15px;line-height:1.55">${linked}</td></tr>`; }).join('');
    return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg}"><span style="display:none;max-height:0;overflow:hidden">${h(lines[1] || subject)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:${C.ink}">
<tr><td align="center" style="padding:0 0 22px"><div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:9px;color:${C.ink}">ÉVEIL</div><div style="font-size:11px;letter-spacing:3px;color:${C.muted};text-transform:uppercase;margin-top:4px">Estudio · ${h(st.branch || 'Palermo Hollywood')}</div></td></tr>
<tr><td style="background:#fff;border-radius:14px;padding:30px 28px;border-top:3px solid ${C.oak}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${body}</table></td></tr>
<tr><td align="center" style="padding:22px 10px 0;font-size:12px;line-height:1.6;color:${C.muted}">${h(st.address_full || '')}<br><a href="https://instagram.com/eveil.estudio" style="color:${C.muted}">@eveil.estudio</a></td></tr>
</table></td></tr></table></body></html>`;
  };
  E.ensureCareSeed = () => { if (get("SELECT 1 FROM settings WHERE key='care_seeded'") || !get('SELECT 1 FROM services LIMIT 1')) return;
    for (const s of all('SELECT id, name FROM services')) { const hit = CARE_SEED.find(([re]) => re.test(norm(s.name))); if (hit) run("UPDATE services SET care_text=? WHERE id=? AND COALESCE(care_text,'')=''", [hit[1], s.id]); }
    E.setSetting('care_seeded', true); };

  // ======================= Tope de mensajes automáticos =======================
  // Recordatorios, señas, confirmaciones, recibos y cuidados siempre salen. El resto (comunicados, seguimientos de consultas,
  // mantenimiento, reseña, recontacto) se corta si esa clienta ya recibió el tope en los últimos 7 días.
  const send0 = E.sendToConv;
  E.sendToConv = (convId, o = {}) => {
    const cap = Number(S().msg_week_cap) || 0;
    if (cap > 0 && o.author === 'auto' && o.jobId) { const j = get('SELECT kind FROM jobs WHERE id=?', [o.jobId]);
      if (j && OPTIONAL.has(j.kind)) {
        const n = get(`SELECT COUNT(*) n FROM messages m JOIN jobs j ON j.id=m.job_id WHERE m.conversation_id=? AND m.direction='out' AND m.created_at>? AND m.status NOT LIKE 'omitido%' AND j.kind IN (${[...OPTIONAL].map(k => `'${k}'`).join(',')})`, [convId, E.now() - 7 * DAY]).n;
        if (n >= cap) { run('INSERT INTO messages(conversation_id, direction, author, body, status, job_id, created_at) VALUES(?,?,?,?,?,?,?)', [convId, 'out', 'auto', `(No enviado: ya recibió ${n} mensajes automáticos esta semana) ${o.text || ''}`, 'omitido_tope', o.jobId, E.now()]);
          return { ok: false, reason: 'TOPE_SEMANAL' }; }
      } }
    return send0(convId, o);
  };

  // ======================= Preferencias y foto del resultado =======================
  const parse = s => { try { return JSON.parse(s || '{}') || {}; } catch { return {}; } };
  E.clientPrefs = clientId => parse((get('SELECT prefs FROM clients WHERE id=?', [clientId]) || {}).prefs);
  E.savePrefs = ({ clientId, appointmentId = null, prefs = {}, by = 'staff' }) => {
    const cid = clientId || (get('SELECT client_id FROM appointments WHERE id=?', [appointmentId]) || {}).client_id; if (!cid) return { ok: false };
    const keep = ['forma', 'largo', 'color', 'charla', 'bebida', 'notas'], cur = E.clientPrefs(cid);
    for (const k of keep) if (k in prefs) cur[k] = String(prefs[k] ?? '').slice(0, 300);
    cur.updated = absDate(E.now()); cur.by = by; run('UPDATE clients SET prefs=? WHERE id=?', [JSON.stringify(cur), cid]); return { ok: true, prefs: cur };
  };
  E.addResultPhoto = ({ appointmentId, dataUrl, web_ok = false, by = 'staff' }) => {
    const a = E.getAppt(appointmentId); if (!a || !/^data:image\//.test(dataUrl || '')) return { ok: false };
    const fid = E.saveFile({ kind: 'resultado', dataUrl, name: 'resultado' }); run('UPDATE files SET appointment_id=? WHERE id=?', [a.id, fid]);
    const id = run('INSERT INTO result_photos(appointment_id, client_id, pro_id, file_id, web_ok, by, created_at) VALUES(?,?,?,?,?,?,?)', [a.id, a.client_id, a.pro_id, fid, web_ok ? 1 : 0, by, E.now()]).lastId;
    E.log(a.id, by, 'Sumó la foto del resultado', web_ok ? 'se puede mostrar en la web' : ''); return { ok: true, id };
  };
  E.resultPhotos = clientId => all(`SELECT r.*, p.name pro_name, a.date FROM result_photos r LEFT JOIN professionals p ON p.id=r.pro_id LEFT JOIN appointments a ON a.id=r.appointment_id WHERE r.client_id=? ORDER BY r.id DESC LIMIT 24`, [clientId])
    .map(r => ({ ...r, fecha: r.date ? fmtDate(r.date) : fmtDate(absDate(r.created_at)), servicio: r.appointment_id ? E.apptServices(E.getAppt(r.appointment_id)).map(s => s.name).join(' + ') : '' }));
  E.deleteResultPhoto = id => { run('DELETE FROM result_photos WHERE id=?', [id]); return { ok: true }; };
  E.photoData = fileId => { const f = get('SELECT data FROM files WHERE id=?', [fileId]); return f ? f.data : null; };
  // La última visita (para "lo mismo que la última vez")
  E.lastVisit = clientId => { const r = get(`SELECT id FROM appointments WHERE client_id=? AND status='realizado' AND deleted_at IS NULL ORDER BY start_min DESC LIMIT 1`, [clientId]); if (!r) return null;
    const a = E.getAppt(r.id), ph = get('SELECT file_id FROM result_photos WHERE appointment_id=? ORDER BY id DESC LIMIT 1', [a.id]);
    return { appointment_id: a.id, fecha: fmtDate(a.date), servicios: E.apptServices(a).map(s => ({ id: s.service_id, nombre: s.name })), profesional: a.pro_name, pro_id: a.pro_id, preferencias: E.clientPrefs(clientId), tiene_foto: !!ph }; };
  // Lo que ve la profesional antes del turno
  const full0 = E.apptFull;
  E.apptFull = id => { const a = full0(id); if (!a) return a; const ph = E.resultPhotos(a.client_id);
    return { ...a, prefs: E.clientPrefs(a.client_id), photos: ph.slice(0, 6).map(p => ({ id: p.id, file_id: p.file_id, fecha: p.fecha, servicio: p.servicio, pro: p.pro_name, web_ok: p.web_ok, this_appt: p.appointment_id === a.id })) }; };

  // ======================= Web: repetir en un toque, fotos de trabajos, calendario =======================
  E.publicRepeat = ({ phone, birthdate }) => {
    const c = get('SELECT * FROM clients WHERE phone=?', [normAR(cleanPhone(phone))]); if (!c || !c.birthdate || c.birthdate !== birthdate) return { ok: false, reason: 'NO_COINCIDE' };
    const lv = E.lastVisit(c.id); if (!lv) return { ok: false, reason: 'SIN_VISITAS', first_name: c.first_name };
    const ids = lv.servicios.map(s => s.id).filter(id => (E.getService(id) || {}).active);
    if (!ids.length || !E.prosFor(ids).some(p => p.id === lv.pro_id)) return { ok: false, reason: 'NO_DISPONIBLE', first_name: c.first_name };
    const slots = []; for (const d of E.publicDays({ proId: lv.pro_id, serviceIds: ids })) { const t = E.publicTimes({ proId: lv.pro_id, serviceIds: ids, date: d.date }); if (t.length) slots.push({ date: d.date, time: t[0], label: `${longDay(d.date)} a las ${t[0]}` }); if (slots.length >= 2) break; }
    const svc = ids.map(id => E.getService(id)), total = svc.reduce((t, s) => t + s.price, 0);
    return { ok: true, first_name: c.first_name, last_name: c.last_name, phone: c.phone, birthdate: c.birthdate, email: c.email || '', service_ids: ids, services: svc.map(s => s.name), total, cash_total: E.cashPrice(total),
      pro: { id: lv.pro_id, name: lv.profesional }, last: lv.fecha, slots };
  };
  const pros0 = E.publicPros;
  E.publicPros = serviceIds => pros0(serviceIds).map(p => ({ ...p, portfolio: all('SELECT file_id FROM result_photos WHERE pro_id=? AND web_ok=1 ORDER BY id DESC LIMIT 6', [p.id]).map(r => E.photoData(r.file_id)).filter(Boolean) }));
  const info0 = E.publicInfo;
  E.publicInfo = () => { const st = S(), i = info0();
    return { ...i, door_image: st.door_image ? E.photoData(st.door_image) : null, whatsapp_link: 'https://wa.me/' + (st.studio_wa || '5491166152770'),
      help_link: `https://wa.me/${st.studio_wa || '5491166152770'}?text=${encodeURIComponent('Hola! Vengo de la web y no sé qué servicio elegir, ¿me ayudan?')}` }; };
  // Agregar al calendario y cómo llegar
  E.calLinks = a => { const st = S(), z = n => String(n).padStart(2, '0'), stamp = abs => `${absDate(abs).replace(/-/g, '')}T${absTime(abs).replace(':', '')}00`;
    const svcs = E.apptServices(a).map(s => s.name).join(' + '), text = `Éveil · ${svcs}`, det = `Con ${a.pro_name}. Timbre 61. Para ver, reprogramar o cancelar: ${st.public_url}/turno/${a.token || ''}`;
    void z; return { google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&dates=${stamp(a.start_min)}/${stamp(a.end_min)}&ctz=America/Argentina/Buenos_Aires&details=${encodeURIComponent(det)}&location=${encodeURIComponent(st.address_full || st.address)}`,
      ics: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eveil//Turnos//ES', 'BEGIN:VEVENT', `UID:eveil-${a.id}@eveilestudio.ar`, `DTSTART;TZID=America/Argentina/Buenos_Aires:${stamp(a.start_min)}`, `DTEND;TZID=America/Argentina/Buenos_Aires:${stamp(a.end_min)}`, `SUMMARY:${text}`, `LOCATION:${(st.address_full || st.address || '').replace(/,/g, '\\,')}`, `DESCRIPTION:${det.replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')),
      maps: st.map_url || `https://maps.google.com/?q=${encodeURIComponent(st.address_full || st.address || '')}` }; };
  const appt0 = E.publicAppt;
  E.publicAppt = token => { const p = appt0(token); if (!p) return p; const a = E.getAppt(p.id); return { ...p, cal: E.calLinks(a), first_visit: !get(`SELECT 1 FROM appointments WHERE client_id=? AND status='realizado' AND id<>? LIMIT 1`, [a.client_id, a.id]) }; };
  const book0 = E.publicBook;
  E.publicBook = args => { const r = book0(args); if (!r.ok) return r; const a = E.getAppt(r.id); return { ...r, cal: E.calLinks(a) }; };

  // ======================= Demoras =======================
  // La clienta avisa que llega tarde: Alba le contesta y le deja el aviso a la profesional en la agenda
  E.todayAppt = clientId => { const now = E.now(); const r = get(`SELECT id FROM appointments WHERE client_id=? AND date=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL AND start_min>=? AND start_min<=? ORDER BY start_min LIMIT 1`, [clientId, absDate(now), now - 60, now + 180]); return r ? E.getAppt(r.id) : null; };
  E.detectLate = text => { const t = norm(text); if (!LATE.test(t)) return null; const m = /(\d{1,2})\s?(min|minutos)?/.exec(t); return { minutes: m ? Number(m[1]) : null }; };
  E.clientLate = ({ convId, text, minutes = null }) => { const conv = E.getConv(convId), a = E.todayAppt(conv.client_id); if (!a) return { ok: false };
    const note = `${absTime(E.now())}: avisó que llega${minutes ? ` ${minutes} min` : ''} tarde`; run('UPDATE appointments SET late_note=? WHERE id=?', [note, a.id]); E.log(a.id, 'Clienta (WhatsApp)', 'Avisó demora', `"${String(text).slice(0, 120)}"`);
    return { ok: true, pro: a.pro_name, time: a.time, first_name: (E.getClient(conv.client_id) || {}).first_name }; };
  // La profesional viene atrasada: Alba le avisa a la clienta antes de que llegue
  E.proDelay = ({ id, minutes = 15, by = 'staff' }) => { const a = E.getAppt(id); if (!a || !['pendiente_sena', 'confirmado'].includes(a.status)) return { ok: false };
    const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]), conv = E.convForClient(c.id), m = Math.max(5, Math.round(Number(minutes) || 15));
    const text = `Hola${c.first_name ? ', ' + c.first_name : ''}. Te escribo para avisarte que ${a.pro_name} viene con unos ${m} minutos de demora con el turno anterior. Si preferís llegar un poquito más tarde, perfecto. Perdón por el cambio 💛`;
    E.log(a.id, by, 'Avisó demora a la clienta', m + ' min'); return E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_demora', params: [c.first_name || '', a.pro_name, String(m)] }); };

  // ======================= Después del servicio: cuidados, reseña a los 2 días y recibo =======================
  const complete0 = E.completeAppt;
  E.completeAppt = (id, notes) => { E.ensureCareSeed(); const r = complete0(id, notes); if (r && r.ok === false) return r; const a = E.getAppt(id), st = S();
    if (st.care_enabled && E.apptServices(a).some(s => (E.getService(s.service_id) || {}).care_text)) E.schedule({ kind: 'cuidados', key: `cuidados:${a.id}`, client_id: a.client_id, appointment_id: a.id, due_at: E.outOfQuiet(E.now() + (st.care_delay_min || 0)) });
    const due = E.outOfQuiet(toAbs(addDays(absDate(E.now()), st.review_after_days ?? 2), st.review_hour || '11:30'));
    run(`UPDATE jobs SET due_at=? WHERE kind='review' AND status='programado' AND dedupe_key=?`, [due, `review:${a.client_id}:${a.date}`]);
    return r; };
  E.extraHandlers.cuidados = j => { const a = E.getAppt(j.appointment_id); if (!a || a.status !== 'realizado') return ['omitido', 'el turno no quedó realizado'];
    const care = [...new Set(E.apptServices(a).map(s => (E.getService(s.service_id) || {}).care_text).filter(Boolean))].join(' ');
    if (!care) return ['omitido', 'sin cuidados cargados']; const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]), conv = E.convForClient(c.id);
    const svc = E.apptServices(a).map(s => lc(s.name)).join(' + ');
    const r = E.sendToConv(conv.id, { text: `${c.first_name ? c.first_name + ', te' : 'Te'} dejo los cuidados para tu ${svc} 💛 ${care}`, author: 'auto', template: 'eveil_cuidados', params: [c.first_name || '', svc, care], jobId: j.id });
    return [r.ok ? 'enviado' : 'omitido', r.ok ? 'cuidados' : r.reason]; };
  // Reseña / Éveil Club: si review_needs_ok, el equipo aprueba primero a quién se le manda (desde el Home)
  const complete1 = E.completeAppt;
  E.completeAppt = (id, notes) => { const r = complete1(id, notes); if (r && r.ok === false) return r; const a = E.getAppt(id);
    if (S().review_needs_ok !== false) run(`UPDATE jobs SET status='por_aprobar' WHERE kind='review' AND status='programado' AND dedupe_key=?`, [`review:${a.client_id}:${a.date}`]);
    return r; };
  E.reviewsPending = () => all(`SELECT j.id, j.client_id, j.appointment_id FROM jobs j WHERE j.kind='review' AND j.status='por_aprobar' ORDER BY j.created_at DESC LIMIT 30`).map(j => {
    const c = get('SELECT first_name, last_name, phone FROM clients WHERE id=?', [j.client_id]) || {}; const a = j.appointment_id ? E.getAppt(j.appointment_id) : null;
    return { id: j.id, name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.phone || 'Clienta', date: a?.date || null, pro: a?.pro_name || '', svc: a ? E.apptServices(a).map(x => x.name).join(' + ') : '' }; });
  E.reviewDecide = ({ id, ok }) => { const j = get(`SELECT * FROM jobs WHERE id=? AND kind='review' AND status='por_aprobar'`, [id]); if (!j) return { ok: false };
    if (ok) run(`UPDATE jobs SET status='programado', due_at=? WHERE id=?`, [Math.max(j.due_at || 0, E.outOfQuiet(E.now())), id]);
    else run(`UPDATE jobs SET status='omitido', result=? WHERE id=?`, ['el equipo decidió no mandarle', id]);
    return { ok: true }; };
  // si hubo un reclamo, no se pide reseña
  E.extraHandlers.review = j => { if (get(`SELECT 1 FROM complaints WHERE client_id=? AND created_at>?`, [j.client_id, E.now() - 30 * DAY])) return ['omitido', 'tuvo un reclamo: primero se resuelve'];
    return E.coreHandlers.review(j); };
  // recibo después de cobrar el saldo en el local
  const scheduleReceipt = apptId => { if (!S().receipt_wa) return; const a = E.getAppt(apptId); if (!a) return;
    // se manda si se cobró en el local: hubo un pago del saldo, o quedó todo pagado el mismo día del turno
    if (!get(`SELECT 1 FROM payments WHERE appointment_id=? AND kind='saldo'`, [apptId]) && !(a.date === absDate(E.now()) && (a.balance_cash === 0 || a.balance === 0) && a.paid > 0)) return;
    E.schedule({ kind: 'recibo', key: `recibo:${apptId}`, client_id: a.client_id, appointment_id: apptId, due_at: E.now() + 10 }); };
  const cobro0 = E.addCobro; E.addCobro = args => { const r = cobro0(args); try { scheduleReceipt(args.appointment_id); } catch { } return r; };
  const checkout0 = E.checkout; E.checkout = args => { const r = checkout0(args); try { scheduleReceipt(args.id); } catch { } return r; };
  E.extraHandlers.recibo = j => { const a = E.getAppt(j.appointment_id); if (!a) return ['omitido', 'no existe'];
    const pays = all(`SELECT * FROM payments WHERE appointment_id=? AND kind IN ('sena','saldo','gift') ORDER BY id`, [a.id]); if (!pays.length) return ['omitido', 'sin pagos'];
    const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]), conv = E.convForClient(c.id), svc = E.apptServices(a).map(s => s.name).join(' + ');
    const det = pays.map(p => `${p.kind === 'sena' ? 'Seña' : p.kind === 'gift' ? 'Gift card' : 'Pago'} ${E.accountName ? E.accountName(p.method).toLowerCase() : p.method}: ${money(p.amount)}`).join(' · ');
    const total = pays.reduce((t, p) => t + p.amount, 0);
    const r = E.sendToConv(conv.id, { text: `¡Gracias por venir${c.first_name ? ', ' + c.first_name : ''}! 💛 Te dejo el detalle de hoy: ${svc} (${fmtDate(a.date)}, con ${a.pro_name}). ${det}. Total abonado: ${money(total)}.`, author: 'auto', template: 'eveil_recibo', params: [c.first_name || '', svc, det, money(total)], jobId: j.id });
    return [r.ok ? 'enviado' : 'omitido', r.ok ? 'recibo' : r.reason]; };
  E.lateToday = () => all(`SELECT id FROM appointments WHERE date=? AND late_note IS NOT NULL AND deleted_at IS NULL AND status IN ('pendiente_sena','confirmado')`, [absDate(E.now())]).map(r => E.getAppt(r.id));
  // Recordatorios de mañana (para mandar a mano desde el celular mientras WhatsApp no está conectado)
  E.tomorrowReminders = () => all(`SELECT a.id FROM appointments a WHERE a.date=? AND a.deleted_at IS NULL AND a.status IN ('pendiente_sena','confirmado') ORDER BY a.start_min`, [absDate(E.now() + 1440)])
    .map(r => { const a = E.getAppt(r.id); const c = get('SELECT email FROM clients WHERE id=?', [a.client_id]) || {};
      return { ...a, services: E.apptServices(a), email_auto: !!(S().email_live && a.source !== 'importado' && /@/.test(c.email || '')) }; });
  E.careTexts = () => (E.ensureCareSeed(), all("SELECT id, category, name, COALESCE(care_text,'') care_text FROM services WHERE active=1 ORDER BY category, sort, name"));
  E.saveCare = ({ serviceId, text }) => { run('UPDATE services SET care_text=? WHERE id=?', [String(text || '').slice(0, 600), serviceId]); return { ok: true }; };
  E.saveDoorImage = dataUrl => { const id = dataUrl ? E.saveFile({ kind: 'puerta', dataUrl, name: 'puerta' }) : null; E.setSetting('door_image', id); return { ok: true }; };
  void humanSlot;

  // ---- WhatsApp en el celular del local (coexistencia) ----
  // Lo que una de las chicas responde desde la app queda en la conversación y Alba se calla con esa clienta un rato.
  const digits = x => String(x || '').replace(/\D/g, '');
  // Números de las dueñas: pueden enseñarle a Alba ("Corrección: ...") y siempre les contesta (también en modo prueba)
  E.isTrainer = phone => { const list = String(S().trainer_phones || '').split(/[,;\s]+/).map(digits).filter(Boolean); const p = digits(phone);
    return !!p && list.some(n => n === p || (n.length >= 8 && p.endsWith(n.slice(-8)))); };
  // Equipo que puede agendar por WhatsApp: "Bianca 11xxxxxxxx" por línea (o "Bianca: 11…"). Las dueñas también pueden.
  E.staffByPhone = phone => { const p = digits(phone); if (!p) return null;
    for (const line of String(S().staff_phones || '').split(/[\n,;]+/)) { const m = /^\s*([^\d:]+?)\s*:?\s*([\d\s+()-]{8,})\s*$/.exec(line); if (!m) continue;
      const n = digits(m[2]); if (n === p || (n.length >= 8 && p.endsWith(n.slice(-8)))) { const name = m[1].trim(); return { name, pro: !!E.proByName(name) }; } }
    if (E.isTrainer(phone)) return { name: 'una de las dueñas', pro: false };
    return null; };
  E.waTestAllowed = phone => { const st = S(); if (!st.wa_test_mode || E.isTrainer(phone) || E.staffByPhone(phone)) return true;
    const list = String(st.wa_test_numbers || '').split(/[,;\s]+/).map(digits).filter(Boolean);
    const p = digits(phone); return list.some(n => n === p || (n.length >= 8 && p.endsWith(n.slice(-8)))); };
  E.recordEcho = (phone, text, waId) => {
    if (waId && get('SELECT 1 FROM messages WHERE wa_id=?', [waId])) return { duplicate: true };
    const client = E.upsertClientByPhone(phone, {}); const conv = E.convForClient(client.id); const now = E.now();
    // Mensajes automáticos de la app (bienvenida, ausencia, respuestas rápidas repetidas): no cuentan como que respondió el equipo
    const body = String(text || '');
    const auto = /gracias por escribirnos|gracias por comunicarte|en este momento no (estamos|podemos)|fuera de(l)? horario|te responderemos|ya te respondemos|a la brevedad/i.test(body)
      || (body.length > 60 && !!get(`SELECT 1 FROM messages WHERE author IN ('equipo (celular)','automático (celular)') AND body=? AND conversation_id<>? LIMIT 1`, [body, conv.id]));
    run('INSERT INTO messages(conversation_id, direction, author, body, status, wa_id, created_at) VALUES(?,?,?,?,?,?,?)', [conv.id, 'out', auto ? 'automático (celular)' : 'equipo (celular)', text, 'enviado', waId || null, now]);
    if (auto) return { ok: true, conv: conv.id, auto: true };
    // Con el equipo y las dueñas Alba nunca se calla (le escriben para probarla, corregirla o agendar)
    const pause = E.staffByPhone(phone) ? 0 : Number(S().wa_echo_pause_min) || 0;
    run('UPDATE conversations SET last_staff_echo=?, updated_at=? WHERE id=?', [now, now, conv.id]);
    if (pause > 0) {
      const c = E.getConv(conv.id);
      if (!c.paused) run('UPDATE conversations SET paused=1, handoff_reason=?, attention=NULL WHERE id=?', ['Respondió el equipo desde el celular', conv.id]);
      E.schedule({ kind: 'alba_vuelve', key: `alba_vuelve:${conv.id}:${now}`, client_id: client.id, conversation_id: conv.id, due_at: now + pause });
    }
    return { ok: true, conv: conv.id };
  };
  E.extraHandlers.alba_vuelve = j => { const c = E.getConv(j.conversation_id); if (!c) return ['omitido', 'sin conversación'];
    if (!c.paused || c.handoff_reason !== 'Respondió el equipo desde el celular') return ['omitido', 'la conversación quedó en otro estado'];
    if ((c.last_staff_echo || 0) + (Number(S().wa_echo_pause_min) || 0) > E.now()) return ['omitido', 'el equipo volvió a escribir'];
    E.resumeConv(c.id); return ['enviado', 'Alba vuelve a responder']; };
  // ======================= "¿Pudiste ver?" a los 20 minutos =======================
  // Como hace el equipo: si Alba le hizo una pregunta para avanzar con el turno y la clienta no contestó,
  // a los ~20 minutos le escribe UNA vez. Es dentro de la charla abierta (no es plantilla, no tiene costo).
  E.scheduleNudge = (convId, reply) => {
    const mins = S().nudge_minutes ?? 20; if (!mins || !/\?\s*\S{0,3}\s*$/.test(String(reply || ''))) return false;
    const t = E.now() + mins; if (E.outOfQuiet(t) !== t) return false;
    const conv = E.getConv(convId); return E.schedule({ kind: 'nudge', key: `nudge:${convId}:${absDate(E.now())}`, client_id: conv.client_id, conversation_id: convId, due_at: t });
  };
  E.extraHandlers.nudge = j => {
    const conv = E.getConv(j.conversation_id); if (!conv || conv.paused) return ['omitido', 'el equipo tomó la charla'];
    if (get(`SELECT 1 FROM messages WHERE conversation_id=? AND created_at>? AND (direction='in' OR author<>'lia')`, [conv.id, j.created_at])) return ['omitido', 'siguió la charla'];
    if (get(`SELECT 1 FROM appointments WHERE client_id=? AND deleted_at IS NULL AND created_at>=?`, [j.client_id, j.created_at - 60])) return ['omitido', 'ya reservó'];
    const last = get(`SELECT body FROM messages WHERE conversation_id=? AND direction='out' ORDER BY id DESC LIMIT 1`, [conv.id]); const b = String(last && last.body || '');
    const text = /\b\d{1,2}(:\d\d)?\b.*\b(o|ó)\b.*\d|cuál te queda/i.test(b) ? '¿Pudiste ver? ¿Te sirve alguno de esos horarios? 😊'
      : /retirar/i.test(b) ? '¿Pudiste ver? Contame si tenés algo para retirar así te busco lugar 😊'
      : /día|horario/i.test(b) ? '¿Pudiste ver? Decime qué día y horario te queda cómodo y te busco lugar 😊' : '¿Pudiste ver? Cualquier cosa me decís 😊';
    E.sendToConv(conv.id, { text, author: 'lia', jobId: j.id }); return ['enviado', 'segundo mensaje'];
  };
  return E;
}
