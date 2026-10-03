# Karibu Stay public website

The official English and Swahili product website is generated as static HTML for the `karibu-stay` Cloudflare Pages project in Mbwana Ally’s account. The staff app, API, PostgreSQL and reference hotel booking proxy remain on Railway.

- Website: https://karibu-stay.pages.dev/karibu/en
- Swahili: https://karibu-stay.pages.dev/karibu/sw
- Staff: https://karibu-stay-production-5151.up.railway.app/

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
