# Karibu Stay public website

The official English and Swahili product website is generated as static HTML for the `karibu-stay` Cloudflare Pages project in Mbwana Ally’s account. The staff app, API, PostgreSQL and reference hotel booking proxy remain on Railway.

- Website: https://karibu-stay.pages.dev/karibu/en
- Swahili: https://karibu-stay.pages.dev/karibu/sw
- Staff: https://karibu-stay-production-5151.up.railway.app/

## Alternate public address

On 3 October 2026, the Pages hostname loaded through the in-app browser but HTTPS connections to it timed out from the owner's Mac. Existing Cloudflare Workers hostnames responded normally. The same static release is therefore also served at:

- English: https://karibu-stay-public.mbwanaally1088.workers.dev/karibu/en/
- Swahili: https://karibu-stay-public.mbwanaally1088.workers.dev/karibu/sw/

The Workers address serves the assets directly; it does not redirect visitors or proxy requests to the failing Pages hostname. English and Swahili navigation stays on the address the visitor opened. The HTML keeps the existing Pages canonical URLs to avoid treating the alternate copy as a separate indexed website. Staff sign-in remains on Railway.

Publish the same CI artifact to both hosts. From this directory, extract the approved `karibu-cloudflare-pages` artifact into `dist/`, then deploy the alternate address:

```sh
npx wrangler@4 deploy --config wrangler.worker.jsonc
```

`wrangler.worker.jsonc` exposes only the generated static website. There is no Worker application code, backend binding, private hotel data, or Clerk secret in this deployment. To roll back, deploy the previous approved static artifact using the same command. Pages deployments remain available independently.

## Release

GitHub Validate runs lint, type checking, domain/API/site tests and the Pages build. It saves `karibu-cloudflare-pages` as an artifact. Deploy only the validated commit, from `services/public-web`:

```sh
npm run build:pages
npx wrangler@4 pages deploy dist --project-name karibu-stay --branch main
```

This project uses Direct Upload. Pages publishing is a separate authenticated release step, not an automatic consequence of a Git push. There is no Cloudflare token in the repository or public output. Only public `PRODUCT_SITE_ORIGIN` and `STAFF_WEB_URL` values are supported during the static build. Never copy Railway API or Clerk secrets into Pages.

Railway’s public service redirects the old `/karibu/en`, `/karibu/sw` and root paths when its server-only `PRODUCT_SITE_ORIGIN=https://karibu-stay.pages.dev` variable is set. Its `/en`, `/sw` and booking proxy routes still serve the fictional reference hotel. The reference hotel remains excluded from indexing.

## Verification and rollback

Verify both language pages, root redirect, security headers, sitemap, keyboard-operated product tabs, FAQs and links to staff, Amka Labs and the portfolio. Check My tasks and Team & access on Railway with an authorized owner session. Invitations are actual emails: use the form only for intended recipients.

To roll back, use Cloudflare Pages → `karibu-stay` → Deployments → the previous successful production deployment → Rollback. For the Railway website redirect, unset `PRODUCT_SITE_ORIGIN` to restore its own marketing page. Railway app rollback uses its previous successful deployment. No database migration is part of this UI release.

The hosted staff app still uses Clerk’s development instance; a controlled custom domain and production Clerk instance remain required before onboarding real hotel operations. TZS is the current finance currency; assignment email/push alerts and live payment/OTA provider integrations are not advertised as available.
