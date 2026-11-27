// Genera:
//   public/index.html      → panel del equipo (habla con el servidor: node server.js)
//   public/reservar.html   → web pública de reservas (servidor)
//   dist/eveil-demo.html / dist/eveil-demo-web.html → demo autocontenida (panel + web de reservas, SQLite en el navegador)
//   Si REAL_DATA_DIR está definido: dist/eveil-datos-reales.html (archivo privado con los datos reales, sin DNI)
import fs from 'node:fs';
import crypto from 'node:crypto';
const r = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const strip = s => s.replace(/^import [\s\S]*?from .*?;\s*$/gm, '').replace(/^export \{[^}]*\} from .*?;\s*$/gm, '').replace(/^export (?=(const|function|async function|let)\b)/gm, '').replace(/^export \{[^}]*\};?\s*$/gm, '');

const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">`;
const BASE = `:root{--bg:#F5F0EA;--card:#FFFDF9;--ink:#2E3440;--mute:#7D7A73;--acc:#C4A27A;--acc2:#D9C8B2;--olive:#6B6B3B;--line:#E6DED3;--ok:#3F7D4E;--bad:#B5473A;--warn:#B8862F;--serif:"Cormorant Garamond",Georgia,serif;--sans:Jost,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--olive)}*{box-sizing:border-box}body{margin:0;font:15px/1.45 var(--sans);background:var(--bg);color:var(--ink)}h1,h2,h3{font-family:var(--serif);font-weight:600;margin:.2em 0 .4em;letter-spacing:.01em}h2{font-size:26px}h3{font-size:20px}
h4{margin:1em 0 .35em;font:500 12px var(--sans);text-transform:uppercase;letter-spacing:.12em;color:var(--mute)}
button{font:inherit;border:1px solid var(--acc2);background:var(--card);color:var(--ink);border-radius:10px;padding:8px 13px;cursor:pointer}button:disabled{opacity:.45;cursor:default}button.primary{background:var(--olive);color:#fff;border-color:var(--olive)}button.ghost{background:transparent}button.danger{color:var(--bad);border-color:var(--bad);background:transparent}
button.mini{padding:4px 9px;font-size:13px}button.wide{width:100%;margin-top:10px}button.ico{border:0;background:transparent;padding:4px;font-size:17px}
input,select,textarea{font:inherit;width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}textarea{min-height:60px}
label{display:block;margin:6px 0;font-size:13px;color:var(--mute)}label input,label select,label textarea{margin-top:3px;color:var(--ink)}label.inline{display:flex;gap:8px;align-items:center;color:var(--ink);font-size:14px}label.inline input{width:auto;margin:0}
.row{display:flex;gap:8px;align-items:center;margin:6px 0}.row>*{flex:1}.row>button,.row>.mini{flex:0 0 auto}.wrap{flex-wrap:wrap}.col{display:flex;flex-direction:column;gap:4px}.grow{flex:1}
.muted{color:var(--mute)}.small{font-size:13px}.warn{color:var(--warn)}.red{color:var(--bad)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:12px 0}.card.attn{border-color:var(--acc);background:#FBF5EC}
.chip,.tag{display:inline-block;font-size:12px;padding:2px 9px;border-radius:20px;background:#EFE7DE;margin:2px 2px 0 0;white-space:nowrap}.chip.ok,.tag.ok{background:#DCEBDD;color:#2F5A3B}.chip.warn,.tag.warn{background:#F6E7C4;color:#7A5A16}.chip.bad,.tag.bad{background:#F2D9D5;color:#8A2F23}.chip.pro{background:var(--ink);color:#F5F0EA}
.toast{position:fixed;left:12px;right:12px;bottom:24px;background:var(--ink);color:#fff;padding:11px 14px;border-radius:12px;opacity:0;transition:.25s;pointer-events:none;z-index:60;max-width:520px;margin:auto}.toast.show{opacity:1}.toast.bad{background:var(--bad)}
#modal{position:fixed;inset:0;background:rgba(30,25,20,.45);display:none;align-items:center;justify-content:center;z-index:50;padding:12px}#modal.open{display:flex}
.sheet{background:var(--card);width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:18px;padding:20px 18px 24px;position:relative}.sheet.wide{max-width:860px}.x{position:absolute;right:12px;top:10px;border:0;background:none;font-size:18px}
.box{border:1px dashed var(--line);border-radius:12px;padding:10px 12px;margin:10px 0}.box.ok{border-color:var(--ok)}.box.bad{border-color:var(--bad)}
.grid2{display:grid;grid-template-columns:1fr auto;gap:4px 14px;margin:8px 0}.grid2 b{text-align:right}.hrow{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px}.hrow.pick{cursor:pointer}.hrow.pick:hover{background:#F8F2EA}
details{margin:8px 0}summary{cursor:pointer;color:var(--olive);font-size:14px}.loading{color:var(--mute);padding:24px}.av{width:40px;height:40px;border-radius:50%;background:var(--acc2);display:inline-flex;align-items:center;justify-content:center;font-weight:500;flex:0 0 40px}.av.sm{width:28px;height:28px;flex-basis:28px;font-size:12px}
`;
const CSS = BASE + `
body{display:grid;grid-template-columns:240px 1fr;min-height:100vh}body.login{display:block}body.login #side,body.login #clock,body.login #top{display:none}body.login .wrapmain{margin:0;padding:0}
#side{background:var(--ink);color:#E9E2D8;padding:16px 10px;position:sticky;top:0;height:100vh;overflow:auto}#side .brand{padding:4px 10px 14px}#side .brand b{font:600 26px var(--serif);letter-spacing:.18em;display:block;color:#F5F0EA}#side .brand span{font-size:12px;color:var(--acc)}
.navh{display:flex;gap:8px;align-items:center;width:100%;border:0;background:transparent;color:#E9E2D8;text-align:left;padding:8px 10px;border-radius:10px;font-size:14px}.navh span{width:20px}.navsec.on>.navh{background:#3B4250;color:#fff}
.navsubs{display:flex;flex-direction:column;padding:2px 0 6px 36px}.navsubs button{border:0;background:transparent;color:#B8B2A8;text-align:left;padding:4px 8px;font-size:13px;border-radius:8px}.navsubs button.on{color:#fff;background:#3B4250}.navsec:not(.on) .navsubs{display:none}
.whobox{border-top:1px solid #444b58;margin-top:14px;padding:12px 10px}.whobox select{padding:5px;font-size:13px}.whobox button{color:#E9E2D8;border-color:#5B6270;margin-top:6px}.whobox label{color:#B8B2A8}
#top{display:flex;align-items:center;gap:10px;padding:12px 22px 0}#crumb{font:500 12px var(--sans);text-transform:uppercase;letter-spacing:.14em;color:var(--mute)}#burger{display:none}#pubLink{margin-left:auto}
main{padding:6px 22px 40px;max-width:1180px;width:100%}
.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.toolbar>input,.toolbar>select{width:auto}.toolbar label{margin:0}.toolbar label select,.toolbar label input{width:auto}
.tblwrap{margin:6px 0}.tscroll{overflow:auto;border:1px solid var(--line);border-radius:12px;background:#fff}.tbl{border-collapse:collapse;width:100%;font-size:13.5px}.tbl th{position:sticky;top:0;background:#F3ECE3;text-align:left;font-weight:500;padding:8px 10px;cursor:pointer;white-space:nowrap;font-size:12.5px}
.tbl td{padding:7px 10px;border-top:1px solid #F0E9E0;vertical-align:middle}.tbl .r{text-align:right;white-space:nowrap}.tbl tr.click{cursor:pointer}.tbl tr.click:hover td{background:#FBF7F1}.tbl tfoot td{background:#F8F3EC}.tbl input{padding:4px 6px}.tsearch{max-width:260px}
.thumb{width:40px;height:40px;object-fit:cover;border-radius:8px}.thumb.lg{width:90px;height:90px}.banner-prev{max-width:100%;border-radius:12px}
.kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:10px 0}.kpis.k6{grid-template-columns:repeat(6,minmax(0,1fr))}.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;text-align:center}.kpi b{display:block;font:600 24px var(--serif)}.kpi span{font-size:12px;color:var(--mute)}.kpi.hi{background:var(--olive);color:#fff}.kpi.hi span{color:#E2DCCB}
.chart{width:100%;height:auto}.chart .grid{stroke:#EDE5DA}.chart .ax{font:11px var(--sans);fill:#8A857C}.legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;margin-top:6px}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.crit{margin-top:14px}.rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}
.rcard{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 14px}.rhead{display:flex;gap:10px;align-items:center}.rbody{margin:10px 0 8px;cursor:pointer;font-size:14px}
.mbox{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;background:#F8F3EC;border-radius:12px;padding:8px}.mbox div{display:flex;flex-direction:column;font-size:11.5px;color:var(--mute)}.mbox b{font-size:14px;color:var(--ink)}.mbox .due b{color:var(--bad)}
.note{position:relative;background:#FBF7F1;border-radius:10px;padding:8px 34px 8px 10px;margin:6px 0;font-size:14px}.note button{position:absolute;right:4px;top:4px}
.addsvc{margin:8px 0 0}.addsvc .row{flex-wrap:wrap}
.timeline{display:flex;flex-direction:column;gap:6px}.tl{background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 12px}.tl.closed{background:#ECE6DE;color:#8A857C;font-size:13px;border-style:dashed}.tl.free{background:#F7FBF4;border-color:#D7E6CF}
.tl.appt{display:flex;gap:12px;align-items:flex-start;border-left:5px solid var(--acc)}.tl.appt.hold{border-style:dashed;border-left-style:solid;opacity:.75;background:repeating-linear-gradient(135deg,transparent 0 10px,rgba(0,0,0,.025) 10px 20px)}.tl .tt{font-weight:600;min-width:52px}.tl .acts{display:flex;flex-direction:column;align-items:flex-end;gap:2px}.stsel{width:auto;padding:4px 8px;font-size:13px}
.m3{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--mute);margin-top:4px}.m3 b{color:var(--ink)}.m3 .red b{color:var(--bad)}.cap{text-transform:capitalize}
.freegrid{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}.slotb{padding:4px 9px;font-size:12.5px;border-radius:8px;background:#fff}.slotb.primary{background:var(--olive)}
.week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.wcol{background:#fff;border:1px solid var(--line);border-radius:12px;padding:6px;min-height:200px}.wcol.today{border-color:var(--olive)}.wh{font-weight:500;cursor:pointer;margin-bottom:4px}.wa2{border-left:4px solid var(--acc);background:#FBF7F1;border-radius:6px;padding:4px 6px;margin:4px 0;font-size:12.5px;cursor:pointer}
.prolist{display:flex;flex-wrap:wrap;gap:8px}.prolist button{display:flex;gap:8px;align-items:center;text-align:left}.prolist img{width:28px;height:28px;border-radius:50%;object-fit:cover}.prolist .dim{opacity:.4}
.svcpick{max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:6px 10px;background:#fff}.svcpick label{border-bottom:1px solid #F3EDE5;padding:4px 0}
.rte{border:1px solid var(--line);border-radius:10px;background:#fff}.rtebar{display:flex;gap:2px;padding:4px;border-bottom:1px solid var(--line);flex-wrap:wrap}.rtebox{min-height:70px;padding:8px 10px;outline:none}.obs{background:#FBF7F1;border-radius:10px;padding:8px 10px}
.tabs{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.tabs button{border-radius:20px}.tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.checks{display:flex;flex-wrap:wrap;gap:2px 14px;margin:4px 0 8px}.stamps span{font-size:24px;color:var(--line);margin-right:4px}.stamps span.on{color:var(--acc)}
.item{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 13px;margin:8px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer}
.wa{display:inline-block;font-size:12px;padding:3px 9px;border-radius:20px;background:#DCEBDD;color:#2F5A3B;text-decoration:none;white-space:nowrap}
.chathead{display:flex;gap:8px;align-items:center;padding:6px 0}.banner{background:#F6E7C4;border-radius:10px;padding:8px 10px;margin:6px 0;font-size:13px}
.chat{background:#EFE6DB;border-radius:14px;padding:10px;min-height:300px;max-height:55vh;overflow:auto}.msg{display:flex;margin:6px 0}.msg.out{justify-content:flex-end}.bub{max-width:78%;background:#fff;border-radius:12px;padding:8px 10px;font-size:14px}.msg.out .bub{background:#E9E4CF}.who{font-size:11px;color:var(--olive);font-weight:500}.meta{font-size:10px;color:var(--mute);text-align:right}
.quick button{flex:0 0 auto}.clockbar{background:#3B4250;color:#F5F0EA;padding:7px 22px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.clockbar button{background:transparent;color:#F5F0EA;border-color:#5B6270}
.card.login{max-width:380px;margin:12vh auto}
@media (max-width:860px){body{display:block}#side{position:fixed;left:0;top:0;bottom:0;width:260px;transform:translateX(-100%);transition:.2s;z-index:40}body.navopen #side{transform:none}#burger{display:inline-block}main{padding:6px 12px 40px}#top{padding:10px 12px 0}
  .kpis.k6{grid-template-columns:repeat(3,minmax(0,1fr))}.mbox{grid-template-columns:repeat(2,1fr)}.week{grid-template-columns:1fr}.rgrid{grid-template-columns:1fr}.sheet{border-radius:18px 18px 0 0;align-self:flex-end;max-height:94vh}#modal{padding:0}}
`;
const PUBCSS = BASE + `
body{max-width:560px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column}header.pub{text-align:center;padding:26px 16px 10px}header.pub .logo{font:600 36px var(--serif);letter-spacing:.32em;padding-left:.32em}header.pub .sub{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--mute)}
.nov{background:var(--ink);color:#F5F0EA;text-align:center;padding:9px 12px;font-size:14px;letter-spacing:.02em}.bnr{width:100%;display:block;border-radius:0}main.pub{padding:8px 14px 30px;flex:1}
.steps{display:flex;gap:4px;margin:10px 0 4px}.steps i{flex:1;height:3px;border-radius:3px;background:var(--line)}.steps i.on{background:var(--olive)}
.cat{margin:16px 0 6px;font:600 20px var(--serif)}.svc{display:flex;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin:8px 0;cursor:pointer;align-items:flex-start}.svc.on{border-color:var(--olive);box-shadow:0 0 0 1px var(--olive)}
.svc img{width:64px;height:64px;border-radius:10px;object-fit:cover}.svc .p{font-size:13px;color:var(--mute)}.svc .chk{width:22px;height:22px;border-radius:50%;border:1.5px solid var(--acc2);flex:0 0 22px;display:flex;align-items:center;justify-content:center;color:#fff}.svc.on .chk{background:var(--olive);border-color:var(--olive)}
.pro{display:flex;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin:8px 0;cursor:pointer;align-items:center}.pro img{width:56px;height:56px;border-radius:50%;object-fit:cover}
.days{display:flex;gap:6px;overflow-x:auto;padding:4px 0 8px}.day{flex:0 0 64px;text-align:center;border:1px solid var(--line);border-radius:12px;padding:8px 4px;background:#fff;cursor:pointer}.day.on{background:var(--olive);color:#fff;border-color:var(--olive)}.day b{display:block;font:600 22px var(--serif)}.day span{font-size:11px;text-transform:uppercase;letter-spacing:.08em}
.cats{display:flex;flex-direction:column;gap:8px;margin:10px 0}.catcard{display:flex;gap:12px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;cursor:pointer}.catcard.on{border-color:var(--olive)}.catcard img{width:56px;height:56px;border-radius:12px;object-fit:cover}.catcard div{flex:1;display:flex;flex-direction:column}.catcard b{font:600 22px var(--serif)}.catcard span{font-size:13px;color:var(--mute)}.catcard span b{font:500 13px var(--sans);color:var(--olive)}.catcard i{font-style:normal;font-size:22px;color:var(--acc)}.catcard .gi{font-size:34px;width:56px;text-align:center}button.mp{background:#009EE3;border-color:#009EE3;color:#fff}.pf{display:flex;gap:6px;overflow-x:auto;margin:6px 0}.pf img{width:72px;height:72px;object-fit:cover;border-radius:10px;flex:0 0 72px}
.times{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px}.times button{padding:9px 4px}.times button.on{background:var(--olive);color:#fff}
.sum{background:#F8F3EC;border-radius:14px;padding:12px;margin:12px 0;font-size:14px}.bar{position:sticky;bottom:0;background:var(--bg);padding:10px 0}.bar button{width:100%;padding:13px;font-size:16px}
.terms{max-height:46vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;font-size:13px;white-space:pre-wrap}.alias{font:600 24px var(--serif);letter-spacing:.06em}
footer.pub{text-align:center;padding:20px 12px 28px;font-size:13px;color:var(--mute);border-top:1px solid var(--line)}footer.pub a{color:var(--olive)}
`;

const panel = ['1-core', '2-turnos', '3-clientes', '4-reportes', '5-mov-ventas', '6-config', '7-alba', '8-admin'].map(f => r(`./public/panel/${f}.js`)).join('\n');
const app = `(function(){\n${panel}\n})();`;
fs.writeFileSync(new URL('./public/app.js', import.meta.url), app);
const reservaJs = r('./public/reservar.js');

const shell = (scripts, title = 'Éveil · Panel') => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#2E3440"><title>${title}</title>${FONTS}<style>${CSS}</style></head><body>
<aside id="side"></aside><div class="wrapmain"><div id="clock"></div><div id="top"><button id="burger" class="ghost">☰</button><span id="crumb"></span><span id="pubLink"></span></div><main id="main"><div class="loading">Cargando…</div></main></div>
<div id="modal"></div><div id="toast" class="toast"></div>${scripts}</body></html>`;
const pubShell = scripts => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#2E3440">
<title>Reservá tu turno · Éveil Estudio</title>${FONTS}<style>${PUBCSS}</style></head><body><div id="pubroot"><div class="loading">Cargando…</div></div><div id="toast" class="toast"></div>${scripts}</body></html>`;

// ---- modo servidor ----
const serverApi = `<script>
const tok = () => { try { return localStorage.getItem('eveil_token') || ''; } catch (e) { return ''; } };
window.API = { mode: 'server',
  async call(method, ...args) { const r = await fetch('/api/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ method, args }) });
    const j = await r.json(); if (r.status === 401) { const e = new Error(j.error || 'Iniciá sesión'); e.auth = true; throw e; } if (j.error) throw new Error(j.error); return j.result; },
  async login(login, password) { const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login, password }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); try { localStorage.setItem('eveil_token', j.token); } catch (e) {} return j.me; },
  async logout() { try { await this.call('logout'); } catch (e) {} try { localStorage.removeItem('eveil_token'); } catch (e) {} },
  sim(phone, text) { return this.call('simInbound', phone, text); },
};</script>`;
fs.writeFileSync(new URL('./public/index.html', import.meta.url), shell(serverApi + `<script>${app};document.getElementById('pubLink').innerHTML='<a class="small" href="/reservar" target="_blank">Ver la web de reservas ↗</a>';App.start();</script>`));
const serverPub = `<script>window.PUB = { async call(method, ...args) { const r = await fetch('/api/pub/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ args }) }); const j = await r.json(); if (j.error) throw new Error(j.error); return j.result; } };</script>`;
fs.writeFileSync(new URL('./public/reservar.html', import.meta.url), pubShell(serverPub + `<script>${reservaJs};Reserva.start(location.pathname);</script>`));

// ---- demo autocontenida (panel + web de reservas en el mismo archivo) ----
const core = ['./src/catalog.js', './src/kb.js', './src/engine2.js', './src/engine3.js', './src/engine4.js', './src/engine5.js', './src/engine6.js', './src/engine.js', './src/seed.js', './src/lia.js', './src/scenarios.js', './src/access.js', './src/legacy.js'].map(p => strip(r(p))).join('\n');
const demoCore = (key, { seedReal = null } = {}) => `<script>
(function(){
${core}
window.Core = { createEngine, sqlJsAdapter, seedEveil, createLia, runScenarios, TEMPLATES, realNowAbs, callAs, importLegacy, userInfo, PERMS, ROLE_PRESETS };
})();
(async function(){
  const KEY = '${key}';
  const SQL = await initSqlJs();
  const load = () => { try { const b64 = localStorage.getItem(KEY); if (!b64) return null; const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } catch (e) { return null; } };
  const saved = load(); const db = saved ? new SQL.Database(saved) : new SQL.Database();
  let t = null; const persist = () => { clearTimeout(t); t = setTimeout(() => { try { const u = db.export(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); localStorage.setItem(KEY, btoa(s)); } catch (e) { console.warn('no se pudo guardar', e); } }, 400); };
  const E = Core.createEngine(Core.sqlJsAdapter(db, persist)).init();
  ${seedReal ? 'window.REALDATA = true; ' + seedReal : `if (!saved) { const n = Core.realNowAbs(); E.setClock(n - (n % 10)); Core.seedEveil(E, { demo: true }); }`}
  E.setSetting('mp_enabled', true); // en los archivos sin servidor, Mercado Pago se simula
  const lia = Core.createLia(E);
  let demoUser = E.listUsers().find(u => u.login === 'liana') || E.listUsers()[0];
  const by = () => demoUser ? demoUser.name : 'Demo';
  window.API = { mode: 'demo',
    async demoUsers() { return E.listUsers().filter(u => u.active); },
    async setUser(id) { demoUser = E.getUser(Number(id)); },
    async call(method, ...args) {
      if (method === 'me') return Core.userInfo(E, demoUser);
      if (method === 'permCatalog') return { groups: Core.PERMS, presets: Core.ROLE_PRESETS };
      if (method === 'saveUser') { const u = { ...args[0] }; delete u.password; const r = E.saveUser(u); E.db.run('UPDATE users SET agendas=? WHERE id=?', [u.agendas && u.agendas.length ? JSON.stringify(u.agendas) : null, r.id]); return r; }
      if (method === 'changePassword') return true;
      if (method === 'aiDraftFollowup') return { text: E.draftFollowup(args[0]), ai: false };
      if (method === 'importLegacy') return Core.importLegacy(E, args[0].files, { wipe: !!args[0].wipe });
      if (method === 'status') return { mode: 'demo', mp: { configured: true }, arca: { configured: false }, wa: { configured: false }, ai: { configured: false }, gcal: { enabled: false }, templates: Core.TEMPLATES };
      if (method === 'runScenarios') return Core.runScenarios(clock => Core.createEngine(Core.sqlJsAdapter(new SQL.Database()), { now: () => clock.v }).init());
      if (method === 'saveSettings') { const s = { ...args[0] }; if (s.wa_live || s.ai_enabled) throw new Error('En la demo no hay conexión real: se activa en el servidor con tus credenciales'); }
      if (method === 'logout') return true;
      // DEMO: el control de Mercado Pago y la factura de ARCA se simulan (en el servidor real se conectan de verdad)
      if (method === 'mpControl') { const { from, to } = args[0]; const mp = E.mpIncome({ from, to }).map((p, i) => ({ id: p.mp_id || 'demo' + p.id, status: 'approved', date_approved: p.day, transaction_amount: p.amount, net_received_amount: Math.round(p.amount * 0.9371), description: 'Pago ' + p.clienta }));
        const r = E.mpReconcile({ from, to, mp }); return { configured: true, demo: true, ...r }; }
      if (method === 'emitInvoice') { const d = E.invoiceDraft(args[0]); if (!d || d.amount <= 0) throw new Error('No hay nada pendiente de facturar en esa semana');
        const n = (E.db.get("SELECT MAX(number) n FROM invoices WHERE status='emitida'").n || 0) + 1, cae = String(76000000000000 + Math.floor(Math.random() * 1e12));
        E.recordInvoice({ week_from: d.week_from, week_to: d.week_to, amount: d.amount, test: true, by: by(), result: { cae, cae_vto: d.week_to, number: n, pto_vta: Number(E.settings().arca_pto_vta) || 1, cbte_tipo: d.cbte_tipo, cuit: '20-00000000-0', raw: { fecha: E.clock().date, ambiente: 'demo (simulada, no es una factura real)' } } });
        return { ok: true, cae, number: n, test: true }; }
      const withBy = ['bookMulti', 'bookRepeat', 'editAppt', 'cancelAppt', 'restoreAppt', 'addCobro', 'deletePayment', 'acceptReceipt', 'rejectReceipt', 'addItemPrice', 'createOrder', 'payOrder', 'openCash', 'closeCash', 'cashManual', 'addNote', 'addFollowup', 'supplyMove', 'payPro', 'undoPayout', 'addAdvance', 'resolveComplaint', 'savePrefs', 'addResultPhoto', 'proDelay'];
      if (withBy.includes(method) && args[0] && typeof args[0] === 'object') args = [{ ...args[0], by: ['bookMulti', 'bookRepeat'].includes(method) ? 'staff:' + by() : by() }, ...args.slice(1)];
      if (method === 'setStatus') args = [args[0], args[1], args[2] ?? null, by()];
      if (method === 'manualReminder') args = [args[0], by()];
      if (method === 'saveExpense') args = [args[0], by()];
      return Core.callAs(E, demoUser, method, args);
    },
    async sim(phone, text, media) { const r = await lia.handleInbound(phone, text, null, null, media || null); return { reply: r.reply, paused: !!r.paused }; },
    async setClock(abs) { E.setClock(abs); },
    async resetClock() { const n = Core.realNowAbs(); E.setClock(n - (n % 10)); },
    async reset() { try { localStorage.removeItem(KEY); } catch (e) {} },
  };
  const PUBM = ['publicRepeat', 'publicGiftcards', 'publicGiftBuy', 'publicGift', 'publicGiftReceipt', 'publicInfo', 'publicPros', 'publicDays', 'publicTimes', 'publicBook', 'publicAppt', 'publicMyAppts', 'publicCancel', 'publicReschedule', 'publicReceipt', 'confirmAttendance'];
  window.PUB = { async call(m, ...a) {
    // DEMO: en vez de ir a Mercado Pago se abre una pantalla que lo simula (en la app real te lleva a Mercado Pago)
    if (m === 'publicMpLink') { if (!E.mpPreference(a[0])) throw new Error('Este turno no tiene seña pendiente'); return { url: '#mpsim/t/' + a[0] }; }
    if (m === 'publicGiftMpLink') { if (!E.mpGiftPreference(a[0])) throw new Error('Ya no está pendiente'); return { url: '#mpsim/g/' + a[0] }; }
    if (m === 'demoMpInfo') { const p = a[0] === 't' ? E.mpPreference(a[1]) : E.mpGiftPreference(a[1]); return p && { title: p.body.items[0].title, amount: p.body.items[0].unit_price }; }
    if (m === 'demoMpPay') { const p = a[0] === 't' ? E.mpPreference(a[1]) : E.mpGiftPreference(a[1]); if (p) E.mpApplyPayment({ id: 'demo-' + Date.now(), status: 'approved', transaction_amount: p.body.items[0].unit_price, external_reference: p.body.external_reference }); await new Promise(r => setTimeout(r, 800)); return { url: (a[0] === 't' ? '#turno/' : '#regalo/') + a[1] }; }
    if (m === 'publicMpCheck') return E.publicAppt(a[0]);

    if (!PUBM.includes(m)) throw new Error('no'); return E[m](...a); } };
  E.runJobs(); E.autoCash();
  const go = () => { if (location.hash.startsWith('#reservar') || location.hash.startsWith('#c/') || location.hash.startsWith('#turno/') || location.hash.startsWith('#regalo/') || location.hash.startsWith('#gift') || location.hash.startsWith('#mpsim/')) { document.body.className = 'pubmode'; document.getElementById('pubwrap').style.display = 'block'; Reserva.start(location.hash.slice(1).replace(/^reservar/, '/reservar').replace(/^c\\//, '/c/').replace(/^turno\\//, '/turno/').replace(/^regalo\\//, '/regalo/').replace(/^gift/, '/gift-card').replace(/^mpsim\\//, '/mpsim/')); } else { document.getElementById('pubwrap').style.display = 'none'; App.start(); } };
  window.addEventListener('hashchange', () => location.reload());
  go();
})();
</script>`;
const demoShell = (sqlTag, coreTag, title) => shell(`${sqlTag}<script>${app}</script><script>${reservaJs}</script>${coreTag}<script>document.getElementById('pubLink').innerHTML='<a class="small" href="#reservar">Ver la web de reservas (como clienta) ↗</a>';</script>`, title)
  .replace('<div id="modal">', `<div id="pubwrap" style="display:none"><style>body.pubmode{display:block!important;background:#F5F0EA}body.pubmode #side,body.pubmode .wrapmain{display:none}#pubwrap{max-width:560px;margin:0 auto}${PUBCSS.replace(/(^|\})\s*body\{[^}]*\}/g, '$1').replace(/:root\{[^}]*\}/, '')}</style><p style="text-align:center;margin:8px"><a class="small" href="#" onclick="location.hash='';return false">← Volver al panel</a></p><div id="pubroot"></div></div><div id="modal">`);
fs.mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
const sqljs = r('./node_modules/sql.js/dist/sql-asm.js');
const sri = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(new URL('./node_modules/sql.js/dist/sql-asm.js', import.meta.url))).digest('base64');
const cdnTag = `<script src="https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js" integrity="${sri}" crossorigin="anonymous"></script><script>if(!window.initSqlJs)document.getElementById('main').innerHTML='<p>No se pudo cargar la base de la demo. Revisá la conexión y recargá.</p>';</script>`;
fs.writeFileSync(new URL('./dist/eveil-demo.html', import.meta.url), demoShell(`<script>${sqljs}</script>`, demoCore('eveil_demo_db_v5'), 'Éveil · Demo'));
fs.writeFileSync(new URL('./dist/eveil-demo-web.html', import.meta.url), demoShell(cdnTag, demoCore('eveil_demo_db_v5'), 'Éveil · Demo'));
console.log('OK: public/index.html, public/reservar.html, dist/eveil-demo.html y dist/eveil-demo-web.html');

// ---- copia privada con los datos reales (REAL_DATA_DIR=carpeta con los .tsv) ----
if (process.env.REAL_DATA_DIR) {
  const dir = process.env.REAL_DATA_DIR; const files = {};
  for (const f of fs.readdirSync(dir)) if (/\.(tsv|txt|csv)$/i.test(f)) {
    // el DNI no viaja en el archivo: se reemplaza por un código para poder unir filas, y después se borra
    let txt = fs.readFileSync(dir + '/' + f, 'utf8'); const lines = txt.split('\n'); const head = lines[0].split('\t');
    const idx = head.map((h, i) => /^(dni|DNI|DNI Cliente)$/.test(h.trim()) ? i : -1).filter(i => i >= 0);
    if (idx.length) txt = lines.map((l, n) => n === 0 ? l : l.split('\t').map((c, i) => idx.includes(i) && c.trim() ? 'h' + crypto.createHash('sha256').update(c.trim()).digest('hex').slice(0, 16) : c).join('\t')).join('\n');
    files[f] = txt;
  }
  const seedReal = `if (!saved) { Core.seedEveil(E, { demo: false }); const R = Core.importLegacy(E, ${JSON.stringify(files)}, { wipe: true }); E.db.run('UPDATE clients SET dni=NULL'); console.log('Importación', R.validacion_conteos); }`;
  fs.writeFileSync(new URL('./dist/eveil-datos-reales.html', import.meta.url), demoShell(`<script>${sqljs}</script>`, demoCore('eveil_real_db_v3', { seedReal }), 'Éveil · Datos reales (privado)'));
  console.log('OK: dist/eveil-datos-reales.html con ' + Object.keys(files).length + ' archivos');
}
