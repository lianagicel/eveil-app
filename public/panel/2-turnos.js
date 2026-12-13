// ===================== HOME: últimas reservas =====================
const svcLine = a => (a.services || []).map(s => esc(s.name)).join(' + ');
function moneyBox(a) {
  if (a.list_total == null) return '';
  const bal = a.balance, balc = a.balance_cash;
  return `<div class="mbox"><div><span>Total</span><b>${money(a.list_total)}</b></div><div><span>Abonado</span><b>${money(a.paid)}</b></div>
    <div class="${bal > 0 ? 'due' : ''}"><span>Resta transf. / MP</span><b>${money(bal)}</b></div><div class="${balc > 0 ? 'due' : ''}"><span>Resta en efectivo</span><b>${money(balc)}</b></div></div>`;
}
function addServiceBar(a, after) {
  const opts = SVCS.filter(s => s.active).map(s => `<option value="${s.id}" data-p="${s.price}">${esc((CATS[s.category] || s.category) + ' · ' + s.name)} (${money(s.price)})</option>`).join('');
  const sid = 'as' + a.id;
  return can('tur.editar') ? `<details class="addsvc"><summary>+ Agregar servicio que se hizo en el momento</summary><div class="row wrap">
    <select id="${sid}_s" onchange="${on(e => { $('#' + sid + '_p').value = e.target.selectedOptions[0].dataset.p; })}"><option value="">Elegí el servicio…</option>${opts}</select>
    <input id="${sid}_p" type="number" placeholder="Precio">
    <button class="primary" onclick="${on(async () => { if (!v(sid + '_s')) return toast('Elegí el servicio', true); await call('addItemPrice', { apptId: a.id, serviceId: Number(v(sid + '_s')), price: num(sid + '_p') }); toast('Servicio agregado'); after ? after() : render(); })}">Agregar</button></div></details>` : '';
}
VIEWS['home.ultimas'] = async () => {
  const [list, rec, bank, wait] = await Promise.all([call('latestBookings', { limit: S.homeN, paidOnly: true }), can('cob.ver') ? call('pendingReceipts') : [], can('cob.crear') ? call('bankChecks') : [], call('waitingDeposits')]);
  const card = a => `<div class="rcard"><div class="rhead"><div class="av">${initials([a.first_name, a.last_name].join(' '))}</div><div class="grow"><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b><br><span class="small muted">${a.ago_min == null ? `Turno #${a.id} · turnera anterior` : 'Reservó ' + ago(a.ago_min)}${a.booked_by === 'cliente' ? ' · autogestión' : ''}</span></div>
      <span class="chip pro">${esc(a.pro_name)}</span></div>
    <div class="rbody" onclick="${on(() => apptSheet(a.id))}"><b>${cap(longDay(a.date))}</b> · ${a.time} · ${a.duration} min ${stChip(a.status)}<br>${svcLine(a)}</div>
    ${moneyBox(a)}${addServiceBar(a)}</div>`;
  const low = can('insumos.admin') ? await call('lowSupplies') : [];
  const adm = can('adm.liquidaciones', 'adm.facturacion') ? await call('adminAlerts') : [];
  const recl = can('menu.whatsapp') ? await call('listComplaints') : [];
  const late = can('menu.turnos', 'menu.semana') ? await call('lateToday') : [];
  const revs = can('menu.whatsapp') ? await call('reviewsPending') : [];
  const revCard = revs.length ? `<section class="card attn"><h3>⭐ ¿Le pedimos reseña? (${revs.length})</h3><p class="small muted">${esc(ST.assistant_name || 'Alba')} le manda el link de reseña de Google y lo del Éveil Club. Mandáselo sólo a las clientas que quieran.</p>${revs.map(r => `<div class="hrow"><span><b>${esc(r.name)}</b>${r.date ? ' · ' + fdate(r.date) : ''}${r.pro ? ' · ' + esc(r.pro) : ''}<br><span class="small">${esc(r.svc)}</span></span>
    <span class="row"><button class="mini primary" onclick="${on(async () => { await call('reviewDecide', { id: r.id, ok: true }); toast('Se lo manda en un ratito'); render(); })}">Mandar</button><button class="mini" onclick="${on(async () => { await call('reviewDecide', { id: r.id, ok: false }); render(); })}">No mandar</button></span></div>`).join('')}</section>` : '';
  const tom = can('tur.recordatorio_wa') && !noContact() && ST.reminder_enabled !== false && (!ST.wa_live || !ST.wa_tpl_recordatorio || ST.wa_test_mode) ? await call('tomorrowReminders') : [];
  const tomRow = a => `<div class="hrow"><span><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b> · ${a.time} · ${esc(a.pro_name)}<br><span class="small">${svcLine(a)}${a.email_auto ? ' · ✉️ le llega por mail también' : ''}</span></span>
    ${a.reminded_at ? '<span class="chip">✓ Enviado</span>' : `<button class="mini primary" onclick="${on(async () => { const r = await call('manualReminder', a.id); window.open(r.url, '_blank'); render(); })}">Mandar por WhatsApp</button>`}</div>`;
  const tomPend = tom.filter(a => !a.reminded_at).length;
  const tomCard = tom.length ? `<section class="card ${tomPend ? 'attn' : ''}"><h3>🔔 Recordatorios de mañana (${tomPend ? tomPend + ' por mandar' : 'todos enviados'})</h3><p class="small muted">Tocás el botón, se abre WhatsApp con el mensaje ya escrito y lo mandás desde el celular del local.</p>${tom.map(tomRow).join('')}</section>` : '';
  const lateCard = late.length ? `<section class="card attn"><h3>⏰ Avisos de demora de hoy</h3>${late.map(a => `<div class="hrow"><span><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b> · ${a.time} con ${esc(a.pro_name)} · ${esc(a.late_note)}</span><button class="mini" onclick="${on(() => apptSheet(a.id))}">Ver</button></div>`).join('')}</section>` : '';
  const reclCard = recl.length ? `<section class="card attn" style="border-color:var(--bad)"><h3>Reclamos abiertos (${recl.length})</h3>${recl.map(k => complaintRow(k)).join('')}</section>` : '';
  const admCard = adm.length ? `<section class="card attn"><h3>Administración</h3>${adm.map(x => `<div class="hrow"><span>${esc(x.text)}</span><button class="mini primary" onclick="${on(() => { S.sec = 'adm'; S.sub = x.kind === 'liq' ? 'liquidaciones' : 'facturacion'; if (x.pro_id) S.liqPro = x.pro_id; render(); })}">${x.kind === 'liq' ? 'Liquidar' : 'Revisar'}</button></div>`).join('')}</section>` : '';
  const lowCard = low.length ? `<section class="card attn"><h3>Insumos para reponer (${low.length})</h3><p class="small">${low.map(s => `<b>${esc(s.name)}</b>: quedan ${s.stock} cerrados${s.in_use ? `, ${s.in_use} en uso` : ''}`).join(' · ')}</p><button class="mini" onclick="${on(() => { S.sec = 'insumos'; S.sub = 'stock'; render(); })}">Ver insumos</button></section>` : '';
  const bankCard = bank.length ? `<section class="card attn"><h3>Señas que acreditó ${esc(ST.assistant_name || 'Alba')}: chequealas en el banco (${bank.length})</h3><p class="small muted">Leyó el comprobante, coincidía todo y confirmó el turno. Fijate que la plata haya entrado.</p>${bank.map(a => `<div class="hrow"><span><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b> · ${fdate(a.date)} ${a.time}<br><span class="small">${money(a.op_amount)} · operación ${esc(a.op || '')}</span></span>
      <span class="row">${a.file ? `<button class="mini ghost" onclick="${on(() => showFile(a.file))}">Ver</button>` : ''}<button class="mini primary" onclick="${on(async () => { await call('bankChecked', { id: a.id, ok: true }); render(); })}">Entró ✓</button><button class="mini danger" onclick="${on(() => confirmBox('¿No entró la plata? El turno vuelve a pendiente de seña.', 'No entró', async () => { await call('bankChecked', { id: a.id, ok: false }); render(); }))}">No entró</button></span></div>`).join('')}</section>` : '';
  const left = m => m <= 0 ? 'por liberarse' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`;
  const waitRow = a => { const now = clock?.abs ?? null; const toRel = a.release_at != null && now != null ? a.release_at - now : null; const toRes = a.rescue_at != null && now != null ? a.rescue_at - now : null;
    const state = a.rescue_done ? `💬 ${esc(ST.assistant_name || 'Alba')} ya le escribió` : toRes != null && toRes > 0 ? `${esc(ST.assistant_name || 'Alba')} le escribe en ${left(toRes)}` : '';
    return `<div class="hrow"><span><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b> · ${cap(longDay(a.date))} ${a.time} · ${esc(a.pro_name)}<br><span class="small">${svcLine(a)} · seña ${money(Math.max(0, a.deposit_amount - (a.paid || 0)))}${a.ago_min != null ? ' · reservó ' + ago(a.ago_min) : ''}</span><br>
      <span class="small muted">${state}${state && toRel != null ? ' · ' : ''}${toRel != null ? `el horario se libera en <b>${left(toRel)}</b> si no paga` : 'el horario queda guardado hasta que pague'}</span></span>
      <button class="mini" onclick="${on(() => apptSheet(a.id))}">Ver</button></div>`; };
  const waitCard = wait.length ? `<section class="card" style="border-style:dashed"><h3>⏳ Esperando seña (${wait.length})</h3><p class="small muted">Todavía no son turnos dados: el horario queda reservado mientras pagan. Si no pagan, ${esc(ST.assistant_name || 'Alba')} les escribe y después el horario se libera solo.</p>${wait.map(waitRow).join('')}</section>` : '';
  // Números del mes arriba de todo (ticket promedio y comparación con el mes anterior)
  const mb = can('adm.tablero') ? await call('monthBoard').catch(() => null) : null;
  const pt = mb && mb.vs_anterior.turnos ? Math.round(mb.vs_anterior.ingresos / mb.vs_anterior.turnos) : 0;
  const tdiff = mb && pt ? Math.round((mb.ticket - pt) / pt * 100) : null;
  const kpiCard = mb ? `<div class="kpis k3"><div class="kpi hi"><b>${money(mb.ticket)}</b><span>Ticket promedio del mes${tdiff != null ? ` · <b class="${tdiff < 0 ? 'red' : ''}">${tdiff > 0 ? '▲' : tdiff < 0 ? '▼' : '='} ${Math.abs(tdiff)}%</b> vs mes anterior (${money(pt)})` : ''}</span></div><div class="kpi"><b>${money(mb.ingresos)}</b><span>Ingresos del mes${mb.vs_anterior.ingresos_pct != null ? ` · ${mb.vs_anterior.ingresos_pct > 0 ? '▲' : mb.vs_anterior.ingresos_pct < 0 ? '▼' : '='} ${Math.abs(mb.vs_anterior.ingresos_pct)}%` : ''}</span></div><div class="kpi"><b>${mb.turnos}</b><span>Turnos realizados${mb.ausentes ? ` · ${mb.ausentes} no vinieron` : ''}</span></div></div>` : '';
  return kpiCard + reclCard + tomCard + revCard + lateCard + admCard + lowCard + bankCard + waitCard + `${rec.length ? `<section class="card attn"><h3>Comprobantes de seña por verificar (${rec.length})</h3>${rec.map(a => `<div class="hrow"><span><b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b> · ${fdate(a.date)} ${a.time} · ${esc(a.pro_name)}<br><span class="small">Seña ${money(a.deposit_amount)}</span></span>
      <span class="row">${a.file ? `<button class="mini ghost" onclick="${on(() => showFile(a.file))}">Ver</button>` : ''}<button class="mini primary" onclick="${on(async () => { await call('acceptReceipt', { id: a.id }); toast('Seña acreditada: turno confirmado'); render(); })}">Acreditar</button>
      <button class="mini danger" onclick="${on(async () => { await call('rejectReceipt', { id: a.id, reason: 'No coincide' }); toast('Comprobante rechazado'); render(); })}">Rechazar</button></span></div>`).join('')}</section>` : ''}
    <div class="toolbar"><h2 class="grow">Últimas reservas</h2>${can('tur.editar') ? `<button class="primary" onclick="${on(() => newAppt())}">+ Nuevo turno</button>` : ''}</div>
    <div class="rgrid">${list.map(card).join('') || '<p class="muted">Todavía no hay reservas.</p>'}</div>
    ${list.length >= S.homeN ? `<button class="ghost wide" onclick="${on(() => { S.homeN += 20; render(); })}">Ver más</button>` : ''}`;
};

// ===================== TURNOS: agenda diaria / semana =====================
VIEWS['turnos.agenda'] = async () => {
  const pros = PROS.filter(p => p.active || p.id === S.pro);
  const head = `<div class="toolbar"><button onclick="${on(() => { S.date = addDays(S.date, S.view === 'semana' ? -7 : -1); render(); })}">◀</button><input type="date" value="${S.date}" onchange="${on(e => { S.date = e.target.value; render(); })}">
    <button onclick="${on(() => { S.date = addDays(S.date, S.view === 'semana' ? 7 : 1); render(); })}">▶</button><button class="ghost" onclick="${on(() => { S.date = clock.date; render(); })}">Hoy</button>
    <select onchange="${on(e => { S.pro = Number(e.target.value); render(); })}">${pros.map(p => `<option value="${p.id}" ${S.pro === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <button class="ghost" title="Refrescar" onclick="${on(render)}">⟳</button>
    <button class="ghost" onclick="${on(() => { S.view = S.view === 'semana' ? 'dia' : 'semana'; render(); })}">${S.view === 'semana' ? 'Vista día' : 'Vista semana'}</button>
    ${can('tur.editar') ? `<button class="primary" onclick="${on(() => newAppt({ pro: S.pro, date: S.date }))}">+</button>` : ''}</div>`;
  if (S.view === 'semana') return head + await weekView();
  const d = await call('dayView', S.pro, S.date);
  const rows = []; const win = d.windows;
  if (!win.length) rows.push(`<div class="tl closed">Cerrado · no atiende este día</div>`);
  else rows.push(`<div class="tl closed">Cerrado hasta inicio de jornada (${win[0].from})</div>`);
  // línea de tiempo: turnos y huecos disponibles en orden
  const items = [...d.appts.map(a => ({ t: a.start_min, a })), ...groupFree(d.free, d.pro.slot_step).map(g => ({ t: g[0].start, g })), ...d.breaks.map(b => ({ t: b.start, b }))].sort((x, y) => x.t - y.t || (x.a ? -1 : 1));
  for (const it of items) {
    if (it.b) rows.push(`<div class="tl closed">Cerrado / Descanso · ${it.b.from} a ${it.b.to}</div>`);
    else if (it.g) rows.push(`<div class="tl free"><span class="small muted">DISPONIBLE</span><div class="freegrid">${it.g.map(f => `<button class="slotb" ${can('tur.editar') ? `onclick="${on(() => newAppt({ pro: S.pro, date: S.date, time: f.time }))}"` : 'disabled'}>${f.time}</button>`).join('')}</div></div>`);
    else rows.push(apptRow(it.a));
  }
  if (win.length) rows.push(`<div class="tl closed">Cerrado desde ${win[win.length - 1].to}</div>`);
  return head + `<h3>${cap(longDay(S.date))} · ${esc(d.pro?.name || '')}</h3><div class="timeline">${rows.join('')}</div>`;
};
function groupFree(free, step) { const g = []; for (const f of free) { const l = g[g.length - 1]; if (l && f.start - l[l.length - 1].start === step) l.push(f); else g.push([f]); } return g; }
function apptRow(a) {
  const sel = can('tur.editar', 'tur.falta') ? `<select class="stsel" onclick="event.stopPropagation()" onchange="${on(async e => { const s = e.target.value; if (s === 'realizado') return cobrar(a.id, true); const r = await call('setStatus', a.id, s); if (!r.ok) toast(REASON[r.reason] || r.reason, true); render(); })}">
    ${Object.keys(ST.estados).filter(k => can('tur.editar') || k === a.status || k === 'ausente').map(k => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${esc(stTitle(k))}</option>`).join('')}</select>` : stChip(a.status);
  const money3 = a.list_total != null ? `<div class="m3"><span>PRECIO <b>${money(a.list_total)}</b></span><span>COBRANZA <b>${money(a.paid)}</b></span><span class="${a.balance > 0 ? 'red' : ''}">SALDO <b>${money(a.balance)}</b></span></div>` : '';
  const hold = a.status === 'pendiente_sena' && !a.deleted_at;
  return `<div class="tl appt${hold ? ' hold' : ''}" style="border-left-color:${(ST.estados[a.status] || {}).color}"><div class="tt">${a.time}<br><span class="small muted">${a.end_min - a.start_min} min</span></div>
    <div class="grow" onclick="${on(() => apptSheet(a.id))}">${hold ? '<span class="chip warn">⏳ Esperando seña · horario guardado</span><br>' : ''}<b>${esc([a.first_name, a.last_name].filter(Boolean).join(' '))}</b><br><span class="small">${esc(a.service_name)}${(a.items || []).map(i => ' + ' + esc(i.name)).join('')}</span>${money3}${a.receipt_pending ? '<br><span class="chip warn">Comprobante por verificar</span>' : ''}</div>
    <div class="acts">${sel}<div class="row"><button class="ico" title="Ver ficha del turno" onclick="${on(() => apptSheet(a.id))}">📄</button>${!noContact() && can('menu.clientes') ? `<button class="ico" title="Ver clienta" onclick="${on(() => openClient(a.client_id))}">👤</button>` : ''}${can('cob.crear') && a.list_total != null ? `<button class="ico" title="Cobrar" onclick="${on(() => cobrar(a.id))}">💲</button>` : ''}</div></div></div>`;
}
async function weekView() {
  const mon = addDays(S.date, -((wd(S.date) + 6) % 7)); const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const list = (await call('agendaRange', mon, days[6])).filter(a => a.pro_id === S.pro && !a.deleted_at);
  return `<div class="week">${days.map(d => `<div class="wcol ${d === clock.date ? 'today' : ''}"><div class="wh" onclick="${on(() => { S.date = d; S.view = 'dia'; render(); })}">${WD[wd(d)]} ${Number(d.slice(8))}</div>
    ${list.filter(a => a.date === d).map(a => `<div class="wa2" style="border-left-color:${(ST.estados[a.status] || {}).color}" onclick="${on(() => apptSheet(a.id))}"><b>${a.time}</b> ${esc(a.first_name || '')}<br><span class="small">${esc(a.service_name)}</span></div>`).join('') || '<span class="small muted">—</span>'}</div>`).join('')}</div>`;
}

// ---------- ficha del turno ----------
async function apptSheet(id) {
  const a = await call('apptFull', id); const show = a.list_total != null;
  modal(`<h2>Turno #${a.id}</h2>
    <div class="grid2"><span>Clienta</span><b>${esc(a.client.name)}${a.client.dni ? ' · DNI ' + esc(a.client.dni) : ''}</b>
    <span>Agenda</span><b>${esc(a.pro_name)}</b><span>Fecha y hora</span><b>${fdate(a.date)} ${a.time} · ${a.duration} min</b>
    <span>Reservado el</span><b>${esc(a.created_label)}</b><span>Reservado por</span><b>${esc(a.booked_label)}</b><span>Veces reprogramado</span><b>${a.reschedules || 0}</b>
    <span>Seña</span><b>${a.deposit_amount ? (a.deposit_paid ? 'Confirmado' : 'Pendiente') + ' · ' + money(a.deposit_amount) : 'No requiere'}</b><span>Asistencia</span><b>${stChip(a.status)}</b>
    ${a.repeat_group ? `<span>Repetición</span><b>Serie ${esc(a.repeat_group)}</b>` : ''}</div>
    ${!noContact() && a.client.phone ? `<p>${wa(a.client.phone)} ${can('tur.recordatorio_wa') ? `<button class="mini" onclick="${on(async () => { const r = await call('manualReminder', a.id); window.open(r.url, '_blank'); })}">Enviar recordatorio por WhatsApp</button>` : ''}</p>` : ''}
    <h4>Servicios incluidos</h4>${a.services.map(s => `<div class="hrow"><span>${esc(s.name)}</span>${show ? `<span>${money(s.price)} ${s.item_id && can('tur.editar') ? `<button class="mini ghost" onclick="${on(async () => { await call('removeItem', s.item_id); apptSheet(id); render(); })}">✕</button>` : ''}</span>` : ''}</div>`).join('')}
    ${show ? addServiceBar(a, () => { apptSheet(id); render(); }) : ''}
    ${beforeBox(a)}
    <h4>Observaciones del turno</h4><div class="obs">${richView(a.team_notes) || '<span class="muted small">Sin observaciones</span>'}</div>
    <h4>Observaciones de la clienta</h4>${(a.notes || []).slice(0, 4).map(n => `<div class="note"><span class="small muted">${n.date} · ${esc(n.author || '')}</span><div>${esc(n.text)}</div></div>`).join('') || '<p class="small muted">Sin observaciones.</p>'}
    ${can('tur.editar', 'menu.clientes') && !a.deleted_at ? `<div class="row"><input id="as_note" placeholder="Agregar observación (ej.: se opera, vuelve a retirar en 3 días)"><button class="mini" onclick="${on(async () => { const r = await call('addNote', { clientId: a.client_id, appointmentId: a.id, text: v('as_note') }); if (!r.ok) return; toast('Observación guardada'); if (r.suggestions.length && can('menu.clientes')) suggestModal({ id: a.client_id }, r.id, r.suggestions, v('as_note')); else apptSheet(id); })}">Guardar</button></div>` : ''}
    ${show ? `<h4>Cobranzas</h4><div class="grid2"><span>Precio del turno</span><b>${money(a.list_total)}</b><span>Pagado</span><b>${money(a.paid)}</b><span>Pendiente (transf. / MP)</span><b class="${a.balance ? 'red' : ''}">${money(a.balance)}</b><span>Pendiente en efectivo</span><b>${money(a.balance_cash)}</b></div>
      <div class="tscroll"><table class="tbl"><thead><tr><th>Fecha</th><th>Hora</th><th>Operador</th><th>Cuenta</th><th>Comprobante</th><th class="r">Importe</th><th></th></tr></thead><tbody>
      ${a.payments.map(p => `<tr><td>${fdate(p.date)}</td><td>${p.time}</td><td>${esc(p.operator || '')}</td><td>${esc(p.account_name)}${p.kind === 'propina' ? ' · propina' : p.kind === 'sena' ? ' · seña' : ''}</td><td>${p.file ? `<button class="mini ghost" onclick="${on(() => showFile(p.file))}">Ver</button>` : ''}</td><td class="r">${money(p.amount)}</td>
        <td>${can('cob.borrar') ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Borrar este cobro?', 'Borrar', async () => { await call('deletePayment', { id: p.id }); render(); }))}">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Sin cobros</td></tr>'}</tbody></table></div>
      ${a.receipts.length ? `<p class="small">Comprobantes subidos: ${a.receipts.map(f => `<button class="mini ghost" onclick="${on(() => showFile(f.id))}">${fdate(absDate(f.created_at))}</button>`).join(' ')}</p>` : ''}
      ${can('cob.crear') && !a.deleted_at ? `<button class="primary" onclick="${on(() => cobrar(a.id))}">Registrar cobro</button>` : ''}` : ''}
    <details><summary>Historial de cambios (${a.log.length})</summary>${a.log.map(l => `<p class="small">${fdate(l.date)} ${l.time} · <b>${esc(l.who)}</b> · ${esc(l.action)} ${esc(l.detail || '')}</p>`).join('') || '<p class="small muted">Sin cambios registrados</p>'}</details>
    <div class="row">${can('tur.editar') && !a.deleted_at ? `<button onclick="${on(() => editAppt(a))}">Editar</button>` : ''}${can('tur.borrar') && !a.deleted_at ? `<button class="danger" onclick="${on(() => confirmBox('¿Cancelar este turno? Libera el horario y pasa a Turnos eliminados.', 'Cancelar turno', async () => { await call('cancelAppt', { id: a.id }); toast('Turno cancelado'); render(); }))}">Cancelar</button>` : ''}</div>`, true);
}
// ---------- cobrar ----------
async function cobrar(id, markDone = false) {
  const [a, accs] = await Promise.all([call('apptFull', id), call('listAccounts')]);
  const sug = acc => acc === 'efectivo' ? a.balance_cash : a.balance;
  modal(`<h2>Cobrar · ${esc(a.client.name)}</h2>${moneyBox(a)}
    <div class="row"><label>Cuenta<select id="cb_acc" onchange="${on(e => { $('#cb_amt').value = sug(e.target.value); $('#cb_giftbox').style.display = e.target.value === 'giftcard' ? 'flex' : 'none'; })}">${accs.filter(x => x.active).map(x => `<option value="${x.key}">${esc(x.name)}</option>`).join('')}</select></label>
    <label>Importe<input id="cb_amt" type="number" value="${sug(accs[0]?.key || 'efectivo')}"></label></div>
    <div id="cb_giftbox" style="display:none" class="row"><input id="cb_code" placeholder="Código de la gift card (EVEIL-XXXX-XXXX)"><button class="mini" onclick="${on(async () => { const r = await call('checkGift', v('cb_code')); $('#cb_gmsg').textContent = r.ok ? `Saldo disponible: ${money(r.balance)}` : ({ NO_EXISTE: 'No existe ese código', YA_USADA: 'Ya está usada', VENCIDA: 'Está vencida', NO_ACTIVA: 'No está activa' }[r.reason]); })}">Verificar</button></div><p id="cb_gmsg" class="small"></p>
    <label>Comprobante (opcional)<input id="cb_file" type="file" accept="image/*,application/pdf"></label>
    <details><summary>¿La clienta dejó propina?</summary><p class="small muted">No se pide: sólo si la clienta quiere dejarla, en el local.</p><input id="cb_tip" type="number" placeholder="Propina (opcional)"></details>
    <label class="inline"><input id="cb_done" type="checkbox" ${markDone || a.status !== 'realizado' ? 'checked' : ''} ${a.status === 'realizado' ? 'disabled' : ''}> Marcar como ${esc(stTitle('realizado'))}</label>
    <button class="primary" onclick="${on(async () => { const f = $('#cb_file').files[0]; const receipt = f ? await fileToDataURL(f) : null;
      const r = v('cb_acc') === 'giftcard' ? await call('redeemGift', { code: v('cb_code'), appointment_id: id, amount: num('cb_amt') }) : await call('addCobro', { appointment_id: id, amount: num('cb_amt') || 0, account: v('cb_acc'), receipt, tip: num('cb_tip') || 0 }); if (!r.ok) return toast(REASON[r.reason] || ({ NO_EXISTE: 'No existe ese código', YA_USADA: 'La gift card ya está usada', VENCIDA: 'La gift card está vencida' })[r.reason] || r.reason, true);
      if (v('cb_done') && a.status !== 'realizado') await call('setStatus', id, 'realizado'); toast('Cobro registrado'); closeModal(); render(); })}">Registrar cobro</button>`);
}

// ---------- nuevo turno, paso a paso ----------
async function newAppt(pre = {}) {
  const N = window._na = { client: pre.client || null, date: pre.date || S.date || clock.date, pro: pre.pro || S.pro, svcs: pre.svcs || [], time: pre.time || null, dur: null, price: null };
  drawNew();
}
async function drawNew() {
  const N = window._na; const pros = PROS.filter(p => p.active);
  const sel = N.svcs.map(id => SVCS.find(s => s.id === id)).filter(Boolean);
  const autoDur = sel.reduce((t, s) => t + s.duration, 0) + ((PROS.find(p => p.id === N.pro) || {}).extra_min || 0), autoPrice = sel.reduce((t, s) => t + s.price, 0);
  const dur = N.dur || autoDur, price = N.price ?? autoPrice;
  let times = []; if (N.pro && sel.length && N.date) times = await call('freeTimes', { proId: N.pro, date: N.date, duration: dur, ignoreLead: false });
  const okPros = sel.length ? await call('prosFor', N.svcs) : pros;
  modal(`<h2>Nuevo turno</h2>
    <h4>1 · Clienta</h4>${N.client ? `<div class="hrow"><b>${esc(N.client.name)}</b>${N.client.dni ? `<span class="small">DNI ${esc(N.client.dni)}</span>` : ''}<button class="mini ghost" onclick="${on(() => { N.client = null; drawNew(); })}">Cambiar</button></div>`
      : `<input id="na_q" placeholder="Buscar por nombre o DNI" autocomplete="off" oninput="${on(e => searchCl(e.target.value))}"><div id="na_res"></div>`}
    <h4>2 · Fecha</h4><input type="date" value="${N.date}" onchange="${on(e => { N.date = e.target.value; N.time = null; drawNew(); })}">
    <h4>3 · Agenda</h4><div class="prolist">${pros.map(p => `<button class="${N.pro === p.id ? 'primary' : ''} ${okPros.some(x => x.id === p.id) ? '' : 'dim'}" onclick="${on(() => { N.pro = p.id; N.time = null; drawNew(); })}">${p.image ? `<img src="${p.image}">` : `<span class="av sm">${initials(p.name)}</span>`} ${esc(p.name)}<br><span class="small muted">${esc(p.branch || '')}</span></button>`).join('')}</div>
    <h4>4 · Servicios</h4><input placeholder="Buscar servicio…" oninput="${on(e => { const q = e.target.value.toLowerCase(); $$('.svcopt').forEach(o => o.style.display = o.dataset.n.includes(q) ? '' : 'none'); })}">
    <div class="svcpick">${SVCS.filter(s => s.active).map(s => `<label class="inline svcopt" data-n="${esc((s.name + ' ' + (CATS[s.category] || '')).toLowerCase())}"><input type="checkbox" ${N.svcs.includes(s.id) ? 'checked' : ''} onchange="${on(e => { N.svcs = e.target.checked ? [...N.svcs, s.id] : N.svcs.filter(x => x !== s.id); N.dur = null; N.price = null; N.time = null; drawNew(); })}">
      <span class="grow">${esc(s.name)} <span class="small muted">${esc(CATS[s.category] || '')}</span></span><span class="small">${money(s.price)} · ${s.duration}'</span></label>`).join('')}</div>
    <h4>5 · Duración y precio</h4><div class="row"><label>Duración (min)<input type="number" value="${dur}" onchange="${on(e => { N.dur = Number(e.target.value) || null; N.time = null; drawNew(); })}"></label><label>Precio<input type="number" value="${price}" onchange="${on(e => { N.price = e.target.value === '' ? null : Number(e.target.value); })}"></label></div>
    <h4>6 · Horario</h4>${!sel.length ? '<p class="small muted">Elegí servicios para ver los horarios libres.</p>' : times.length ? `<div class="freegrid">${times.map(t => `<button class="slotb ${N.time === t.time ? 'primary' : ''}" onclick="${on(() => { N.time = t.time; drawNew(); })}">${t.time}</button>`).join('')}</div>` : '<p class="warn small">No hay huecos libres que alcancen para esa duración ese día.</p>'}
    <h4>7 · Observaciones</h4>${richEditor('na_obs', N.obs || '')}
    <h4>8 · Repetir el turno</h4><div class="row"><label>Cada<select id="na_every"><option value="">No repetir</option><option value="7">1 semana</option><option value="14">2 semanas</option><option value="21">3 semanas</option><option value="28">4 semanas</option></select></label><label>Veces<input id="na_cnt" type="number" value="4" min="1" max="26"></label>
      <button onclick="${on(async () => { if (!N.time || !v('na_every')) return toast('Elegí horario y frecuencia', true); const r = await call('checkRepeat', { proId: N.pro, start: toAbs(N.date, N.time), duration: dur, everyDays: Number(v('na_every')), count: Number(v('na_cnt')) });
        $('#na_rep').innerHTML = r.map(x => `<span class="chip ${x.ok ? 'ok' : 'bad'}">${fdate(x.date)} ${x.time} ${x.ok ? '✓' : '✗ ocupado'}</span>`).join(' '); })}">Verificar fechas</button></div><div id="na_rep"></div>
    <button class="primary wide" onclick="${on(async () => { N.obs = richVal('na_obs'); if (!N.client) return toast('Elegí la clienta', true); if (!sel.length) return toast('Elegí al menos un servicio', true); if (!N.time) return toast('Elegí el horario', true);
      const q = { clientId: N.client.id, serviceIds: N.svcs, proId: N.pro, start: toAbs(N.date, N.time), duration: dur, price, notes: N.obs, repeat: v('na_every') ? { everyDays: Number(v('na_every')), count: Number(v('na_cnt')) } : null };
      const r = await call(q.repeat ? 'bookRepeat' : 'bookMulti', q); if (!r.ok) return toast(REASON[r.reason] || r.reason, true);
      const fails = (r.series || []).filter(x => !x.ok); toast('Turno creado' + (r.series ? ` · ${r.series.filter(x => x.ok).length} en la serie` : '') + (fails.length ? ` · ${fails.length} fecha(s) ocupada(s)` : '')); closeModal(); S.date = N.date; S.pro = N.pro; render(); })}">Guardar turno</button>`, true);
}
async function searchCl(q) {
  const box = $('#na_res'); if (!box) return; if (q.trim().length < 2) { box.innerHTML = ''; return; }
  const l = await call('searchClients', q); const N = window._na;
  box.innerHTML = l.slice(0, 8).map(c => `<div class="hrow pick" data-id="${c.id}"><span><b>${esc(c.name)}</b> ${c.dni ? `<span class="small muted">DNI ${esc(c.dni)}</span>` : ''}</span><span class="small muted">elegir</span></div>`).join('')
    + `<div class="hrow pick" data-new="1"><span>➕ Crear «${esc(q)}»</span></div>`;
  box.querySelectorAll('.pick').forEach(el => el.onclick = async () => {
    if (el.dataset.new) { modal(`<h2>Nueva clienta</h2><div class="row"><label>Nombre<input id="nc_f" value="${esc(q.split(' ')[0])}"></label><label>Apellido<input id="nc_l" value="${esc(q.split(' ').slice(1).join(' '))}"></label></div>
        <div class="row"><label>WhatsApp<input id="nc_p" inputmode="tel" placeholder="11 1234 5678"></label><label>DNI<input id="nc_d" inputmode="numeric"></label></div><div class="row"><label>Email<input id="nc_e" type="email"></label><label>Nacimiento<input id="nc_b" type="date"></label></div>
        <button class="primary" onclick="${on(async () => { const r = await call('createClient', { first_name: v('nc_f'), last_name: v('nc_l'), phone: v('nc_p'), dni: v('nc_d'), email: v('nc_e'), birthdate: v('nc_b') }); N.client = { id: r.id, name: v('nc_f') + ' ' + v('nc_l'), dni: v('nc_d') }; drawNew(); })}">Crear y seguir</button>`, true); return; }
    const c = l.find(x => x.id === Number(el.dataset.id)); N.client = c; drawNew();
  });
}
async function editAppt(a) {
  const N = window._na = { edit: a.id, client: { id: a.client_id, name: a.client.name }, date: a.date, pro: a.pro_id, svcs: a.services.map(s => s.service_id), time: a.time };
  const sel = () => N.svcs.map(id => SVCS.find(s => s.id === id));
  const draw = async () => {
    const dur = N.dur || (a.duration), times = await call('freeTimes', { proId: N.pro, date: N.date, duration: dur, ignoreLead: true, excludeAppt: a.id });
    if (N.date === a.date && N.pro === a.pro_id && !times.some(t => t.time === a.time)) times.unshift({ time: a.time });
    modal(`<h2>Editar turno #${a.id}</h2><p><b>${esc(a.client.name)}</b></p>
      <div class="row"><label>Fecha<input type="date" value="${N.date}" onchange="${on(e => { N.date = e.target.value; draw(); })}"></label><label>Agenda<select onchange="${on(e => { N.pro = Number(e.target.value); draw(); })}">${PROS.filter(p => p.active).map(p => `<option value="${p.id}" ${N.pro === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
      <div class="row"><label>Duración (min)<input id="ea_dur" type="number" value="${dur}" onchange="${on(e => { N.dur = Number(e.target.value); draw(); })}"></label><label>Precio total<input id="ea_price" type="number" value="${N.price ?? a.list_total}" onchange="${on(e => { N.price = Number(e.target.value); })}"></label></div>
      <h4>Horario</h4><div class="freegrid">${times.map(t => `<button class="slotb ${N.time === t.time ? 'primary' : ''}" onclick="${on(() => { N.time = t.time; draw(); })}">${t.time}</button>`).join('') || '<span class="warn small">Sin huecos ese día</span>'}</div>
      <h4>Observaciones</h4>${richEditor('ea_obs', N.obs ?? a.team_notes)}
      <button class="primary wide" onclick="${on(async () => { const r = await call('editAppt', { id: a.id, proId: N.pro, start: toAbs(N.date, N.time), duration: num('ea_dur'), price: num('ea_price'), notes: richVal('ea_obs') }); if (!r.ok) return toast(REASON[r.reason] || r.reason, true); toast('Turno actualizado'); closeModal(); render(); })}">Guardar cambios</button>`, true);
  };
  draw();
}

// ===================== SERVICIOS =====================
VIEWS['turnos.servicios'] = async () => {
  const f = S.svf = S.svf || { vis: 'ambos', info: 'ambos', q: '' }; const edit = can('ajustes.general');
  const svcs = (await call('listServices', true)).filter(s => s.active || s.category === 'cosmetologia');
  const rows = svcs.filter(s => (f.vis === 'ambos' || (f.vis === 'si') === !!s.visible) && (f.info === 'ambos' || (f.info === 'si') === !!s.more_info)).map(s => ({ ...s, cat: CATS[s.category] || s.category }));
  return `<div class="toolbar"><label>Visible<select onchange="${on(e => { f.vis = e.target.value; render(); })}">${[['ambos', 'Ambos'], ['si', 'Sí'], ['no', 'No']].map(([k, l]) => `<option value="${k}" ${f.vis === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Más info<select onchange="${on(e => { f.info = e.target.value; render(); })}">${[['ambos', 'Ambos'], ['si', 'Sí'], ['no', 'No']].map(([k, l]) => `<option value="${k}" ${f.info === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${edit ? `<button class="primary" onclick="${on(() => editSvc({ category: 'manos', name: '', price: 0, duration: 60, active: 1, visible: 1, more_info: 0 }))}">+ Servicio</button><button onclick="${on(catsModal)}">Categorías</button><button onclick="${on(bulkPriceModal)}">Modificar precios</button>` : ''}</div>
    ${table('servicios', [['visible', 'Visible', 'text', r => r.visible ? '✓' : '—'], ['image', 'Imagen', 'text', r => r.image ? `<img class="thumb" src="${r.image}">` : ''], ['cat', 'Categoría'], ['name', 'Nombre', 'text', r => esc(r.name) + (r.example_fields ? ' <span class="chip warn">a confirmar</span>' : '') + (r.active ? '' : ' <span class="chip">fuera de catálogo</span>')], ['price', 'Precio', 'money'], ['duration', 'Tiempo', 'num', r => r.duration + ' min'],
      ['acc', '', 'text', r => edit ? `<button class="mini ghost" onclick="${on(() => editSvc(r))}">Editar</button>` : '']], rows, { onRow: edit ? editSvc : null })}`;
};
function editSvc(s) {
  modal(`<h2>${s.id ? 'Editar servicio' : 'Nuevo servicio'}</h2>
    <div class="row"><label>Categoría<select id="s_cat">${Object.entries(CATS).map(([k, l]) => `<option value="${k}" ${s.category === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Nombre<input id="s_name" value="${esc(s.name)}"></label></div>
    <div class="row"><label>Precio<input id="s_price" type="number" value="${s.price}"></label><label>Duración (min)<input id="s_dur" type="number" value="${s.duration}"></label></div>
    <label>Imagen</label><div class="row"><span id="s_imgp">${s.image ? `<img class="thumb lg" src="${s.image}">` : '<span class="muted small">Sin imagen</span>'}</span><button class="mini" onclick="${on(() => pickImage(d => { window._simg = d; $('#s_imgp').innerHTML = `<img class="thumb lg" src="${d}">`; }))}">Elegir imagen</button>${s.image ? `<button class="mini ghost" onclick="${on(() => { window._simg = ''; $('#s_imgp').innerHTML = '<span class="muted small">Sin imagen</span>'; })}">Quitar</button>` : ''}</div>
    <label>Texto adicional (descripción)</label>${richEditor('s_desc', s.description)}
    <label>Indicaciones para el recordatorio (ej.: "Traé ojotas")<input id="s_prep" value="${esc(s.prep_text || '')}"></label>
    <div class="row"><label class="inline"><input id="s_vis" type="checkbox" ${s.visible ? 'checked' : ''}> Visible para clientes</label><label class="inline"><input id="s_info" type="checkbox" ${s.more_info ? 'checked' : ''}> Más info</label><label class="inline"><input id="s_act" type="checkbox" ${s.active ? 'checked' : ''}> Activo</label></div>
    <details><summary>Mantenimiento y asistente</summary><div class="row"><label>Ciclo (días)<input id="s_cyc" type="number" value="${s.cycle_days ?? ''}"></label><label>Amarillo desde<input id="s_yel" type="number" value="${s.yellow_day ?? ''}"></label><label>Aviso el día<input id="s_not" type="number" value="${s.notice_day ?? ''}"></label></div>
      <label>Cómo lo puede escribir la clienta (separado por comas)<input id="s_al" value="${esc(s.aliases || '')}"></label><label>Nivel de nail art (0-3)<input id="s_na" type="number" value="${s.nail_art_level || 0}"></label><label>Datos a confirmar (vaciar cuando estén OK)<input id="s_ex" value="${esc(s.example_fields || '')}"></label></details>
    <button class="primary wide" onclick="${on(async () => { window._simg = window._simg; const o = { id: s.id, category: v('s_cat'), name: v('s_name'), price: num('s_price'), duration: num('s_dur'), description: richVal('s_desc'), visible: v('s_vis'), more_info: v('s_info'), active: v('s_act'),
      prep_text: v('s_prep'), cycle_days: num('s_cyc'), yellow_day: num('s_yel'), notice_day: num('s_not'), aliases: v('s_al'), nail_art_level: num('s_na') || 0, example_fields: v('s_ex'), sort: s.sort ?? 999 };
      if (window._simg !== undefined) o.image = window._simg || null; await call('saveService', o); window._simg = undefined; await loadBase(); toast('Servicio guardado'); closeModal(); render(); })}">Guardar</button>`, true);
  window._simg = undefined;
}
async function catsModal() {
  const cats = await call('listCategories');
  modal(`<h2>Categorías</h2><p class="small muted">Al cambiar un nombre se actualizan todos sus servicios.</p>${cats.map(c => `<div class="row"><input id="cat_${c.id}" value="${esc(c.name)}"><button onclick="${on(async () => { await call('renameCategory', c.id, v('cat_' + c.id)); await loadBase(); toast('Categoría renombrada'); })}">Guardar</button></div>`).join('')}
    <details><summary>+ Nueva categoría</summary><div class="row"><input id="cat_new" placeholder="Nombre"><button onclick="${on(async () => { await call('saveCategory', { name: v('cat_new') }); await loadBase(); catsModal(); })}">Crear</button></div></details>`);
}
function bulkPriceModal() {
  modal(`<h2>Modificar precios</h2><h4>Categorías</h4>${Object.entries(CATS).map(([k, l]) => `<label class="inline"><input type="checkbox" class="bp_c" value="${k}"> ${esc(l)}</label>`).join('')}
    <div class="row"><label>Tipo<select id="bp_m"><option value="aumento">Aumento</option><option value="descuento">Descuento</option></select></label><label>Porcentaje<input id="bp_p" type="number" value="10"></label>
    <label>Redondeo<select id="bp_r"><option value="100">a $ 100</option><option value="500">a $ 500</option><option value="1000">a $ 1.000</option><option value="1">sin redondeo</option></select></label></div>
    <label class="inline"><input id="bp_ap" type="checkbox"> Aplicar el precio nuevo a los turnos ya agendados</label><label>Desde la fecha (alcance)<input id="bp_from" type="date" value="${clock.date}"></label>
    <button class="primary wide" onclick="${on(async () => { const cats = $$('.bp_c:checked').map(x => x.value); if (!cats.length) return toast('Elegí al menos una categoría', true);
      const r = await call('bulkPrice', { categories: cats, pct: num('bp_p'), mode: v('bp_m'), round: num('bp_r'), applyToBooked: !!v('bp_ap'), fromDate: v('bp_from') }); await loadBase();
      modal(`<h2>Precios actualizados</h2>${r.changed.map(x => `<div class="hrow"><span>${esc(x.name)}</span><span>${money(x.before)} → <b>${money(x.after)}</b></span></div>`).join('')}`); render(); })}">Aplicar</button>`);
}

// ===================== AGENDAS =====================
VIEWS['turnos.agendas'] = async () => {
  const pros = await call('listPros');
  return `${isAdmin() ? `<div class="toolbar"><button class="primary" onclick="${on(() => editAgenda({ name: '', active: 1, slot_step: 10, extra_min: 0, bio: '', branch: ST.branch, services: [] }))}">+ Agenda</button></div>` : ''}
    ${table('agendas', [['image', '', 'text', p => p.image ? `<img class="thumb" src="${p.image}">` : `<span class="av sm">${initials(p.name)}</span>`], ['name', 'Agenda', 'text', p => `<b>${esc(p.name)}</b>${p.active ? '' : ' <span class="chip">inactiva</span>'}<br><span class="small muted">${esc(p.branch || '')}</span>`], ['slot_step', 'Frecuencia', 'num', p => (p.slot_step || 10) + ' min'], ['extra_min', 'Extra', 'num', p => (p.extra_min || 0) + ' min'],
      ['bio', 'Bio pública', 'text', p => `<span class="small">${esc(p.bio || '(vacía)')}</span>`], ['sched', 'Horario actual', 'text', p => `<span class="small">${esc(p.schedule.text)}${p.schedule.until ? `<br><span class="muted">cargado hasta ${fdate(p.schedule.until)}</span>` : ''}</span>`],
      ['acc', '', 'text', p => `<div class="col"><button class="mini" onclick="${on(() => editAgenda(p))}">Editar</button><button class="mini" onclick="${on(() => shiftsModal(p))}">Horarios</button></div>`]], pros, { search: false, download: false })}`;
};
function editAgenda(p) {
  const admin = isAdmin();
  modal(`<h2>${p.id ? esc(p.name) : 'Nueva agenda'}</h2>
    <div class="row"><span id="ag_imgp">${p.image ? `<img class="thumb lg" src="${p.image}">` : `<span class="av">${initials(p.name)}</span>`}</span><button class="mini" onclick="${on(() => pickImage(d => { window._aimg = d; $('#ag_imgp').innerHTML = `<img class="thumb lg" src="${d}">`; }, 500))}">Imagen</button></div>
    <div class="row"><label>Nombre<input id="ag_n" value="${esc(p.name)}" ${admin ? '' : 'disabled'}></label><label>Sucursal<input id="ag_b" value="${esc(p.branch || ST.branch || '')}"></label></div>
    <div class="row"><label>Frecuencia (cada cuántos minutos se ofrecen horarios)<input id="ag_f" type="number" value="${p.slot_step || 10}"></label><label>Tiempo extra (min que se suman a cada turno)<input id="ag_x" type="number" value="${p.extra_min || 0}"></label></div>
    <label>Info adicional (bio pública)<textarea id="ag_bio">${esc(p.bio || '')}</textarea></label>
    ${admin ? `<div class="row"><label>Comisión (% sobre precio en efectivo)<input id="ag_c" type="number" value="${p.commission_pct ?? 40}"></label><label>Seña de esta agenda (% · vacío = la general)<input id="ag_dp" type="number" value="${p.deposit_percent ?? ''}"></label></div>
      <label>Nivel de nail art<select id="ag_na">${['0 · no hace', '1 · simple', '2 · medio', '3 · avanzado'].map((l, i) => `<option value="${i}" ${p.nail_art_max === i ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="inline"><input id="ag_a" type="checkbox" ${p.active ? 'checked' : ''}> Activa</label>
      <h4>Servicios habilitados</h4>${Object.entries(CATS).map(([c, l]) => { const ss = SVCS.filter(s => s.category === c && (s.active || p.services.includes(s.id))); return ss.length ? `<b class="small">${esc(l)}</b> <button class="mini ghost" onclick="${on(() => $$('.agsv[data-c="' + c + '"]').forEach(x => x.checked = !x.checked))}">invertir</button><div class="checks">${ss.map(s => `<label class="inline small"><input type="checkbox" class="agsv" data-c="${c}" value="${s.id}" ${p.services.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div>` : ''; }).join('')}` : '<p class="small muted">Los servicios habilitados y la comisión los cambia administración.</p>'}
    <button class="primary wide" onclick="${on(async () => { const o = { ...p, id: p.id, name: v('ag_n'), branch: v('ag_b'), slot_step: num('ag_f') || 10, extra_min: num('ag_x') || 0, bio: v('ag_bio') };
      if (admin) Object.assign(o, { commission_pct: num('ag_c') ?? 40, deposit_percent: num('ag_dp'), nail_art_max: num('ag_na') || 0, active: v('ag_a'), services: $$('.agsv:checked').map(x => Number(x.value)) });
      if (window._aimg) o.image = window._aimg; await call('savePro', o); window._aimg = null; await loadBase(); toast('Agenda guardada'); closeModal(); render(); })}">Guardar</button>`, true);
}
async function shiftsModal(p, from) {
  from = from || clock.date; const to = addDays(from, 41);
  const list = await call('listShifts', p.id, from, to);
  const byDate = {}; for (const s of list) (byDate[s.date] = byDate[s.date] || []).push(s);
  const tab = window._shtab || 'rango';
  const dayChecks = [1, 2, 3, 4, 5, 6, 0].map(d => `<label class="inline small"><input type="checkbox" class="sh_wd" value="${d}"> ${WD[d]}</label>`).join('');
  modal(`<h2>Horarios · ${esc(p.name)}</h2><p class="small muted">Las franjas se guardan por fecha (como en la turnera). Cargadas hasta ${p.schedule.until ? fdate(p.schedule.until) : '—'}.</p>
    <div class="tabs">${[['rango', 'Rango'], ['unica', 'Única'], ['patron', 'Patrón semanal'], ['eliminar', 'Eliminar rango'], ['bloqueos', 'Bloqueos']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="${on(() => { window._shtab = k; shiftsModal(p, from); })}">${l}</button>`).join('')}</div>
    <div class="box">${tab === 'rango' ? `<div class="row"><label>Desde<input id="sh_f" type="date" value="${clock.date}"></label><label>Hasta<input id="sh_t" type="date" value="${addDays(clock.date, 90)}"></label></div><div class="checks">${dayChecks}</div>
        <div class="row"><label>Desde las<input id="sh_s" type="time" value="09:00"></label><label>Hasta las<input id="sh_e" type="time" value="19:00"></label></div>
        <button class="primary" onclick="${on(async () => { const wds = $$('.sh_wd:checked').map(x => Number(x.value)); if (!wds.length) return toast('Elegí los días', true); const r = await call('addShifts', { pro_id: p.id, mode: 'range', from: v('sh_f'), to: v('sh_t'), weekdays: wds, start: v('sh_s'), end: v('sh_e') }); toast(`${r.n} franja(s) cargada(s)`); await loadBase(); shiftsModal(PROS.find(x => x.id === p.id), from); })}">Cargar franjas</button>`
      : tab === 'unica' ? `<div class="row"><label>Día<input id="sh_d" type="date" value="${clock.date}"></label><label>Desde<input id="sh_s" type="time" value="09:00"></label><label>Hasta<input id="sh_e" type="time" value="19:00"></label></div>
        <button class="primary" onclick="${on(async () => { await call('addShifts', { pro_id: p.id, mode: 'single', date: v('sh_d'), start: v('sh_s'), end: v('sh_e') }); toast('Franja cargada'); await loadBase(); shiftsModal(PROS.find(x => x.id === p.id), from); })}">Cargar</button>`
      : tab === 'patron' ? `<p class="small">Elegí una semana que ya tenga las franjas como querés y se replica a todo el año.</p><div class="row"><label>Semana base (cualquier día)<input id="sh_w" type="date" value="${clock.date}"></label><label>Año<input id="sh_y" type="number" value="${Number(clock.date.slice(0, 4)) + 1}"></label></div>
        <details><summary>Personalizar rango de fechas</summary><div class="row"><label>Desde<input id="sh_pf" type="date"></label><label>Hasta<input id="sh_pt" type="date"></label></div></details>
        <button class="primary" onclick="${on(async () => { const r = await call('addShifts', { pro_id: p.id, mode: 'pattern', base_week: v('sh_w'), year: num('sh_y'), from: v('sh_pf') || null, to: v('sh_pt') || null }); if (!r.ok) return toast(REASON[r.reason] || r.reason, true); toast(`${r.n} franja(s) cargada(s)`); await loadBase(); shiftsModal(PROS.find(x => x.id === p.id), from); })}">Replicar</button>`
      : tab === 'eliminar' ? `<div class="row"><label>Desde<input id="sh_f" type="date" value="${clock.date}"></label><label>Hasta<input id="sh_t" type="date" value="${addDays(clock.date, 30)}"></label></div><div class="checks">${dayChecks}</div><p class="small muted">Sin días marcados = todos.</p>
        <button class="danger" onclick="${on(async () => { const wds = $$('.sh_wd:checked').map(x => Number(x.value)); const r = await call('deleteShiftRange', { pro_id: p.id, from: v('sh_f'), to: v('sh_t'), weekdays: wds.length ? wds : null }); toast(`${r.n} franja(s) eliminada(s)`); await loadBase(); shiftsModal(PROS.find(x => x.id === p.id), from); })}">Eliminar rango</button>`
      : `<p class="small">Bloqueá horas puntuales o días (vacaciones) sin borrar las franjas.</p><div class="row"><select id="bx_t"><option value="block">Bloquear horas / día</option><option value="vacation">Vacaciones</option></select></div><div class="row"><label>Desde<input id="bx_f" type="date" value="${clock.date}"></label><label>Hasta<input id="bx_d" type="date"></label></div>
        <div class="row"><label>Hora inicio<input id="bx_s" type="time"></label><label>Hora fin<input id="bx_e" type="time"></label></div><input id="bx_n" placeholder="Nota">
        <button class="primary" onclick="${on(async () => { await call('addException', { pro_id: p.id, type: v('bx_t'), date_from: v('bx_f'), date_to: v('bx_d') || v('bx_f'), start: v('bx_s') || null, end: v('bx_e') || null, note: v('bx_n') }); toast('Bloqueo cargado'); await loadBase(); shiftsModal(PROS.find(x => x.id === p.id), from); })}">Guardar bloqueo</button>
        ${p.exceptions.filter(x => x.date_to >= clock.date).map(x => `<div class="hrow"><span>${x.type === 'vacation' ? '🌴' : x.type === 'extra_day' ? '➕' : '⛔'} ${fdate(x.date_from)}${x.date_to !== x.date_from ? ' → ' + fdate(x.date_to) : ''} ${x.start ? x.start + '–' + x.end : 'todo el día'} <span class="small muted">${esc(x.note)}</span></span><button class="mini ghost" onclick="${on(async () => { await call('deleteException', x.id); await loadBase(); shiftsModal(PROS.find(y => y.id === p.id), from); })}">✕</button></div>`).join('')}`}</div>
    <div class="toolbar"><button class="mini" onclick="${on(() => shiftsModal(p, addDays(from, -42)))}">◀</button><b class="grow">${fdate(from)} al ${fdate(to)}</b><button class="mini" onclick="${on(() => shiftsModal(p, addDays(from, 42)))}">▶</button></div>
    <div class="tscroll"><table class="tbl"><thead><tr><th>Fecha</th><th>Día</th><th>Desde</th><th>Hasta</th><th>Duración</th><th></th></tr></thead><tbody>
    ${list.map(s => `<tr><td>${fdate(s.date)}</td><td>${WD[wd(s.date)]}</td><td><input type="time" value="${s.start}" id="shs${s.id}"></td><td><input type="time" value="${s.end}" id="she${s.id}"></td><td>${(toAbs(s.date, s.end) - toAbs(s.date, s.start))} min</td>
      <td><button class="mini" onclick="${on(async () => { await call('updateShift', { id: s.id, date: s.date, start: v('shs' + s.id), end: v('she' + s.id) }); toast('Franja actualizada'); })}">✓</button><button class="mini ghost" onclick="${on(async () => { await call('deleteShift', s.id); shiftsModal(p, from); })}">✕</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Sin franjas en estas semanas</td></tr>'}</tbody></table></div>`, true);
}

// ---------- Antes del turno: preferencias, fotos del resultado y demoras ----------
const PREFL = { forma: 'Forma', largo: 'Largo', color: 'Color', charla: 'Charla', bebida: 'Toma', notas: 'Otras' };
function beforeBox(a) {
  const p = a.prefs || {}, has = Object.keys(PREFL).some(k => p[k]); const live = ['pendiente_sena', 'confirmado', 'realizado'].includes(a.status) && !a.deleted_at;
  return `<h4>Antes del turno</h4>${a.late_note ? `<p class="small warn">⏰ ${esc(a.late_note)}</p>` : ''}
    ${has ? `<div class="grid2">${Object.entries(PREFL).filter(([k]) => p[k]).map(([k, l]) => `<span>${l}</span><b>${esc(p[k])}</b>`).join('')}</div>` : '<p class="small muted">Todavía no hay preferencias guardadas.</p>'}
    ${a.photos && a.photos.length ? `<div class="row">${a.photos.map(f => `<button class="mini ghost" onclick="${on(() => showPhoto(f.file_id))}">📷 ${esc(f.fecha)}${f.this_appt ? ' (hoy)' : ''} · ${esc(f.pro || '')}</button>`).join('')}</div>` : ''}
    ${live && can('tur.editar') ? `<div class="row"><button class="mini" onclick="${on(() => prefsModal(a))}">${has ? 'Editar' : 'Guardar'} preferencias</button>
      <button class="mini" onclick="${on(() => photoModal(a))}">📷 Foto del resultado</button>
      ${a.status !== 'realizado' ? `<button class="mini ghost" onclick="${on(() => delayModal(a))}">⏰ Vengo atrasada</button>` : ''}</div>` : ''}`;
}
async function showPhoto(fileId) { const d = await call('photoData', fileId); if (d) modal(`<img src="${d}" style="max-width:100%;border-radius:10px">`, true); }
function prefsModal(a) {
  const p = a.prefs || {}; const inp = (k, ph) => `<label>${PREFL[k]}<input id="pf_${k}" value="${esc(p[k] || '')}" placeholder="${ph}"></label>`;
  modal(`<h3>Preferencias de ${esc(a.client.name)}</h3><p class="small muted">Lo ve la profesional antes de cada turno y ${esc(ST.assistant_name || 'Alba')} lo usa si pide "lo mismo que la última vez".</p>
    <div class="row">${inp('forma', 'Almendra, cuadrada…')}${inp('largo', 'Corto, medio…')}</div>${inp('color', 'Nude rosado, rojo…')}
    <label>Charla<select id="pf_charla"><option value="">—</option>${['Le gusta charlar', 'Prefiere estar tranquila'].map(x => `<option ${p.charla === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    ${inp('bebida', 'Café, té, agua…')}${inp('notas', 'Ej.: cutículas sensibles')}
    <button class="primary" onclick="${on(async () => { const o = {}; for (const k of Object.keys(PREFL)) o[k] = v('pf_' + k); await call('savePrefs', { appointmentId: a.id, prefs: o }); toast('Guardado'); apptSheet(a.id); })}">Guardar</button>`);
}
function photoModal(a) {
  pickImage(async d => { modal(`<h3>Foto del resultado</h3><img src="${d}" style="max-width:100%;border-radius:10px"><label class="inline"><input id="ph_web" type="checkbox"> La clienta está de acuerdo en que se muestre en la web</label>
    <button class="primary" onclick="${on(async () => { await call('addResultPhoto', { appointmentId: a.id, dataUrl: d, web_ok: !!v('ph_web') }); toast('Foto guardada'); apptSheet(a.id); })}">Guardar</button>`); }, 1000);
}
function delayModal(a) {
  modal(`<h3>Avisarle a ${esc(a.client.name)} que venís atrasada</h3><label>Minutos de demora<select id="dl_m">${[10, 15, 20, 30, 45].map(m => `<option ${m === 15 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <p class="small muted">${esc(ST.assistant_name || 'Alba')} le escribe por WhatsApp para que no espere sin saber.</p>
    <button class="primary" onclick="${on(async () => { const r = await call('proDelay', { id: a.id, minutes: Number(v('dl_m')) }); toast(r.ok ? 'Le avisamos' : 'No se pudo enviar', !r.ok); closeModal(); })}">Avisarle</button>`);
}
