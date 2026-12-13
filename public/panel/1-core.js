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
