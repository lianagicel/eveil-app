// Integración directa con la API oficial de WhatsApp Cloud (Meta). Sin intermediarios.
import crypto from 'node:crypto';

export function waConfig(env = process.env) {
  return {
    enabled: env.WA_ENABLED === 'true',              // interruptor maestro: queda apagado hasta que Lia lo prenda
    token: env.WA_TOKEN || '',                       // token permanente de usuario del sistema (Business Manager)
    phoneNumberId: env.WA_PHONE_NUMBER_ID || '',
    appSecret: env.WA_APP_SECRET || '',              // para validar la firma X-Hub-Signature-256
    verifyToken: env.WA_VERIFY_TOKEN || '',          // el que se carga al configurar el webhook en Meta
    apiVersion: env.WA_API_VERSION || 'v21.0',
    templateLang: env.WA_TEMPLATE_LANG || 'es_AR',
  };
}
export const waReady = c => !!(c.enabled && c.token && c.phoneNumberId && c.appSecret && c.verifyToken);

export function verifySignature(cfg, rawBody, header) {
  if (!cfg.appSecret || !header) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', cfg.appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Extrae mensajes entrantes del payload del webhook
export function parseWebhook(body) {
  const out = [];
  for (const entry of body?.entry || []) for (const ch of entry.changes || []) {
    const v = ch.value || {}; const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile?.name]));
    for (const m of v.messages || []) {
      let text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
      const media = m.image || m.document || null;
      if (text == null) text = media ? (media.caption || '') : `[${m.type}]`;
      out.push({ from: m.from, text, waId: m.id, profile: names[m.from] || null, mediaId: media?.id || null });
    }
  }
  return out;
}

// Descarga una foto o PDF que mandó la clienta (para que la asistente lo lea)
export async function downloadMedia(cfg, mediaId) {
  const h = { Authorization: `Bearer ${cfg.token}` };
  const meta = await (await fetch(`https://graph.facebook.com/${cfg.apiVersion}/${mediaId}`, { headers: h })).json();
  if (!meta.url) throw new Error('sin url de media');
  const bin = Buffer.from(await (await fetch(meta.url, { headers: h })).arrayBuffer());
  if (bin.length > 5_000_000) throw new Error('archivo muy grande');
  return { mime: meta.mime_type, data: bin.toString('base64'), dataUrl: `data:${meta.mime_type};base64,${bin.toString('base64')}` };
}
export async function sendWhatsApp(cfg, to, msg) {
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;
  const body = { type: 'body', parameters: (msg.params || []).map(p => ({ type: 'text', text: String(p).replace(/\s*\n+\s*/g, ' ') })) };
  const payload = msg.template
    ? { messaging_product: 'whatsapp', to, type: 'template', template: { name: msg.template, language: { code: cfg.templateLang },
        components: msg.headerImage ? [{ type: 'header', parameters: [{ type: 'image', image: { link: msg.headerImage } }] }, body] : [body] } }
    : msg.image ? { messaging_product: 'whatsapp', to, type: 'image', image: { link: msg.image, caption: msg.caption || '' } }
    : { messaging_product: 'whatsapp', to, type: 'text', text: { body: msg.body } };
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${j.error?.message || 'error'}`);
  return j.messages?.[0]?.id;
}
