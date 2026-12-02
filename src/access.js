// Permisos por usuario (como en la turnera actual): checkbox por permiso + agendas visibles.
// Se aplican acá, del lado del servidor: no alcanza con esconder botones en la pantalla.
import { ALL_PERMS, ROLE_PRESETS, PERMS } from './catalog.js';
export { PERMS, ROLE_PRESETS };

const DENY = 'No tenés permiso para esto. Pedíselo a Liana o a Mariano.';
const deny = () => { const e = new Error(DENY); e.code = 403; throw e; };
const CONTACT = new Set(['phone', 'email', 'dni', 'birthdate', 'telefono', 'contacto', 'wa_profile', 'legacy_extra', 'to_addr']);
const MONEY = new Set(['price', 'list_total', 'cash_total', 'paid', 'balance', 'balance_cash', 'deposit_amount', 'tips', 'proyectado', 'cobrado', 'amount', 'total', 'facturado', 'pendiente']);
function strip(x, keys) {
  if (Array.isArray(x)) return x.map(v => strip(v, keys));
  if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) if (!keys.has(k)) o[k] = strip(v, keys); return o; }
  return x;
}

// método → permiso necesario. null = cualquiera con sesión. 'admin' = sólo administradores.
// any: alcanza con uno de la lista. scope: cómo se controla que sea de sus agendas.
const R = (perm, scope = null) => ({ perm, scope });
const RULES = {
  me: R(null), clock: R(null), listServices: R(null), listCategories: R(null), listAccounts: R(null), publicInfo: R(null), permCatalog: R(null), settings: R(null),
  listPros: R(null, 'filterPros'), getPro: R(null, 'pro0'), comboOf: R(null), prosFor: R(null, 'filterPros'), freeTimes: R(null, 'proObj'), freeDays: R(null, 'proObj'), checkRepeat: R(null, 'proObj'),
  dayView: R(['menu.turnos', 'menu.semana'], 'pro0'), agenda: R(['menu.turnos', 'menu.semana'], 'filterAppts'), agendaRange: R(['menu.turnos', 'menu.semana'], 'filterAppts'),
  latestBookings: R(['menu.tablero', 'menu.turnos'], 'latest'), waitingDeposits: R(['menu.tablero', 'menu.turnos'], 'latest'), apptFull: R(['menu.turnos', 'menu.semana'], 'appt0'), getAppt: R(['menu.turnos', 'menu.semana'], 'appt0'),
  bookMulti: R('tur.editar', 'proObj'), bookRepeat: R('tur.editar', 'proObj'), editAppt: R('tur.editar', 'apptObj'), cancelAppt: R('tur.borrar', 'apptObj'), restoreAppt: R('tur.borrar', 'apptObj'),
  setStatus: R(['tur.editar', 'tur.falta'], 'appt0'), addItemPrice: R('tur.editar', 'apptItem'), removeItem: R('tur.editar', 'item0'), setApptNotes: R('tur.editar', 'appt0'),
  manualReminder: R('tur.recordatorio_wa', 'appt0'), deletedAppts: R('tur.ver_eliminados', 'filterAppts'),
  addCobro: R('cob.crear', 'apptPay'), deletePayment: R('cob.borrar', 'pay'), pendingReceipts: R('cob.ver', 'filterAppts'), acceptReceipt: R('cob.crear', 'apptObj'), rejectReceipt: R('cob.crear', 'apptObj'), getFile: R('cob.ver', 'file0'),
  searchClients: R(['tur.editar', 'menu.clientes']), createClient: R(['tur.editar', 'menu.clientes']), listClients: R('menu.clientes'), getClient: R('menu.clientes'), updateClient: R('menu.clientes'),
  birthdays: R('menu.clientes'), lastRegistered: R('menu.clientes'), recontactList: R('menu.recontacto'), leads: R('menu.recontacto'), recontact: R('menu.recontacto'), setClientCycle: R('menu.clientes'),
  maintenanceBoard: R('menu.clientes'), clubStatus: R('menu.clientes'), redeem: R('menu.clientes'), listRewards: R(null),
  listShifts: R('menu.agendas', 'pro0'), addShifts: R('menu.agendas', 'proObjId'), updateShift: R('menu.agendas', 'shift'), deleteShift: R('menu.agendas', 'shift0'), deleteShiftRange: R('menu.agendas', 'proObjId'),
  addException: R('menu.agendas', 'proObjId'), deleteException: R('menu.agendas', 'exc0'), savePro: R('menu.agendas', 'saveProScope'),
  saveService: R('ajustes.general'), bulkPrice: R('ajustes.general'), renameCategory: R('ajustes.general'), saveCategory: R('ajustes.general'), deleteCategory: R('ajustes.general'),
  reportTurnos: R('menu.reportes'), attendanceYear: R('menu.reportes'), reportCaja: R(['menu.reportes', 'menu.caja']), reportVentas: R(['menu.reportes', 'art.ver']),
  cashState: R('menu.caja'), autoCash: R('menu.caja'), openCash: R('menu.caja'), closeCash: R('menu.caja'), cashManual: R('menu.caja'), cashHistory: R('menu.caja'), movements: R('menu.caja'),
  listExpenses: R('gas.ver'), saveExpense: R(['gas.crear', 'gas.modificar']), deleteExpense: R('gas.eliminar'), listExpenseCats: R(['gas.ver', 'gas.crear']), saveExpenseCat: R('gas.rubros'),
  listProducts: R(['art.ver', 'art.crear']), saveProductFull: R('art.modificar'), bulkProductPrice: R('art.modificar'), createOrder: R('art.crear'), payOrder: R('art.modificar'), deleteOrder: R('art.eliminar'), listOrders: R('art.ver'), getOrder: R('art.ver'),
  saveMessage: R(['ajustes.msg_auto', 'ajustes.msg_manual']), restoreMessage: R(['ajustes.msg_auto', 'ajustes.msg_manual']), previewMsg: R(['ajustes.msg_auto', 'ajustes.msg_manual']),
  saveAccount: R('ajustes.cuentas'), listUsers: R('ajustes.usuarios'), listEmails: R('ajustes.msg_auto'),
  inbox: R('menu.whatsapp'), messages: R('menu.whatsapp'), getConv: R('menu.whatsapp'), staffSend: R('menu.whatsapp'), resumeConv: R('menu.whatsapp'), handoff: R('menu.whatsapp'), convForClient: R('menu.whatsapp'),
  runJobs: R(null), dayWindows: R(null, 'pro0'),
  listNotes: R('menu.clientes'), deleteNote: R('menu.clientes'), addNote: R(['menu.clientes', 'tur.editar'], 'noteScope'),
  listFollowups: R(['menu.clientes', 'menu.whatsapp']), addFollowup: R(['menu.clientes', 'menu.whatsapp']), updateFollowup: R(['menu.clientes', 'menu.whatsapp']), cancelFollowup: R(['menu.clientes', 'menu.whatsapp']),
  listSupplies: R(['insumos.usar', 'insumos.admin']), supplyMoves: R(['insumos.usar', 'insumos.admin']), supplyMove: R(['insumos.usar', 'insumos.admin']), saveSupply: R('insumos.admin'), lowSupplies: R(['insumos.usar', 'insumos.admin']),
  searchKb: R('menu.whatsapp'), listKb: R('menu.whatsapp'), saveKb: R('menu.whatsapp'), deleteKb: R('menu.whatsapp'),
  bankChecks: R('cob.crear'), bankChecked: R('cob.crear', 'apptObj'),
  listGiftcards: R(['art.ver', 'art.crear']), activateGift: R('art.crear'), voidGift: R('art.eliminar'), checkGift: R(['cob.crear', 'art.ver']), redeemGift: R('cob.crear', 'apptPay'),
  listBroadcasts: R('menu.whatsapp'), saveBroadcast: R('menu.whatsapp'), previewBroadcast: R('menu.whatsapp'), scheduleBroadcast: R('menu.whatsapp'), cancelBroadcast: R('menu.whatsapp'), audiences: R('menu.whatsapp'), bestSendTimes: R('menu.whatsapp'),
  payoutPreview: R('adm.liquidaciones'), payoutsDue: R('adm.liquidaciones'), payPro: R('adm.liquidaciones'), undoPayout: R('adm.liquidaciones'), listPayouts: R('adm.liquidaciones'),
  addAdvance: R('adm.liquidaciones'), deleteAdvance: R('adm.liquidaciones'), setPayoutDay: R('adm.liquidaciones'), myPayout: R('adm.mi_liquidacion', 'myPro'), adminAlerts: R(['adm.liquidaciones', 'adm.facturacion']),
  supplyYields: R('adm.costos'), saveSupplyCost: R('adm.costos'), serviceSupplies: R('adm.costos'), saveServiceSupplies: R('adm.costos'), serviceCosts: R('adm.costos'),
  listFixedCosts: R('adm.tablero'), saveFixedCost: R('adm.tablero'), monthBoard: R('adm.tablero'), invoiceWeeks: R('adm.facturacion'), invoiceDraft: R('adm.facturacion'), listInvoices: R('adm.facturacion'),
  savePrefs: R(['tur.editar', 'menu.clientes'], 'prefScope'), addResultPhoto: R(['tur.editar', 'menu.clientes'], 'appt0Obj'), resultPhotos: R(['menu.clientes']), deleteResultPhoto: R('menu.clientes'),
  proDelay: R('tur.editar', 'apptObj'), photoData: R(['tur.editar', 'menu.clientes'], 'photoScope'), lateToday: R(['menu.turnos', 'menu.semana'], 'filterAppts'), tomorrowReminders: R('tur.recordatorio_wa', 'filterAppts'),
  careTexts: R('ajustes.general'), saveCare: R('ajustes.general'), saveDoorImage: R('ajustes.general'), lastVisit: R('menu.clientes'), clientPrefs: R('menu.clientes'),
  reviewsPending: R('menu.whatsapp'), reviewDecide: R('menu.whatsapp'),
  listComplaints: R('menu.whatsapp'), resolveComplaint: R('menu.whatsapp'), listStaffAlerts: R('menu.whatsapp'),
  suggestFollowups: R(['menu.clientes', 'menu.whatsapp']), draftFollowup: R(['menu.clientes', 'menu.whatsapp']), followupPurposes: R(null),
};
// Sólo administradores (además de todo lo anterior)
const ADMIN = new Set(['saveSettings', 'listJobs', 'retryJob', 'saveReward', 'saveUser', 'status', 'importLegacy', 'simInbound', 'runScenarios', 'report', 'yearChart', 'salesReport', 'dailyCash',
  'listCategories', 'addItem', 'checkout', 'registerDeposit', 'book', 'moveAppt', 'findSlots', 'offerSlots', 'upsertClientByPhone', 'reportTurnos', 'cashState', 'proPerms']);
export const ALLOWED = new Set([...Object.keys(RULES), ...ADMIN]);

export function userInfo(E, user) {
  if (!user) return null;
  const perms = E.userPerms(user), agendas = E.userAgendas(user);
  return { id: user.id, name: user.name, role: user.role, pro_id: user.pro_id, login: user.login, perms, agendas,
    no_contact: user.role !== 'admin' && perms.includes('cli.sin_contacto'), hide_money: user.role !== 'admin' && perms.includes('tur.precio_oculto') };
}

export function callAs(E, user, method, args = []) {
  if (method === 'me') return userInfo(E, user);
  if (!ALLOWED.has(method) || typeof E[method] !== 'function') throw new Error('Método no permitido: ' + method);
  const admin = !user || user.role === 'admin';
  if (admin) return E[method](...args);
  const rule = RULES[method]; if (!rule) deny();
  const perms = new Set(E.userPerms(user)), ag = new Set(E.userAgendas(user));
  if (rule.perm && !(Array.isArray(rule.perm) ? rule.perm.some(p => perms.has(p)) : perms.has(rule.perm))) deny();
  if (method === 'setStatus' && !perms.has('tur.editar') && args[1] !== 'ausente') deny();
  if (method === 'supplyMove' && ['ingreso', 'ajuste'].includes(args[0]?.kind) && !perms.has('insumos.admin')) deny();
  const okPro = id => { if (!ag.has(Number(id))) deny(); };
  const okAppt = id => { const a = E.db.get('SELECT pro_id FROM appointments WHERE id=?', [id]); if (!a) throw new Error('No existe el turno'); okPro(a.pro_id); };
  const a0 = args[0];
  switch (rule.scope) {
    case 'pro0': okPro(a0); break;
    case 'proObj': okPro(a0?.proId); break;
    case 'proObjId': okPro(a0?.pro_id); break;
    case 'appt0': okAppt(a0); break;
    case 'apptObj': okAppt(a0?.id); break;
    case 'apptPay': okAppt(a0?.appointment_id); break;
    case 'apptItem': okAppt(a0?.apptId); break;
    case 'item0': { const i = E.db.get('SELECT appointment_id FROM appointment_items WHERE id=?', [a0]); if (!i) deny(); okAppt(i.appointment_id); break; }
    case 'pay': { const p = E.db.get('SELECT appointment_id FROM payments WHERE id=?', [a0?.id]); if (!p || !p.appointment_id) deny(); okAppt(p.appointment_id); break; }
    case 'file0': { const f = E.db.get('SELECT appointment_id FROM files WHERE id=?', [a0]); if (!f || !f.appointment_id) deny(); okAppt(f.appointment_id); break; }
    case 'shift': case 'shift0': { const s = E.db.get('SELECT pro_id FROM pro_shifts WHERE id=?', [rule.scope === 'shift' ? a0?.id : a0]); if (!s) deny(); okPro(s.pro_id); break; }
    case 'exc0': { const x = E.db.get('SELECT pro_id FROM pro_exceptions WHERE id=?', [a0]); if (!x) deny(); okPro(x.pro_id); break; }
    case 'saveProScope': { if (!a0?.id) deny(); okPro(a0.id); // puede editar su agenda, no sus servicios ni su comisión
      const cur = E.getPro(a0.id); args = [{ ...a0, services: cur.services, commission_pct: perms.has('srv.comisiones') ? a0.commission_pct : cur.commission_pct, name: cur.name, active: cur.active }]; break; }
    case 'noteScope': if (!perms.has('menu.clientes')) { const a = a0?.appointmentId && E.db.get('SELECT pro_id, client_id FROM appointments WHERE id=?', [a0.appointmentId]); if (!a || a.client_id !== Number(a0.clientId)) deny(); okPro(a.pro_id); } break;
    case 'appt0Obj': okAppt(a0?.appointmentId); break;
    case 'prefScope': if (!perms.has('menu.clientes')) { if (!a0?.appointmentId) deny(); okAppt(a0.appointmentId); args = [{ ...a0, clientId: null }]; } break;
    case 'photoScope': if (!perms.has('menu.clientes')) { const r = E.db.get('SELECT client_id FROM result_photos WHERE file_id=?', [a0]); if (!r) deny();
      if (!E.db.all('SELECT pro_id FROM appointments WHERE client_id=?', [r.client_id]).some(x => ag.has(x.pro_id))) deny(); } break;
    case 'myPro': if (!user.pro_id) deny(); args = [user.pro_id]; break;
    case 'latest': args = [{ ...(a0 || {}), proIds: [...ag] }]; break;
  }
  let out = E[method](...args);
  if (rule.scope === 'filterAppts' && Array.isArray(out)) out = out.filter(a => ag.has(a.pro_id));
  if (rule.scope === 'filterPros' && Array.isArray(out)) out = out.filter(p => ag.has(p.id));
  if (method === 'settings') { const S = out; out = { studio_name: S.studio_name, assistant_name: S.assistant_name, estados: S.estados, cash_discount: S.cash_discount, deposit_percent: S.deposit_percent, sim_now: S.sim_now, novedad: S.novedad, messages: perms.has('tur.recordatorio_wa') ? { recordatorio_manual: S.messages.recordatorio_manual } : {} }; }
  if (method === 'runJobs') return [];
  const info = userInfo(E, user);
  if (info.no_contact) out = strip(out, CONTACT);
  if (info.hide_money) out = strip(out, MONEY);
  return out;
}
export { ALL_PERMS };
