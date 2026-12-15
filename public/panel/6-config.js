// ===================== WHATSAPP (Alba) =====================
VIEWS['wa.bandeja'] = async () => {
  if (S.conv) return vChat();
  const list = await call('inbox');
  return `<section class="card"><h3>Simulador de WhatsApp</h3><p class="muted small">Escribí como si fueras una clienta: ${esc(ST.assistant_name || 'Alba')} responde con la misma agenda del equipo. ${meta.mode === 'demo' ? 'Nada sale a WhatsApp real.' : ''}</p>
    <div class="row"><input id="newph" inputmode="tel" placeholder="Teléfono de prueba" value="54911${Math.floor(10000000 + Math.random() * 89999999)}"><button class="primary" onclick="${on(async () => { const r = await call('createClient', { first_name: '', phone: v('newph') }); const conv = await call('convForClient', r.id); S.conv = conv.id; render(); })}">Abrir chat</button></div></section>
    ${list.map(c => `<div class="item" onclick="${on(() => { S.conv = c.id; render(); })}"><div><b>${esc(c.name)}</b> ${c.paused ? '<span class="tag warn">Recepción</span>' : `<span class="tag ok">${esc(ST.assistant_name || 'Alba')}</span>`} ${c.attention ? `<span class="tag bad">${esc(c.attention)}</span>` : ''}<br><span class="muted small">${esc((c.last_body || '').slice(0, 90))}</span></div></div>`).join('') || '<p class="muted">Sin conversaciones todavía.</p>'}`;
};
async function vChat() {
  const conv = await call('getConv', S.conv); const msgs = await call('messages', S.conv); const c = await call('getClient', conv.client_id);
  const who = { lia: (ST.assistant_name || 'Asistente'), auto: 'Aviso automático', recepcion: 'Recepción', clienta: '' };
  return `<div class="chathead"><button class="ghost" onclick="${on(() => { S.conv = null; render(); })}">◀</button><div class="grow"><b>${esc(c.name || phoneShow(c.phone))}</b><br><span class="small muted">${phoneShow(c.phone)} · ${c.tags.join(' · ')}</span></div>
    ${conv.paused ? `<button class="primary mini" onclick="${on(async () => { await call('resumeConv', S.conv); toast('El asistente retomó el chat'); render(); })}">Reactivar asistente</button>` : `<button class="mini" onclick="${on(async () => { await call('handoff', S.conv, 'Tomado por recepción desde el panel'); render(); })}">Pausar asistente</button>`}</div>
    ${conv.paused ? `<div class="banner">⏸ Asistente pausado: ${esc(conv.handoff_reason || 'recepción a cargo')}</div>` : ''}
    <div id="chatlog" class="chat">${msgs.map(m => `<div class="msg ${m.direction}"><div class="bub">${m.direction === 'out' ? `<div class="who">${who[m.author] || m.author}${m.template ? ' · plantilla ' + m.template : ''}</div>` : ''}${esc(m.body).replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}<div class="meta">${m.direction === 'out' ? esc(m.status) : ''}</div></div></div>`).join('')}</div>
    <div class="composer"><label class="inline small"><input type="checkbox" id="asstaff" ${S.staff ? 'checked' : ''} onchange="${on(e => { S.staff = e.target.checked; })}"> Responder como recepción</label>
    <div class="row"><label class="mini ghost" style="flex:0 0 auto;cursor:pointer;border:1px solid var(--acc2);border-radius:10px;padding:6px 9px;margin:0">📷<input type="file" accept="image/*" style="display:none" onchange="${on(async e => { const f = e.target.files[0]; if (!f) return; const d = await fileToDataURL(f); const r = await API.sim(c.phone, v('say') || '', { mime: d.slice(5, d.indexOf(';')), data: d.split(',')[1], dataUrl: d }); render(); })}"></label><input id="say" placeholder="${S.staff ? 'Mensaje de recepción…' : 'Escribí como la clienta…'}" onkeydown="${on(e => { if (e.key === 'Enter') sendSay(c.phone); })}"><button class="primary" onclick="${on(() => sendSay(c.phone))}">Enviar</button></div>
    <div class="row wrap quick">${['Hola! cuánto sale el soft gel?', 'Quiero semi el martes', 'Lifting el sábado con Liana', 'la primera', 'Lo voy a pensar', 'Quiero hablar con una persona', 'cuántos sellos tengo?'].map(q => `<button class="mini ghost" onclick="${on(() => { $('#say').value = q; sendSay(c.phone); })}">${esc(q)}</button>`).join('')}</div></div>`;
}
async function sendSay(phone) { const t = v('say'); if (!t) return; if ($('#asstaff')?.checked) await call('staffSend', S.conv, t); else { const r = await API.sim(phone, t); if (r.paused) toast('Chat pausado: le llega a recepción'); } render(); }
VIEWS['wa.seguimientos'] = async () => {
  const st = S.fus || 'programado'; const L = await call('listFollowups', { status: st === 'todos' ? null : st });
  return `<div class="toolbar"><h2 class="grow">Mensajes programados</h2>${[['programado', 'Programados'], ['enviado', 'Enviados'], ['todos', 'Todos']].map(([k, l]) => `<button class="${st === k ? 'primary' : 'ghost'}" onclick="${on(() => { S.fus = k; render(); })}">${l}</button>`).join('')}</div>
    <p class="small muted">Salen solos el día indicado (fuera del horario de silencio). Se programan desde las observaciones de cada clienta.</p>
    ${table('fus', [['date', 'Día'], ['name', 'Clienta', 'text', r => `<b>${esc(r.name)}</b>`], ['purpose_label', 'Objetivo'], ['text', 'Mensaje', 'text', r => `<span class="small">${esc(r.text)}</span>`], ['status', 'Estado', 'text', r => (FU_ST[r.status] || r.status) + (r.result && r.status !== 'programado' ? `<br><span class="small muted">${esc(r.result)}</span>` : '')]], L, { onRow: r => openClient(r.client_id) })}`;
};
VIEWS['wa.semaforo'] = async () => {
  const rows = await call('maintenanceBoard', { weekOnly: S.week }); const jobs = isAdmin() ? await call('listJobs', 30) : [];
  const dot = { verde: '🟢', amarillo: '🟡', rojo: '🔴', reservada: '🔵' };
  const K = { sena_rescate: '💸 Seña sin pagar (Alba le escribe)', consulta2: '💬 Seguimiento 2', consulta3: '💬 Seguimiento 3 (último)', followup: '💬 Mensaje programado', maintenance: '🔁 Mantenimiento', review: '⭐ Reseña', consulta: '💬 Consulta sin reserva', reminder: '⏰ Recordatorio', noshow: '✗ No asistió', recontacto: '📣 Recontacto', sena_vencida: '💸 Seña vencida', email_reminder: '✉️ Recordatorio por mail' };
  return `<div class="toolbar"><h2 class="grow">Semáforo de mantenimiento</h2><button class="${S.week ? 'primary' : 'ghost'}" onclick="${on(() => { S.week = true; render(); })}">Esta semana</button><button class="${!S.week ? 'primary' : 'ghost'}" onclick="${on(() => { S.week = false; render(); })}">Todas</button></div>
    ${rows.map(r => `<div class="item"><div>${dot[r.color]} <b>${esc(r.name)}</b> · ${esc(r.service)}<br><span class="small">Día ${r.days} de ${r.cycle_days} · aviso ${fdate(r.notice_date)}${r.custom ? ' · plazo personalizado' : ''}</span><br><span class="small muted">${r.next_appt ? 'Ya reservó: ' + r.next_appt : r.job_status ? 'Aviso: ' + r.job_status : ''}${!r.optin ? ' · no acepta avisos' : ''}</span></div>
      <button class="mini ghost" onclick="${on(() => openClient(r.client_id))}">Ficha</button></div>`).join('') || '<p class="muted">Nada para mostrar.</p>'}
    ${isAdmin() ? `<section class="card"><h3>Avisos automáticos</h3><button class="mini" onclick="${on(afterClock)}">Procesar avisos vencidos ahora</button>
      ${jobs.map(j => `<p class="small">${K[j.kind] || j.kind} · ${esc([j.first_name, j.last_name].filter(Boolean).join(' ') || j.phone)} · ${fdate(absDate(j.due_at))} ${absTime(j.due_at)} · <b>${esc(j.status)}</b>${j.result ? ' — ' + esc(j.result) : ''}</p>`).join('')}</section>` : ''}`;
};
VIEWS['wa.club'] = async () => {
  const [st, rw] = await Promise.all([call('settings'), call('listRewards')]); const ad = isAdmin();
  return `<section class="card"><h3>Éveil Club · premios</h3>${rw.map(r => `<label class="inline"><input type="checkbox" ${r.active ? 'checked' : ''} ${ad ? '' : 'disabled'} onchange="${on(async e => { await call('saveReward', { ...r, active: e.target.checked ? 1 : 0 }); toast('Guardado'); })}"> ${esc(r.name)}</label>`).join('')}
    <label>Modalidad<select id="k_reward_mode"><option value="choice" ${st.reward_mode === 'choice' ? 'selected' : ''}>La clienta elige uno entre los activos</option><option value="single" ${st.reward_mode === 'single' ? 'selected' : ''}>Un solo premio</option></select></label>
    <label>Premio único<select id="k_single_reward">${rw.map(r => `<option value="${r.id}" ${st.single_reward === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    <label>Sellos para el premio<input id="k_stamps_needed" type="number" value="${st.stamps_needed}"></label>
    <p class="small muted">Un sello por visita (máx. uno por día). Nunca depende de dejar reseña. Cada canje queda atado a un turno.</p></section>
  <section class="card"><h3>Pedido de reseña (el mismo día de la visita)</h3><label>Link de Google<input id="k_google_review_url" value="${esc(st.google_review_url)}"></label>
    <label>Mensaje ({nombre}, {link}, {club})<textarea id="k_review_message" rows="4">${esc(st.review_message)}</textarea></label><label>Si no es miembro<textarea id="k_review_club_invite">${esc(st.review_club_invite)}</textarea></label><label>Si es miembro ({sellos}, {meta})<input id="k_review_club_member" value="${esc(st.review_club_member)}"></label></section>
  ${ad ? saveBtn(['reward_mode', 'single_reward', 'stamps_needed', 'google_review_url', 'review_message', 'review_club_invite', 'review_club_member']) : ''}`;
};
function saveBtn(keys, label = 'Guardar') {
  return `<button class="primary" onclick="${on(async () => { const o = {}; for (const k of keys) { const el = document.getElementById('k_' + k); if (!el) continue; o[k] = el.classList.contains('rtebox') ? richVal('k_' + k) : el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value; } await call('saveSettings', o); await loadBase(); toast('Guardado'); render(); })}">${label}</button>`;
}

// ===================== CONFIGURACIÓN =====================
VIEWS['config.usuarios'] = async () => {
  const [users, cat] = await Promise.all([call('listUsers'), call('permCatalog')]);
  return `<div class="toolbar"><h2 class="grow">Usuarios</h2><button class="primary" onclick="${on(() => editUser({ name: '', login: '', role: 'profesional', perms: cat.presets.profesional, agendas: [], active: 1 }, cat))}">+ Usuario</button></div>
    ${table('usuarios', [['name', 'Nombre', 'text', u => `<b>${esc(u.name)}</b>${u.active ? '' : ' <span class="chip">inactivo</span>'}`], ['login', 'Usuario'], ['ag', 'Agendas que ve', 'text', u => { const a = u.agendas ? JSON.parse(u.agendas) : null; return a && a.length ? a.map(id => esc((PROS.find(p => p.id === id) || {}).name || id)).join(', ') : (u.role === 'admin' ? 'todas' : '—'); }],
      ['role', 'Rol', 'text', u => ({ admin: 'Administración', profesional: 'Profesional', recepcion: 'Recepción' }[u.role] || u.role)], ['has_pin', 'Contraseña', 'text', u => u.has_pin ? '✓' : '<span class="chip warn">sin contraseña</span>']], users.map(u => ({ ...u, agendas: u.agendas })), { onRow: u => editUser(u, cat), search: false })}`;
};
function editUser(u, cat) {
  const perms = new Set(Array.isArray(u.perms) ? u.perms : (cat.presets[u.role] || [])); const ag = new Set(u.agendas ? (typeof u.agendas === 'string' ? JSON.parse(u.agendas) : u.agendas) : []);
  modal(`<h2>${u.id ? esc(u.name) : 'Nuevo usuario'}</h2><div class="row"><label>Nombre<input id="u_n" value="${esc(u.name)}"></label><label>Usuario<input id="u_l" autocapitalize="off" value="${esc(u.login || '')}"></label></div>
    <div class="row"><label>${u.has_pin ? 'Nueva contraseña (vacío = no cambiar)' : 'Contraseña'}<input id="u_p" type="password" autocomplete="new-password"></label><label>Preajuste de rol<select id="u_r" onchange="${on(e => { const pr = new Set(cat.presets[e.target.value] || []); $$('.u_perm').forEach(x => x.checked = pr.has(x.dataset.k)); })}">${[['admin', 'Administración'], ['recepcion', 'Recepción'], ['profesional', 'Profesional']].map(([k, l]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <label>Su agenda (la que atiende)<select id="u_pro"><option value="">—</option>${PROS.map(p => `<option value="${p.id}" ${u.pro_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <h4>Agendas que ve</h4><div class="checks">${PROS.map(p => `<label class="inline"><input type="checkbox" class="u_ag" value="${p.id}" ${ag.has(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div><p class="small muted">Sin marcar = todas (administración) o sólo la suya.</p>
    <h4>Permisos</h4>${Object.entries(cat.groups).map(([g, list]) => `<details ${g === 'Menú' || g === 'Turno' ? 'open' : ''}><summary>${esc(g)}</summary><div class="checks">${list.map(([k, l]) => `<label class="inline small"><input type="checkbox" class="u_perm" data-k="${k}" ${perms.has(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div></details>`).join('')}
    <p class="small muted">"Ficha sin datos de contacto": ve el nombre de la clienta en la agenda pero nunca su teléfono, mail ni DNI.</p>
    <label class="inline"><input id="u_a" type="checkbox" ${u.active ? 'checked' : ''}> Activo</label>
    ${meta.mode === 'demo' ? '<p class="small muted">En la demo no se usan contraseñas: probá los permisos con "Ver como".</p>' : ''}
    <button class="primary wide" onclick="${on(async () => { await call('saveUser', { id: u.id, name: v('u_n'), login: v('u_l'), role: v('u_r'), pro_id: num('u_pro'), password: v('u_p') || undefined, perms: $$('.u_perm:checked').map(x => x.dataset.k), agendas: $$('.u_ag:checked').map(x => Number(x.value)), active: v('u_a') }); toast('Usuario guardado'); closeModal(); render(); })}">Guardar</button>`, true);
}
VIEWS['config.banner'] = async () => {
  const st = await call('settings'); const img = k => st[k] ? `<img src="${st[k]}" class="banner-prev">` : '<p class="muted small">Sin imagen</p>';
  const set = k => pickImage(async d => { await call('saveSettings', { [k]: d }); toast('Banner guardado'); render(); }, 1600);
  return `<section class="card"><h3>Banner principal</h3>${img('banner_main')}<div class="row"><button onclick="${on(() => set('banner_main'))}">Elegir imagen</button>${st.banner_main ? `<button class="ghost" onclick="${on(async () => { await call('saveSettings', { banner_main: '' }); render(); })}">Quitar</button>` : ''}</div></section>
    <section class="card"><h3>Banner secundario</h3>${img('banner_secondary')}<div class="row"><button onclick="${on(() => set('banner_secondary'))}">Elegir imagen</button>${st.banner_secondary ? `<button class="ghost" onclick="${on(async () => { await call('saveSettings', { banner_secondary: '' }); render(); })}">Quitar</button>` : ''}</div></section>
    <p class="small muted">Se ven arriba de todo en la web de reservas.</p>`;
};
VIEWS['config.novedad'] = async () => { const st = await call('settings');
  return `<section class="card"><h3>Novedad</h3><p class="small muted">Aparece arriba en la web donde reservan las clientas.</p><label>Texto<input id="k_novedad" value="${esc(st.novedad)}"></label><label class="inline"><input id="k_novedad_active" type="checkbox" ${st.novedad_active ? 'checked' : ''}> Mostrar</label>${saveBtn(['novedad', 'novedad_active'])}</section>`; };
VIEWS['config.terminos'] = async () => { const st = await call('settings');
  return `<section class="card"><h3>Términos y condiciones</h3><label class="inline"><input id="k_terms_active" type="checkbox" ${st.terms_active ? 'checked' : ''}> Módulo activo (la clienta tiene que aceptarlos para reservar)</label>
    <label>Texto del botón<input id="k_terms_button" value="${esc(st.terms_button)}"></label><label>Texto completo<textarea id="k_terms_text" rows="22">${esc(st.terms_text)}</textarea></label>${saveBtn(['terms_active', 'terms_button', 'terms_text'])}</section>`; };
VIEWS['config.textofinal'] = async () => { const st = await call('settings');
  return `<section class="card"><h3>Texto de reserva finalizada</h3><p class="small muted">Lo ve la clienta al terminar de reservar. *texto* = negrita.</p><textarea id="k_final_text" rows="5">${esc(st.final_text)}</textarea>${saveBtn(['final_text'])}</section>`; };
async function emailBox() {
  if (!isAdmin()) return '';
  const m = await API.call('emailCredStatus').catch(() => ({}));
  const save = on(async () => { await API.call('saveEmailCredentials', { key: v('em_key'), from: v('em_from') }); toast('Mail conectado'); await loadBase(); render(); });
  const test = on(async () => { const r = await API.call('emailTest', { to: v('em_to') }); toast('Mandé una prueba a ' + r.to); });
  const off = on(() => confirmBox('¿Desconectar el mail? Dejan de salir los recordatorios y avisos por mail.', 'Desconectar', async () => { await API.call('saveEmailCredentials', { remove: true }); await loadBase(); render(); }));
  const dom = (m.domains || []).map(d => `${esc(d.name)}: <b>${d.status === 'verified' ? '✓ verificado' : esc(d.status)}</b>`).join(' · ');
  return `<section class="card" style="background:#fffdf8"><h3>✉️ Mails a las clientas (Resend)</h3>${m.configured
    ? `<p>🟢 <b>Mail conectado</b> · sale desde <b>${esc(m.from || '')}</b>${dom ? '<br><span class="small">' + dom + '</span>' : ''}</p>
       <div class="row"><input id="em_to" type="email" placeholder="tu mail para la prueba"><button class="mini" onclick="${test}">Mandar prueba</button><button class="mini ghost" onclick="${off}">Desconectar</button></div>`
    : `<p>⚪ <b>Sin conectar.</b> Con esto salen solos los mails de reserva, cambios, cancelación y el <b>recordatorio del día anterior</b>.</p>`}
    ${m.fromEnv ? '' : `<label>${m.configured ? 'Cambiar API key' : 'API key de Resend'}<input id="em_key" type="password" autocomplete="off" placeholder="re_…"></label>
    <label>Remitente<input id="em_from" value="${esc(m.from || 'Éveil Estudio <turnos@eveilestudio.ar>')}"></label>
    <div class="row"><button class="primary" onclick="${save}">${m.configured ? 'Guardar' : 'Conectar mail'}</button></div>`}
    <p class="small muted">La clave queda guardada sólo en el servidor.</p></section>`;
}
VIEWS['config.mensajes'] = async () => {
  const st = await call('settings'); const M = st.messages; const k = S.msg || Object.keys(M)[0]; const m = M[k];
  const vars = ['{$MARCA}', '{$SUCURSAL}', '{$CLIENTE_NOMBRE}', '{$TURNO_FECHA}', '{$TURNO_FECHA_DENTRO_DE}', '{$TURNO_DIA}', '{$TURNO_HORA}', '{$TURNO_DIRECCION}', '{$TURNO_MAPA}', '{$TURNO_ZOOM}', '{$AGENDA}', '{$SERVICIOS}', '{$URL_WEB}', '{$URL_CONFIRMA_ASIST}', '{$INDICACIONES}', '{$DESCUENTO_EFECTIVO}'];
  const emails = isAdmin() ? await call('listEmails', 15) : [];
  return `<div class="toolbar"><h2 class="grow">Mensajes</h2></div>${await emailBox()}${table('msgs', [['title', 'Mensaje'], ['channel', 'Canal', 'text', x => x.channel === 'email' ? 'Email' : 'WhatsApp'], ['mode', 'Envío', 'text', x => x.mode === 'manual' ? 'Manual (botón)' : x.key === 'recordatorio' ? 'Automático, 1 día antes' : 'Automático'], ['active', 'Activo', 'text', x => x.active ? '✓' : '—']],
      Object.entries(M).map(([key, x]) => ({ key, ...x })), { search: false, download: false, onRow: x => { S.msg = x.key; render(); } })}
    <section class="card"><h3>${esc(m.title)}</h3><label class="inline"><input id="mg_a" type="checkbox" ${m.active ? 'checked' : ''}> Activo</label>
      ${m.channel === 'email' ? `<label>Asunto<input id="mg_s" value="${esc(m.subject || '')}"></label>` : ''}<label>Texto<textarea id="mg_t" rows="9">${esc(m.text)}</textarea></label>
      <p class="small">Variables: ${vars.map(x => `<button class="mini ghost" onclick="${on(() => { const t = $('#mg_t'); const p = t.selectionStart; t.value = t.value.slice(0, p) + x + t.value.slice(p); })}">${x}</button>`).join(' ')}</p>
      <div class="row"><button class="primary" onclick="${on(async () => { await call('saveMessage', k, { active: !!v('mg_a'), text: v('mg_t'), ...(m.channel === 'email' ? { subject: v('mg_s') } : {}) }); toast('Mensaje guardado'); render(); })}">Guardar</button>
      <button onclick="${on(async () => { const r = await call('previewMsg', k, v('mg_t')); $('#mg_prev').innerHTML = `<div class="box">${esc(r.text).replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</div>`; })}">Vista previa</button>
      <button class="ghost" onclick="${on(() => confirmBox('¿Volver al texto original?', 'Restaurar', async () => { await call('restoreMessage', k); render(); }, false))}">Restaurar original</button></div><div id="mg_prev"></div>
      ${m.channel === 'email' ? `<p class="small muted">Los mails salen desde el servidor cuando se cargue el servicio de envío (EMAIL_API_KEY). ${ST.email_live ? '🟢 Envío activo.' : '⚪ Todavía no está activo: quedan registrados como "sin configurar".'}</p>` : ''}</section>
    ${emails.length ? `<section class="card"><h3>Últimos mails</h3>${emails.map(e => `<p class="small">${fdate(absDate(e.created_at))} ${absTime(e.created_at)} · ${esc(e.subject)} → ${esc(e.to_addr)} · <b>${esc(e.status)}</b></p>`).join('')}</section>` : ''}`;
};
VIEWS['config.eliminados'] = async () => {
  const f = S.el = S.el || { dni: '' }; const p = periodRange(); const L = await call('deletedAppts', { ...p, dni: f.dni });
  return periodBar(`<input placeholder="Filtrar por DNI" value="${esc(f.dni)}" onchange="${on(e => { f.dni = e.target.value; render(); })}">`) + table('eliminados', [['date', 'Fecha del turno', 'text', x => fdate(x.date)], ['time', 'Hora'], ['dni', 'DNI'], ['name', 'Clienta'], ['list_total', 'Precio', 'money'], ['paid', 'Cobrado', 'money'], ['deleted_on', 'Eliminado', 'text', x => fdate(x.deleted_on.slice(0, 10)) + ' ' + x.deleted_on.slice(11)], ['delete_reason', 'Motivo', 'text', x => esc((x.delete_reason || '') + (x.deleted_by ? ' · ' + x.deleted_by : ''))],
    ['acc', '', 'text', x => can('tur.borrar') && x.date >= clock.date ? `<button class="mini" onclick="${on(async () => { const r = await call('restoreAppt', { id: x.id }); if (!r.ok) return toast(REASON[r.reason] || r.reason, true); toast('Turno restaurado'); render(); })}">Restaurar</button>` : '']], L);
};
VIEWS['config.cuentas'] = async () => { const L = await call('listAccounts');
  return `<h2>Cuentas contables</h2>${L.map(a => `<div class="row"><input id="ac_c${a.key}" type="number" value="${a.code ?? ''}" style="max-width:70px"><input id="ac_n${a.key}" value="${esc(a.name)}"><label class="inline"><input id="ac_a${a.key}" type="checkbox" ${a.active ? 'checked' : ''}> activa</label><button onclick="${on(async () => { await call('saveAccount', { key: a.key, name: v('ac_n' + a.key), code: num('ac_c' + a.key), active: v('ac_a' + a.key) }); toast('Guardado'); })}">✓</button></div>`).join('')}
    <div class="row"><input id="ac_new" placeholder="Nueva cuenta"><button onclick="${on(async () => { await call('saveAccount', { name: v('ac_new') }); render(); })}">Agregar</button></div>`; };
VIEWS['config.estados'] = async () => { const st = await call('settings'); const E2 = st.estados;
  return `<h2>Estados de asistencia</h2><p class="small muted">Título, texto del botón que ve la clienta en el link de confirmación, y color.</p>${Object.entries(E2).map(([k, e]) => `<div class="row"><label>Título<input id="es_t${k}" value="${esc(e.title)}"></label><label>Botón<input id="es_b${k}" value="${esc(e.button || '')}"></label><label>Color<input id="es_c${k}" type="color" value="${e.color}"></label></div>`).join('')}
    <button class="primary" onclick="${on(async () => { const o = {}; for (const k of Object.keys(E2)) o[k] = { title: v('es_t' + k), button: v('es_b' + k), color: v('es_c' + k) }; await call('saveSettings', { estados: o }); await loadBase(); toast('Estados guardados'); render(); })}">Guardar</button>`; };
const GCOL = [['1', '#7986cb', 'Lavanda'], ['2', '#33b679', 'Salvia'], ['3', '#8e24aa', 'Uva'], ['4', '#e67c73', 'Flamenco'], ['5', '#f6bf26', 'Banana'], ['6', '#f4511e', 'Mandarina'], ['7', '#039be5', 'Pavo real'], ['8', '#616161', 'Grafito'], ['9', '#3f51b5', 'Arándano'], ['10', '#0b8043', 'Albahaca'], ['11', '#d50000', 'Tomate']];
VIEWS['config.gcal'] = async () => {
  const st = isAdmin() && meta.mode !== 'demo' ? await API.call('gcalOAuthStatus').catch(() => ({})) : {};
  const save = on(async () => { await API.call('saveGcalOAuth', { clientId: v('go_id'), clientSecret: v('go_sec') }); toast('Google Calendar configurado'); render(); });
  const off = on(() => confirmBox('¿Desconectar Google Calendar del estudio? Nadie más va a poder conectar su calendario hasta que lo vuelvas a cargar.', 'Desconectar', async () => { await API.call('saveGcalOAuth', { remove: true }); render(); }));
  const admin = isAdmin() ? `<section class="card" style="background:#fffdf8"><h3>Configuración del estudio</h3>${st.configured ? '<p>🟢 <b>Listo.</b> Cada persona ya puede conectar su calendario desde su panel.</p>' : '<p>⚪ <b>Falta cargar la app de Google.</b> Pegá el ID de cliente y el secreto que te dio Google Cloud.</p>'}
    <label>${st.configured ? 'Cambiar ID de cliente' : 'ID de cliente'}<input id="go_id" autocomplete="off" placeholder="…apps.googleusercontent.com"></label>
    <label>${st.configured ? 'Cambiar secreto' : 'Secreto del cliente'}<input id="go_sec" type="password" autocomplete="off" placeholder="GOCSPX-…"></label>
    <div class="row"><button class="primary" onclick="${save}">Guardar</button>${st.configured ? `<button class="ghost" onclick="${off}">Desconectar</button>` : ''}</div>
    <p class="small muted">Dirección de redireccionamiento para Google: <code>${esc(st.redirect || '')}</code>. Las claves quedan guardadas sólo en el servidor.</p>
    ${(st.colors || []).length ? `<h4>Color de cada profesional en el calendario</h4><p class="small muted">Los turnos de cada una aparecen con su color. ⏳ = falta la seña · ✓ = ya se hizo.</p>${st.colors.map(p => `<div class="hrow"><b>${esc(p.name)}</b><span class="row">${GCOL.map(([id, hex, nm]) => `<button title="${nm}" onclick="${on(async () => { await API.call('saveGcalColor', { proId: p.id, color: id }); toast('Color de ' + p.name + ': ' + nm); render(); })}" style="width:26px;height:26px;border-radius:50%;background:${hex};border:${String(p.color) === id ? '3px solid #2E3440' : '1px solid #0002'};padding:0;cursor:pointer"></button>`).join('')}</span></div>`).join('')}` : ''}
    ${(st.users || []).length ? `<h4>Quiénes lo conectaron</h4>${st.users.map(u => `<div class="hrow"><span><b>${esc(u.name || 'Usuario ' + u.user_id)}</b> · ${esc(u.email || '')}${u.error ? ' · <span style="color:var(--bad)">' + esc(u.error) + '</span>' : u.synced_at ? ' · ✓ al día' : ''}</span></div>`).join('')}` : ''}</section>` : '';
  return `<section class="card"><h3>Google Calendar</h3><p class="small">Cada persona conecta <b>su</b> Google Calendar desde su panel y le aparece un calendario <b>"Éveil · Turnos"</b> que se actualiza solo: las profesionales ven sus turnos y las administradoras, todos. No muestra teléfonos, mails ni DNI.</p>${await gcalMineHTML()}</section>${admin}`;
};
async function mpCredBox() {
  if (!isAdmin()) return `<p class="small muted">${ST.mp_live ? '🟢 Mercado Pago conectado.' : '⚪ Mercado Pago sin conectar.'}</p>`;
  const m = await API.call('mpCredStatus').catch(() => ({}));
  const save = on(async () => { const r = await API.call('saveMpCredentials', { token: v('mp_tok'), secret: v('mp_sec') }); toast(r.test ? 'Conectado en modo PRUEBA' : 'Mercado Pago conectado'); await loadBase(); render(); });
  const off = on(() => confirmBox('¿Desconectar Mercado Pago? Las clientas no van a poder pagar la seña con Mercado Pago hasta que lo vuelvas a conectar.', 'Desconectar', async () => { await API.call('saveMpCredentials', { remove: true }); await loadBase(); render(); }));
  return `<div class="card" style="background:#fffdf8">${m.configured
    ? `<p>🟢 <b>Mercado Pago conectado</b>${m.account ? ' · cuenta <b>' + esc(m.account) + '</b>' : ''}${m.test ? ' · <b>modo prueba</b> (no cobra de verdad)' : ''}</p>`
    : `<p>⚪ <b>Mercado Pago sin conectar.</b> Pegá acá el <b>Access Token de producción</b> (empieza con <code>APP_USR-</code>), que está en tu app de Mercado Pago Developers → Credenciales de producción.</p>`}
    ${m.fromEnv ? '<p class="small muted">La clave está cargada en el servidor.</p>' : `<label>${m.configured ? 'Cambiar Access Token' : 'Access Token'}<input id="mp_tok" type="password" autocomplete="off" placeholder="APP_USR-…"></label>
    <label>Clave secreta de las notificaciones (opcional)<input id="mp_sec" type="password" autocomplete="off" placeholder="${m.secret ? 'cargada · pegá otra para cambiarla' : 'la que te da Mercado Pago en Webhooks'}"></label>
    <div class="row"><button class="primary" onclick="${save}">${m.configured ? 'Guardar' : 'Conectar Mercado Pago'}</button>${m.configured ? `<button class="ghost" onclick="${off}">Desconectar</button>` : ''}</div>`}
    <p class="small muted">La clave queda guardada sólo en el servidor y nunca se vuelve a mostrar. Avisos de pago: <code>${esc(m.webhook || '')}</code>. El alias sigue disponible como alternativa.</p></div>`;
}
VIEWS['config.senas'] = async () => { const st = await call('settings'); const b = (k, l) => `<label class="inline"><input id="k_${k}" type="checkbox" ${st[k] ? 'checked' : ''}> ${l}</label>`, n = (k, l) => `<label>${l}<input id="k_${k}" type="number" value="${st[k]}"></label>`;
  return `<section class="card"><h3>Cobro de señas</h3>${b('sena_required', 'Seña requerida')}${n('deposit_percent', 'Porcentaje de seña')}${b('sena_full_enabled', 'Permitir pago total')}${n('sena_full_discount', 'Descuento por pago total (%)')}
    ${b('sena_pay_in_store', 'Permitir pagar en el local')}${b('sena_complete_online', 'Permitir completar el saldo online')}${n('sena_notice_days', 'Aviso para completar el pago (días antes)')}
    ${b('sena_autocancel', 'Cancelar automáticamente si la seña no está pagada')}${n('sena_autocancel_hours', 'Horas antes del turno')}${n('sena_web_minutes', 'Reservas de la clienta (web o WhatsApp): minutos para pagar la seña antes de que Alba le escriba')}${n('sena_grace_min', 'Minutos extra después del mensaje de Alba antes de liberar el horario')}${n('sena_short_window_min', 'Reservas de recepción con menos de 48 h: minutos para pagar (0 = no se cancela sola)')}
    <h4>Mercado Pago</h4>${b('mp_enabled', 'Ofrecer pagar la seña con Mercado Pago (se acredita y confirma el turno solo)')}
    ${meta.mode === 'demo' ? '<p class="small muted">En la demo el pago se simula. El alias sigue disponible como alternativa.</p>' : await mpCredBox()}
    <h4>Transferencia</h4><label>Alias<input id="k_bank_alias" value="${esc(st.bank_alias)}"></label><label>A nombre de<input id="k_bank_holder" value="${esc(st.bank_holder)}"></label>${n('cash_discount', 'Descuento abonando en efectivo (%)')}
    <p class="small muted">La seña se paga por transferencia al alias y la clienta sube el comprobante. Cada agenda puede tener otro % (Turnos → Agendas) y cada clienta puede quedar exceptuada (en su ficha).</p>
    ${saveBtn(['sena_web_minutes', 'sena_grace_min', 'mp_enabled', 'sena_required', 'deposit_percent', 'sena_full_enabled', 'sena_full_discount', 'sena_pay_in_store', 'sena_complete_online', 'sena_notice_days', 'sena_autocancel', 'sena_autocancel_hours', 'sena_short_window_min', 'bank_alias', 'bank_holder', 'cash_discount'])}</section>`; };
VIEWS['config.alba'] = async () => {
  const [st, info] = await Promise.all([call('settings'), API.call('status')]);
  return `<section class="card"><h3>Asistente</h3><label>Nombre de la asistente<input id="k_assistant_name" value="${esc(st.assistant_name || '')}"></label>
    <label>Políticas, cuidados y preguntas frecuentes (responde con esto)<textarea id="k_kb_text" rows="10">${esc(st.kb_text)}</textarea></label><label>Horario del estudio (texto)<input id="k_studio_hours_text" value="${esc(st.studio_hours_text)}"></label><label>Dirección (texto corto)<input id="k_address" value="${esc(st.address)}"></label>
    <label>Dirección completa (mensajes)<input id="k_address_full" value="${esc(st.address_full)}"></label><label>Link de la web de reservas<input id="k_public_url" value="${esc(st.public_url)}"></label><label>Mail del estudio (aviso de cada reserva)<input id="k_admin_email" type="email" value="${esc(st.admin_email || '')}"></label></section>
  ${meta.mode === 'demo' ? `<section class="card"><h3>WhatsApp</h3><p class="small muted">En la demo todo queda en el simulador.</p>` : await waBox(st)}
    <h3>IA</h3><p>${info.ai.configured ? '🟢 Conectada · ' + esc(info.ai.model) : '⚪ sin clave: responde el agente local con las mismas reglas'}</p>
    ${info.ai.configured ? `<button class="ghost mini" onclick="${on(() => confirmBox('¿Quitar la clave de la IA? Alba vuelve a responder con el agente local.', 'Quitar', async () => { await API.call('saveAiKey', { remove: true }); toast('Clave quitada'); render(); }))}">Quitar clave</button>`
      : `<label>Clave de Anthropic (console.anthropic.com → API Keys, empieza con sk-ant-)<input id="ai_key" type="password" autocomplete="off" placeholder="sk-ant-…"></label><button class="primary" onclick="${on(async () => { await API.call('saveAiKey', { key: v('ai_key') }); toast('IA conectada'); render(); })}">Conectar IA</button>`}<label class="inline"><input id="k_ai_enabled" type="checkbox" ${st.ai_enabled ? 'checked' : ''} ${info.ai.configured ? '' : 'disabled'}> Usar IA</label></section>
  <section class="card"><h3>Comprobantes y comunicados</h3><label class="inline"><input id="k_receipt_auto" type="checkbox" ${st.receipt_auto ? 'checked' : ''}> Que ${esc(st.assistant_name || 'Alba')} confirme sola los turnos cuando el comprobante coincide (monto, alias/titular, fecha y número de operación nuevo)</label>
    <label>Antigüedad máxima del comprobante (días)<input id="k_receipt_max_days" type="number" value="${st.receipt_max_days}"></label>
    <div class="row"><label>Costo por mensaje de marketing de Meta (US$)<input id="k_meta_marketing_usd" type="number" step="0.0001" value="${st.meta_marketing_usd}"></label><label>Dólar para calcular ($)<input id="k_usd_ars" type="number" value="${st.usd_ars}"></label></div></section>
  ${saveBtn(['assistant_name', 'kb_text', 'studio_hours_text', 'address', 'address_full', 'public_url', 'admin_email', 'ai_enabled', 'receipt_auto', 'receipt_max_days', 'meta_marketing_usd', 'usd_ars'])}
  ${meta.mode === 'demo' ? '' : await tplBox(info.templates)}`;
};
// ---- WhatsApp por Kapso: conectar, modo prueba y plantillas ----
async function waBox(st) {
  const w = await API.call('waStatus').catch(() => ({}));
  if (w.fromEnv) return `<section class="card"><h3>WhatsApp</h3><p>🟢 Conectado con credenciales del servidor.</p>`;
  const connect = on(async () => { const k = v('wa_key'); if (!k) return toast('Pegá la API key', true); $('#wa_msg').textContent = 'Conectando…';
    try { const r = await API.call('waConnect', { apiKey: k }); toast('WhatsApp conectado en modo prueba'); await loadBase(); render(); } catch (e) { $('#wa_msg').textContent = e.message; } });
  const stt = await API.call('settings').catch(() => ({}));
  const saveTest = on(async () => { await call('saveSettings', { wa_test_mode: $('#wa_tm').checked, wa_test_numbers: v('wa_tn'), wa_echo_pause_min: Number(v('wa_ep')) || 0, trainer_phones: v('wa_tr'), team_rules: v('wa_rules'), staff_phones: v('wa_staff') }); toast('Guardado'); render(); });
  const off = on(() => confirmBox('¿Desconectar WhatsApp? Alba deja de responder y no salen recordatorios. El número sigue andando normal en el celular.', 'Desconectar', async () => { await API.call('waDisconnect'); await loadBase(); render(); }));
  if (!w.connected || w.provider !== 'kapso') return `<section class="card"><h3>WhatsApp</h3><p>${w.connected ? '🟡 <b>Conectado con YCloud (ya no funciona).</b> Pegá la clave de Kapso para pasarlo.' : '⚪ <b>Sin conectar.</b>'} El número sigue en el celular del local como siempre. Cuando lo conectes con Kapso, Alba va a poder responder y mandar recordatorios desde el mismo número, y las chicas siguen viendo todo en el celular.</p>
    <label>API key de Kapso (Kapso → Settings → API keys)<input id="wa_key" type="password" autocomplete="off" placeholder="Pegala acá"></label>
    <div class="row"><button class="primary" onclick="${connect}">Conectar Kapso</button></div><p class="small" id="wa_msg"></p>
    <p class="small muted">Arranca en <b>modo prueba</b>: Alba sólo le contesta a los números que pongas abajo. Las clientas no reciben nada hasta que lo apagues.</p>`;
  const n = w.number || {};
  return `<section class="card"><h3>WhatsApp</h3><p>🟢 <b>Conectado</b> · ${esc(n.phone || '')}${n.name ? ' · ' + esc(n.name) : ''}${n.quality ? ' · calidad ' + esc(n.quality) : ''}</p>
    ${w.test_mode ? `<div class="box warn"><b>🧪 Modo prueba</b>: Alba sólo le contesta y le escribe a estos números. Las demás clientas escriben normal, sus mensajes quedan en el panel y en el celular, y nadie les responde automáticamente.</div>` : `<div class="box ok"><b>✅ Alba está activa con todas las clientas.</b></div>`}
    <label class="inline"><input id="wa_tm" type="checkbox" ${w.test_mode ? 'checked' : ''}> Modo prueba</label>
    <label>Números de prueba (separados por coma, con código de área. Ej: 1155551234)<input id="wa_tn" value="${esc(w.test_numbers || '')}"></label>
    <label>Cuando una de las chicas responde desde el celular, Alba se calla con esa clienta durante (minutos)<input id="wa_ep" type="number" value="${w.echo_pause_min ?? 360}"></label>
    <label>Números de las dueñas (separados por coma). Desde estos números pueden escribirle a Alba <b>"Corrección: …"</b> y la anota; <b>"reglas"</b> las lista y <b>"borrar regla 2"</b> saca una<input id="wa_tr" value="${esc(stt.trainer_phones || '')}" placeholder="Ej: 1121590355, 11XXXXXXXX"></label>
    <label>Equipo que agenda por WhatsApp (una por línea: nombre y número). Le escriben al local <b>"Agendá a Sofi Paz 1155557777 kapping mañana 20:30"</b> y Alba lo carga, aunque sea fuera de horario<textarea id="wa_staff" rows="4" placeholder="Bianca 11XXXXXXXX&#10;Rocío 11XXXXXXXX&#10;Liana 1121590355">${esc(stt.staff_phones || '')}</textarea></label>
    <label>Correcciones del equipo (una por línea; Alba las sigue antes que cualquier otra regla)<textarea id="wa_rules" rows="5">${esc(stt.team_rules || '')}</textarea></label>
    <div class="row"><button class="primary" onclick="${saveTest}">Guardar</button><button class="ghost" onclick="${off}">Desconectar</button></div>
    <p class="small muted">Aviso de mensajes: <code>${esc(w.webhook || '')}</code> (se configuró solo en Kapso).</p>`;
}
async function tplBox(local) {
  const t = await API.call('waTemplates').catch(() => ({ connected: false, items: [] }));
  const send = on(async () => { const r = await API.call('waSubmitTemplates'); const err = r.filter(x => x.status === 'error');
    toast(err.length ? `${err.length} con error: ${err[0].reason}` : 'Plantillas enviadas a Meta para revisar', !!err.length); render(); });
  const lab = s => ({ APPROVED: '🟢 aprobada', PENDING: '🟡 en revisión', REJECTED: '🔴 rechazada', PAUSED: '⏸ pausada', DISABLED: '⛔ desactivada' }[String(s).toUpperCase()] || '⚪ ' + s);
  return `<section class="card"><h3>Mensajes automáticos (plantillas de Meta)</h3><p class="small muted">Meta tiene que aprobar cada mensaje que inicia el estudio (recordatorios, seña, cuidados…). Suele tardar de minutos a 1 día.</p>
    ${t.connected ? `<div class="row"><button class="primary" onclick="${send}">Enviar las que faltan a aprobar</button><button class="ghost" onclick="${on(render)}">Actualizar estado</button></div>` : '<p class="small">Se pueden enviar cuando WhatsApp esté conectado.</p>'}
    ${t.items.map(x => `<div class="box"><b>${esc(x.name)}</b> <span class="tag">${esc(x.category || (local[x.name] || {}).category || '')}</span> ${lab(x.status)}${x.reason ? `<br><span class="small red">${esc(x.reason)}</span>` : ''}<p class="small">${esc((local[x.name] || {}).body || '')}</p></div>`).join('')}</section>`;
}
VIEWS['config.reglas'] = async () => { const st = await call('settings'); const n = (k, l) => `<label>${l}<input id="k_${k}" type="number" value="${st[k]}"></label>`, b = (k, l) => `<label class="inline"><input id="k_${k}" type="checkbox" ${st[k] ? 'checked' : ''}> ${l}</label>`;
  return `<section class="card"><h3>Reglas del estudio</h3>${b('high_season', '<b>Temporada alta</b>: reservas nuevas de manos y pies van primero con Rocío o Bianca')}${n('recurrent_threshold', 'Recurrente desde (visitas)')}${n('consulta_followup_hours', 'Seguimiento de consulta sin reserva (horas)')}
    ${b('followup_after_think', 'Seguir aunque haya dicho "lo voy a pensar"')}${n('noshow_delay_min', 'Si no asistió: escribirle a los (min)')}${b('reminder_enabled', 'Recordatorio por WhatsApp el día anterior')}<label>Hora del recordatorio<input id="k_reminder_hour" type="time" value="${st.reminder_hour}"></label>
    <label>Hora de avisos de mantenimiento<input id="k_maintenance_hour" type="time" value="${st.maintenance_hour}"></label><div class="row"><label>No escribir desde<input id="k_quiet_from" type="time" value="${st.quiet_from}"></label><label>hasta<input id="k_quiet_to" type="time" value="${st.quiet_to}"></label></div>
    ${n('min_lead_min', 'Anticipación mínima para reservar (min)')}${n('search_days', 'Días hacia adelante que busca la asistente')}${n('cancel_min_hours', 'La clienta puede cancelar o reprogramar hasta (horas antes)')}${n('confirm_link_until_min', 'El link de confirmación sirve hasta (min antes)')}
    ${saveBtn(['high_season', 'recurrent_threshold', 'consulta_followup_hours', 'followup_after_think', 'noshow_delay_min', 'reminder_enabled', 'reminder_hour', 'maintenance_hour', 'quiet_from', 'quiet_to', 'min_lead_min', 'search_days', 'cancel_min_hours', 'confirm_link_until_min'])}</section>`; };
VIEWS['config.importar'] = async () => `<section class="card"><h3>Importar datos de la turnera anterior</h3>
  <p class="small">Subí juntos los .tsv: <b>clientes</b>, <b>turnos</b> (listado completo), <b>caja detalle</b>, últimos registrados, recontacto, tasa de conversión, ranking de servicios y rentabilidad.</p>
  <p class="small muted">Cada fila de clientes es una clienta (no se une ni se descarta ninguna). Los turnos conservan su número original. Los cobros entran con su cuenta contable. Al final se comparan los conteos con los archivos y se listan las filas que no se pudieron asociar.</p>
  <input id="impf" type="file" multiple accept=".tsv,.txt,.csv"><label class="inline"><input id="impwipe" type="checkbox" checked> Borrar antes clientas, turnos y movimientos existentes</label>
  <button class="primary" onclick="${on(importNow)}">Importar</button><div id="impres"></div></section>`;
async function importNow() {
  const fs = [...($('#impf').files || [])]; if (!fs.length) return toast('Elegí los archivos', true);
  $('#impres').innerHTML = 'Importando…'; const files = {}; for (const f of fs) files[f.name] = await f.text();
  try { const r = await call('importLegacy', { files, wipe: !!v('impwipe') }); await loadBase();
    const C = r.validacion_conteos; const ok = (r.validacion || []).every(x => x.turnos_antes === x.turnos_ahora && x.facturado_antes === x.facturado_ahora && x.cobrado_antes === x.cobrado_ahora);
    $('#impres').innerHTML = `<div class="box ${C.clientas.ok && C.turnos.ok && C.cobros.ok ? 'ok' : 'bad'}"><b>Conteos</b>${['clientas', 'turnos', 'cobros'].map(k => `<p>${C[k].ok ? '✅' : '❌'} ${k}: archivo ${C[k].archivo} · app ${C[k].app}</p>`).join('')}</div>
      ${r.validacion ? `<div class="box ${ok ? 'ok' : 'bad'}"><b>${ok ? '✅ Coincide con el reporte de rentabilidad' : '⚠️ Diferencias con la rentabilidad'}</b>${r.validacion.map(x => `<p class="small">${esc(x.profesional)}: ${x.turnos_ahora}/${x.turnos_antes} turnos · ${money(x.facturado_ahora)} / ${money(x.facturado_antes)} · cobrado ${money(x.cobrado_ahora)} / ${money(x.cobrado_antes)}</p>`).join('')}</div>` : ''}
      <div class="grid2 small"><span>Visitas del historial</span><b>${r.visitas_historicas}</b><span>Se registraron y no reservaron</span><b>${r.registradas_sin_turno}</b><span>Sin WhatsApp válido</span><b>${r.sin_whatsapp}</b><span>Teléfonos compartidos</span><b>${r.telefonos_compartidos}</b><span>Fechas de nacimiento descartadas</span><b>${r.nacimientos_descartados}</b></div>
      ${[...r.no_asociadas.map(x => '❌ ' + x), ...r.clientes_creadas_desde_otros.map(x => '➕ Ficha creada: ' + x), ...r.turnos_superpuestos.map(x => '⚠️ ' + x), ...r.fuera_de_regla.map(x => 'ℹ️ ' + x), ...r.avisos].map(x => `<p class="small">${esc(x)}</p>`).join('')}`;
  } catch (e) { $('#impres').innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}
VIEWS['config.pruebas'] = async () => `<section class="card"><h3>Casos de prueba de la asistente</h3><p class="small muted">Corre los casos sobre una base aparte (no toca tus datos).</p>
  <button class="primary" onclick="${on(async () => { $('#res').innerHTML = 'Corriendo…'; const r = await call('runScenarios'); $('#res').innerHTML = `<p><b>${r.filter(x => x.ok).length}/${r.length} OK</b></p>` + r.map(x => `<div class="box ${x.ok ? 'ok' : 'bad'}">${x.ok ? '✅' : '❌'} <b>${esc(x.name)}</b><br><span class="small">${esc(x.detail)}</span></div>`).join(''); })}">Correr pruebas</button><div id="res"></div></section>
  ${meta.mode === 'demo' ? `<section class="card"><h3>Reiniciar la demo</h3><button class="danger" onclick="${on(() => confirmBox('¿Borrar todo y volver a empezar?', 'Reiniciar', async () => { await API.reset(); location.reload(); }))}">Reiniciar</button></section>` : ''}`;
VIEWS['config.perfil'] = async () => `<section class="card"><h3>Mi perfil</h3><p><b>${esc(meta.user?.name || '')}</b> · usuario ${esc(meta.user?.login || '')}</p>
  ${can('opc.password') && meta.mode !== 'demo' ? `<label>Contraseña actual<input id="pf_c" type="password"></label><label>Contraseña nueva<input id="pf_n" type="password"></label><button class="primary" onclick="${on(async () => { await call('changePassword', { current: v('pf_c'), next: v('pf_n') }); toast('Contraseña cambiada'); })}">Cambiar contraseña</button>` : '<p class="small muted">' + (meta.mode === 'demo' ? 'En la demo no hay contraseñas.' : 'No tenés permiso para cambiar la contraseña.') + '</p>'}</section>`;

window.App = { h: (k, e) => H[k] && H[k](e), async start() {
  meta = { mode: API.mode };
  try { meta.user = await API.call('me'); } catch (e) { if (e.auth) return loginScreen(); throw e; }
  if (API.mode === 'demo') meta.demoUsers = await API.demoUsers();
  await refreshClock(); await loadBase();
  $('#burger').onclick = () => document.body.classList.toggle('navopen');
  render();
  const tq = new URLSearchParams(location.search).get('turno'); if (tq) { history.replaceState(null, '', location.pathname); try { await apptSheet(Number(tq)); } catch (e) {} }
  setInterval(async () => { try { const r = await API.call('runJobs'); if (r.length && meta.mode === 'demo') { toast(`${r.length} aviso(s) procesado(s)`); } } catch (e) {} }, 60000);
} };
