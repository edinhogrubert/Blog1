#!/usr/bin/env bash
# ==============================================================================
# 🚀 PORTAL WALTER LUIZ HECK — DEPLOY 100% AUTOMATIZADO (ZERO PERGUNTAS)
# ==============================================================================
# Domínio padrão : https://walterheck.duckdns.org (IP: 146.181.63.191)
# Subdomínios    : palestras, obras, jornal, participar (.walterheck.duckdns.org)
# Repositório    : https://github.com/edinhogrubert/Blog1.git
# Pasta padrão   : /opt/portal-walter-heck
# Stack          : Ubuntu 24.04 · Swap 2GB · Docker · PostgreSQL 16 · Drizzle
#                  Caddy HTTPS automático · Expansão /etc/caddy/sites.d · Backup 03h
#
# Execução direta na VM (sem nenhuma pergunta):
#   curl -fsSL https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh | sudo bash
#
# Opcional (passar chaves já no comando se desejar):
#   VITE_GOOGLE_MAPS_API_KEY="SUA_CHAVE" curl -fsSL https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh | sudo -E bash
# ==============================================================================
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive

# ==============================================================================
# CONFIGURAÇÕES PADRÃO RECOMENDADAS (podem ser sobrescritas por variáveis de env)
# ==============================================================================
INSTALL_DIR="${INSTALL_DIR:-/opt/portal-walter-heck}"
REPO_URL="${REPO_URL:-https://github.com/edinhogrubert/Blog1.git}"
FULL_DOMAIN="${FULL_DOMAIN:-walterheck.duckdns.org}"
EXPECTED_VPS_IP="${EXPECTED_VPS_IP:-146.181.63.191}"
SUBDOMAINS_LIST="${SUBDOMAINS_LIST:-palestras obras jornal participar}"
APP_PORT="${PORT:-3000}"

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
  log_err "Execute este script como root (ex.: curl -fsSL ... | sudo bash)."
  exit 1
fi

TARGET_USER="${SUDO_USER:-root}"

gen_hex() {
  local bytes="${1:-24}"
  openssl rand -hex "$bytes" 2>/dev/null || head -c "$bytes" /dev/urandom | od -An -tx1 | tr -d ' \n'
}

read_env_val() {
  local file="$1"
  local key="$2"
  if [ -f "$file" ]; then
    grep -E "^${key}=" "$file" | tail -n 1 | cut -d'=' -f2- | tr -d '"' || true
  fi
}

echo "===================================================================="
echo "🚀 DEPLOY AUTOMÁTICO — PORTAL WALTER LUIZ HECK"
echo "   Domínio : https://${FULL_DOMAIN} (${EXPECTED_VPS_IP})"
echo "   Pasta   : ${INSTALL_DIR}"
echo "   Repo    : ${REPO_URL}"
echo "===================================================================="

# ==============================================================================
# 1. PACOTES BASE & SWAP 2 GB (UBUNTU 24.04 / ORACLE CLOUD FREE TIER)
# ==============================================================================
echo ""
log_info "=== [1/8] Verificando pacotes base e Swap 2 GB ==="
BASE_PKGS=(curl git jq ca-certificates unzip openssl cron)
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
  log_skip "Pacotes base já instalados."
fi

if [ "$(swapon --show | wc -l)" -gt 0 ]; then
  log_skip "Swap já ativo ($(swapon --show --noheadings | awk '{print $3}' | head -n 1))."
elif [ -f /swapfile ]; then
  chmod 600 /swapfile
  swapon /swapfile
  log_ok "Swapfile existente reativado."
else
  log_info "Criando Swap de 2 GB..."
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048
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
# 3. CLONE / ATUALIZAÇÃO AUTOMÁTICA EM /opt/portal-walter-heck
# ==============================================================================
echo ""
log_info "=== [3/8] Sincronizando código em ${INSTALL_DIR} ==="
mkdir -p "$INSTALL_DIR"
git config --global --add safe.directory "$INSTALL_DIR" || true

if [ -d "$INSTALL_DIR/.git" ]; then
  cd "$INSTALL_DIR"
  log_info "Atualizando repositório existente (git pull)..."
  git fetch origin --tags || true
  git pull --ff-only origin main || git pull --ff-only origin master || log_warn "Pull automático falhou; mantendo versão local."
  log_ok "Código atualizado em $INSTALL_DIR."
elif [ -f "$INSTALL_DIR/package.json" ] && [ -f "$INSTALL_DIR/Dockerfile" ] && [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
  log_skip "Arquivos locais já presentes em $INSTALL_DIR."
else
  log_info "Clonando ${REPO_URL} em ${INSTALL_DIR}..."
  if [ -z "$(ls -A "$INSTALL_DIR" 2>/dev/null || true)" ]; then
    git clone "$REPO_URL" "$INSTALL_DIR"
  else
    TEMP_CLONE=$(mktemp -d)
    git clone "$REPO_URL" "$TEMP_CLONE"
    cp -a "$TEMP_CLONE"/. "$INSTALL_DIR"/
    rm -rf "$TEMP_CLONE"
  fi
  log_ok "Repositório clonado em $INSTALL_DIR."
fi

if [ "$TARGET_USER" != "root" ]; then
  chown -R "$TARGET_USER:$TARGET_USER" "$INSTALL_DIR" || true
fi

cd "$INSTALL_DIR"
chmod +x "$INSTALL_DIR/deploy.sh" "$INSTALL_DIR/backup.sh" "$INSTALL_DIR/add-subdomain.sh" 2>/dev/null || true

# ==============================================================================
# 4. ARQUIVO .ENV AUTOMÁTICO (CREDENCIAIS FORTES PRESERVADAS ENTRE DEPLOYS)
# ==============================================================================
echo ""
log_info "=== [4/8] Configurando .env (PostgreSQL 16 + ${FULL_DOMAIN}) ==="
PUBLIC_IP=$(curl -s --max-time 4 https://api.ipify.org || echo "$EXPECTED_VPS_IP")
ENV_FILE="$INSTALL_DIR/.env"

EXISTING_SQL_USER=$(read_env_val "$ENV_FILE" "SQL_USER")
EXISTING_SQL_PASS=$(read_env_val "$ENV_FILE" "SQL_PASSWORD")
EXISTING_SQL_DB=$(read_env_val "$ENV_FILE" "SQL_DB_NAME")
EXISTING_AUTH_SECRET=$(read_env_val "$ENV_FILE" "AUTH_SECRET")
EXISTING_ADMIN_PASS=$(read_env_val "$ENV_FILE" "ADMIN_PASSCODE")
EXISTING_TRANSP_KEY=$(read_env_val "$ENV_FILE" "TRANSPARENCIA_API_KEY")
EXISTING_MAPS_KEY=$(read_env_val "$ENV_FILE" "VITE_GOOGLE_MAPS_API_KEY")

FINAL_SQL_USER="${SQL_USER:-${EXISTING_SQL_USER:-portal_app}}"
FINAL_SQL_DB="${SQL_DB_NAME:-${EXISTING_SQL_DB:-portal_walter_heck}}"
FINAL_SQL_PASS="${SQL_PASSWORD:-${EXISTING_SQL_PASS:-$(gen_hex 20)}}"
FINAL_AUTH_SECRET="${AUTH_SECRET:-${EXISTING_AUTH_SECRET:-$(gen_hex 32)}}"
FINAL_ADMIN_PASS="${ADMIN_PASSCODE:-${EXISTING_ADMIN_PASS:-}}"
FINAL_TRANSP_KEY="${TRANSPARENCIA_API_KEY:-${EXISTING_TRANSP_KEY:-}}"
FINAL_MAPS_KEY="${VITE_GOOGLE_MAPS_API_KEY:-${EXISTING_MAPS_KEY:-}}"

cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=${APP_PORT}
APP_BIND_HOST=127.0.0.1
APP_URL=https://${FULL_DOMAIN}
BASE_DOMAIN=${FULL_DOMAIN}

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
log_ok "Arquivo .env pronto em ${ENV_FILE} (permissão 600, senhas preservadas)."

# ==============================================================================
# 5. FIREWALL AUTOMÁTICO (PORTAS 22, 80 E 443)
# ==============================================================================
echo ""
log_info "=== [5/8] Configurando Firewall local (TCP 22, 80, 443) ==="
PORTS_NEEDED=(22 80 443)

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
      log_ok "Porta ${p}/tcp liberada no iptables."
    fi
  done
  if [ "$ADDED_IPTABLES" = true ]; then
    if ! command -v netfilter-persistent &>/dev/null; then
      apt-get install -y iptables-persistent >/dev/null 2>&1 || true
    fi
    if command -v netfilter-persistent &>/dev/null; then
      netfilter-persistent save >/dev/null 2>&1 || true
      log_ok "Regras iptables salvas."
    fi
  fi
fi

# ==============================================================================
# 6. PERSISTÊNCIA, POSTGRESQL 16, BUILD DOCKER & SCHEMA DRIZZLE
# ==============================================================================
echo ""
log_info "=== [6/8] Subindo PostgreSQL 16 e construindo portal-app ==="
mkdir -p "$INSTALL_DIR/data/postgres" "$INSTALL_DIR/uploads" "$INSTALL_DIR/backups"
chown -R 1000:1000 "$INSTALL_DIR/uploads"

docker compose up -d --build --remove-orphans

log_info "Aguardando PostgreSQL 16 iniciar..."
for i in $(seq 1 25); do
  if docker compose exec -T postgres pg_isready -U "$FINAL_SQL_USER" -d "$FINAL_SQL_DB" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

log_info "Sincronizando tabelas no PostgreSQL via Drizzle..."
docker compose exec -T portal-app npx --no-install drizzle-kit push --config=src/db/drizzle.config.ts --force \
  && log_ok "Schema PostgreSQL sincronizado!" \
  || log_warn "drizzle-kit push retornou aviso (verifique: docker compose logs portal-app)."

log_info "Validando /api/v1/health em http://127.0.0.1:${APP_PORT}..."
HTTP_STATUS="000"
for i in $(seq 1 25); do
  HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${APP_PORT}/api/v1/health" || echo "000")
  if [ "$HTTP_STATUS" = "200" ]; then
    break
  fi
  sleep 2
done

if [ "$HTTP_STATUS" = "200" ]; then
  log_ok "Portal respondendo HTTP 200!"
else
  log_err "Portal não respondeu HTTP 200 (status: $HTTP_STATUS). Últimos logs:"
  docker compose logs --tail=40 || true
  exit 1
fi

# ==============================================================================
# 7. CADDY HTTPS MULTI-SUBDOMÍNIO + VALIDAÇÃO DNS DUCKDNS
# ==============================================================================
echo ""
log_info "=== [7/8] Configurando Caddy HTTPS para ${FULL_DOMAIN} + subdomínios ==="
if ! command -v caddy &>/dev/null; then
  log_info "Instalando Caddy Server..."
  apt-get update -y
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
  log_ok "Caddy instalado."
else
  log_skip "Caddy já instalado."
fi

# Atualiza DuckDNS automaticamente somente se DUCKDNS_TOKEN for fornecido via env
if [[ "$FULL_DOMAIN" == *.duckdns.org ]] && [ -n "${DUCKDNS_TOKEN:-}" ]; then
  STRIPPED="${FULL_DOMAIN%.duckdns.org}"
  DUCK_SUB="${STRIPPED##*.}"
  DUCK_RESP=$(curl -s "https://www.duckdns.org/update?domains=${DUCK_SUB}&token=${DUCKDNS_TOKEN}&ip=${PUBLIC_IP}")
  log_info "DuckDNS update (${DUCK_SUB}.duckdns.org -> ${PUBLIC_IP}): ${DUCK_RESP}"
fi

RESOLVED_IP=$(getent ahostsv4 "${FULL_DOMAIN}" 2>/dev/null | awk '{print $1}' | head -n 1 || true)
if [ -n "$RESOLVED_IP" ]; then
  if [ "$RESOLVED_IP" = "$PUBLIC_IP" ] || [ "$RESOLVED_IP" = "$EXPECTED_VPS_IP" ]; then
    log_ok "DNS OK: ${FULL_DOMAIN} -> ${RESOLVED_IP}"
  else
    log_warn "DNS atual de ${FULL_DOMAIN} aponta para ${RESOLVED_IP} (IP detectado da VM: ${PUBLIC_IP})."
  fi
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
  echo "	reverse_proxy 127.0.0.1:${APP_PORT}"
  echo "}"
  for sub in $SUBDOMAINS_LIST; do
    echo ""
    echo "${sub}.${FULL_DOMAIN} {"
    echo "	import portal_headers"
    echo "	reverse_proxy 127.0.0.1:${APP_PORT}"
    echo "}"
  done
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
  log_ok "Caddy ativo com HTTPS automático!"
else
  log_err "Caddy falhou ao iniciar. Veja: journalctl -u caddy -n 30"
  exit 1
fi

# ==============================================================================
# 8. BACKUP DIÁRIO AUTOMÁTICO (CRON 03:00 — pg_dump + uploads, retenção 7 dias)
# ==============================================================================
echo ""
log_info "=== [8/8] Agendando backup diário automático (03:00) ==="
BACKUP_SCRIPT="$INSTALL_DIR/backup.sh"
if [ -f "$BACKUP_SCRIPT" ]; then
  if crontab -l 2>/dev/null | grep -q "$BACKUP_SCRIPT"; then
    log_skip "Backup diário já está agendado no cron."
  else
    (crontab -l 2>/dev/null || true; echo "0 3 * * * $BACKUP_SCRIPT >> /var/log/portal-backup.log 2>&1") | crontab -
    log_ok "Backup diário agendado às 03:00 em /opt/portal-walter-heck/backups."
  fi
fi

# ==============================================================================
# RESUMO FINAL
# ==============================================================================
echo ""
echo "===================================================================="
echo "🎉 DEPLOY 100% CONCLUÍDO — PORTAL WALTER LUIZ HECK"
echo "===================================================================="
echo "📂 Pasta instalada   : ${INSTALL_DIR}"
echo "🌐 Portal Principal  : https://${FULL_DOMAIN}"
for sub in $SUBDOMAINS_LIST; do
  echo "🧩 Subdomínio        : https://${sub}.${FULL_DOMAIN}"
done
echo "🐘 PostgreSQL 16     : container portal-postgres (dados em ${INSTALL_DIR}/data/postgres)"
echo "🖼️  Uploads           : ${INSTALL_DIR}/uploads"
echo "💾 Backups (03:00)   : ${INSTALL_DIR}/backups (log: /var/log/portal-backup.log)"
echo "⚙️  Variáveis (.env)  : ${ENV_FILE}"
echo "➕ Novo subdomínio   : sudo bash ${INSTALL_DIR}/add-subdomain.sh <nome>.${FULL_DOMAIN} 127.0.0.1:<porta>"
echo "🔄 Atualizar futuro  : curl -fsSL https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh | sudo bash"
echo "--------------------------------------------------------------------"
echo "⚠️  Lembrete Oracle Cloud / Firewall externo:"
echo "   Mantenha TCP 80 e 443 abertos (0.0.0.0/0) na VCN para o SSL automático."
echo "===================================================================="
