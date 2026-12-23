#!/usr/bin/env bash
# Use a read-only service profile. Store the archive on an encrypted volume.
set -euo pipefail
umask 077
: "${GYMUP_BACKUP_DIR:?Set an absolute encrypted backup directory outside the repository}"
[[ "$GYMUP_BACKUP_DIR" = /* && -d "$GYMUP_BACKUP_DIR" ]]
cd "$GYMUP_BACKUP_DIR"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Refusing a backup inside a source repository" >&2
  exit 1
fi
# Each run gets a new directory. Only complete archives have a ready marker.
run=$(mktemp -d "gymup-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
cd "$run"
pg_dump --no-password --dbname="service=gymup_source sslmode=verify-full" --format=custom --strict-names --schema=gymup --file=archive.dump
pg_restore --list archive.dump > manifest
for table in users workout_sessions hub_posts hub_pictures; do
  grep -q "TABLE DATA gymup $table " manifest
done
shasum -a 256 archive.dump > archive.sha256
shasum -a 256 -c archive.sha256
touch ready
printf 'Verified archive in %s\n' "$run"
