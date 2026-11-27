// WhatsApp por YCloud (coexistencia): firma, formatos, eco del celular y modo prueba
import test from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs } from '../src/engine.js';
import { seed } from '../src/seed.js';
import { verifyYCloud, parseWebhook, parseEchoes, buildPayload, waReady } from '../src/whatsapp.js';

const cfg = { provider: 'ycloud', enabled: true, apiKey: 'k'.repeat(32), from: '+5491166152770', webhookSecret: 'whsec_test', templateLang: 'es_AR' };

test('firma de YCloud: válida, alterada y vieja', () => {
  const body = Buffer.from('{"id":"evt_1","type":"whatsapp.inbound_message.received"}'); const t = 1_800_000_000;
  const s = crypto.createHmac('sha256', cfg.webhookSecret).update(`${t}.${body}`).digest('hex');
  assert.ok(verifyYCloud(cfg, body, `t=${t},s=${s}`, t + 5));
  assert.ok(!verifyYCloud(cfg, Buffer.from(body.toString() + ' '), `t=${t},s=${s}`, t + 5), 'cuerpo alterado');
  assert.ok(!verifyYCloud(cfg, body, `t=${t},s=${s}`, t + 3600), 'aviso viejo (posible repetición)');
  assert.ok(!verifyYCloud({ ...cfg, webhookSecret: '' }, body, `t=${t},s=${s}`, t), 'sin secreto no se acepta nada');
  assert.ok(waReady(cfg)); assert.ok(!waReady({ ...cfg, webhookSecret: '' }));
});

test('formatos de YCloud: mensaje entrante, foto y eco del celular', () => {
  const inb = parseWebhook({ type: 'whatsapp.inbound_message.received', whatsappInboundMessage: { id: 'y1', wamid: 'wamid.A', from: '+5491155550001', to: '+5491166152770', customerProfile: { name: 'Ana' }, type: 'text', text: { body: 'Hola!' } } });
  assert.deepStrictEqual(inb[0], { from: '5491155550001', text: 'Hola!', waId: 'wamid.A', profile: 'Ana', mediaId: null, mediaLink: null, mediaMime: null });
  const img = parseWebhook({ type: 'whatsapp.inbound_message.received', whatsappInboundMessage: { wamid: 'wamid.B', from: '+5491155550001', type: 'image', image: { id: '99', link: 'https://api.ycloud.com/v2/whatsapp/media/download/99', caption: 'comprobante', mime_type: 'image/jpeg' } } });
  assert.strictEqual(img[0].text, 'comprobante'); assert.strictEqual(img[0].mediaId, '99'); assert.ok(img[0].mediaLink);
  const echo = parseEchoes({ type: 'whatsapp.smb.message.echoes', whatsappMessage: { wamid: 'wamid.C', from: '+5491166152770', to: '+5491155550001', type: 'text', text: { body: 'Te respondo yo 💛' } } });
  assert.deepStrictEqual(echo[0], { to: '5491155550001', text: 'Te respondo yo 💛', waId: 'wamid.C' });
  assert.strictEqual(parseWebhook({ type: 'whatsapp.smb.message.echoes', whatsappMessage: {} }).length, 0, 'un eco nunca se toma como mensaje de la clienta');
  // formato Meta (eco)
  const me = parseEchoes({ entry: [{ changes: [{ field: 'smb_message_echoes', value: { message_echoes: [{ id: 'wamid.D', to: '5491155550001', type: 'text', text: { body: 'ok' } }] } }] }] });
  assert.strictEqual(me[0].text, 'ok');
});

test('envío por YCloud: from del local, to con +, plantilla con parámetros', () => {
  const p = buildPayload(cfg, '5491155550001', { template: 'eveil_recordatorio', params: ['Ana', 'mañana\na las 15'] });
  assert.strictEqual(p.from, '+5491166152770'); assert.strictEqual(p.to, '+5491155550001'); assert.ok(!p.messaging_product);
  assert.strictEqual(p.template.language.code, 'es_AR'); assert.strictEqual(p.template.components[0].parameters[1].text, 'mañana a las 15', 'sin saltos de línea (Meta los rechaza)');
  const t = buildPayload(cfg, '5491155550001', { body: 'hola' }); assert.deepStrictEqual(t.text, { body: 'hola' });
});

test('cuando una chica responde desde el celular, Alba se calla y después vuelve sola', () => {
  let now = toAbs('2026-12-01', '10:00');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => now }).init(); seed(E, { demo: false });
  E.recordInbound('5491155550001', 'Hola, tienen turno mañana?', 'Ana', 'wamid.1');
  const r = E.recordEcho('5491155550001', 'Hola Ana! Sí, te paso horarios', 'wamid.2');
  const conv = E.getConv(r.conv); assert.strictEqual(conv.paused, 1); assert.strictEqual(conv.handoff_reason, 'Respondió el equipo desde el celular');
  assert.ok(E.recordEcho('5491155550001', 'Hola Ana! Sí, te paso horarios', 'wamid.2').duplicate, 'el mismo eco no se guarda dos veces');
  const msgs = E.db.all('SELECT direction, author FROM messages WHERE conversation_id=? ORDER BY id', [conv.id]);
  assert.deepStrictEqual(msgs.map(m => m.author), ['clienta', 'equipo (celular)']);
  now += 200; E.recordEcho('5491155550001', 'Te espero!', 'wamid.3'); // vuelve a escribir: se estira la pausa
  now = toAbs('2026-12-01', '10:00') + 361; E.runJobs(); assert.strictEqual(E.getConv(conv.id).paused, 1, 'todavía no pasaron 6 h desde el último mensaje del equipo');
  now += 400; E.runJobs(); assert.strictEqual(E.getConv(conv.id).paused, 0, 'Alba vuelve a responder');
  // si la derivaron por otra razón (ej. un reclamo), el eco no la reactiva
  E.handoff(conv.id, '⚠️ Reclamo: uña levantada'); E.recordEcho('5491155550001', 'Ana, ya te escribe Liana', 'wamid.4');
  now += 1000; E.runJobs(); assert.strictEqual(E.getConv(conv.id).paused, 1); assert.match(E.getConv(conv.id).handoff_reason, /Reclamo/);
});

test('modo prueba: sólo los números cargados', () => {
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  assert.strictEqual(E.settings().wa_test_mode, true, 'arranca en modo prueba');
  assert.ok(!E.waTestAllowed('5491155550001'), 'sin números de prueba no se le escribe a nadie');
  E.setSetting('wa_test_numbers', '11 5555-0001, 1166667777');
  assert.ok(E.waTestAllowed('5491155550001')); assert.ok(E.waTestAllowed('+54 9 11 6666-7777')); assert.ok(!E.waTestAllowed('5491144443333'));
  E.setSetting('wa_test_mode', false); assert.ok(E.waTestAllowed('5491144443333'));
});
