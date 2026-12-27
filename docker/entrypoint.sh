#!/usr/bin/env bash
set -e

cd /var/www/html

if [ ! -f .env ]; then
  cp .env.example .env
fi

# Select UI variant ("chatgpt" default, or "pilot-v1" for the first teal Next.js Pilot UI)
if [ "${UI_VARIANT:-chatgpt}" = "pilot-v1" ] && [ -d /var/www/html/ui-variants/pilot-v1 ]; then
  cp -R /var/www/html/ui-variants/pilot-v1/. /var/www/html/public/
else
  cp -R /var/www/html/ui-variants/chatgpt/. /var/www/html/public/
  if [ -f /var/www/html/public/index.html ]; then
    mv /var/www/html/public/index.html /var/www/html/public/spa.html
  fi
fi

# Ensure APP_KEY is a valid 32-byte AES-256 base64 key (Render generateValue creates a raw string)
if [ -z "${APP_KEY:-}" ]; then
  export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
elif [[ "${APP_KEY}" != base64:* ]]; then
  export APP_KEY="base64:$(php -r 'echo base64_encode(hash("sha256", getenv("APP_KEY"), true));')"
fi

export LOG_CHANNEL="${LOG_CHANNEL:-stderr}"
export SESSION_DRIVER="${SESSION_DRIVER:-file}"
export CACHE_STORE="${CACHE_STORE:-file}"

# Automatically wire Render / Neon / Supabase DATABASE_URL (PostgreSQL) if provided
if [ -n "${DATABASE_URL:-}" ] && [[ "${DATABASE_URL}" == postgres* ]]; then
  export DB_CONNECTION="pgsql"
  export DB_URL="${DATABASE_URL}"
fi

if [ "${APP_ENV:-production}" = production ]; then
  if [[ "${DATABASE_URL:-}" != postgres* ]] || [ -z "${GYMUP_SESSION_SECRET:-}" ]; then
    echo "Production requires persistent PostgreSQL and a session secret. No migration attempted." >&2
    exit 1
  fi
  if [[ -n "${PAYSTACK_SECRET_KEY:-}" && "${PAYSTACK_SECRET_KEY}" != sk_test_* ]]; then
    echo "Only Paystack test mode is supported." >&2
    exit 1
  fi
fi

# Ensure SQLite database file exists & is writable by www-data when DB_CONNECTION=sqlite
if [ "${DB_CONNECTION:-sqlite}" = "sqlite" ]; then
  export DB_CONNECTION="sqlite"
  export DB_DATABASE="${DB_DATABASE:-/var/www/html/database/database.sqlite}"
  mkdir -p "$(dirname "$DB_DATABASE")"
  touch "$DB_DATABASE"
  chown -R www-data:www-data "$(dirname "$DB_DATABASE")"
  chmod 775 "$(dirname "$DB_DATABASE")"
  chmod 664 "$DB_DATABASE"
fi

php artisan config:clear
if [[ "${DB_SCHEMA:-}" == gymup ]]; then
  # The Supabase application role may use its own tables but cannot change the schema.
  php artisan gymup:check-runtime --no-interaction
else
  php artisan migrate --force --no-interaction
  php artisan db:seed --class=FoodCatalogueSeeder --force --no-interaction
fi

# Bake all resolved env vars into Laravel's config cache so PHP-FPM workers read them reliably
php artisan config:cache
php artisan route:cache

chown -R www-data:www-data storage bootstrap/cache database

# Render injects $PORT dynamically; substitute into Nginx config
export PORT="${PORT:-8080}"
envsubst '${PORT}' < /etc/nginx/http.d/default.conf.template > /etc/nginx/http.d/default.conf

# Best-effort minute dispatch. Overlapping releases coordinate through last_tick.
(while sleep 60; do php artisan gymup:reminders --no-interaction || echo 'Reminder dispatch unavailable' >&2; done) &
php-fpm -D
exec nginx -g "daemon off;"
