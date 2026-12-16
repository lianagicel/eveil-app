// Servidor de Éveil: panel, API, webhook de WhatsApp y worker de avisos.
// Uso: node server.js   (ver .env.example)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, TEMPLATES, lc } from './src/engine.js';
import { seedEveil } from './src/seed.js';
import { createLia, anthropicClient } from './src/lia.js';
import { waConfig, waReady, verifySignature, verifyYCloud, parseWebhook, parseEchoes, sendWhatsApp, downloadMedia, ycPhoneNumbers, ycWebhooks, ycCreateWebhook, ycTemplates, ycCreateTemplate, verifyKapso, kpPhoneNumbers, kpWebhooks, kpCreateWebhook, kpUpdateWebhook, kpCreateKapsoWebhook, parseKapsoTranscripts, isAudioMeta, listTemplates, createTemplate, hasTemplateApi } from './src/whatsapp.js';
import { runScenarios } from './src/scenarios.js';
import { gcalConfig, createGcal, syncPending } from './src/gcal.js';
import { createGcalOAuth } from './src/gcal-oauth.js';
import { callAs, userInfo, PERMS, ROLE_PRESETS } from './src/access.js';
import { importLegacy } from './src/legacy.js';
import { arcaConfig, createArca } from './src/arca.js';
import crypto from 'node:crypto';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PORT = Number(env.PORT || 3000);
const DB_PATH = env.DB_PATH || path.join(DIR, 'data', 'eveil.sqlite');
const PANEL_KEY = env.PANEL_PASSWORD || '';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
const wa = waConfig();
let flushing = false;
// Alba no contesta al segundo: espera como una persona que lee y escribe (6 a 25 s según el largo)
const notBefore = new Map();
const humanDelayMs = text => Math.min(25_000, 6_000 + String(text || '').length * 40 + Math.floor(Math.random() * 4_000));
const E = createEngine(nodeAdapter(sqlite), { onOutbound: id => {
  try { const m = sqlite.prepare('SELECT author, template, body FROM messages WHERE id=?').get(id);
    if (m && m.author === 'lia' && !m.template) { const ms = humanDelayMs(m.body); notBefore.set(id, Date.now() + ms); setTimeout(function retry() { if (flushing) return setTimeout(retry, 2_000); flushOutbox(); }, ms + 200); return; } } catch (e) {}
  setImmediate(() => { flushOutbox(); flushStaffAlerts(); }); } }).init();
// Mensaje largo de Alba: como mucho 2 mensajes (corta en el primer párrafo); los cortos van en uno
const splitHuman = t => { const s = String(t || ''); const i = s.indexOf('\n\n'); if (s.length < 220 || i < 15 || i > s.length - 15) return [s]; return [s.slice(0, i).trim(), s.slice(i + 2).trim()]; };
if (seedEveil(E, { demo: env.SEED_DEMO === 'true' })) console.log('Base creada con el catálogo, agendas y horarios de Éveil');
if (env.PUBLIC_URL) E.setSetting('public_url', env.PUBLIC_URL.replace(/\/$/, ''));
// Claves cargadas desde el panel (Configuración → Cobro de señas). Archivo privado junto a la base, nunca se devuelve al navegador.
const SECRETS_PATH = path.join(path.dirname(DB_PATH), 'secrets.json');
const readSecrets = () => { try { return JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf8')); } catch { return {}; } };
const writeSecrets = o => { fs.writeFileSync(SECRETS_PATH, JSON.stringify(o, null, 2), { mode: 0o600 }); try { fs.chmodSync(SECRETS_PATH, 0o600); } catch {} };
const SEC = readSecrets();
// Ejemplos que Meta pide para revisar cada plantilla (no se envían a nadie)
const EXAMPLES = {
  eveil_mantenimiento: ['Sofía', '21', 'esmaltado semipermanente', 'el jueves 4 a las 15:00'],
  eveil_resena: ['Sofía', 'https://g.page/r/eveil/review', 'Con tu próximo turno sumás un sello del Éveil Club'],
  eveil_consulta: ['Sofía', 'laminado de cejas', 'el jueves 4 a las 15:00'],
  eveil_ausente: ['Sofía', 'esmaltado semipermanente', 'el jueves 4 a las 15:00'],
  eveil_recontacto: ['Sofía', 'el lifting de pestañas', 'el jueves 4 a las 15:00'],
  eveil_recordatorio: ['Sofía', 'mañana a las 15:00', 'esmaltado semipermanente', 'Bianca', 'Av. Dorrego 1711, timbre 61', 'Tu seña ya está acreditada.', '10', 'https://turnos.eveilestudio.ar/c/abc123'],
  eveil_seguimiento: ['Sofía', 'Queríamos saber cómo te quedó el laminado.'],
  eveil_consulta2: ['Sofía', 'el laminado de cejas', 'dura entre 6 y 8 semanas y no necesita maquillaje.', 'el jueves 4 a las 15:00'],
  eveil_consulta3: ['Sofía', 'el lifting de pestañas'],
  eveil_sena_pendiente: ['Sofía', 'esmaltado semipermanente el jueves 4 a las 15:00', '$ 18.000', 'https://turnos.eveilestudio.ar/turno/abc123'],
  eveil_turno_liberado: ['Sofía', 'esmaltado semipermanente', 'jueves 4', 'el viernes 5 a las 11:00'],
  eveil_alerta_equipo: ['Reclamo de Sofía Pérez', 'dice que se le levantó el esmaltado', 'esmaltado semipermanente', 'https://turnos.eveilestudio.ar'],
  eveil_cuidados: ['Sofía', 'laminado de cejas', 'Evitá mojarlas y maquillarlas durante 24 horas.'],
  eveil_demora: ['Sofía', 'Bianca', '15'],
  eveil_recibo: ['Sofía', 'esmaltado semipermanente', 'Pagaste en efectivo con 10% de descuento', '$ 32.400'],
  eveil_consulta_turno: ['Rocío', 'kapping para Sofía Pérez', 'el viernes 19/12 a las 19:00'],
  eveil_sena_confirmada: ['Sofía', 'esmaltado semipermanente con Bianca', 'el jueves 4 a las 15:00'],
};
const TEMPLATE_EXAMPLES = (name, n) => Array.from({ length: n }, (_, i) => (EXAMPLES[name] || [])[i] || 'Sofía');
// WhatsApp por YCloud: las claves se cargan desde el panel (Configuración → Asistente y WhatsApp) y quedan en secrets.json
const applyWaSecrets = sec => { if (env.WA_TOKEN) return;
  if (sec.wa_provider === 'ycloud') Object.assign(wa, { provider: 'ycloud', apiKey: sec.wa_api_key || '', from: sec.wa_from || '', wabaId: sec.wa_waba || '', webhookSecret: sec.wa_webhook_secret || '', enabled: !!sec.wa_api_key });
  if (sec.wa_provider === 'kapso') Object.assign(wa, { provider: 'kapso', apiKey: sec.wa_api_key || '', phoneNumberId: sec.wa_phone_id || '', from: sec.wa_from || '', wabaId: sec.wa_waba || '', webhookSecret: sec.wa_webhook_secret || '', enabled: !!sec.wa_api_key }); };
// Elige el número del local entre los que devuelve el proveedor
const pickNumber = (nums, get) => { const want = String(E.settings().studio_wa || '').replace(/\D/g, '').slice(-8); return nums.find(x => String(get(x) || '').replace(/\D/g, '').endsWith(want)) || nums[0]; };
const kpInfo = n => ({ phone: n.display_phone_number || n.display_phone_number_normalized || '', name: n.verified_name || n.display_name || '', quality: n.quality_rating || '', status: n.status || '', coexistence: n.is_coexistence ?? null });
applyWaSecrets(SEC);
const mpCfg = { token: env.MP_ACCESS_TOKEN || SEC.mp_token || '', secret: env.MP_WEBHOOK_SECRET || SEC.mp_secret || '' };
E.setSetting('mp_live', !!mpCfg.token);
// Turnos futuros sin recordatorio (por ejemplo los importados de la turnera anterior): se programa el del día anterior. No duplica.
try { for (const r of E.db.all(`SELECT id FROM appointments WHERE deleted_at IS NULL AND status IN ('pendiente_sena','confirmado') AND start_min > ?`, [E.now()])) E.scheduleReminder(r.id); } catch (e) { console.error('recordatorios', e.message); } if (!mpCfg.token) E.setSetting('mp_enabled', false); else if (E.db.get("SELECT 1 FROM settings WHERE key='mp_auto_on'") == null) { E.setSetting('mp_enabled', true); E.setSetting('mp_auto_on', true); }
const mpApi = async (pathq, opts = {}) => { const r = await fetch('https://api.mercadopago.com' + pathq, { ...opts, headers: { Authorization: 'Bearer ' + mpCfg.token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('Mercado Pago ' + r.status + ': ' + (j.message || '')); return j; };
async function mpLink(token) {
  if (!mpCfg.token || !E.settings().mp_enabled) throw new Error('El pago con Mercado Pago no está activo');
  const pref = E.mpPreference(token); if (!pref) throw new Error('Este turno no tiene seña pendiente');
  const j = await mpApi('/checkout/preferences', { method: 'POST', body: JSON.stringify(pref.body), headers: { 'X-Idempotency-Key': 'pref-' + pref.appointment_id + '-' + pref.body.items[0].unit_price } });
  return { url: j.init_point };
}
async function mpGiftLink(token) {
  if (!mpCfg.token || !E.settings().mp_enabled) throw new Error('El pago con Mercado Pago no está activo');
  const pref = E.mpGiftPreference(token); if (!pref) throw new Error('Esta gift card ya no está pendiente de pago');
  const j = await mpApi('/checkout/preferences', { method: 'POST', body: JSON.stringify(pref.body), headers: { 'X-Idempotency-Key': 'gift-' + pref.gift_id } }); return { url: j.init_point };
}
async function mpCheck(token) { // al volver de Mercado Pago: busca el pago por referencia por si el aviso todavía no llegó
  const a = E.byToken(token); if (!a || !mpCfg.token) return E.publicAppt(token);
  const j = await mpApi('/v1/payments/search?external_reference=' + encodeURIComponent('eveil-' + a.id + '-' + a.token) + '&sort=date_created&criteria=desc');
  for (const p of j.results || []) E.mpApplyPayment(p);
  return E.publicAppt(token);
}
// Control: todos los pagos aprobados que entraron a la cuenta de Mercado Pago en un rango (para comparar con la turnera)
async function mpSearch(from, to) {
  const out = []; const q = `range=date_created&begin_date=${from}T00:00:00.000-03:00&end_date=${to}T23:59:59.999-03:00&sort=date_created&criteria=asc&limit=100`;
  for (let off = 0; off < 2000; off += 100) { const j = await mpApi(`/v1/payments/search?${q}&offset=${off}`); out.push(...(j.results || [])); if ((j.results || []).length < 100) break; }
  return out;
}
const arca = createArca(arcaConfig(env));
async function emitInvoice(weekFrom, by) {
  const d = E.invoiceDraft(weekFrom); if (!d) throw new Error('No encontré esa semana');
  if (d.amount <= 0) throw new Error('No hay nada pendiente de facturar en esa semana');
  if (!arca.ready) throw new Error('Falta conectar ARCA en el servidor (CUIT, certificado y clave). Cuando esté, este botón emite la factura de verdad.');
  const st = E.settings(); const today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  try { const r = await arca.emit({ ptoVta: Number(st.arca_pto_vta), tipo: d.cbte_tipo, fecha: today, desde: d.week_from, hasta: d.week_to, total: d.amount });
    const id = E.recordInvoice({ week_from: d.week_from, week_to: d.week_to, amount: d.amount, result: r, test: !arca.prod, by }); return { ok: true, id, cae: r.cae, number: r.number, test: !arca.prod };
  } catch (e) { E.recordInvoice({ week_from: d.week_from, week_to: d.week_to, amount: d.amount, error: e.message, by }); throw e; }
}
// La IA lee los comprobantes que suben en la web (turnos y gift cards) y acredita sola si coincide todo
async function aiReadReceipt(dataUrl) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || ''); if (!m || !ai) return null;
  const block = /pdf/.test(m[1]) ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: m[2] } } : { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
  const r = await ai({ system: 'Leés comprobantes de transferencias bancarias argentinas. Respondé SOLO un JSON: {"es_comprobante":bool,"legible":bool,"monto":number,"destino":"alias o CBU/CVU de destino","titular":"titular de la cuenta destino","fecha":"AAAA-MM-DD","numero_operacion":"..."}. Si un dato no figura, dejalo vacío. No inventes.',
    messages: [{ role: 'user', content: [block, { type: 'text', text: 'Extraé los datos de este comprobante.' }] }] });
  const t = (r.content || []).filter(x => x.type === 'text').map(x => x.text).join(''); const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  return j.es_comprobante ? j : { ...j, legible: false };
}
async function autoVerifyReceipt(kind, token) {
  if (!ai || !E.settings().ai_enabled || !E.settings().receipt_auto) return;
  try {
    if (kind === 'turno') { const a = E.byToken(token); if (!a) return; const f = E.db.get('SELECT * FROM files WHERE appointment_id=? ORDER BY id DESC LIMIT 1', [a.id]);
      const d = await aiReadReceipt(f?.data); if (!d) return; const r = E.chatReceipt({ appointmentId: a.id, fileId: f.id, by: (E.settings().assistant_name || 'Alba') + ' (web)', ...d });
      if (r.ok) E.notifySena(a.id);
    } else { const g = E.db.get('SELECT * FROM giftcards WHERE token=?', [token]); const f = g && E.getFile(g.receipt_id); const d = await aiReadReceipt(f?.data); if (d) E.giftReceiptCheck({ token, ...d }); }
    syncCalendars();
  } catch (e) { console.error('[comprobante IA]', e.message); }
}
const emailCfg = { key: env.EMAIL_API_KEY || SEC.email_key || '', from: env.EMAIL_FROM || SEC.email_from || '' };
E.setSetting('email_live', !!(emailCfg.key && emailCfg.from));
if (!waReady(wa)) E.setSetting('wa_live', false);

// IA: la clave puede venir del entorno o cargarse desde el panel (queda sólo en secrets.json)
let ai = null;
const setAi = key => { ai = key ? anthropicClient({ apiKey: key, model: env.AI_MODEL || 'claude-sonnet-5-5' }) : null; if (!ai) E.setSetting('ai_enabled', false); };
setAi(env.AI_API_KEY || env.ANTHROPIC_API_KEY || SEC.ai_key || '');
// Google Calendar por persona (cada una conecta el suyo desde el panel)
const gcalOCfg = { clientId: SEC.gcal_client_id || '', clientSecret: SEC.gcal_client_secret || '' };
if (!SEC.gcal_state_key) { const s0 = readSecrets(); s0.gcal_state_key = crypto.randomBytes(24).toString('hex'); writeSecrets(s0); SEC.gcal_state_key = s0.gcal_state_key; }
const gcalO = createGcalOAuth(E, { cfg: gcalOCfg, publicUrl: () => (E.settings().public_url || '').replace(/\/$/, ''), secret: SEC.gcal_state_key, log: m => console.log(m) });
const lia = createLia(E, { getAi: () => ai, log: m => console.log('[asistente]', m), hooks: { mpLink: tok => mpLink(tok) }, ackWaitMs: 15_000 });
const gcfg = gcalConfig(); const gcal = gcfg.enabled ? createGcal(gcfg) : null;
let gsyncing = false;
async function syncCalendars() { if (!gcal || gsyncing) return; gsyncing = true; try { await syncPending(E, gcal); } finally { gsyncing = false; } }

// ---- envío real (sólo si WhatsApp está habilitado) ----
// Plantillas aprobadas por Meta (se revisan cada 10 min). Mientras una no esté aprobada, ese mensaje no se manda
// y el panel sigue mostrando los recordatorios para mandar a mano.
let tplCache = { at: 0, ok: null };
async function approvedTemplates() {
  if (!hasTemplateApi(wa) || !waReady(wa)) return null;
  if (tplCache.ok && Date.now() - tplCache.at < 10 * 60e3) return tplCache.ok;
  try { const list = await listTemplates(wa); tplCache = { at: Date.now(), ok: new Set(list.filter(t => t.status === 'APPROVED' && t.language === wa.templateLang).map(t => t.name)) };
    E.setSetting('wa_tpl_recordatorio', tplCache.ok.has('eveil_recordatorio')); } catch (e) { console.error('[plantillas]', e.message); }
  return tplCache.ok;
}
async function flushOutbox() {
  if (flushing) return; flushing = true;
  try {
    const pending = E.db.all(`SELECT m.*, c.phone FROM messages m JOIN conversations v ON v.id=m.conversation_id JOIN clients c ON c.id=v.client_id WHERE m.status='pendiente_envio' ORDER BY m.id LIMIT 50`);
    for (const m of pending) {
      if ((notBefore.get(m.id) || 0) > Date.now()) continue; // todavía "escribiendo"
      notBefore.delete(m.id);
      if (E.db.run(`UPDATE messages SET status='enviando' WHERE id=? AND status='pendiente_envio'`, [m.id]).changes !== 1) continue;
      if (!waReady(wa) || !E.settings().wa_live) { E.db.run(`UPDATE messages SET status='simulado' WHERE id=?`, [m.id]); continue; }
      if (m.template && hasTemplateApi(wa)) { const ok = await approvedTemplates(); if (ok && !ok.has(m.template)) { E.db.run(`UPDATE messages SET status='simulado', body=body||? WHERE id=?`, ['\n[no se envió: Meta todavía no aprobó este mensaje automático]', m.id]); continue; } }
      if (!E.waTestAllowed(m.phone)) { E.db.run(`UPDATE messages SET status='simulado', body=body||? WHERE id=?`, ['\n[modo prueba: no se envió]', m.id]); continue; }
      try {
        const img = m.media_id ? `${E.settings().public_url}/media/${m.media_id}?k=${mediaSig(m.media_id)}` : null;
        let id;
        if (!m.template && !img && m.author === 'lia') { const parts = splitHuman(m.body);
          for (let i = 0; i < parts.length; i++) { if (i) await new Promise(r => setTimeout(r, 3_000 + Math.floor(Math.random() * 3_000))); id = await sendWhatsApp(wa, m.phone, { body: parts[i] }); } }
        else id = await sendWhatsApp(wa, m.phone, m.template ? { template: m.template, params: JSON.parse(m.template_params || '[]'), headerImage: img } : img ? { image: img, caption: m.body } : { body: m.body });
        E.db.run(`UPDATE messages SET status='enviado', wa_id=? WHERE id=?`, [id, m.id]);
      } catch (e) { E.db.run(`UPDATE messages SET status='error_envio', body=body||? WHERE id=?`, ['\n[error: ' + e.message + ']', m.id]); }
    }
  } finally { flushing = false; }
}
// Worker: corre en el servidor aunque nadie tenga el panel abierto
// Emails (Resend: https://resend.com — EMAIL_API_KEY y EMAIL_FROM en el servidor)
let mailing = false;
async function flushEmails() {
  if (mailing || !emailCfg.key) return; mailing = true;
  try { for (const m of E.pendingEmails()) {
    if (E.db.run(`UPDATE emails SET status='enviando' WHERE id=? AND status='pendiente'`, [m.id]).changes !== 1) continue;
    try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + emailCfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(m.kind === 'notifica_admin' && m.appointment_id && E.adminEmail(m.appointment_id) ? (x => ({ from: emailCfg.from, to: [m.to_addr], subject: x.subject, text: x.text, html: x.html }))(E.adminEmail(m.appointment_id)) : { from: emailCfg.from, to: [m.to_addr], subject: m.subject, text: m.body, html: E.emailHtml({ subject: m.subject, text: m.body }) }) });
      E.emailDone(m.id, r.ok, r.ok ? null : (await r.text()).slice(0, 300)); } catch (e) { E.emailDone(m.id, false, e.message); }
  } } finally { mailing = false; }
}
// Avisos al equipo (reclamos): WhatsApp al celular de Liana con plantilla, y mail
let alerting = false;
async function flushStaffAlerts() {
  if (alerting) return; alerting = true;
  try { for (const a of E.pendingStaffAlerts()) {
    if (E.db.run(`UPDATE staff_alerts SET status='enviando' WHERE id=? AND status='pendiente'`, [a.id]).changes !== 1) continue;
    try {
      if (a.channel === 'whatsapp') { if (hasTemplateApi(wa)) { const ok = await approvedTemplates(); if (ok && !ok.has(a.template)) { E.staffAlertDone(a.id, false, 'Plantilla pendiente de aprobación'); continue; } } if (!waReady(wa) || !E.settings().wa_live) { E.staffAlertDone(a.id, false, 'WhatsApp no conectado'); continue; } await sendWhatsApp(wa, a.to_addr, { template: a.template, params: JSON.parse(a.params || '[]') }); E.staffAlertDone(a.id, true); }
      else { if (!emailCfg.key) { E.staffAlertDone(a.id, false, 'Email no configurado'); continue; }
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + emailCfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: emailCfg.from, to: [a.to_addr], subject: 'Reclamo de una clienta · Éveil', text: a.text }) });
        E.staffAlertDone(a.id, r.ok, r.ok ? null : (await r.text()).slice(0, 300)); }
    } catch (e) { E.staffAlertDone(a.id, false, e.message); }
  } } finally { alerting = false; }
}
function tick() { try { const r = E.runJobs(); if (r.length) console.log('[worker]', r); E.autoCash(); E.releaseHeldEmails(); flushOutbox(); gcalO.syncAll().catch(e => console.error('[gcal]', e.message)); flushEmails(); flushStaffAlerts(); syncCalendars(); } catch (e) { console.error('[worker]', e); } }
setInterval(tick, 60_000); tick();

// ---- API del panel: todo pasa por los permisos de src/access.js ----
const status = () => ({ mode: 'server', mp: { configured: !!mpCfg.token }, arca: { configured: arca.ready, prod: arca.prod }, wa: { configured: waReady(wa), enabled_env: wa.enabled, provider: wa.provider }, ai: { configured: !!ai, model: env.AI_MODEL || 'claude-sonnet-5-5' }, gcal: { enabled: !!gcal, email: gcfg.email }, templates: TEMPLATES });

// ---- usuarios: PIN guardado con scrypt, sesiones de 30 días ----
const hashPin = pin => { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(String(pin), salt, 32).toString('hex')}`; };
const checkPin = (pin, stored) => { if (!stored) return false; const [, salt, h] = stored.split('$'); const a = crypto.scryptSync(String(pin), salt, 32), b = Buffer.from(h, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const anyPin = () => !!E.db.get('SELECT 1 FROM users WHERE pin_hash IS NOT NULL AND active=1');
function whoIs(req) {
  const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (tok) { const u = E.userBySession(tok); if (u) return u; }
  if (PANEL_KEY && req.headers['x-panel-key'] === PANEL_KEY) return { id: 0, name: 'Clave maestra', role: 'admin', perms: {} };
  if (!PANEL_KEY && !anyPin()) return { id: 0, name: 'Configuración inicial', role: 'admin', perms: {} }; // todavía nadie tiene PIN
  return null;
}
const loginTries = new Map();
const MEDIA_KEY = env.MEDIA_KEY || crypto.createHash('sha256').update((env.WA_APP_SECRET || '') + DB_PATH).digest('hex');
const mediaSig = id => crypto.createHmac('sha256', MEDIA_KEY).update('m' + id).digest('hex').slice(0, 24);

async function rpc(method, args, user) {
  const info = userInfo(E, user), admin = user.role === 'admin', can = p => admin || info.perms.includes(p);
  if (method === 'me') return info;
  if (method === 'permCatalog') return { groups: PERMS, presets: ROLE_PRESETS };
  if (method === 'saveUser') { if (!can('ajustes.usuarios')) throw Object.assign(new Error('No tenés permiso para esto.'), { code: 403 });
    const u = { ...args[0] }; if (u.password) { if (String(u.password).length < 4) throw new Error('La contraseña tiene que tener al menos 4 caracteres'); u.pin_hash = hashPin(u.password); } delete u.password;
    const r = E.saveUser(u); E.db.run('UPDATE users SET agendas=?, email=? WHERE id=?', [u.agendas && u.agendas.length ? JSON.stringify(u.agendas) : null, u.email || null, r.id]); return r; }
  if (method === 'changePassword') { if (!can('opc.password') || !user.id) throw Object.assign(new Error('No tenés permiso para esto.'), { code: 403 });
    const { current, next } = args[0]; const u = E.getUser(user.id); if (u.pin_hash && !checkPin(current, u.pin_hash)) throw new Error('La contraseña actual no es correcta');
    if (String(next || '').length < 4) throw new Error('La contraseña nueva tiene que tener al menos 4 caracteres'); E.saveUser({ ...u, pin_hash: hashPin(next) }); return true; }
  if (method === 'aiDraftFollowup') { if (!can('menu.clientes') && !can('menu.whatsapp')) throw Object.assign(new Error('No tenés permiso para esto.'), { code: 403 });
    const { clientId, purpose, note } = args[0]; const base = E.draftFollowup({ clientId, purpose, note }); if (!ai || !E.settings().ai_enabled) return { text: base, ai: false };
    const c = E.getClient(clientId); const P = E.followupPurposes();
    const r = await ai({ system: `Escribís UN mensaje de WhatsApp de ${E.settings().studio_name} para una clienta, como una chica del equipo: voseo argentino, cálido, natural, 2 o 3 frases, máximo un emoji. Nunca inventes precios ni horarios. Si hay un tema de salud, preguntá con cuidado y sin detalles médicos. Devolvé sólo el texto del mensaje.`,
      messages: [{ role: 'user', content: `Clienta: ${c.first_name || ''}. Objetivo: ${P[purpose] || purpose}. Observación del equipo: ${note || '(sin observación)'}. Últimos servicios: ${c.history.slice(0, 3).map(h => h.service_name).join(', ') || 'sin historial'}.` }] });
    const text = (r.content || []).filter(x => x.type === 'text').map(x => x.text).join('').trim(); return { text: text || base, ai: !!text }; }
  if (method === 'mpControl' || method === 'emitInvoice') { if (!can('adm.facturacion')) throw Object.assign(new Error('No tenés permiso para esto.'), { code: 403 });
    if (method === 'emitInvoice') return emitInvoice(args[0], user.name || 'staff');
    const { from, to } = args[0]; if (!mpCfg.token) return { configured: false, ...E.mpReconcile({ from, to, mp: [] }) };
    return { configured: true, ...E.mpReconcile({ from, to, mp: await mpSearch(from, to) }) }; }
  if (method === 'gcalMine') return gcalO.status(user.id);
  if (method === 'gcalConnectUrl') return { url: gcalO.authUrl(user.id) };
  if (method === 'gcalDisconnect') return gcalO.disconnect(user.id);
  if (admin) {
    if (method === 'gcalOAuthStatus') return { configured: gcalO.ready(), redirect: gcalO.redirect(), users: gcalO.listAll(), colors: E.db.all('SELECT id, name FROM professionals WHERE active=1 ORDER BY id').map(p => ({ id: p.id, name: p.name, color: gcalO.proColor(p.id) })) };
    if (method === 'saveGcalColor') { const { proId, color } = args[0] || {}; if (!/^(1[01]?|[2-9])$/.test(String(color))) throw new Error('Color inválido'); const c = { ...(E.settings().gcal_colors || {}) }; c[Number(proId)] = String(color); E.setSetting('gcal_colors', c); return { ok: true }; }
    if (method === 'saveGcalOAuth') { const { clientId, clientSecret, remove } = args[0] || {}; const s = readSecrets();
      if (remove) { delete s.gcal_client_id; delete s.gcal_client_secret; gcalOCfg.clientId = ''; gcalOCfg.clientSecret = ''; writeSecrets(s); return { configured: false }; }
      const id = String(clientId || '').trim(), sec = String(clientSecret || '').trim();
      if (id) { if (!/\.apps\.googleusercontent\.com$/.test(id)) throw new Error('El ID de cliente termina en .apps.googleusercontent.com. Copialo completo.'); s.gcal_client_id = id; gcalOCfg.clientId = id; }
      if (sec) { s.gcal_client_secret = sec; gcalOCfg.clientSecret = sec; }
      if (!gcalOCfg.clientId || !gcalOCfg.clientSecret) throw new Error('Faltan el ID de cliente o el secreto.');
      writeSecrets(s); return { configured: true }; }
    if (method === 'importLegacy') return importLegacy(E, args[0].files, { wipe: !!args[0].wipe });
    if (method === 'status') return status();
    // ---- WhatsApp por YCloud (coexistencia con la app del celular del local) ----
    if (method === 'waStatus') { const s = readSecrets(); const st = E.settings();
      return { provider: wa.provider, connected: waReady(wa), number: s.wa_number_info || null, live: !!st.wa_live, test_mode: !!st.wa_test_mode, test_numbers: st.wa_test_numbers || '',
        echo_pause_min: st.wa_echo_pause_min, webhook: (st.public_url || '') + '/webhook', ai: !!ai, ai_enabled: !!st.ai_enabled, fromEnv: !!env.WA_TOKEN }; }
    if (method === 'waConnect' && (args[0]?.provider || 'kapso') === 'kapso') {
      const apiKey = String(args[0]?.apiKey || '').trim(); if (apiKey.length < 20) throw new Error('Pegá la API key de Kapso completa (Kapso → Settings → API keys).');
      const nums = await kpPhoneNumbers({ apiKey }).catch(e => { throw new Error('Kapso no aceptó esa API key: ' + e.message); });
      if (!nums.length) throw new Error('Ese proyecto de Kapso todavía no tiene el número conectado.');
      const n = pickNumber(nums, x => x.display_phone_number_normalized || x.display_phone_number);
      const phoneNumberId = String(n.phone_number_id || n.id || ''); if (!phoneNumberId) throw new Error('Kapso no devolvió el ID del número.');
      const url = (E.settings().public_url || '') + '/webhook'; if (!/^https:\/\//.test(url)) throw new Error('Falta la dirección pública del panel (https).');
      const tmp = { provider: 'kapso', apiKey, phoneNumberId };
      // Kapso permite un solo aviso "meta" por número: si ya existe, se reusa (o se le pone nuestra dirección y un secreto nuevo)
      const hooks = await kpWebhooks(tmp).catch(() => []); const ex = hooks.find(h => h.kind === 'meta');
      let secret = ex && ex.url === url ? ex.secret_key || null : null;
      if (!secret) { secret = crypto.randomBytes(32).toString('hex');
        await (ex ? kpUpdateWebhook(tmp, ex.id, url, secret) : kpCreateWebhook(tmp, url, secret)).catch(e => { throw new Error('No se pudo configurar el aviso de mensajes en Kapso: ' + e.message); }); }
      // Segundo aviso (formato Kapso) sólo para leer los audios ya transcriptos
      const audioUrl = url + '/kapso'; const exA = hooks.find(h => h.kind !== 'meta' && h.url === audioUrl);
      let audioSecret = exA?.secret_key || null;
      if (!audioSecret) { audioSecret = crypto.randomBytes(32).toString('hex');
        await (exA ? kpUpdateWebhook(tmp, exA.id, audioUrl, audioSecret) : kpCreateKapsoWebhook(tmp, audioUrl, audioSecret)).catch(e => { console.error('[kapso audio]', e.message); audioSecret = null; }); }
      const s = readSecrets(); for (const k of Object.keys(s)) if (k.startsWith('wa_')) delete s[k];
      if (audioSecret) s.wa_audio_secret = audioSecret;
      Object.assign(s, { wa_provider: 'kapso', wa_api_key: apiKey, wa_phone_id: phoneNumberId, wa_from: '+' + String(n.display_phone_number_normalized || n.display_phone_number || '').replace(/\D/g, ''),
        wa_waba: n.business_account_id || '', wa_webhook_secret: secret, wa_number_info: kpInfo(n) });
      writeSecrets(s); applyWaSecrets(s); tplCache = { at: 0, ok: null }; E.setSetting('wa_live', true); E.setSetting('wa_test_mode', true);
      return { ok: true, number: s.wa_number_info };
    }
    if (method === 'waConnect') {
      const apiKey = String(args[0]?.apiKey || '').trim(); if (apiKey.length < 20) throw new Error('Pegá la API key de YCloud completa (Developers → API Keys).');
      const tmp = { provider: 'ycloud', apiKey };
      const nums = await ycPhoneNumbers(tmp).catch(e => { throw new Error('YCloud no aceptó esa API key: ' + e.message); });
      if (!nums.length) throw new Error('Esa cuenta de YCloud todavía no tiene un número de WhatsApp conectado. Primero conectá el número del local (paso del QR).');
      const want = String(E.settings().studio_wa || '').replace(/\D/g, '').slice(-8);
      const n = nums.find(x => String(x.phoneNumber || '').replace(/\D/g, '').endsWith(want)) || nums[0];
      const url = (E.settings().public_url || '') + '/webhook'; if (!/^https:\/\//.test(url)) throw new Error('Falta la dirección pública del panel (https).');
      let secret = null; const hooks = await ycWebhooks(tmp).catch(() => []); const ex = hooks.find(h => h.url === url);
      if (ex) { secret = ex.secret || null; if (!secret) { const r = await fetch(`https://api.ycloud.com/v2/webhookEndpoints/${encodeURIComponent(ex.id)}`, { headers: { 'X-API-Key': apiKey } }); secret = (await r.json().catch(() => ({}))).secret || null; } }
      if (!secret) { const h = await ycCreateWebhook(tmp, url); secret = h.secret; }
      if (!secret) throw new Error('YCloud no devolvió el secreto del aviso de mensajes. Probá de nuevo.');
      const s = readSecrets(); Object.assign(s, { wa_provider: 'ycloud', wa_api_key: apiKey, wa_from: '+' + String(n.phoneNumber).replace(/\D/g, ''), wa_waba: n.wabaId || '', wa_webhook_secret: secret,
        wa_number_info: { phone: n.phoneNumber, name: n.verifiedName || n.displayName || '', quality: n.qualityRating || '', status: n.status || '', coexistence: n.isOnBizApp ?? n.coexistence ?? null } });
      writeSecrets(s); applyWaSecrets(s); E.setSetting('wa_live', true); E.setSetting('wa_test_mode', true);
      return { ok: true, number: s.wa_number_info };
    }
    if (method === 'waAudioSetup') { if (wa.provider !== 'kapso' || !waReady(wa)) throw new Error('Primero conectá Kapso.');
      const audioUrl = (E.settings().public_url || '') + '/webhook/kapso'; const hooks = await kpWebhooks(wa); const exA = hooks.find(h => h.kind !== 'meta' && h.url === audioUrl);
      const secret = crypto.randomBytes(32).toString('hex');
      await (exA ? kpUpdateWebhook(wa, exA.id, audioUrl, secret) : kpCreateKapsoWebhook(wa, audioUrl, secret));
      const s = readSecrets(); s.wa_audio_secret = secret; writeSecrets(s);
      return { ok: true, hooks: (await kpWebhooks(wa)).map(h => ({ kind: h.kind, url: h.url, events: h.events, active: h.active })) }; }
    if (method === 'waRefresh' && wa.provider === 'kapso') {
      const s = readSecrets(); const nums = await kpPhoneNumbers(wa); if (!nums.length) return { ok: false, reason: 'Kapso no muestra el número.' };
      const n = nums.find(x => String(x.phone_number_id || x.id) === wa.phoneNumberId) || pickNumber(nums, x => x.display_phone_number_normalized || x.display_phone_number);
      Object.assign(s, { wa_phone_id: String(n.phone_number_id || n.id), wa_waba: n.business_account_id || s.wa_waba || '', wa_number_info: kpInfo(n) });
      writeSecrets(s); applyWaSecrets(s); tplCache = { at: 0, ok: null };
      return { ok: true, waba: s.wa_waba, number: s.wa_number_info };
    }
    if (method === 'waRefresh') {
      const s = readSecrets(); if (!s.wa_api_key) throw new Error('Falta la API key de YCloud.');
      const tmp = { provider: 'ycloud', apiKey: s.wa_api_key };
      const nums = await ycPhoneNumbers(tmp); if (!nums.length) return { ok: false, reason: 'YCloud todavía no muestra el número (puede tardar unos minutos).' };
      const want = String(E.settings().studio_wa || '').replace(/\D/g, '').slice(-8);
      const n = nums.find(x => String(x.phoneNumber || '').replace(/\D/g, '').endsWith(want)) || nums[0];
      Object.assign(s, { wa_from: '+' + String(n.phoneNumber).replace(/\D/g, ''), wa_waba: n.wabaId || '',
        wa_number_info: { phone: n.phoneNumber, name: n.verifiedName || n.displayName || '', quality: n.qualityRating || '', status: n.status || '', coexistence: n.isOnBizApp ?? n.coexistence ?? null } });
      writeSecrets(s); applyWaSecrets(s); try { tplCache.at = 0; } catch (e) {}
      return { ok: true, waba: n.wabaId, number: s.wa_number_info, all: nums.map(x => ({ p: x.phoneNumber, w: x.wabaId, st: x.status })) };
    }
    if (method === 'waDisconnect') { const s = readSecrets(); for (const k of Object.keys(s)) if (k.startsWith('wa_')) delete s[k]; writeSecrets(s);
      Object.assign(wa, waConfig()); E.setSetting('wa_live', false); return { ok: true }; }
    if (method === 'waTemplates') {
      if (!hasTemplateApi(wa) || !waReady(wa)) return { connected: false, items: Object.keys(TEMPLATES).map(name => ({ name, status: 'sin enviar' })) };
      const have = await listTemplates(wa); const by = {}; for (const t of have) if (t.language === wa.templateLang || !by[t.name]) by[t.name] = t;
      return { connected: true, items: Object.entries(TEMPLATES).map(([name, t]) => ({ name, category: t.category.split(' ')[0], status: by[name]?.status || 'sin enviar', reason: by[name]?.reason || by[name]?.rejectedReason || '' })) };
    }
    if (method === 'waSubmitTemplates') {
      if (!hasTemplateApi(wa) || !waReady(wa)) throw new Error('Primero conectá WhatsApp.');
      const have = new Set((await listTemplates(wa)).filter(t => t.language === wa.templateLang).map(t => t.name)); const out = [];
      for (const [name, t] of Object.entries(TEMPLATES)) {
        if (have.has(name)) { out.push({ name, status: 'ya enviada' }); continue; }
        const n = (t.body.match(/\{\{\d+\}\}/g) || []).length;
        try { await createTemplate(wa, { name, language: wa.templateLang, category: t.category.split(' ')[0],
            components: [{ type: 'BODY', text: t.body, ...(n ? { example: { body_text: [TEMPLATE_EXAMPLES(name, n)] } } : {}) }] });
          out.push({ name, status: 'enviada a revisión' }); } catch (e) { out.push({ name, status: 'error', reason: e.message }); }
      }
      return out;
    }
    if (method === 'mpCredStatus') { const s = readSecrets(); return { configured: !!mpCfg.token, fromEnv: !!env.MP_ACCESS_TOKEN, account: s.mp_account || null, test: /^TEST-/.test(mpCfg.token), webhook: (E.settings().public_url || '') + '/webhook/mercadopago', secret: !!mpCfg.secret }; }
    if (method === 'saveMpCredentials') {
      const { token, secret, remove } = args[0] || {}; const s = readSecrets();
      if (remove) { delete s.mp_token; delete s.mp_secret; delete s.mp_account; writeSecrets(s); mpCfg.token = env.MP_ACCESS_TOKEN || ''; mpCfg.secret = env.MP_WEBHOOK_SECRET || ''; E.setSetting('mp_live', !!mpCfg.token); if (!mpCfg.token) E.setSetting('mp_enabled', false); return { configured: !!mpCfg.token }; }
      const t = String(token || '').trim();
      if (t) {
        if (!/^(APP_USR|TEST)-[\w-]{20,}$/.test(t)) throw new Error('Eso no parece un Access Token de Mercado Pago. Tiene que empezar con APP_USR- (o TEST- para pruebas).');
        const r = await fetch('https://api.mercadopago.com/users/me', { headers: { Authorization: 'Bearer ' + t } }); const me = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error('Mercado Pago no aceptó ese Access Token. Copialo de nuevo, completo.');
        s.mp_token = t; s.mp_account = [me.nickname, me.email].filter(Boolean).join(' · ') || String(me.id || ''); mpCfg.token = t;
      }
      if (secret !== undefined && String(secret).trim()) { s.mp_secret = String(secret).trim(); mpCfg.secret = s.mp_secret; }
      if (!mpCfg.token) throw new Error('Pegá el Access Token.');
      writeSecrets(s); E.setSetting('mp_live', true); E.setSetting('mp_enabled', true);
      return { configured: true, account: s.mp_account || null, test: /^TEST-/.test(mpCfg.token) };
    }
    if (method === 'saveAiKey') {
      const { key, remove } = args[0] || {}; const s = readSecrets();
      if (remove) { delete s.ai_key; writeSecrets(s); setAi(env.AI_API_KEY || env.ANTHROPIC_API_KEY || ''); return { configured: !!ai }; }
      const k = String(key || '').trim(); if (!/^sk-ant-[\w-]{20,}$/.test(k)) throw new Error('Eso no parece una clave de Anthropic. Empieza con sk-ant-.');
      const r = await fetch('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01' } });
      if (r.status === 401 || r.status === 403) throw new Error('Anthropic no aceptó esa clave. Copiala de nuevo, completa.');
      s.ai_key = k; writeSecrets(s); setAi(k); E.setSetting('ai_enabled', true); return { configured: true };
    }
    if (method === 'emailCredStatus') {
      let domains = null; if (emailCfg.key) { try { const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + emailCfg.key } }); if (r.ok) domains = ((await r.json()).data || []).map(d => ({ name: d.name, status: d.status })); } catch {} }
      return { configured: !!(emailCfg.key && emailCfg.from), from: emailCfg.from || null, fromEnv: !!env.EMAIL_API_KEY, domains }; }
    if (method === 'saveEmailCredentials') {
      const { key, from, remove } = args[0] || {}; const s = readSecrets();
      if (remove) { delete s.email_key; delete s.email_from; writeSecrets(s); emailCfg.key = env.EMAIL_API_KEY || ''; emailCfg.from = env.EMAIL_FROM || ''; E.setSetting('email_live', !!(emailCfg.key && emailCfg.from)); return { configured: false }; }
      const k = String(key || '').trim(), f = String(from || '').trim();
      if (k) { if (!/^re_[\w]{10,}$/.test(k)) throw new Error('Eso no parece una API key de Resend. Empieza con re_.');
        const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + k } });
        if (r.status === 401 || r.status === 403) { const t = await r.text(); if (!/restricted/i.test(t)) throw new Error('Resend no aceptó esa API key. Copiala de nuevo, completa.'); }
        s.email_key = k; emailCfg.key = k; }
      if (f) { if (!/@/.test(f)) throw new Error('El remitente tiene que ser un mail, por ejemplo turnos@eveilestudio.ar'); s.email_from = f; emailCfg.from = f; }
      if (!emailCfg.key || !emailCfg.from) throw new Error('Falta la API key o el remitente.');
      writeSecrets(s); E.setSetting('email_live', true); return { configured: true, from: emailCfg.from };
    }
    if (method === 'emailTest') {
      const to = String((args[0] || {}).to || E.settings().admin_email || '').trim(); if (!/@/.test(to)) throw new Error('Poné un mail para la prueba.');
      if (!emailCfg.key) throw new Error('Primero conectá el mail.');
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + emailCfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: emailCfg.from, to: [to], subject: 'Prueba · Éveil Estudio', text: '¡Funciona! Así les van a llegar los mails a las clientas.', html: E.emailHtml({ subject: 'Prueba', text: 'Hola.\nAsí les van a llegar los mails a las clientas.\nEl recordatorio, la confirmación y los cambios de turno salen con este diseño.\nVer la web de reservas: ' + (E.settings().public_url || '') + '/reservar' }) }) });
      if (!r.ok) throw new Error('No salió: ' + (await r.text()).slice(0, 200)); return { ok: true, to };
    }
    if (method === 'simInbound') { const r = await lia.handleInbound(args[0], args[1], null, null, args[2] || null); setImmediate(syncCalendars); return { reply: r.reply, paused: !!r.paused, engine: r.engine }; }
    if (method === 'runScenarios') return runScenarios(clock => createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => clock.v }).init());
    if (method === 'saveSettings') {
      const s = { ...args[0] };
      if (s.wa_live && !waReady(wa)) throw new Error('WhatsApp todavía no está conectado (Configuración → Asistente y WhatsApp → Conectar Kapso)');
      if (s.ai_enabled && !ai) throw new Error('Primero cargá la clave de la IA (Configuración → Asistente y WhatsApp → IA).');
      if (s.mp_enabled && !mpCfg.token) throw new Error('Falta MP_ACCESS_TOKEN (credencial de Mercado Pago) en el servidor');
      delete s.sim_now; delete s.email_live; delete s.mp_live; return E.saveSettings(s);
    }
  } else if (method === 'saveSettings') { // ajustes puntuales para quien tenga el permiso
    const allowed = { novedad: 'ajustes.novedad', novedad_active: 'ajustes.novedad', terms_text: 'ajustes.terminos', terms_active: 'ajustes.terminos', terms_button: 'ajustes.terminos', final_text: 'ajustes.texto_final', estados: 'ajustes.estados' };
    const s = {}; for (const [k, v] of Object.entries(args[0] || {})) { if (!allowed[k] || !can(allowed[k])) throw Object.assign(new Error('No tenés permiso para esto.'), { code: 403 }); s[k] = v; }
    return E.saveSettings(s);
  }
  // quién hizo cada cosa queda registrado con su nombre
  const by = user.name || 'staff';
  const withBy = new Set(['bookMulti', 'bookRepeat', 'editAppt', 'cancelAppt', 'restoreAppt', 'addCobro', 'deletePayment', 'acceptReceipt', 'rejectReceipt', 'addItemPrice', 'createOrder', 'payOrder', 'openCash', 'closeCash', 'cashManual', 'addNote', 'addFollowup', 'bankChecked', 'activateGift', 'redeemGift', 'supplyMove', 'payPro', 'undoPayout', 'addAdvance', 'resolveComplaint', 'savePrefs', 'addResultPhoto', 'proDelay']);
  if (withBy.has(method) && args[0] && typeof args[0] === 'object') args = [{ ...args[0], by: ['bookMulti', 'bookRepeat'].includes(method) ? 'staff:' + by : by }, ...args.slice(1)];
  if (method === 'setStatus') args = [args[0], args[1], args[2] ?? null, by];
  if (method === 'manualReminder') args = [args[0], by];
  if (method === 'saveExpense' || method === 'saveBroadcast') args = [args[0], by];
  const out = callAs(E, user, method, args);
  setImmediate(syncCalendars);
  return out;
}

// ---- web pública de reservas (sin sesión) ----
const PUB = new Set(['publicRepeat', 'publicMpLink', 'publicMpCheck', 'publicGiftcards', 'publicGiftBuy', 'publicGift', 'publicGiftReceipt', 'publicGiftMpLink', 'publicInfo', 'publicPros', 'publicDays', 'publicTimes', 'publicBook', 'publicAppt', 'publicMyAppts', 'publicCancel', 'publicReschedule', 'publicReceipt', 'confirmAttendance']);
const pubHits = new Map();
function pubLimit(ip, method) {
  const k = ip + (['publicBook', 'publicRepeat', 'publicMyAppts', 'publicReceipt', 'publicGiftBuy', 'publicGiftReceipt'].includes(method) ? ':w' : ''), max = k.endsWith(':w') ? 20 : 300, now = Date.now();
  const t = pubHits.get(k) || { n: 0, at: now }; if (now - t.at > 3600_000) { t.n = 0; t.at = now; } t.n++; pubHits.set(k, t); return t.n <= max;
}

const read = req => new Promise((res, rej) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => res(Buffer.concat(ch))); req.on('error', rej); });
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return send(res, 200, fs.readFileSync(path.join(DIR, 'public', 'index.html')), 'text/html; charset=utf-8');
    if (url.pathname === '/health') return send(res, 200, { ok: true });
    if (req.method === 'GET' && url.pathname.startsWith('/media/')) { // imágenes de comunicados para WhatsApp (link firmado)
      const id = Number(url.pathname.slice(7)); const f = E.getFile(id);
      if (!f || f.kind !== 'broadcast' || url.searchParams.get('k') !== mediaSig(id)) return send(res, 404, 'no', 'text/plain');
      const m = /^data:([^;]+);base64,(.*)$/.exec(f.data); res.writeHead(200, { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=86400' }); return res.end(Buffer.from(m[2], 'base64'));
    }
    if (req.method === 'GET' && (url.pathname === '/privacidad' || url.pathname === '/terminos')) {
      const priv = url.pathname === '/privacidad';
      const body = priv ? `<h1>Política de privacidad</h1><p>Éveil Estudio (Av. Dorrego 1711, Palermo Hollywood, Buenos Aires) usa los datos que nos das al reservar —nombre, WhatsApp, mail y fecha de nacimiento— sólo para gestionar tus turnos: confirmarlos, recordártelos y avisarte si hay cambios. No vendemos ni compartimos tus datos con terceros, salvo los servicios que usamos para funcionar (envío de mails, cobro de señas por Mercado Pago y mensajes de WhatsApp).</p>
<p><b>Google Calendar.</b> Si alguien del equipo conecta su Google Calendar al panel, la app crea en su cuenta un calendario llamado "Éveil · Turnos" y sólo escribe ahí los turnos que le corresponden. No lee, modifica ni borra ningún otro calendario ni evento. El uso de la información recibida de las API de Google cumple la Política de datos de usuario de los servicios de API de Google, incluidos los requisitos de uso limitado. Se puede desconectar en cualquier momento desde el panel, y el calendario se borra.</p>
<p>Podés pedir ver, corregir o borrar tus datos escribiéndonos a eviaestudio@gmail.com o por WhatsApp.</p>`
        : `<h1>Condiciones de uso</h1><p>Al reservar un turno en Éveil Estudio aceptás que la reserva queda confirmada al abonar la seña indicada. Si avisás con al menos 24 horas de anticipación, podés reprogramar o te devolvemos la seña. Las cancelaciones con menos anticipación o las ausencias pueden perder la seña.</p>
<p>El panel de gestión es de uso interno del equipo de Éveil Estudio. La conexión con Google Calendar es opcional y se puede desconectar en cualquier momento.</p><p>Consultas: eviaestudio@gmail.com.</p>`;
      return send(res, 200, `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${priv ? 'Privacidad' : 'Condiciones'} · Éveil Estudio</title></head><body style="margin:0;background:#F5F0EA;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#2E3440;line-height:1.6"><main style="max-width:680px;margin:0 auto;padding:40px 20px"><div style="font-family:Georgia,serif;letter-spacing:8px;font-size:22px;margin-bottom:20px">ÉVEIL</div>${body}<p style="font-size:13px;color:#8A8578;margin-top:30px">Última actualización: noviembre 2026 · <a href="/reservar" style="color:#6B6B3B">Reservar un turno</a></p></main></body></html>`, 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && (url.pathname === '/reservar' || url.pathname === '/mis-turnos' || url.pathname.startsWith('/c/') || url.pathname.startsWith('/turno/') || url.pathname.startsWith('/regalo/') || url.pathname === '/gift-card')) return send(res, 200, fs.readFileSync(path.join(DIR, 'public', 'reservar.html')), 'text/html; charset=utf-8');
    if (req.method === 'POST' && url.pathname.startsWith('/api/pub/')) {
      const method = url.pathname.slice(9); if (!PUB.has(method)) return send(res, 404, { error: 'no encontrado' });
      if (!pubLimit(req.socket.remoteAddress, method)) return send(res, 429, { error: 'Demasiados pedidos. Probá en un rato.' });
      const body = await read(req); if (body.length > 8_000_000) return send(res, 413, { error: 'Archivo muy grande' });
      const { args } = JSON.parse(body.toString() || '{}');
      try { if (method === 'publicReceipt' || method === 'publicGiftReceipt') setTimeout(() => autoVerifyReceipt(method === 'publicReceipt' ? 'turno' : 'gift', args[0]?.token), 50);
        const out = method === 'publicMpLink' ? await mpLink(args[0]) : method === 'publicGiftMpLink' ? await mpGiftLink(args[0]) : method === 'publicMpCheck' ? await mpCheck(args[0]) : E[method](...(args || [])); setImmediate(syncCalendars); return send(res, 200, { result: out }); } catch (e) { return send(res, 400, { error: e.message }); }
    }
    // Verificación del webhook (Meta llama con GET al configurarlo)
    if (req.method === 'GET' && url.pathname === '/webhook') {
      if (url.searchParams.get('hub.mode') === 'subscribe' && wa.verifyToken && url.searchParams.get('hub.verify_token') === wa.verifyToken) return send(res, 200, url.searchParams.get('hub.challenge'), 'text/plain');
      return send(res, 403, 'forbidden', 'text/plain');
    }
    if (req.method === 'POST' && url.pathname === '/webhook') {
      const raw = await read(req);
      if (!wa.enabled) return send(res, 200, { ignored: 'WhatsApp deshabilitado' });
      const okSig = wa.provider === 'kapso' ? verifyKapso(wa, raw, req.headers['x-webhook-signature']) : wa.provider === 'ycloud' ? verifyYCloud(wa, raw, req.headers['ycloud-signature']) : verifySignature(wa, raw, req.headers['x-hub-signature-256']);
      if (!okSig) return send(res, 401, { error: 'firma inválida' });
      send(res, 200, { ok: true }); // responder rápido; se procesa después
      const body = JSON.parse(raw);
      for (const m of parseEchoes(body)) { try { E.recordEcho(m.to, m.text, m.waId); } catch (e) { console.error('[eco]', e.message); } }
      const audioIds = wa.provider === 'kapso' && readSecrets().wa_audio_secret ? new Set(isAudioMeta(body)) : new Set();
      for (const m of parseWebhook(body)) {
        // Audio: esperamos la transcripción de Kapso (aviso aparte). Si en 90 s no llega, sigue como antes (pide que lo escriba).
        if (audioIds.has(m.waId)) { setTimeout(() => { (E.waTestAllowed(m.from) ? lia.handleInbound(m.from, m.text, m.profile, m.waId, null) : Promise.resolve(E.recordInbound(m.from, m.text, m.profile, m.waId))).catch(e => console.error('[audio]', e)); }, 90_000); continue; }
        let media = null; if (m.mediaId) media = await downloadMedia(wa, m.mediaId, m.mediaLink).catch(e => { console.error('[media]', e.message); return null; });
        if (!E.waTestAllowed(m.from)) { E.recordInbound(m.from, m.text, m.profile, m.waId); continue; } // modo prueba: Alba sólo le contesta a los números de prueba
        await lia.handleInbound(m.from, m.text, m.profile, m.waId, media).catch(e => console.error('[webhook]', e));
      }
      syncCalendars();
      return;
    }
    // Kapso: audios transcriptos (formato propio de Kapso, firmado con su secreto)
    if (req.method === 'POST' && url.pathname === '/webhook/kapso') {
      const raw = await read(req); const sec = readSecrets().wa_audio_secret;
      if (!wa.enabled || wa.provider !== 'kapso' || !sec) return send(res, 200, { ignored: true });
      if (!verifyKapso({ webhookSecret: sec }, raw, req.headers['x-webhook-signature'])) return send(res, 401, { error: 'firma inválida' });
      send(res, 200, { ok: true });
      let body; try { body = JSON.parse(raw); } catch { return; }
      for (const m of parseKapsoTranscripts(body)) {
        const text = '🎤 ' + m.text;
        if (!E.waTestAllowed(m.from)) { E.recordInbound(m.from, text, m.profile, m.waId); continue; }
        await lia.handleInbound(m.from, text, m.profile, m.waId, null).catch(e => console.error('[audio]', e));
      }
      syncCalendars(); return;
    }
    // Aviso de pago de Mercado Pago: se valida la firma (si hay secreto) y SIEMPRE se consulta el pago a la API antes de acreditar
    if (req.method === 'POST' && url.pathname === '/webhook/mercadopago') {
      const raw = await read(req); send(res, 200, { ok: true });
      try {
        const b = JSON.parse(raw.toString() || '{}'); const pid = b?.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id');
        if (!pid || !mpCfg.token || !(b.type === 'payment' || url.searchParams.get('type') === 'payment' || /payment/.test(b.action || ''))) return;
        if (mpCfg.secret) { const sig = Object.fromEntries(String(req.headers['x-signature'] || '').split(',').map(x => x.trim().split('=')));
          const man = `id:${String(pid).toLowerCase()};request-id:${req.headers['x-request-id'] || ''};ts:${sig.ts};`;
          if (crypto.createHmac('sha256', mpCfg.secret).update(man).digest('hex') !== sig.v1) { console.warn('[mp] firma inválida'); return; } }
        E.mpApplyPayment(await mpApi('/v1/payments/' + encodeURIComponent(pid))); syncCalendars();
      } catch (e) { console.error('[mp]', e.message); }
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const ip = req.socket.remoteAddress; const t = loginTries.get(ip) || { n: 0, at: Date.now() };
      if (Date.now() - t.at > 15 * 60_000) { t.n = 0; t.at = Date.now(); }
      if (t.n >= 10) return send(res, 429, { error: 'Demasiados intentos. Probá en 15 minutos.' });
      const { login, pin, password } = JSON.parse((await read(req)).toString() || '{}');
      const u = E.userByLogin(String(login || ''));
      if (!u || !checkPin(password ?? pin, u.pin_hash)) { t.n++; loginTries.set(ip, t); return send(res, 401, { error: 'Usuario o contraseña incorrectos' }); }
      const token = crypto.randomBytes(32).toString('hex'); E.createSession(token, u.id);
      return send(res, 200, { token, me: userInfo(E, u) });
    }
    if (req.method === 'GET' && url.pathname === '/oauth/google') {
      const page = (t, ok) => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google Calendar · Éveil</title></head><body style="margin:0;background:#F5F0EA;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#2E3440"><div style="max-width:420px;margin:15vh auto;background:#fff;border-radius:14px;padding:28px;text-align:center;border-top:3px solid #C4A27A"><div style="font-family:Georgia,serif;letter-spacing:8px;font-size:22px">ÉVEIL</div><p style="font-size:${ok ? 20 : 16}px;margin:18px 0">${t}</p><a href="/" style="display:inline-block;background:#6B6B3B;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px">Volver al panel</a></div></body></html>`;
      try { const r = await gcalO.callback(Object.fromEntries(url.searchParams)); setImmediate(() => gcalO.syncAll().catch(() => {}));
        return send(res, 200, page(`¡Listo${r.name ? ', ' + String(r.name).replace(/[<>&]/g, '') : ''}! 📅<br><span style="font-size:15px">En unos minutos vas a ver el calendario <b>Éveil · Turnos</b> en tu Google Calendar${r.email ? ' (' + String(r.email).replace(/[<>&]/g, '') + ')' : ''}.</span>`, true), 'text/html; charset=utf-8');
      } catch (e) { return send(res, 200, page('No se pudo conectar: ' + String(e.message).replace(/[<>&]/g, '')), 'text/html; charset=utf-8'); }
    }
    if (req.method === 'POST' && url.pathname === '/cron/run') {
      if (PANEL_KEY && req.headers['x-panel-key'] !== PANEL_KEY) return send(res, 401, { error: 'Clave incorrecta' });
      tick(); return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/rpc') {
      const user = whoIs(req); if (!user) return send(res, 401, { error: 'Iniciá sesión' });
      const { method, args } = JSON.parse((await read(req)).toString() || '{}');
      if (method === 'logout') { E.deleteSession((req.headers.authorization || '').replace(/^Bearer\s+/i, '')); return send(res, 200, { result: true }); }
      try { return send(res, 200, { result: await rpc(method, args || [], user) }); }
      catch (e) { return send(res, e.code === 403 ? 403 : 400, { error: e.message }); }
    }
    send(res, 404, { error: 'no encontrado' });
  } catch (e) { send(res, 400, { error: e.message }); }
}).listen(PORT, () => console.log(`Éveil corriendo en http://localhost:${PORT} · WhatsApp real: ${waReady(wa) ? 'configurado' : 'apagado'} · IA: ${ai ? 'configurada' : 'apagada (agente local)'} · Google Calendar: ${gcal ? 'activo (' + gcfg.email + ')' : 'apagado'}`));
