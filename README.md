# Gym Up · Member pilot

The active web app is in **chatgpt-ui** and the Laravel API is in **backend**. The **ios** directory contains the iPhone project. Docker serves the orange interface and API from one origin. The older Next.js and Prisma prototype is separate.

## Local setup

Use PHP 8.2 or 8.3, Composer, Node, SQLite and the extensions in the Dockerfile. Run these commands from a clean checkout. The environment file must contain only local settings. Keep the source repository and its runtime data separate.

    npm run sync:ui
    cd backend
    composer install
    test -f .env || cp .env.example .env
    php artisan key:generate
    touch database/database.sqlite
    php artisan migrate --seed
    php artisan serve --host=127.0.0.1 --port=8864

Use the welcome page to create a local member with a test address. This development database contains examples. The shared demo sign-in controls are disabled. Use a separate, disposable test database for PHPUnit. Run php vendor/bin/phpunit from backend. Never set its database variables to a production connection.

## Member experience

- The dashboard and account export use the workout and meal records. Training targets update independently. The selected workout date, activity and minutes are retained.
- Unsynced entries are queued on this device with a retry control. Refresh to pick up changes made on another device. Device preferences, health imports, private photos and measurements stay local. A browser reset can erase these local records.
- Meal photos use local recognition by default. Cloud photo analysis requires a per-scan choice. Text estimation is a separate server request. A failed match opens manual selection.
- Public listings exclude held supplements. Test checkout supports both plans and physical goods after seller acceptance. A verified test transaction unlocks a plan. Physical orders continue to pickup and confirmation. No live payments, payouts, refunds or subscription billing are enabled.
- Password recovery appears only after an email provider is configured. The iPhone build points to the Render origin. Do not connect real Health data until the updated server has been deployed and reviewed.

Read [PUBLISH.md](PUBLISH.md) before connecting any service. The production database is not bundled.
