#!/usr/bin/env bash
# ==============================================================================
# 🚀 PORTAL WALTER LUIZ HECK — DEPLOY MODERNO MULTI-SUBDOMÍNIO + POSTGRESQL 16
# ==============================================================================
# Inspirado no padrão idempotente do Searchy/deploy.sh:
#  - Ubuntu 24.04 / Oracle Cloud Always Free (ARM64 & x86_64, 1 GB+ RAM)
#  - Swap 2 GB, Docker Engine, Docker Compose, PostgreSQL 16 persistente
#  - Migração automática do schema PostgreSQL (Drizzle ORM)
#  - Proxy reverso Caddy HTTPS automático com suporte a subdomínios e expansão
#    modular via /etc/caddy/sites.d/*.caddy
#  - Backup diário 3-2-1 automático (pg_dump + uploads) às 03:00
# ==============================================================================
set -Eeuo pipefail

# Cores e helpers de log
BLUE='\033[0;34m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m'

log_info() { echo -e "${BLUE}[INFO]${NC} $*"; }
log_ok()   { echo -e "${GREEN}[OK]${NC}   $*"; }
log_skip() { echo -e "${CYAN}[SKIP]${NC} $*"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_err()  { echo -e "${RED}[ERRO]${NC} $*"; }

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  log_err "Execute este script como root (ex.: sudo bash deploy.sh)."
  exit 1
fi

TARGET_USER="${SUDO_USER:-root}"

prompt_text() {
  local label="$1"
  local default_val="${2:-}"
  local reply=""
  if [ -n "$default_val" ]; then
    read -r -p "${label} [${default_val}]: " reply </dev/tty || true
    echo "${reply:-$default_val}"
  else
    read -r -p "${label}: " reply </dev/tty || true
    echo "$reply"
  fi
}

prompt_secret() {
  local label="$1"
  local reply=""
  read -r -s -p "${label}: " reply </dev/tty || true
  echo "" >/dev/tty
  echo "$reply"
}

prompt_yes_no() {
  local label="$1"
  local default_yn="${2:-S}"
  local reply=""
  local hint="[S/n]"
  [ "$default_yn" = "N" ] && hint="[s/N]"
  read -r -p "${label} ${hint}: " reply </dev/tty || true
  reply="${reply:-$default_yn}"
  case "${reply^^}" in
    S|SIM|Y|YES) return 0 ;;
    *) return 1 ;;
  esac
}

gen_hex() {
  local bytes="${1:-24}"
  openssl rand -hex "$bytes" 2>/dev/null || head -c "$bytes" /dev/urandom | od -An -tx1 | tr -d ' \n'
}

echo "===================================================================="
echo "🌐 DEPLOY COMPLETO — PORTAL MODERNO + POSTGRESQL 16 + SUBDOMÍNIOS"
echo "===================================================================="

# ==============================================================================
# 1. PACOTES BASE & SWAP 2 GB (UBUNTU 24.04 / ORACLE FREE TIER)
# ==============================================================================
echo ""
log_info "=== [1/8] Verificando pacotes base e Swap ==="
BASE_PKGS=(curl git jq ca-certificates unzip openssl)
MISSING_PKGS=()
for pkg in "${BASE_PKGS[@]}"; do
  if ! dpkg -s "$pkg" &>/dev/null; then
    MISSING_PKGS+=("$pkg")
  fi
done

if [ "${#MISSING_PKGS[@]}" -gt 0 ]; then
  log_info "Instalando pacotes faltantes: ${MISSING_PKGS[*]}..."
  apt-get update -y
  apt-get install -y "${MISSING_PKGS[@]}"
  log_ok "Pacotes base instalados."
else
  log_skip "Pacotes base já instalados (curl, git, jq, ca-certificates, unzip, openssl)."
fi

if [ "$(swapon --show | wc -l)" -gt 0 ]; then
  log_skip "Swap já está ativo ($(swapon --show --noheadings | awk '{print $3}' | head -n 1))."
elif [ -f /swapfile ]; then
  chmod 600 /swapfile
  swapon /swapfile
  log_ok "Swapfile existente reativado."
else
  log_info "Criando Swap de 2 GB (recomendado para build Docker em VMs de 1 GB RAM)..."
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  if ! grep -q "^/swapfile " /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  log_ok "Swap de 2 GB criado e ativado."
fi

# ==============================================================================
# 2. DOCKER & DOCKER COMPOSE
# ==============================================================================
echo ""
log_info "=== [2/8] Verificando Docker & Docker Compose ==="
if command -v docker &>/dev/null && docker compose version &>/dev/null; then
  log_skip "Docker e Docker Compose já instalados ($(docker --version | cut -d',' -f1))."
else
  if ! command -v docker &>/dev/null; then
    log_info "Instalando Docker Engine..."
    curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
    sh /tmp/get-docker.sh
    rm -f /tmp/get-docker.sh
  fi
  if ! docker compose version &>/dev/null; then
    apt-get update -y
    apt-get install -y docker-compose-plugin
  fi
  systemctl enable --now docker
  log_ok "Docker instalado e iniciado."
fi

if [ "$TARGET_USER" != "root" ] && ! id -nG "$TARGET_USER" | grep -qw docker; then
  usermod -aG docker "$TARGET_USER" || true
  log_ok "Usuário '$TARGET_USER' adicionado ao grupo docker."
fi

# ==============================================================================
# 3. DIRETÓRIO DO PROJETO & CÓDIGO
# ==============================================================================
echo ""
log_info "=== [3/8] Verificando pasta e código do Portal ==="
CURRENT_DIR="$(pwd)"
if [ -f "$CURRENT_DIR/package.json" ] && [ -f "$CURRENT_DIR/Dockerfile" ] && [ -f "$CURRENT_DIR/docker-compose.yml" ]; then
  SUGGESTED_DIR="$CURRENT_DIR"
else
  SUGGESTED_DIR="/opt/portal-walter-heck"
fi

INSTALL_DIR=$(prompt_text "Pasta onde o portal ficará instalado" "$SUGGESTED_DIR")
mkdir -p "$INSTALL_DIR"

if [ -f "$INSTALL_DIR/package.json" ] && [ -f "$INSTALL_DIR/Dockerfile" ] && [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
  log_ok "Código do portal já presente em $INSTALL_DIR."
  if [ -d "$INSTALL_DIR/.git" ]; then
    cd "$INSTALL_DIR"
    git config --global --add safe.directory "$INSTALL_DIR" || true
    if prompt_yes_no "Repositório Git detectado. Deseja atualizar com git pull agora?" "S"; then
      git fetch origin --tags || true
      git pull --ff-only origin main || git pull --ff-only origin master || log_warn "Pull automático falhou; mantendo arquivos locais."
    else
      log_skip "Mantendo versão atual dos arquivos em $INSTALL_DIR."
    fi
  fi
else
  log_warn "Arquivos do projeto ainda não encontrados em $INSTALL_DIR."
  REPO_URL=$(prompt_text "URL do repositório Git para clonar" "")
  if [ -z "$REPO_URL" ]; then
    log_err "Informe uma URL Git válida ou execute deploy.sh dentro da pasta do projeto."
    exit 1
  fi
  if [ -d "$INSTALL_DIR" ] && [ -z "$(ls -A "$INSTALL_DIR")" ]; then
    git clone "$REPO_URL" "$INSTALL_DIR"
  else
    TEMP_CLONE=$(mktemp -d)
    git clone "$REPO_URL" "$TEMP_CLONE"
    cp -a "$TEMP_CLONE"/. "$INSTALL_DIR"/
    rm -rf "$TEMP_CLONE"
  fi
  if [ "$TARGET_USER" != "root" ]; then
    chown -R "$TARGET_USER:$TARGET_USER" "$INSTALL_DIR" || true
  fi
fi

cd "$INSTALL_DIR"
chmod +x "$INSTALL_DIR/deploy.sh" "$INSTALL_DIR/backup.sh" "$INSTALL_DIR/add-subdomain.sh" 2>/dev/null || true

# ==============================================================================
# 4. CONFIGURAÇÃO DE DOMÍNIO, SUBDOMÍNIOS & .ENV (POSTGRESQL + SEGURANÇA)
# ==============================================================================
echo ""
log_info "=== [4/8] Configurando Domínio (DuckDNS), PostgreSQL 16 e variáveis (.env) ==="
DEFAULT_DOMAIN="walterheck.duckdns.org"
DEFAULT_VPS_IP="146.181.63.191"
PUBLIC_IP=$(curl -s --max-time 4 https://api.ipify.org || echo "$DEFAULT_VPS_IP")
ENV_FILE="$INSTALL_DIR/.env"

# Carrega valores existentes se .env já existir
EXISTING_BASE_DOMAIN=""
EXISTING_AUTH_SECRET=""
EXISTING_SQL_USER=""
EXISTING_SQL_PASS=""
EXISTING_SQL_DB=""
EXISTING_ADMIN_PASS=""
EXISTING_TRANSPARENCIA_KEY=""
EXISTING_MAPS_KEY=""

if [ -f "$ENV_FILE" ]; then
  EXISTING_BASE_DOMAIN=$(grep -E "^BASE_DOMAIN=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_AUTH_SECRET=$(grep -E "^AUTH_SECRET=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_SQL_USER=$(grep -E "^SQL_USER=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_SQL_PASS=$(grep -E "^SQL_PASSWORD=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_SQL_DB=$(grep -E "^SQL_DB_NAME=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_ADMIN_PASS=$(grep -E "^ADMIN_PASSCODE=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_TRANSPARENCIA_KEY=$(grep -E "^TRANSPARENCIA_API_KEY=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  EXISTING_MAPS_KEY=$(grep -E "^VITE_GOOGLE_MAPS_API_KEY=" "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
fi

USE_HTTPS_DOMAIN=false
FULL_DOMAIN=""
SUBDOMAINS_LIST="palestras obras jornal participar"

if prompt_yes_no "Deseja configurar domínio com HTTPS automático (Caddy + DuckDNS)?" "S"; then
  USE_HTTPS_DOMAIN=true
  FULL_DOMAIN=$(prompt_text "Domínio principal" "${EXISTING_BASE_DOMAIN:-$DEFAULT_DOMAIN}")
  if [ -z "$FULL_DOMAIN" ]; then
    USE_HTTPS_DOMAIN=false
  fi
fi

if [ "$USE_HTTPS_DOMAIN" = true ]; then
  TARGET_APP_URL="https://${FULL_DOMAIN}"
  APP_BIND_HOST="127.0.0.1"
else
  TARGET_APP_URL="http://${PUBLIC_IP:-$DEFAULT_VPS_IP}:3000"
  APP_BIND_HOST="0.0.0.0"
fi

WRITE_ENV=true
if [ -f "$ENV_FILE" ]; then
  log_ok "Arquivo .env existente encontrado."
  if ! prompt_yes_no "Deseja reconfigurar o arquivo .env agora?" "N"; then
    WRITE_ENV=false
    log_skip "Mantendo arquivo .env atual."
  fi
fi

if [ "$WRITE_ENV" = true ]; then
  FINAL_SQL_USER="${EXISTING_SQL_USER:-portal_app}"
  FINAL_SQL_DB="${EXISTING_SQL_DB:-portal_walter_heck}"
  FINAL_SQL_PASS="${EXISTING_SQL_PASS:-$(gen_hex 20)}"
  FINAL_AUTH_SECRET="${EXISTING_AUTH_SECRET:-$(gen_hex 32)}"

  CUSTOM_ADMIN_PASS=$(prompt_secret "Senha mestre opcional ADMIN_PASSCODE (Enter para manter ou configurar depois no painel web)")
  FINAL_ADMIN_PASS="${CUSTOM_ADMIN_PASS:-$EXISTING_ADMIN_PASS}"

  CUSTOM_TRANSP_KEY=$(prompt_secret "Chave opcional API Portal da Transparência (Enter para pular/manter)")
  FINAL_TRANSP_KEY="${CUSTOM_TRANSP_KEY:-$EXISTING_TRANSPARENCIA_KEY}"

  CUSTOM_MAPS_KEY=$(prompt_secret "Chave opcional Google Maps VITE_GOOGLE_MAPS_API_KEY (Enter para pular/manter)")
  FINAL_MAPS_KEY="${CUSTOM_MAPS_KEY:-$EXISTING_MAPS_KEY}"

  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=3000
APP_BIND_HOST=${APP_BIND_HOST}
APP_URL=${TARGET_APP_URL}
BASE_DOMAIN=${FULL_DOMAIN:-$DEFAULT_DOMAIN}

# PostgreSQL 16 (Docker Compose interno — mesmo contrato SQL_* do Cloud SQL)
SQL_HOST=postgres
SQL_PORT=5432
SQL_USER=${FINAL_SQL_USER}
SQL_PASSWORD=${FINAL_SQL_PASS}
SQL_DB_NAME=${FINAL_SQL_DB}
SQL_ADMIN_USER=${FINAL_SQL_USER}
SQL_ADMIN_PASSWORD=${FINAL_SQL_PASS}

# Segurança, Sessões & Integrações
AUTH_SECRET=${FINAL_AUTH_SECRET}
ADMIN_PASSCODE=${FINAL_ADMIN_PASS}
TRANSPARENCIA_API_KEY=${FINAL_TRANSP_KEY}
VITE_GOOGLE_MAPS_API_KEY=${FINAL_MAPS_KEY}
EOF

  chmod 600 "$ENV_FILE"
  log_ok "Arquivo .env salvo com permissão 600 e credenciais PostgreSQL geradas."
fi

# ==============================================================================
# 5. FIREWALL DO UBUNTU 24.04 (PORTAS 22, 80, 443 + 3000 OPCIONAL)
# ==============================================================================
echo ""
log_info "=== [5/8] Verificando Firewall local (Ubuntu 24.04) ==="
OPEN_PORT_3000=false
if [ "$USE_HTTPS_DOMAIN" = false ] || prompt_yes_no "Abrir também porta 3000 para teste direto por IP?" "N"; then
  OPEN_PORT_3000=true
fi

PORTS_NEEDED=(22 80 443)
if [ "$OPEN_PORT_3000" = true ]; then
  PORTS_NEEDED+=(3000)
fi

if command -v ufw &>/dev/null && ufw status | grep -q "Status: active"; then
  for p in "${PORTS_NEEDED[@]}"; do
    if ufw status | grep -qE "\b${p}/tcp\b.*ALLOW"; then
      log_skip "Porta ${p}/tcp já liberada no UFW."
    else
      ufw allow "${p}/tcp" >/dev/null
      log_ok "Porta ${p}/tcp liberada no UFW."
    fi
  done
elif command -v iptables &>/dev/null; then
  ADDED_IPTABLES=false
  for p in "${PORTS_NEEDED[@]}"; do
    if iptables -C INPUT -p tcp -m state --state NEW -m tcp --dport "$p" -j ACCEPT 2>/dev/null \
       || iptables -C INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null; then
      log_skip "Porta ${p}/tcp já liberada no iptables."
    else
      iptables -I INPUT 1 -p tcp -m state --state NEW -m tcp --dport "$p" -j ACCEPT
      ADDED_IPTABLES=true
      log_ok "Porta ${p}/tcp inserida no iptables."
    fi
  done
  if [ "$ADDED_IPTABLES" = true ]; then
    if ! command -v netfilter-persistent &>/dev/null; then
      DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent >/dev/null 2>&1 || true
    fi
    if command -v netfilter-persistent &>/dev/null; then
      netfilter-persistent save >/dev/null 2>&1 || true
      log_ok "Regras iptables persistidas."
    fi
  fi
fi

# ==============================================================================
# 6. PERSISTÊNCIA, POSTGRESQL 16, BUILD & SUBIDA DOS CONTAINERS
# ==============================================================================
echo ""
log_info "=== [6/8] Preparando pastas persistentes, PostgreSQL 16 e aplicação ==="
mkdir -p "$INSTALL_DIR/data/postgres" "$INSTALL_DIR/uploads" "$INSTALL_DIR/backups"
chown -R 1000:1000 "$INSTALL_DIR/uploads"

RUNNING_CID=$(docker compose ps --status running -q portal-app 2>/dev/null || true)
DO_REBUILD=true
if [ -n "$RUNNING_CID" ]; then
  log_ok "Container portal-app já está em execução."
  if ! prompt_yes_no "Deseja reconstruir e reiniciar o container para aplicar código/.env?" "S"; then
    DO_REBUILD=false
    log_skip "Mantendo containers atuais em execução."
  fi
fi

if [ "$DO_REBUILD" = true ]; then
  log_info "Subindo PostgreSQL 16 e construindo portal-app..."
  docker compose up -d --build --remove-orphans
fi

log_info "Aguardando PostgreSQL 16 ficar pronto e aplicando schema Drizzle..."
for i in $(seq 1 20); do
  if docker compose exec -T postgres pg_isready >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

# Aplica o schema PostgreSQL dentro da rede Docker interna (sem precisar expor porta 5432)
docker compose exec -T portal-app npx --no-install drizzle-kit push --config=src/db/drizzle.config.ts --force \
  && log_ok "Schema PostgreSQL sincronizado via Drizzle!" \
  || log_warn "Aviso: drizzle-kit push retornou alerta (verifique docker compose logs portal-app)."

log_info "Aguardando /api/v1/health responder na porta 3000..."
HTTP_STATUS="000"
for i in $(seq 1 25); do
  HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/v1/health || echo "000")
  if [ "$HTTP_STATUS" = "200" ]; then
    break
  fi
  sleep 2
done

if [ "$HTTP_STATUS" = "200" ]; then
  log_ok "Portal respondendo HTTP 200 localmente!"
else
  log_err "Portal não respondeu HTTP 200 (status: $HTTP_STATUS). Últimos logs:"
  docker compose logs --tail=35 || true
  exit 1
fi

# ==============================================================================
# 7. CADDY HTTPS MULTI-SUBDOMÍNIO + DUCKDNS OPCIONAL + EXPANSÃO MODULAR
# ==============================================================================
echo ""
log_info "=== [7/8] Configurando Caddy HTTPS Multi-Subdomínio ==="
CADDY_STATUS="SKIP"

if [ "$USE_HTTPS_DOMAIN" = true ] && [ -n "$FULL_DOMAIN" ]; then
  if ! command -v caddy &>/dev/null; then
    log_info "Instalando Caddy Server..."
    apt-get update -y
    apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
    apt-get update -y
    apt-get install -y caddy
    log_ok "Caddy instalado."
  fi

  # Verificação DNS + atualização opcional DuckDNS caso o domínio seja *.duckdns.org
  RESOLVED_IP=$(getent ahostsv4 "${FULL_DOMAIN}" 2>/dev/null | awk '{print $1}' | head -n 1 || true)
  TARGET_VPS_IP="${PUBLIC_IP:-$DEFAULT_VPS_IP}"
  if [ -n "$RESOLVED_IP" ]; then
    if [ "$RESOLVED_IP" = "$TARGET_VPS_IP" ] || [ "$RESOLVED_IP" = "$DEFAULT_VPS_IP" ]; then
      log_ok "DNS confirmado: ${FULL_DOMAIN} -> ${RESOLVED_IP} (pronto para emissão SSL)."
    else
      log_warn "DNS atual de ${FULL_DOMAIN} aponta para ${RESOLVED_IP}, mas este servidor responde como ${TARGET_VPS_IP}."
    fi
  else
    log_warn "Não foi possível resolver ${FULL_DOMAIN} via DNS local; verifique o DuckDNS."
  fi

  if [[ "$FULL_DOMAIN" == *.duckdns.org ]]; then
    DUCK_TOKEN=$(prompt_secret "Token do DuckDNS para sincronizar ${FULL_DOMAIN} -> ${TARGET_VPS_IP} (Enter para pular se já apontado)")
    if [ -n "$DUCK_TOKEN" ]; then
      STRIPPED="${FULL_DOMAIN%.duckdns.org}"
      DUCK_SUB="${STRIPPED##*.}"
      DUCK_RESP=$(curl -s "https://www.duckdns.org/update?domains=${DUCK_SUB}&token=${DUCK_TOKEN}&ip=${TARGET_VPS_IP}")
      if [ "$DUCK_RESP" = "OK" ]; then
        log_ok "DuckDNS (${DUCK_SUB}.duckdns.org -> ${TARGET_VPS_IP}) atualizado!"
      else
        log_warn "DuckDNS retornou '${DUCK_RESP}'. Confira token/domínio."
      fi
    fi
  fi

  ENABLE_SUBDOMAINS=false
  if prompt_yes_no "Ativar subdomínios integrados (palestras, obras, jornal, participar.${FULL_DOMAIN})?" "S"; then
    ENABLE_SUBDOMAINS=true
  fi

  mkdir -p /etc/caddy/sites.d
  CADDYFILE_PATH="/etc/caddy/Caddyfile"

  {
    echo "# Gerado automaticamente por deploy.sh — Portal Walter Luiz Heck"
    echo "(portal_headers) {"
    echo "	encode zstd gzip"
    echo "	header {"
    echo "		X-Content-Type-Options nosniff"
    echo "		Referrer-Policy strict-origin-when-cross-origin"
    echo "		-Server"
    echo "	}"
    echo "}"
    echo ""
    echo "${FULL_DOMAIN} {"
    echo "	import portal_headers"
    echo "	reverse_proxy 127.0.0.1:3000"
    echo "}"
    if [ "$ENABLE_SUBDOMAINS" = true ]; then
      for sub in $SUBDOMAINS_LIST; do
        echo ""
        echo "${sub}.${FULL_DOMAIN} {"
        echo "	import portal_headers"
        echo "	reverse_proxy 127.0.0.1:3000"
        echo "}"
      done
    fi
    echo ""
    echo "# Expansão modular: novos subdomínios e outros aplicativos em /etc/caddy/sites.d/*.caddy"
    echo "import /etc/caddy/sites.d/*.caddy"
  } > "$CADDYFILE_PATH"

  caddy fmt --overwrite "$CADDYFILE_PATH" >/dev/null
  caddy validate --config "$CADDYFILE_PATH"
  systemctl enable caddy
  systemctl restart caddy
  sleep 2

  if systemctl is-active --quiet caddy; then
    log_ok "Caddy ativo com HTTPS automático para https://${FULL_DOMAIN}!"
    CADDY_STATUS="CONFIGURADO"
  else
    log_err "Caddy falhou ao iniciar. Veja: journalctl -u caddy -n 30"
    exit 1
  fi
else
  log_skip "Domínio/HTTPS pulado pelo usuário."
fi

# ==============================================================================
# 8. BACKUP DIÁRIO AUTOMÁTICO (CRON 03:00 — pg_dump + uploads)
# ==============================================================================
echo ""
log_info "=== [8/8] Verificando agendamento de backup diário ==="
BACKUP_SCRIPT="$INSTALL_DIR/backup.sh"
CRON_STATUS="SKIP"
if [ -f "$BACKUP_SCRIPT" ]; then
  if crontab -l 2>/dev/null | grep -q "$BACKUP_SCRIPT"; then
    log_skip "Backup diário já agendado no crontab."
    CRON_STATUS="EXISTIA"
  else
    if prompt_yes_no "Deseja agendar backup diário automático às 03:00 (PostgreSQL + fotos, retenção 7 dias)?" "S"; then
      (crontab -l 2>/dev/null || true; echo "0 3 * * * $BACKUP_SCRIPT >> /var/log/portal-backup.log 2>&1") | crontab -
      log_ok "Backup agendado no cron para 03:00."
      CRON_STATUS="AGENDADO"
    else
      log_skip "Agendamento automático não adicionado."
    fi
  fi
fi

# ==============================================================================
# RESUMO FINAL
# ==============================================================================
echo ""
echo "===================================================================="
echo "🎉 DEPLOY CONCLUÍDO COM POSTGRESQL 16 & ARQUITETURA MULTI-SUBDOMÍNIO"
echo "===================================================================="
echo "📂 Pasta da aplicação : $INSTALL_DIR"
echo "🐘 Banco PostgreSQL   : container portal-postgres (volume ./data/postgres)"
echo "🖼️  Uploads de mídia   : $INSTALL_DIR/uploads"
echo "🔒 Proxy HTTPS Caddy  : $CADDY_STATUS (/etc/caddy/sites.d/ pronto p/ expansão)"
echo "🗓️  Backup automático  : $CRON_STATUS"
if [ "$USE_HTTPS_DOMAIN" = true ] && [ -n "$FULL_DOMAIN" ]; then
  echo "🌐 Portal Principal   : https://${FULL_DOMAIN} (IP esperado: ${PUBLIC_IP:-$DEFAULT_VPS_IP})"
  if [ "${ENABLE_SUBDOMAINS:-false}" = true ]; then
    echo "🧩 Subdomínios ativos :"
    for sub in $SUBDOMAINS_LIST; do
      echo "   - https://${sub}.${FULL_DOMAIN}"
    done
  fi
  echo "➕ Novo subdomínio    : sudo bash $INSTALL_DIR/add-subdomain.sh <sub.${FULL_DOMAIN}> <127.0.0.1:PORTA>"
  echo "⚠️  Verifique no firewall da nuvem (Oracle VCN / Security Group) se"
  echo "   TCP 80 e 443 estão liberados em 0.0.0.0/0 para emissão SSL Let's Encrypt."
else
  echo "🌐 Portal Principal   : http://${PUBLIC_IP:-$DEFAULT_VPS_IP}:3000"
fi
echo "===================================================================="
