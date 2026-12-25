#!/usr/bin/env bash
# ==============================================================================
# 🚀 PORTAL WALTER LUIZ HECK — ORACLE CLOUD VM DEPLOY & CHECKPOINT ORCHESTRATOR
# Versão: v2.0.0 (Plug & Play — Zero Perguntas)
# ==============================================================================
# Executa o deploy completo em 8 etapas com testes automáticos e retomada por
# checkpoint. Se qualquer etapa falhar, o script para e mantém o ponto exato
# para continuar na próxima execução.
#
# Um único comando na VM Ubuntu 24.04:
#   curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo bash
#
# Para reutilizar o mesmo deploy em outro domínio/cliente:
#   FULL_DOMAIN="outro.duckdns.org" curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo -E bash
# ==============================================================================
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive

DEPLOY_VERSION="v2.0.0"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

STATE_FILE="/var/tmp/portal_walter_heck_deploy_state"
REPO_URL="${REPO_URL:-https://github.com/edinhogrubert/Blog1.git}"
INSTALL_DIR="${INSTALL_DIR:-/opt/portal-walter-heck}"
FULL_DOMAIN="${FULL_DOMAIN:-walterheck.duckdns.org}"
EXPECTED_VPS_IP="${EXPECTED_VPS_IP:-146.181.63.191}"
APP_PORT="${PORT:-3000}"
TARGET_USER="${SUDO_USER:-${USER:-root}}"

log_info() { echo -e "${BLUE}[INFO]${NC} $*"; }
log_succ() { echo -e "${GREEN}[SUCC]${NC} $*"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_err()  { echo -e "${RED}[ERROR]${NC} $*"; }

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  log_err "Execute como root (use '| sudo bash')."
  exit 1
fi

get_current_step() {
  if [ -f "$STATE_FILE" ]; then
    cat "$STATE_FILE"
  else
    echo "0"
  fi
}

set_current_step() {
  echo "$1" > "$STATE_FILE"
}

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

ensure_iptables_before_reject() {
  local proto="$1"
  local port="$2"
  local reject_line
  local existing_line

  reject_line=$(iptables -L INPUT -n --line-numbers | awk '/REJECT|DROP/{print $1; exit}')
  existing_line=$(iptables -L INPUT -n --line-numbers | awk -v p="dpt:${port}" -v pr="${proto}" '
    ($2 == "ACCEPT") && ($0 ~ p) && ((pr == "tcp" && ($3 == "tcp" || $3 == "6")) || (pr == "udp" && ($3 == "udp" || $3 == "17"))) {print $1; exit}
  ')

  if [ -n "$existing_line" ] && { [ -z "$reject_line" ] || [ "$existing_line" -lt "$reject_line" ]; }; then
    return 1
  fi

  iptables -I INPUT 1 -p "$proto" --dport "$port" -j ACCEPT
  return 0
}

trap 'on_error $? $LINENO "$BASH_COMMAND"' ERR
on_error() {
  log_err "Falha na linha $2 (Código: $1 | Comando: $3)."
  log_err "Corrija ou reexecute o mesmo comando para retomar automaticamente da etapa salva."
  exit "$1"
}

# ==============================================================================
# ETAPA 1/8: Sistema Operacional & Swap 2 GB (Otimizado para 1 GB RAM - OCI Micro)
# ==============================================================================
step_1_system_prep() {
  log_info "=== [ETAPA 1/8] Sistema Operacional & Swap 2 GB ==="
  apt-get update -y >/dev/null
  apt-get install -y curl git jq ca-certificates unzip openssl cron >/dev/null

  if [ "$(swapon --show | wc -l)" -eq 0 ]; then
    if [ -f /swapfile ]; then
      chmod 600 /swapfile
      swapon /swapfile
      log_succ "Swapfile existente reativado."
    else
      log_info "Criando Swap de 2 GB para estabilidade em VM Micro (1 GB RAM)..."
      fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
      chmod 600 /swapfile
      mkswap /swapfile >/dev/null
      swapon /swapfile
      grep -q "^/swapfile " /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
      log_succ "Swap de 2 GB criado e ativado."
    fi
  else
    log_info "Swap já ativo ($(swapon --show --noheadings | awk '{print $3}' | head -n 1))."
  fi

  if [ "$(swapon --show | wc -l)" -gt 0 ] && command -v git >/dev/null && command -v curl >/dev/null; then
    log_succ "Teste Etapa 1 OK: Dependências e memória virtual ativos."
  else
    log_err "Teste Etapa 1 Falhou: Swap ou pacotes essenciais ausentes."
    exit 1
  fi
  set_current_step 1
}

# ==============================================================================
# ETAPA 2/8: Docker Engine & Docker Compose
# ==============================================================================
step_2_docker_install() {
  log_info "=== [ETAPA 2/8] Docker & Docker Compose ==="
  if ! command -v docker >/dev/null; then
    log_info "Instalando Docker Engine..."
    curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
    sh /tmp/get-docker.sh >/dev/null
    rm -f /tmp/get-docker.sh
  else
    log_info "Docker já instalado."
  fi

  if ! docker compose version >/dev/null 2>&1; then
    apt-get update -y >/dev/null
    apt-get install -y docker-compose-plugin >/dev/null
  else
    log_info "Docker Compose já instalado."
  fi

  systemctl enable --now docker >/dev/null 2>&1 || true
  if [ "$TARGET_USER" != "root" ]; then
    usermod -aG docker "$TARGET_USER" 2>/dev/null || true
  fi

  if docker --version >/dev/null && docker compose version >/dev/null; then
    log_succ "Teste Etapa 2 OK: $(docker --version | cut -d',' -f1) e Docker Compose operacionais."
  else
    log_err "Teste Etapa 2 Falhou: Docker não responde."
    exit 1
  fi
  set_current_step 2
}

# ==============================================================================
# ETAPA 3/8: Clone / Sincronização Oficial via Git
# ==============================================================================
step_3_git_sync() {
  log_info "=== [ETAPA 3/8] Sincronização do Código via Git (${INSTALL_DIR}) ==="
  if [ -d "$INSTALL_DIR/.git" ]; then
    log_info "Atualizando repositório existente em ${INSTALL_DIR}..."
    cd "$INSTALL_DIR"
    git config --global --add safe.directory "$INSTALL_DIR" || true
    git config core.fileMode false || true
    git remote set-url origin "$REPO_URL" || true
    git fetch origin --tags >/dev/null 2>&1 || true
    git checkout -- *.sh Dockerfile docker-compose.yml 2>/dev/null || true
    git pull --ff-only origin main >/dev/null 2>&1 \
      || git pull --ff-only origin master >/dev/null 2>&1 \
      || git reset --hard origin/main >/dev/null 2>&1 \
      || git reset --hard origin/master >/dev/null 2>&1
    log_info "Commit ativo: $(git rev-parse --short HEAD)"
  else
    if [ -d "$INSTALL_DIR" ]; then
      log_warn "Diretório ${INSTALL_DIR} existe sem Git válido. Preparando clone limpo..."
      rm -rf "$INSTALL_DIR"
    fi
    log_info "Clonando ${REPO_URL} em ${INSTALL_DIR}..."
    git clone "$REPO_URL" "$INSTALL_DIR" >/dev/null
    if [ "$TARGET_USER" != "root" ]; then
      chown -R "$TARGET_USER:$TARGET_USER" "$INSTALL_DIR" || true
    fi
    cd "$INSTALL_DIR"
  fi

  chmod +x "$INSTALL_DIR"/*.sh 2>/dev/null || true

  if [ -f "$INSTALL_DIR/package.json" ] && [ -f "$INSTALL_DIR/Dockerfile" ] && [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
    log_succ "Teste Etapa 3 OK: package.json, Dockerfile e docker-compose.yml verificados."
  else
    log_err "Teste Etapa 3 Falhou: Arquivos essenciais ausentes em ${INSTALL_DIR}."
    exit 1
  fi
  set_current_step 3
}

# ==============================================================================
# ETAPA 4/8: Firewall Local (Oracle Ubuntu 24.04 — TCP 22, 80, 443 + UDP 443)
# ==============================================================================
step_4_firewall() {
  log_info "=== [ETAPA 4/8] Liberação de Portas (22, 80, 443 TCP e 443 UDP) ==="
  if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    for rule in "22/tcp" "80/tcp" "443/tcp" "443/udp"; do
      ufw allow "$rule" >/dev/null 2>&1 || true
    done
    log_succ "Regras aplicadas no UFW."
  fi

  if command -v iptables >/dev/null; then
    IPT_CHANGED=false
    ensure_iptables_before_reject tcp 22  && IPT_CHANGED=true || true
    ensure_iptables_before_reject tcp 80  && IPT_CHANGED=true || true
    ensure_iptables_before_reject tcp 443 && IPT_CHANGED=true || true
    ensure_iptables_before_reject udp 443 && IPT_CHANGED=true || true

    if [ "$IPT_CHANGED" = true ]; then
      if ! command -v netfilter-persistent >/dev/null; then
        apt-get install -y iptables-persistent >/dev/null 2>&1 || true
      fi
      if command -v netfilter-persistent >/dev/null; then
        netfilter-persistent save >/dev/null 2>&1 || true
      fi
    fi
    log_succ "Teste Etapa 4 OK: Portas 80/443 posicionadas acima do REJECT no iptables."
  else
    log_warn "iptables/ufw não detectados; seguindo."
  fi
  set_current_step 4
}

# ==============================================================================
# ETAPA 5/8: .env Seguro, Build Sequencial (1 GB RAM) & PostgreSQL 16 + Drizzle
# ==============================================================================
step_5_docker_build() {
  log_info "=== [ETAPA 5/8] Configuração (.env), Build & PostgreSQL 16 ==="
  cd "$INSTALL_DIR"

  mkdir -p "$INSTALL_DIR/data/postgres" "$INSTALL_DIR/uploads" "$INSTALL_DIR/backups"
  chown -R 1000:1000 "$INSTALL_DIR/uploads"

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

# PostgreSQL 16 (Docker Compose interno)
SQL_HOST=postgres
SQL_PORT=5432
SQL_USER=${FINAL_SQL_USER}
SQL_PASSWORD=${FINAL_SQL_PASS}
SQL_DB_NAME=${FINAL_SQL_DB}
SQL_ADMIN_USER=${FINAL_SQL_USER}
SQL_ADMIN_PASSWORD=${FINAL_SQL_PASS}

# Segurança & Integrações
AUTH_SECRET=${FINAL_AUTH_SECRET}
ADMIN_PASSCODE=${FINAL_ADMIN_PASS}
TRANSPARENCIA_API_KEY=${FINAL_TRANSP_KEY}
VITE_GOOGLE_MAPS_API_KEY=${FINAL_MAPS_KEY}
EOF
  chmod 600 "$ENV_FILE"

  log_info "Parando containers antigos para liberar RAM antes do build..."
  docker compose down --remove-orphans || true

  log_info "Construindo imagem portal-app (otimizado para VM Micro 1 GB RAM)..."
  docker compose build portal-app

  log_info "Subindo PostgreSQL 16 e portal-app..."
  docker compose up -d --no-build

  log_info "Aguardando PostgreSQL 16 responder..."
  for i in $(seq 1 25); do
    if docker compose exec -T postgres pg_isready -U "$FINAL_SQL_USER" -d "$FINAL_SQL_DB" >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done

  docker compose exec -T portal-app npx --no-install drizzle-kit push --config=src/db/drizzle.config.ts --force >/dev/null \
    && log_succ "Schema PostgreSQL sincronizado via Drizzle." \
    || log_warn "drizzle-kit push retornou alerta (verifique docker compose logs portal-app)."

  if [ "$(docker compose ps --status running -q | wc -l)" -ge 2 ]; then
    log_succ "Teste Etapa 5 OK: Containers portal-postgres e portal-app em execução."
  else
    log_err "Teste Etapa 5 Falhou: Nem todos os containers estão ativos."
    docker compose ps -a || true
    docker compose logs --tail=35 || true
    exit 1
  fi
  set_current_step 5
}

# ==============================================================================
# ETAPA 6/8: Health Check Interno do Node.js (127.0.0.1:3000)
# ==============================================================================
step_6_local_health() {
  log_info "=== [ETAPA 6/8] Verificação de Saúde Local (porta ${APP_PORT}) ==="
  HTTP_STATUS="000"
  for i in $(seq 1 20); do
    HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${APP_PORT}/api/v1/health" || echo "000")
    if [ "$HTTP_STATUS" = "200" ]; then
      break
    fi
    log_info "Aguardando servidor Node responder... ($i/20)"
    sleep 2
  done

  if [ "$HTTP_STATUS" = "200" ]; then
    log_succ "Teste Etapa 6 OK: Portal respondendo HTTP 200 em 127.0.0.1:${APP_PORT}."
  else
    log_err "Teste Etapa 6 Falhou: Porta ${APP_PORT} retornou HTTP ${HTTP_STATUS}."
    docker compose -f "$INSTALL_DIR/docker-compose.yml" logs --tail=35 || true
    exit 1
  fi
  set_current_step 6
}

# ==============================================================================
# ETAPA 7/8: Caddy Server (HTTPS Automático Apenas no Domínio Principal)
# ==============================================================================
step_7_caddy_https() {
  log_info "=== [ETAPA 7/8] Caddy HTTPS (${FULL_DOMAIN} -> 127.0.0.1:${APP_PORT}) ==="

  for conflicting in apache2 nginx; do
    if systemctl is-active --quiet "$conflicting" 2>/dev/null; then
      log_warn "Desativando '${conflicting}' para liberar portas 80/443 para o Caddy..."
      systemctl disable --now "$conflicting" >/dev/null 2>&1 || true
    fi
  done

  if ! command -v caddy >/dev/null; then
    log_info "Instalando Caddy Server..."
    CADDY_OK=false
    if apt-get update -y >/dev/null 2>&1 \
       && apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg >/dev/null 2>&1 \
       && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg 2>/dev/null \
       && chmod a+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg \
       && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list \
       && chmod a+r /etc/apt/sources.list.d/caddy-stable.list \
       && apt-get update -y >/dev/null 2>&1 \
       && apt-get install -y caddy >/dev/null 2>&1; then
      CADDY_OK=true
    fi

    if [ "$CADDY_OK" = false ]; then
      log_warn "Fallback: instalando Caddy pelo repositório oficial do Ubuntu..."
      rm -f /etc/apt/sources.list.d/caddy-stable.list
      apt-get update -y >/dev/null
      apt-get install -y caddy >/dev/null
    fi
  else
    log_info "Caddy já instalado ($(caddy version | awk '{print $1}'))."
  fi

  if [[ "$FULL_DOMAIN" == *.duckdns.org ]] && [ -n "${DUCKDNS_TOKEN:-}" ]; then
    PUBLIC_IP=$(curl -s --max-time 4 https://api.ipify.org || echo "$EXPECTED_VPS_IP")
    STRIPPED="${FULL_DOMAIN%.duckdns.org}"
    DUCK_SUB="${STRIPPED##*.}"
    DUCK_RESP=$(curl -s "https://www.duckdns.org/update?domains=${DUCK_SUB}&token=${DUCKDNS_TOKEN}&ip=${PUBLIC_IP}")
    log_info "DuckDNS (${DUCK_SUB}.duckdns.org -> ${PUBLIC_IP}): ${DUCK_RESP}"
  fi

  mkdir -p /etc/caddy/sites.d
  CADDYFILE_PATH="/etc/caddy/Caddyfile"

  cat > "$CADDYFILE_PATH" <<EOF
# Portal Walter Luiz Heck — Apenas domínio principal (subdomínios livres para outros sites)
(portal_headers) {
	encode zstd gzip
	header {
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}
}

${FULL_DOMAIN} {
	import portal_headers
	reverse_proxy 127.0.0.1:${APP_PORT}
}

# Outros sites em subdomínios (*.${FULL_DOMAIN}) ficam isolados em /etc/caddy/sites.d/*.caddy
import /etc/caddy/sites.d/*.caddy
EOF

  chmod 644 "$CADDYFILE_PATH"
  caddy fmt --overwrite "$CADDYFILE_PATH" >/dev/null 2>&1 || true
  caddy validate --config "$CADDYFILE_PATH"

  systemctl daemon-reload
  systemctl enable caddy >/dev/null 2>&1 || true
  systemctl restart caddy
  sleep 3

  if systemctl is-active --quiet caddy && ss -tln | grep -qE ':80\s' && ss -tln | grep -qE ':443\s'; then
    log_succ "Teste Etapa 7 OK: Caddy ativo escutando nas portas 80 e 443."
  else
    log_err "Teste Etapa 7 Falhou: Caddy não está ativo nas portas 80/443."
    journalctl -u caddy -n 30 --no-pager || true
    exit 1
  fi
  set_current_step 7
}

# ==============================================================================
# ETAPA 8/8: Backup Diário Automático & Validação Final Ponta a Ponta (HTTPS)
# ==============================================================================
step_8_backup_and_verify() {
  log_info "=== [ETAPA 8/8] Backup Diário (03:00) & Validação HTTPS ao Vivo ==="
  BACKUP_SCRIPT="$INSTALL_DIR/backup.sh"
  if [ -f "$BACKUP_SCRIPT" ]; then
    if ! crontab -l 2>/dev/null | grep -q "$BACKUP_SCRIPT"; then
      (crontab -l 2>/dev/null || true; echo "0 3 * * * $BACKUP_SCRIPT >> /var/log/portal-backup.log 2>&1") | crontab -
      log_succ "Backup diário agendado às 03:00."
    else
      log_info "Backup diário já agendado no cron."
    fi
  fi

  LIVE_STATUS="000"
  for i in $(seq 1 15); do
    LIVE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 "https://${FULL_DOMAIN}/api/v1/health" 2>/dev/null || echo "000")
    if [ "$LIVE_STATUS" = "200" ]; then
      break
    fi
    log_info "Aguardando certificado SSL Let's Encrypt e HTTPS responderem... ($i/15)"
    sleep 2
  done

  if [ "$LIVE_STATUS" != "200" ]; then
    LOOPBACK_STATUS=$(curl -sk -o /dev/null -w "%{http_code}" --resolve "${FULL_DOMAIN}:443:127.0.0.1" --max-time 6 "https://${FULL_DOMAIN}/api/v1/health" 2>/dev/null || echo "000")
    if [ "$LOOPBACK_STATUS" = "200" ]; then
      log_warn "Caddy respondeu HTTP 200 internamente (NAT da VM pode bloquear acesso externo de volta para si mesma)."
      LIVE_STATUS="200 (interno)"
    else
      log_err "Teste Etapa 8 Falhou: HTTPS retornou ${LIVE_STATUS} (interno: ${LOOPBACK_STATUS})."
      journalctl -u caddy -n 25 --no-pager || true
      exit 1
    fi
  fi

  ACTIVE_COMMIT=$(git -C "$INSTALL_DIR" rev-parse --short HEAD 2>/dev/null || echo "n/a")
  PUBLIC_IP=$(curl -s --max-time 4 https://api.ipify.org || echo "$EXPECTED_VPS_IP")

  rm -f "$STATE_FILE"

  echo ""
  log_succ "🎉 DEPLOY ${DEPLOY_VERSION} (commit ${ACTIVE_COMMIT}) CONCLUÍDO COM SUCESSO! HTTPS: ${LIVE_STATUS}"
  echo "===================================================================="
  echo "🌐 Site Oficial      : https://${FULL_DOMAIN} (http:// redireciona p/ https://)"
  echo "🖥️  IP da VM          : ${PUBLIC_IP}"
  echo "📂 Instalado em      : ${INSTALL_DIR}"
  echo "🐘 PostgreSQL 16     : Saudável (${INSTALL_DIR}/data/postgres)"
  echo "🔒 Proxy + SSL       : Caddy ativo nas portas 80 e 443"
  echo "🧩 Outros sites      : sudo bash ${INSTALL_DIR}/add-subdomain.sh <app>.${FULL_DOMAIN} 127.0.0.1:<porta>"
  echo "💾 Backup diário     : 03:00 em ${INSTALL_DIR}/backups (retenção 7 dias)"
  echo "===================================================================="
}

main() {
  CURRENT_STEP=$(get_current_step)
  log_info "🚀 Portal Walter Luiz Heck Deploy ${DEPLOY_VERSION} — Etapa atual: ${CURRENT_STEP}/8"

  [ "$CURRENT_STEP" -lt 1 ] && step_1_system_prep
  [ "$CURRENT_STEP" -lt 2 ] && step_2_docker_install
  if [ "$CURRENT_STEP" -lt 3 ] || [ -d "$INSTALL_DIR/.git" ]; then
    step_3_git_sync
  fi
  [ "$CURRENT_STEP" -lt 4 ] && step_4_firewall
  [ "$CURRENT_STEP" -lt 5 ] && step_5_docker_build
  [ "$CURRENT_STEP" -lt 6 ] && step_6_local_health
  [ "$CURRENT_STEP" -lt 7 ] && step_7_caddy_https
  [ "$CURRENT_STEP" -lt 8 ] && step_8_backup_and_verify
}

main "$@"
