# Gym Up · Staging and migration checklist

## Gym Up on Render and Supabase

The owner approved a clean start for the Abeokuta pilot. The SQLite records were disposable. The only seeded content is the food catalogue. The recovery instructions below apply to future imports into a separate empty database.

The Render service uses the Supabase session pooler on port 5432 with TLS. Set `DATABASE_URL` privately in Render using the project-specific pooler host and the `gymup_app` role with the project reference appended to the username. Keep `DB_SCHEMA=gymup`, `DB_CONNECTION=pgsql` and `DB_SSLMODE=require`. Keep the application key and session secret stable across releases.

The Supabase migration history holds the private schema and indexes. Apply future schema changes with a separate administrative identity before deploying compatible code. Update Laravel migration history, row policies and role grants together. The application role cannot create tables. Startup runs `php artisan gymup:check-runtime` instead of changing this database.

After a deploy, check that `/api/health` returns HTTP 200, `ok=true` and `storage=pgsql`. Confirm the public feed and member sync. For rollback use a compatible release that understands the private schema. Do not start the original SQLite release against this database. Rehearse encrypted backups and restoration before onboarding real members.

## 1. Preserve the current service

- Check whether anyone has used real member, health, seller or order data. Keep new signups and real activity out of the demo until migration is complete.
- Check for an existing off-service backup and whether the current instance offers shell access. Free Render web services lack dashboard and SSH shell access. Deploying a backup endpoint would replace the instance first. Contact Render support about recovery options if the only copy is trapped on that service. Account exports alone are incomplete.
- If a shell on the running instance is already available, pause writes and use SQLite's online backup tool on the actual database path. Store the snapshot outside the public web root. Transfer it through a private channel to encrypted storage, verify it opens, and retain it through cutover. Do not put the file in source control, a public link or chat.
- If the database holds only disposable examples and there is no backup, obtain the owner's explicit decision before starting fresh. Never silently treat example content as verified partners.

## 2. Rehearse in isolation

Provision an empty PostgreSQL database and a separate staging deployment with automatic deployment off. Keep email, real payments and real member traffic disabled. Set DATABASE_URL in the Docker runtime or DB_URL for a standalone Laravel CLI. Use DB_CONNECTION=pgsql and encrypted transport to the provider. Provision APP_KEY and GYMUP_SESSION_SECRET separately for each environment. Set APP_URL to the correct HTTPS origin.

The importer needs a migrated, empty target. Run these commands from backend in a private administrative environment before starting the normal web container. The standard migration-enabled container seeds the food catalogue at startup. The private Supabase schema already includes it. Use an empty destination for each restore.

    php artisan migrate --force
    php artisan gymup:import-snapshot /private/location/backup.sqlite
    php artisan gymup:import-snapshot /private/location/backup.sqlite --commit

The first import rolls back. The second commits only after validating the SQLite file and checking counts for 35 application tables in one transaction. The command rejects a populated destination. It skips sessions, password reset tokens, temporary tables and jobs. It retains an allowlist of training preferences from each legacy dashboard snapshot. The original backup is necessary to reconcile snapshot-only entries, previously incorrect times and any historical photos or health data. Review such differences privately before accepting the migration. The importer does not guess missing dates, restore sensitive browser fields, or promote example users. Previously seeded demo identities are blocked on member deployments.

Verify counts and representative records for accounts, logs, goals, bookings, orders and plan access. Enable provider backups and restore once into another empty database. Verify data survives a staging redeploy. Keep traffic on hold until rollback and recovery have both been rehearsed.

## 3. Connect pilot services

- Store secrets in the deployment provider's private settings. Never paste them into the browser code. The production container requires PostgreSQL and rejects live Paystack keys. Set GYMUP_SHOW_DEMO_ROSTER=false and GYMUP_REQUIRE_TEST_CHECKOUT=true.
- Configure the Paystack test secret as PAYSTACK_SECRET_KEY. Use the test webhook at the staging origin followed by /api/webhooks/paystack. Leave a separate webhook secret unset for the same test integration. The server initializes a transaction, then verifies test mode, reference, amount, currency and success before fulfillment. See [Paystack transactions](https://paystack.com/docs/api/transaction/) and [payment verification](https://paystack.com/docs/payments/verify-payments/).
- Confirm a plan unlock and a physical pickup with distinct buyer and seller test accounts. Try cancellation, mismatched payment, a delayed webhook and duplicate confirmation. Do not deliver real goods or paid content against test payments.
- Configure a verified sender and SMTP transport, then set GYMUP_MAIL_READY=true. Test email delivery and link expiry before inviting members. Configure GEMINI_API_KEY only for voluntary cloud analysis. Validate representative dishes with reviewed portions.
- The iPhone project is in ios. Check both origin checks before switching environments. Sign and test on a physical iPhone with a consenting tester. Test guest access, HealthKit permission refusal, grant, disconnect and sign-out.

## 4. Controlled rollout

Confirm owner access, operational support, real gym assignments, privacy wording, moderation and backup recovery. Use separate staging and member databases. Do not transfer demo orders into real sales reports. Enable invitations gradually. Watch failed sync attempts and test order states. Payment processing, creator payouts, subscriptions and refund operations require a separate launch review.
