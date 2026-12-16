# Deploying College ERP v5.8.14 to Cloudflare

This build is pre-configured for **Cloudflare Pages** (`public/_redirects`, `public/_headers`) and **Cloudflare Workers Static Assets** (`wrangler.jsonc`).

## Prerequisites
1. Run `supabase/migrations/070_college_code_scoped_sections_unique.sql` in your Supabase SQL Editor so `department_college_codes`, `batches.college_code_id`, and per-College-Code section uniqueness are active.
2. Have your Supabase project URL (`VITE_SUPABASE_URL`) and anon key (`VITE_SUPABASE_ANON_KEY`) ready.

## Option A — Cloudflare Pages (Recommended via GitHub)
1. Push this repository to GitHub (or upload via Cloudflare Dashboard -> **Workers & Pages** -> **Create** -> **Pages**).
2. Configure build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** `NODE_VERSION = 20` (optional env var if default is older)
3. Add Environment Variables (Production & Preview):
   - `VITE_SUPABASE_URL` = your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase anon key
4. Deploy. `public/_redirects` handles SPA client-side routing (`/* /index.html 200`) and `public/_headers` applies HSTS, CSP, and immutable `/assets/*` caching automatically.

## Option B — Direct CLI Deploy (Wrangler)
```bash
npm install
# Create .env.production with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run deploy:cf-pages
# Or deploy via Cloudflare Workers Static Assets using wrangler.jsonc:
npm run deploy:cf-workers
```
