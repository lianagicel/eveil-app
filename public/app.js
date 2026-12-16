(function(){
// Panel de Éveil — núcleo: estado, navegación, utilidades (tablas, gráficos, editor, imágenes)
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-' : '') + '$ ' + Math.abs(Math.round(n || 0)).toLocaleString('es-AR').replace(/,/g, '.');
const WD = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], WDL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], MONTHSL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dayNum = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const dFrom = n => new Date(n * 864e5).toISOString().slice(0, 10);
const addDays = (d, n) => dFrom(dayNum(d) + n);
const wd = d => new Date(dayNum(d) * 864e5).getUTCDay();
const fdate = d => d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}` : '';
const longDay = d => `${WDL[wd(d)]} ${Number(d.slice(8, 10))} de ${MONTHSL[Number(d.slice(5, 7)) - 1]}`;
const toAbs = (d, t) => dayNum(d) * 1440 + Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const absDate = a => dFrom(Math.floor(a / 1440)), absTime = a => { const m = ((a % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const ago = min => min < 60 ? `hace ${Math.max(1, min)} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const REASON = { SLOT_TAKEN: 'Ese horario ya está ocupado.', FUERA_DE_HORARIO: 'Está fuera del horario de la agenda.', PRO_CANT: 'Esa agenda no hace ese servicio.', PASADO: 'Ese horario ya pasó.', NO_EXISTE: 'No existe.',
  SIN_STOCK: 'No hay stock suficiente.', YA_ABIERTA: 'La caja ya está abierta.', NO_HAY_CAJA_ABIERTA: 'No hay una caja abierta.', SEMANA_BASE_VACIA: 'La semana base no tiene franjas cargadas.', TURNO_YA_USADO: 'Ese turno ya tiene un premio canjeado.',
  SELLOS_INSUFICIENTES: 'Todavía no tiene los sellos necesarios.' };

let H = {}, hid = 0;
const on = fn => { const k = 'h' + (hid++); H[k] = fn; return `App.h('${k}',event)`; };
const S = { sec: 'home', sub: null, date: null, pro: null, client: null, conv: null, q: '', period: 'mes', from: null, to: null, year: null, rsub: null, homeN: 20, staff: false, week: true, view: 'dia', tables: {} };
let clock = null, meta = { mode: null, user: null }, ST = {}, CATS = {}, PROS = [], SVCS = [];
const v = id => { const el = document.getElementById(id); return el ? (el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value) : null; };
const num = id => { const x = v(id); return x === '' || x == null ? null : Number(x); };
const isAdmin = () => meta.user && meta.user.role === 'admin';
const can = (...p) => isAdmin() || p.some(x => (meta.user?.perms || []).includes(x));
const noContact = () => !!meta.user?.no_contact;

async function call(m, ...a) { try { return await API.call(m, ...a); } catch (e) { toast(e.message, true); throw e; } }
function toast(t, bad) { const el = $('#toast'); el.textContent = t; el.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(el._t); el._t = setTimeout(() => el.className = 'toast', 3400); }
function modal(html, wide) { $('#modal').innerHTML = `<div class="sheet ${wide ? 'wide' : ''}"><button class="x" onclick="${on(closeModal)}">✕</button>${html}</div>`; $('#modal').classList.add('open'); }
function closeModal() { $('#modal').classList.remove('open'); $('#modal').innerHTML = ''; }
function confirmBox(text, okLabel, fn, danger = true) { modal(`<h3>${text}</h3><div class="row"><button class="${danger ? 'danger' : 'primary'}" onclick="${on(async () => { closeModal(); await fn(); })}">${okLabel}</button><button class="ghost" onclick="${on(closeModal)}">Volver</button></div>`); }
const stTitle = s => (ST.estados?.[s] || {}).title || s;
const stChip = s => `<span class="chip" style="background:${(ST.estados?.[s] || {}).color || '#ccc'}22;color:${(ST.estados?.[s] || {}).color || '#555'};border:1px solid ${(ST.estados?.[s] || {}).color || '#ccc'}66">${esc(stTitle(s))}</span>`;
const wa = (phone, label = 'WhatsApp', text = '') => !phone || String(phone).startsWith('sin-tel') || noContact() ? '' : `<a class="wa" href="https://wa.me/${esc(phone)}${text ? '?text=' + encodeURIComponent(text) : ''}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${label}</a>`;
const phoneShow = p => !p || String(p).startsWith('sin-tel') ? '' : '+' + p;

// ---------- períodos (como la turnera: Hoy, Esta semana, Este mes, Ayer, Últimos 7/30 días, El mes pasado, Otro rango) ----------
const PERIODS = [['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['ayer', 'Ayer'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['mespasado', 'El mes pasado'], ['rango', 'Otro rango…']];
function periodRange() {
  const t = clock.date, mon = addDays(t, -((wd(t) + 6) % 7));
  const eom = d => addDays(addDays(d.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1);
  const r = { hoy: [t, t], semana: [mon, addDays(mon, 6)], mes: [t.slice(0, 8) + '01', eom(t)], ayer: [addDays(t, -1), addDays(t, -1)], '7': [addDays(t, -6), t], '30': [addDays(t, -29), t],
    mespasado: (() => { const d = addDays(t.slice(0, 8) + '01', -1); return [d.slice(0, 8) + '01', d]; })(), rango: [S.from || t.slice(0, 8) + '01', S.to || t] }[S.period];
  return { from: r[0], to: r[1] };
}
function periodBar(extra = '') {
  const r = periodRange();
  return `<div class="toolbar"><select onchange="${on(e => { S.period = e.target.value; render(); })}">${PERIODS.map(([k, l]) => `<option value="${k}" ${S.period === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${S.period === 'rango' ? `<input type="date" value="${r.from}" onchange="${on(e => { S.from = e.target.value; render(); })}"><input type="date" value="${r.to}" onchange="${on(e => { S.to = e.target.value; render(); })}">` : `<span class="muted small">${fdate(r.from)} al ${fdate(r.to)}</span>`}${extra}</div>`;
}

// ---------- tabla: búsqueda, columnas ordenables, descargar ----------
// cols: [key, label, type('money'|'num'|'pct'|'date'|'text'), fn(row)→html opcional]
function table(id, cols, rows, { search = true, download = true, total = null, onRow = null, empty = 'Sin datos', limit = 0 } = {}) {
  const st = S.tables[id] = S.tables[id] || { sort: null, dir: 1, q: '' };
  let rs = rows;
  if (st.q) { const q = st.q.toLowerCase(); rs = rs.filter(r => cols.some(c => String(r[c[0]] ?? '').toLowerCase().includes(q))); }
  if (st.sort) rs = rs.slice().sort((a, b) => { const x = a[st.sort], y = b[st.sort]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'es', { numeric: true })) * st.dir; });
  const shown = limit ? rs.slice(0, limit) : rs;
  const fmt = (c, r) => c[3] ? c[3](r) : c[2] === 'money' ? money(r[c[0]]) : c[2] === 'pct' ? (r[c[0]] ?? 0) + ' %' : esc(r[c[0]] ?? '');
  window._tsv = window._tsv || {}; window._tsv[id] = () => [cols.map(c => c[1]).join('\t'), ...rs.map(r => cols.map(c => String(r[c[0]] ?? '').replace(/\t|\n/g, ' ')).join('\t'))].join('\n');
  return `<div class="tblwrap">${search || download ? `<div class="toolbar">${search ? `<input class="tsearch" placeholder="Buscar…" value="${esc(st.q)}" oninput="${on(e => { st.q = e.target.value; clearTimeout(window._tq); window._tq = setTimeout(() => { render().then(() => { const el = document.querySelector('.tsearch[data-t="' + id + '"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }); }, 250); })}" data-t="${id}">` : ''}
    ${download ? `<button class="mini ghost" onclick="${on(() => downloadTSV(id))}">⬇ Descargar</button>` : ''}<span class="muted small">${rs.length} fila(s)</span></div>` : ''}
    <div class="tscroll"><table class="tbl"><thead><tr>${cols.map(c => `<th class="${['money', 'num', 'pct'].includes(c[2]) ? 'r' : ''}" onclick="${on(() => { st.dir = st.sort === c[0] ? -st.dir : 1; st.sort = c[0]; render(); })}">${esc(c[1])}${st.sort === c[0] ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${shown.map((r, i) => `<tr ${onRow ? `class="click" onclick="${on(() => onRow(r))}"` : ''}>${cols.map(c => `<td class="${['money', 'num', 'pct'].includes(c[2]) ? 'r' : ''}">${fmt(c, r)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted">${empty}</td></tr>`}</tbody>
    ${total ? `<tfoot><tr>${cols.map(c => `<td class="${['money', 'num', 'pct'].includes(c[2]) ? 'r' : ''}"><b>${total[c[0]] != null ? fmt(c, total) : ''}</b></td>`).join('')}</tr></tfoot>` : ''}</table></div>
    ${limit && rs.length > limit ? `<p class="small muted">Mostrando ${limit} de ${rs.length}. Descargá para ver todo.</p>` : ''}</div>`;
}
function downloadTSV(id, name) {
  const blob = new Blob(['﻿' + window._tsv[id]()], { type: 'text/tab-separated-values;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (name || id) + '_' + clock.date + '.tsv'; document.body.appendChild(a); a.click(); a.remove();
}

// ---------- gráficos en SVG ----------
const PALETTE = ['#6B6B3B', '#C4A27A', '#3F7D4E', '#B5473A', '#8A8F98', '#2E3440', '#B8A88A'];
function lineChart(series, labels, { height = 220 } = {}) {
  const W = 720, Hh = height, P = { l: 44, r: 10, t: 12, b: 26 };
  const max = Math.max(1, ...series.flatMap(s => s.values)); const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map(k => k * mag).find(k => k >= raw) || mag * 10;
  const top = Math.max(4, Math.max(1, step) * 4); const x = i => P.l + (W - P.l - P.r) * (labels.length === 1 ? 0.5 : i / (labels.length - 1)), y = v => Hh - P.b - (Hh - P.t - P.b) * v / top;
  const grid = [0, .25, .5, .75, 1].map(f => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(top * f)}" y2="${y(top * f)}" class="grid"/><text x="${P.l - 6}" y="${y(top * f) + 4}" class="ax" text-anchor="end">${top * f >= 1000 ? Math.round(top * f / 1000) + 'k' : Math.round(top * f)}</text>`).join('');
  const lines = series.map((s, k) => `<polyline fill="none" stroke="${s.color || PALETTE[k]}" stroke-width="2.2" points="${s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>${s.values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.color || PALETTE[k]}"><title>${esc(s.name)} · ${labels[i]}: ${v}</title></circle>`).join('')}`).join('');
  return `<svg viewBox="0 0 ${W} ${Hh}" class="chart">${grid}${labels.map((l, i) => `<text x="${x(i)}" y="${Hh - 8}" class="ax" text-anchor="middle">${l}</text>`).join('')}${lines}</svg>${legend(series)}`;
}
function barChart(series, labels, { height = 220, fmt = n => n } = {}) {
  const W = 720, Hh = height, P = { l: 52, r: 10, t: 12, b: 26 }, n = series.length;
  const vals = series.flatMap(s => s.values), max = Math.max(1, ...vals), min = Math.min(0, ...vals), span = max - min || 1;
  const y = v => P.t + (Hh - P.t - P.b) * (max - v) / span, bw = (W - P.l - P.r) / labels.length;
  const grid = [0, .5, 1].map(f => { const v0 = min + span * f; return `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v0)}" y2="${y(v0)}" class="grid"/><text x="${P.l - 6}" y="${y(v0) + 4}" class="ax" text-anchor="end">${Math.abs(v0) >= 1000 ? Math.round(v0 / 1000) + 'k' : Math.round(v0)}</text>`; }).join('');
  const bars = labels.map((l, i) => series.map((s, k) => { const v0 = s.values[i] || 0, bx = P.l + bw * i + bw * 0.12 + (bw * 0.76 / n) * k, w = bw * 0.76 / n - 2;
    return `<rect x="${bx}" y="${Math.min(y(v0), y(0))}" width="${Math.max(1, w)}" height="${Math.abs(y(v0) - y(0))}" fill="${s.color || PALETTE[k]}" rx="2"><title>${esc(s.name)} · ${l}: ${fmt(v0)}</title></rect>`; }).join('') + `<text x="${P.l + bw * i + bw / 2}" y="${Hh - 8}" class="ax" text-anchor="middle">${l}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${Hh}" class="chart">${grid}${bars}</svg>${n > 1 ? legend(series) : ''}`;
}
const legend = series => `<div class="legend">${series.map((s, k) => `<span><i style="background:${s.color || PALETTE[k]}"></i>${esc(s.name)}</span>`).join('')}</div>`;

// ---------- editor de texto con formato (negrita, cursiva, subrayado, tachado, link) ----------
const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'A', 'BR', 'DIV', 'P', 'UL', 'OL', 'LI']);
function sanitize(html) {
  const d = document.createElement('div'); d.innerHTML = html || '';
  (function walk(n) { for (const c of [...n.childNodes]) { if (c.nodeType === 1) { if (!ALLOWED_TAGS.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
    for (const a of [...c.attributes]) if (!(c.tagName === 'A' && a.name === 'href' && /^https?:/i.test(a.value))) c.removeAttribute(a.name); if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener'); } walk(c); } else if (c.nodeType !== 3) c.remove(); } })(d);
  return d.innerHTML;
}
const richView = html => /<[a-z]/i.test(html || '') ? sanitize(html) : esc(html || '').replace(/\n/g, '<br>');
function richEditor(id, html) {
  const b = (cmd, label, title) => `<button type="button" class="mini ghost" title="${title}" onmousedown="event.preventDefault()" onclick="${on(() => { if (cmd === 'createLink') { const sel = window.getSelection(); window._rteRange = sel.rangeCount ? sel.getRangeAt(0) : null; const box = document.getElementById(id + '_lk'); box.style.display = 'flex'; box.querySelector('input').focus(); } else document.execCommand(cmd); })}">${label}</button>`;
  const apply = on(() => { const box = document.getElementById(id + '_lk'); const u = box.querySelector('input').value.trim(); box.style.display = 'none'; if (!u || !window._rteRange) return; const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(window._rteRange); document.execCommand('createLink', false, /^https?:/.test(u) ? u : 'https://' + u); });
  return `<div class="rte"><div class="rtebar">${b('bold', '<b>B</b>', 'Negrita')}${b('italic', '<i>I</i>', 'Cursiva')}${b('underline', '<u>U</u>', 'Subrayado')}${b('strikeThrough', '<s>S</s>', 'Tachado')}${b('createLink', '🔗', 'Link')}
    <span id="${id}_lk" class="row" style="display:none"><input placeholder="https://…" onmousedown="event.stopPropagation()"><button type="button" class="mini" onmousedown="event.preventDefault()" onclick="${apply}">Poner link</button></span></div>
    <div id="${id}" class="rtebox" contenteditable="true">${richView(html)}</div></div>`;
}
const richVal = id => sanitize(document.getElementById(id)?.innerHTML || '');

// ---------- imágenes: se achican en el navegador antes de guardarlas ----------
function pickImage(cb, max = 900) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.85)); }; img.src = r.result; }; r.readAsDataURL(f); };
  inp.click();
}
function fileToDataURL(f) { return new Promise((res, rej) => { if (/^image\//.test(f.type)) { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85)); }; img.onerror = rej; img.src = r.result; }; r.readAsDataURL(f); } else { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); } }); }
async function showFile(id) { const f = await call('getFile', id); if (!f) return; modal(/^image\//.test(f.mime) ? `<img src="${f.data}" style="max-width:100%;border-radius:10px">` : `<p><a href="${f.data}" download="comprobante">Descargar comprobante (${esc(f.mime)})</a></p>`, true); }

// ---------- navegación ----------
function sections() {
  const L = [];
  if (can('menu.tablero', 'menu.turnos')) L.push(['home', 'Home', '🏠', [['ultimas', 'Últimas reservas']]]);
  if (can('menu.reportes')) L.push(['reportes', 'Reportes', '📊', [['turnos', 'Reporte de turnos'], ['caja', 'Reporte de caja'], ['ventas', 'Reporte de ventas']]]);
  const t = []; if (can('menu.turnos', 'menu.semana')) t.push(['agenda', 'Agenda']); if (can('menu.servicios')) t.push(['servicios', 'Servicios']); if (can('menu.agendas')) t.push(['agendas', 'Agendas']);
  if (t.length) L.push(['turnos', 'Turnos', '📅', t]);
  const c = []; if (can('menu.clientes')) c.push(['clientes', 'Clientes'], ['cumple', 'Cumpleaños'], ['registrados', 'Últ. Registrados']); if (can('menu.recontacto')) c.push(['recontacto', 'Recontacto']);
  if (c.length) L.push(['clientes', 'Clientes', '👩', c]);
  const m = []; if (can('menu.caja')) m.push(['cajadiaria', 'Caja Diaria'], ['cajadetalle', 'Caja detalle']); if (can('gas.ver')) m.push(['gastos', 'Gastos']); if (can('menu.caja') && can('cob.ver')) m.push(['cobranzas', 'Cobranzas']);
  if (m.length) L.push(['mov', 'Movimientos', '💵', m]);
  if (can('insumos.usar', 'insumos.admin')) L.push(['insumos', 'Insumos', '🧴', [['stock', 'Stock de insumos']]]);
  if (can('art.ver', 'art.crear')) L.push(['ventas', 'Productos', '🛍', [['articulos', 'Artículos'], ['ventas', 'Ventas de productos'], ['giftcards', 'Gift cards']]]);
  const ad = []; if (can('adm.liquidaciones')) ad.push(['liquidaciones', 'Liquidaciones']); if (!can('adm.liquidaciones') && can('adm.mi_liquidacion') && meta.user?.pro_id) ad.push(['mia', 'Mi liquidación']);
  if (can('adm.tablero')) ad.push(['tablero', 'Tablero del mes']); if (can('adm.costos')) ad.push(['costos', 'Costo por servicio']); if (can('adm.facturacion')) ad.push(['facturacion', 'Facturación y Mercado Pago']);
  if (ad.length) L.push(['adm', 'Administración', '🧾', ad]);
  if (can('menu.whatsapp')) L.push(['wa', 'WhatsApp · ' + (ST.assistant_name || 'Alba'), '💬', [['bandeja', 'Bandeja'], ['reclamos', 'Reclamos'], ['comunicados', 'Comunicados'], ['seguimientos', 'Mensajes programados'], ['biblioteca', 'Biblioteca'], ['semaforo', 'Semáforo'], ['club', 'Éveil Club'], ...(isAdmin() ? [['experiencia', 'Experiencia de la clienta']] : [])]]);
  // Lo que más se usa arriba; lo que se toca una vez cada tanto, al final con "·"
  const cf = [];
  if (isAdmin()) cf.push(['alba', 'Asistente y WhatsApp'], ['reglas', 'Reglas del estudio']);
  if (can('opc.sena')) cf.push(['senas', 'Cobro de Señas']); if (can('ajustes.usuarios')) cf.push(['usuarios', 'Usuarios']); if (can('ajustes.msg_auto', 'ajustes.msg_manual')) cf.push(['mensajes', 'Mensajes automáticos']);
  if (can('tur.ver_eliminados')) cf.push(['eliminados', 'Turnos eliminados']); if (can('ajustes.gcal')) cf.push(['gcal', 'Google Calendar']);
  cf.push(['perfil', 'Mi perfil']);
  if (can('ajustes.terminos')) cf.push(['terminos', '· Términos y condiciones']); if (can('ajustes.texto_final')) cf.push(['textofinal', '· Texto de reserva finalizada']);
  if (can('ajustes.general')) cf.push(['banner', '· Banner']); if (can('ajustes.novedad')) cf.push(['novedad', '· Novedad']);
  if (can('ajustes.estados')) cf.push(['estados', '· Estados de asistencia']); if (can('ajustes.cuentas')) cf.push(['cuentas', '· Cuentas contables']);
  if (isAdmin()) cf.push(['importar', '· Importar datos'], ['pruebas', '· Pruebas']);
  L.push(['config', 'Configuración', '⚙️', cf]);
  return L;
}
function navHTML() {
  return sections().map(([k, l, i, subs]) => `<div class="navsec ${S.sec === k ? 'on' : ''}"><button class="navh" onclick="${on(() => { S.sec = k; S.sub = subs[0][0]; S.client = null; S.conv = null; closeNav(); render(); })}"><span>${i}</span>${esc(l)}</button>
    ${S.sec === k || subs.length > 1 ? `<div class="navsubs">${subs.map(([sk, sl]) => `<button class="${S.sec === k && S.sub === sk ? 'on' : ''}" onclick="${on(() => { S.sec = k; S.sub = sk; S.client = null; S.conv = null; closeNav(); render(); })}">${esc(sl)}</button>`).join('')}</div>` : ''}</div>`).join('');
}
const closeNav = () => document.body.classList.remove('navopen');
const VIEWS = {};
async function render() {
  H = {}; hid = 0;
  const secs = sections(); if (!secs.some(s => s[0] === S.sec)) { S.sec = secs[0][0]; S.sub = secs[0][3][0][0]; }
  const sec = secs.find(s => s[0] === S.sec); if (!sec[3].some(x => x[0] === S.sub)) S.sub = sec[3][0][0];
  $('#side').innerHTML = `<div class="brand"><b>ÉVEIL</b><span>${esc(ST.branch || 'Palermo Hollywood')}</span></div>${navHTML()}<div class="whobox">${whoBar()}</div>`;
  $('#clock').innerHTML = meta.mode === 'demo' && clock && !window.REALDATA ? clockBar() : '';
  $('#crumb').textContent = `${sec[1]} · ${(sec[3].find(x => x[0] === S.sub) || [])[1] || ''}`;
  const fn = VIEWS[S.sec + '.' + S.sub]; const main = $('#main');
  main.innerHTML = '<div class="loading">Cargando…</div>';
  try { main.innerHTML = fn ? await fn() : '<p>Próximamente</p>'; } catch (e) { main.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
  const log = $('#chatlog'); if (log) log.scrollTop = log.scrollHeight;
}
function whoBar() {
  if (meta.mode === 'demo') return `<label class="small">Ver como<select onchange="${on(async e => { await API.setUser(e.target.value); meta.user = await API.call('me'); await loadBase(); render(); })}">${(meta.demoUsers || []).map(u => `<option value="${u.id}" ${meta.user && meta.user.id === u.id ? 'selected' : ''}>${esc(u.name)} · ${u.role === 'admin' ? 'administración' : u.role}</option>`).join('')}</select></label>`;
  return meta.user ? `<div class="small">${esc(meta.user.name)}</div><button class="mini ghost" onclick="${on(gcalModal)}">📅 Google Calendar</button> <button class="mini ghost" onclick="${on(async () => { await API.logout(); location.reload(); })}">Salir</button>` : '';
}
async function gcalMineHTML() {
  if (meta.mode === 'demo') return '<p class="small muted">En la demo no se conecta.</p>';
  const g = await API.call('gcalMine').catch(() => ({}));
  if (!g.configured) return '<p class="small muted">Todavía no está habilitado. La administradora lo activa en Configuración → Google Calendar.</p>';
  const go = on(async () => { const r = await API.call('gcalConnectUrl'); location.href = r.url; });
  const off = on(() => confirmBox('¿Desconectar tu Google Calendar? Se borra el calendario "Éveil · Turnos" de tu Google.', 'Desconectar', async () => { await API.call('gcalDisconnect'); closeModal(); toast('Desconectado'); render(); }));
  if (g.connected) return `<p>🟢 <b>Conectado</b>${g.email ? ' · ' + esc(g.email) : ''}${g.synced_at ? '<br><span class="small muted">Al día</span>' : '<br><span class="small muted">Cargando tus turnos… puede tardar unos minutos</span>'}</p>${g.error ? `<p class="small" style="color:var(--bad)">${esc(g.error)}</p>` : ''}<div class="row"><button class="mini ghost" onclick="${off}">Desconectar</button></div>`;
  return `${g.error ? `<p class="small" style="color:var(--bad)">${esc(g.error)}</p>` : ''}<p class="small muted">Te va a pedir elegir tu cuenta de Google. Si aparece "Google no verificó esta app", tocá <b>Avanzado → Ir a Éveil Turnos</b>: es la app del estudio.</p><button class="primary" onclick="${go}">Conectar mi Google Calendar</button>`;
}
async function gcalModal() { modal(`<h3>📅 Mi Google Calendar</h3><p class="small">Te aparece un calendario <b>"Éveil · Turnos"</b> con ${isAdmin() ? 'todos los turnos' : 'tus turnos'}, y se actualiza solo cuando algo cambia en el panel.</p>${await gcalMineHTML()}`); }
function loginScreen(err) {
  document.body.classList.add('login');
  $('#main').innerHTML = `<section class="card login"><h2>ÉVEIL · Panel</h2><label>Usuario<input id="lg_u" autocapitalize="off" autocomplete="username"></label><label>Contraseña<input id="lg_p" type="password" autocomplete="current-password"></label>
    <button class="primary" id="lg_b">Entrar</button>${err ? `<p class="warn">${esc(err)}</p>` : ''}</section>`;
  const go = async () => { try { await API.login(v('lg_u'), v('lg_p')); location.reload(); } catch (e) { loginScreen(e.message); } };
  $('#lg_b').onclick = go; $('#lg_p').onkeydown = e => { if (e.key === 'Enter') go(); };
}
async function refreshClock() { clock = await call('clock'); S.date = S.date || clock.date; S.year = S.year || Number(clock.date.slice(0, 4)); }
function clockBar() {
  return `<div class="clockbar"><span>🕒 Demo con datos de prueba · reloj: <b>${esc(clock.label)}</b></span>
  ${[[60, '+1 h'], [1440, '+1 día'], [7 * 1440, '+7 días']].map(([m, l]) => `<button class="mini" onclick="${on(() => advance(m))}">${l}</button>`).join('')}
  <button class="mini" onclick="${on(async () => { await API.resetClock(); await afterClock(); })}">Ahora</button></div>`;
}
async function advance(m) { await API.setClock(clock.abs + m); await afterClock(); }
async function afterClock() { const r = await call('runJobs'); await refreshClock(); if (r.length) toast(`Se procesaron ${r.length} aviso(s)`); render(); }
async function loadBase() {
  [ST, PROS, SVCS] = await Promise.all([call('settings'), call('listPros'), call('listServices', true)]);
  CATS = Object.fromEntries((await call('listCategories')).map(c => [c.id, c.name]));
  S.pro = S.pro && PROS.some(p => p.id === S.pro) ? S.pro : (PROS.find(p => p.active) || PROS[0] || {}).id;
}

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
  const mb = isAdmin() ? await call('monthBoard').catch(() => null) : null;
  const pt = mb ? mb.ticket_anterior || 0 : 0;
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

})();