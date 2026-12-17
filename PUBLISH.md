# Publishing Gym Up (ChatGPT UI + PHP / Laravel 12 Backend)

The entire application—both your **ChatGPT UI** (`backend/public/spa.html`, CSS, JS, fonts, images, and TensorFlow.js food weights) and the **PHP / Laravel 12 REST API** (`/api/*`)—is self-contained inside `backend/` and packaged ready for upload at `dist/gym-up-php-publish.zip`.

---

## Pre-Publish Checklist

1. **Generate the latest upload archive** (already built for you in `dist/gym-up-php-publish.zip`):
   ```bash
   npm run package:publish
   ```
2. **Production environment secrets** (copy `backend/.env.production.example` to `.env` on your server):
   - Run `php artisan key:generate` to set `APP_KEY`.
   - Set a strong random string for `GYMUP_SESSION_SECRET`.
   - Set `APP_ENV=production`, `APP_DEBUG=false`, and `GYMUP_DEMO_FALLBACK=false`.
   - *(Optional)* Add `GEMINI_API_KEY` for live Google Gemini Vision multi-dish photo recognition.
   - *(Optional)* Keep `FEATURE_LIVE_CHECKOUT=false` during the initial Abeokuta closed pilot until Paystack keys (`PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`) and partner settlement terms are verified.

---

## Option 1: Publish on Shared PHP + MySQL / cPanel Hosting (Whogohost, QServers, Hostinger, Namecheap)

1. In cPanel, ensure **PHP 8.2 or 8.3** is selected (**Select PHP Version** → enable `pdo_mysql`, `mbstring`, `bcmath`, `gd`, `zip`, `curl`).
2. Create a MySQL database & user in **MySQL® Databases**.
3. Upload `dist/gym-up-php-publish.zip` into a folder outside `public_html` (e.g., `/home/yourusername/gymup`) and **Extract** it.
4. Copy `.env.production.example` to `.env` inside `/home/yourusername/gymup` and fill in your MySQL database name, username, password, and `APP_URL`.
5. Point your domain's **Document Root** to `/home/yourusername/gymup/public` (or replace `public_html` with a symlink `ln -s /home/yourusername/gymup/public /home/yourusername/public_html`).
6. Open cPanel **Terminal** (or SSH) and run:
   ```bash
   cd ~/gymup
   php artisan key:generate --force
   php artisan migrate --force --seed
   php artisan config:cache
   php artisan route:cache
   ```

---

## Option 2: 1-Click Cloud Deploy (Render or Railway via Docker)

This repository includes [Dockerfile](file:///Users/mac/.gemini/antigravity/scratch/gym-up/Dockerfile), [render.yaml](file:///Users/mac/.gemini/antigravity/scratch/gym-up/render.yaml), and [railway.json](file:///Users/mac/.gemini/antigravity/scratch/gym-up/railway.json):

1. Push `/Users/mac/.gemini/antigravity/scratch/gym-up` to a private GitHub repository.
2. **On Render**: Click **New → Blueprint** and select your repo (`render.yaml` automatically provisions persistent disk storage, generates `APP_KEY` & `GYMUP_SESSION_SECRET`, runs migrations + initial Abeokuta seed, and exposes `/api/health`).
3. **On Railway**: Click **New Project → Deploy from GitHub repo** (Railway detects `railway.json` & `Dockerfile` automatically; attach a MySQL/Postgres service or volume and set `GEMINI_API_KEY` if desired).

---

## Option 3: VPS / Laravel Forge (Ubuntu + Nginx + PHP-FPM)

1. Point Nginx `root` to `/var/www/gym-up/backend/public;` with standard Laravel `try_files $uri $uri/ /index.php?$query_string;`.
2. Deploy with:
   ```bash
   cd /var/www/gym-up
   npm run sync:ui
   cd backend
   composer install --no-dev --optimize-autoloader
   php artisan migrate --force
   php artisan config:cache && php artisan route:cache
   ```
