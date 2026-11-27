// Éveil — reclamos: cuando una clienta se queja o manda una foto con un problema después de su servicio,
// Alba deja de responder ese chat, guarda todo en la ficha y le avisa a Liana al momento por WhatsApp (y mail).
import { DAY, absDate, absTime, norm, lc } from './engine.js';
import { fmtDate } from './engine2.js';

// Salud: siempre va directo a Liana (Alba no opina de esto)
const HEALTH = /\b(lastim\w*|me cort\w*|cortaron|ardor|arde|ardia|ardio|me pica\w*|picazon|alergi\w*|hinchad\w*|hinchazon|infecc\w*|infectad\w*|ampolla\w*|sangr\w*|quemad\w*|me quem\w*|irritad\w*|irritacion|enrojec\w*|colorad\w*|pus|me duele\w*|dolor)\b/;
// Problema con el servicio: cuenta como reclamo sólo si se hizo un servicio en el estudio hace poco
const SERVICE = /\b(se me (rompi\w*|parti\w*|levant\w*|despeg\w*|salt\w*|cay\w*|quebr\w*|descasc\w*)|se (rompi\w*|levant\w*|despeg\w*|saltar\w*|salto|cayer\w*|cayo|quebr\w*)|no me (duro|duraron|gusto|gustaron|quedo bien|quedaron bien)|me duro (solo|nada|muy poco|poco)|duraron (nada|poco)|quedaron? (mal|fe\w*|horrible\w*|torcid\w*|desparej\w*|chuec\w*)|desparej\w*|torcid\w*|chuec\w*|no es lo que (pedi|queria)|no era lo que)\b/;
// Reclamo en sí (aunque no haya servicio reciente)
const CLAIM = /\b(reclam\w*|queja|quejarme|disconforme|decepcion\w*|decepcionad\w*|indignad\w*|enojad\w*|pesim\w*|horrible|un desastre|una verguenza|devolu\w*|reintegr\w*|que me devuelvan|me cobraron de mas|mal atendid\w*|maltrat\w*|destrat\w*|falta de respeto|nunca mas)\b/;

export function detectComplaint(text, { recentService = false } = {}) {
  const t = norm(text);
  if (!t) return null;
  if (HEALTH.test(t) && (recentService || /\b(ojo|ojos|parpado|piel|ceja|cejas|pestan\w*|dedo|una|unas|cuticula\w*)\b/.test(t))) return { motivo: 'Posible problema de salud después del servicio', gravedad: 'alta' };
  if (CLAIM.test(t)) return { motivo: 'Reclamo', gravedad: 'normal' };
  if (recentService && SERVICE.test(t)) return { motivo: 'Problema con el servicio', gravedad: 'normal' };
  return null;
}

export function extend5(E) {
  const db = E.db, all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  const S = () => E.settings();
  const init4 = E.init;
  E.init = () => {
    init4();
    db.exec(`
      CREATE TABLE IF NOT EXISTS complaints(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, conversation_id INTEGER, appointment_id INTEGER, motivo TEXT, gravedad TEXT DEFAULT 'normal', texts TEXT DEFAULT '[]', files TEXT DEFAULT '[]',
        source TEXT, status TEXT NOT NULL DEFAULT 'abierto', resolution TEXT, resolved_by TEXT, created_at INTEGER, updated_at INTEGER, resolved_at INTEGER);
      CREATE TABLE IF NOT EXISTS staff_alerts(id INTEGER PRIMARY KEY, channel TEXT NOT NULL, to_addr TEXT NOT NULL, text TEXT NOT NULL, template TEXT, params TEXT, status TEXT NOT NULL DEFAULT 'pendiente', error TEXT, created_at INTEGER, sent_at INTEGER);`);
    for (const [k, v] of Object.entries({ alert_phone: '', alert_email: '', complaint_days: 30 })) run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    return E;
  };
  // Último servicio realizado en los últimos X días (para saber de qué turno es el reclamo)
  E.recentService = clientId => { const a = get(`SELECT id FROM appointments WHERE client_id=? AND status='realizado' AND deleted_at IS NULL AND date>=? AND date<=? ORDER BY start_min DESC LIMIT 1`,
    [clientId, absDate(E.now() - (S().complaint_days || 30) * DAY), absDate(E.now())]); return a ? E.getAppt(a.id) : null; };
  E.detectComplaint = (text, clientId) => detectComplaint(text, { recentService: !!(clientId && E.recentService(clientId)) });

  // Avisos al equipo: WhatsApp al celular de Liana y mail. El servidor los manda; en la demo quedan registrados.
  E.staffAlert = ({ text, params = [] }) => { const st = S(), out = [];
    const ph = String(st.alert_phone || '').replace(/\D/g, '');
    if (ph) out.push(run('INSERT INTO staff_alerts(channel, to_addr, text, template, params, created_at) VALUES(?,?,?,?,?,?)', ['whatsapp', ph, text, 'eveil_alerta_equipo', JSON.stringify(params), E.now()]).lastId);
    if (st.alert_email) out.push(run('INSERT INTO staff_alerts(channel, to_addr, text, created_at) VALUES(?,?,?,?)', ['email', st.alert_email, text, E.now()]).lastId);
    return out; };
  E.pendingStaffAlerts = () => all(`SELECT * FROM staff_alerts WHERE status='pendiente' ORDER BY id LIMIT 20`);
  E.staffAlertDone = (id, ok, error = null) => run('UPDATE staff_alerts SET status=?, error=?, sent_at=? WHERE id=?', [ok ? 'enviado' : 'error', error, E.now(), id]);
  E.listStaffAlerts = () => all('SELECT * FROM staff_alerts ORDER BY id DESC LIMIT 30');

  // Registra el reclamo (o lo suma al que ya está abierto de esa clienta), frena a Alba en ese chat y avisa a Liana
  E.reportComplaint = ({ convId, text = '', fileId = null, motivo = 'Reclamo', gravedad = 'normal', source = 'alba' }) => db.tx(() => {
    const conv = E.getConv(convId); const c = get('SELECT * FROM clients WHERE id=?', [conv.client_id]); const a = E.recentService(c.id);
    const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || '+' + c.phone;
    let k = get(`SELECT * FROM complaints WHERE client_id=? AND status='abierto' AND updated_at>? ORDER BY id DESC LIMIT 1`, [c.id, E.now() - 2 * DAY]);
    const add = (list, x) => x ? JSON.stringify([...JSON.parse(list || '[]'), x]) : list;
    if (k) { run('UPDATE complaints SET texts=?, files=?, gravedad=CASE WHEN ?=\'alta\' THEN \'alta\' ELSE gravedad END, updated_at=? WHERE id=?', [add(k.texts, text && { at: E.now(), text }), add(k.files, fileId), gravedad, E.now(), k.id]);
      E.handoff(convId, '⚠️ Reclamo: ' + (k.motivo || motivo)); return { ok: true, id: k.id, nuevo: false }; }
    const id = run('INSERT INTO complaints(client_id, conversation_id, appointment_id, motivo, gravedad, texts, files, source, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [c.id, convId, a?.id || null, motivo, gravedad, JSON.stringify(text ? [{ at: E.now(), text }] : []), JSON.stringify(fileId ? [fileId] : []), source, E.now(), E.now()]).lastId;
    E.handoff(convId, '⚠️ Reclamo: ' + motivo); E.setAttention(convId, gravedad === 'alta' ? '🚨 Reclamo (salud)' : '⚠️ Reclamo');
    const svc = a ? `${E.apptServices(a).map(s => s.name).join(' + ')} con ${a.pro_name} el ${fmtDate(a.date)}` : 'sin servicio reciente';
    if (E.addNote) E.addNote({ clientId: c.id, appointmentId: a?.id || null, text: `Reclamo (${motivo}): "${String(text || (fileId ? 'mandó una foto' : '')).slice(0, 300)}"`, by: S().assistant_name || 'Alba' });
    const msg = `${gravedad === 'alta' ? '🚨' : '⚠️'} Reclamo de ${name}: ${motivo}${text ? ` — "${String(text).slice(0, 160)}"` : ''}${fileId ? ' (mandó foto)' : ''}. Servicio: ${svc}. ${S().assistant_name || 'Alba'} dejó de responder ese chat: escribile vos. ${S().public_url || ''}`;
    E.staffAlert({ text: msg, params: [gravedad === 'alta' ? 'Reclamo urgente (salud)' : 'Reclamo', `${name}: ${motivo}${fileId ? ' (con foto)' : ''}`, svc, S().public_url || 'el panel'] });
    return { ok: true, id, nuevo: true };
  });
  E.listComplaints = (status = 'abierto') => all(`SELECT k.*, c.first_name, c.last_name, c.phone AS cphone FROM complaints k JOIN clients c ON c.id=k.client_id WHERE ${status === 'todos' ? '1=1' : 'k.status=?'} ORDER BY k.gravedad='alta' DESC, k.id DESC LIMIT 100`, status === 'todos' ? [] : [status])
    .map(k => { const a = k.appointment_id ? E.getAppt(k.appointment_id) : null;
      return { ...k, name: [k.first_name, k.last_name].filter(Boolean).join(' ') || 'Sin nombre · +' + k.cphone, texts: JSON.parse(k.texts || '[]'), files: JSON.parse(k.files || '[]'), fecha: `${fmtDate(absDate(k.created_at))} ${absTime(k.created_at)}`,
        servicio: a ? { id: a.id, nombre: E.apptServices(a).map(s => s.name).join(' + '), pro: a.pro_name, fecha: fmtDate(a.date) } : null }; });
  E.resolveComplaint = ({ id, resolution = '', resumeAlba = false, by = 'staff' }) => {
    const k = get('SELECT * FROM complaints WHERE id=?', [id]); if (!k) return { ok: false };
    run(`UPDATE complaints SET status='resuelto', resolution=?, resolved_by=?, resolved_at=? WHERE id=?`, [resolution, by, E.now(), id]);
    if (E.addNote && resolution) E.addNote({ clientId: k.client_id, appointmentId: k.appointment_id, text: `Reclamo resuelto: ${resolution}`, by });
    if (resumeAlba && k.conversation_id) { run('UPDATE conversations SET paused=0, handoff_reason=NULL, attention=NULL WHERE id=?', [k.conversation_id]); }
    else if (k.conversation_id) E.setAttention(k.conversation_id, null);
    return { ok: true };
  };
  E.complaintPrompt = () => `RECLAMOS: si la clienta se queja, cuenta un problema después de un servicio (se le levantó, se rompió, le duró poco, no le gustó cómo quedó) o manda una foto donde se ve un problema (uña levantada, rota, quebrada o despegada; esmaltado saltado; irritación, enrojecimiento o hinchazón en piel, ojos o cutículas), llamá a reportar_reclamo. No des diagnóstico ni explicaciones técnicas, no te justifiques ni culpes a nadie, no ofrezcas soluciones, arreglos, descuentos ni turnos: eso lo decide ${'Liana'}. Respondé corto y con empatía: que lamentás lo que pasó y que Liana le escribe personalmente. Si es algo de salud, sumá que si tiene mucho dolor, ardor o hinchazón consulte a un médico sin esperar.`;
  void lc;
  return E;
}
