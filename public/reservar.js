// Web pública de reservas de Éveil Estudio (lo que ve la clienta)
window.Reserva = (function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => '$ ' + Math.round(n || 0).toLocaleString('es-AR').replace(/,/g, '.');
  const WD = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const fdate = d => `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;
  const bold = t => esc(t).replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  const R = { step: 1, svcs: [], pro: null, date: null, time: null, open: {} };
  let I = null, root = null, G = [];
  const call = async (m, ...a) => { try { return await PUB.call(m, ...a); } catch (e) { toast(e.message); throw e; } };
  function toast(t) { const el = document.getElementById('toast'); if (!el) return alert(t); el.textContent = t; el.className = 'toast show bad'; clearTimeout(el._t); el._t = setTimeout(() => el.className = 'toast', 3500); }
  const H = {}; let hid = 0; const on = fn => { const k = 'r' + (hid++); H[k] = fn; return `Reserva.h('${k}',event)`; };
  const frame = (body, step = 0) => `<header class="pub"><div class="logo">ÉVEIL</div><div class="sub">Estudio · ${esc(I.branch)}</div></header>
    ${I.banner_main ? `<img class="bnr" src="${I.banner_main}" alt="">` : ''}${I.novedad ? `<div class="nov">${esc(I.novedad)}</div>` : ''}
    <main class="pub">${step ? `<div class="steps">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>` : ''}${body}</main>
    ${I.banner_secondary ? `<img class="bnr" src="${I.banner_secondary}" alt="">` : ''}
    <footer class="pub"><a href="${esc(I.whatsapp_link)}" target="_blank" rel="noopener">WhatsApp ${esc(I.whatsapp)}</a><br>${esc(I.address)}<br><a href="${esc(I.map_url)}" target="_blank" rel="noopener">Cómo llegar</a> · <a href="#" onclick="${on(() => { R.step = 'mis'; draw(); })}">Mis turnos</a></footer>`;
  const sel = () => R.svcs.map(id => I.services.find(s => s.id === id)).filter(Boolean);
  const totals = () => { const s = sel(); return { price: s.reduce((t, x) => t + x.price, 0), dur: s.reduce((t, x) => t + x.duration, 0) }; };
  const summary = () => { const s = sel(), t = totals(); return s.length ? `<div class="sum">${s.map(x => esc(x.name)).join(' + ')}<br><b>${money(t.price)}</b> · ${t.dur} min${R.pro ? ` · con <b>${esc(R.pro.name)}</b>` : ''}${R.date ? `<br>${WD[wd(R.date)]} ${fdate(R.date)}${R.time ? ' · ' + R.time + ' h' : ''}` : ''}</div>` : ''; };
  const nextBar = (label, fn, ok = true) => `<div class="bar"><button class="primary" ${ok ? '' : 'disabled'} onclick="${on(fn)}">${label}</button></div>`;
  const nd = () => { try { return localStorage.getItem('ev_nd') === '1'; } catch (e) { return false; } };
  const daysFor = async q => nd() ? [] : call('publicDays', q);
  const back = to => `<p><a href="#" onclick="${on(() => { R.step = to; draw(); })}">← Volver</a></p>`;

  async function draw() {
    for (const k in H) delete H[k]; hid = 0;
    let html = '';
    if (R.step === 1) {
      const cats = I.categories.filter(c => I.services.some(s => s.category === c.id));
      const n = id => R.svcs.filter(x => (I.services.find(s => s.id === x) || {}).category === id).length;
      if (!R.cat) {
        html = frame(`${R.svcs.length ? '' : `<div class="catcard" onclick="${on(() => { R.step = 'repeat'; draw(); })}"><span class="gi">↻</span><div><b>¿Ya viniste?</b><span>Reservá lo mismo que la última vez en un toque</span></div><i>›</i></div><div class="catcard" onclick="${on(() => { R.step = 'mis'; draw(); })}"><span class="gi">📋</span><div><b>Mis turnos</b><span>Ver tus turnos e historial, cambiarlos o cancelarlos</span></div><i>›</i></div>`}<h2>¿Qué te querés hacer?</h2><p class="small muted">Elegí una categoría. Podés sumar servicios de varias. ${I.help_link ? `<a href="${esc(I.help_link)}" target="_blank" rel="noopener">¿No sabés qué elegir? Escribinos</a>` : ''}</p><div class="cats">` + cats.map(c => { const k = n(c.id), ss = I.services.filter(s => s.category === c.id), img = (ss.find(s => s.image) || {}).image;
          return `<div class="catcard ${k ? 'on' : ''}" onclick="${on(() => { R.cat = c.id; draw(); })}">${img ? `<img src="${img}" alt="">` : ''}<div><b>${esc(c.name)}</b><span>${ss.length} servicio${ss.length > 1 ? 's' : ''}${k ? ` · <b>${k} elegido${k > 1 ? 's' : ''}</b>` : ''}</span></div><i>›</i></div>`; }).join('') + (G.length ? `<div class="catcard gift" onclick="${on(() => { R.step = 'gift'; draw(); })}"><span class="gi">🎁</span><div><b>Gift card</b><span>Regalá Éveil</span></div><i>›</i></div>` : '') + `</div>`
          + summary() + nextBar('Continuar', async () => { R.pros = await call('publicPros', R.svcs); R.step = 2; draw(); }, R.svcs.length > 0), 1);
      } else {
        const c = cats.find(x => x.id === R.cat) || {}, ss = I.services.filter(s => s.category === R.cat);
        html = frame(`<p><a href="#" onclick="${on(() => { R.cat = null; draw(); })}">← Categorías</a></p><h2>${esc(c.name)}</h2>` + ss.map(s => `<div class="svc ${R.svcs.includes(s.id) ? 'on' : ''}" onclick="${on(() => { R.svcs = R.svcs.includes(s.id) ? R.svcs.filter(x => x !== s.id) : [...R.svcs, s.id]; R.pro = null; R.date = null; R.time = null; draw(); })}">
          ${s.image ? `<img src="${s.image}" alt="">` : ''}<div style="flex:1"><b>${esc(s.name)}</b><div class="p">${money(s.price)} · ${s.duration} min</div>
          ${s.description && s.more_info ? (R.open[s.id] ? `<div class="small">${s.description}</div><a class="small" href="#" onclick="event.stopPropagation();${on(() => { R.open[s.id] = 0; draw(); })};return false">menos info</a>` : `<a class="small" href="#" onclick="event.stopPropagation();${on(() => { R.open[s.id] = 1; draw(); })};return false">más info</a>`) : ''}</div><span class="chk">✓</span></div>`).join('')
          + summary() + `<div class="bar"><button class="primary" ${R.svcs.length ? '' : 'disabled'} onclick="${on(async () => { R.pros = await call('publicPros', R.svcs); R.step = 2; draw(); })}">Continuar</button>
            <button class="ghost" style="margin-top:6px" onclick="${on(() => { R.cat = null; draw(); })}">Sumar algo de otra categoría</button></div>`, 1);
      }
    } else if (R.step === 2) {
      html = frame(back(1) + `<h2>Elegí profesional</h2>` + (R.pros.length ? R.pros.map(p => `<div class="pro" onclick="${on(async () => { R.pro = p; R.days = await daysFor( { proId: p.id, serviceIds: R.svcs }); R.date = R.days[0]?.date || null; R.times = R.date ? await call('publicTimes', { proId: p.id, serviceIds: R.svcs, date: R.date }) : []; R.step = 3; draw(); })}">
        ${p.image ? `<img src="${p.image}" alt="">` : `<span class="av">${esc(p.name[0])}</span>`}<div><b>${esc(p.name)}</b><div class="small muted">${esc(p.branch || '')}</div>${p.portfolio && p.portfolio.length ? `<div class="pf">${p.portfolio.map(src => `<img src="${src}" alt="Trabajo de ${esc(p.name)}">`).join('')}</div>` : ''}${p.bio ? `<div class="small">${esc(p.bio)}</div>` : ''}</div></div>`).join('')
        : `<p>Ninguna profesional hace todos esos servicios juntos. Probá reservarlos por separado o escribinos por <a href="${esc(I.whatsapp_link)}">WhatsApp</a>.</p>`) + summary(), 2);
    } else if (R.step === 3) {
      html = frame(back(2) + `<h2>Elegí día y horario</h2>` + (R.days.length ? `<div class="days">${R.days.map(d => `<div class="day ${R.date === d.date ? 'on' : ''}" onclick="${on(async () => { R.date = d.date; R.time = null; R.times = await call('publicTimes', { proId: R.pro.id, serviceIds: R.svcs, date: d.date }); draw(); })}"><span>${WD[wd(d.date)]}</span><b>${Number(d.date.slice(8))}</b><span>${MON[Number(d.date.slice(5, 7)) - 1]}</span></div>`).join('')}</div>
        <div class="times">${R.times.map(t => `<button class="${R.time === t ? 'on' : ''}" onclick="${on(() => { R.time = t; draw(); })}">${t}</button>`).join('')}</div>` : '<p>No hay horarios libres en los próximos dos meses con esa profesional. Probá con otra o escribinos.</p>')
        + summary() + nextBar('Continuar', () => { R.step = 4; draw(); }, !!R.time), 3);
    } else if (R.step === 4) {
      const f = R.form || {};
      html = frame(back(3) + `<h2>Tus datos</h2><label>Teléfono (WhatsApp)<input id="f_ph" inputmode="tel" placeholder="11 2345 6789" value="${esc(f.phone || '')}"></label><p class="small muted" style="margin-top:-6px">¿Tu número es de otro país? Escribilo con + y el código (ej. +34 600 123 456).</p>
        <label>Fecha de nacimiento<input id="f_bd" type="date" value="${esc(f.birthdate || '')}"></label><div class="row"><label>Nombre<input id="f_fn" value="${esc(f.first_name || '')}" autocomplete="given-name"></label><label>Apellido<input id="f_ln" value="${esc(f.last_name || '')}" autocomplete="family-name"></label></div>
        <label>Email <span class="small muted">(te mandamos la confirmación y el recordatorio)</span><input id="f_em" type="email" value="${esc(f.email || '')}" autocomplete="email" required></label>` + summary()
        + nextBar('Continuar', () => { const g = id => document.getElementById(id).value.trim(); R.form = { phone: g('f_ph'), birthdate: g('f_bd'), first_name: g('f_fn'), last_name: g('f_ln'), email: g('f_em') };
          if (R.form.phone.replace(/\D/g, '').length < 10) return toast('Revisá el teléfono: con código de área, sin 0 ni 15.'); if (!R.form.first_name || !R.form.last_name) return toast('Completá nombre y apellido.'); if (!R.form.birthdate) return toast('Completá tu fecha de nacimiento.'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(R.form.email)) return toast('Completá tu email: ahí te llega la confirmación y el recordatorio.');
          R.step = I.terms_active ? 5 : 'book'; if (R.step === 'book') book(); else draw(); }), 4);
    } else if (R.step === 5) {
      html = frame(back(4) + `<h2>Políticas del estudio</h2><div class="terms">${esc(I.terms_text)}</div><label class="inline" style="margin:12px 0"><input type="checkbox" id="f_ok"> Leí y acepto las políticas de Éveil Estudio</label>`
        + nextBar(I.terms_button || 'Acepto los Términos', () => { if (!document.getElementById('f_ok').checked) return toast('Tenés que aceptar las políticas para reservar.'); book(); }), 5);
    } else if (R.step === 'repeat') {
      html = frame(`<p><a href="#" onclick="${on(() => { R.step = 1; draw(); })}">← Volver</a></p><h2>Lo mismo que la última vez</h2><p class="small muted">Ingresá tu WhatsApp y tu fecha de nacimiento y te mostramos los próximos horarios.</p>
        <label>Teléfono (WhatsApp)<input id="rp_ph" inputmode="tel" placeholder="11 2345 6789"></label><label>Fecha de nacimiento<input id="rp_bd" type="date"></label>`
        + nextBar('Buscar', async () => { const r = await call('publicRepeat', { phone: document.getElementById('rp_ph').value, birthdate: document.getElementById('rp_bd').value });
          if (!r.ok) return toast(r.reason === 'SIN_VISITAS' ? 'Todavía no tenés visitas: elegí tu servicio abajo 🤍' : r.reason === 'NO_DISPONIBLE' ? 'Ese servicio no está disponible online: escribinos por WhatsApp.' : 'No encontramos tus datos. Revisá el teléfono y la fecha, o reservá normalmente.');
          R.rep = r; R.step = 'repeat2'; draw(); }));
    } else if (R.step === 'repeat2') {
      const r = R.rep, go = sl => { Object.assign(R, { svcs: r.service_ids, pro: r.pro, date: sl.date, time: sl.time, form: { phone: r.phone, birthdate: r.birthdate, first_name: r.first_name, last_name: r.last_name, email: r.email } }); R.step = I.terms_active ? 5 : 'book'; if (R.step === 'book') book(); else draw(); };
      html = frame(`<p><a href="#" onclick="${on(() => { R.step = 'repeat'; draw(); })}">← Volver</a></p><h2>¡Hola${r.first_name ? ', ' + esc(r.first_name) : ''}!</h2><div class="sum"><b>${r.services.map(esc).join(' + ')}</b><br>con <b>${esc(r.pro.name)}</b>, como la última vez (${esc(r.last)})<br>${money(r.total)} (${money(r.cash_total)} en efectivo)</div>`
        + (r.slots.length ? `<h3>Próximos horarios</h3>${r.slots.map((sl, i) => `<div class="bar"><button class="${i ? '' : 'primary'}" onclick="${on(() => go(sl))}">${esc(sl.label.charAt(0).toUpperCase() + sl.label.slice(1))}</button></div>`).join('')}` : `<p>${esc(r.pro.name)} no tiene lugar en las próximas semanas.</p>`)
        + `<p><a href="#" onclick="${on(async () => { Object.assign(R, { svcs: r.service_ids, pro: r.pro, form: { phone: r.phone, birthdate: r.birthdate, first_name: r.first_name, last_name: r.last_name, email: r.email } }); R.days = await daysFor( { proId: r.pro.id, serviceIds: r.service_ids }); R.date = null; R.time = null; R.step = 3; draw(); })}">Ver más días y horarios</a></p>`);
    } else if (R.step === 'pay') {
      const b = R.booking;
      html = frame(`<h2>${b.deposit ? '¡Ya casi! Te guardamos el horario' : '¡Tu turno está reservado!'}</h2><div class="sum"><b>${b.services.map(esc).join(' + ')}</b><br>${esc(b.day)} · ${b.time} h · con ${esc(b.pro)}<br>Total ${money(b.total)} <span class="small muted">(en efectivo ${money(b.cash_total)})</span></div>`
        + (b.deposit ? `<h3>Para confirmarlo, pagá la seña</h3><p>Seña: <b>${money(b.deposit)}</b> (${I.deposit_percent}%)</p>
          ${I.mp_enabled ? `<div class="bar"><button class="primary mp" onclick="${on(() => payMp(b.token))}">Pagar la seña con Mercado Pago</button></div><p class="small muted">Se confirma sola apenas se acredita. También podés transferir:</p>` : ''}<p class="small muted">Alias</p><div class="alias">${esc(b.alias)}</div><p class="small">A nombre de <b>${esc(b.holder)}</b></p>
          <label>Subí el comprobante<input id="f_rc" type="file" accept="image/*,application/pdf"></label><div class="bar"><button class="primary" onclick="${on(upload)}">Enviar comprobante</button></div>
          <p class="small muted">${b.pay_until ? `Si no nos llega ${esc(b.pay_until)}, se libera el horario. ` : ''}El resto se abona el día del turno (${I.cash_discount}% de descuento en efectivo).</p>` : '')
        + `<p class="small muted">⚠️ La seña es obligatoria: el turno queda reservado sólo cuando se acredita.</p>` + arrive(b.cal));
    } else if (R.step === 'done') {
      const b = R.booking;
      html = frame(`<h2>¡Listo!</h2><p>${bold(I.final_text)}</p><div class="sum"><b>${b.services.map(esc).join(' + ')}</b><br>${esc(b.day)} · ${b.time} h · con ${esc(b.pro)}</div>
        ${arrive(b.cal)}<p>Guardá este link para ver, pagar la seña, reprogramar o cancelar tu turno:</p><p><a href="${turnoLink(b.token)}">${location.origin === 'null' || location.protocol === 'file:' ? 'Mi turno' : esc(location.origin + '/turno/' + b.token)}</a></p>
        <div class="bar"><button onclick="${on(() => { Object.assign(R, { step: 1, svcs: [], pro: null, date: null, time: null }); draw(); })}">Reservar otro turno</button></div>`);
    } else if (R.step === 'gift') {
      html = frame(`<p><a href="#" onclick="${on(() => { R.step = 1; draw(); })}">← Volver</a></p><h2>Gift card Éveil 🎁</h2><p class="small muted">Elegí la gift card, completá tus datos y pagala. Te llega el código por WhatsApp.</p>`
        + G.map(g => `<div class="svc ${R.gift === g.id ? 'on' : ''}" onclick="${on(() => { R.gift = g.id; draw(); })}">${g.image ? `<img src="${g.image}" alt="">` : ''}<div style="flex:1"><b>${esc(g.name)}</b><div class="p">${money(g.price)}</div>${g.description ? `<div class="small">${esc(g.description)}</div>` : ''}</div><span class="chk">✓</span></div>`).join('')
        + `<label>Tu nombre y apellido<input id="g_bn"></label><label>Tu WhatsApp<input id="g_bp" inputmode="tel" placeholder="11 2345 6789"></label><label>Tu email (opcional)<input id="g_be" type="email"></label>
        <label>¿Para quién es? (opcional)<input id="g_rc"></label><label>Mensaje (opcional)<textarea id="g_ms" rows="2"></textarea></label>`
        + nextBar('Continuar al pago', async () => { const g = id => document.getElementById(id).value.trim(); if (!R.gift) return toast('Elegí la gift card.');
          const r = await call('publicGiftBuy', { productId: R.gift, buyer_name: g('g_bn'), buyer_phone: g('g_bp'), buyer_email: g('g_be'), recipient: g('g_rc'), message: g('g_ms') });
          if (!r.ok) return toast(r.reason === 'DATOS' ? 'Completá tu nombre y WhatsApp.' : 'No está disponible.'); R.giftData = await call('publicGift', r.token); R.step = 'giftpay'; draw(); }, !!R.gift));
    } else if (R.step === 'giftpay') {
      const g = R.giftData;
      html = frame(g.status === 'activa' || g.status === 'usada' ? `<h2>¡Tu gift card está lista! 🎁</h2><div class="sum">${esc(g.name)}${g.recipient ? ' · para ' + esc(g.recipient) : ''}<br>Código: <span class="alias">${esc(g.code)}</span><br>Saldo ${money(g.balance)}${g.expires ? ' · vence el ' + esc(g.expires) : ''}</div><p class="small">Para usarla, reservá tu turno y mostrá el código el día del turno.</p>`
        : `<h2>Pagá tu gift card</h2><div class="sum">${esc(g.name)} · <b>${money(g.amount)}</b>${g.recipient ? '<br>Para ' + esc(g.recipient) : ''}</div>
          ${I.mp_enabled ? `<div class="bar"><button class="primary mp" onclick="${on(async () => { const r = await call('publicGiftMpLink', g.token); if (r && r.url) location.href = r.url; })}">Pagar con Mercado Pago</button></div><p class="small muted">Se activa sola apenas se acredita. También podés transferir:</p>` : ''}
          <p class="small muted">Alias</p><div class="alias">${esc(I.alias)}</div><p class="small">A nombre de <b>${esc(I.holder)}</b></p>
          ${g.receipt_pending ? '<p class="small">Recibimos tu comprobante: apenas lo verificamos te mandamos el código por WhatsApp 🤍</p>' : `<label>Subí el comprobante<input id="f_rc" type="file" accept="image/*,application/pdf"></label><button class="primary" onclick="${on(async () => { const f = document.getElementById('f_rc').files[0]; if (!f) return toast('Elegí el comprobante.'); const d = await new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.readAsDataURL(f); }); await call('publicGiftReceipt', { token: g.token, dataUrl: d }); R.giftData = await call('publicGift', g.token); draw(); })}">Enviar comprobante</button>`}
          <p class="small muted">Guardá este link para ver tu gift card: <a href="${location.protocol === 'file:' || location.hash ? '#regalo/' + g.token : '/regalo/' + g.token}">mi gift card</a></p>`);
    } else if (R.step === 'mis') {
      html = frame(`<h2>Mis turnos</h2><p class="small muted">Para ver tus turnos, ingresá tu WhatsApp y tu fecha de nacimiento.</p><label>Teléfono<input id="m_ph" inputmode="tel"></label><label>Fecha de nacimiento<input id="m_bd" type="date"></label>
        ${nextBar('Ver mis turnos', async () => { const r = await call('publicMyAppts', { phone: document.getElementById('m_ph').value, birthdate: document.getElementById('m_bd').value }); if (!r.ok) return toast('No encontramos turnos con esos datos.'); R.mine = r; R.step = 'mislist'; draw(); })}
        <p><a href="#" onclick="${on(() => { R.step = 1; draw(); })}">← Reservar un turno</a></p>`);
    } else if (R.step === 'mislist') {
      html = frame(`<h2>Hola${R.mine.name ? ', ' + esc(R.mine.name) : ''}</h2>` + (R.mine.appts.map(a => `<div class="pro" onclick="${on(() => openTurno(a.token))}"><div><b>${esc(a.day)} · ${a.time} h</b><div class="small">${a.services.map(esc).join(' + ')} · ${esc(a.pro)}</div><div class="small muted">${esc(a.status_label)}</div></div></div>`).join('') || '<p>No tenés turnos próximos.</p>')
        + ((R.mine.history || []).length ? `<h3>Tus turnos anteriores</h3>` + R.mine.history.map(h => `<div class="pro"><div><b>${esc(h.day)}</b><div class="small">${h.services.map(esc).join(' + ')} · ${esc(h.pro)}</div></div></div>`).join('')
          + `<button class="primary wide" onclick="${on(() => { R.step = 'repeat'; draw(); })}">↻ Reservar lo mismo que la última vez</button>` : '')
        + `<p><a href="#" onclick="${on(() => { R.step = 1; draw(); })}">← Reservar un turno</a></p>`);
    } else if (R.step === 'turno') {
      const a = R.appt;
      html = frame(a.deleted ? `<h2>Este turno fue cancelado</h2><p><a href="#" onclick="${on(() => { R.step = 1; draw(); })}">Reservar otro turno</a></p>` : `<h2>${a.status === 'confirmado' ? '¡Tu turno está confirmado! 🤍' : a.receipt_pending ? 'Recibimos tu comprobante' : a.status === 'pendiente_sena' ? 'Tu turno: falta la seña' : a.status === 'realizado' ? 'Tu turno' : 'Tu turno'}</h2><div class="sum"><b>${a.services.map(esc).join(' + ')}</b><br>${esc(a.day)} · ${a.time} h · con ${esc(a.pro)}<br>Estado: <b>${esc(a.status_label)}</b><br>Total ${money(a.total)} · abonado ${money(a.paid)}</div>
        ${a.status === 'pendiente_sena' && !a.receipt_pending ? `<h3>Seña pendiente: ${money(a.deposit)}</h3>${I.mp_enabled ? `<button class="primary mp" style="width:100%" onclick="${on(() => payMp(a.token))}">Pagar la seña con Mercado Pago</button><p class="small muted">O transferí:</p>` : ''}<p class="small muted">Alias</p><div class="alias">${esc(I.alias)}</div><p class="small">A nombre de <b>${esc(I.holder)}</b></p><label>Subí el comprobante<input id="f_rc" type="file" accept="image/*,application/pdf"></label><button class="primary" onclick="${on(() => upload(a.token))}">Enviar comprobante</button>` : ''}
        ${a.receipt_pending ? '<p class="small">Recibimos tu comprobante, lo estamos verificando 🤍</p>' : ''}
        ${['pendiente_sena', 'confirmado'].includes(a.status) ? arrive(a.cal, a.first_visit) : ''}
        ${a.can_change ? `<h3>¿Necesitás cambiarlo?</h3><button onclick="${on(async () => { R.re = { days: await daysFor( { proId: a.pro_id, serviceIds: a.service_ids }) }; R.re.date = R.re.days[0]?.date; R.re.times = R.re.date ? await call('publicTimes', { proId: a.pro_id, serviceIds: a.service_ids, date: R.re.date }) : []; R.step = 'reprog'; draw(); })}">Reprogramar</button>
          <button class="danger" onclick="${on(async () => { if (!R.sure) { R.sure = 1; toast('Tocá de nuevo "Cancelar turno" para confirmar.'); return; } const r = await call('publicCancel', a.token); if (r.ok) { R.appt = await call('publicAppt', a.token); draw(); } })}">Cancelar turno</button>`
          : `<p class="small muted">Los cambios y cancelaciones se hacen con ${I.cancel_min_hours} h de anticipación. Escribinos por <a href="${esc(I.whatsapp_link)}">WhatsApp</a>.</p>`}`);
    } else if (R.step === 'reprog') {
      const a = R.appt, re = R.re;
      html = frame(`<p><a href="#" onclick="${on(() => { R.step = 'turno'; draw(); })}">← Volver</a></p><h2>Elegí el nuevo horario</h2><div class="days">${re.days.map(d => `<div class="day ${re.date === d.date ? 'on' : ''}" onclick="${on(async () => { re.date = d.date; re.time = null; re.times = await call('publicTimes', { proId: a.pro_id, serviceIds: a.service_ids, date: d.date }); draw(); })}"><span>${WD[wd(d.date)]}</span><b>${Number(d.date.slice(8))}</b><span>${MON[Number(d.date.slice(5, 7)) - 1]}</span></div>`).join('')}</div>
        <div class="times">${(re.times || []).map(t => `<button class="${re.time === t ? 'on' : ''}" onclick="${on(() => { re.time = t; draw(); })}">${t}</button>`).join('')}</div>`
        + nextBar('Confirmar cambio', async () => { const r = await call('publicReschedule', { token: a.token, date: re.date, time: re.time }); if (!r.ok) return toast(r.reason === 'SLOT_TAKEN' ? 'Ese horario se acaba de ocupar.' : 'No se pudo reprogramar.'); R.appt = await call('publicAppt', a.token); R.step = 'turno'; toast('¡Listo! Turno reprogramado.'); draw(); }, !!re.time));
    } else if (R.step === 'confirm') {
      const a = R.appt; const est = { si: '¡Gracias! Confirmaste tu asistencia 🤍', no: 'Listo, avisamos al equipo que no vas a poder venir.' };
      html = frame(!a || a.deleted ? '<h2>Este turno ya no está activo</h2>' : R.confirmed ? `<h2>${est[R.confirmed]}</h2><div class="sum">${a.services.map(esc).join(' + ')}<br>${esc(a.day)} · ${a.time} h · ${esc(a.pro)}</div>`
        : !a.can_confirm ? `<h2>El link ya venció</h2><p>Se puede usar hasta ${60} minutos antes del turno. Cualquier cosa escribinos por <a href="${esc(I.whatsapp_link)}">WhatsApp</a>.</p>`
        : `<h2>Confirmá tu asistencia</h2><div class="sum"><b>${a.services.map(esc).join(' + ')}</b><br>${esc(a.day)} · ${a.time} h · con ${esc(a.pro)}<br>${esc(I.address)}</div>
          <div class="bar"><button class="primary" onclick="${on(async () => { const r = await call('confirmAttendance', { token: a.token, answer: 'si' }); if (r.ok) { R.confirmed = 'si'; draw(); } })}">${esc(I.estados_btn?.si || 'Asistiré')}</button></div>
          <button class="danger" style="width:100%" onclick="${on(async () => { const r = await call('confirmAttendance', { token: a.token, answer: 'no' }); if (r.ok) { R.confirmed = 'no'; draw(); } })}">${esc(I.estados_btn?.no || 'No asistiré')}</button>`);
    }
    root.innerHTML = html; window.scrollTo(0, 0);
  }
  // Agregar al calendario + cómo llegar + foto de la puerta (timbre 61)
  const arrive = (cal, first = true) => cal ? `<div class="sum"><b>Cómo llegar</b><br>${esc(I.address)} · timbre 61<br>
    ${I.door_image && first ? `<img src="${I.door_image}" alt="Puerta de Éveil Estudio" style="width:100%;border-radius:12px;margin:8px 0">` : ''}
    <a href="${esc(cal.maps)}" target="_blank" rel="noopener">Abrir en Google Maps</a> · <a href="${esc(cal.google)}" target="_blank" rel="noopener">Agregar a Google Calendar</a> · <a href="${cal.ics}" download="turno-eveil.ics">Agregar al calendario del celular</a></div>` : '';
  const turnoLink = t => location.protocol === 'file:' || location.hash ? '#turno/' + t : '/turno/' + t;
  async function book() {
    const r = await call('publicBook', { proId: R.pro.id, serviceIds: R.svcs, date: R.date, time: R.time, ...R.form, accept: true });
    // Clienta bloqueada por el estudio: no se le dice nada, simplemente no le aparecen horarios (y en esta compu/celular tampoco la próxima vez)
    if (!r.ok && r.reason === 'NO_DISPONIBLE') { try { localStorage.setItem('ev_nd', '1'); } catch (e) {} R.days = []; R.times = []; R.date = null; R.time = null; R.step = 3; draw(); return; }
    if (!r.ok) { const M = { SLOT_TAKEN: 'Ese horario se acaba de ocupar. Elegí otro.', TELEFONO: 'Revisá el teléfono.', NOMBRE: 'Completá nombre y apellido.', TERMINOS: 'Tenés que aceptar las políticas.' }; toast(M[r.reason] || 'No se pudo reservar.'); if (r.reason === 'SLOT_TAKEN') { R.times = await call('publicTimes', { proId: R.pro.id, serviceIds: R.svcs, date: R.date }); R.time = null; R.step = 3; draw(); } return; }
    R.booking = r; R.step = r.deposit ? 'pay' : 'done'; draw();
  }
  async function upload(token) {
    const f = document.getElementById('f_rc')?.files[0]; if (!f) return toast('Elegí el archivo del comprobante.');
    const dataUrl = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => { if (!/^image\//.test(f.type)) return res(rd.result); const img = new Image(); img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85)); }; img.onerror = rej; img.src = rd.result; }; rd.readAsDataURL(f); });
    const r = await call('publicReceipt', { token: token || R.booking.token, dataUrl }); if (!r.ok) return toast('No se pudo subir el comprobante.');
    if (token) { R.appt = await call('publicAppt', token); R.step = 'turno'; toast('¡Recibimos tu comprobante!'); draw(); } else { R.step = 'done'; draw(); }
  }
  async function payMp(token) { const r = await call('publicMpLink', token); if (r && r.url) location.href = r.url; }
  async function openTurno(token) { R.appt = await call('publicAppt', token); R.step = 'turno'; draw(); }
  return {
    h: (k, e) => H[k] && H[k](e),
    async start(path) {
      root = document.getElementById('pubroot'); I = await call('publicInfo'); G = await call('publicGiftcards').catch(() => []);
      const ms = /^\/mpsim\/(t|g)\/([\w-]+)/.exec(path || '');
      if (ms) { const inf = await call('demoMpInfo', ms[1], ms[2]); root.innerHTML = `<div style="background:#009EE3;color:#fff;padding:18px;text-align:center;font:600 20px var(--sans)">mercado pago</div><main class="pub"><p class="small muted">SIMULACIÓN DE LA DEMO · en la app real acá se abre Mercado Pago de verdad</p>
        ${inf ? `<h2>${esc(inf.title)}</h2><p style="font-size:28px"><b>${money(inf.amount)}</b></p><div class="bar"><button class="primary mp" id="mpgo">Pagar</button></div>` : '<p>Este pago ya no está pendiente.</p>'}</main>`;
        const b = document.getElementById('mpgo'); if (b) b.onclick = async () => { b.disabled = true; b.textContent = 'Procesando…'; const r = await call('demoMpPay', ms[1], ms[2]); location.href = r.url; }; return; }
      const gm = /^\/regalo\/([\w-]+)/.exec(path || ''); if (gm) { R.giftData = await call('publicGift', gm[1]); if (R.giftData) { R.step = 'giftpay'; return draw(); } }
      if (/^\/gift-card/.test(path || '')) { R.step = 'gift'; return draw(); }
      const m = /^\/(c|turno)\/([\w-]+)/.exec(path || '');
      if (m) { R.appt = await call(I.mp_enabled && m[1] === 'turno' ? 'publicMpCheck' : 'publicAppt', m[2]).catch(() => call('publicAppt', m[2])); R.step = m[1] === 'c' ? 'confirm' : 'turno'; if (!R.appt) R.step = 'confirm'; }
      else if (/mis-turnos/.test(path || '')) R.step = 'mis';
      draw();
    },
  };
})();
