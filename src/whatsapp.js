// WhatsApp: API oficial de Meta (Cloud API) directa, o a través de YCloud (socio oficial de Meta).
// YCloud permite la "coexistencia": el mismo número sigue andando en la app WhatsApp Business del celular del local
// y Alba responde por la API. Lo que las chicas mandan desde el celular llega como "eco" y Alba se calla con esa clienta.
import crypto from 'node:crypto';

export const YC = 'https://api.ycloud.com/v2';
// Kapso: socio oficial de Meta. Los mensajes van por su "proxy" con el mismo formato de Meta (Cloud API)
// y los avisos de mensajes llegan con el formato crudo de Meta, firmados con nuestro secreto (X-Webhook-Signature).
export const KP = 'https://api.kapso.ai/meta/whatsapp/v24.0';
export const KPP = 'https://api.kapso.ai/platform/v1';
export function waConfig(env = process.env) {
  return {
    provider: env.WA_PROVIDER || 'meta',             // 'meta', 'ycloud' o 'kapso'
    enabled: env.WA_ENABLED === 'true',              // interruptor maestro: queda apagado hasta que Lia lo prenda
    // Meta directo
    token: env.WA_TOKEN || '', phoneNumberId: env.WA_PHONE_NUMBER_ID || '', appSecret: env.WA_APP_SECRET || '', verifyToken: env.WA_VERIFY_TOKEN || '',
    apiVersion: env.WA_API_VERSION || 'v21.0',
    // YCloud
    apiKey: env.WA_YC_API_KEY || '', from: env.WA_YC_FROM || '', wabaId: env.WA_YC_WABA || '', webhookSecret: env.WA_YC_WEBHOOK_SECRET || '',
    templateLang: env.WA_TEMPLATE_LANG || 'es_AR',
  };
}
export const waReady = c => c.provider === 'kapso' ? !!(c.enabled && c.apiKey && c.phoneNumberId && c.webhookSecret)
  : c.provider === 'ycloud' ? !!(c.enabled && c.apiKey && c.from && c.webhookSecret)
  : !!(c.enabled && c.token && c.phoneNumberId && c.appSecret && c.verifyToken);

// ---- firma de los avisos ----
export function verifySignature(cfg, rawBody, header) {
  if (!cfg.appSecret || !header) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', cfg.appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// YCloud-Signature: t=TIMESTAMP,s=HMAC_SHA256(secret, "TIMESTAMP.cuerpo") en hexadecimal. Se rechaza si tiene más de 10 minutos.
export function verifyYCloud(cfg, rawBody, header, nowSec = Math.floor(Date.now() / 1000)) {
  if (!cfg.webhookSecret || !header) return false;
  const p = Object.fromEntries(String(header).split(',').map(x => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
  if (!p.t || !p.s || Math.abs(nowSec - Number(p.t)) > 600) return false;
  const expected = crypto.createHmac('sha256', cfg.webhookSecret).update(Buffer.concat([Buffer.from(p.t + '.'), Buffer.from(rawBody)])).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(p.s);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Kapso: X-Webhook-Signature = HMAC-SHA256(secreto, cuerpo crudo) en hexadecimal, sin prefijo
export function verifyKapso(cfg, rawBody, header) {
  if (!cfg.webhookSecret || !header) return false;
  const expected = crypto.createHmac('sha256', cfg.webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header).replace(/^sha256=/, '').trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const digits = s => String(s || '').replace(/\D/g, '');
const textOf = m => {
  const media = m.image || m.document || m.audio || m.video || m.sticker || null;
  let text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
  if (text == null) text = (m.audio || m.voice || m.type === 'audio' || m.type === 'voice') ? '[audio]' : media ? (media.caption || '') : `[${m.type}]`;
  return { text, media };
};

// Formato propio de Kapso (v2): { message, conversation } o en lote { batch: true, data: [...] }
const kapsoItems = body => body?.batch && Array.isArray(body.data) ? body.data : body?.message?.kapso ? [body] : [];
// Mensajes entrantes de clientas (formato Meta, YCloud o Kapso)
export function parseWebhook(body) {
  const out = [];
  const kitems = kapsoItems(body);
  if (kitems.length) {
    for (const it of kitems) { const m = it.message || {}; const k = m.kapso || {};
      if (k.direction !== 'inbound') continue;
      const { text } = textOf(m); const media = m.image || m.document || null;
      out.push({ from: digits(m.from || it.conversation?.phone_number), text: k.content && text.startsWith('[') ? k.content : text, waId: m.id, profile: it.conversation?.contact_name || null,
        mediaId: media?.id || null, mediaLink: null, mediaMime: media?.mime_type || null }); }
    return out;
  }
  if (body?.type === 'whatsapp.inbound_message.received' && body.whatsappInboundMessage) {
    const m = body.whatsappInboundMessage; const { text, media } = textOf(m);
    out.push({ from: digits(m.from), text, waId: m.wamid || m.id, profile: m.customerProfile?.name || null,
      mediaId: (m.image || m.document) ? (m.image || m.document).id : null, mediaLink: (m.image || m.document)?.link || null, mediaMime: (m.image || m.document)?.mime_type || null });
    return out;
  }
  for (const entry of body?.entry || []) for (const ch of entry.changes || []) {
    const v = ch.value || {}; const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile?.name]));
    for (const m of v.messages || []) {
      const { text } = textOf(m); const media = m.image || m.document || null;
      out.push({ from: m.from, text, waId: m.id, profile: names[m.from] || null, mediaId: media?.id || null });
    }
  }
  return out;
}
// Coexistencia: lo que el equipo mandó desde la app del celular
export function parseEchoes(body) {
  const out = [];
  const kitems = kapsoItems(body);
  if (kitems.length) {
    for (const it of kitems) { const m = it.message || {}; if (m.kapso?.origin !== 'business_app' || m.kapso?.direction === 'inbound') continue;
      out.push({ to: digits(m.to || it.conversation?.phone_number), text: textOf(m).text, waId: m.id }); }
    return out;
  }
  if (body?.type === 'whatsapp.smb.message.echoes' && body.whatsappMessage) {
    const m = body.whatsappMessage; out.push({ to: digits(m.to), text: textOf(m).text, waId: m.wamid || m.id }); return out;
  }
  for (const entry of body?.entry || []) for (const ch of entry.changes || []) {
    if (ch.field !== 'smb_message_echoes') continue;
    for (const m of ch.value?.message_echoes || []) out.push({ to: digits(m.to), text: textOf(m).text, waId: m.id });
  }
  return out;
}

// Descarga una foto o PDF que mandó la clienta (para que la asistente lo lea)
export async function downloadMedia(cfg, mediaId, link = null) {
  let url, h, mime = null;
  if (cfg.provider === 'ycloud') {
    h = { 'X-API-Key': cfg.apiKey }; url = link || `${YC}/whatsapp/media/download/${mediaId}`;
  } else if (cfg.provider === 'kapso') {
    const r0 = await fetch(`${KP}/${encodeURIComponent(mediaId)}?phone_number_id=${encodeURIComponent(cfg.phoneNumberId)}`, { headers: { 'X-API-Key': cfg.apiKey } });
    const meta = await r0.json().catch(() => ({})); if (!r0.ok) throw new Error('media ' + r0.status);
    mime = meta.mime_type || null;
    if (meta.download_url) { url = meta.download_url; h = {}; } else if (meta.url) { url = meta.url; h = { 'X-API-Key': cfg.apiKey }; } else throw new Error('sin url de media');
  } else {
    h = { Authorization: `Bearer ${cfg.token}` };
    const meta = await (await fetch(`https://graph.facebook.com/${cfg.apiVersion}/${mediaId}`, { headers: h })).json();
    if (!meta.url) throw new Error('sin url de media'); url = meta.url; mime = meta.mime_type;
  }
  const r = await fetch(url, { headers: h }); if (!r.ok) throw new Error('media ' + r.status);
  mime = mime || (r.headers.get('content-type') || 'application/octet-stream').split(';')[0];
  const bin = Buffer.from(await r.arrayBuffer());
  if (bin.length > 5_000_000) throw new Error('archivo muy grande');
  return { mime, data: bin.toString('base64'), dataUrl: `data:${mime};base64,${bin.toString('base64')}` };
}

export function buildPayload(cfg, to, msg) {
  const body = { type: 'body', parameters: (msg.params || []).map(p => ({ type: 'text', text: String(p).replace(/\s*\n+\s*/g, ' ') })) };
  const core = msg.template
    ? { to, type: 'template', template: { name: msg.template, language: { code: cfg.templateLang },
        components: msg.headerImage ? [{ type: 'header', parameters: [{ type: 'image', image: { link: msg.headerImage } }] }, body] : [body] } }
    : msg.image ? { to, type: 'image', image: { link: msg.image, caption: msg.caption || '' } }
    : { to, type: 'text', text: { body: msg.body } };
  return cfg.provider === 'ycloud' ? { from: cfg.from, ...core, to: '+' + digits(to) } : { messaging_product: 'whatsapp', ...core, to: digits(to) };
}
export async function sendWhatsApp(cfg, to, msg) {
  const y = cfg.provider === 'ycloud', k = cfg.provider === 'kapso';
  const url = y ? `${YC}/whatsapp/messages/sendDirectly` : k ? `${KP}/${cfg.phoneNumberId}/messages` : `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;
  const r = await fetch(url, { method: 'POST', headers: { ...(y || k ? { 'X-API-Key': cfg.apiKey } : { Authorization: `Bearer ${cfg.token}` }), 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload(cfg, to, msg)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${j.error?.message || j.message || 'error'}`);
  if (y) { if (j.status === 'failed') throw new Error(`WhatsApp: ${j.whatsappApiError?.message || j.errorMessage || j.errorCode || 'falló'}`); return j.wamid || j.id; }
  return j.messages?.[0]?.id;
}

// ---- YCloud: alta del número, aviso de mensajes y plantillas ----
const yc = async (cfg, path, opt = {}) => {
  const r = await fetch(YC + path, { ...opt, headers: { 'X-API-Key': cfg.apiKey, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YCloud ${r.status}: ${j.error?.message || j.message || JSON.stringify(j).slice(0, 200)}`); return j;
};
export const ycPhoneNumbers = cfg => yc(cfg, '/whatsapp/phoneNumbers?limit=20').then(j => j.items || []);
export const ycWebhooks = cfg => yc(cfg, '/webhookEndpoints?limit=50').then(j => j.items || []);
export const ycCreateWebhook = (cfg, url) => yc(cfg, '/webhookEndpoints', { method: 'POST', body: JSON.stringify({ url, description: 'Éveil · Alba',
  enabledEvents: ['whatsapp.inbound_message.received', 'whatsapp.smb.message.echoes', 'whatsapp.message.updated', 'whatsapp.template.reviewed'] }) });
export const ycTemplates = cfg => yc(cfg, `/whatsapp/templates?limit=100&filter.wabaId=${encodeURIComponent(cfg.wabaId)}`).then(j => j.items || []);
export const ycCreateTemplate = (cfg, t) => yc(cfg, '/whatsapp/templates', { method: 'POST', body: JSON.stringify({ wabaId: cfg.wabaId, ...t }) });

// ---- Kapso: números del proyecto, aviso de mensajes y plantillas ----
const kp = async (cfg, url, opt = {}) => {
  const r = await fetch(url, { ...opt, headers: { 'X-API-Key': cfg.apiKey, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = j.error; throw new Error(`Kapso ${r.status}: ${typeof e === 'string' ? e : e?.message || j.message || JSON.stringify(j).slice(0, 200)}`); } return j;
};
export const kpPhoneNumbers = cfg => kp(cfg, `${KPP}/whatsapp/phone_numbers?per_page=50`).then(j => j.data || []);
export const kpWebhooks = cfg => kp(cfg, `${KPP}/whatsapp/phone_numbers/${encodeURIComponent(cfg.phoneNumberId)}/webhooks`).then(j => j.data || []);
// tipo "meta": Kapso reenvía el aviso tal cual lo manda Meta (incluye lo que el equipo responde desde el celular)
export const kpCreateWebhook = (cfg, url, secret) => kp(cfg, `${KPP}/whatsapp/phone_numbers/${encodeURIComponent(cfg.phoneNumberId)}/webhooks`, { method: 'POST',
  body: JSON.stringify({ whatsapp_webhook: { url, kind: 'meta', secret_key: secret, active: true } }) }).then(j => j.data || j);
export const kpUpdateWebhook = (cfg, id, url, secret) => kp(cfg, `${KPP}/whatsapp/phone_numbers/${encodeURIComponent(cfg.phoneNumberId)}/webhooks/${encodeURIComponent(id)}`, { method: 'PATCH',
  body: JSON.stringify({ whatsapp_webhook: { url, secret_key: secret, active: true } }) }).then(j => j.data || j);
export const kpTemplates = cfg => kp(cfg, `${KP}/${encodeURIComponent(cfg.wabaId)}/message_templates?limit=100`).then(j => (j.data || []).map(t => ({ ...t, reason: t.rejected_reason || '' })));
export const kpCreateTemplate = (cfg, t) => kp(cfg, `${KP}/${encodeURIComponent(cfg.wabaId)}/message_templates`, { method: 'POST', body: JSON.stringify(t) });
// Plantillas según el proveedor
export const listTemplates = cfg => cfg.provider === 'kapso' ? kpTemplates(cfg) : ycTemplates(cfg);
export const createTemplate = (cfg, t) => cfg.provider === 'kapso' ? kpCreateTemplate(cfg, t) : ycCreateTemplate(cfg, t);
export const hasTemplateApi = cfg => cfg.provider === 'ycloud' || cfg.provider === 'kapso';

// Audios: Kapso los transcribe y lo manda en su propio formato de aviso (message.kapso.transcript.text)
export function parseKapsoTranscripts(body) {
  const out = [];
  for (const it of kapsoItems(body)) { const m = it.message || {}; const k = m.kapso || {};
    if (k.direction !== 'inbound' || !(m.type === 'audio' || m.type === 'voice' || m.audio || m.voice)) continue;
    const t = (k.transcript?.text || m.transcript?.text || String(k.content || '').match(/Transcript:\s*([\s\S]+)/i)?.[1] || '').trim();
    if (t) out.push({ from: digits(m.from || it.conversation?.phone_number), text: t, waId: m.id, profile: it.conversation?.contact_name || null }); }
  return out;
}
export const isAudioMeta = body => { const ids = [];
  for (const entry of body?.entry || []) for (const ch of entry.changes || []) for (const m of ch.value?.messages || []) if (m.type === 'audio' || m.type === 'voice') ids.push(m.id);
  return ids; };
export const kpCreateKapsoWebhook = (cfg, url, secret) => kp(cfg, `${KPP}/whatsapp/phone_numbers/${encodeURIComponent(cfg.phoneNumberId)}/webhooks`, { method: 'POST',
  body: JSON.stringify({ whatsapp_webhook: { url, kind: 'kapso', events: ['whatsapp.message.received'], secret_key: secret, active: true, payload_version: 'v2' } }) }).then(j => j.data || j);
