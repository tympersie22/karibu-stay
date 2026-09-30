# Karibu Stay infrastructure

**State on 30 September 2026:** Railway project and development, staging and production environments are live. A production Railway web service at [karibu-stay-production-5151.up.railway.app](https://karibu-stay-production-5151.up.railway.app/) serves only the setup gate; development and staging have no services. A private GitHub repository and its three GitHub Environments exist, with validation/deployment workflows in source. PostgreSQL, API, storage, Clerk and backups remain unprovisioned. The Expo app remains a fictional-data prototype.

## Provider decision

| Concern | Provider | Reason and boundary |
|---|---|---|
| API hosting | Railway, Node 22 Docker service | A single server owns hotel actions, tenant checks and audit writes. No operational API is exposed yet. |
| Database | Railway PostgreSQL, one per environment | Transactional bookings and folios need a relational database. The initial migration only creates organizations, properties and staff memberships. |
| Staff authentication | Clerk, separate instances per environment | Expo-compatible sign-in and session management. The API must verify tokens and property membership before any hotel endpoint is added. Clerk accounts are not yet created. |
| Property files | Railway private S3-compatible bucket, one per environment | Intended for documents and hotel media through server-issued short-lived URLs. No file upload endpoint exists yet. |
| Mobile distribution | Expo EAS | Internal preview stays on fictional data; production remains gated until live controls pass. |
| Source and CI | Private GitHub repository + GitHub Actions | Validation on pull requests and main; manual, environment-scoped API deployment after approval and secrets are configured. |
| Future public booking website | Railway, separate service and domain | Public SEO pages must not share the staff app's authorization surface. It is not built. |

Railway project ID: `bfe6830e-41a4-4c18-88c9-09116c23bba0` in `tympersie22's Projects`. Environments: development `655bd948-6d97-4491-a4fd-83c08fcd0255`, staging `e12a2db7-d2b3-4b9b-9ac3-19e941566417`, production `2812a6ac-68e7-40af-a3c7-711d1fd2c8d6`.

Railway's Amsterdam region is the provisional location for property files. Confirm hosting location, retention and cross-border handling for Mainland and Zanzibar operators before storing real guest data. The database region must be explicitly chosen to match the approved data-location decision when provisioned.

## Deployment path

The single Railway IaC file is `.railway/railway.ts`. `railway config plan` for development reports three additions: Postgres, the private bucket and the API. In production, the plan also preserves the existing `karibu-stay` web service. It has not been applied. New Railway services require IaC; the deprecated `railway.json` format was removed.

The web service builds the root Expo app with `npm run build` (`expo export --platform web`), producing `dist/` for Railpack's static-site Caddy server. `EXPO_PUBLIC_APP_MODE=production` is set on the production service, so every exported route shows the setup gate. The initial Railpack build failed because no `build` script generated `dist/`; commit `30be720` fixed it. The replacement deployment succeeded and both `/` and `/stays` returned HTTP 200 with the gate. This is a holding page, not the staff PMS.

The API source is `services/api`. Its Docker image runs only health and readiness endpoints; all other paths return 404. Railway's pre-deploy command applies numbered SQL migrations before switching traffic. The runner holds a PostgreSQL advisory lock, runs each migration transactionally and rejects edits to previously applied SQL by checksum. The readiness endpoint checks the database connection. This design prevents an un-migrated or database-disconnected deployment from becoming healthy, but it is not a complete PMS backend.

The GitHub validation workflow runs Expo typechecking/lint/tests and API syntax checks on pull requests and main. The deployment workflow is manual, targets one named GitHub environment, repeats validation, then deploys with that environment's `RAILWAY_TOKEN`. Protect production with required reviewers in GitHub Environment settings. No token is stored in source. Deployment still needs environment secrets and Railway services.

## Secrets and access

- Keep `DATABASE_URL` as a Railway reference from the environment's Postgres service to its API. Never expose it with `EXPO_PUBLIC_`.
- Put Clerk secret keys, webhook signing secrets, file-bucket credentials and payment/messaging credentials in server-side Railway variables. Use distinct credentials in each environment.
- The mobile app may contain only public API base URLs and Clerk publishable keys. Require API-side JWT verification and organization/property membership for every protected request.
- Store one scoped Railway project token per GitHub Environment for CI deployment. Restrict production deploy approval and keep mobile signing keys in EAS credential storage.
- Do not send guest records, identity scans, payment details or fiscal data to the current AsyncStorage demo.

## Backups and recovery

The `services/backup` image and script prepare a daily custom-format `pg_dump` to S3-compatible storage. They are **not scheduled or tested against Railway**. Production must add a cron service at a documented UTC time, use a separate offsite bucket/account for a copy that survives loss of the Railway project, enforce retention and encryption, and alert on missed dumps. Enable Railway's daily/weekly/monthly volume backups and point-in-time recovery once the Postgres service exists. Restore a dump into a clean, separate database and record recovery time and data age before live launch. Railway's volume snapshots alone cannot recover from deletion of the original project or volume.

## Activation sequence

1. Set a Railway monthly spend cap and verify the current workspace plan; then apply IaC to development and staging. Review the plan for each environment before applying. Keep production empty until the backend and recovery drill pass.
2. Configure Railway database location, private networking, service variables, health checks, domain and budget alerts. Create Clerk development/staging/production instances and connect server-side verification.
3. Run the baseline migration in development/staging, test tenant isolation and transactional room-night allocation, and implement the real API. The present mobile prototype must not connect to live guest data.
4. Enable Railway volume backups and PITR; deploy and schedule the logical backup job with an offsite destination; perform a clean restore drill.
5. Configure GitHub Environment secrets and required production reviewers, deploy staging, run end-to-end hotel workflows and native tests, then promote a reviewed release to production.

Reference: [Railway IaC](https://docs.railway.com/infrastructure-as-code), [Postgres backup and restore](https://docs.railway.com/guides/postgres-backups-restores), [environment isolation](https://docs.railway.com/environments), [private buckets](https://docs.railway.com/storage-buckets), and [Railway pricing](https://docs.railway.com/pricing/plans).
