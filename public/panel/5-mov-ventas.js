// ===================== MOVIMIENTOS =====================
VIEWS['mov.cajadiaria'] = async () => {
  const [c, hist] = await Promise.all([call('autoCash'), call('cashHistory', 60)]);
  const open = c.status === 'ABIERTA';
  return `<section class="card"><div class="toolbar"><h2 class="grow">Caja diaria</h2><span class="chip ${open ? 'ok' : ''}">${c.status}</span></div>
    <div class="kpis k3"><div class="kpi hi"><b>${open ? money(c.current) : '—'}</b><span>Saldo actual en efectivo</span></div><div class="kpi"><b>${open ? money(c.session.opening) : money(c.suggested_opening)}</b><span>Saldo inicial</span></div><div class="kpi"><b>${open ? c.opened_label.slice(11) : '—'}</b><span>Hora de apertura</span></div></div>
    <div class="row wrap">${!open ? `<label>Saldo inicial<input id="cx_op" type="number" value="${c.suggested_opening}"></label><button class="primary" onclick="${on(async () => { const r = await call('openCash', { opening: num('cx_op') }); if (!r.ok) return toast(REASON[r.reason], true); toast('Caja abierta'); render(); })}">Abrir caja</button>`
      : `<button class="primary" onclick="${on(() => modal(`<h2>Cerrar caja</h2><p>Esperado en efectivo: <b>${money(c.current)}</b></p><label>Contado (arqueo)<input id="cx_ct" type="number" value="${c.current}"></label><label>Detalle<input id="cx_nt"></label>
        <button class="primary" onclick="${on(async () => { const r = await call('closeCash', { counted: num('cx_ct'), note: v('cx_nt') }); toast(r.diff ? `Caja cerrada · diferencia ${money(r.diff)}` : 'Caja cerrada sin diferencias'); closeModal(); render(); })}">Cerrar</button>`))}">Cerrar caja (arqueo)</button>`}
      <button onclick="${on(() => cashMoveModal('ajuste'))}">Ajuste manual</button><button onclick="${on(() => cashMoveModal('retiro'))}">Retirar efectivo</button></div>
    <p class="small muted">Si nadie la abre, se abre sola con el primer cobro en efectivo del día y se cierra sola a la noche (queda como "cierre automático" para revisar).</p></section>
    <section class="card"><h3>Historial de arqueos</h3>${table('arqueos', [['opened', 'Apertura'], ['opening', 'Saldo inicial', 'money'], ['closed', 'Cierre'], ['expected', 'Esperado', 'money'], ['counted', 'Arqueo', 'money'], ['diff', 'Diferencia', 'money', x => x.diff ? `<b class="${x.diff < 0 ? 'red' : ''}">${money(x.diff)}</b>` : '—'], ['note', 'Detalle', 'text', x => esc(x.note || '') + (x.auto ? ' <span class="chip">automático</span>' : '')], ['operator', 'Operador']], hist, { search: false })}</section>`;
};
function cashMoveModal(kind) {
  modal(`<h2>${kind === 'retiro' ? 'Retirar efectivo' : 'Ajuste manual'}</h2>${kind === 'ajuste' ? '<p class="small muted">Positivo suma, negativo resta.</p>' : ''}<label>Importe<input id="cm_a" type="number"></label><label>Detalle<input id="cm_n"></label>
    <button class="primary" onclick="${on(async () => { await call('cashManual', { kind, amount: num('cm_a'), note: v('cm_n') }); toast('Movimiento registrado'); closeModal(); render(); })}">Registrar</button>`);
}
VIEWS['mov.cajadetalle'] = async () => {
  const p = periodRange(); const f = S.cd = S.cd || { account: '', pro: '' };
  const [r, accs] = await Promise.all([call('movements', { ...p, account: f.account, proId: f.pro }), call('listAccounts')]);
  return periodBar(`<select onchange="${on(e => { f.account = e.target.value; render(); })}"><option value="">Todas las cuentas</option>${accs.map(a => `<option value="${a.key}" ${f.account === a.key ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
    <select onchange="${on(e => { f.pro = e.target.value; render(); })}"><option value="">Todas las agendas</option>${PROS.map(x => `<option value="${x.id}" ${String(f.pro) === String(x.id) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)
    + `<section class="card"><h3>Saldo por cuenta</h3>${table('saldocuenta', [['name', 'Cuenta'], ['ingresos', 'Ingresos', 'money'], ['egresos', 'Egresos', 'money'], ['saldo', 'Saldo', 'money']], r.accounts, { search: false, total: { name: 'Totales', ...r.totals } })}</section>
    <section class="card"><h3>Detalle de movimientos</h3>${table('movs', [['date', 'Fecha'], ['time', 'Hora'], ['type', 'Tipo'], ['concept', 'Concepto'], ['operator', 'Operador'], ['client', 'Clienta'], ['account_name', 'Cuenta'], ['amount', 'Importe', 'money'], ['balance', 'Saldo', 'money']], r.rows, { onRow: x => x.appointment_id && apptSheet(x.appointment_id), limit: 400 })}</section>`;
};
VIEWS['mov.gastos'] = async () => {
  const p = periodRange(); const [L, cats, accs] = await Promise.all([call('listExpenses', p), call('listExpenseCats'), call('listAccounts')]);
  const tot = L.reduce((t, e) => t + e.amount, 0);
  return periodBar(`${can('gas.crear') ? `<button class="primary" onclick="${on(() => expenseModal({}, cats, accs))}">+ Gasto</button>` : ''}${can('gas.rubros') ? `<button onclick="${on(() => rubrosModal(cats))}">Rubros</button>` : ''}`)
    + table('gastos', [['day', 'Fecha', 'text', x => fdate(x.day)], ['cat', 'Rubro'], ['note', 'Detalle'], ['pro_name', 'Agenda'], ['account_name', 'Cuenta'], ['operator', 'Operador'], ['amount', 'Importe', 'money'],
      ['acc', '', 'text', x => `${can('gas.modificar') ? `<button class="mini ghost" onclick="${on(() => expenseModal(x, cats, accs))}">Editar</button>` : ''}${can('gas.eliminar') ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Eliminar este gasto?', 'Eliminar', async () => { await call('deleteExpense', x.id); render(); }))}">✕</button>` : ''}`]], L, { total: { amount: tot } });
};
function expenseModal(x, cats, accs) {
  modal(`<h2>${x.id ? 'Editar gasto' : 'Nuevo gasto'}</h2><div class="row"><label>Fecha<input id="ex_d" type="date" value="${x.day || clock.date}"></label><label>Rubro<select id="ex_c">${cats.map(c => `<option value="${c.id}" ${x.cat_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
    <div class="row"><label>Cuenta<select id="ex_a">${accs.map(a => `<option value="${a.key}" ${x.account === a.key ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label>Importe<input id="ex_m" type="number" value="${x.amount || ''}"></label></div>
    <div class="row"><label>Detalle<input id="ex_n" value="${esc(x.note || '')}"></label><label>Agenda (opcional)<select id="ex_p"><option value="">—</option>${PROS.map(p => `<option value="${p.id}" ${x.pro_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <button class="primary" onclick="${on(async () => { await call('saveExpense', { id: x.id, day: v('ex_d'), cat_id: num('ex_c'), account: v('ex_a'), amount: num('ex_m'), note: v('ex_n'), pro_id: num('ex_p') }); toast('Gasto guardado'); closeModal(); render(); })}">Guardar</button>`);
}
function rubrosModal(cats) {
  modal(`<h2>Rubros</h2>${cats.map(c => `<div class="row"><input id="rb${c.id}" value="${esc(c.name)}"><button onclick="${on(async () => { await call('saveExpenseCat', { id: c.id, name: v('rb' + c.id) }); toast('Guardado'); })}">✓</button><button class="ghost" onclick="${on(async () => { await call('saveExpenseCat', { id: c.id, name: c.name, active: 0 }); closeModal(); render(); })}">✕</button></div>`).join('')}
    <div class="row"><input id="rb_new" placeholder="Nuevo rubro"><button onclick="${on(async () => { await call('saveExpenseCat', { name: v('rb_new') }); closeModal(); render(); })}">Agregar</button></div>`);
}
VIEWS['mov.cobranzas'] = async () => {
  const p = periodRange(); const r = await call('movements', p);
  const rows = r.rows.filter(x => x.kind !== 'gasto');
  return periodBar() + table('cobranzas', [['date', 'Fecha'], ['time', 'Hora'], ['type', 'Tipo'], ['concept', 'Concepto'], ['operator', 'Operador'], ['account_name', 'Cuenta'], ['amount', 'Importe', 'money'],
    ['acc', '', 'text', x => `${x.appointment_id ? `<button class="mini ghost" onclick="${on(() => apptSheet(x.appointment_id))}">Ver</button>` : ''}${can('cob.borrar') && x.pay_id && x.appointment_id ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Borrar este cobro?', 'Borrar', async () => { await call('deletePayment', { id: x.pay_id }); render(); }))}">✕</button>` : ''}`]], rows, { total: { amount: rows.reduce((t, x) => t + x.amount, 0) } });
};

// ===================== VENTAS =====================
VIEWS['ventas.articulos'] = async () => {
  const L = await call('listProducts'); const ed = can('art.modificar');
  return `<div class="toolbar"><h2 class="grow">Artículos</h2>${ed ? `<button class="primary" onclick="${on(() => productModal({ name: '', price: 0, stock: 0, active: 1 }))}">+ Artículo</button><button onclick="${on(() => bulkProdModal(L))}">Modificar precios</button>` : ''}</div>
    ${table('articulos', [['code', 'Código'], ['image', 'Imagen', 'text', x => x.image ? `<img class="thumb" src="${x.image}">` : ''], ['name', 'Nombre', 'text', x => `<b>${esc(x.name)}</b>${x.active ? '' : ' <span class="chip">inactivo</span>'}`], ['price', 'Precio de lista', 'money'], ['stock', 'Stock', 'num', x => `<b class="${x.stock <= 2 ? 'red' : ''}">${x.stock}</b>`], ['sold', 'Vendidos', 'num']], L, { onRow: ed ? productModal : null })}`;
};
function productModal(p) {
  modal(`<h2>${p.id ? 'Editar artículo' : 'Nuevo artículo'}</h2><div class="row"><label>Código<input id="pd_c" value="${esc(p.code || '')}" placeholder="ART-0002"></label><label>Nombre<input id="pd_n" value="${esc(p.name)}"></label></div>
    <div class="row"><label>Precio de lista<input id="pd_p" type="number" value="${p.price}"></label><label>Stock<input id="pd_s" type="number" value="${p.stock}"></label></div>
    <div class="row"><span id="pd_img">${p.image ? `<img class="thumb lg" src="${p.image}">` : ''}</span><button class="mini" onclick="${on(() => pickImage(d => { window._pimg = d; $('#pd_img').innerHTML = `<img class="thumb lg" src="${d}">`; }, 600))}">Imagen</button></div>
    <label class="inline"><input id="pd_a" type="checkbox" ${p.active ? 'checked' : ''}> Activo</label><label class="inline"><input id="pd_o" type="checkbox" ${p.online ? 'checked' : ''}> Se vende en la web como gift card</label><label>Descripción para la web<input id="pd_d" value="${esc(p.description || '')}"></label>
    <button class="primary" onclick="${on(async () => { await call('saveProductFull', { id: p.id, code: v('pd_c') || null, name: v('pd_n'), price: num('pd_p'), stock: num('pd_s'), active: v('pd_a'), image: window._pimg || null, online: v('pd_o'), description: v('pd_d') }); window._pimg = null; toast('Artículo guardado'); closeModal(); render(); })}">Guardar</button>`);
}
function bulkProdModal(L) {
  modal(`<h2>Modificar precios</h2>${L.map(p => `<label class="inline"><input type="checkbox" class="bpp" value="${p.id}" checked> ${esc(p.name)} (${money(p.price)})</label>`).join('')}
    <div class="row"><select id="bpp_m"><option value="aumento">Aumento</option><option value="descuento">Descuento</option></select><input id="bpp_p" type="number" value="10" placeholder="%"><select id="bpp_r"><option value="100">a $ 100</option><option value="1000">a $ 1.000</option><option value="1">sin redondeo</option></select></div>
    <button class="primary" onclick="${on(async () => { await call('bulkProductPrice', { ids: $$('.bpp:checked').map(x => Number(x.value)), pct: num('bpp_p'), mode: v('bpp_m'), round: num('bpp_r') }); toast('Precios actualizados'); closeModal(); render(); })}">Aplicar</button>`);
}
VIEWS['ventas.ventas'] = async () => {
  const p = periodRange(); const L = await call('listOrders', p);
  return periodBar(can('art.crear') ? `<button class="primary" onclick="${on(newOrder)}">+ Nueva venta</button>` : '')
    + table('ventas', [['id', 'N°', 'num'], ['date', 'Fecha'], ['client', 'Clienta'], ['seller', 'Vendedor'], ['status', 'Estado', 'text', x => `<span class="chip ${x.balance <= 0 ? 'ok' : 'warn'}">${esc(x.status)}</span>`], ['total', 'Total', 'money'], ['balance', 'Saldo', 'money']], L, { onRow: orderSheet, total: { total: L.reduce((t, x) => t + x.total, 0), balance: L.reduce((t, x) => t + x.balance, 0) } });
};
async function newOrder() {
  const [prods, accs] = await Promise.all([call('listProducts'), call('listAccounts')]); const O = window._ord = { client: null, items: [] };
  const draw = () => { const total = O.items.reduce((t, i) => t + i.price * i.qty, 0);
    modal(`<h2>Nueva venta</h2><h4>Clienta</h4>${O.client ? `<div class="hrow"><b>${esc(O.client.name)}</b><button class="mini ghost" onclick="${on(() => { O.client = null; draw(); })}">Cambiar</button></div>` : `<input id="or_q" placeholder="Buscar clienta (opcional)" oninput="${on(async e => { const q = e.target.value; if (q.length < 2) return; const l = await call('searchClients', q); $('#or_r').innerHTML = l.slice(0, 6).map(c => `<div class="hrow pick" data-id="${c.id}">${esc(c.name)}</div>`).join(''); $$('#or_r .pick').forEach(el => el.onclick = () => { O.client = l.find(c => c.id === Number(el.dataset.id)); draw(); }); })}"><div id="or_r"></div>`}
      <label>Vendedor<select id="or_s"><option value="">—</option>${PROS.map(x => `<option value="${x.id}" ${O.seller === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <h4>Artículos</h4>${O.items.map((i, k) => `<div class="hrow"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)} <button class="mini ghost" onclick="${on(() => { O.items.splice(k, 1); draw(); })}">✕</button></span></div>`).join('')}
      <div class="row"><select id="or_p">${prods.filter(x => x.active && x.stock > 0).map(x => `<option value="${x.id}">${esc(x.code + ' · ' + x.name)} (${money(x.price)} · stock ${x.stock})</option>`).join('')}</select><input id="or_n" type="number" value="1" style="max-width:80px"><button onclick="${on(() => { O.seller = num('or_s'); const pr = prods.find(x => x.id === num('or_p')); if (pr) O.items.push({ productId: pr.id, name: pr.name, price: pr.price, qty: num('or_n') || 1 }); draw(); })}">Agregar</button></div>
      <h4>Total: ${money(total)}</h4><div class="row"><label>Cobro ahora<input id="or_a" type="number" value="${total}"></label><label>Cuenta<select id="or_c">${accs.map(a => `<option value="${a.key}">${esc(a.name)}</option>`).join('')}</select></label></div>
      <button class="primary wide" onclick="${on(async () => { if (!O.items.length) return toast('Agregá artículos', true); const r = await call('createOrder', { clientId: O.client?.id || null, sellerProId: num('or_s'), items: O.items, payments: [{ account: v('or_c'), amount: num('or_a') || 0 }] });
        if (!r.ok) return toast((REASON[r.reason] || r.reason) + (r.product ? ' · ' + r.product : ''), true); toast('Venta registrada'); closeModal(); render(); })}">Registrar venta</button>`, true); };
  draw();
}
async function orderSheet(o) {
  const accs = await call('listAccounts');
  modal(`<h2>Venta #${o.id}</h2><div class="grid2"><span>Fecha</span><b>${o.date}</b><span>Clienta</span><b>${esc(o.client || '—')}</b><span>Vendedor</span><b>${esc(o.seller || '—')}</b><span>Estado</span><b>${esc(o.status)}</b></div>
    ${o.items.map(i => `<div class="hrow"><span>${esc(i.code)} · ${esc(i.name)} × ${i.qty}</span><span>${money(i.qty * i.unit_price)}</span></div>`).join('')}
    <div class="grid2"><span>Total</span><b>${money(o.total)}</b><span>Pagado</span><b>${money(o.paid)}</b><span>Saldo</span><b class="${o.balance > 0 ? 'red' : ''}">${money(o.balance)}</b></div>
    ${o.balance > 0 && can('art.modificar') ? `<div class="row"><input id="op_a" type="number" value="${o.balance}"><select id="op_c">${accs.map(a => `<option value="${a.key}">${esc(a.name)}</option>`).join('')}</select><button class="primary" onclick="${on(async () => { await call('payOrder', { id: o.id, account: v('op_c'), amount: num('op_a') }); toast('Cobro registrado'); closeModal(); render(); })}">Cobrar</button></div>` : ''}
    ${can('art.eliminar') ? `<button class="danger" onclick="${on(() => confirmBox('¿Eliminar la venta? Se devuelve el stock y se borran sus cobros.', 'Eliminar', async () => { await call('deleteOrder', { id: o.id }); render(); }))}">Eliminar venta</button>` : ''}`);
}
