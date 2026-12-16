// ===================== CLIENTES =====================
function openClient(id) { S.sec = 'clientes'; S.sub = 'clientes'; S.client = id; closeModal(); render(); }
VIEWS['clientes.clientes'] = async () => {
  if (S.client) return vFicha();
  const list = await call('listClients', '');
  const rows = list.map(c => ({ ...c, nombre: c.name || '(sin nombre)', tel: c.phone_valid === 0 ? '' : phoneShow(c.phone), etiquetas: c.tags.join(', ') }));
  return `<div class="toolbar"><h2 class="grow">Clientes</h2><button class="primary" onclick="${on(() => newClientModal())}">+ Clienta</button></div>
    ${table('clientes', [['nombre', 'Nombre', 'text', r => `<b>${esc(r.nombre)}</b>`], ['dni', 'DNI'], ['tel', 'Teléfono', 'text', r => `${esc(r.tel)} ${wa(r.phone_valid === 0 ? null : r.phone, 'WA')}`], ['email', 'Email'],
      ['birthdate', 'Nacimiento', 'text', r => fdate(r.birthdate)], ['visits', 'Visitas', 'num'], ['etiquetas', 'Etiquetas', 'text', r => r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ')]], rows, { onRow: r => openClient(r.id), limit: 200 })}`;
};
function newClientModal() {
  modal(`<h2>Nueva clienta</h2><div class="row"><label>Nombre<input id="nc_f"></label><label>Apellido<input id="nc_l"></label></div>
    <div class="row"><label>WhatsApp<input id="nc_p" inputmode="tel" placeholder="11 1234 5678"></label><label>DNI<input id="nc_d" inputmode="numeric"></label></div><div class="row"><label>Email<input id="nc_e" type="email"></label><label>Nacimiento<input id="nc_b" type="date"></label></div>
    <button class="primary" onclick="${on(async () => { if (!v('nc_f')) return toast('Falta el nombre', true); const r = await call('createClient', { first_name: v('nc_f'), last_name: v('nc_l'), phone: v('nc_p'), dni: v('nc_d'), email: v('nc_e'), birthdate: v('nc_b') }); toast(r.existed ? 'Ya existía una clienta con ese WhatsApp' : 'Clienta creada'); openClient(r.id); })}">Crear</button>`);
}
async function vFicha() {
  const c = await call('getClient', S.client); const extra = (() => { try { return JSON.parse(c.legacy_extra || '{}'); } catch { return {}; } })();
  const age = c.birthdate ? Number(clock.date.slice(0, 4)) - Number(c.birthdate.slice(0, 4)) - (clock.date.slice(5) < c.birthdate.slice(5) ? 1 : 0) : null;
  const tog = (k, l, ok = true) => ok ? `<label class="inline"><input type="checkbox" id="c_${k}" ${c[k] ? 'checked' : ''}> ${l}</label>` : '';
  const cyc = SVCS.filter(s => s.cycle_days && s.active);
  return `<button class="ghost" onclick="${on(() => { S.client = null; render(); })}">◀ Clientes</button>
  <section class="card"><div class="toolbar"><div class="av">${initials(c.name)}</div><div class="grow"><h2>${esc(c.name || '(sin nombre)')}${c.blocked ? ' <span class="tag">🚫 Bloqueada</span>' : ''}</h2><span class="small muted">${c.visits} visita(s)${age != null ? ' · ' + age + ' años' : ''}${c.legacy_id ? ' · ficha #' + esc(c.legacy_id) + ' de la turnera anterior' : ''}</span></div>${wa(c.phone_valid === 0 ? null : c.phone)}</div>
    <p>${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}</p>
    ${c.phone_valid === 0 ? `<p class="small warn">Sin WhatsApp válido${extra.telefono_original ? ` (en la turnera figuraba: ${esc(extra.telefono_original)}${extra.compartido ? ', mismo número que otra clienta' : ''})` : ''}. No recibe mensajes automáticos.</p>` : ''}
    <div class="row"><label>Nombre<input id="c_first_name" value="${esc(c.first_name || '')}"></label><label>Apellido<input id="c_last_name" value="${esc(c.last_name || '')}"></label></div>
    <div class="row"><label>DNI<input id="c_dni" inputmode="numeric" value="${esc(c.dni || '')}"></label><label>Email<input id="c_email" type="email" value="${esc(c.email || '')}"></label><label>Nacimiento<input id="c_birthdate" type="date" value="${esc(c.birthdate || '')}"></label></div>
    <p class="small">WhatsApp: <b>${c.phone_valid === 0 ? '—' : phoneShow(c.phone)}</b></p>
    <div class="col">${tog('fija_liana', 'Fija de Liana')}${tog('club_member', 'Miembro Éveil Club')}${tog('followup_optin', 'Acepta recibir mensajes (destildar = dar de baja)')}${tog('debe_pagar', 'Debe pagar seña', can('cli.debe_pagar'))}${tog('sena_exempt', 'Exceptuada de la seña', can('opc.sena'))}</div>
    ${isAdmin() ? `<div class="col" style="margin-top:6px">${tog('blocked', '🚫 Bloqueada: no puede sacar turnos (web ni WhatsApp)')}<label class="small">Motivo (sólo lo ve el equipo)<input id="c_blocked_reason" value="${esc(c.blocked_reason || '')}"></label></div>` : (c.blocked ? '<p class="small warn">🚫 Clienta bloqueada: no puede sacar turnos.</p>' : '')}
    <label>Notas fijas de la ficha</label>${richEditor('c_notes', c.notes)}
    <div class="row"><button class="primary" onclick="${on(async () => { const o = { id: c.id, first_name: v('c_first_name'), last_name: v('c_last_name'), email: v('c_email') || null, birthdate: v('c_birthdate') || null, dni: v('c_dni') || null, fija_liana: v('c_fija_liana'), club_member: v('c_club_member'), followup_optin: v('c_followup_optin'), notes: richVal('c_notes') };
      if ($('#c_blocked')) { o.blocked = v('c_blocked'); o.blocked_reason = v('c_blocked_reason'); }
      if ($('#c_debe_pagar')) o.debe_pagar = v('c_debe_pagar'); if ($('#c_sena_exempt')) o.sena_exempt = v('c_sena_exempt'); await call('updateClient', o); toast('Ficha guardada'); render(); })}">Guardar ficha</button>
    ${can('tur.editar') ? `<button onclick="${on(() => newAppt({ client: { id: c.id, name: c.name, dni: c.dni } }))}">+ Turno</button>` : ''}
    ${can('menu.whatsapp') ? `<button class="ghost" onclick="${on(async () => { const conv = await call('convForClient', c.id); S.sec = 'wa'; S.sub = 'bandeja'; S.conv = conv.id; S.client = null; render(); })}">Abrir chat</button>` : ''}</div></section>
  ${await notesCard(c)}
  ${await prefsCard(c)}
  ${c.club.member ? `<section class="card"><h3>Éveil Club</h3><div class="stamps">${Array.from({ length: c.club.needed }, (_, i) => `<span class="${i < Math.min(c.club.available, c.club.needed) ? 'on' : ''}">✦</span>`).join('')}</div>
    <p>${c.club.available} de ${c.club.needed} sellos · ${c.club.total} en total ${c.club.can_redeem ? '· <b>puede canjear su premio</b>' : ''}</p>
    ${c.club.can_redeem ? `<div class="row"><select id="rd_r">${c.club.options.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select><select id="rd_a">${c.history.filter(a => ['pendiente_sena', 'confirmado', 'realizado'].includes(a.status)).slice(0, 6).map(a => `<option value="${a.id}">#${a.id} · ${fdate(a.date)} ${esc(a.service_name)}</option>`).join('')}</select>
      <button onclick="${on(async () => { const r = await call('redeem', { clientId: c.id, rewardId: v('rd_r'), appointmentId: Number(v('rd_a')) }); if (!r.ok) return toast(REASON[r.reason] || r.reason, true); toast('Premio canjeado'); render(); })}">Canjear</button></div>` : ''}
    ${c.club.redemptions.map(r => `<p class="small">🎁 ${esc(r.reward_name)} · turno #${r.appointment_id}</p>`).join('')}</section>` : ''}
  <section class="card"><h3>Historial de turnos</h3>${table('hist' + c.id, [['date', 'Fecha', 'text', a => fdate(a.date) + ' ' + a.time], ['id', 'Turno', 'num', a => '#' + a.id], ['pro_name', 'Agenda'], ['service_name', 'Servicios', 'text', a => esc(a.service_name) + (a.items || []).map(i => ' + ' + esc(i.name)).join('')], ['status', 'Asistencia', 'text', a => stChip(a.status)], ['list_total', 'Precio', 'money'], ['paid', 'Cobrado', 'money']],
      c.history.filter(a => !a.deleted_at), { search: false, onRow: a => apptSheet(a.id), empty: c.legacy_visits ? `Sin turnos en esta app · ${c.legacy_visits} visita(s) en la turnera anterior (última ${fdate(c.legacy_last_visit)})` : 'Sin turnos' })}</section>
  <section class="card"><h3>Plazo de mantenimiento personalizado</h3>${c.cycles.map(x => `<p class="small">${esc(x.name)}: cada ${x.cycle_days} días, aviso el día ${x.notice_day || '—'}</p>`).join('')}
    <div class="row wrap"><select id="cy_s">${cyc.map(s => `<option value="${s.id}">${esc(s.name)} (${s.cycle_days} d)</option>`).join('')}</select><input id="cy_d" type="number" placeholder="ciclo (días)"><input id="cy_n" type="number" placeholder="aviso día">
    <button onclick="${on(async () => { await call('setClientCycle', { client_id: c.id, service_id: Number(v('cy_s')), cycle_days: num('cy_d'), notice_day: num('cy_n') }); toast('Guardado (vacío = el del servicio)'); render(); })}">Guardar</button></div></section>`;
}
VIEWS['clientes.cumple'] = async () => {
  const b = await call('birthdays'); const m = S.bm || 'proximos';
  const rows = b.filter(c => m === 'proximos' ? c.in_days <= 30 : m === 'hoy' ? c.in_days === 0 : true).map(c => ({ ...c, cumple: c.next, edad: c.age_turning }));
  return `<div class="toolbar"><h2 class="grow">Cumpleaños</h2>${[['hoy', 'Hoy'], ['proximos', 'Próximos 30 días'], ['todos', 'Todos']].map(([k, l]) => `<button class="${m === k ? 'primary' : 'ghost'}" onclick="${on(() => { S.bm = k; render(); })}">${l}</button>`).join('')}</div>
    ${table('cumple', [['name', 'Clienta', 'text', r => `<b>${esc(r.name)}</b>`], ['cumple', 'Cumple', 'text', r => `${longDay(r.next)}${r.in_days === 0 ? ' · <b>¡hoy!</b>' : ` · en ${r.in_days} días`}`], ['edad', 'Cumple (años)', 'num'], ['wa', '', 'text', r => wa(r.phone, 'Saludar', `¡Feliz cumple, ${r.first_name || ''}! 🎂 Te deseamos un día hermoso. Te esperamos en Éveil para celebrarlo 💛`)]], rows, { onRow: r => openClient(r.id) })}`;
};
VIEWS['clientes.registrados'] = async () => {
  const L = await call('lastRegistered', 300);
  return `<div class="toolbar"><h2 class="grow">Últimos registrados</h2>${can('menu.whatsapp') ? `<button class="primary" onclick="${on(async () => { const r = await call('saveBroadcast', { title: 'Recontacto: registradas sin turno', text: '¡Hola, {nombre}! Soy ' + (ST.assistant_name || 'Alba') + ', de Éveil 💛 Hace un tiempito te registraste con nosotras y todavía no nos conocimos. ¿Te gustaría que te busque un turno esta semana? Contame qué te querés hacer y te paso horarios.', audience: { type: 'sin_turno' } }); S.sec = 'wa'; S.sub = 'comunicados'; render(); bcSheet((await call('listBroadcasts')).find(x => x.id === r.id)); })}">Que ${esc(ST.assistant_name || 'Alba')} recontacte a las que no agendaron</button>` : ''}</div>${table('registrados', [['registered', 'Registro'], ['name', 'Clienta', 'text', r => `<b>${esc(r.name)}</b>`], ['dni', 'DNI'], ['email', 'Email'], ['phone', 'Teléfono', 'text', r => r.phone_valid === 0 ? '' : phoneShow(r.phone) + ' ' + wa(r.phone, 'WA')], ['has_appt', 'Agendó', 'text', r => r.has_appt ? '✓' : '<span class="chip warn">sin agendar</span>']], L, { onRow: r => openClient(r.id) })}`;
};
VIEWS['clientes.recontacto'] = async () => {
  const f = S.rc = S.rc || { min: 30, max: 365, tab: 'visitas' };
  if (f.tab === 'consultas') {
    const L = await call('leads');
    return rcTabs() + `<p class="small muted">Escribieron o se registraron y nunca reservaron. ${esc(ST.assistant_name || 'Alba')} ya les hace un seguimiento a las 4 h; desde acá se las recontacta con horarios reales.</p>
      ${table('leads', [['name', 'Persona', 'text', r => `<b>${esc(r.name || phoneShow(r.phone))}</b>`], ['interest', 'Interés', 'text', r => esc(r.interest || 'Sin servicio definido')], ['days', 'Días', 'num'], ['last_followup', 'Último seguimiento'],
        ['acc', '', 'text', r => `${wa(r.phone_valid ? r.phone : null)} ${r.optin ? `<button class="mini" onclick="${on(async () => { const x = await call('recontact', r.id); toast(x.ok ? 'Recontacto enviado' : 'No se envió: ' + (x.result || x.reason), !x.ok); render(); })}">Recontactar</button>` : ''}`]], L)}`;
  }
  const L = await call('recontactList', { minDays: f.min, maxDays: f.max });
  return rcTabs() + `<div class="toolbar"><label>Última visita hace más de<input type="number" value="${f.min}" onchange="${on(e => { f.min = Number(e.target.value); render(); })}"></label><label>y menos de (días)<input type="number" value="${f.max}" onchange="${on(e => { f.max = Number(e.target.value); render(); })}"></label></div>
    ${table('recontacto', [['name', 'Clienta', 'text', r => `<b>${esc(r.name)}</b>`], ['last', 'Última visita'], ['days', 'Días', 'num'], ['service', 'Último servicio'],
      ['acc', '', 'text', r => `${wa(r.phone_valid ? r.phone : null, 'WhatsApp', `¡Hola, ${r.name.split(' ')[0]}! ¿Cómo estás? Te escribo de Éveil 💛 Hace un tiempito que no te vemos, ¿te busco un turno esta semana?`)} ${r.optin && r.phone_valid && can('menu.whatsapp') ? `<button class="mini" onclick="${on(async () => { const x = await call('recontact', r.id); toast(x.ok ? 'Mensaje enviado con horarios reales' : 'No se envió: ' + (x.result || x.reason), !x.ok); })}">Con ${esc(ST.assistant_name || 'Alba')}</button>` : ''}`]], L, { onRow: r => openClient(r.id) })}`;
};
const rcTabs = () => `<div class="toolbar"><h2 class="grow">Recontacto</h2>${[['visitas', 'Por última visita'], ['consultas', 'Consultas sin turno']].map(([k, l]) => `<button class="${S.rc.tab === k ? 'primary' : 'ghost'}" onclick="${on(() => { S.rc.tab = k; render(); })}">${l}</button>`).join('')}</div>`;

// ---------- observaciones con fecha + seguimientos que manda la asistente ----------
const FU_ST = { programado: '⏳ Programado', enviado: '✅ Enviado', omitido: '⏭ No se envió', cancelado: '✕ Cancelado' };
async function notesCard(c) {
  const [notes, fus] = await Promise.all([call('listNotes', c.id), call('listFollowups', { clientId: c.id })]); const A = ST.assistant_name || 'Alba';
  return `<section class="card"><h3>Observaciones</h3><p class="small muted">Lo que pase con la clienta (ej.: "se va a operar, vuelve a retirar en 3 días"). ${esc(A)} lo usa para hablarle con contexto y te propone cuándo escribirle.</p>
    <div class="row"><textarea id="nt_text" rows="2" placeholder="Ej.: Vino hoy, se hizo kapping. Se lo viene a retirar en 3 días porque la operan. Escribirle en mes y medio para ver cómo está."></textarea></div>
    <div class="row"><label>Fecha<input id="nt_day" type="date" value="${clock.date}"></label><button class="primary" onclick="${on(async () => { const r = await call('addNote', { clientId: c.id, text: v('nt_text'), day: v('nt_day') }); if (!r.ok) return toast('Escribí la observación', true); toast('Observación guardada'); if (r.suggestions.length) suggestModal(c, r.id, r.suggestions, v('nt_text')); else render(); })}">Guardar</button></div>
    ${notes.map(n => `<div class="note"><span class="small muted">${n.date} · ${esc(n.author || '')}</span><div>${esc(n.text)}</div>${can('menu.clientes') ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Borrar esta observación?', 'Borrar', async () => { await call('deleteNote', n.id); render(); }))}">✕</button>` : ''}</div>`).join('') || '<p class="small muted">Sin observaciones todavía.</p>'}
    <h4>Mensajes programados de ${esc(A)}</h4>
    ${fus.map(f => `<div class="hrow"><span><b>${f.date}</b> · ${esc(f.purpose_label)} · <span class="small">${FU_ST[f.status] || f.status}${f.result && f.status !== 'programado' ? ' — ' + esc(f.result) : ''}</span><br><span class="small">${esc(f.text)}</span></span>
      ${f.status === 'programado' ? `<span class="col"><button class="mini" onclick="${on(() => followupModal(c, f))}">Editar</button><button class="mini ghost" onclick="${on(async () => { await call('cancelFollowup', f.id); render(); })}">Cancelar</button></span>` : ''}</div>`).join('') || '<p class="small muted">Nada programado.</p>'}
    <button class="mini" onclick="${on(() => followupModal(c, null))}">+ Programar mensaje</button>
    ${c.phone_valid === 0 || !c.followup_optin ? `<p class="small warn">${c.phone_valid === 0 ? 'No tiene WhatsApp válido' : 'No acepta mensajes'}: los mensajes programados no se van a enviar.</p>` : ''}</section>`;
}
function suggestModal(c, noteId, sug, note) {
  const P = { como_esta: 'Preguntar cómo está', volver: 'Invitarla a volver', retiro: 'Recordar retiro / próximo turno', libre: 'Mensaje libre' };
  modal(`<h2>¿Querés que ${esc(ST.assistant_name || 'Alba')} le escriba?</h2><p class="small muted">Esto propone a partir de la observación. Revisá las fechas y el texto; se manda solo ese día a las ${esc(ST.followup_hour || '11:00')}.</p>
    ${sug.map((x, i) => `<div class="box"><label class="inline"><input type="checkbox" class="sg_on" data-i="${i}" checked> <b>${P[x.purpose]}</b> <span class="small muted">(${esc(x.why)})</span></label>
      <div class="row"><label>Día<input id="sg_d${i}" type="date" value="${x.date}"></label><label>Objetivo<select id="sg_p${i}">${Object.entries(P).map(([k, l]) => `<option value="${k}" ${x.purpose === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <textarea id="sg_t${i}" rows="3">${esc(x.text)}</textarea><button class="mini ghost" onclick="${on(async () => { const r = await call('aiDraftFollowup', { clientId: c.id, purpose: v('sg_p' + i), note }); $('#sg_t' + i).value = r.text; })}">✨ Que lo escriba ${esc(ST.assistant_name || 'Alba')}</button></div>`).join('')}
    <button class="primary wide" onclick="${on(async () => { for (const el of $$('.sg_on:checked')) { const i = el.dataset.i; await call('addFollowup', { clientId: c.id, noteId, date: v('sg_d' + i), purpose: v('sg_p' + i), text: v('sg_t' + i) }); } toast('Mensajes programados'); closeModal(); render(); })}">Programar los marcados</button>
    <button class="ghost wide" onclick="${on(() => { closeModal(); render(); })}">Ahora no</button>`, true);
}
async function followupModal(c, f) {
  const P = await call('followupPurposes'); const note = ((await call('listNotes', c.id))[0] || {}).text || '';
  modal(`<h2>${f ? 'Editar mensaje programado' : 'Programar mensaje'}</h2><div class="row"><label>Día<input id="fu_d" type="date" value="${f ? f.due_date : addDays(clock.date, 7)}"></label><label>Hora<input id="fu_h" type="time" value="${f?.due_time || ST.followup_hour || '11:00'}"></label></div>
    <label>Objetivo<select id="fu_p">${Object.entries(P).map(([k, l]) => `<option value="${k}" ${(f?.purpose || 'como_esta') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Mensaje<textarea id="fu_t" rows="4">${esc(f?.text || '')}</textarea></label>
    <button class="mini ghost" onclick="${on(async () => { const r = await call('aiDraftFollowup', { clientId: c.id, purpose: v('fu_p'), note }); $('#fu_t').value = r.text; })}">✨ Que lo escriba ${esc(ST.assistant_name || 'Alba')}</button>
    <p class="small muted">Si "invitarla a volver" y ya tiene un turno reservado, no se manda. Si responde, ${esc(ST.assistant_name || 'Alba')} sigue la conversación y le ofrece horarios reales.</p>
    <button class="primary wide" onclick="${on(async () => { const o = { date: v('fu_d'), time: v('fu_h'), purpose: v('fu_p'), text: v('fu_t') }; const r = f ? await call('updateFollowup', { id: f.id, ...o }) : await call('addFollowup', { clientId: c.id, ...o }); if (!r.ok) return toast('Completá el día y el mensaje', true); toast('Guardado'); closeModal(); render(); })}">Guardar</button>`);
}

async function prefsCard(c) {
  const [p, ph] = await Promise.all([call('clientPrefs', c.id), call('resultPhotos', c.id)]); const keys = Object.keys(PREFL).filter(k => p[k]);
  const thumbs = await Promise.all(ph.slice(0, 12).map(async f => ({ ...f, d: await call('photoData', f.file_id) })));
  return `<section class="card"><h3>Preferencias y fotos</h3>${keys.length ? `<div class="grid2">${keys.map(k => `<span>${PREFL[k]}</span><b>${esc(p[k])}</b>`).join('')}</div>` : '<p class="small muted">Se cargan desde el turno: "Guardar preferencias".</p>'}
    ${thumbs.length ? `<div class="row" style="flex-wrap:wrap">${thumbs.map(f => `<div style="width:120px"><img src="${f.d}" style="width:120px;height:120px;object-fit:cover;border-radius:10px;cursor:pointer" onclick="${on(() => modal(`<img src='${f.d}' style='max-width:100%'>`, true))}"><span class="small muted">${esc(f.fecha)} · ${esc(f.pro_name || '')}${f.web_ok ? ' · web' : ''}</span>
      ${can('menu.clientes') ? `<button class="mini ghost" onclick="${on(() => confirmBox('¿Borrar esta foto?', 'Borrar', async () => { await call('deleteResultPhoto', f.id); render(); }))}">Borrar</button>` : ''}</div>`).join('')}</div>` : ''}</section>`;
}
