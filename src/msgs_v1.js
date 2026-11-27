// Textos originales (para migrar sólo los que nadie editó)
export const MSGS_V1 = {
 "recordatorio_manual": {
  "subject": "",
  "text": "¡Hola *{$CLIENTE_NOMBRE}*! 👋\nTe recordamos tu turno del *{$TURNO_DIA}* a las *{$TURNO_HORA}* ⏰ con {$AGENDA}.\nServicios: *{$SERVICIOS}* ✨\n📍 *{$TURNO_DIRECCION}*\n{$TURNO_MAPA}\n{$INDICACIONES}\nAbonando en efectivo tenés {$DESCUENTO_EFECTIVO} de descuento.\nConfirmá tu asistencia acá: *{$URL_CONFIRMA_ASIST}* ✅\n¡Te esperamos! 😊"
 },
 "turno_reservado": {
  "subject": "Reservaste un turno en {$MARCA}",
  "text": "Hola {$CLIENTE_NOMBRE},\nAcabás de reservar un turno:\nEmpresa: {$MARCA}\nFecha: {$TURNO_FECHA}\nHora: {$TURNO_HORA}\nServicios: {$SERVICIOS}\nDirección: {$TURNO_DIRECCION}\nMapa: {$TURNO_MAPA}"
 },
 "turno_reprogramado": {
  "subject": "Se actualizó tu turno en {$MARCA}",
  "text": "Hola {$CLIENTE_NOMBRE},\nSe actualizó el turno. Ésta es la nueva información:\nEmpresa: {$MARCA}\nFecha: {$TURNO_FECHA}\nHora: {$TURNO_HORA}\nServicios: {$SERVICIOS}\nDirección: {$TURNO_DIRECCION}\nMapa: {$TURNO_MAPA}"
 },
 "turno_cancelado": {
  "subject": "Se canceló tu turno en {$MARCA}",
  "text": "Hola {$CLIENTE_NOMBRE},\nSe acaba de cancelar un turno:\nEmpresa: {$MARCA}\nFecha: {$TURNO_FECHA}\nHora: {$TURNO_HORA}\nDirección: {$TURNO_DIRECCION}\nMapa: {$TURNO_MAPA}"
 },
 "recordatorio": {
  "subject": "Recordatorio de tu turno en {$MARCA}",
  "text": "Hola {$CLIENTE_NOMBRE},\nTe recordamos el turno con {$MARCA} para el día {$TURNO_DIA} a las {$TURNO_HORA}.\nServicios a realizar: {$SERVICIOS}.\nLa dirección es {$TURNO_DIRECCION}.\n{$TURNO_MAPA}\n{$INDICACIONES}\nAbonando en efectivo tenés {$DESCUENTO_EFECTIVO} de descuento.\nConfirmá tu asistencia: {$URL_CONFIRMA_ASIST}\nMuchas gracias,"
 },
 "notifica_admin": {
  "subject": "Nueva reserva: {$CLIENTE_NOMBRE} · {$TURNO_FECHA} {$TURNO_HORA}",
  "text": "Nueva reserva en {$MARCA}\nClienta: {$CLIENTE_NOMBRE}\nAgenda: {$AGENDA}\nFecha: {$TURNO_FECHA} {$TURNO_HORA}\nServicios: {$SERVICIOS}"
 }
};
