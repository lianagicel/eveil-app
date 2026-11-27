// Sincronización en tiempo real con el Google Calendar de cada profesional.
// Usa una cuenta de servicio de Google: cada chica comparte su calendario con el mail de esa cuenta
// ("Hacer cambios en eventos") y carga su mail en su ficha de profesional. Sin claves por persona.
import crypto from 'node:crypto';
import fs from 'node:fs';

const TZ = 'America/Argentina/Buenos_Aires';
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

export function gcalConfig(env = process.env) {
  let sa = null;
  try {
    const raw = env.GCAL_SERVICE_ACCOUNT_JSON || (env.GCAL_SERVICE_ACCOUNT_FILE && fs.readFileSync(env.GCAL_SERVICE_ACCOUNT_FILE, 'utf8'));
    if (raw) sa = JSON.parse(raw);
  } catch (e) { console.error('[gcal] credenciales inválidas:', e.message); }
  return { enabled: env.GCAL_ENABLED === 'true' && !!sa, email: sa?.client_email || null, sa };
}

export function createGcal(cfg, fetchImpl = globalThis.fetch) {
  let token = null, exp = 0;
  async function auth() {
    if (token && Date.now() < exp - 60_000) return token;
    const now = Math.floor(Date.now() / 1000);
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = b64u(JSON.stringify({ iss: cfg.sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
    const sig = b64u(crypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(cfg.sa.private_key));
    const r = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) });
    const j = await r.json(); if (!r.ok) throw new Error('Google auth: ' + (j.error_description || j.error));
    token = j.access_token; exp = Date.now() + (j.expires_in || 3600) * 1000; return token;
  }
  async function api(method, cal, path = '', body) {
    const r = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events${path}`,
      { method, headers: { Authorization: 'Bearer ' + await auth(), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (method === 'DELETE' && (r.status === 404 || r.status === 410)) return null; // ya no estaba
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Google Calendar ${r.status}: ${j?.error?.message || ''}`);
    return j;
  }
  const money = n => '$' + Math.round(n).toLocaleString('es-AR').replace(/,/g, '.');
  const hhmm = m => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`;
  const MARK = { pendiente_sena: '⏳ ', confirmado: '', realizado: '✓ ', ausente: '✗ ' };
  function eventFor(a) {
    const name = [a.first_name, a.last_name && a.last_name[0] + '.'].filter(Boolean).join(' ') || 'Clienta';
    const extras = a.items?.length ? ' + ' + a.items.map(i => i.name).join(' + ') : '';
    return {
      summary: `${MARK[a.status] || ''}${a.service_name}${extras} · ${name}`,
      description: [`Estado: ${{ pendiente_sena: 'pendiente de seña', confirmado: 'confirmado', realizado: 'asistió', ausente: 'no asistió' }[a.status] || a.status}`,
        a.show_money === false ? '' : `Saldo: ${money(a.balance)} (efectivo ${money(a.balance_cash)})`, a.team_notes ? `Observaciones: ${a.team_notes}` : ''].filter(Boolean).join('\n'),
      start: { dateTime: `${a.date}T${hhmm(a.start_min)}`, timeZone: TZ }, end: { dateTime: `${a.date}T${hhmm(a.end_min)}`, timeZone: TZ },
      reminders: { useDefault: true }, extendedProperties: { private: { eveilAppt: String(a.id) } },
    };
  }
  // Deja el calendario igual a la turnera: crea, actualiza, mueve de calendario o borra.
  async function syncOne(a) {
    const target = a.status === 'cancelado' ? null : a.gcal_id || null;
    if (a.gcal_event_id && a.gcal_cal_id && a.gcal_cal_id !== target) { await api('DELETE', a.gcal_cal_id, '/' + a.gcal_event_id); a.gcal_event_id = null; }
    if (!target) return { eventId: null, calId: null };
    const ev = eventFor(a);
    const r = a.gcal_event_id ? await api('PATCH', target, '/' + a.gcal_event_id, ev) : await api('POST', target, '', ev);
    return { eventId: r.id, calId: target };
  }
  return { syncOne, eventFor };
}

export async function syncPending(E, gcal, log = console.log) {
  let n = 0;
  for (const a of E.gcalPending()) {
    try { const r = await gcal.syncOne(a); E.gcalDone(a.id, r.eventId, r.calId); n++; }
    catch (e) { log('[gcal] turno ' + a.id + ': ' + e.message); } // queda marcado y se reintenta en la próxima vuelta
  }
  return n;
}
