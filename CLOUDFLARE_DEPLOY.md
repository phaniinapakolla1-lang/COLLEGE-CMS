# Deploying College ERP to Cloudflare Workers

This repository uses **Cloudflare Workers Static Assets**. The current application is deployed to the Worker named `college-cms`:

- Production URL: https://college-cms.phaniinapakolla1.workers.dev
- Wrangler configuration: `wrangler.jsonc`
- Static asset output: `dist/`
- SPA fallback: `assets.not_found_handling = "single-page-application"`
- Production source branch: `main`

The older Worker named `erpfinal` is a separate deployment. The current repository configuration targets `college-cms`; do not deploy to or delete `erpfinal` as part of this release.

## Required production configuration

The frontend reads these Vite build-time variables:

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Confirmed Supabase project API URL |
| `VITE_SUPABASE_ANON_KEY` | Public anon JWT or publishable key for that project |

Create a local `.env.production` file (keep it untracked) with those two entries. The currently selected project URL is:

```text
VITE_SUPABASE_URL=https://rtfocxezjevrmopsddif.supabase.co
VITE_SUPABASE_ANON_KEY=<public anon or publishable key from this same project>
```

You can also provide the variables through the shell environment. The deploy script checks that both are present, rejects placeholders, and rejects Supabase service-role/secret keys before building. Vite embeds these values into the browser JavaScript at build time.

**Never use a Supabase service-role/secret key in a Vite variable.** Only the public anon/publishable key belongs in the browser bundle. Never commit `.env.production`, `.env.local` or any key file.

## Deploy

Requirements: Node.js 22+ and npm.

```bash
npm install
npm test
npm run deploy:cf-workers
```

The deploy script runs the public-key/configuration preflight, builds the TypeScript/Vite application, and then publishes the `dist/` assets with Wrangler to the Worker name in `wrangler.jsonc` (`college-cms`).

The old Cloudflare Pages deploy command has been removed. The connected Cloudflare account has no Pages project for this app; the existing app resources are Workers.

## Verify the release

After deployment, confirm that the Worker version is current and that these paths load:

- `/`
- `/admin`
- `/student/attendance`
- `/manifest.webmanifest`
- `/icon.svg`

Then verify sign-in, password reset, role-specific access and a read-only database screen using test accounts. A successful static build does not prove Supabase connectivity or database RLS behavior.

## Database release boundary

A Worker deployment and a Supabase schema migration are separate operations. Do not deploy application changes that depend on new database policies, triggers or tables until the reviewed SQL has passed tests against a restored staging database and the production backup/restore path is verified. The current migration reconciliation is documented in `docs/DB_MIGRATION_RECONCILIATION.md`.
