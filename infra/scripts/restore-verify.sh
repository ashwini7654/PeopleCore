#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <backup-file.sql.gz[.enc]>" >&2
  exit 1
fi

BACKUP_FILE="$1"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

if [ ! -f "${BACKUP_FILE}" ] || [ ! -f "${CHECKSUM_FILE}" ]; then
  echo "ERROR: Backup file or checksum file missing." >&2
  exit 1
fi

echo "Verifying SHA-256 checksum..."
sha256sum -c "${CHECKSUM_FILE}"

TEMP_SQL_GZ="${BACKUP_FILE}"
CLEANUP_TEMP=0

if [[ "${BACKUP_FILE}" == *.enc ]]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    echo "ERROR: BACKUP_ENCRYPTION_KEY is required to decrypt ${BACKUP_FILE}." >&2
    exit 1
  fi
  TEMP_SQL_GZ="$(mktemp /tmp/peoplecore_verify_XXXXXX.sql.gz)"
  CLEANUP_TEMP=1
  openssl enc -d -aes-256-cbc -pbkdf2 \
    -in "${BACKUP_FILE}" \
    -out "${TEMP_SQL_GZ}" \
    -pass env:BACKUP_ENCRYPTION_KEY
fi

echo "Testing gzip integrity (safe restore dry-run)..."
gzip -t "${TEMP_SQL_GZ}"

if [ "${CLEANUP_TEMP}" -eq 1 ]; then
  rm -f "${TEMP_SQL_GZ}"
fi

echo "Restore verification passed for ${BACKUP_FILE}."
