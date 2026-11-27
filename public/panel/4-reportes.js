// ===================== REPORTES =====================
const devengo = t => `<p class="small muted crit">ℹ️ Criterio: ${t}</p>`;
const yearSel = () => `<label>Año<select onchange="${on(e => { S.year = Number(e.target.value); render(); })}">${Array.from({ length: Number(clock.date.slice(0, 4)) - 2020 }, (_, i) => 2021 + i).map(y => `<option ${S.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
S.full = S.full || {};
function topBlock(key, title, top, full) {
  return `<section class="card"><div class="toolbar"><h3 class="grow">${title}</h3><button class="mini ghost" onclick="${on(() => { S.full[key] = !S.full[key]; render(); })}">${S.full[key] ? 'Ver top 5' : 'Reporte completo'}</button></div>${S.full[key] ? full() : top()}</section>`;
}
const top5 = (rows, label, value, sub) => rows.slice(0, 5).map((r, i) => `<div class="hrow"><span>${i + 1}. <b>${esc(label(r))}</b>${sub ? `<br><span class="small muted">${sub(r)}</span>` : ''}</span><b>${value(r)}</b></div>`).join('') || '<p class="muted small">Sin datos en el período</p>';

VIEWS['reportes.turnos'] = async () => {
  const p = periodRange(); const [r, y] = await Promise.all([call('reportTurnos', p), call('attendanceYear', S.year)]);
  const K = [['confirmado', 'Asistirá'], ['realizado', 'Asistió'], ['cancelado', 'No asistirá'], ['ausente', 'No asistió'], ['pendiente_sena', 'Pendiente']];
  const chart = lineChart([...K.map(([k]) => ({ name: stTitle(k), color: ST.estados[k]?.color, values: y.map(m => m[k] || 0) })), { name: 'Total turnos', color: '#2E3440', values: y.map(m => m.total) }], MONTHS);
  const st = r.status;
  return periodBar() + `<div class="kpis k6">${[['Asistió', st.asistio], ['Asistirá', st.asistira], ['Pendientes', st.pendientes], ['No asistió', st.no_asistio], ['No asistirá', st.no_asistira], ['Total', st.total]].map(([l, n]) => `<div class="kpi"><b>${n}</b><span>${l}</span></div>`).join('')}</div>
  <section class="card"><div class="toolbar"><h3 class="grow">Asistencia mensual</h3>${yearSel()}</div>${chart}</section>
  ${topBlock('agendas', 'Top 5 agendas · Rentabilidad y comisiones', () => top5(r.agendas, x => x.agenda, x => money(x.proyectado), x => `${x.turnos} turnos · ${x.ocupacion}% ocupación · cobrado ${money(x.cobrado)}`),
    () => table('rentab', [['agenda', 'Agenda'], ['turnos', 'Turnos', 'num'], ['ocup', 'Ocupación', 'text', x => `${x.horas_usadas} h de ${x.horas_disp} h · <b>${x.ocupacion}%</b>`], ['proyectado', 'Proyectado', 'money'], ['cobrado', 'Cobrado', 'money'], ['cobrado_pct', '% cobrado', 'pct'],
      ['gastos', 'Gastos', 'money'], ['utilidad', 'Utilidad', 'money'], ['comision_pct', '% comisión', 'pct'], ['para_profesional', '$ profesional', 'money'], ['propinas', 'Propinas', 'money'], ['para_centro', '$ centro', 'money']], r.agendas, { total: { ...r.totals, ocup: '' }, search: false }) +
      `<p class="small muted">Comisión = % de cada agenda sobre el precio en efectivo de los turnos asistidos. Las propinas son 100% de la profesional. $ centro = cobrado − gastos de la agenda − comisión.</p>`)}
  ${topBlock('servicios', 'Top 5 servicios', () => top5(r.servicios, x => x.servicio, x => x.cantidad + ' turnos', x => `${esc(x.categoria)} · ${money(x.proyectado)}`), () => {
    const g = S.sgroup; const rows = g ? Object.values(r.servicios.reduce((o, x) => { const k = x.categoria; const a = o[k] = o[k] || { categoria: k, servicio: '(todos)', cantidad: 0, minutos: 0, proyectado: 0, cobrado: 0 }; a.cantidad += x.cantidad; a.minutos += x.minutos; a.proyectado += x.proyectado; a.cobrado += x.cobrado; return o; }, {}))
      .map(x => ({ ...x, tiempo_prom: Math.round(x.minutos / x.cantidad), pendiente_pct: x.proyectado ? Math.round((x.proyectado - x.cobrado) / x.proyectado * 100) : 0 })) : r.servicios;
    return `<label class="inline"><input type="checkbox" ${g ? 'checked' : ''} onchange="${on(e => { S.sgroup = e.target.checked; render(); })}"> Agrupar por categorías</label>` + table('servrep', [['categoria', 'Categoría'], ['servicio', 'Servicio'], ['cantidad', 'Cantidad', 'num'], ['tiempo_prom', 'Tiempo prom. (min)', 'num'], ['proyectado', 'Proyectado', 'money'], ['cobrado', 'Cobrado', 'money'], ['pendiente_pct', '% pendiente', 'pct']], rows);
  })}
  ${topBlock('clientes', 'Top 5 clientes (servicios)', () => top5(r.clientes, x => x.clienta, x => x.turnos + ' turnos', x => `${money(x.facturado)} · última visita ${x.ultima_visita}`),
    () => table('clirep', [['clienta', 'Clienta'], ['dni', 'DNI'], ['email', 'Correo'], ['telefono', 'Teléfono'], ['turnos', 'Turnos', 'num'], ['facturado', 'Facturado', 'money'], ['cobrado', 'Cobrado', 'money'], ['pendiente', 'Pendiente', 'money'], ['tiempo_prom', 'Tiempo prom.', 'num'], ['ultima_visita', 'Última visita']], r.clientes, { onRow: x => openClient(x.id) }))}
  <section class="card"><h3>Métodos de reserva</h3>${table('metodos', [['metodo', 'Método'], ['turnos', 'Turnos', 'num'], ['participacion', '% participación', 'pct'], ['ticket_prom', 'Ticket promedio', 'money'], ['proyectado', 'Proyectado', 'money'], ['cobrado', 'Cobrado', 'money']], r.metodos, { search: false })}</section>
  <section class="card"><h3>Tasa de conversión</h3><div class="kpis k3"><div class="kpi"><b>${r.conversion.registradas}</b><span>Registradas</span></div><div class="kpi"><b>${r.conversion.agendaron}</b><span>Agendaron</span></div><div class="kpi hi"><b>${r.conversion.tasa}%</b><span>Conversión</span></div></div>
    ${table('conv', [['clienta', 'Clienta'], ['contacto', 'Contacto'], ['registro', 'Registro'], ['estado', 'Estado', 'text', x => `<span class="chip ${x.estado === 'AGENDÓ' ? 'ok' : 'warn'}">${x.estado}</span>`], ['primera_reserva', 'Primera reserva'], ['dias', 'Días hasta convertir', 'num']], r.conversion.rows, { onRow: x => openClient(x.id) })}</section>
  <section class="card"><h3>Listado detallado de turnos</h3>${table('listado', [['fecha', 'Fecha'], ['hora', 'Hora'], ['clienta', 'Clienta'], ['dni', 'DNI'], ['agenda', 'Agenda'], ['servicio', 'Servicio'], ['asistencia', 'Asistencia'], ['proyectado', 'Proyectado', 'money'], ['cobro', 'Estado de cobro', 'text', x => `${esc(x.cobro)} · ${money(x.cobrado)}`]], r.listado, { onRow: x => apptSheet(x.id), limit: 300 })}</section>
  ${devengo('Devengo: cuenta por fecha del turno, no por fecha de cobro.')}`;
};
VIEWS['reportes.caja'] = async () => {
  const p = periodRange(); const r = await call('reportCaja', { ...p, year: S.year });
  return periodBar() + `<div class="kpis k3"><div class="kpi"><b>${money(r.totals.ingresos)}</b><span>Ingresos</span></div><div class="kpi"><b>${money(r.totals.egresos)}</b><span>Egresos</span></div><div class="kpi hi"><b>${money(r.totals.ganancia)}</b><span>Ganancia</span></div></div>
    <section class="card"><div class="toolbar"><h3 class="grow">Ingresos, egresos y ganancia por mes</h3>${yearSel()}</div>${barChart([{ name: 'Ingresos', color: '#6B6B3B', values: r.months.map(m => m.ingresos) }, { name: 'Egresos', color: '#B5473A', values: r.months.map(m => m.egresos) }, { name: 'Ganancia', color: '#C4A27A', values: r.months.map(m => m.ganancia) }], MONTHS, { fmt: money })}</section>
    <section class="card"><h3>Top 5 gastos por rubro</h3>${top5(r.rubros, x => x.rubro || 'Sin rubro', x => money(x.total), x => x.n + ' gasto(s)')}</section>
    <section class="card"><h3>Ganancia por cuenta contable</h3>${barChart([{ name: 'Ganancia', color: '#6B6B3B', values: r.cuentas.map(c => c.ganancia) }], r.cuentas.map(c => c.cuenta), { height: 180, fmt: money })}
      ${table('cuentasrep', [['cuenta', 'Cuenta'], ['ingresos', 'Ingresos', 'money'], ['egresos', 'Egresos', 'money'], ['ganancia', 'Ganancia', 'money']], r.cuentas, { search: false })}</section>
    ${devengo('por fecha de cobranza.')}`;
};
VIEWS['reportes.ventas'] = async () => {
  const p = periodRange(); const r = await call('reportVentas', { ...p, year: S.year });
  return periodBar() + `<section class="card"><div class="toolbar"><h3 class="grow">Ventas por mes</h3>${yearSel()}</div>${barChart([{ name: 'Facturado', color: '#6B6B3B', values: r.months.map(m => m.facturado) }, { name: 'Cobranzas', color: '#C4A27A', values: r.months.map(m => m.cobranzas) }], MONTHS, { fmt: money })}
      <p class="small">Cantidad de ventas: ${r.months.map((m, i) => m.ventas ? `${MONTHS[i]} ${m.ventas}` : '').filter(Boolean).join(' · ') || '—'}</p></section>
    ${topBlock('vend', 'Top 5 vendedores', () => top5(r.vendedores, x => x.vendedor, x => money(x.total), x => `${x.ventas} venta(s) · ${x.unidades} u`), () => table('vendrep', [['vendedor', 'Vendedor'], ['ventas', 'Ventas', 'num'], ['unidades', 'Unidades', 'num'], ['total', 'Total', 'money']], r.vendedores))}
    ${topBlock('arts', 'Top 5 artículos (por unidades)', () => top5(r.articulos, x => x.articulo, x => x.unidades + ' u', x => `${esc(x.code || '')} · ${money(x.total)}`), () => table('artrep', [['code', 'Código'], ['articulo', 'Artículo'], ['unidades', 'Unidades', 'num'], ['total', 'Total', 'money']], r.articulos))}
    ${topBlock('clis', 'Top 5 clientes (productos)', () => top5(r.clientes, x => x.clienta, x => money(x.total), x => `${x.compras} compra(s) · ${x.unidades} u`), () => table('clivrep', [['clienta', 'Clienta'], ['compras', 'Compras', 'num'], ['unidades', 'Unidades', 'num'], ['total', 'Total', 'money']], r.clientes))}
    ${devengo('por fecha de venta.')}`;
};
