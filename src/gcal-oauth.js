// Google Calendar por persona: cada usuaria toca "Conectar Google Calendar" en su panel,
// se le crea un calendario "Éveil · Turnos" en su Google y se mantiene al día solo.
// Ve los turnos de sus agendas (las profesionales, los suyos; admin, todos). Nunca teléfono, mail ni DNI.
import crypto from 'node:crypto';

const TZ = 'America/Argentina/Buenos_Aires';
const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.app.created';
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = 'https://oauth2.googleapis.com/token', CAL = 'https://www.googleapis.com/calendar/v3';

export function createGcalOAuth(E, { cfg, publicUrl, secret, fetchImpl = globalThis.fetch, log = console.log }) {
  const db = E.db;
  db.exec(`CREATE TABLE IF NOT EXISTS user_gcal(user_id INTEGER PRIMARY KEY, email TEXT, refresh_token TEXT, calendar_id TEXT, status TEXT, error TEXT, connected_at INTEGER, synced_at INTEGER);
    CREATE TABLE IF NOT EXISTS user_gcal_events(user_id INTEGER, appointment_id INTEGER, event_id TEXT, hash TEXT, PRIMARY KEY(user_id, appointment_id));`);
  const redirect = () => publicUrl() + '/oauth/google';
  const ready = () => !!(cfg.clientId && cfg.clientSecret);
  const sign = s => crypto.createHmac('sha256', secret).update(s).digest('hex').slice(0, 32);

  function authUrl(userId) {
    if (!ready()) throw new Error('Google Calendar todavía no está configurado por la administradora.');
    const st = `${userId}.${Date.now()}`; const state = `${st}.${sign(st)}`;
    return AUTH + '?' + new URLSearchParams({ client_id: cfg.clientId, redirect_uri: redirect(), response_type: 'code', scope: SCOPES, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
  }
  const tokens = new Map(); // user_id -> { token, exp }
  async function post(url, body) { const r = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error_description || j.error || 'Google ' + r.status); e.code = j.error; throw e; } return j; }
  async function access(row) {
    const c = tokens.get(row.user_id); if (c && Date.now() < c.exp - 60_000) return c.token;
    const j = await post(TOKEN, { client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: row.refresh_token, grant_type: 'refresh_token' });
    tokens.set(row.user_id, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }); return j.access_token;
  }
  async function api(row, method, path, body) {
    const r = await fetchImpl(CAL + path, { method, headers: { Authorization: 'Bearer ' + await access(row), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (method === 'DELETE' && (r.status === 404 || r.status === 410)) return null;
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) { const e = new Error(`Google Calendar ${r.status}: ${j?.error?.message || ''}`); e.status = r.status; throw e; }
    return j;
  }
  const checked = new Map();
  async function ensureCalendar(row) {
    if (row.calendar_id && Date.now() - (checked.get(row.calendar_id) || 0) < 3600_000) return row.calendar_id;
    if (row.calendar_id) { try { await api(row, 'GET', `/calendars/${encodeURIComponent(row.calendar_id)}`); checked.set(row.calendar_id, Date.now()); return row.calendar_id; } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; db.run('DELETE FROM user_gcal_events WHERE user_id=?', [row.user_id]); } }
    const c = await api(row, 'POST', '/calendars', { summary: 'Éveil · Turnos', description: 'Turnos de Éveil Estudio. Se actualiza solo desde el panel; los cambios hacelos en el panel.', timeZone: TZ });
    db.run('UPDATE user_gcal SET calendar_id=? WHERE user_id=?', [c.id, row.user_id]); row.calendar_id = c.id; checked.set(c.id, Date.now()); return c.id;
  }

  // Vuelta de Google con el permiso
  async function callback(params) {
    const [uid, ts, sig] = String(params.state || '').split('.');
    if (!uid || sign(`${uid}.${ts}`) !== sig || Date.now() - Number(ts) > 15 * 60_000) throw new Error('El link venció. Volvé al panel y tocá Conectar de nuevo.');
    if (params.error) throw new Error(params.error === 'access_denied' ? 'No diste el permiso. Podés volver a intentarlo desde el panel.' : params.error);
    const j = await post(TOKEN, { code: params.code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: redirect(), grant_type: 'authorization_code' });
    if (!j.refresh_token) throw new Error('Google no dio el permiso permanente. Volvé a intentarlo.');
    let email = null; try { email = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString()).email || null; } catch {}
    const user = E.getUser(Number(uid)); if (!user) throw new Error('Usuario inexistente');
    const old = db.get('SELECT calendar_id, email FROM user_gcal WHERE user_id=?', [user.id]);
    db.run(`INSERT INTO user_gcal(user_id, email, refresh_token, calendar_id, status, error, connected_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET email=excluded.email, refresh_token=excluded.refresh_token, calendar_id=excluded.calendar_id, status='ok', error=NULL, connected_at=excluded.connected_at`,
      [user.id, email, j.refresh_token, old && old.email === email ? old.calendar_id : null, 'ok', null, Date.now()]);
    if (!(old && old.email === email)) db.run('DELETE FROM user_gcal_events WHERE user_id=?', [user.id]);
    tokens.set(user.id, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
    await ensureCalendar(db.get('SELECT * FROM user_gcal WHERE user_id=?', [user.id]));
    return { name: user.name, email };
  }

  function status(userId) { const r = db.get('SELECT email, status, error, synced_at FROM user_gcal WHERE user_id=?', [userId]); return { configured: ready(), connected: !!r && r.status === 'ok', email: r?.email || null, error: r?.status === 'error' ? r.error : null, synced_at: r?.synced_at || null }; }
  async function disconnect(userId) {
    const r = db.get('SELECT * FROM user_gcal WHERE user_id=?', [userId]); if (!r) return { ok: true };
    try { if (r.calendar_id) await api(r, 'DELETE', `/calendars/${encodeURIComponent(r.calendar_id)}`); } catch {}
    try { await post('https://oauth2.googleapis.com/revoke', { token: r.refresh_token }); } catch {}
    db.run('DELETE FROM user_gcal WHERE user_id=?', [userId]); db.run('DELETE FROM user_gcal_events WHERE user_id=?', [userId]); tokens.delete(userId); return { ok: true };
  }
  const listAll = () => db.all('SELECT u.user_id, u.email, u.status, u.error, u.synced_at, us.name FROM user_gcal u LEFT JOIN users us ON us.id=u.user_id ORDER BY us.name');

  // Qué turnos tiene que ver cada usuaria
  function wanted(user) {
    const ag = E.userAgendas(user); if (!ag.length) return [];
    const now = E.now(), from = now - 2 * 1440, to = now + 90 * 1440;
    return db.all(`SELECT a.id, a.service_id, a.price, a.date, a.start_min, a.end_min, a.status, a.deposit_amount, a.deposit_paid, a.booked_by, a.source, a.team_notes, c.first_name, c.last_name, p.name AS pro_name
      FROM appointments a JOIN clients c ON c.id=a.client_id JOIN professionals p ON p.id=a.pro_id
      WHERE a.deleted_at IS NULL AND a.start_min>=? AND a.start_min<=? AND a.status IN ('pendiente_sena','confirmado','realizado') AND a.pro_id IN (${ag.map(Number).join(',')})`, [from, to])
      // las reservas web sin seña todavía no son turnos dados
      .filter(a => !(a.status === 'pendiente_sena' && a.booked_by === 'cliente' && a.source !== 'importado'));
  }
  const pad = n => String(n).padStart(2, '0');
  const iso = (date, min) => { const m = ((min % 1440) + 1440) % 1440; return `${date}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`; };
  function eventFor(a, admin) {
    const svcs = E.apptServices(a).map(s => s.name).join(' + ');
    const who = [a.first_name, a.last_name].filter(Boolean).join(' ').trim() || 'Clienta';
    const sena = a.deposit_amount > 0 ? (a.deposit_paid || a.status !== 'pendiente_sena' ? 'Seña: pagada ✓' : 'Seña: pendiente') : '';
    const end = a.end_min - a.start_min;
    const endDate = a.date; // los turnos no cruzan la medianoche
    const mark = a.status === 'pendiente_sena' ? '⏳ ' : a.status === 'realizado' ? '✓ ' : '';
    return { summary: `${mark}${who} · ${svcs}${admin ? ' · ' + a.pro_name : ''}`,
      description: [svcs, 'Con ' + a.pro_name, sena, a.team_notes ? 'Nota: ' + a.team_notes : '', '', 'Se actualiza solo desde el panel de Éveil.'].filter((x, i) => x || i === 4).join('\n'),
      start: { dateTime: iso(a.date, a.start_min), timeZone: TZ }, end: { dateTime: iso(endDate, a.start_min + end), timeZone: TZ },
      colorId: proColor(a.pro_id), reminders: { useDefault: false, overrides: [] }, transparency: 'opaque',
      extendedProperties: { private: { eveil: String(a.id) } } };
  }
  // Un color por profesional (colores de Google Calendar 1–11); se eligen en Configuración → Google Calendar
  const DEF = ['3', '2', '6', '7', '4', '9', '10', '5', '1', '11'];
  function proColor(proId) {
    const set = (E.settings().gcal_colors || {})[proId]; if (set) return String(set);
    const ids = db.all('SELECT id FROM professionals ORDER BY id').map(r => r.id); const i = ids.indexOf(proId);
    return DEF[(i < 0 ? 0 : i) % DEF.length];
  }
  const hashOf = ev => crypto.createHash('sha1').update(JSON.stringify(ev)).digest('hex');

  let busy = false;
  async function syncAll() {
    if (busy || !ready()) return; busy = true;
    try {
      for (const row of db.all(`SELECT * FROM user_gcal WHERE status='ok'`)) {
        const user = E.getUser(row.user_id); if (!user || !user.active) continue;
        try {
          const cal = await ensureCalendar(row), admin = user.role === 'admin' || E.userAgendas(user).length > 1;
          const have = new Map(db.all('SELECT appointment_id, event_id, hash FROM user_gcal_events WHERE user_id=?', [row.user_id]).map(r => [r.appointment_id, r]));
          const want = wanted(user); let n = 0;
          for (const a of want) {
            const ev = eventFor(a, admin), h = hashOf(ev), cur = have.get(a.id); have.delete(a.id);
            if (cur && cur.hash === h) continue;
            let id = cur?.event_id;
            if (id) { try { await api(row, 'PUT', `/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, ev); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; id = null; } }
            if (!id) id = (await api(row, 'POST', `/calendars/${encodeURIComponent(cal)}/events`, ev)).id;
            db.run('INSERT INTO user_gcal_events(user_id, appointment_id, event_id, hash) VALUES(?,?,?,?) ON CONFLICT(user_id, appointment_id) DO UPDATE SET event_id=excluded.event_id, hash=excluded.hash', [row.user_id, a.id, id, h]);
            if (++n >= 60) break; // de a poco, para no pasarse del límite de Google
          }
          // turnos que ya no corresponden (cancelados, movidos a otra agenda, viejos)
          const now = E.now();
          for (const [apptId, cur] of have) {
            const a = db.get('SELECT start_min FROM appointments WHERE id=?', [apptId]);
            if (a && a.start_min < now - 2 * 1440) { db.run('DELETE FROM user_gcal_events WHERE user_id=? AND appointment_id=?', [row.user_id, apptId]); continue; } // pasado: queda en el calendario como historial
            await api(row, 'DELETE', `/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(cur.event_id)}`);
            db.run('DELETE FROM user_gcal_events WHERE user_id=? AND appointment_id=?', [row.user_id, apptId]);
          }
          db.run('UPDATE user_gcal SET synced_at=?, error=NULL WHERE user_id=?', [Date.now(), row.user_id]);
        } catch (e) {
          if (e.code === 'invalid_grant') { db.run(`UPDATE user_gcal SET status='error', error=? WHERE user_id=?`, ['Google cortó el permiso. Volvé a tocar "Conectar".', row.user_id]); tokens.delete(row.user_id); }
          else db.run('UPDATE user_gcal SET error=? WHERE user_id=?', [String(e.message).slice(0, 200), row.user_id]);
          log('[gcal usuaria ' + row.user_id + '] ' + e.message);
        }
      }
    } finally { busy = false; }
  }
  return { ready, authUrl, callback, status, disconnect, listAll, syncAll, redirect, proColor, _eventFor: eventFor, _wanted: wanted };
}
