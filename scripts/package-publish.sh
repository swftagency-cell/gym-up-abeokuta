#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1. Syncing latest ChatGPT UI into backend/public..."
npm run sync:ui

echo "==> 2. Clearing local caches before packaging..."
/Applications/XAMPP/xamppfiles/bin/php backend/artisan config:clear
/Applications/XAMPP/xamppfiles/bin/php backend/artisan cache:clear 2>/dev/null || true
/Applications/XAMPP/xamppfiles/bin/php backend/artisan view:clear

mkdir -p dist
ZIP_PATH="$ROOT_DIR/dist/gym-up-php-publish.zip"
rm -f "$ZIP_PATH"

echo "==> 3. Creating production archive at dist/gym-up-php-publish.zip..."
(
  cd "$ROOT_DIR/backend"
  zip -rq "$ZIP_PATH" . \
    -x ".env" \
    -x "database/database.sqlite" \
    -x "storage/logs/*.log" \
    -x "storage/framework/sessions/*" \
    -x "storage/framework/cache/data/*" \
    -x "storage/framework/views/*.php" \
    -x "tests/*" \
    -x ".git/*"
)

echo "==> Done! Ready-to-upload package created:"
ls -lh "$ZIP_PATH"
