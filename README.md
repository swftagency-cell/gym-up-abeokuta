# Gym Up — Abeokuta Pilot (ChatGPT UI + PHP / Laravel 12 Backend)

Your ChatGPT-designed **Gym Up** frontend (`chatgpt-ui/` → `backend/public/`) connected end-to-end to a production-ready **PHP 8.2 / Laravel 12** backend (`backend/`), complete with **Scan & Track My Calories**, cross-device cloud sync, live Abeokuta gym visit bookings, real Community & Marketplace orders, and a **Gym Owner & Admin Moderation Desk**.

## Live Preview
The unified PHP / Laravel server is running at:
- **`http://localhost:3000`** (serves both the full `SHOW UP. LEVEL UP.` / `/// GYM UP` UI and all `/api/*` endpoints).

To start it manually anytime:
```bash
cd /Users/mac/.gemini/antigravity/scratch/gym-up
npm run serve:all
```

If you edit files inside `chatgpt-ui/`, sync them into Laravel's `public/` directory with:
```bash
npm run sync:ui
```

## What Was Linked & Finished

1. **Exact ChatGPT UI Preserved (`chatgpt-ui/`)**:
   - All original design tokens (`--orange: #ff591c`, `--ink: #181916`, `--soft: #f6f6f4`), `Anton` & `Manrope` typography, SVGs, 22 WebP photos, TensorFlow.js MobileNet weights, 7-tab navigation (`Today`, `Workouts`, `Nutrition`, `Progress`, `Gyms`, `Community`, `Shop`), `Seller studio`, `Settings`, `SHOW UP. LEVEL UP.` entrance, and 4-step `#Setup` survey.
   - Removed Cloudflare's `.chatgpt.site` telemetry snippet so there are zero `/cdn-cgi/` errors.

2. **Standalone PHP Authentication (Replaces `.chatgpt.site`-only OAuth)**:
   - Native **Sign in / Create account** dialog (`POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`) using HMAC-SHA256 `gymup_session` cookies.
   - **1-Click Abeokuta Pilot Demo Accounts** (`Femi Ogunleye · Member`, `Ada Okafor · Coach & Seller`, `Forge Fitness · Gym Owner Desk`, `Pilot Ops · Admin & Moderation`) plus **Guest mode**.

3. **Finished Scan & Track My Calories (`scan.js` + `NutritionController` + `NutritionScanner`)**:
   - **Dual-Engine AI Photo Scan**: Runs both **PHP Backend Vision** (`/api/nutrition/scan-photo` — live Google Gemini Vision when `GEMINI_API_KEY` is set in `backend/.env`, plus Nigerian multi-dish estimator) and on-device TensorFlow.js MobileNet, with 1-click **Confirm & log full plate**.
   - **Live Barcode Scanner (`Scan barcode`)**: Camera `BarcodeDetector` + manual barcode lookup + quick Nigerian packaged staples (`Indomie`, `Gala`, `Maltina`, `Coca-Cola`, `Rolled Oats`) backed by `/api/nutrition/scan-barcode` (local catalog + Open Food Facts fallback).
   - **80+ Searchable Nigerian & International Foods + Meal Slots**: Instant search filter, `Breakfast` / `Lunch` / `Dinner` / `Snack` slots, gram preset chips (`100g`, `150g spoon`, `250g wrap`, `350g plate`), and automatic PHP database persistence.

4. **Live PHP Community, Marketplace, Gym Bookings & Cross-Device Sync (`ChatGptHubController`)**:
   - `GET /api/feed`, `POST /api/update`, and `GET /api/picture/{id}` backed by real SQLite/MySQL tables (`hub_members`, `hub_items`, `hub_posts`, `hub_comments`, `hub_links`, `hub_orders`, `hub_messages`, `hub_pictures`, `user_app_states`).
   - Workouts, scanned meals, goals, body weights, and 4-week consistency challenge progress automatically sync across devices for signed-in users.
   - Real gym visit bookings on `#Discover` (`Gyms`) send `VisitRequest` records to the gym desk (`Booked` → `Confirmed by gym`).
   - **Gym Owner & Admin Moderation Desk** (`Settings` / `Account Menu`): Confirm member gym visits, approve or archive NAFDAC-held `Supplement` listings (`Whey protein powder`), and resolve community reports.

## Testing & Deployment Notes
- **Run PHPUnit Automated Suite (8 tests, 63 assertions)**:
  ```bash
  npm run test:php
  ```
- **Switch to MySQL (XAMPP / Production)**: Update `DB_CONNECTION=mysql` and credentials in `backend/.env`, then run `npm run migrate:php`.
- **Enable Live Gemini Vision Photo Recognition**: Set `GEMINI_API_KEY="your-key"` in `backend/.env`.
- **Publish**: Point your web server's document root (Apache/Nginx, Laravel Forge, Render, Railway, or VPS) at `/Users/mac/.gemini/antigravity/scratch/gym-up/backend/public`, set `APP_ENV=production`, `APP_DEBUG=false`, and `GYMUP_SESSION_SECRET` to a strong random secret in `backend/.env`.
