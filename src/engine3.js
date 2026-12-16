// Éveil — tercera capa: biblioteca de Alba, comprobantes leídos por Alba, recordatorio completo,
// gift cards online y comunicados masivos con el mejor día y horario.
import { DAY, absDate, absTime, addDays, toAbs, weekday, dayNum, norm, money, lc, WD, humanSlot } from './engine.js';
import { fmtDate, longDay } from './engine2.js';
import { KB_SEED, PREP_SEED } from './kb.js';
import { SUPPLIES } from './catalog.js';

const rnd3 = (n = 22) => Array.from({ length: n }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');

export function extend3(E) {
  const db = E.db, all = (s, p) => db.all(s, p), get = (s, p) => db.get(s, p), run = (s, p) => db.run(s, p);
  const S = () => E.settings();
  const init2 = E.init;
  E.init = () => {
    init2();
    const addCol = (t, c, d) => { if (!all(`PRAGMA table_info(${t})`).some(r => r.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); };
    addCol('services', 'prep_text', "TEXT DEFAULT ''"); addCol('products', 'online', 'INTEGER DEFAULT 0'); addCol('products', 'description', "TEXT DEFAULT ''");
    addCol('appointments', 'bank_check', 'INTEGER DEFAULT 0');
    db.exec(`
      CREATE TABLE IF NOT EXISTS kb(id INTEGER PRIMARY KEY, title TEXT NOT NULL, tags TEXT DEFAULT '', content TEXT NOT NULL, active INTEGER DEFAULT 1, review INTEGER DEFAULT 0, updated_at INTEGER);
      CREATE TABLE IF NOT EXISTS giftcards(id INTEGER PRIMARY KEY, token TEXT UNIQUE, code TEXT UNIQUE, product_id INTEGER, amount INTEGER NOT NULL, balance INTEGER NOT NULL, buyer_name TEXT, buyer_phone TEXT, buyer_email TEXT,
        recipient TEXT, message TEXT, status TEXT NOT NULL DEFAULT 'pendiente_pago', order_id INTEGER, client_id INTEGER, expires TEXT, receipt_id INTEGER, created_at INTEGER, activated_at INTEGER);
      CREATE TABLE IF NOT EXISTS broadcasts(id INTEGER PRIMARY KEY, title TEXT, text TEXT NOT NULL, image_id INTEGER, audience TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'borrador', start_at INTEGER, per_hour INTEGER DEFAULT 60,
        template_ok INTEGER DEFAULT 0, created_by TEXT, created_at INTEGER, total INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS supplies(id INTEGER PRIMARY KEY, category TEXT, name TEXT NOT NULL, unit TEXT DEFAULT 'unidad', stock INTEGER DEFAULT 0, in_use INTEGER DEFAULT 0, min_stock INTEGER DEFAULT 1, active INTEGER DEFAULT 1);
      CREATE TABLE IF NOT EXISTS supply_moves(id INTEGER PRIMARY KEY, supply_id INTEGER NOT NULL, kind TEXT NOT NULL, qty INTEGER NOT NULL, who TEXT, note TEXT, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS broadcast_recipients(broadcast_id INTEGER NOT NULL, client_id INTEGER NOT NULL, due_at INTEGER, status TEXT DEFAULT 'programado', result TEXT, sent_at INTEGER, PRIMARY KEY(broadcast_id, client_id));`);
    if (!get('SELECT COUNT(*) n FROM supplies').n) SUPPLIES.forEach(([c, n, u, m]) => run('INSERT INTO supplies(category, name, unit, min_stock) VALUES(?,?,?,?)', [c, n, u, m]));
    if (!get('SELECT COUNT(*) n FROM kb').n) KB_SEED.forEach(([t, g, c]) => run('INSERT INTO kb(title, tags, content, review, updated_at) VALUES(?,?,?,1,?)', [t, g, c, E.now()]));
    E.applyPrepSeed();
    run("UPDATE services SET price=80000, duration=135, example_fields='' WHERE name='Kapping en manos + semipermanente en pies' AND price=85000");
    if (!get("SELECT 1 FROM settings WHERE key='supplies_initial'")) { if (!get('SELECT 1 FROM supply_moves LIMIT 1')) run("UPDATE supplies SET stock=CASE WHEN unit IN ('kit','pote','caja') THEN 2 ELSE 3 END WHERE stock=0 AND in_use=0"); E.setSetting('supplies_initial', true); }
    if (!get("SELECT 1 FROM settings WHERE key='insumos_perm_added'")) { for (const u of all("SELECT id, perms FROM users WHERE role IN ('profesional','recepcion')")) { let p = []; try { p = JSON.parse(u.perms || '[]'); } catch { } if (Array.isArray(p) && !p.includes('insumos.usar')) run('UPDATE users SET perms=? WHERE id=?', [JSON.stringify([...p, 'insumos.usar']), u.id]); } E.setSetting('insumos_perm_added', true); }
    run("UPDATE categories SET name='Combos' WHERE id='combos' AND name='Combos (Manos y Pies)'");
    for (const [k, v] of Object.entries({ receipt_auto: true, receipt_max_days: 3, giftcard_valid_days: 180, broadcast_per_hour: 60, meta_marketing_usd: 0.0618, usd_ars: 1450 })) run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k, JSON.stringify(v)]);
    if (!get("SELECT 1 FROM accounts WHERE key='giftcard'")) run("INSERT INTO accounts(key, name, code, active) VALUES('giftcard','Gift card',9,1)");
    run("UPDATE products SET online=1 WHERE name LIKE 'Gift Card%' AND online=0 AND id NOT IN (SELECT product_id FROM giftcards WHERE product_id IS NOT NULL)");
    return E;
  };

  E.applyPrepSeed = () => { if (get("SELECT 1 FROM settings WHERE key='prep_seeded'") || !get('SELECT 1 FROM services LIMIT 1')) return;
    for (const s of all('SELECT id, name, category FROM services')) { const hit = PREP_SEED.find(([re]) => re.test(norm(s.category + ' ' + s.name))); if (hit && hit[1]) run('UPDATE services SET prep_text=? WHERE id=?', [hit[1], s.id]); }
    E.setSetting('prep_seeded', true); };
  // ======================= Stock de insumos =======================
  // stock = cerrados en el depósito; in_use = abiertos en uso. Las chicas marcan cuando abren uno nuevo o se termina.
  E.listSupplies = () => all('SELECT * FROM supplies WHERE active=1 ORDER BY category, name').map(s => {
    const opened = get(`SELECT COUNT(*) n, MIN(created_at) first FROM supply_moves WHERE supply_id=? AND kind='abrir' AND created_at>?`, [s.id, E.now() - 90 * DAY]);
    const perDay = opened.n >= 2 ? opened.n / Math.max(14, (E.now() - opened.first) / DAY) : null;
    const last = get(`SELECT * FROM supply_moves WHERE supply_id=? ORDER BY id DESC LIMIT 1`, [s.id]);
    return { ...s, low: s.stock <= s.min_stock, days_left: perDay ? Math.round(s.stock / perDay) : null, last: last ? `${fmtDate(absDate(last.created_at))} · ${last.who || ''} · ${({ ingreso: 'ingresó', abrir: 'abrió', terminar: 'terminó', ajuste: 'ajustó' })[last.kind]} ${last.qty}` : '' };
  });
  E.saveSupply = s => { if (s.id) run('UPDATE supplies SET category=?, name=?, unit=?, min_stock=?, active=? WHERE id=?', [s.category, s.name, s.unit || 'unidad', s.min_stock ?? 1, s.active ?? 1, s.id]);
    else run('INSERT INTO supplies(category, name, unit, stock, in_use, min_stock) VALUES(?,?,?,?,?,?)', [s.category || 'Otros', s.name, s.unit || 'unidad', s.stock || 0, s.in_use || 0, s.min_stock ?? 1]); return E.listSupplies(); };
  E.supplyMove = ({ id, kind, qty = 1, stock = null, in_use = null, by = 'staff', note = '' }) => {
    const s = get('SELECT * FROM supplies WHERE id=?', [id]); if (!s) return { ok: false, reason: 'NO_EXISTE' }; qty = Math.max(1, Number(qty) || 1);
    if (kind === 'ingreso') run('UPDATE supplies SET stock=stock+? WHERE id=?', [qty, id]);
    else if (kind === 'abrir') { if (s.stock < 1) return { ok: false, reason: 'SIN_STOCK' }; run('UPDATE supplies SET stock=stock-1, in_use=in_use+1 WHERE id=?', [id]); qty = 1; }
    else if (kind === 'terminar') { if (s.in_use < 1) return { ok: false, reason: 'NADA_EN_USO' }; run('UPDATE supplies SET in_use=in_use-1 WHERE id=?', [id]); qty = 1; }
    else if (kind === 'ajuste') { run('UPDATE supplies SET stock=?, in_use=? WHERE id=?', [Math.max(0, Number(stock ?? s.stock)), Math.max(0, Number(in_use ?? s.in_use)), id]); qty = Number(stock ?? s.stock); }
    else return { ok: false, reason: 'TIPO' };
    run('INSERT INTO supply_moves(supply_id, kind, qty, who, note, created_at) VALUES(?,?,?,?,?,?)', [id, kind, qty, by, note, E.now()]);
    return { ok: true, supply: E.listSupplies().find(x => x.id === id) };
  };
  E.supplyMoves = id => all('SELECT * FROM supply_moves WHERE supply_id=? ORDER BY id DESC LIMIT 50', [id]).map(m => ({ ...m, date: fmtDate(absDate(m.created_at)), time: absTime(m.created_at) }));
  E.lowSupplies = () => E.listSupplies().filter(s => s.low);

  // ======================= Biblioteca de Alba =======================
  E.listKb = () => all('SELECT * FROM kb ORDER BY active DESC, title');
  E.saveKb = k => { if (k.id) run('UPDATE kb SET title=?, tags=?, content=?, active=?, review=?, updated_at=? WHERE id=?', [k.title, k.tags || '', k.content, k.active ?? 1, k.review ? 1 : 0, E.now(), k.id]);
    else run('INSERT INTO kb(title, tags, content, active, review, updated_at) VALUES(?,?,?,?,?,?)', [k.title, k.tags || '', k.content, 1, 0, E.now()]); return E.listKb(); };
  E.deleteKb = id => { run('DELETE FROM kb WHERE id=?', [id]); return true; };
  // Búsqueda simple por palabras (título y etiquetas pesan más)
  E.searchKb = (q, n = 3) => {
    const words = norm(q).split(/[^a-z0-9ñ]+/).filter(w => w.length > 3);
    return all('SELECT * FROM kb WHERE active=1').map(k => { const T = norm(k.title + ' ' + k.tags), C = norm(k.content);
      const score = words.reduce((s, w) => s + (T.includes(w.slice(0, 6)) ? 3 : 0) + (C.includes(w.slice(0, 6)) ? 1 : 0), 0); return { ...k, score }; })
      .filter(k => k.score > 0).sort((a, b) => b.score - a.score).slice(0, n).map(k => ({ tema: k.title, contenido: k.content, score: k.score }));
  };
  E.kbIndex = () => all('SELECT title FROM kb WHERE active=1 ORDER BY title').map(r => r.title);

  // ======================= Comprobantes que lee Alba =======================
  const pendingFor = clientId => all(`SELECT id FROM appointments WHERE client_id=? AND status='pendiente_sena' AND deleted_at IS NULL AND date>=? ORDER BY start_min`, [clientId, absDate(E.now())]).map(r => E.getAppt(r.id));
  // fields: lo que leyó la IA en la imagen. Se acredita sola sólo si TODO coincide; si no, queda para que la revise el equipo.
  E.chatReceipt = ({ clientId, appointmentId = null, fileId = null, monto, destino = '', titular = '', fecha = '', numero_operacion = '', legible = true, by = null }) => {
    const st = S(); const list = appointmentId ? [E.getAppt(appointmentId)].filter(a => a && a.status === 'pendiente_sena' && !a.deleted_at) : pendingFor(clientId);
    if (!list.length) { if (fileId) run('UPDATE files SET kind=? WHERE id=?', ['comprobante_sin_turno', fileId]); return { ok: false, motivo: 'NO_HAY_TURNO_PENDIENTE' }; }
    const a = list[0]; if (fileId) run('UPDATE files SET appointment_id=? WHERE id=?', [a.id, fileId]);
    const due = Math.max(0, a.deposit_amount - a.paid), amt = Math.round(Number(String(monto).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) || 0);
    const dest = norm(destino + ' ' + titular), aliasOk = dest.includes(norm(st.bank_alias)) || norm(st.bank_holder).split(' ').filter(w => w.length > 2).every(w => dest.includes(w));
    const today = absDate(E.now()), days = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? dayNum(today) - dayNum(fecha) : 99;
    const op = String(numero_operacion || '').replace(/\s/g, ''); const dup = op && get('SELECT 1 FROM payments WHERE legacy_ref=?', ['op:' + op]);
    const problems = [];
    if (!legible) problems.push('no se lee bien');
    if (amt < due) problems.push(`el monto (${money(amt)}) no llega a la seña (${money(due)})`);
    if (!aliasOk) problems.push('no figura el alias o el titular del estudio');
    if (days < 0 || days > st.receipt_max_days) problems.push('la fecha no es de estos días');
    if (!op) problems.push('no tiene número de operación'); else if (dup) problems.push('ese número de operación ya se usó');
    E.log(a.id, by || (st.assistant_name || 'Alba') + ' (WhatsApp)', 'Leyó comprobante', `${money(amt)} · ${destino || titular} · ${fecha} · op ${op || '—'}${problems.length ? ' · ' + problems.join('; ') : ''}`);
    if (problems.length || !st.receipt_auto) {
      run('UPDATE appointments SET receipt_pending=1 WHERE id=?', [a.id]); E.setAttention(E.convForClient(a.client_id).id, 'Revisar comprobante: ' + (problems.join('; ') || 'acreditación manual'));
      return { ok: false, motivo: 'REVISION_DEL_EQUIPO', problemas: problems, turno: { cuando: humanSlot(a.start_min, E.now()), servicio: a.service_name } };
    }
    E.registerDeposit({ id: a.id, amount: amt, method: 'transferencia', notify: false });
    const p = get(`SELECT id FROM payments WHERE appointment_id=? AND kind='sena' ORDER BY id DESC LIMIT 1`, [a.id]);
    run('UPDATE payments SET operator=?, legacy_ref=?, receipt_id=?, note=? WHERE id=?', [(st.assistant_name || 'Alba'), 'op:' + op, fileId, 'Comprobante leído por ' + (st.assistant_name || 'Alba'), p.id]);
    run('UPDATE appointments SET receipt_pending=0, bank_check=1 WHERE id=?', [a.id]);
    const b = E.getAppt(a.id);
    return { ok: true, estado: b.status, servicio: b.service_name, profesional: b.pro_name, cuando: humanSlot(b.start_min, E.now()), monto: amt };
  };
  // Comprobante de gift card leído por la IA: misma validación
  E.giftReceiptCheck = ({ token, monto, destino = '', titular = '', fecha = '', numero_operacion = '', legible = true }) => {
    const st = S(); const g = get('SELECT * FROM giftcards WHERE token=?', [String(token)]); if (!g || g.status !== 'pendiente_pago') return { ok: false };
    const amt = Math.round(Number(String(monto).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) || 0);
    const dest = norm(destino + ' ' + titular), aliasOk = dest.includes(norm(st.bank_alias)) || norm(st.bank_holder).split(' ').filter(w => w.length > 2).every(w => dest.includes(w));
    const days = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? dayNum(absDate(E.now())) - dayNum(fecha) : 99, op = String(numero_operacion || '').replace(/\s/g, '');
    if (!legible || amt < g.amount || !aliasOk || days < 0 || days > st.receipt_max_days || !op || get('SELECT 1 FROM payments WHERE legacy_ref=?', ['op:' + op]) || !st.receipt_auto) return { ok: false, motivo: 'REVISION_DEL_EQUIPO' };
    const r = E.activateGift({ id: g.id, account: 'transferencia', by: st.assistant_name || 'Alba', ref: 'op:' + op }); return r;
  };
  E.bankChecks = () => all(`SELECT id FROM appointments WHERE bank_check=1 ORDER BY start_min`).map(r => { const a = E.getAppt(r.id); const p = get(`SELECT * FROM payments WHERE appointment_id=? AND legacy_ref LIKE 'op:%' ORDER BY id DESC LIMIT 1`, [r.id]); return { ...a, op: p?.legacy_ref?.slice(3), op_amount: p?.amount, file: p?.receipt_id }; });
  E.bankChecked = ({ id, ok = true, by = 'staff' }) => {
    run('UPDATE appointments SET bank_check=0 WHERE id=?', [id]);
    if (!ok) { const p = get(`SELECT id FROM payments WHERE appointment_id=? AND legacy_ref LIKE 'op:%' ORDER BY id DESC LIMIT 1`, [id]); if (p) E.deletePayment({ id: p.id, by }); E.log(id, by, 'La seña NO estaba en el banco', 'se volvió a pendiente'); }
    else E.log(id, by, 'Chequeó la seña en el banco', '✓'); return { ok: true };
  };

  // ======================= Seguimiento de consultas: 2° y 3° mensaje =======================
  const followCheck = j => { const conv = E.getConv(j.conversation_id); const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]);
    if (conv.paused) return 'recepción tomó el caso'; if (!c.followup_optin) return 'pidió que no la contacten'; if (conv.state.thinking && !S().followup_after_think) return 'dijo que lo iba a pensar';
    if (get(`SELECT 1 FROM appointments WHERE client_id=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL AND (start_min>=? OR created_at>=?)`, [c.id, E.now(), j.created_at])) return 'ya reservó';
    if (get(`SELECT 1 FROM messages WHERE conversation_id=? AND direction='in' AND created_at>?`, [conv.id, j.created_at])) return 'respondió (sigue la charla)';
    return null; };
  E.extraHandlers.consulta2 = j => { const why = followCheck(j); if (why) return ['omitido', why];
    const conv = E.getConv(j.conversation_id); const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const svc = conv.state.serviceId && E.getService(conv.state.serviceId); if (!svc) return ['omitido', 'sin servicio'];
    const dato = (svc.description || '').replace(/<[^>]+>/g, '').split(/(?<=\.)\s/)[0] || `lleva ${svc.duration} minutos y lo hacemos con productos profesionales.`;
    const off = E.offerSlots({ serviceId: svc.id, clientId: c.id, proId: conv.state.proId || null }); const op = off.slots.length ? E.slotsText(off.slots) : null;
    E.saveState(conv.id, { ...conv.state, offered: off.slots });
    E.schedule({ kind: 'consulta3', key: `consulta3:${conv.id}:${conv.intent_at}`, client_id: c.id, conversation_id: conv.id, due_at: E.outOfQuiet(E.now() + 3 * DAY) });
    const text = `Hola${c.first_name ? ', ' + c.first_name : ''}. Te dejo un dato sobre ${lc(svc.name)}: ${dato}` + (op ? ` Esta semana tengo ${op}. ¿Te guardo alguno?` : ' ¿Qué día te quedaría cómodo?');
    const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_consulta2', params: [c.first_name || '', lc(svc.name), dato, op || 'lugar en la semana'], jobId: j.id }); return [r.ok ? 'enviado' : 'omitido', 'seguimiento 2'];
  };
  E.extraHandlers.consulta3 = j => { const why = followCheck(j); if (why) return ['omitido', why];
    const conv = E.getConv(j.conversation_id); const c = get('SELECT * FROM clients WHERE id=?', [j.client_id]); const svc = conv.state.serviceId && E.getService(conv.state.serviceId); if (!svc) return ['omitido', 'sin servicio'];
    const text = `Hola${c.first_name ? ', ' + c.first_name : ''}. Te escribo por última vez por lo de ${lc(svc.name)}, para no molestarte. Cuando quieras coordinar, escribime por acá y te busco un lugar 🤍`;
    const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_consulta3', params: [c.first_name || '', lc(svc.name)], jobId: j.id }); return [r.ok ? 'enviado' : 'omitido', 'seguimiento 3 (último)'];
  };

  // ======================= Recordatorio completo (WhatsApp) =======================
  E.apptPrep = a => [...new Set(E.apptServices(a).map(s => (E.getService(s.service_id) || {}).prep_text).filter(Boolean))].join(' ');
  E.extraHandlers.reminder = j => {
    const a = E.getAppt(j.appointment_id); const st = S();
    if (!a || a.deleted_at || !['pendiente_sena', 'confirmado'].includes(a.status)) return ['omitido', 'el turno ya no está activo'];
    if (!E.settings().reminder_enabled) return ['omitido', 'recordatorios por WhatsApp apagados'];
    if (!j.dedupe_key.endsWith(':' + a.start_min)) return ['omitido', 'el turno se movió (hay otro recordatorio)'];
    // El recordatorio ya le llega por mail: no gastamos un WhatsApp en lo mismo.
    if (st.reminder_wa_if_email !== true && E.emailCovers(a.client_id)) return ['omitido', 'le llega por email'];
    // Dos turnos el mismo día = un solo recordatorio (lo manda el primero, con todo junto).
    const day = E.sameDayAppts(a); if (day.length > 1 && day[0].id !== a.id) return ['omitido', 'va junto con el otro turno del día'];
    const c = get('SELECT * FROM clients WHERE id=?', [a.client_id]); const conv = E.convForClient(c.id);
    if (E.recentTpl(conv.id, 'eveil_recordatorio', 12 * 60)) return ['omitido', 'ya se mandó un recordatorio'];
    const multi = day.length > 1 ? day : [a];
    const when = humanSlot(a.start_min, E.now()), prep = [...new Set(multi.map(x => E.apptPrep(x)).filter(Boolean))].join(' ');
    const svcs = multi.map(x => E.apptServices(x).map(s => lc(s.name)).join(' + ') + (multi.length > 1 ? ` (${absTime(x.start_min)})` : '')).join(' y ');
    const pros = [...new Set(multi.map(x => x.pro_name))].join(' y ');
    const sena = a.status === 'pendiente_sena' ? `La seña de ${money(Math.max(0, a.deposit_amount - a.paid))} todavía nos figura pendiente (alias *${st.bank_alias}*, a nombre de ${st.bank_holder}).` : '';
    const link = `${st.public_url}/c/${a.token || ''}`;
    const text = `¡Hola${c.first_name ? ', ' + c.first_name : ''}! Te recuerdo tu turno ${when} para ${svcs} con ${pros} 🤍\n📍 ${st.address_full}.\n${prep ? prep + '\n' : ''}${sena ? sena + '\n' : ''}Abonando en efectivo tenés ${st.cash_discount}% de descuento.\n¿Me confirmás que venís? Podés hacerlo acá: ${link}`;
    const r = E.sendToConv(conv.id, { text, author: 'auto', template: 'eveil_recordatorio', params: [c.first_name || '', when, svcs, pros, st.address_full, [prep, sena].filter(Boolean).join(' ') || '¡Te esperamos!', String(st.cash_discount), link], jobId: j.id });
    return ['enviado', r.template ? 'plantilla ' + r.template : 'texto'];
  };

  // ======================= Gift cards online =======================
  const giftCode = () => 'EVEIL-' + rnd3(4).toUpperCase() + '-' + rnd3(4).toUpperCase();
  E.publicGiftcards = () => all("SELECT id, name, price, image, description FROM products WHERE online=1 AND active=1 AND stock>0 ORDER BY price");
  E.publicGiftBuy = ({ productId, buyer_name, buyer_phone, buyer_email = '', recipient = '', message = '', accept = true }) => {
    const p = get('SELECT * FROM products WHERE id=? AND online=1 AND active=1', [productId]); if (!p) return { ok: false, reason: 'NO_EXISTE' };
    if (p.stock < 1) return { ok: false, reason: 'SIN_STOCK' };
    if (!buyer_name || String(buyer_phone || '').replace(/\D/g, '').length < 10) return { ok: false, reason: 'DATOS' };
    const token = rnd3();
    run('INSERT INTO giftcards(token, product_id, amount, balance, buyer_name, buyer_phone, buyer_email, recipient, message, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', [token, p.id, p.price, p.price, buyer_name.trim(), String(buyer_phone).trim(), buyer_email || null, recipient || null, message || null, E.now()]);
    return { ok: true, token, amount: p.price, name: p.name, alias: S().bank_alias, holder: S().bank_holder };
  };
  E.publicGift = token => { const g = get('SELECT g.*, p.name FROM giftcards g LEFT JOIN products p ON p.id=g.product_id WHERE token=?', [String(token)]); if (!g) return null;
    return { token: g.token, name: g.name, amount: g.amount, balance: g.balance, status: g.status, code: g.status === 'activa' || g.status === 'usada' ? g.code : null, recipient: g.recipient, message: g.message, expires: g.expires ? fmtDate(g.expires) : null, receipt_pending: !!g.receipt_id && g.status === 'pendiente_pago' }; };
  E.publicGiftReceipt = ({ token, dataUrl }) => { const g = get('SELECT * FROM giftcards WHERE token=?', [String(token)]); if (!g || g.status !== 'pendiente_pago') return { ok: false };
    const fid = E.saveFile({ kind: 'comprobante_gift', dataUrl, name: 'comprobante gift card' }); run('UPDATE giftcards SET receipt_id=? WHERE id=?', [fid, g.id]); return { ok: true }; };
  E.activateGift = ({ id, account = 'transferencia', by = 'staff', ref = null }) => db.tx(() => {
    const g = get('SELECT * FROM giftcards WHERE id=?', [id]); if (!g || g.status !== 'pendiente_pago') return { ok: false, reason: 'NO_PENDIENTE' };
    let c = E.createClient({ first_name: g.buyer_name.split(' ')[0], last_name: g.buyer_name.split(' ').slice(1).join(' '), phone: g.buyer_phone, email: g.buyer_email || '' });
    const o = E.createOrder({ clientId: c.id, items: [{ productId: g.product_id, qty: 1, price: g.amount }], payments: [{ account, amount: g.amount }], note: 'Gift card online', by });
    if (!o.ok) return o;
    if (ref) run('UPDATE payments SET legacy_ref=? WHERE order_id=?', [ref, o.order.id]);
    let code = giftCode(); while (get('SELECT 1 FROM giftcards WHERE code=?', [code])) code = giftCode();
    run('UPDATE giftcards SET status=?, code=?, order_id=?, client_id=?, activated_at=?, expires=? WHERE id=?', ['activa', code, o.order.id, c.id, E.now(), addDays(absDate(E.now()), S().giftcard_valid_days), id]);
    const conv = E.convForClient(c.id);
    E.sendToConv(conv.id, { author: 'auto', text: `¡Gracias por tu compra, ${c.first_name || ''}! 🎁 Tu gift card de Éveil${g.recipient ? ' para ' + g.recipient : ''} ya está activa. Código: *${code}* (${money(g.amount)}, vence el ${fmtDate(addDays(absDate(E.now()), S().giftcard_valid_days))}). Para usarla, reservá y mostrá el código el día del turno 🤍` });
    return { ok: true, code };
  });
  E.listGiftcards = () => all('SELECT g.*, p.name FROM giftcards g LEFT JOIN products p ON p.id=g.product_id ORDER BY g.id DESC').map(g => ({ ...g, created: fmtDate(absDate(g.created_at)), expires_f: g.expires ? fmtDate(g.expires) : '' }));
  E.voidGift = id => { run(`UPDATE giftcards SET status='anulada' WHERE id=?`, [id]); return { ok: true }; };
  E.checkGift = code => { const g = get('SELECT * FROM giftcards WHERE code=?', [String(code || '').trim().toUpperCase()]); if (!g) return { ok: false, reason: 'NO_EXISTE' };
    if (g.status !== 'activa') return { ok: false, reason: g.status === 'usada' ? 'YA_USADA' : 'NO_ACTIVA' }; if (g.expires && g.expires < absDate(E.now())) return { ok: false, reason: 'VENCIDA' }; return { ok: true, balance: g.balance, code: g.code }; };
  // Canje: descuenta del saldo de la gift card y registra el pago en el turno (no es plata nueva: no suma en la caja)
  E.redeemGift = ({ code, appointment_id, amount, by = 'staff' }) => db.tx(() => {
    const ch = E.checkGift(code); if (!ch.ok) return ch;
    const a = E.getAppt(appointment_id); const amt = Math.min(Number(amount) || a.balance, ch.balance, a.balance); if (amt <= 0) return { ok: false, reason: 'NADA_PARA_COBRAR' };
    const pid = E.addPayment({ appointment_id, client_id: a.client_id, pro_id: a.pro_id, kind: 'gift', method: 'giftcard', amount: amt, note: 'Gift card ' + ch.code });
    run('UPDATE payments SET operator=?, legacy_ref=? WHERE id=?', [by, 'gift:' + ch.code, pid]);
    run('UPDATE giftcards SET balance=balance-?, status=CASE WHEN balance-?<=0 THEN ? ELSE status END WHERE code=?', [amt, amt, 'usada', ch.code]);
    E.log(appointment_id, by, 'Cobró con gift card', `${ch.code} · ${money(amt)}`); return { ok: true, amount: amt, balance: ch.balance - amt };
  });
  // Mercado Pago también para gift cards
  const mpPref1 = E.mpPreference;
  E.mpGiftPreference = token => { const g = get('SELECT g.*, p.name FROM giftcards g JOIN products p ON p.id=g.product_id WHERE token=?', [String(token)]); if (!g || g.status !== 'pendiente_pago') return null; const st = S();
    return { gift_id: g.id, body: { items: [{ id: 'gift-' + g.id, title: g.name, quantity: 1, unit_price: g.amount, currency_id: 'ARS' }], external_reference: 'eveilgift-' + g.id + '-' + g.token, statement_descriptor: 'EVEIL ESTUDIO',
      back_urls: { success: `${st.public_url}/regalo/${g.token}`, pending: `${st.public_url}/regalo/${g.token}`, failure: `${st.public_url}/regalo/${g.token}` }, auto_return: 'approved', notification_url: `${st.public_url}/webhook/mercadopago` } }; };
  const mpApply1 = E.mpApplyPayment;
  E.mpApplyPayment = p => { const m = /^eveilgift-(\d+)-/.exec(p.external_reference || '');
    if (!m) return mpApply1(p);
    if (p.status !== 'approved' || get('SELECT 1 FROM payments WHERE legacy_ref=?', ['mp:' + p.id])) return { ok: true, applied: false };
    const r = E.activateGift({ id: Number(m[1]), account: 'mercadopago', by: 'Mercado Pago', ref: 'mp:' + p.id }); return { ok: r.ok, applied: r.ok }; };
  void mpPref1;

  // ======================= Comunicados masivos =======================
  const AUD = {
    todas: 'Todas las clientas', recurrentes: 'Recurrentes (2 visitas o más)', nuevas: 'Vinieron una sola vez', inactivas: 'Sin venir hace más de X días',
    sin_turno: 'Se registraron y nunca reservaron', club: 'Miembros del Éveil Club', cumple_mes: 'Cumplen años este mes', categoria: 'Se hicieron un servicio de una categoría',
  };
  E.audiences = () => AUD;
  E.audienceClients = ({ type = 'todas', days = 60, category = null } = {}) => {
    const today = absDate(E.now());
    let rows = all(`SELECT c.*, (SELECT MAX(date) FROM appointments a WHERE a.client_id=c.id AND a.status='realizado') AS last_appt,
      (SELECT COUNT(DISTINCT date) FROM appointments a WHERE a.client_id=c.id AND a.status='realizado') AS visits_app,
      (SELECT COUNT(*) FROM appointments a WHERE a.client_id=c.id) AS any_appt FROM clients c WHERE c.followup_optin=1 AND COALESCE(c.phone_valid,1)=1 AND c.phone NOT LIKE 'sin-tel%'`);
    const visits = c => (c.visits_app || 0) + (c.legacy_visits || 0), last = c => [c.last_appt, c.legacy_last_visit].filter(Boolean).sort().pop();
    if (type === 'recurrentes') rows = rows.filter(c => visits(c) >= S().recurrent_threshold);
    if (type === 'nuevas') rows = rows.filter(c => visits(c) === 1);
    if (type === 'inactivas') rows = rows.filter(c => last(c) && dayNum(today) - dayNum(last(c)) >= days && !get(`SELECT 1 FROM appointments WHERE client_id=? AND date>=? AND status IN ('pendiente_sena','confirmado') AND deleted_at IS NULL`, [c.id, today]));
    if (type === 'sin_turno') rows = rows.filter(c => !c.any_appt && !visits(c));
    if (type === 'club') rows = rows.filter(c => c.club_member);
    if (type === 'cumple_mes') rows = rows.filter(c => c.birthdate && c.birthdate.slice(5, 7) === today.slice(5, 7));
    if (type === 'categoria' && category) rows = rows.filter(c => get(`SELECT 1 FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.client_id=? AND a.status='realizado' AND s.category=? LIMIT 1`, [c.id, category]));
    return rows.map(c => ({ id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(' '), first_name: c.first_name }));
  };
  // Mejor momento: horas en que las clientas suelen escribir/responder (últimos 120 días). Sin datos: mar a jue 11:00 y 19:30.
  E.bestSendTimes = (n = 3) => {
    const st = S(), rows = all(`SELECT created_at FROM messages WHERE direction='in' AND created_at>?`, [E.now() - 120 * DAY]);
    const qf = Number(st.quiet_from.slice(0, 2)), qt = Math.ceil(Number(st.quiet_to.slice(0, 2)) + Number(st.quiet_to.slice(3)) / 60);
    let slots;
    if (rows.length >= 40) {
      const h = {}; for (const r of rows) { const d = absDate(r.created_at), w = weekday(d), hr = Math.floor((r.created_at % DAY) / 60); if (w === 0 || hr < qt || hr >= qf) continue; const k = w + ':' + hr; h[k] = (h[k] || 0) + 1; }
      slots = Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => { const [w, hr] = k.split(':').map(Number); return { weekday: w, time: String(hr).padStart(2, '0') + ':00', score: n }; });
    } else slots = [[2, '11:00'], [3, '19:30'], [4, '11:00'], [3, '11:00'], [2, '19:30']].map(([w, t], i) => ({ weekday: w, time: t, score: 5 - i }));
    const out = []; let d = absDate(E.now() + 60);
    for (let i = 0; i < 21 && out.length < n; i++, d = addDays(d, 1)) for (const s of slots) if (weekday(d) === s.weekday && toAbs(d, s.time) > E.now() + 60 && out.length < n && !out.some(o => o.date === d)) out.push({ date: d, time: s.time, abs: toAbs(d, s.time), label: `${longDay(d)} a las ${s.time}`, why: rows.length >= 40 ? 'es cuando más te escriben tus clientas' : 'es mitad de semana, a media mañana o después del trabajo' });
    return { based_on: rows.length, options: out };
  };
  E.listBroadcasts = () => all('SELECT * FROM broadcasts ORDER BY id DESC').map(b => { const c = {}; for (const r of all('SELECT status, COUNT(*) n FROM broadcast_recipients WHERE broadcast_id=? GROUP BY status', [b.id])) c[r.status] = r.n;
    return { ...b, audience: JSON.parse(b.audience), counts: c, start_label: b.start_at ? `${fmtDate(absDate(b.start_at))} ${absTime(b.start_at)}` : '', template_name: 'eveil_comunicado_' + b.id }; });
  E.saveBroadcast = (b, by = 'staff') => {
    const img = b.image && /^data:/.test(b.image) ? E.saveFile({ kind: 'broadcast', dataUrl: b.image, name: 'comunicado' }) : (b.image === '' ? null : undefined);
    if (b.id) { const cur = get('SELECT * FROM broadcasts WHERE id=?', [b.id]); if (cur.status !== 'borrador') return { ok: false, reason: 'YA_PROGRAMADO' };
      run('UPDATE broadcasts SET title=?, text=?, audience=?, image_id=?, per_hour=?, template_ok=? WHERE id=?', [b.title || '', b.text, JSON.stringify(b.audience), img === undefined ? cur.image_id : img, b.per_hour || S().broadcast_per_hour, b.template_ok ? 1 : 0, b.id]); return { ok: true, id: b.id }; }
    const id = run('INSERT INTO broadcasts(title, text, audience, image_id, per_hour, template_ok, created_by, created_at) VALUES(?,?,?,?,?,?,?,?)', [b.title || '', b.text, JSON.stringify(b.audience || { type: 'todas' }), img || null, b.per_hour || S().broadcast_per_hour, b.template_ok ? 1 : 0, by, E.now()]).lastId;
    return { ok: true, id };
  };
  E.previewBroadcast = id => { const b = E.listBroadcasts().find(x => x.id === id); const people = E.audienceClients(b.audience); const st = S();
    return { count: people.length, sample: people.slice(0, 5).map(p => p.name), cost_usd: Math.round(people.length * st.meta_marketing_usd * 100) / 100, cost_ars: Math.round(people.length * st.meta_marketing_usd * st.usd_ars), best: E.bestSendTimes(3),
      hours: Math.ceil(people.length / (b.per_hour || 60)), text_example: b.text.replace(/\{nombre\}/g, (people[0] || {}).first_name || 'Sofi') }; };
  // Programa el envío escalonado (no todos a la vez) desde el momento elegido, salteando el horario de silencio
  E.scheduleBroadcast = ({ id, start }) => db.tx(() => {
    const b = get('SELECT * FROM broadcasts WHERE id=?', [id]); if (!b || b.status !== 'borrador') return { ok: false, reason: 'NO_BORRADOR' };
    const people = E.audienceClients(JSON.parse(b.audience)); if (!people.length) return { ok: false, reason: 'SIN_DESTINATARIAS' };
    const gap = Math.max(1, Math.floor(60 / (b.per_hour || 60) * 60)) / 60; let t = E.outOfQuiet(Math.max(start, E.now()));
    people.forEach((p, i) => { const due = E.outOfQuiet(Math.round(t + i * gap)); if (due > t + i * gap) t += due - (t + i * gap);
      run('INSERT OR IGNORE INTO broadcast_recipients(broadcast_id, client_id, due_at) VALUES(?,?,?)', [id, p.id, due]);
      E.schedule({ kind: 'broadcast', key: `bc:${id}:${p.id}`, client_id: p.id, due_at: due }); });
    run(`UPDATE broadcasts SET status='programado', start_at=?, total=? WHERE id=?`, [start, people.length, id]); return { ok: true, total: people.length };
  });
  E.cancelBroadcast = id => { run(`UPDATE broadcasts SET status='cancelado' WHERE id=?`, [id]); run(`UPDATE broadcast_recipients SET status='cancelado' WHERE broadcast_id=? AND status='programado'`, [id]);
    run(`UPDATE jobs SET status='cancelado', done_at=? WHERE kind='broadcast' AND dedupe_key LIKE ? AND status='programado'`, [E.now(), `bc:${id}:%`]); return { ok: true }; };
  E.extraHandlers.broadcast = j => {
    const [, bid, cid] = j.dedupe_key.split(':').map(Number); const b = get('SELECT * FROM broadcasts WHERE id=?', [bid]); const st = S();
    const done = (s, r) => { run('UPDATE broadcast_recipients SET status=?, result=?, sent_at=? WHERE broadcast_id=? AND client_id=?', [s, r, E.now(), bid, cid]);
      if (!get(`SELECT 1 FROM broadcast_recipients WHERE broadcast_id=? AND status='programado'`, [bid])) run(`UPDATE broadcasts SET status='enviado' WHERE id=? AND status IN ('programado','enviando')`, [bid]); return [s === 'enviado' ? 'enviado' : 'omitido', r]; };
    if (!b || b.status === 'cancelado') return done('cancelado', 'comunicado cancelado');
    if (st.wa_live && !b.template_ok) return done('omitido', 'la plantilla todavía no está aprobada por Meta');
    run(`UPDATE broadcasts SET status='enviando' WHERE id=? AND status='programado'`, [bid]);
    const c = get('SELECT * FROM clients WHERE id=?', [cid]); if (!c.followup_optin) return done('omitido', 'no acepta mensajes');
    const conv = E.convForClient(cid); const text = b.text.replace(/\{nombre\}/g, c.first_name || '').replace(/\s+([,!.])/g, '$1');
    const r = E.sendToConv(conv.id, { text: (b.image_id ? '📷 ' : '') + text, author: 'auto', template: 'eveil_comunicado_' + bid, params: [c.first_name || ''], jobId: j.id, image: b.image_id });
    E.saveState(conv.id, { ...conv.state, origin: 'comunicado' });
    return done(r.ok ? 'enviado' : 'omitido', r.ok ? 'ok' : r.reason);
  };
  E.broadcastTemplateBody = id => { const b = get('SELECT text FROM broadcasts WHERE id=?', [id]); return b ? b.text.replace(/\{nombre\}/g, '{{1}}') : null; };
  return E;
}
