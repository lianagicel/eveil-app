# Éveil · Turnera, web de reservas y asistente Alba

## Subirlo a un servidor (una sola vez)
1. VPS con Ubuntu 24.04 (2 GB de RAM alcanza).
2. En el DNS de eveilestudio.ar: registro **A** `turnos` → IP del servidor.
3. En la consola del servidor (como root):
```
curl -fsSL https://raw.githubusercontent.com/USUARIO/eveil-app/main/scripts/instalar-servidor.sh | bash -s -- USUARIO turnos.eveilestudio.ar
```
4. Entrar a https://turnos.eveilestudio.ar → Configuración → Usuarios → contraseña para cada una.
5. Credenciales (Mercado Pago, IA, WhatsApp, ARCA): `nano /etc/eveil.env` y `systemctl restart eveil`. Nunca van en este repositorio.

Actualizar: `cd /opt/eveil && git pull && npm ci --omit=dev && node build-demo.js && systemctl restart eveil`
Copias de seguridad: todos los días a las 4 AM en `/var/backups/eveil` (30 días).

---

# Éveil · Turnera + web de reservas + asistente Alba (v0.2)

**Qué hay:** panel del equipo igual a la turnera actual (Home, Reportes, Turnos, Clientes, Movimientos, Ventas, Configuración) + web pública de reservas (`/reservar`, `/turno/<token>`, `/c/<token>`, `/mis-turnos`) + asistente de WhatsApp.
Catálogo, agendas y horarios reales en `src/catalog.js`. Permisos por usuario en `src/access.js` (se aplican en el servidor).
Primer arranque: entrás sin contraseña (modo configuración) → Configuración → Usuarios → poné contraseña a cada usuario. Apenas una tiene contraseña, el modo configuración se apaga.


App propia de Éveil Estudio: turnera, fichas de clientas, Lia (recepcionista por WhatsApp), semáforo de mantenimiento, reseñas y Club EB. Sin Manychat ni turnera externa.

## Correr
```
npm install
npm test            # 17 pruebas: los 8 casos pedidos + concurrencia real + IA simulada
npm run build:demo  # genera public/index.html y dist/eveil-demo.html
npm start           # http://localhost:3000  (Node 22.5+)
```

## Cómo está armado
- `src/engine.js` — reglas y base SQLite. Un trigger de la base rechaza cualquier turno superpuesto (aunque Lia y recepción guarden a la vez).
- `src/lia.js` — Lia. La conversación la lleva la IA (o el agente local); precios, horarios, reservas y estados salen de funciones del servidor. Si la IA menciona un monto u horario que no salió de una función, se bloquea y se deriva a recepción.
- `src/whatsapp.js` — webhook y envío por la API oficial de Meta (firma verificada, reintentos de Meta deduplicados).
- `server.js` — panel, API, webhook y worker (cada minuto, aunque nadie tenga el panel abierto).
- Avisos idempotentes: cada aviso tiene clave única y cada mensaje queda atado a su aviso: un reintento nunca duplica.

## Activar WhatsApp real (checklist)
1. Business Manager verificado + app en developers.facebook.com con el producto WhatsApp.
2. Registrar el número del estudio en la Cloud API (ese número deja de usarse en la app WhatsApp Business del celular).
3. Crear usuario del sistema y token permanente con permisos `whatsapp_business_messaging` y `whatsapp_business_management`.
4. Subir el servidor a un hosting con HTTPS y disco persistente (la base es un archivo SQLite).
5. Webhook: URL `https://TU-DOMINIO/webhook`, verify token = `WA_VERIFY_TOKEN`, suscribir el campo `messages`.
6. Enviar a aprobación las 4 plantillas (panel → Más → WhatsApp e IA).
7. Cargar las variables de `.env.example`, `WA_ENABLED=true`, reiniciar y prender "Enviar a WhatsApp real" en el panel.

## Traer los datos de la turnera anterior
Desde el panel: Más → Importar la turnera anterior (subir los .tsv exportados), o por consola:
```
node scripts/import-legacy.js <carpeta-con-los-tsv> data/eveil.sqlite
```
El informe compara el resultado contra el reporte de rentabilidad de la turnera anterior.

## Usuarios
Al arrancar, mientras nadie tenga PIN, el panel entra en modo configuración. Lia carga su PIN y el de cada profesional en Más → Usuarios y permisos; desde ese momento hay que entrar con usuario y PIN. Las profesionales sólo ven su agenda (nombre de la clienta, sin datos de contacto) y lo que se les habilite.
