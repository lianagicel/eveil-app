// ===================== Biblioteca de Alba =====================
VIEWS['wa.biblioteca'] = async () => {
  const L = await call('listKb'); const A = esc(ST.assistant_name || 'Alba');
  return `<div class="toolbar"><h2 class="grow">Biblioteca de ${A}</h2><button class="primary" onclick="${on(() => kbModal({ title: '', tags: '', content: '', active: 1 }))}">+ Tema</button></div>
    <p class="small muted">Lo que ${A} consulta para asesorar (tipos de uña, técnicas, cuidados, eventos…). Además lee siempre el catálogo con precios, duraciones y descripciones, los horarios reales y las políticas. Escribilo como se lo explicarías a una chica nueva del equipo.</p>
    ${L.map(k => `<div class="item" onclick="${on(() => kbModal(k))}"><div><b>${esc(k.title)}</b> ${k.active ? '' : '<span class="chip">apagado</span>'} ${k.review ? '<span class="chip warn">para revisar</span>' : ''}<br><span class="small muted">${esc(k.tags)}</span><br><span class="small">${esc(k.content.slice(0, 160))}…</span></div><span>›</span></div>`).join('')}
    <section class="card"><h3>Probar</h3><div class="row"><input id="kb_q" placeholder="Ej.: me como las uñas, ¿qué me conviene?"><button onclick="${on(async () => { const r = await call('searchKb', v('kb_q')); $('#kb_r').innerHTML = r.map(x => `<div class="box"><b>${esc(x.tema)}</b><p class="small">${esc(x.contenido)}</p></div>`).join('') || '<p class="small muted">No encontró nada: sumá un tema con esas palabras.</p>'; })}">Buscar</button></div><div id="kb_r"></div></section>`;
};
function kbModal(k) {
  modal(`<h2>${k.id ? 'Editar tema' : 'Nuevo tema'}</h2><label>Título<input id="kb_t" value="${esc(k.title)}"></label><label>Palabras con las que lo pueden preguntar (separadas por coma)<input id="kb_g" value="${esc(k.tags)}"></label>
    <label>Contenido<textarea id="kb_c" rows="12">${esc(k.content)}</textarea></label>
    <div class="row"><label class="inline"><input id="kb_a" type="checkbox" ${k.active ? 'checked' : ''}> Activo</label><label class="inline"><input id="kb_rv" type="checkbox" ${k.review ? 'checked' : ''}> Marcar "para revisar"</label></div>
    <div class="row"><button class="primary" onclick="${on(async () => { await call('saveKb', { id: k.id, title: v('kb_t'), tags: v('kb_g'), content: v('kb_c'), active: v('kb_a'), review: v('kb_rv') }); toast('Guardado'); closeModal(); render(); })}">Guardar</button>
    ${k.id ? `<button class="danger" onclick="${on(() => confirmBox('¿Borrar este tema?', 'Borrar', async () => { await call('deleteKb', k.id); render(); }))}">Borrar</button>` : ''}</div>`, true);
}

// ===================== Comunicados =====================
VIEWS['wa.comunicados'] = async () => {
  const L = await call('listBroadcasts'); const ST2 = { borrador: 'Borrador', programado: 'Programado', enviando: 'Enviando', enviado: 'Enviado', cancelado: 'Cancelado' };
  return `<div class="toolbar"><h2 class="grow">Comunicados</h2><button class="primary" onclick="${on(() => bcModal({ title: '', text: '¡Hola, {nombre}! ', audience: { type: 'todas' } }))}">+ Nuevo comunicado</button></div>
    <p class="small muted">Escribís el mensaje (con foto si querés), elegís a quiénes, y ${esc(ST.assistant_name || 'Alba')} propone el mejor día y horario y lo manda de a poco. Sólo les llega a quienes aceptan mensajes y tienen WhatsApp válido.</p>
    ${L.map(b => `<div class="item" onclick="${on(() => b.status === 'borrador' ? bcModal(b) : bcSheet(b))}"><div><b>${esc(b.title || b.text.slice(0, 40))}</b> <span class="chip">${ST2[b.status]}</span>${b.image_id ? ' 📷' : ''}<br>
      <span class="small muted">${esc((await_aud(b.audience)))}${b.start_label ? ' · desde ' + b.start_label : ''}${b.total ? ` · ${b.counts.enviado || 0} de ${b.total} enviados` : ''}</span></div><span>›</span></div>`).join('') || '<p class="muted">Todavía no hay comunicados.</p>'}`;
};
const AUDL = { todas: 'Todas las clientas', recurrentes: 'Recurrentes', nuevas: 'Vinieron una sola vez', inactivas: 'Sin venir hace X días', sin_turno: 'Se registraron y nunca reservaron', club: 'Éveil Club', cumple_mes: 'Cumplen este mes', categoria: 'Por categoría' };
const await_aud = a => AUDL[a.type] + (a.type === 'inactivas' ? ` (${a.days} días)` : a.type === 'categoria' ? ` (${CATS[a.category] || a.category})` : '');
function bcModal(b) {
  const a = b.audience || { type: 'todas' };
  modal(`<h2>${b.id ? 'Editar comunicado' : 'Nuevo comunicado'}</h2><label>Título interno<input id="bc_t" value="${esc(b.title || '')}" placeholder="Ej.: Promo diciembre"></label>
    <label>Mensaje (usá {nombre} para el nombre de cada clienta)<textarea id="bc_x" rows="6">${esc(b.text)}</textarea></label>
    <div class="row"><span id="bc_img">${b.image_id ? '📷 Tiene foto' : '<span class="small muted">Sin foto</span>'}</span><button class="mini" onclick="${on(() => pickImage(d => { window._bcimg = d; $('#bc_img').innerHTML = `<img class="thumb lg" src="${d}">`; }, 1200))}">Agregar foto</button>${b.image_id ? `<button class="mini ghost" onclick="${on(() => { window._bcimg = ''; $('#bc_img').innerHTML = 'Sin foto'; })}">Quitar</button>` : ''}</div>
    <h4>A quiénes</h4><div class="row"><select id="bc_a" onchange="${on(e => { $('#bc_days').style.display = e.target.value === 'inactivas' ? '' : 'none'; $('#bc_cat').style.display = e.target.value === 'categoria' ? '' : 'none'; })}">${Object.entries(AUDL).map(([k, l]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input id="bc_days" type="number" value="${a.days || 60}" style="${a.type === 'inactivas' ? '' : 'display:none'};max-width:110px" placeholder="días"><select id="bc_cat" style="${a.type === 'categoria' ? '' : 'display:none'}">${Object.entries(CATS).map(([k, l]) => `<option value="${k}" ${a.category === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <label>Envíos por hora<input id="bc_ph" type="number" value="${b.per_hour || 60}"></label>
    <label class="inline"><input id="bc_ok" type="checkbox" ${b.template_ok ? 'checked' : ''}> La plantilla ya está aprobada por Meta</label>
    <p class="small muted">WhatsApp exige que cada comunicado se apruebe como plantilla de marketing antes de mandarlo a quienes no te escribieron en las últimas 24 h. Al guardar te muestro el texto para cargarlo en Meta.</p>
    <button class="primary wide" onclick="${on(async () => { const o = { id: b.id, title: v('bc_t'), text: v('bc_x'), audience: { type: v('bc_a'), days: num('bc_days'), category: v('bc_cat') }, per_hour: num('bc_ph'), template_ok: v('bc_ok') };
      if (window._bcimg !== undefined) o.image = window._bcimg; const r = await call('saveBroadcast', o); window._bcimg = undefined; if (!r.ok) return toast('Ya está programado', true); bcSheet((await call('listBroadcasts')).find(x => x.id === r.id)); })}">Guardar y ver a quiénes llega</button>`, true);
  window._bcimg = undefined;
}
async function bcSheet(b) {
  const p = b.status === 'borrador' ? await call('previewBroadcast', b.id) : null;
  modal(`<h2>${esc(b.title || 'Comunicado')}</h2><div class="box">${esc(b.text).replace(/\n/g, '<br>')}</div><p class="small">Público: <b>${esc(await_aud(b.audience))}</b></p>
    ${p ? `<div class="kpis k3"><div class="kpi"><b>${p.count}</b><span>clientas</span></div><div class="kpi"><b>~${p.hours} h</b><span>para enviarlo de a poco</span></div><div class="kpi"><b>US$ ${p.cost_usd}</b><span>≈ ${money(p.cost_ars)} de Meta</span></div></div>
      <p class="small muted">Ejemplo: ${esc(p.sample.join(', '))}${p.count > 5 ? '…' : ''}</p>
      <h4>${esc(ST.assistant_name || 'Alba')} recomienda mandarlo</h4><p class="small muted">${p.best.options[0]?.why ? 'Elegido porque ' + esc(p.best.options[0].why) + (p.best.based_on >= 40 ? ` (miré ${p.best.based_on} mensajes de los últimos 4 meses).` : '.') : ''}</p>
      ${p.best.options.map((o, i) => `<button class="${i === 0 ? 'primary' : ''} wide" onclick="${on(async () => { const r = await call('scheduleBroadcast', { id: b.id, start: o.abs }); if (!r.ok) return toast(r.reason === 'SIN_DESTINATARIAS' ? 'No hay clientas en ese público' : r.reason, true); toast(`Programado para ${r.total} clientas`); closeModal(); render(); })}">${i === 0 ? '⭐ ' : ''}${esc(cap(o.label))}</button>`).join('')}
      <div class="row"><input id="bc_when" type="datetime-local"><button onclick="${on(async () => { const d = v('bc_when'); if (!d) return; const r = await call('scheduleBroadcast', { id: b.id, start: toAbs(d.slice(0, 10), d.slice(11, 16)) }); if (!r.ok) return toast(r.reason, true); toast('Programado'); closeModal(); render(); })}">Otro momento</button></div>
      <details><summary>Texto para aprobar en Meta (plantilla ${esc(b.template_name)})</summary><p class="small">Categoría: Marketing · Idioma: Español (ARG)${b.image_id ? ' · Encabezado: imagen' : ''}</p><div class="box small">${esc(b.text.replace(/\{nombre\}/g, '{{1}}'))}</div></details>
      <button class="ghost" onclick="${on(() => bcModal(b))}">Editar</button>`
    : `<p>Estado: <b>${esc(b.status)}</b> · ${b.counts.enviado || 0} enviados · ${b.counts.programado || 0} pendientes · ${b.counts.omitido || 0} no enviados</p>${['programado', 'enviando'].includes(b.status) ? `<button class="danger" onclick="${on(async () => { await call('cancelBroadcast', b.id); toast('Comunicado cancelado'); closeModal(); render(); })}">Cancelar los envíos pendientes</button>` : ''}`}`, true);
}

// ===================== Gift cards =====================
VIEWS['ventas.giftcards'] = async () => {
  const L = await call('listGiftcards'); const ST3 = { pendiente_pago: 'Pendiente de pago', activa: 'Activa', usada: 'Usada', anulada: 'Anulada' };
  return `<h2>Gift cards</h2><p class="small muted">Las que se compran en la web. Con Mercado Pago se activan solas; con transferencia, acá ves el comprobante y la activás. Se canjean al cobrar un turno (cuenta "Gift card").</p>
    ${table('gifts', [['created', 'Fecha'], ['code', 'Código', 'text', g => g.code ? `<b>${esc(g.code)}</b>` : '—'], ['buyer_name', 'Compró'], ['recipient', 'Para'], ['amount', 'Monto', 'money'], ['balance', 'Saldo', 'money'], ['status', 'Estado', 'text', g => `<span class="chip ${g.status === 'activa' ? 'ok' : g.status === 'pendiente_pago' ? 'warn' : ''}">${ST3[g.status]}</span>`], ['expires_f', 'Vence'],
      ['acc', '', 'text', g => g.status === 'pendiente_pago' ? `${g.receipt_id ? `<button class="mini ghost" onclick="${on(() => showFile(g.receipt_id))}">Comprobante</button>` : ''}${can('art.crear') ? `<button class="mini primary" onclick="${on(async () => { const r = await call('activateGift', { id: g.id }); if (!r.ok) return toast(r.reason, true); toast('Activada: ' + r.code); render(); })}">Activar</button>` : ''}`
        : g.status === 'activa' && can('art.eliminar') ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Anular esta gift card?', 'Anular', async () => { await call('voidGift', g.id); render(); }))}">Anular</button>` : '']], L)}`;
};

// ===================== Stock de insumos =====================
VIEWS['insumos.stock'] = async () => {
  const L = await call('listSupplies'); const adm = can('insumos.admin'); const cats = [...new Set(L.map(s => s.category))];
  const ERR = { SIN_STOCK: 'No quedan cerrados: avisale a Liana o Mariano para reponer', NADA_EN_USO: 'No hay ninguno abierto' };
  const mv = (s, kind) => on(async () => { const r = await call('supplyMove', { id: s.id, kind }); if (!r.ok) return toast(ERR[r.reason] || r.reason, true); toast(kind === 'abrir' ? `Listo: abriste ${s.name}` : `Listo: se terminó ${s.name}`); render(); });
  return `<div class="toolbar"><h2 class="grow">Stock de insumos</h2>${adm ? `<button class="primary" onclick="${on(() => supplyModal({ name: '', category: cats[0] || 'Uñas', unit: 'unidad', min_stock: 1, stock: 0, in_use: 0 }))}">+ Insumo</button>` : ''}</div>
    <p class="small muted">${adm ? 'Cargá cuántos hay cerrados en el depósito. ' : ''}Cuando abras uno nuevo tocá <b>Abrí uno</b>, y cuando se termine el que está en uso tocá <b>Se terminó</b>. Así sabemos cuándo reponer.</p>
    ${cats.map(c => `<section class="card"><h3>${esc(c)}</h3>${L.filter(s => s.category === c).map(s => `<div class="hrow"><span class="grow"><b>${esc(s.name)}</b> ${s.low ? '<span class="chip bad">reponer</span>' : ''}<br>
      <span class="small">Cerrados: <b>${s.stock}</b> · En uso: <b>${s.in_use}</b> ${s.unit !== 'unidad' ? '(' + esc(s.unit) + ')' : ''}${s.days_left != null ? ` · alcanza ~${s.days_left} días` : ''}</span><br><span class="small muted">${esc(s.last)}</span></span>
      <span class="row"><button class="mini primary" onclick="${mv(s, 'abrir')}">Abrí uno</button><button class="mini" onclick="${mv(s, 'terminar')}">Se terminó</button>${adm ? `<button class="mini ghost" onclick="${on(() => supplyModal(s))}">✎</button>` : ''}</span></div>`).join('')}</section>`).join('')}`;
};
async function supplyModal(s) {
  const moves = s.id ? await call('supplyMoves', s.id) : [];
  modal(`<h2>${s.id ? esc(s.name) : 'Nuevo insumo'}</h2><div class="row"><label>Nombre<input id="su_n" value="${esc(s.name)}"></label><label>Categoría<input id="su_c" value="${esc(s.category)}"></label></div>
    <div class="row"><label>Unidad<input id="su_u" value="${esc(s.unit)}" placeholder="frasco, caja…"></label><label>Avisar cuando queden (cerrados)<input id="su_m" type="number" value="${s.min_stock}"></label></div>
    ${s.id ? `<h4>Ingreso de mercadería</h4><div class="row"><input id="su_q" type="number" value="1" style="max-width:90px"><button class="primary" onclick="${on(async () => { await call('supplyMove', { id: s.id, kind: 'ingreso', qty: num('su_q') }); toast('Ingreso cargado'); closeModal(); render(); })}">Sumar al stock</button></div>
      <h4>Ajuste (conteo real)</h4><div class="row"><label>Cerrados<input id="su_s" type="number" value="${s.stock}"></label><label>En uso<input id="su_i" type="number" value="${s.in_use}"></label><button onclick="${on(async () => { await call('supplyMove', { id: s.id, kind: 'ajuste', stock: num('su_s'), in_use: num('su_i') }); toast('Ajustado'); closeModal(); render(); })}">Ajustar</button></div>`
    : `<div class="row"><label>Cerrados<input id="su_s" type="number" value="0"></label><label>En uso<input id="su_i" type="number" value="0"></label></div>`}
    <button class="primary wide" onclick="${on(async () => { await call('saveSupply', { id: s.id, name: v('su_n'), category: v('su_c'), unit: v('su_u'), min_stock: num('su_m'), stock: num('su_s'), in_use: num('su_i') }); toast('Guardado'); closeModal(); render(); })}">Guardar</button>
    ${s.id ? `<button class="ghost wide" onclick="${on(async () => { await call('saveSupply', { ...s, active: 0 }); closeModal(); render(); })}">Quitar de la lista</button>
      <h4>Movimientos</h4>${moves.map(m => `<p class="small">${m.date} ${m.time} · ${esc(m.who || '')} · ${({ ingreso: 'ingresó', abrir: 'abrió', terminar: 'terminó', ajuste: 'ajustó a' })[m.kind]} ${m.qty}</p>`).join('') || '<p class="small muted">Sin movimientos</p>'}` : ''}`);
}

// ===================== Reclamos =====================
// Cuando una clienta se queja o manda una foto con un problema, Alba deja de responder ese chat y le avisa a Liana.
function complaintRow(k) {
  return `<div class="hrow" style="align-items:flex-start"><span><b>${k.gravedad === 'alta' ? '🚨 ' : '⚠️ '}${esc(k.name)}</b> · ${esc(k.motivo)} · <span class="small muted">${k.fecha}</span><br>
    ${k.servicio ? `<span class="small">${esc(k.servicio.nombre)} con ${esc(k.servicio.pro)} el ${k.servicio.fecha}</span><br>` : ''}
    ${k.texts.map(t => `<span class="small">"${esc(t.text)}"</span>`).join('<br>')}
    ${k.files.length ? `<div class="row">${k.files.map(f => `<button class="mini ghost" onclick="${on(() => showFile(f))}">📷 Ver foto</button>`).join('')}</div>` : ''}
    ${k.status === 'resuelto' ? `<br><span class="small ok">Resuelto: ${esc(k.resolution || '')}</span>` : ''}</span>
    <span class="row">${k.conversation_id ? `<button class="mini" onclick="${on(() => { S.sec = 'wa'; S.sub = 'bandeja'; S.conv = k.conversation_id; render(); })}">Ver chat</button>` : ''}${k.status === 'abierto' ? `<button class="mini primary" onclick="${on(() => resolveModal(k))}">Resuelto</button>` : ''}</span></div>`;
}
function resolveModal(k) {
  modal(`<h3>Reclamo de ${esc(k.name)}</h3><label>¿Qué se hizo? (queda en la ficha)<textarea id="rc_t" rows="3" placeholder="Ej.: se le rehizo sin cargo el jueves"></textarea></label>
    <label class="inline"><input id="rc_a" type="checkbox" checked> Que ${esc(ST.assistant_name || 'Alba')} vuelva a responder en ese chat</label>
    <button class="primary" onclick="${on(async () => { await call('resolveComplaint', { id: k.id, resolution: v('rc_t'), resumeAlba: !!v('rc_a') }); closeModal(); toast('Reclamo cerrado'); render(); })}">Cerrar reclamo</button>`);
}
VIEWS['wa.reclamos'] = async () => {
  S.reclSt = S.reclSt || 'abierto'; const L = await call('listComplaints', S.reclSt); const al = await call('listStaffAlerts');
  return `<div class="toolbar"><h2 class="grow">Reclamos</h2><select onchange="${on(e => { S.reclSt = e.target.value; render(); })}"><option value="abierto" ${S.reclSt === 'abierto' ? 'selected' : ''}>Abiertos</option><option value="resuelto" ${S.reclSt === 'resuelto' ? 'selected' : ''}>Resueltos</option><option value="todos" ${S.reclSt === 'todos' ? 'selected' : ''}>Todos</option></select></div>
    <p class="small muted">Si una clienta se queja, cuenta un problema después de su servicio (se le levantó, se rompió, le duró poco, no le gustó) o manda una foto con algo que no está bien, ${esc(ST.assistant_name || 'Alba')} le responde con empatía, deja de contestar ese chat y te avisa al momento. No da explicaciones, no ofrece arreglos ni descuentos: eso lo decidís vos. Si hay algo de salud (irritación, ardor, hinchazón) aparece como urgente 🚨.</p>
    ${L.map(complaintRow).join('') || '<p class="muted">No hay reclamos.</p>'}
    ${isAdmin() ? `<section class="card"><h3>A dónde te aviso</h3><div class="row"><label>Tu WhatsApp personal<input id="al_p" inputmode="tel" value="${esc(ST.alert_phone || '')}" placeholder="54911…"></label><label>Mail<input id="al_e" type="email" value="${esc(ST.alert_email || '')}"></label></div>
      <p class="small muted">Tiene que ser un número distinto al del estudio. El aviso por WhatsApp usa la plantilla "eveil_alerta_equipo", que hay que aprobar en Meta.</p>
      <button onclick="${on(async () => { await call('saveSettings', { alert_phone: v('al_p'), alert_email: v('al_e') }); ST = await call('settings'); toast('Guardado'); })}">Guardar</button>
      ${al.length ? `<details><summary>Últimos avisos</summary>${al.map(a => `<p class="small">${fdate(absDate(a.created_at))} ${absTime(a.created_at)} · ${a.channel} · ${esc(a.status)}${a.error ? ' (' + esc(a.error) + ')' : ''}<br>${esc(a.text)}</p>`).join('')}</details>` : ''}</section>` : ''}`;
};

// ===================== Experiencia de la clienta =====================
VIEWS['wa.experiencia'] = async () => {
  const care = await call('careTexts'); const A = esc(ST.assistant_name || 'Alba');
  return `<h2>Experiencia de la clienta</h2>
    <section class="card"><h3>Mensajes automáticos: tope por semana</h3><p class="small muted">Para no saturar: comunicados, seguimientos, mantenimiento, reseña y recontacto se cortan si la clienta ya recibió este número en 7 días. Recordatorios, señas, confirmaciones, recibos y cuidados salen siempre.</p>
      <div class="row"><label>Máximo por semana<input id="ex_cap" type="number" min="0" value="${ST.msg_week_cap ?? 3}" style="max-width:100px"></label><label>Pedir reseña a los (días)<input id="ex_rv" type="number" min="0" value="${ST.review_after_days ?? 2}" style="max-width:100px"></label></div>
      <label class="inline"><input id="ex_care" type="checkbox" ${ST.care_enabled !== false ? 'checked' : ''}> Mandar los cuidados el mismo día del servicio</label>
      <label class="inline"><input id="ex_rec" type="checkbox" ${ST.receipt_wa !== false ? 'checked' : ''}> Mandar el recibo por WhatsApp después de cobrar en el local</label>
      <label>WhatsApp del estudio (para el botón "No sé qué elegir")<input id="ex_wa" value="${esc(ST.studio_wa || '')}"></label>
      <button onclick="${on(async () => { await call('saveSettings', { msg_week_cap: num('ex_cap') ?? 3, review_after_days: num('ex_rv') ?? 2, care_enabled: !!v('ex_care'), receipt_wa: !!v('ex_rec'), studio_wa: v('ex_wa') }); ST = await call('settings'); toast('Guardado'); })}">Guardar</button></section>
    <section class="card"><h3>Foto de la puerta</h3><p class="small muted">Aparece en la web cuando reservan y en el link de su turno, para que la primera vez encuentren el timbre 61 sin dudar.</p>
      <div class="row">${ST.door_image ? '<span class="chip ok">Cargada</span>' : '<span class="small muted">Sin foto</span>'}<button class="mini" onclick="${on(() => pickImage(async d => { await call('saveDoorImage', d); ST = await call('settings'); toast('Foto guardada'); render(); }, 1200))}">Subir foto</button></div></section>
    <section class="card"><h3>Cuidados que manda ${A} después de cada servicio</h3>${care.map(sv => `<label>${esc(sv.name)}<textarea id="cr_${sv.id}" rows="2">${esc(sv.care_text)}</textarea></label><button class="mini" onclick="${on(async () => { await call('saveCare', { serviceId: sv.id, text: v('cr_' + sv.id) }); toast('Guardado'); })}">Guardar</button>`).join('')}</section>`;
};
