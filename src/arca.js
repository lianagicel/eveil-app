// Factura electrónica de ARCA (ex AFIP): WSAA para autenticarse con el certificado y WSFEv1 para pedir el CAE.
// Sólo corre en el servidor. Variables de entorno:
//   ARCA_CUIT, ARCA_CERT y ARCA_KEY (el texto PEM del certificado y de la clave privada, o ARCA_CERT_PATH / ARCA_KEY_PATH),
//   ARCA_PROD=true para producción (si no, usa el ambiente de homologación/pruebas de ARCA).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const URLS = {
  homo: { wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms', wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx' },
  prod: { wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms', wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx' },
};
const pad = n => String(n).padStart(2, '0');
// Fecha con la zona de Argentina (UTC−3), como la pide ARCA
export const isoAR = ms => { const d = new Date(ms - 3 * 3600e3); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}-03:00`; };
export const ymd = d => d.replace(/-/g, '');
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unx = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, t) => { const m = new RegExp(`<(?:\\w+:)?${t}>([\\s\\S]*?)</(?:\\w+:)?${t}>`).exec(xml); return m ? m[1] : null; };
const tags = (xml, t) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${t}>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'g'))].map(m => m[1]);

export function buildTRA(service = 'wsfe', nowMs = Date.now()) {
  return `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(nowMs / 1000)}</uniqueId><generationTime>${isoAR(nowMs - 600e3)}</generationTime><expirationTime>${isoAR(nowMs + 600e3)}</expirationTime></header><service>${service}</service></loginTicketRequest>`;
}
// Importes: Factura C (monotributo) va sin IVA; Factura B discrimina IVA 21 % dentro del total
export function amounts(total, tipo) {
  const t = Math.round(total * 100) / 100;
  if (Number(tipo) === 6) { const neto = Math.round(t / 1.21 * 100) / 100, iva = Math.round((t - neto) * 100) / 100; return { total: t, neto, iva, alic: [{ id: 5, base: neto, importe: iva }] }; }
  return { total: t, neto: t, iva: 0, alic: [] };
}
const f2 = n => n.toFixed(2);
export function buildCAERequest({ token, sign, cuit, ptoVta, tipo, number, fecha, desde, hasta, total }) {
  const a = amounts(total, tipo);
  const iva = a.alic.length ? `<ar:Iva>${a.alic.map(i => `<ar:AlicIva><ar:Id>${i.id}</ar:Id><ar:BaseImp>${f2(i.base)}</ar:BaseImp><ar:Importe>${f2(i.importe)}</ar:Importe></ar:AlicIva>`).join('')}</ar:Iva>` : '';
  return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/"><soap:Body><ar:FECAESolicitar>
<ar:Auth><ar:Token>${x(token)}</ar:Token><ar:Sign>${x(sign)}</ar:Sign><ar:Cuit>${cuit}</ar:Cuit></ar:Auth>
<ar:FeCAEReq><ar:FeCabReq><ar:CantReg>1</ar:CantReg><ar:PtoVta>${ptoVta}</ar:PtoVta><ar:CbteTipo>${tipo}</ar:CbteTipo></ar:FeCabReq>
<ar:FeDetReq><ar:FECAEDetRequest><ar:Concepto>2</ar:Concepto><ar:DocTipo>99</ar:DocTipo><ar:DocNro>0</ar:DocNro><ar:CbteDesde>${number}</ar:CbteDesde><ar:CbteHasta>${number}</ar:CbteHasta>
<ar:CbteFch>${ymd(fecha)}</ar:CbteFch><ar:ImpTotal>${f2(a.total)}</ar:ImpTotal><ar:ImpTotConc>0.00</ar:ImpTotConc><ar:ImpNeto>${f2(a.neto)}</ar:ImpNeto><ar:ImpOpEx>0.00</ar:ImpOpEx><ar:ImpTrib>0.00</ar:ImpTrib><ar:ImpIVA>${f2(a.iva)}</ar:ImpIVA>
<ar:FchServDesde>${ymd(desde)}</ar:FchServDesde><ar:FchServHasta>${ymd(hasta)}</ar:FchServHasta><ar:FchVtoPago>${ymd(fecha)}</ar:FchVtoPago><ar:MonId>PES</ar:MonId><ar:MonCotiz>1</ar:MonCotiz><ar:CondicionIVAReceptorId>5</ar:CondicionIVAReceptorId>${iva}
</ar:FECAEDetRequest></ar:FeDetReq></ar:FeCAEReq></ar:FECAESolicitar></soap:Body></soap:Envelope>`;
}
export function parseCAEResponse(xml) {
  const errs = tags(xml, 'Err').map(e => `${tag(e, 'Code')}: ${unx(tag(e, 'Msg') || '')}`), obs = tags(xml, 'Obs').map(e => `${tag(e, 'Code')}: ${unx(tag(e, 'Msg') || '')}`);
  const det = tag(xml, 'FECAEDetResponse') || '';
  const res = tag(det, 'Resultado'), cae = tag(det, 'CAE'), vto = tag(det, 'CAEFchVto');
  if (res === 'A' && cae) return { ok: true, cae, cae_vto: `${vto.slice(0, 4)}-${vto.slice(4, 6)}-${vto.slice(6, 8)}`, number: Number(tag(det, 'CbteDesde')), obs };
  return { ok: false, error: [...errs, ...obs].join(' · ') || 'ARCA rechazó la factura' };
}
// Link del QR que va impreso en la factura (RG 4892)
export function qrUrl({ fecha, cuit, ptoVta, tipo, number, total, cae }) {
  const j = { ver: 1, fecha, cuit: Number(cuit), ptoVta: Number(ptoVta), tipoCmp: Number(tipo), nroCmp: number, importe: Math.round(total * 100) / 100, moneda: 'PES', ctz: 1, tipoDocRec: 99, nroDocRec: 0, tipoCodAut: 'E', codAut: Number(cae) };
  return 'https://www.afip.gob.ar/fe/qr/?p=' + Buffer.from(JSON.stringify(j)).toString('base64');
}

export function arcaConfig(env) {
  const read = (txt, p) => txt ? txt.replace(/\\n/g, '\n') : p && fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  const cert = read(env.ARCA_CERT, env.ARCA_CERT_PATH), key = read(env.ARCA_KEY, env.ARCA_KEY_PATH);
  return { cuit: String(env.ARCA_CUIT || '').replace(/\D/g, ''), cert, key, prod: env.ARCA_PROD === 'true', ready: !!(env.ARCA_CUIT && cert && key) };
}

export function createArca(cfg, { fetchImpl = fetch } = {}) {
  const U = URLS[cfg.prod ? 'prod' : 'homo']; let ta = null;
  const soap = async (url, action, body) => { const r = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: action }, body }); const t = await r.text(); if (!r.ok && !/Fault|Err/.test(t)) throw new Error('ARCA ' + r.status); return t; };
  // Firma el pedido de acceso con el certificado (openssl viene instalado en el servidor)
  const signCMS = tra => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arca-')); const w = (n, s) => { const p = path.join(dir, n); fs.writeFileSync(p, s, { mode: 0o600 }); return p; };
    try { return execFileSync('openssl', ['cms', '-sign', '-in', w('tra.xml', tra), '-signer', w('cert.pem', cfg.cert), '-inkey', w('key.pem', cfg.key), '-nodetach', '-outform', 'DER']).toString('base64'); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  async function auth() {
    if (ta && ta.exp > Date.now() + 5 * 60e3) return ta;
    const body = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov"><soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>${signCMS(buildTRA())}</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>`;
    const t = await soap(U.wsaa, '', body); const ret = tag(t, 'loginCmsReturn');
    if (!ret) throw new Error('ARCA no dio acceso: ' + unx(tag(t, 'faultstring') || 'revisá el certificado y que el servicio "wsfe" esté asociado'));
    const xml = unx(ret); ta = { token: tag(xml, 'token'), sign: tag(xml, 'sign'), exp: Date.parse(tag(xml, 'expirationTime')) }; return ta;
  }
  async function lastNumber(ptoVta, tipo) {
    const a = await auth();
    const t = await soap(U.wsfe, 'http://ar.gov.afip.dif.FEV1/FECompUltimoAutorizado', `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/"><soap:Body><ar:FECompUltimoAutorizado><ar:Auth><ar:Token>${x(a.token)}</ar:Token><ar:Sign>${x(a.sign)}</ar:Sign><ar:Cuit>${cfg.cuit}</ar:Cuit></ar:Auth><ar:PtoVta>${ptoVta}</ar:PtoVta><ar:CbteTipo>${tipo}</ar:CbteTipo></ar:FECompUltimoAutorizado></soap:Body></soap:Envelope>`);
    const n = tag(t, 'CbteNro'); if (n == null) throw new Error('ARCA: ' + (tags(t, 'Msg').map(unx).join(' · ') || 'no respondió el último número')); return Number(n);
  }
  // Emite una factura a Consumidor Final por el total de la semana (servicios del período desde–hasta)
  async function emit({ ptoVta, tipo, fecha, desde, hasta, total }) {
    if (!cfg.ready) throw new Error('Falta configurar ARCA en el servidor (ARCA_CUIT, ARCA_CERT, ARCA_KEY)');
    if (!(Number(ptoVta) > 0)) throw new Error('Falta el punto de venta habilitado para Web Services');
    const a = await auth(); const number = (await lastNumber(ptoVta, tipo)) + 1;
    const t = await soap(U.wsfe, 'http://ar.gov.afip.dif.FEV1/FECAESolicitar', buildCAERequest({ token: a.token, sign: a.sign, cuit: cfg.cuit, ptoVta, tipo, number, fecha, desde, hasta, total }));
    const r = parseCAEResponse(t); if (!r.ok) throw new Error('ARCA: ' + r.error);
    return { ...r, cbte_tipo: Number(tipo), pto_vta: Number(ptoVta), cuit: cfg.cuit, raw: { fecha, desde, hasta, total, obs: r.obs, qr: qrUrl({ fecha, cuit: cfg.cuit, ptoVta, tipo, number: r.number, total, cae: r.cae }), ambiente: cfg.prod ? 'producción' : 'homologación (prueba)' } };
  }
  return { emit, ready: cfg.ready, prod: cfg.prod };
}
