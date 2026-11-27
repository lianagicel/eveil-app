// Biblioteca inicial de Alba (para revisar y completar desde el panel). [título, etiquetas, contenido]
export const KB_SEED = [
  ['Uñas comidas (onicofagia)', 'onicofagia, me como las uñas, uñas cortas, mordidas, cutículas lastimadas',
    `Es muy común y tiene solución. La mejor opción para empezar suele ser KAPPING sobre la uña natural: una capa de gel/polygel que la endurece y la deja prolija, y como queda firme cuesta mucho más morderla. Se hace cortita y natural, y se mantiene cada 21 días mientras la uña crece.
Cuando la uña ya creció un poco, se puede pasar a ESCULPIDAS para darle largo y forma pareja.
Si hay piel abierta, sangrado o cutículas muy lastimadas, primero tiene que cicatrizar: no se trabaja sobre heridas (en ese caso derivar a una de las chicas para que lo vea).
Tip: ofrecé el primer turno y dejá agendado el mantenimiento de los 21 días, así no se corta la constancia.`],
  ['Uñas finas, quebradizas o que se pelan', 'uñas finas, debiles, se quiebran, se pelan, se rompen, fragiles',
    `La recomendación es KAPPING: refuerza la uña natural sin alargarla, la protege de los golpes y permite que crezca sana. El semipermanente solo da color, no fortalece. Mantenimiento cada 21 días. Cuidado en casa: guantes para limpiar y aceite de cutículas.`],
  ['Quiero uñas largas: esculpidas vs soft gel', 'largo, uñas largas, extension, esculpidas, soft gel, tips, forma',
    `Las dos dan largo. ESCULPIDAS se construyen a mano (polygel/softgel) a medida: más personalizables y muy resistentes. SOFT GEL son tips de gel flexibles que se adhieren a la uña: más livianas y rápidas de lograr una forma pareja. Para manos que trabajan mucho o quieren máxima duración, esculpidas; para un largo prolijo y liviano, soft gel. Ambas se mantienen cada 21 días.`],
  ['Semipermanente vs esmaltado tradicional', 'semi, semipermanente, tradicional, cuanto dura, esmaltado',
    `El SEMIPERMANENTE se seca en cabina y dura 2 a 3 semanas con brillo intacto; se retira en el estudio. El TRADICIONAL es más atemporal y económico pero dura unos días. Si buscan practicidad o tienen un viaje/evento largo, semi. En pies el semi dura todavía más (3 a 4 semanas).`],
  ['Vengo con producto de otro lugar', 'retiro, otro lugar, otra manicura, sacar, otro profesional',
    `Si viene con kapping, esculpidas o semi hecho en otro lado, hay que sumar el "Retiro de otro profesional" para sacarlo de forma segura antes del nuevo servicio. Si el producto es nuestro, es "Retiro de nuestro servicio" (o se incluye en el mantenimiento).`],
  ['Lifting de pestañas vs extensiones pelo por pelo', 'lifting, extensiones, pestañas, pelo por pelo, volumen, efecto humedo',
    `LIFTING: curva y eleva las pestañas naturales desde la raíz (con nutrición y botox, y opción con tinte). Dura 6 a 8 semanas, cero mantenimiento. Ideal para quien tiene buena pestaña y quiere mirada abierta y natural.
EXTENSIONES pelo por pelo: suman largo y densidad. Técnicas: Clásica (natural), Efecto Húmedo (glam), Volumen Light (más densidad, delicado), Volumen Medio (más impacto), Lifting Effect (curvatura elevada) y Personalizado (mezcla a medida). Necesitan retoque cada 2 a 3 semanas.`],
  ['Cejas: perfilado, laminado, Brow Ritual y Full Brows', 'cejas, laminado, perfilado, brow ritual, full brows, tinte',
    `PERFILADO: diseño y depilación con pinza según el rostro. LAMINADO: ordena y fija el pelo para que se vean más llenas y prolijas (6 a 8 semanas). BROW RITUAL: perfilado + laminado + nutrición y botox, el más pedido. FULL BROWS: todo eso + tinte, para cejas claras o con huecos. Si dudan, el Brow Ritual es el que más resultado da en una sola visita.`],
  ['Pies: qué traer y cuánto dura', 'pies, pedicura, ojotas, sandalias, belleza de pies',
    `Que traiga ojotas o sandalias abiertas para no arruinar el esmaltado. El semi en pies dura 3 a 4 semanas. Combo manos + pies sale más conveniente que por separado (ver catálogo).`],
  ['Evento, casamiento o viaje', 'evento, casamiento, novia, boda, fiesta, viaje, vacaciones, egresados',
    `Uñas: hacerlas 1 o 2 días antes. Lifting o laminado: al menos 2 o 3 días antes (las primeras 24 h no se mojan). Extensiones: 2 o 3 días antes para que se acomoden. Sugerí reservar con anticipación porque esas fechas se llenan rápido.`],
  ['Embarazo, alergias, hongos o temas de salud', 'embarazo, embarazada, alergia, hongos, onicomicosis, diabetes, anticoagulada, quimio, medicacion, infeccion',
    `No dar indicaciones médicas. Explicar con cariño que, para cuidarla, una de las chicas lo evalúa antes, y derivar a recepción. Recordar que hay que avisar alergias, embarazo, diabetes, anticoagulantes u hongos antes del turno (está en las políticas). Nunca se trabaja sobre uñas con hongos o heridas.`],
  ['Cuidados después del servicio', 'cuidados, despues, mojar, cuanto dura, mantenimiento',
    `Lifting y laminado: no mojar ni maquillar la zona 24 h; evitar vapor y sauna ese día. Semi/kapping: guantes para limpiar con productos fuertes; no usar las uñas como herramienta; aceite de cutículas. Extensiones: no frotar los ojos, peinarlas a diario, desmaquillante sin aceite, retoque cada 2 a 3 semanas.`],
];
// Indicaciones que van en el recordatorio según el servicio (se editan en cada servicio)
export const PREP_SEED = [
  [/^(pies|combos)/i, 'Traé ojotas o sandalias abiertas así no se arruina el esmaltado 👡'],
  [/^cejas/i, 'Si podés, vení con la zona de las cejas sin maquillaje.'],
  [/^pestanas.*pelo por pelo/i, 'Vení sin máscara de pestañas ni maquillaje en los ojos; si usás lentes de contacto, traé el estuche. Son unas 2 horas: ponete cómoda 😌'],
  [/^pestanas/i, 'Vení sin máscara de pestañas ni maquillaje en los ojos; si usás lentes de contacto, traé el estuche.'],
  [/^manos.*(mantenimiento|retiro|reconstruccion|french|aurora|relieve)/i, ''],
  [/^manos/i, 'Si venís con producto hecho en otro lugar, avisanos así sumamos el retiro.'],
];
