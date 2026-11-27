// ===================== Administración: liquidaciones, tablero del mes, costos, facturación y Mercado Pago =====================
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ACCL = { efectivo: 'Efectivo', transferencia: 'Transferencia', mercadopago: 'Mercado Pago' };
const copyText = async t => { try { await navigator.clipboard.writeText(t); toast('Copiado: pegalo en WhatsApp'); } catch (e) { modal(`<h3>Copiá el resumen</h3><textarea rows="14" style="width:100%">${esc(t)}</textarea>`, true); } };

function liqBody(pv, { readOnly = false } = {}) {
  const alerts = [...(pv.sin_marcar ? [`Hay ${pv.sin_marcar} turno(s) de días anteriores sin marcar si vino o no. Marcalos antes de liquidar para que entren.`] : []), ...pv.alertas];
  return `${alerts.length ? `<section class="card attn">${alerts.map(a => `<p class="small">⚠️ ${esc(a)}</p>`).join('')}</section>` : ''}
    <div class="kpis k3"><div class="kpi"><b>${money(pv.commission)}</b><span>${pv.pro.pct} % de ${money(pv.base)}</span></div><div class="kpi"><b>${money(pv.tips_total)}</b><span>Propinas</span></div>
    <div class="kpi hi"><b>${money(pv.total)}</b><span>Total a ${readOnly ? 'cobrar' : 'pagar'}${pv.advances_total ? ` (−${money(pv.advances_total)} de adelantos)` : ''}</span></div></div>
    <h3>Servicios (${pv.servicios})${pv.ausentes ? ` · no vinieron (${pv.ausentes})` : ''}</h3>
    ${table('liq_' + pv.pro.id, [['fecha', 'Fecha'], ['clienta', 'Clienta'], ['servicio', 'Servicio'], ['base', 'Precio efectivo / seña', 'money'], ['comision', 'Le corresponde', 'money'], ['nota', 'Detalle', 'text', l => `${esc(l.nota)}${l.alerta ? ' ⚠️' : ''}`]], pv.lines,
      { search: false, total: { base: pv.base, comision: pv.commission }, empty: 'Todavía no hay servicios marcados como "Asistió" en este período' })}
    ${pv.tips.length ? `<h3>Propinas</h3>${table('liqt_' + pv.pro.id, [['fecha', 'Fecha'], ['clienta', 'Clienta'], ['metodo', 'Cómo la dejó'], ['amount', 'Monto', 'money']], pv.tips, { search: false, download: false, total: { amount: pv.tips_total } })}` : ''}
    ${pv.advances.length ? `<h3>Adelantos (se descuentan)</h3>${pv.advances.map(x => `<div class="hrow"><span>${x.fecha} · <b>${money(x.amount)}</b>${x.note ? ' · ' + esc(x.note) : ''}</span>${readOnly ? '' : `<button class="mini ghost" onclick="${on(() => confirmBox('¿Borrar este adelanto?', 'Borrar', async () => { await call('deleteAdvance', x.id); render(); }))}">Borrar</button>`}</div>`).join('')}` : ''}`;
}
VIEWS['adm.liquidaciones'] = async () => {
  const due = await call('payoutsDue'); if (!due.length) return '<h2>Liquidaciones</h2><p class="muted">No hay agendas para liquidar.</p>';
  S.liqPro = due.some(d => d.pro_id === S.liqPro) ? S.liqPro : (due.find(d => d.due) || due[0]).pro_id;
  const [pv, hist] = await Promise.all([call('payoutPreview', S.liqPro), call('listPayouts', S.liqPro)]);
  const tabs = `<div class="row">${due.map(d => `<button class="mini ${d.pro_id === S.liqPro ? 'primary' : 'ghost'}" onclick="${on(() => { S.liqPro = d.pro_id; render(); })}">${esc(d.name)} · ${money(d.total)}${d.due ? ' · hoy' : ''}</button>`).join('')}</div>`;
  const day = pv.period.weekday;
  return `<div class="toolbar"><h2 class="grow">Liquidación de ${esc(pv.pro.name)}</h2>${tabs}</div>
    <p class="small muted">Del <b>${esc(pv.period.label)}</b>${day != null ? ` · se liquida los <b>${DIAS[day]}</b>${pv.period.atrasada ? ' · <b class="warn">quedó sin pagar el último</b>' : pv.period.due ? ' (hoy)' : ''}` : ''}. Regla: ${pv.pro.pct} % del precio en efectivo de cada servicio (si hubo descuento, sobre el precio con descuento; la gift card cuenta como un servicio normal), si la clienta no vino ${pv.pro.pct} % de la seña que dejó, más propinas y menos adelantos.</p>
    ${liqBody(pv)}
    <section class="card"><div class="row"><label>Le pagás en<select id="lq_acc">${Object.entries(ACCL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <button class="primary" ${pv.lines.length || pv.tips.length || pv.advances.length ? '' : 'disabled'} onclick="${on(() => confirmBox(`¿Le pagaste ${money(pv.total)} a ${esc(pv.pro.name)}?`, 'Sí, marcar pagado', async () => { const r = await call('payPro', { proId: pv.pro.id, account: v('lq_acc') }); if (!r.ok) return toast(r.reason, true); toast('Liquidación cerrada'); render(); copyText(r.text); }, false))}">Marcar pagado</button>
      <button class="ghost" onclick="${on(async () => copyText(liqText(pv)))}">Copiar resumen para mandarle</button>
      <button class="ghost" onclick="${on(() => advModal(pv.pro))}">+ Adelanto</button></div>
      <p class="small muted">Al marcarlo pagado queda registrado como gasto "Sueldos y comisiones" en la caja, y esos turnos ya no vuelven a aparecer.</p></section>
    <details><summary>Día de liquidación de cada una</summary>${due.map(d => `<div class="hrow"><span>${esc(d.name)}</span><select onchange="${on(async e => { await call('setPayoutDay', { proId: d.pro_id, weekday: e.target.value }); PROS = await call('listPros'); toast('Guardado'); render(); })}">${DIAS.map((n, i) => `<option value="${i}" ${PROS.find(p => p.id === d.pro_id)?.payout_weekday === i ? 'selected' : ''}>${cap(n)}</option>`).join('')}</select></div>`).join('')}</details>
    <h3>Liquidaciones anteriores</h3>${hist.length ? hist.map((h, i) => `<div class="hrow"><span><b>${esc(h.label)}</b> · ${money(h.total)} · pagado el ${h.paid} (${ACCL[h.account] || h.account})</span><span class="row"><button class="mini ghost" onclick="${on(() => modal(`<h3>${esc(h.pro_name)} · ${esc(h.label)}</h3><div class="box small" style="white-space:pre-wrap">${esc(h.detail.text || '')}</div><button onclick="${on(() => copyText(h.detail.text || ''))}">Copiar</button>`, true))}">Ver</button>
      ${i === 0 ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Deshacer esta liquidación? Los turnos vuelven a quedar pendientes y se borra el gasto.', 'Deshacer', async () => { const r = await call('undoPayout', { id: h.id }); if (!r.ok) return toast(r.reason, true); render(); }))}">Deshacer</button>` : ''}</span></div>`).join('') : '<p class="small muted">Todavía no hay.</p>'}`;
};
const liqText = pv => [`*Liquidación ${pv.pro.name}* · ${pv.period.label}`, '', ...pv.lines.map(l => `${l.fecha} · ${l.clienta} · ${l.servicio}${l.status === 'ausente' ? ' (no vino, seña)' : ''}: ${money(l.base)} → ${money(l.comision)}`), '',
  `${pv.pro.pct} % sobre ${money(pv.base)} = *${money(pv.commission)}*`, ...(pv.tips_total ? [`Propinas: ${money(pv.tips_total)}`] : []), ...(pv.advances_total ? [`Adelantos: −${money(pv.advances_total)}`] : []), `*Total: ${money(pv.total)}*`].join('\n');
function advModal(p) {
  modal(`<h3>Adelanto a ${esc(p.name)}</h3><p class="small muted">Se descuenta solo en su próxima liquidación.</p><label>Monto<input id="ad_m" type="number"></label><label>Sale de<select id="ad_a">${Object.entries(ACCL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label>Nota<input id="ad_n"></label>
    <button class="primary" onclick="${on(async () => { const r = await call('addAdvance', { proId: p.id, amount: num('ad_m'), account: v('ad_a'), note: v('ad_n') }); if (!r.ok) return toast('Poné el monto', true); closeModal(); render(); })}">Guardar</button>`);
}
VIEWS['adm.mia'] = async () => {
  const r = await call('myPayout'); const pv = r.preview;
  return `<h2>Mi liquidación</h2><p class="small muted">Del <b>${esc(pv.period.label)}</b>${pv.period.weekday != null ? ` · se liquida los ${DIAS[pv.period.weekday]}` : ''}. Se va sumando a medida que se marcan tus turnos como "Asistió".</p>${liqBody(pv, { readOnly: true })}
    <h3>Cobradas</h3>${r.history.map(h => `<div class="hrow"><span><b>${esc(h.label)}</b> · ${money(h.total)} · ${h.paid}</span><button class="mini ghost" onclick="${on(() => modal(`<div class="box small" style="white-space:pre-wrap">${esc(h.detail.text || '')}</div>`, true))}">Ver</button></div>`).join('') || '<p class="small muted">Todavía no hay.</p>'}`;
};

// ---------- Tablero del mes ----------
VIEWS['adm.tablero'] = async () => {
  S.ym = S.ym || clock.date.slice(0, 7);
  const [b, fixed, cats] = await Promise.all([call('monthBoard', S.ym), call('listFixedCosts'), can('gas.ver', 'gas.crear') ? call('listExpenseCats') : []]);
  const eq = b.equilibrio, mName = `${MONTHSL[Number(b.ym.slice(5)) - 1]} ${b.ym.slice(0, 4)}`;
  const eqCard = !b.fijos_cargados ? `<section class="card attn"><h3>Cargá tus gastos fijos</h3><p class="small">Abajo, en "Gastos fijos del mes": alquiler, expensas, luz, contador, etc. Con eso te digo qué día del mes cubrís los gastos y empezás a ganar.</p></section>`
    : eq.dia ? `<section class="card"><h3>✅ ${esc(eq.label)}</h3><p class="small muted">Desde ese día, lo que entra (menos comisiones y gastos variables) ya es ganancia.</p></section>`
    : `<section class="card attn"><h3>Te faltan ${money(eq.falta)} para cubrir los gastos fijos de ${mName}</h3><p class="small">${b.cerrado ? 'El mes cerró sin llegar al punto de equilibrio.' : eq.alcanza ? `Con los turnos que ya están agendados para lo que queda del mes (${money(eq.agendado)} después de comisiones) llegás, si vienen todas.` : `Con lo agendado para el resto del mes suman ${money(eq.agendado)}: no alcanza. Hay que llenar agenda.`}</p></section>`;
  const vs = b.vs_anterior;
  return `<div class="toolbar"><h2 class="grow">Tablero de ${mName}</h2><input type="month" value="${b.ym}" onchange="${on(e => { S.ym = e.target.value; render(); })}"></div>
    <div class="kpis k6">${[['Ingresos', money(b.ingresos)], ['Comisiones', money(b.comisiones)], ['Gastos fijos', money(b.fijos_total)], ['Gastos variables', money(b.variables)], ['Resultado', money(b.resultado)], ['Turnos realizados', b.turnos]].map(([l, n], i) => `<div class="kpi ${i === 4 ? 'hi' : ''}"><b>${n}</b><span>${l}</span></div>`).join('')}</div>
    ${eqCard}
    <section class="card"><h3>Cómo se fue cubriendo el mes</h3>${b.curva.length > 1 ? lineChart([{ name: 'Lo que te queda acumulado', values: b.curva.map(c => Math.max(0, c.acumulado)) }, { name: 'Gastos fijos del mes', values: b.curva.map(() => b.fijos_total), color: '#B5473A' }], b.curva.map((c, i) => i % 5 === 0 ? c.day.slice(8) : '')) : '<p class="small muted">Todavía no hay días para mostrar.</p>'}
      <p class="small muted">"Lo que te queda" = lo cobrado − comisiones de las chicas − gastos variables. Cuando la línea cruza los gastos fijos, empezás a ganar.</p></section>
    <div class="kpis k3"><div class="kpi"><b>${money(b.ticket)}</b><span>Ticket promedio</span></div><div class="kpi"><b>${b.ocupacion} %</b><span>Ocupación de agendas</span></div><div class="kpi"><b>${b.ausentes}</b><span>No vinieron</span></div></div>
    <section class="card"><h3>Contra ${MONTHSL[Number(vs.ym.slice(5)) - 1]}</h3><p>Ingresos ${money(vs.ingresos)} → ${money(b.ingresos)}${vs.ingresos_pct != null ? ` <b>(${vs.ingresos_pct > 0 ? '+' : ''}${vs.ingresos_pct} %)</b>` : ''} · Turnos ${vs.turnos} → ${b.turnos}</p>
      <p class="small">Cómo entró la plata: ${b.por_metodo.map(m => `${ACCL[m.method] || m.method} ${money(m.n)}`).join(' · ') || '—'}. Propinas (son de las chicas, no cuentan como ingreso): ${money(b.propinas)}.</p>
      ${b.variables_por_rubro.length ? `<p class="small">Gastos variables: ${b.variables_por_rubro.map(r => `${esc(r.rubro)} ${money(r.total)}`).join(' · ')}</p>` : ''}</section>
    <section class="card"><h3>Gastos fijos del mes</h3><p class="small muted">Lo que pagás todos los meses. Si además cargás el gasto real en Movimientos → Gastos con el mismo rubro, se usa el mayor de los dos (así no se cuenta doble).</p>
      ${fixed.map(f => `<div class="row"><input id="fx_n${f.id}" value="${esc(f.name)}"><input id="fx_a${f.id}" type="number" value="${f.amount || ''}" placeholder="$ por mes" style="max-width:140px"><select id="fx_c${f.id}"><option value="">Sin rubro</option>${cats.map(c => `<option value="${c.id}" ${f.cat_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <button class="mini" onclick="${on(async () => { await call('saveFixedCost', { id: f.id, name: v('fx_n' + f.id), amount: num('fx_a' + f.id) || 0, cat_id: num('fx_c' + f.id) }); toast('Guardado'); render(); })}">Guardar</button><button class="mini ghost" onclick="${on(async () => { await call('saveFixedCost', { ...f, active: 0 }); render(); })}">Quitar</button></div>`).join('')}
      <div class="row"><input id="fx_new" placeholder="Otro gasto fijo"><input id="fx_newa" type="number" placeholder="$ por mes" style="max-width:140px"><button class="mini primary" onclick="${on(async () => { if (!v('fx_new')) return; await call('saveFixedCost', { name: v('fx_new'), amount: num('fx_newa') || 0 }); render(); })}">Agregar</button></div></section>`;
};

// ---------- Costo real por servicio ----------
VIEWS['adm.costos'] = async () => {
  const [c, Y] = await Promise.all([call('serviceCosts'), call('supplyYields')]);
  return `<h2>Costo real por servicio</h2>
    <p class="small muted">Lo que te queda de verdad en cada servicio: precio en efectivo − comisión (${c.pct} % si lo hace Rocío o Bianca) − insumos − gastos fijos según el tiempo que ocupa. El gasto de insumos nunca es exacto: arranca con un estimado y cada vez que las chicas marcan "Se terminó" un envase, se corrige solo con lo que se gastó de verdad.</p>
    ${c.missing_prices.length ? `<section class="card attn"><h3>Faltan precios de ${c.missing_prices.length} insumo(s)</h3><p class="small">${c.missing_prices.map(esc).join(' · ')}. Cargalos abajo en "Insumos: precio y rendimiento".</p></section>` : ''}
    <div class="kpis k3"><div class="kpi"><b>${money(c.fixed_total)}</b><span>Gastos fijos por mes</span></div><div class="kpi"><b>${c.hours} h</b><span>Horas de agenda este mes</span></div><div class="kpi hi"><b>${money(c.per_hour)}</b><span>Cuesta cada hora abierta</span></div></div>
    ${table('costos', [['categoria', 'Categoría'], ['servicio', 'Servicio'], ['minutos', 'Min', 'num'], ['efectivo', 'Precio efectivo', 'money'], ['comision', 'Comisión', 'money'], ['insumos', 'Insumos', 'money'], ['fijos', 'Fijos', 'money'],
      ['gana_estudio_chicas', 'Queda (Rocío/Bianca)', 'money'], ['gana_estudio_liana', 'Queda (Liana)', 'money'], ['por_hora', 'Queda por hora', 'money'], ['margen_pct', 'Margen', 'pct']], c.rows, { onRow: r => svcSupplyModal(r, Y) })}
    <p class="small muted">Tocá un servicio para ver o cambiar qué insumos usa.</p>
    <section class="card"><h3>Insumos: precio y rendimiento</h3><p class="small muted">"Rinde" = para cuántos servicios alcanza un envase. El real aparece cuando se termina el primer envase; con 3 terminados se usa sólo el real.</p>
      ${table('yields', [['name', 'Insumo'], ['unit', 'Envase'], ['unit_cost', 'Precio del envase', 'text', y => `<input id="yc${y.id}" type="number" value="${y.unit_cost || ''}" style="max-width:110px">`],
        ['yield_est', 'Rinde (estimado)', 'text', y => `<input id="ye${y.id}" type="number" step="0.5" value="${y.yield_est ?? ''}" style="max-width:80px">`], ['yield_real', 'Rinde (real)', 'text', y => y.yield_real == null ? '<span class="muted small">—</span>' : `${y.yield_real} <span class="small muted">(${y.envases_terminados} env.)</span>`],
        ['costo_por_uso', 'Costo por servicio', 'text', y => y.costo_por_uso == null ? '—' : money(y.costo_por_uso)], ['acc', '', 'text', y => `<button class="mini" onclick="${on(async () => { await call('saveSupplyCost', { id: y.id, unit_cost: num('yc' + y.id), yield_est: v('ye' + y.id) }); toast('Guardado'); render(); })}">Guardar</button>`]], Y, { search: false })}</section>`;
};
async function svcSupplyModal(r, Y) {
  const cur = await call('serviceSupplies', r.id); const m = Object.fromEntries(cur.map(x => [x.supply_id, x.uses]));
  modal(`<h3>${esc(r.servicio)}</h3><p class="small muted">Cuántas veces usa cada insumo (1 = un servicio normal; 2 = manos y pies). Dejá vacío lo que no usa.</p>
    ${Y.map(y => `<div class="hrow"><span>${esc(y.name)} <span class="small muted">${esc(y.category)}</span></span><input id="ss${y.id}" type="number" step="0.5" value="${m[y.id] ?? ''}" style="max-width:80px"></div>`).join('')}
    <button class="primary" onclick="${on(async () => { await call('saveServiceSupplies', { serviceId: r.id, items: Y.map(y => ({ supply_id: y.id, uses: num('ss' + y.id) || 0 })) }); closeModal(); toast('Guardado'); render(); })}">Guardar</button>`, true);
}

// ---------- Facturación semanal (ARCA) y control de Mercado Pago ----------
VIEWS['adm.facturacion'] = async () => {
  const [W, inv, stt] = await Promise.all([call('invoiceWeeks', 8), call('listInvoices'), isAdmin() ? call('status') : null]);
  S.mpw = S.mpw ?? 1; const wk = W[S.mpw] || W[0];
  const arcaOk = stt?.arca?.configured;
  const emit = w => confirmBox(`¿Emitir una factura ${Number(ST.arca_cbte_tipo) === 6 ? 'B' : 'C'} a Consumidor Final por ${money(w.pendiente)} (servicios del ${fdate(w.from)} al ${fdate(w.to)})?`, 'Emitir factura', async () => {
    const r = await call('emitInvoice', w.from); toast(r.test ? `Factura de PRUEBA emitida (CAE ${r.cae})` : `Factura emitida · CAE ${r.cae}`); render(); }, false);
  return `<h2>Facturación de Mercado Pago</h2>
    <p class="small muted">Todo lo que entra por Mercado Pago (señas de la web, cobros con MP y gift cards) se junta acá por semana, de lunes a domingo. El domingo lo revisás y con un botón sale la factura en ARCA. Lo cobrado en efectivo o transferencia no se suma.</p>
    ${isAdmin() && !arcaOk ? `<section class="card attn"><h3>ARCA todavía no está conectado</h3><p class="small">Para que el botón emita facturas de verdad hace falta cargar en el servidor tu CUIT, el certificado digital y elegir abajo el punto de venta habilitado para Web Services. Mientras tanto podés ver y revisar las semanas.${meta.mode === 'demo' ? ' En esta demo el botón emite una factura de prueba simulada.' : ''}</p></section>` : ''}
    ${table('fact', [['label', 'Semana'], ['count', 'Pagos', 'num'], ['total', 'Entró por MP', 'money'], ['propinas', 'de eso, propinas', 'money'], ['facturado', 'Facturado', 'money'], ['pendiente', 'Falta facturar', 'money'],
      ['acc', '', 'text', w => w.pendiente > 0 ? `<button class="mini ${w.cerrada ? 'primary' : ''}" onclick="${on(() => emit(w))}">${w.cerrada ? 'Emitir factura' : 'Facturar lo que va'}</button>` : w.facturado ? '<span class="chip ok">Facturada</span>' : '']], W,
      { search: false, onRow: w => modal(`<h3>${esc(w.label)}</h3>${table('factd', [['fecha', 'Fecha'], ['clienta', 'Clienta'], ['kind', 'Concepto', 'text', r => ({ sena: 'Seña', saldo: 'Cobro turno', propina: 'Propina', venta: 'Venta / gift card', ajuste: 'Ajuste' })[r.kind] || r.kind], ['amount', 'Monto', 'money']], w.rows, { search: false, total: { amount: w.total } })}`, true) })}
    ${inv.length ? `<h3>Facturas emitidas</h3>${inv.map(x => `<div class="hrow"><span><b>${x.status === 'emitida' ? `${Number(x.cbte_tipo) === 6 ? 'Factura B' : 'Factura C'} ${String(x.pto_vta).padStart(5, '0')}-${String(x.number).padStart(8, '0')}` : 'Error'}</b>${x.test ? ' <span class="chip warn">prueba</span>' : ''} · ${money(x.amount)} · semana del ${fdate(x.week_from)} · ${x.emitida}<br>
      <span class="small ${x.status === 'error' ? 'warn' : 'muted'}">${x.status === 'emitida' ? `CAE ${esc(x.cae)} (vence ${fdate(x.cae_vto)})` : esc(x.error || '')}</span></span>${x.status === 'emitida' ? `<button class="mini ghost" onclick="${on(() => invoiceSheet(x))}">Ver</button>` : ''}</div>`).join('')}` : ''}
    <section class="card"><h3>Control de Mercado Pago</h3><p class="small muted">Compara lo que se acreditó en tu cuenta de Mercado Pago con lo que está registrado en la turnera, y te avisa si falta algo de un lado o del otro.</p>
      <div class="row"><select onchange="${on(e => { S.mpw = Number(e.target.value); S.mpres = null; render(); })}">${W.map((w, i) => `<option value="${i}" ${i === S.mpw ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select>
      <button class="primary" onclick="${on(async () => { S.mpres = await call('mpControl', { from: wk.from, to: wk.to }); render(); })}">Comparar con Mercado Pago</button></div>
      ${S.mpres ? mpResult(S.mpres) : ''}</section>
    ${isAdmin() ? `<details><summary>Datos para ARCA</summary><p class="small muted">Preguntale a tu contador el tipo de factura (C si sos monotributista) y el punto de venta para Web Services.</p>
      <div class="row"><label>Punto de venta (Web Services)<input id="ar_pv" type="number" value="${ST.arca_pto_vta || ''}"></label><label>Tipo<select id="ar_t"><option value="11" ${Number(ST.arca_cbte_tipo) !== 6 ? 'selected' : ''}>Factura C (monotributo)</option><option value="6" ${Number(ST.arca_cbte_tipo) === 6 ? 'selected' : ''}>Factura B (responsable inscripto)</option></select></label></div>
      <label class="inline"><input id="ar_tip" type="checkbox" ${ST.arca_include_tips !== false ? 'checked' : ''}> Incluir las propinas que entraron por Mercado Pago</label>
      <button onclick="${on(async () => { await call('saveSettings', { arca_pto_vta: num('ar_pv') || 0, arca_cbte_tipo: Number(v('ar_t')), arca_include_tips: !!v('ar_tip') }); ST = await call('settings'); toast('Guardado'); render(); })}">Guardar</button></details>` : ''}`;
};
function mpResult(r) {
  const mk = (rows, cols) => table('mp' + Math.random().toString(36).slice(2, 6), cols, rows, { search: false, download: false });
  return `${!r.configured ? `<p class="small warn">Mercado Pago todavía no está conectado en el servidor: sólo te muestro lo que está registrado en la turnera.</p>` : ''}
    <div class="kpis k3"><div class="kpi"><b>${money(r.bruto)}</b><span>Entró a Mercado Pago</span></div><div class="kpi"><b>${money(r.comisiones_mp)}</b><span>Se quedó Mercado Pago (comisiones)</span></div><div class="kpi ${r.ok ? 'hi' : ''}"><b>${r.ok ? 'Todo coincide ✓' : 'Hay diferencias'}</b><span>${r.matched.length} pagos coinciden</span></div></div>
    ${r.only_mp.length ? `<h4>Entraron a Mercado Pago pero no están en la turnera (${r.only_mp.length})</h4><p class="small muted">Faltan registrar: buscá a qué turno corresponden y cargalos como cobro con Mercado Pago.</p>${mk(r.only_mp, [['fecha', 'Fecha'], ['pagador', 'Quién pagó'], ['detalle', 'Detalle'], ['monto', 'Monto', 'money']])}` : ''}
    ${r.only_app.length ? `<h4>Están en la turnera como Mercado Pago pero no aparecen en la cuenta (${r.only_app.length})</h4><p class="small muted">Puede ser un cobro cargado con el medio equivocado, o un pago que no se acreditó.</p>${mk(r.only_app, [['fecha', 'Fecha'], ['clienta', 'Clienta'], ['kind', 'Concepto'], ['amount', 'Monto', 'money']])}` : ''}`;
}
function invoiceSheet(x) {
  let d = {}; try { d = JSON.parse(x.detail || '{}'); } catch (e) { }
  modal(`<h2>${Number(x.cbte_tipo) === 6 ? 'Factura B' : 'Factura C'} ${String(x.pto_vta).padStart(5, '0')}-${String(x.number).padStart(8, '0')}${x.test ? ' · PRUEBA' : ''}</h2>
    <div class="box"><p>${esc(ST.studio_name || 'Éveil Estudio')} · CUIT ${esc(x.cuit || '')}</p><p>Fecha: ${fdate(d.fecha || '')} · Consumidor Final</p><p>${esc(ST.invoice_concept || 'Servicios de estética')} del ${fdate(x.week_from)} al ${fdate(x.week_to)}</p>
    <p><b>Total: ${money(x.amount)}</b></p><p>CAE ${esc(x.cae)} · Vto. CAE ${fdate(x.cae_vto)}</p>${d.qr ? `<p><a href="${esc(d.qr)}" target="_blank" rel="noopener">Código QR de ARCA ↗</a></p>` : ''}${d.ambiente ? `<p class="small muted">Ambiente: ${esc(d.ambiente)}</p>` : ''}</div>
    <button onclick="${on(() => window.print())}">Imprimir</button>`, true);
}
