#!/usr/bin/env bash
# ==============================================================================
# 🌐 EXPANSÃO DE SUBDOMÍNIOS — CADDY HTTPS ZERO-DOWNTIME
# ==============================================================================
# Uso:
#   sudo bash add-subdomain.sh eventos.walterheck.duckdns.org 127.0.0.1:3000
#   sudo bash add-subdomain.sh app2.walterheck.duckdns.org 127.0.0.1:4001
# ==============================================================================
set -Eeuo pipefail

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  echo "[ERRO] Execute como root: sudo bash add-subdomain.sh <subdominio> <destino>"
  exit 1
fi

DOMAIN="${1:-}"
UPSTREAM="${2:-127.0.0.1:3000}"

if [ -z "$DOMAIN" ]; then
  echo "Uso: sudo bash add-subdomain.sh <sub.walterheck.duckdns.org> [127.0.0.1:PORTA]"
  exit 1
fi

if [[ ! "$DOMAIN" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]; then
  echo "[ERRO] Domínio inválido: $DOMAIN"
  exit 1
fi

if [[ ! "$UPSTREAM" =~ ^[a-zA-Z0-9._-]+:[0-9]{2,5}$ ]]; then
  echo "[ERRO] Destino inválido (use host:porta, ex.: 127.0.0.1:3000): $UPSTREAM"
  exit 1
fi

SITES_DIR="/etc/caddy/sites.d"
TARGET_FILE="${SITES_DIR}/${DOMAIN}.caddy"

mkdir -p "$SITES_DIR"

cat > "$TARGET_FILE" <<EOF
${DOMAIN} {
	import portal_headers
	reverse_proxy ${UPSTREAM}
}
EOF

caddy fmt --overwrite "$TARGET_FILE" >/dev/null
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy

echo "[OK] Subdomínio https://${DOMAIN} -> ${UPSTREAM} ativado com SSL automático!"
