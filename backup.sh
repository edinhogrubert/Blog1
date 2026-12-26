#!/usr/bin/env bash
# ==============================================================================
# 💾 BACKUP AUTOMÁTICO CONSISTENTE (PADRÃO 3-2-1) — POSTGRESQL 16 + UPLOADS
# ==============================================================================
# Faz pg_dump lógico consistente do PostgreSQL (sem derrubar o site),
# compacta junto com as imagens/documentos enviados (./uploads ou ./public/assets/uploads),
# valida integridade do pacote (.tar.gz + SQL não vazio), aplica retenção de 7 dias
# e envia cópia off-site fora da VM via rclone (Google Drive / Cloudflare R2 / S3).
#
# Uso:
#   sudo bash backup.sh           # Executa backup + validação + envio off-site
#   sudo bash backup.sh --verify  # Verifica o último backup local e status off-site
# ==============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${PORTAL_BACKUP_DIR:-$SCRIPT_DIR/backups}"
RETENTION_DAYS="${PORTAL_BACKUP_KEEP:-7}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
TMP_DIR="$(mktemp -d)"
ARCHIVE_PATH="$BACKUP_DIR/portal-backup-$TIMESTAMP.tar.gz"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

mkdir -p "$BACKUP_DIR"
cd "$SCRIPT_DIR"

if [ -f "$SCRIPT_DIR/.env" ]; then
  # shellcheck disable=SC1091
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

RCLONE_REMOTE="${PORTAL_RCLONE_REMOTE:-}" # Ex.: "gdrive:backups-portal"
SQL_USER="${SQL_USER:-portal_app}"
SQL_DB_NAME="${SQL_DB_NAME:-portal_walter_heck}"

if [ "${1:-}" = "--verify" ]; then
  LATEST="$(ls -1t "$BACKUP_DIR"/portal-backup-*.tar.gz 2>/dev/null | head -n 1 || true)"
  if [ -z "$LATEST" ]; then
    echo "[VERIFY] ERRO: Nenhum backup encontrado em $BACKUP_DIR."
    exit 1
  fi
  echo "[VERIFY] Testando integridade de $LATEST..."
  tar -tzf "$LATEST" >/dev/null
  tar -tzf "$LATEST" | grep -q 'postgres-.*\.sql' || {
    echo "[VERIFY] AVISO: Backup não contém dump SQL!"
    exit 1
  }
  echo "[VERIFY] OK: Arquivo local íntegro e contém dump PostgreSQL."
  if [ -n "$RCLONE_REMOTE" ] && command -v rclone &>/dev/null; then
    echo "[VERIFY] Conferindo destino off-site ($RCLONE_REMOTE)..."
    rclone lsf "$RCLONE_REMOTE" --files-only | tail -n 5
    echo "[VERIFY] OK: Destino off-site acessível."
  else
    echo "[VERIFY] AVISO: PORTAL_RCLONE_REMOTE não configurado (backup apenas local na VM)."
  fi
  exit 0
fi

echo "[BACKUP] Iniciando backup em $TIMESTAMP..."

# 1. Dump consistente do PostgreSQL 16 (zero downtime)
if command -v docker &>/dev/null && docker compose ps --status running -q postgres 2>/dev/null | grep -q .; then
  docker compose exec -T postgres pg_dump -U "$SQL_USER" -d "$SQL_DB_NAME" --no-owner --no-acl \
    > "$TMP_DIR/postgres-$TIMESTAMP.sql"
  if [ ! -s "$TMP_DIR/postgres-$TIMESTAMP.sql" ]; then
    echo "[BACKUP] ERRO: Dump SQL gerado está vazio!"
    exit 1
  fi
  echo "[BACKUP] Dump PostgreSQL concluído."
else
  echo "[BACKUP] Aviso: container postgres não está em execução; pulando dump SQL."
fi

# 2. Cópia da pasta persistente de uploads (fotos e PDFs)
if [ -d "$SCRIPT_DIR/uploads" ]; then
  cp -a "$SCRIPT_DIR/uploads" "$TMP_DIR/uploads"
elif [ -d "$SCRIPT_DIR/public/assets/uploads" ]; then
  cp -a "$SCRIPT_DIR/public/assets/uploads" "$TMP_DIR/uploads"
fi

# 3. Empacota tudo com permissão restrita 600 e testa integridade
tar -czf "$ARCHIVE_PATH" -C "$TMP_DIR" .
chmod 600 "$ARCHIVE_PATH"
tar -tzf "$ARCHIVE_PATH" >/dev/null

SIZE_HR=$(du -h "$ARCHIVE_PATH" | cut -f1)
echo "[BACKUP] Arquivo salvo e validado: $ARCHIVE_PATH ($SIZE_HR)"

# 4. Retenção local (mantém últimos N backups)
OLD_FILES=$(ls -1t "$BACKUP_DIR"/portal-backup-*.tar.gz 2>/dev/null | tail -n +$((RETENTION_DAYS + 1)) || true)
if [ -n "$OLD_FILES" ]; then
  echo "$OLD_FILES" | xargs -r rm -f
  echo "[BACKUP] Retenção aplicada (mantidos os últimos $RETENTION_DAYS backups)."
fi

# 5. Envio off-site fora da VM (regra 3-2-1)
if [ -n "$RCLONE_REMOTE" ] && command -v rclone &>/dev/null; then
  echo "[BACKUP] Enviando cópia off-site para $RCLONE_REMOTE..."
  rclone copy "$ARCHIVE_PATH" "$RCLONE_REMOTE"
  echo "[BACKUP] Cópia off-site concluída com sucesso."
else
  echo "[BACKUP] AVISO: Backup externo fora da VM não está configurado."
  echo "[BACKUP] Para ativar (grátis com Google Drive/R2), configure rclone e defina PORTAL_RCLONE_REMOTE no .env."
fi
