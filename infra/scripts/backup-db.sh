#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/peoplecore_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

echo "Creating compressed PostgreSQL backup at ${OUT_FILE}..."
pg_dump "${DATABASE_URL}" --no-owner --no-acl | gzip -9 > "${OUT_FILE}"

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  echo "Encrypting backup archive with AES-256-CBC..."
  openssl enc -aes-256-cbc -salt -pbkdf2 \
    -in "${OUT_FILE}" \
    -out "${OUT_FILE}.enc" \
    -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "${OUT_FILE}"
  OUT_FILE="${OUT_FILE}.enc"
fi

sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
echo "Checksum written to ${OUT_FILE}.sha256"

echo "Applying retention policy (${RETENTION_DAYS} days)..."
find "${BACKUP_DIR}" -type f -name "peoplecore_*" -mtime +"${RETENTION_DAYS}" -delete

echo "Backup completed: ${OUT_FILE}"
