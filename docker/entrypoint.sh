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
  mv /var/www/html/public/index.html /var/www/html/public/spa.html
fi

# Automatically wire Render / Neon / Supabase DATABASE_URL (PostgreSQL) if provided
if [ -n "${DATABASE_URL:-}" ] && [[ "${DATABASE_URL}" == postgres* ]]; then
  export DB_CONNECTION="pgsql"
  export DB_URL="${DATABASE_URL}"
fi

# Ensure SQLite database file exists & is writable by www-data when DB_CONNECTION=sqlite
if [ "${DB_CONNECTION:-sqlite}" = "sqlite" ]; then
  DB_PATH="${DB_DATABASE:-/var/www/html/database/database.sqlite}"
  mkdir -p "$(dirname "$DB_PATH")"
  touch "$DB_PATH"
  chown -R www-data:www-data "$(dirname "$DB_PATH")"
fi

if [ -z "${APP_KEY:-}" ]; then
  php artisan key:generate --force --no-interaction
fi

php artisan config:clear
php artisan migrate --force --no-interaction
php artisan gymup:seed-if-empty --no-interaction
php artisan route:cache

chown -R www-data:www-data storage bootstrap/cache

# Render injects $PORT dynamically; substitute into Nginx config
export PORT="${PORT:-8080}"
envsubst '${PORT}' < /etc/nginx/http.d/default.conf.template > /etc/nginx/http.d/default.conf

php-fpm -D
exec nginx -g "daemon off;"
