#!/usr/bin/env bash
# ==============================================================================
# 💾 BACKUP AUTOMÁTICO CONSISTENTE (PADRÃO 3-2-1) — POSTGRESQL 16 + UPLOADS
# ==============================================================================
# Faz pg_dump lógico consistente do PostgreSQL (sem derrubar o site),
# compacta junto com as imagens enviadas (./uploads), aplica retenção de 7 dias
# e suporta envio off-site opcional via rclone (Google Drive / Cloudflare R2 / S3).
# ==============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${PORTAL_BACKUP_DIR:-$SCRIPT_DIR/backups}"
RETENTION_DAYS="${PORTAL_BACKUP_KEEP:-7}"
RCLONE_REMOTE="${PORTAL_RCLONE_REMOTE:-}" # Ex.: "gdrive:backups-portal"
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

SQL_USER="${SQL_USER:-portal_app}"
SQL_DB_NAME="${SQL_DB_NAME:-portal_walter_heck}"

echo "[BACKUP] Iniciando backup em $TIMESTAMP..."

# 1. Dump consistente do PostgreSQL 16 (zero downtime)
if command -v docker &>/dev/null && docker compose ps --status running -q postgres 2>/dev/null | grep -q .; then
  docker compose exec -T postgres pg_dump -U "$SQL_USER" -d "$SQL_DB_NAME" --no-owner --no-acl \
    > "$TMP_DIR/postgres-$TIMESTAMP.sql"
  echo "[BACKUP] Dump PostgreSQL concluído."
else
  echo "[BACKUP] Aviso: container postgres não está em execução; pulando dump SQL."
fi

# 2. Cópia da pasta de uploads (se existir)
if [ -d "$SCRIPT_DIR/uploads" ]; then
  cp -a "$SCRIPT_DIR/uploads" "$TMP_DIR/uploads"
fi

# 3. Empacota tudo com permissão restrita 600
tar -czf "$ARCHIVE_PATH" -C "$TMP_DIR" .
chmod 600 "$ARCHIVE_PATH"

SIZE_HR=$(du -h "$ARCHIVE_PATH" | cut -f1)
echo "[BACKUP] Arquivo salvo: $ARCHIVE_PATH ($SIZE_HR)"

# 4. Retenção local (mantém últimos N backups)
OLD_FILES=$(ls -1t "$BACKUP_DIR"/portal-backup-*.tar.gz 2>/dev/null | tail -n +$((RETENTION_DAYS + 1)) || true)
if [ -n "$OLD_FILES" ]; then
  echo "$OLD_FILES" | xargs -r rm -f
  echo "[BACKUP] Retenção aplicada (mantidos os últimos $RETENTION_DAYS backups)."
fi

# 5. Envio off-site opcional (regra 3-2-1)
if [ -n "$RCLONE_REMOTE" ] && command -v rclone &>/dev/null; then
  echo "[BACKUP] Enviando cópia off-site para $RCLONE_REMOTE..."
  rclone copy "$ARCHIVE_PATH" "$RCLONE_REMOTE"
  echo "[BACKUP] Cópia off-site concluída."
fi
