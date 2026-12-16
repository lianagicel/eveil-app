// Modo IA con un modelo simulado: verifica que las acciones pasan por el servidor y que un dato inventado se bloquea.
import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { createEngine, nodeAdapter, toAbs } from '../src/engine.js';
import { seed } from '../src/seed.js';
import { createLia } from '../src/lia.js';

const mk = () => { const E = createEngine(nodeAdapter(new DatabaseSync(':memory:')), { now: () => toAbs('2026-11-29', '20:00') }).init(); seed(E, { demo: false }); E.setSetting('ai_enabled', true); return E; };

test('IA usa herramientas y responde con horarios reales', async () => {
  const E = mk(); let step = 0, toolOut;
  const ai = async ({ messages }) => {
    step++;
    if (step === 1) return { content: [{ type: 'tool_use', id: 't1', name: 'buscar_horarios', input: { servicio_id: E.listServices().find(s => s.name === 'Kapping').id } }] };
    toolOut = JSON.parse(messages.at(-1).content[0].content);
    return { content: [{ type: 'text', text: `Tengo ${toolOut.opciones[0].cuando} con ${toolOut.opciones[0].profesional}. ¿Te sirve?` }] };
  };
  const r = await createLia(E, { ai }).handleInbound('5491100000001', 'quiero kapping');
  assert.strictEqual(r.engine, 'ia'); assert.match(r.reply, /a las 10 con Rocío/);
  assert.strictEqual(E.convForClient(E.listClients('5491100000001')[0].id).state.offered.length, 2);
});

test('IA que inventa un precio queda bloqueada y deriva', async () => {
  const E = mk();
  const ai = async () => ({ content: [{ type: 'text', text: 'El kapping sale $19.999 y te espero mañana 9:15' }] });
  const r = await createLia(E, { ai }).handleInbound('5491100000002', 'cuanto sale el kapping');
  assert.strictEqual(r.engine, 'ia-bloqueada');
  assert.strictEqual(E.convForClient(E.listClients('5491100000002')[0].id).paused, 1);
});

test('IA caída (sin crédito): no contesta cosas viejas, avisa que ya le responden y marca el chat', async () => {
  const E = mk(); E.setSetting('alert_phone', '1121590355');
  const lia = createLia(E, { ai: async () => { throw new Error('Your credit balance is too low'); } });
  const r = await lia.handleInbound('5491100000003', 'precio del laminado');
  assert.strictEqual(r.engine, 'ia-caida'); assert.match(r.reply, /ya te respondo/i);
  assert.match(E.convForClient(E.listClients('5491100000003')[0].id).attention || '', /Alba no pudo/);
  const r2 = await lia.handleInbound('5491100000003', 'y para el sábado?');
  assert.strictEqual(r2.reply, null, 'no repite el aviso');
  const al = E.db.all('SELECT * FROM staff_alerts'); assert.strictEqual(al.length, 1); assert.match(al[0].text, /crédito/);
});
