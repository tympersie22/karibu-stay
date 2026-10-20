# Karibu Stay infrastructure

## Production state — 20 October 2026

- Staff web: [karibu-stay-production-5151.up.railway.app](https://karibu-stay-production-5151.up.railway.app/) serves the hosted Clerk sign-in and the bilingual hotel workspace from `main`.
- API: [production-api-production-5410.up.railway.app](https://production-api-production-5410.up.railway.app/ready) runs the production migrations before deploy and exposes `/ready` as its deployment health check.
- Public web: [production-public-web-production.up.railway.app](https://production-public-web-production.up.railway.app/en) publishes the bilingual, no-index reference site for The Quiet Stay.
- Data: production has an isolated PostgreSQL 18 service. The Quiet Stay is explicitly fictional and contains synthetic rooms, reservations, folios, refunds, maintenance, reconciliation, OTA and reporting records.
- Backups: `production-backup` runs at 00:00 UTC every day and uploads a custom-format logical dump to the private `production-backups` bucket. Railway reports successful daily runs from 9–20 October. Run `575ab4b6-8397-4212-a066-004888cf8628` on 20 October restored all 11 migrations and 36 application tables into a clean temporary cluster in 1 second, then uploaded the verified archive. A failed restore prevents that run from reporting success.
- Source: production deploys reviewed `main`; GitHub validation passed for the production commits.

The staff and API currently use the Clerk development instance so the synthetic owner can complete hosted verification. Clerk rejected `railway.app` as a production application domain. A domain controlled by the operator is required before cloning/configuring the Clerk production instance.

Railway PITR was enabled on the production PostgreSQL service on 20 October. Its private archive bucket is wired, the initial full pgBackRest backup completed successfully in 24.6 seconds, and WAL archive pushes are succeeding. The independent verified logical backup remains active as the portable layer. Railway rejected daily/weekly volume-snapshot scheduling because the workspace is on Hobby and snapshots require Pro; no snapshot schedule or extra charge was created. Independent failure notifications still need configuration. Project usage must continue to be monitored against the authorized US$50/month ceiling.

No real hotel has been enrolled and no real guest or payment data is authorized. The Quiet Stay must remain visibly fictional until an authorized operator approves data hosting, retention, privacy, payment and fiscal arrangements.

## Historical baseline — 1 October 2026

## Provider decision

| Concern                        | Provider                                                  | Reason and boundary                                                                                                                                                                       |
| ------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API hosting                    | Railway, Node 22 Docker service                           | Role-checked hotel operations are deployed in development and staging. Clerk sign-in through a real staff account remains to be proven.                                                   |
| Database                       | Railway PostgreSQL, one per environment                   | Development and staging are provisioned. New migrations add rooms, reservations, append-only folios and audit records. Production is not provisioned.                                     |
| Staff authentication           | Clerk                                                     | The development instance is invite-only. Staging currently shares its development issuer; production needs its own instance and verified administrator.                                   |
| Property files                 | Railway private S3-compatible bucket, one per environment | Development and staging buckets exist in Amsterdam. No guest upload endpoint exists yet.                                                                                                  |
| Mobile distribution            | Expo EAS                                                  | Internal preview stays on fictional data; production remains gated until live controls pass.                                                                                              |
| Source and CI                  | Private GitHub repository + GitHub Actions                | Validation runs on pull requests and main. Railway GitHub sources can deploy reviewed branches to non-production environments; production promotion still needs a tested, gated pipeline. |
| Public booking-request website | Railway, separate service and domain                      | Server-rendered bilingual site exists in `services/public-web` with SEO and a booking-request flow; it is not deployed or authorized for real guests.                                     |

Railway project ID: `bfe6830e-41a4-4c18-88c9-09116c23bba0` in `tympersie22's Projects`. Environments: development `655bd948-6d97-4491-a4fd-83c08fcd0255`, staging `e12a2db7-d2b3-4b9b-9ac3-19e941566417`, production `2812a6ac-68e7-40af-a3c7-711d1fd2c8d6`.

Railway's Amsterdam region is the provisional location for property files. The database and API currently use Railway's US West default region. These locations are not approved for real Mainland or Zanzibar guest records. Confirm the operator's authority, data location, retention and cross-border handling before onboarding.

## Deployment path

The single Railway IaC file is `.railway/railway.ts`. Its development and staging plans were applied, each adding Postgres, a private bucket and API. Its production plan has not been applied; it preserves the existing `karibu-stay` web service. New Railway services use IaC; the deprecated `railway.json` format was removed.

The web service builds the root Expo app with `npm run build` (`expo export --platform web`), producing `dist/` for Railpack's static-site Caddy server. `EXPO_PUBLIC_APP_MODE=production` is set on the production service, so every exported route shows the setup gate. The initial Railpack build failed because no `build` script generated `dist/`; commit `30be720` fixed it. The replacement deployment succeeded and both `/` and `/stays` returned HTTP 200 with the gate. This is a holding page, not the staff PMS.

The API source is `services/api`. This branch adds Clerk JWT verification, property-scoped roles, rooms, reservations, check-in/out, housekeeping, external payment/refund recording, rate calendars, maintenance tickets, reconciliation batches, OTA imports, reports, booking inquiries, folios and audit events. PostgreSQL's room/date exclusion constraint prevents concurrent double bookings. Railway's pre-deploy command applies numbered SQL migrations under an advisory lock and checks their hashes. The CLI upload path failed during Railpack preparation because it did not match the GitHub source root directory. Switching development and staging to this branch's GitHub source deployed successfully; both public `/ready` endpoints return HTTP 200 and protected `/v1/me` returns HTTP 401 without a token.

Migration `004_hotel_operations.sql` deployed successfully to development and staging from commit `e96c939`; both `/ready` endpoints return 200 and the new public-site route returns `site_not_found` for an unpublished slug. GitHub CI passes the expanded PostgreSQL and public-site tests. The separate public website is built and tested locally but requires its own Railway service and origin/domain; it must not be deployed as part of the authenticated staff web app. A published property additionally requires `PUBLIC_SITE_PUBLISHING_ENABLED=true`, `PUBLIC_INQUIRIES_ENABLED=true` and a strong matching `PUBLIC_BOOKING_PROXY_TOKEN` on the API and public site. Leave these unset in production until operator approval and abuse controls are reviewed.

Development API: [api-development-fe53.up.railway.app](https://api-development-fe53.up.railway.app/ready). Staging API: [api-staging-b01f.up.railway.app](https://api-staging-b01f.up.railway.app/ready). These are test endpoints; no hotel membership has been assigned there.

A configured iOS Release build compiled and opened on the iPhone 17 Pro simulator. The `e2e/maestro/live-staff-sign-in.yaml` flow passed English/Kiswahili switching. The native button opens Clerk's hosted sign-in page, which Clerk currently presents in English; the native login flow needs a bilingual solution before claiming full localization. The development-user invitation is pending acceptance, so no signed-in hotel workflow has been tested yet.

A desktop-first staff web workspace is now in `src/live/LiveStaffApp.web.tsx` on this branch. It renders a bilingual sign-in, daily overview, reservation and folio views, room readiness, and external-payment recording from the same protected API. It is a reviewable build candidate, **not deployed** to the public site. Its signed-out English and Kiswahili screens were inspected in a local production-mode export. Signed-in browser flows still require an active Clerk test identity and synthetic property assignment; no active user appears in the development instance. The native UI continues to use `LiveStaffApp.tsx`.

The GitHub validation workflow runs Expo typechecking/lint/tests, API integration tests against PostgreSQL 17, and public-site SSR/proxy tests on pull requests and main. The API integration suite also exercises the actual public-web → API request path with synthetic data. The previous manual deploy workflow was removed after its local-upload method failed; it must be replaced with a verified promotion pipeline before production API launch. Keep production deployment behind required GitHub reviewers. No deployment token is stored in source.

## Secrets and access

- Keep `DATABASE_URL` as a Railway reference from the environment's Postgres service to its API. Never expose it with `EXPO_PUBLIC_`.
- The development and staging APIs have the Clerk development issuer and public verification key as Railway variables. Put any future Clerk secret keys, webhook signing secrets, file-bucket credentials and payment/messaging credentials in server-side Railway variables. Use distinct credentials for production.
- The mobile app may contain only public API base URLs and Clerk publishable keys. Require API-side JWT verification and organization/property membership for every protected request.
- Store one scoped Railway project token per GitHub Environment for CI deployment. Restrict production deploy approval and keep mobile signing keys in EAS credential storage.
- Do not send guest records, identity scans, payment details or fiscal data to the current AsyncStorage demo.

## Backups and recovery

The `services/backup` image takes a custom-format `pg_dump`, validates its catalog, restores it into a new temporary PostgreSQL cluster inside the isolated cron container, checks the migration ledger and required application tables, and only then uploads it to private S3-compatible storage. The temporary cluster listens only on its private Unix socket and is deleted when the job exits. CI exercises the same dump-and-restore path against a migrated PostgreSQL service. This proves logical restorability without writing to production.

This is the portable logical-backup layer. PITR is active with four retained full backup cycles and daily differential backups managed by Railway's pgBackRest configuration. Native volume snapshots require a Pro upgrade; a documented retention decision for logical dumps and independent failure notifications still need approval for a real hotel. Railway's volume snapshots alone cannot recover from deletion of the original project or volume, while the current logical-backup bucket is still inside the same Railway project.

## Activation sequence

1. Create an authorized development test identity, assign only a synthetic property, and test complete Clerk sign-in and hotel workflows on both deployed APIs.
2. Establish a project-specific US$50/month forecast and alert. Railway's CLI usage limit is workspace-wide and would affect unrelated projects, so a workspace hard cap is not a safe substitute.
3. Create a separate Clerk production instance, require MFA for privileged roles, validate all staff-access flows and build a gated production promotion path.
4. Choose an approved data location, decide whether to upgrade to Pro for native volume snapshots, configure independent alerts, and approve the logical-backup retention policy. PITR and the automated clean logical restore drill are active.
5. Obtain an authorized pilot operator and Mainland/Zanzibar privacy/fiscal review, then run full native iOS/Android, accessibility and reconciliation tests before recording real stays.

Reference: [Railway IaC](https://docs.railway.com/infrastructure-as-code), [Postgres backup and restore](https://docs.railway.com/guides/postgres-backups-restores), [environment isolation](https://docs.railway.com/environments), [private buckets](https://docs.railway.com/storage-buckets), and [Railway pricing](https://docs.railway.com/pricing/plans).

## Release gate, 1 October 2026

The current API and web UI are an authenticated **pilot foundation**, not a complete production hotel management system. Before directing hotel staff or guests to it:

1. Activate a development Clerk user and assign a fictional test property. Prove web and native sign-in, property isolation, reservation, check-in, payment and checkout against the deployed development API. The user invitation is still pending; the alternative dashboard Create User flow requires the account owner to enter a password.
2. Validate the new rate, refund, reconciliation, maintenance, OTA CSV, report and booking-request workflows with a signed-in synthetic staff user against deployed development and staging. Connect approved payment and OTA providers, complete staff administration, and build official TRA/ZRA fiscal issuance only after the operator's tax configuration and authority/provider approval. Current documents are commercial snapshots, not receipts.
3. Provision an isolated production Clerk instance, Railway API/PostgreSQL/bucket, backups and alerts. Exercise a clean restore and a reviewed deployment/rollback path. The production web service currently has no production API or database.
4. Obtain an authorized Serena Hotels decision-maker and written Mainland/Zanzibar data-hosting and fiscal review for the actual operator. Current Railway US West API/database and Amsterdam bucket are provisional for test data only.
5. Complete desktop/mobile-browser accessibility and full iOS/Android flows. The new web UI has passed a static export, typecheck, lint and signed-out visual review; signed-in operational UI has not yet been verified in a browser.

## Production rollback runbook

1. Identify the last successful deployment for the affected production service in Railway and record the failing deployment ID and commit SHA.
2. Redeploy the previous successful image from Railway's deployment history. Do not reverse database migrations in place; the migrations are additive and hash-checked.
3. Verify the API `/ready` response, the public `/health` response, staff sign-in, and one read-only property workspace request before reopening traffic.
4. If data was changed incorrectly, stop writes, preserve the current database, and restore the newest verified logical dump into a separate PostgreSQL service. Compare migration hashes and reference-property counts before changing any service connection.
5. Repoint only the affected service, verify it, and keep the former database and deployment available until the incident review is complete.

The production public site and API were verified after independent deployment, and Railway retains successful deployment history for the current and previous commits. The backup job validates and restores every new logical archive into a clean temporary database before upload. A destructive restore has never been performed against the production database.

Railway showed `$0.0624` current metered usage for the Karibu Stay project in the billing period ending 18 October 2026 when checked on 1 October. This is **not** a projected production monthly cost or proof that the US$50/month ceiling will hold after adding production resources, backups and traffic. The CLI usage hard cap is workspace-wide and would also affect other projects in the same workspace; use project-level monitoring before deciding whether the production footprint fits the limit.
