// Catálogo, agendas y horarios reales de Éveil Estudio (tomados de la turnera actual, nov 2026).
// category, name, price, minutes, description, cycle [ciclo, amarillo, aviso] (semáforo de mantenimiento), nail_art_level
export const CATEGORIES = [
  ['cejas', 'Cejas'], ['pestanas', 'Pestañas'], ['manos', 'Manos'], ['pies', 'Pies'], ['combos', 'Combos', 'manos'], ['cosmetologia', 'Cosmetología'],
];
const C21 = [21, 15, 20], C42 = [42, 35, 40], CXP = [21, 15, 20], CPF = [21, 15, 18], CPI = [28, 21, 25];
export const CATALOG_SERVICES = [
  ['cejas', 'Brow Ritual (Perfilado + Laminado + Nutrición & Botox)', 49000, 60, 'Incluye: laminado para un acabado natural y duradero, diseño personalizado, perfilado con pinza, botox y nutrición.', C42],
  ['cejas', 'Full Brows (Perfilado + Laminado + Tinte + Nutrición & Botox)', 55000, 80, 'Incluye: ordenado y laminado para un acabado natural y duradero, diseño personalizado, perfilado con pinza, tinte, botox y nutrición.', C42],
  ['cejas', 'Laminado de cejas con botox & nutrición', 36000, 30, 'Incluye: ordenado de cejas, laminado para un acabado natural y duradero, botox y nutrición.', C42],
  ['cejas', 'Laminado de cejas con tinte, botox & nutrición', 42000, 60, 'Incluye: ordenado de cejas, laminado para un acabado natural y duradero, botox y nutrición.', C42],
  ['cejas', 'Perfilado de cejas', 24000, 30, 'Incluye: diseño personalizado, perfilado con pinza, hidratación final.', CPF],
  ['cejas', 'Perfilado de cejas con tinte', 32000, 50, 'Incluye: diseño personalizado, perfilado con pinza, tinte, hidratación final.', CPF],
  ['cejas', 'Tinte de cejas', 11000, 20, '', null],
  ['pestanas', 'Lifting de pestañas + Nutrición & Botox', 39000, 60, 'Elevamos y curvamos tus pestañas naturales para realzar la mirada. Incluye tratamiento nutritivo para un acabado suave y brillante.', C42],
  ['pestanas', 'Lifting de pestañas + Tinte + Nutrición & Botox', 42000, 80, 'Elevamos y curvamos tus pestañas naturales. Sumamos nutrición y tinte para darles un aspecto más oscuro y definido.', C42],
  ['pestanas', 'Tinte de pestañas', 8000, 20, '', null],
  ['pestanas', 'Técnica clásica - Pestañas pelo por pelo', 55000, 120, 'Elegancia natural y definición sutil. Ideal si buscás un look sofisticado y delicado, aumentando el volumen sin perder naturalidad.', CXP],
  ['pestanas', 'Efecto Húmedo - Pestañas pelo por pelo', 53000, 120, 'Brillo y profundidad que realzan tu mirada. Perfectas para un look más llamativo, con un acabado húmedo y glam.', CXP],
  ['pestanas', 'Volumen Light - Pestañas pelo por pelo', 45000, 120, 'Mayor densidad sin perder ligereza. Para quienes quieren una mirada más intensa pero delicada.', CXP],
  ['pestanas', 'Volumen Medio - Pestañas pelo por pelo', 48000, 120, 'Impacto y elegancia. Aumenta significativamente el volumen para un efecto sofisticado y definido que resalta tus ojos.', CXP],
  ['pestanas', 'Lifting Effect - Pestañas pelo por pelo', 53000, 120, 'Curvatura perfecta y efecto elevador. Da la sensación de pestañas naturalmente largas y con un arco ideal.', CXP],
  ['pestanas', 'Personalizado - Pestañas pelo por pelo', 55000, 120, 'Diseñado especialmente para vos. Mezcla de técnicas, volúmenes y largos adaptados a tus preferencias y forma de ojos.', CXP],
  ['manos', 'Belleza de manos', 27000, 35, 'Un ritual de cuidado para manos prolijas y saludables. Incluye: limpieza, preparación de cutículas, limado, hidratación de manos y cutículas. (Calcio a elección).', null],
  ['manos', 'Belleza de manos con esmaltado tradicional', 30000, 45, 'Preparación completa de la uña con esmaltado tradicional para un acabado prolijo, delicado y atemporal. Incluye: limpieza, preparación de cutículas, limado, esmaltado tradicional, hidratación de cutículas.', null],
  ['manos', 'Esmaltado semipermanente', 36000, 60, 'Un servicio ideal para lucir manos impecables por más tiempo. Incluye: limpieza, preparación de cutículas, limado, nivelación, hidratación de manos y cutículas.', C21],
  ['manos', 'Kapping con esmaltado semipermanente', 46000, 75, 'Incluye: preparación y limpieza de uñas, técnica de kapping (gel-polygel), color liso a elección, brillo y sellado profesional, hidratación y exfoliación de manos y cutículas.', C21],
  ['manos', 'Esculpidas con esmaltado semipermanente', 58000, 120, 'Incluye: preparación y limpieza de uñas, esculpido (polygel-softgel), color liso a elección, brillo y sellado profesional, exfoliación e hidratación de manos y cutículas.', C21],
  ['manos', 'Soft Gel con esmaltado semipermanente', 52000, 120, 'Extensión de la uña natural con tips de gel, ideal para lograr mayor largo y una estructura uniforme.', C21],
  ['manos', 'Mantenimiento de semipermanente', 36000, 90, 'Eliminación segura del producto, limado suave y pulido. Preparación y limpieza de uñas, nivelación (a elección), técnica semipermanente de larga duración, color liso (a elección), brillo y sellado profesional. Hidratación y exfoliación de manos y cutículas.', C21],
  ['manos', 'Mantenimiento de kapping', 46000, 105, 'Eliminación segura del producto, limado suave y pulido. Preparación y limpieza de uñas, técnica de kapping (gel-polygel), color liso a elección, brillo y sellado profesional e hidratación de manos y cutículas.', C21],
  ['manos', 'Mantenimiento de esculpidas', 58000, 120, 'Eliminación segura del producto, limado suave y pulido. Preparación y limpieza de uñas, esculpido (polygel-softgel), color liso a elección, brillo y sellado profesional e hidratación y exfoliación de manos y cutículas.', C21],
  ['manos', 'Retiro de otro profesional', 17000, 30, 'Incluye: eliminación segura del producto, limado suave y pulido, hidratación de manos y cutículas.', null],
  ['manos', 'Retiro de nuestro servicio', 14000, 30, 'Incluye: eliminación segura del producto, limado suave y pulido, hidratación de manos y cutículas.', null],
  ['manos', 'Reconstrucción de una uña', 4000, 10, 'Reconstrucción de una uña rota para recuperar largo y estructura.', null],
  ['manos', 'French', 5000, 15, 'Diseño French clásico en todas las uñas.', null, 1],
  ['manos', 'Efecto aurora/polvo', 5000, 10, 'Polvo efecto aurora, perlado o tornasolado aplicado sobre el esmaltado.', null, 1],
  ['manos', 'Relieves/3D', 2500, 10, 'Diseños realizados con gel en relieve. Precio por uña.', null, 3],
  ['manos', 'Esmaltado tradicional en manos y pies', 56000, 105, 'Preparación completa de las uñas con esmaltado tradicional para un acabado prolijo, delicado y atemporal. Incluye: limpieza, preparación de cutículas, limado, esmaltado tradicional, hidratación de cutículas.', null],
  ['pies', 'Belleza de pies', 31000, 30, 'Preparación de uñas y cutículas, limado e hidratación.', null],
  ['pies', 'Belleza de pies con esmaltado tradicional', 34000, 60, 'Preparación de uñas y cutículas, limado y esmaltado tradicional en el color que elijas.', null],
  ['pies', 'Belleza de pies con esmaltado semipermanente', 39000, 60, 'Preparación de uñas y cutículas, limado y esmaltado semipermanente en el color que elijas.', CPI],
  ['pies', 'Retiro de otro profesional (pies)', 17000, 30, '', null],
  ['pies', 'Retiro de nuestro servicio (pies)', 14000, 30, '', null],
  ['combos', 'Esmaltado semipermanente en manos y pies', 68000, 120, '', C21],
  ['combos', 'Esmaltado tradicional en manos y pies', 56000, 105, '', null],
  ['combos', 'Kapping en manos + semipermanente en pies', 80000, 135, '', C21], // kapping 75 min + semi pies 60 min
  ['cosmetologia', 'Limpieza Facial Profunda', 66000, 90, '', null, 0, false, true], // fuera de catálogo: sólo para turnos viejos
];

// Qué hace cada agenda (según la turnera actual)
const KAP_COMBO = 'Kapping en manos + semipermanente en pies';
export const PRO_SERVICES = {
  'Liana': s => s.name !== KAP_COMBO && s.category !== 'cosmetologia',
  'Rocío': s => (['manos', 'pies', 'combos'].includes(s.category) && s.name !== KAP_COMBO) || s.category === 'cejas', // cejas: todas (en la turnera vieja figuraban sólo los 2 laminados, "a corregir")
  'Bianca': s => ['manos', 'pies', 'combos'].includes(s.category) && s.name !== KAP_COMBO && !/^soft gel/i.test(s.name),
  'Cosmiatra': s => s.category === 'cosmetologia',
};
export const PROS = [
  { name: 'Liana', is_owner: 1, nail_art_max: 3, slot_step: 10, extra_min: 0, bio: 'Manicurista, pedicurista, lashista con más de 7 años de experiencia en el rubro. Detallista incansable y obsesiva por la perfección.' },
  { name: 'Rocío', nail_art_max: 3, nail_art_first: 1, slot_step: 10, extra_min: 0, bio: 'Nuestra especialista en Nail Art además de manejar todas las demás técnicas clásicas de manicura y pedicura. También realiza servicios de cejas. En continua formación!!' },
  { name: 'Bianca', nail_art_max: 1, slot_step: 10, extra_min: 0, bio: '' },
  { name: 'Cosmiatra', active: 0, slot_step: 15, extra_min: 0, bio: '' },
];
// Franjas por fecha: [agenda, días (0=dom), desde, hasta, hasta_fecha]
export const SHIFTS = [
  ['Liana', [1, 2, 3, 4, 5], '09:00', '13:00', '2027-12-31'], ['Liana', [1, 2, 3, 4, 5], '14:00', '19:00', '2027-12-31'],
  ['Liana', [6], '10:00', '13:00', '2027-12-31'], ['Liana', [6], '14:00', '18:00', '2027-12-31'],
  ['Rocío', [1, 2, 3], '09:00', '19:00', '2027-03-31'],
  ['Bianca', [4, 5], '09:00', '13:00', '2027-01-31'], ['Bianca', [4, 5], '14:00', '19:00', '2027-01-31'],
  ['Bianca', [6], '10:00', '13:00', '2027-01-31'], ['Bianca', [6], '14:00', '18:00', '2027-01-31'],
];
export const ACCOUNTS = [['efectivo', 'Efectivo', 1], ['mercadopago', 'Mercadopago', 2], ['transferencia', 'Banco / transferencia', 3]];
export const TERMS = `Políticas de Éveil Estudio

TURNOS & RESERVAS
• Todos los turnos se otorgan exclusivamente con reserva previa.
• Para confirmar la cita se solicita seña no reembolsable (salvo cancelación en tiempo y forma).
• El turno queda reservado únicamente una vez acreditada la seña.

SEÑAS & PAGOS
• La seña se descuenta del valor total del servicio el día de la cita.
• En caso de no asistencia o cancelación fuera de término, la seña se pierde sin excepción.
• El saldo restante del servicio se abona el día del turno.
• No se realizan devoluciones por servicios ya iniciados o realizados.

PUNTUALIDAD
• La puntualidad es parte de la experiencia de Éveil Estudio.
• Se toleran hasta 10 minutos de demora, pasado ese tiempo: el turno puede ser cancelado o reprogramado según disponibilidad, la seña se pierde, llegar tarde implica acortar el servicio sin modificar su valor.

CANCELACIONES & REPROGRAMACIONES
• Las cancelaciones o cambios deben realizarse con mínimo 48 horas de anticipación.
• Cambios solicitados fuera de ese plazo implican pérdida de la seña.
• Las reprogramaciones están sujetas a disponibilidad.

INASISTENCIA
• La inasistencia sin aviso implica: pérdida total de la seña. Para futuras reservas, Éveil Estudio podrá solicitar pago anticipado completo.

SERVICIOS
• Cada servicio cuenta con una duración específica.
• No se realizan servicios fuera de protocolo.
• No se realizan retoques gratuitos fuera de las condiciones informadas al momento del servicio.
• No se garantiza la durabilidad del servicio cuando no se siguen los cuidados indicados.

GARANTÍA & RETOQUES
• Los reclamos se reciben dentro de las 72 hs posteriores al servicio.
• Los retoques, si corresponden, se realizan únicamente dentro de ese plazo.
• No se realizan devoluciones de dinero, cada caso será evaluado para la corrección del servicio.

SALUD & SEGURIDAD
• Éveil Estudio no se responsabiliza por resultados cuando no se informa previamente: alergias, tratamientos médicos, embarazo o contraindicaciones; o cuando se omite informar al personal sobre patologías previas (ej. onicomicosis "hongos en uñas", diabetes, estar anticoagulado). Nos reservamos el derecho de no realizar un servicio si consideramos que puede comprometer la salud del cliente.

ACOMPAÑANTES
• Para mantener un ambiente ameno para todos los clientes, no se permite asistir en compañía de menores ni con un acompañante sin aviso previo.

EXPERIENCIA ÉVEIL
• Cualquier conducta inapropiada, falta de respeto o incumplimiento de nuestras políticas puede derivar en la cancelación inmediata del servicio sin reintegro de la reserva.
• La reserva de un turno implica aceptar las políticas de Éveil Estudio.`;

// Mensajes automáticos (texto de la turnera actual). channel: whatsapp | email; mode: manual | auto
export const MESSAGES = {
  recordatorio_manual: { title: 'Recordatorio manual', channel: 'whatsapp', mode: 'manual', active: true,
    text: '¡Hola, {$CLIENTE_NOMBRE}! Te recordamos tu turno {$TURNO_FECHA_DENTRO_DE}, {$TURNO_DIA}, a las {$TURNO_HORA} hs con {$AGENDA} 💛\n{$SERVICIOS}\n📍 {$TURNO_DIRECCION}\n{$TURNO_MAPA}\n{$INDICACIONES}\nAbonando en efectivo tenés {$DESCUENTO_EFECTIVO} de descuento.\nConfirmá acá que venís: {$URL_CONFIRMA_ASIST}\n¡Te esperamos!' },
  turno_reservado: { title: 'Turno confirmado', channel: 'email', mode: 'auto', active: true, subject: 'Tu turno está confirmado · {$TURNO_DIA}, {$TURNO_HORA} hs',
    text: 'Hola, {$CLIENTE_NOMBRE}.\nTu turno está confirmado. Te esperamos.\n{$SERVICIOS}\n{$TURNO_DIA} · {$TURNO_HORA} hs · con {$AGENDA}\n{$TURNO_DIRECCION}\n{$TURNO_MAPA}\nEl día anterior te mandamos un recordatorio. Si necesitás cambiar el horario, avisanos con tiempo así le damos el lugar a otra clienta.\nVer mi turno: {$URL_CONFIRMA_ASIST}' },
  turno_reprogramado: { title: 'Turno reprogramado', channel: 'email', mode: 'auto', active: true, subject: 'Cambiamos tu turno · {$TURNO_DIA}, {$TURNO_HORA} hs',
    text: 'Hola, {$CLIENTE_NOMBRE}.\nTu turno quedó en el nuevo horario.\n{$SERVICIOS}\n{$TURNO_DIA} · {$TURNO_HORA} hs · con {$AGENDA}\n{$TURNO_DIRECCION}\n{$TURNO_MAPA}\nVer mi turno: {$URL_CONFIRMA_ASIST}' },
  turno_cancelado: { title: 'Turno cancelado', channel: 'email', mode: 'auto', active: true, subject: 'Tu turno del {$TURNO_DIA} quedó cancelado',
    text: 'Hola, {$CLIENTE_NOMBRE}.\nTu turno del {$TURNO_DIA} a las {$TURNO_HORA} hs quedó cancelado.\nCuando quieras volver, reservá un nuevo horario desde la web.\nReservar un turno: {$URL_WEB}/reservar' },
  recordatorio: { title: 'Recordatorio (1 día antes)', channel: 'email', mode: 'auto', active: true, subject: 'Te esperamos {$TURNO_FECHA_DENTRO_DE} a las {$TURNO_HORA} hs',
    text: 'Hola, {$CLIENTE_NOMBRE}.\nTe esperamos {$TURNO_FECHA_DENTRO_DE}, {$TURNO_DIA}, a las {$TURNO_HORA} hs.\n{$SERVICIOS}\ncon {$AGENDA}\n{$TURNO_DIRECCION}\n{$TURNO_MAPA}\n{$INDICACIONES}\nAbonando en efectivo tenés {$DESCUENTO_EFECTIVO} de descuento.\nSi no podés venir, avisanos con tiempo así le damos el lugar a otra clienta.\nConfirmo que voy: {$URL_CONFIRMA_ASIST}' },
  notifica_admin: { title: 'Notifica administrador', channel: 'email', mode: 'auto', active: true, subject: 'Nueva reserva: {$CLIENTE_NOMBRE} · {$TURNO_FECHA} {$TURNO_HORA}',
    text: 'Nueva reserva confirmada en {$MARCA}\nClienta: {$CLIENTE_NOMBRE}\nAgenda: {$AGENDA}\nFecha: {$TURNO_FECHA} {$TURNO_HORA}\nServicios: {$SERVICIOS}' },
};
export const MSG_VARS = ['{$MARCA}', '{$SUCURSAL}', '{$CLIENTE_NOMBRE}', '{$TURNO_FECHA}', '{$TURNO_FECHA_DENTRO_DE}', '{$TURNO_DIA}', '{$TURNO_HORA}', '{$TURNO_DIRECCION}', '{$TURNO_MAPA}', '{$TURNO_ZOOM}', '{$AGENDA}', '{$SERVICIOS}', '{$URL_WEB}', '{$URL_CONFIRMA_ASIST}', '{$INDICACIONES}', '{$DESCUENTO_EFECTIVO}'];

// Estados de asistencia (título, texto del botón, color). Las claves son los estados internos.
export const ESTADOS = {
  pendiente_sena: { title: 'Pendiente', button: '', color: '#B8A88A' },
  confirmado: { title: 'Asistirá', button: 'Asistiré', color: '#6B6B3B' },
  realizado: { title: 'Asistió', button: '', color: '#3F7D4E' },
  cancelado: { title: 'No Asistirá', button: 'No Asistiré', color: '#8A8F98' },
  ausente: { title: 'No Asistió', button: '', color: '#B5473A' },
};

// Permisos (como en la turnera actual). Cada grupo → [clave, etiqueta]
export const PERMS = {
  'Ajustes': [['ajustes.general', 'Configuración general'], ['ajustes.cuentas', 'Cuentas contables'], ['ajustes.estados', 'Estados de asistencia'], ['ajustes.gcal', 'Google Calendar'],
    ['ajustes.msg_auto', 'Mensaje automático'], ['ajustes.msg_manual', 'Mensaje manual'], ['ajustes.notif_app', 'Notificaciones por app'], ['ajustes.novedad', 'Novedad'],
    ['ajustes.texto_final', 'Texto de reserva finalizada'], ['ajustes.terminos', 'Términos y condiciones'], ['ajustes.usuarios', 'Usuarios y permisos']],
  'Artículos': [['art.ver', 'Ver ventas'], ['art.crear', 'Crear ventas'], ['art.modificar', 'Modificar ventas'], ['art.eliminar', 'Eliminar ventas']],
  'Clientes': [['cli.debe_pagar', 'Modificar "debe pagar"'], ['cli.sin_contacto', 'Ficha sin datos de contacto'], ['cli.hc_crear', 'Historia clínica: crear'], ['cli.hc_listar', 'Historia clínica: listar'],
    ['cli.hc_modificar', 'Historia clínica: modificar'], ['cli.hc_eliminar', 'Historia clínica: eliminar'], ['cli.ver_deuda', 'Ver deuda']],
  'Cobranzas': [['cob.ver', 'Ver'], ['cob.crear', 'Crear'], ['cob.borrar', 'Borrar']],
  'Gastos': [['gas.rubros', 'Administrar rubros'], ['gas.crear', 'Crear'], ['gas.modificar', 'Modificar'], ['gas.eliminar', 'Eliminar'], ['gas.ver', 'Ver']],
  'Menú': [['menu.agendas', 'Agendas'], ['menu.clientes', 'Clientes'], ['menu.cupones', 'Cupones'], ['menu.pagos', 'Pagos'], ['menu.recontacto', 'Recontacto'], ['menu.reportes', 'Reportes'],
    ['menu.semana', 'Semana'], ['menu.servicios', 'Servicios'], ['menu.tablero', 'Tablero'], ['menu.turnos', 'Turnos'], ['menu.caja', 'Caja'], ['menu.whatsapp', 'WhatsApp (Alba)']],
  'Opciones': [['opc.password', 'Cambiar contraseña'], ['opc.sena', 'Configurar seña']],
  'Paquetes, gift cards y cupones': [['paq.alta', 'Alta'], ['paq.edicion', 'Edición'], ['paq.pagos', 'Pagos']],
  'Reportes': [['rep.detalle_agenda', 'Detalle por agenda']],
  'Servicios': [['srv.bloquear_fechas', 'Bloquear por fechas'], ['srv.comisiones', 'Comisiones'], ['srv.equipos', 'Equipos']],
  'Administración': [['adm.liquidaciones', 'Liquidaciones de las chicas'], ['adm.costos', 'Costos por servicio'], ['adm.tablero', 'Tablero del mes y gastos fijos'], ['adm.facturacion', 'Facturación y control de Mercado Pago'], ['adm.mi_liquidacion', 'Ver su propia liquidación']],
  'Insumos': [['insumos.usar', 'Ver insumos y marcar abiertos / terminados'], ['insumos.admin', 'Cargar insumos, ingresos y ajustes']],
  'Turno': [['tur.bloquear', 'Bloquear / desbloquear hueco'], ['tur.borrar', 'Borrar'], ['tur.editar', 'Editar'], ['tur.foto', 'Foto'], ['tur.falta', 'Marcar falta'],
    ['tur.precio_bloqueado', 'Precio bloqueado'], ['tur.precio_oculto', 'Precio oculto'], ['tur.ver_eliminados', 'Ver eliminados'], ['tur.potencia', 'Potencia'], ['tur.frecuencia', 'Frecuencia'],
    ['tur.recordatorio_wa', 'Enviar recordatorios de WhatsApp']],
};
export const ALL_PERMS = Object.values(PERMS).flat().map(p => p[0]);
export const ROLE_PRESETS = {
  admin: ALL_PERMS.filter(p => p !== 'cli.sin_contacto' && p !== 'tur.precio_oculto' && p !== 'tur.precio_bloqueado'),
  profesional: ['adm.mi_liquidacion', 'insumos.usar', 'menu.turnos', 'menu.semana', 'menu.agendas', 'menu.servicios', 'tur.editar', 'tur.borrar', 'tur.bloquear', 'tur.falta', 'tur.ver_eliminados', 'cob.ver', 'cob.crear', 'cli.ver_deuda', 'cli.sin_contacto'],
  recepcion: ['insumos.usar', 'menu.turnos', 'menu.semana', 'menu.clientes', 'menu.recontacto', 'menu.whatsapp', 'tur.editar', 'tur.borrar', 'tur.bloquear', 'tur.falta', 'tur.ver_eliminados', 'tur.recordatorio_wa',
    'cob.ver', 'cob.crear', 'cli.ver_deuda', 'art.ver', 'art.crear'],
};

// Insumos iniciales (stock en 0 para completar). [categoría, nombre, unidad, mínimo]
export const SUPPLIES = [
  ['Uñas', 'Base coat', 'frasco', 2], ['Uñas', 'Top coat', 'frasco', 2], ['Uñas', 'Base niveladora', 'frasco', 2], ['Uñas', 'Primer', 'frasco', 1], ['Uñas', 'Deshidratador', 'frasco', 1],
  ['Uñas', 'Polygel', 'pomo', 2], ['Uñas', 'Gel constructor', 'pote', 1], ['Uñas', 'Tips soft gel', 'caja', 1], ['Uñas', 'Removedor / acetona', 'botella', 2], ['Uñas', 'Aceite de cutículas', 'frasco', 1],
  ['Descartables', 'Palitos de naranjo', 'paquete', 2], ['Descartables', 'Limas', 'paquete', 2], ['Descartables', 'Pulidores', 'paquete', 2], ['Descartables', 'Algodón', 'paquete', 2], ['Descartables', 'Guantes', 'caja', 2],
  ['Pestañas', 'Pegamento de extensiones', 'frasco', 1], ['Pestañas', 'Pestañas pelo por pelo', 'bandeja', 3], ['Pestañas', 'Parches de gel', 'paquete', 1], ['Pestañas', 'Kit de lifting', 'kit', 1],
  ['Cejas', 'Kit de laminado', 'kit', 1], ['Cejas', 'Tinte de cejas', 'pomo', 1],
];
