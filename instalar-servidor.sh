#!/usr/bin/env bash
# Instala la app de Éveil en un servidor Ubuntu 22/24 recién creado (VPS).
# Uso (en la consola del servidor, como root):
#   curl -fsSL https://raw.githubusercontent.com/USUARIO/eveil-app/main/instalar-servidor.sh | bash -s -- USUARIO turnos.eveilestudio.ar
# Deja: Node 22, la app corriendo sola (se reinicia si se cae o se reinicia el servidor),
# HTTPS automático con Caddy, y una copia de seguridad diaria de la base (se guardan 30 días).
set -euo pipefail
GH_USER="${1:?Falta el usuario de GitHub}"; DOMAIN="${2:?Falta el dominio, ej. turnos.eveilestudio.ar}"
APP=/opt/eveil; DATA=/var/lib/eveil

echo "==> Paquetes del sistema"
apt-get update -y && apt-get install -y curl git sqlite3 debian-keyring debian-archive-keyring apt-transport-https ca-certificates gnupg ufw
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "==> La app"
id eveil >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin eveil
if [ -d "$APP/.git" ]; then git -C "$APP" pull --ff-only; else git clone "https://github.com/$GH_USER/eveil-app.git" "$APP"; fi
cd "$APP" && npm ci --omit=dev && node build-demo.js >/dev/null
mkdir -p "$DATA" /var/backups/eveil && chown -R eveil:eveil "$APP" "$DATA"

# Variables (credenciales): se cargan acá, nunca en el código ni en el chat
if [ ! -f /etc/eveil.env ]; then
  cat > /etc/eveil.env <<EOF
PORT=3000
DB_PATH=$DATA/eveil.sqlite
PUBLIC_URL=https://$DOMAIN
# Mercado Pago (Tus integraciones → credenciales de producción)
MP_ACCESS_TOKEN=
MP_WEBHOOK_SECRET=
# Asistente con IA
AI_API_KEY=
# WhatsApp (se completa cuando conectemos Meta)
WA_ENABLED=false
WA_TOKEN=
WA_PHONE_NUMBER_ID=
WA_APP_SECRET=
WA_VERIFY_TOKEN=
# Mails (Resend)
EMAIL_API_KEY=
EMAIL_FROM=
# ARCA (factura electrónica)
ARCA_CUIT=
ARCA_CERT_PATH=/etc/eveil-arca/cert.pem
ARCA_KEY_PATH=/etc/eveil-arca/key.pem
ARCA_PROD=false
EOF
  chmod 600 /etc/eveil.env
fi

cat > /etc/systemd/system/eveil.service <<EOF
[Unit]
Description=Eveil turnera
After=network.target
[Service]
User=eveil
WorkingDirectory=$APP
EnvironmentFile=/etc/eveil.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF

cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
EOF

# Copia de seguridad diaria a las 4 AM (30 días)
cat > /etc/cron.d/eveil-backup <<EOF
0 4 * * * root sqlite3 $DATA/eveil.sqlite ".backup '/var/backups/eveil/eveil-\$(date +\%F).sqlite'" && find /var/backups/eveil -name '*.sqlite' -mtime +30 -delete
EOF

# el acceso remoto (SSH) puede estar en otro puerto (en DonWeb suele ser 5770): se deja abierto el que use el servidor
SSH_PORTS=$( (sshd -T 2>/dev/null | awk '/^port /{print $2}'; ss -tlnp 2>/dev/null | awk '/sshd/{split($4,a,":"); print a[length(a)]}') | sort -u)
for p in ${SSH_PORTS:-22}; do ufw allow "$p"/tcp >/dev/null; done
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null
systemctl daemon-reload && systemctl enable --now eveil && systemctl restart caddy
sleep 3; curl -fsS http://127.0.0.1:3000/health && echo
echo "==> Listo. Entrá a https://$DOMAIN (puede tardar 1-2 minutos el certificado HTTPS)."
echo "    Primer ingreso sin contraseña: Configuración → Usuarios → poné contraseña a cada una."
echo "    Credenciales: nano /etc/eveil.env y después: systemctl restart eveil"
echo "    Actualizar la app: cd $APP && git pull && npm ci --omit=dev && node build-demo.js && systemctl restart eveil"
