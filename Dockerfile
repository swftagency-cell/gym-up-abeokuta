# Production Dockerfile for Render (Nginx + PHP-FPM 8.3 + Laravel 12 + PostgreSQL / SQLite / MySQL)
FROM php:8.3-fpm-alpine

RUN apk add --no-cache \
    bash \
    curl \
    gettext \
    icu-dev \
    libpng-dev \
    libwebp-dev \
    libjpeg-turbo-dev \
    libzip-dev \
    nginx \
    oniguruma-dev \
    postgresql-dev \
    sqlite \
    sqlite-dev \
    unzip \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install -j$(nproc) \
        bcmath \
        gd \
        intl \
        mbstring \
        opcache \
        pdo \
        pdo_mysql \
        pdo_pgsql \
        pdo_sqlite \
        zip

# Allow 20 MB photo uploads for Scan & Track My Calories
RUN printf "upload_max_filesize=20M\npost_max_size=22M\nmemory_limit=256M\n" > /usr/local/etc/php/conf.d/gymup.ini

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --optimize-autoloader --no-scripts --no-interaction

COPY backend/ ./

# Stage both UI variants so UI_VARIANT=chatgpt (default) or UI_VARIANT=pilot-v1 works instantly on Render
COPY chatgpt-ui/ ./ui-variants/chatgpt/
# Keep each installed public shell coherent when CSS or JS changes.
RUN cd ui-variants/chatgpt && revision=$(cat index.html *.css *.js | sha256sum | cut -c1-16) && sed -i "s/gymup-shell-10.0/gymup-shell-10.0-$revision/" workout-worker.js
COPY pilot-v1-ui/ ./ui-variants/pilot-v1/
COPY chatgpt-ui/ ./public/
RUN mv ./public/index.html ./public/spa.html \
    && mkdir -p storage/framework/{cache,sessions,views} storage/logs bootstrap/cache database /run/nginx \
    && chown -R www-data:www-data storage bootstrap/cache database

COPY docker/nginx.conf.template /etc/nginx/http.d/default.conf.template
COPY docker/entrypoint.sh /usr/local/bin/gymup-entrypoint
RUN chmod +x /usr/local/bin/gymup-entrypoint

ENV PORT=8080
EXPOSE 8080

ENTRYPOINT ["gymup-entrypoint"]
