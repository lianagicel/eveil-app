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

test('Kapso: firma, envío con formato Meta y avisos (crudo de Meta y formato Kapso)', async () => {
  const { verifyKapso } = await import('../src/whatsapp.js');
  const k = { provider: 'kapso', enabled: true, apiKey: 'k'.repeat(32), phoneNumberId: '1427222407149338', wabaId: '2789702864759764', webhookSecret: 'sec', templateLang: 'es_AR' };
  assert.ok(waReady(k)); assert.ok(!waReady({ ...k, phoneNumberId: '' }));
  const body = Buffer.from('{"entry":[]}'); const sig = crypto.createHmac('sha256', 'sec').update(body).digest('hex');
  assert.ok(verifyKapso(k, body, sig)); assert.ok(verifyKapso(k, body, 'sha256=' + sig));
  assert.ok(!verifyKapso(k, Buffer.from('{"entry":[1]}'), sig)); assert.ok(!verifyKapso({ ...k, webhookSecret: '' }, body, sig)); assert.ok(!verifyKapso(k, body, undefined));
  const p = buildPayload(k, '+54 9 11 5555-0001', { template: 'eveil_recordatorio', params: ['Ana'] });
  assert.strictEqual(p.messaging_product, 'whatsapp'); assert.strictEqual(p.to, '5491155550001'); assert.ok(!p.from);
  // crudo de Meta
  const meta = parseWebhook({ entry: [{ changes: [{ field: 'messages', value: { contacts: [{ wa_id: '5491155550001', profile: { name: 'Ana' } }], messages: [{ id: 'wamid.M', from: '5491155550001', type: 'text', text: { body: 'hola' } }] } }] }] });
  assert.deepStrictEqual([meta[0].from, meta[0].text, meta[0].profile], ['5491155550001', 'hola', 'Ana']);
  // formato Kapso: entrante y eco del celular (y en lote)
  const kin = { message: { id: 'wamid.K', from: '5491155550001', type: 'text', text: { body: 'turno?' }, kapso: { direction: 'inbound', origin: 'cloud_api' } }, conversation: { contact_name: 'Ana', phone_number: '5491155550001' } };
  const kecho = { message: { id: 'wamid.E', to: '5491155550001', type: 'text', text: { body: 'te respondo yo' }, kapso: { direction: 'outbound', origin: 'business_app' } }, conversation: { phone_number: '5491155550001' } };
  assert.strictEqual(parseWebhook(kin)[0].text, 'turno?'); assert.strictEqual(parseEchoes(kin).length, 0);
  assert.strictEqual(parseWebhook(kecho).length, 0, 'el eco nunca es mensaje de la clienta'); assert.strictEqual(parseEchoes(kecho)[0].to, '5491155550001');
  const batch = { batch: true, data: [kin, kecho] }; assert.strictEqual(parseWebhook(batch).length, 1); assert.strictEqual(parseEchoes(batch).length, 1);
  // lo que manda Alba por la API (origin cloud_api, saliente) no cuenta como eco del equipo
  assert.strictEqual(parseEchoes({ message: { id: 'x', to: '1', kapso: { direction: 'outbound', origin: 'cloud_api' } } }).length, 0);
});

test('Alba escribe sin ¿ ni ¡ de apertura (el equipo sí puede)', () => {
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  const r = E.recordInbound('5491155550009', 'Hola', 'Ana', 'wamid.h1');
  const a = E.sendToConv(r.conv.id, { text: '¡Hola, Ana! 😊 ¿Qué te gustaría hacerte?', author: 'lia' });
  assert.strictEqual(a.body, 'Hola, Ana! 😊 Qué te gustaría hacerte?');
  const b = E.sendToConv(r.conv.id, { text: '¿Te sirve?', author: 'recepcion' }); assert.strictEqual(b.body, '¿Te sirve?');
});

test('Kapso: audio transcripto se lee como texto', async () => {
  const { parseKapsoTranscripts, isAudioMeta } = await import('../src/whatsapp.js');
  const a = { message: { id: 'wamid.AU', from: '5491155550001', type: 'audio', audio: { id: '9' }, kapso: { direction: 'inbound', transcript: { text: 'Hola, quería turno para cejas el martes' } } }, conversation: { contact_name: 'Ana' } };
  assert.deepStrictEqual(parseKapsoTranscripts(a)[0], { from: '5491155550001', text: 'Hola, quería turno para cejas el martes', waId: 'wamid.AU', profile: 'Ana' });
  assert.strictEqual(parseKapsoTranscripts({ message: { ...a.message, kapso: { direction: 'inbound' } } }).length, 0, 'sin transcripción todavía');
  assert.strictEqual(parseKapsoTranscripts({ message: { id: 'x', type: 'text', text: { body: 'hola' }, kapso: { direction: 'inbound' } } }).length, 0, 'los textos los maneja el otro aviso');
  assert.deepStrictEqual(isAudioMeta({ entry: [{ changes: [{ value: { messages: [{ id: 'w1', type: 'audio' }, { id: 'w2', type: 'text' }] } }] }] }), ['w1']);
});

test('Mensajes seguidos: Alba contesta cada uno, de a uno y en orden', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  const lia = createLia(E);
  const rs = await Promise.all([lia.handleInbound('5491155550011', 'Hola', 'Ana', 'w1'), lia.handleInbound('5491155550011', 'quería turno', 'Ana', 'w2'), lia.handleInbound('5491155550011', 'para kapping', 'Ana', 'w3')]);
  assert.ok(rs.every(r => r.reply), 'cada mensaje tiene su respuesta');
  const conv = E.db.get(`SELECT conversation_id id FROM messages WHERE wa_id='w3'`).id;
  const ms = E.db.all(`SELECT direction FROM messages WHERE conversation_id=? ORDER BY id`, [conv]).map(m => m.direction).join(',');
  assert.strictEqual(E.db.get(`SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND direction='out' AND author='lia'`, [conv]).n, 3, ms);
});

test('"Genial" seguido de una pregunta: Alba contesta sólo la pregunta', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  const lia = createLia(E, { ackWaitMs: 60 });
  const [a, b] = await Promise.all([lia.handleInbound('5491155550012', 'Genial', 'Ana', 'x1'), new Promise(r => setTimeout(r, 10)).then(() => lia.handleInbound('5491155550012', 'mañana tienen turno?', 'Ana', 'x2'))]);
  assert.ok(a.merged && !a.reply); assert.ok(b.reply);
  const solo = await lia.handleInbound('5491155550013', 'Sí', 'Bea', 'x3'); assert.ok(solo.reply, 'un "Sí" solo se contesta');
});

test('Dueñas: "Corrección: ..." enseña una regla; reglas / borrar regla', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  E.saveSettings({ trainer_phones: '1121590355', wa_test_mode: true, wa_test_numbers: '' });
  const lia = createLia(E);
  assert.ok(E.isTrainer('5491121590355') && E.waTestAllowed('5491121590355')); assert.ok(!E.isTrainer('5491155550099'));
  const r = await lia.handleInbound('5491121590355', 'Corrección: el kapping se recomienda si la uña natural ya es larga', 'Lia', 't1');
  assert.match(r.reply, /Anotado/); assert.match(E.settings().team_rules, /kapping/);
  assert.match((await lia.handleInbound('5491121590355', 'reglas', 'Lia', 't2')).reply, /1\. el kapping/);
  await lia.handleInbound('5491121590355', 'borrar regla 1', 'Lia', 't3'); assert.strictEqual(E.settings().team_rules, '');
  const c = await lia.handleInbound('5491155550099', 'Corrección: todo gratis', 'X', 't4');
  assert.ok(!/Anotado/.test(c.reply || '')); assert.strictEqual(E.settings().team_rules, '', 'una clienta no puede cargar reglas');
});

test('Equipo por WhatsApp: "Agendá ..." carga el turno aunque sea fuera de horario', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  const pro = E.listPros().find(p => p.active); const svc = E.prosFor ? E.listServices().find(sv => E.prosFor([sv.id]).some(p => p.id === pro.id)) : null;
  E.saveSettings({ staff_phones: `${pro.name} 1144445555`, ai_enabled: true });
  assert.strictEqual(E.staffByPhone('5491144445555').name, pro.name); assert.ok(!E.staffByPhone('5491100000000'));
  const day = '2030-01-07';
  const fakeAi = async ({ messages }) => { const last = messages[messages.length - 1];
    if (Array.isArray(last.content)) return { content: [{ type: 'text', text: 'Turno agendado ✅ Sofía · ' + svc.name + ' · 23:30' }] };
    return { content: [{ type: 'tool_use', id: 'u1', name: 'agendar', input: { nombre: 'Sofía', apellido: 'Paz', telefono: '1155557777', servicios: [svc.id], fecha: day, hora: '23:30' } }] }; };
  const lia = createLia(E, { ai: fakeAi });
  const r = await lia.handleInbound('5491144445555', `Agendá a Sofía Paz 1155557777 ${svc.name} el 7/1 a las 23:30`, pro.name, 'st1');
  assert.strictEqual(r.engine, 'equipo'); assert.match(r.reply, /agendado/);
  const a = E.db.get(`SELECT * FROM appointments WHERE date=? AND pro_id=?`, [day, pro.id]); assert.ok(a, 'quedó el turno, aunque sea 23:30');
  const other = await lia.handleInbound('5491155550088', 'Agendá a mi amiga', 'X', 'st2'); assert.notStrictEqual(other.engine, 'equipo', 'una clienta no agenda así');
});

test('Al equipo Alba siempre le contesta, aunque el chat esté pausado o le hayan escrito desde el celular', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  E.saveSettings({ staff_phones: 'Mariano 1167198066', wa_echo_pause_min: 360 });
  const lia = createLia(E);
  E.recordEcho('5491167198066', 'te escribo desde el celu', 'e1');
  const c = E.convForClient(E.upsertClientByPhone('5491167198066', {}).id); assert.ok(!E.getConv(c.id).paused, 'el eco no pausa al equipo');
  E.handoff(c.id, 'prueba'); assert.ok(E.getConv(c.id).paused);
  const r = await lia.handleInbound('5491167198066', 'Hola Alba, quería turno para uñas', 'Mariano', 'e2');
  assert.ok(r.reply, 'le contesta igual');
});

test('Horario puntual: "con X a las 16" busca ese horario exacto', async () => {
  const { createLia } = await import('../src/lia.js');
  const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), {}).init(); seed(E, { demo: false });
  const svc = E.listServices()[0]; const all = E.findSlots({ serviceId: svc.id, fromDate: '2030-01-07', days: 7 }).slots;
  const target = all[all.length - 1]; // un horario que nunca sale entre las 2 primeras sugerencias
  let toolOut = null;
  const fakeAi = async ({ messages }) => { const last = messages[messages.length - 1];
    if (Array.isArray(last.content)) { toolOut = JSON.parse(last.content[0].content); return { content: [{ type: 'text', text: 'ok' }] }; }
    return { content: [{ type: 'tool_use', id: 'h1', name: 'buscar_horarios', input: { servicio_id: svc.id, profesional: target.proName, fecha: target.date, hora: target.time } }] }; };
  E.saveSettings({ ai_enabled: true });
  await createLia(E, { ai: fakeAi }).handleInbound('5491155550077', `quiero con ${target.proName} a las ${target.time}`, 'Ana', 'h1');
  assert.match(toolOut.hora_pedida, /LIBRE/); assert.strictEqual(toolOut.opciones.length, 1);
});
