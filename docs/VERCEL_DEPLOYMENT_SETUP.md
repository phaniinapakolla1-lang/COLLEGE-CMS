# Vercel deployment setup

## Current project

The repository `phaniinapakolla1-lang/COLLEGE-CMS` is connected to the Vercel Hobby team project:

- Project: `college-cms`
- Project ID: `prj_Rf1hSrNMsugRcye8ZFlh9yqnwbit`
- Team ID: `team_uPgtHlEbJkxUY3RJItslvrgw`
- Framework: Vite
- Production branch: `main`
- Node.js: `22.x`
- Default production alias: `college-cms-plum.vercel.app`
- No custom domain is attached to this new project.
- SSO protection is enabled for Vercel-owned deployment URLs.

The first deployment was built from the merged ERP code. It returned HTTP 200 for the home page, but direct refreshes at `/admin` and `/student/attendance` initially returned 404. The root `vercel.json` now rewrites SPA paths to `/index.html`. After the rewrite deployment, `/`, `/admin`, `/student/attendance`, `/manifest.webmanifest` and `/icon.svg` all returned HTTP 200. GitHub Actions run #62 also passed the Vercel routing regression test, TypeScript check and production build.

The deployment serves the static app but does **not** yet have a Supabase connection: the environment variable inventory is empty and the built JavaScript includes the `unconfigured.invalid` fallback. Do not use the deployment for real student or faculty workflows until the intended Supabase project and public key are configured and the authentication/RLS smoke tests pass.

## Required frontend environment variables

The app reads these build-time Vite variables:

| Variable | Purpose | Vercel targets |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase project API URL | Preview and Production |
| `VITE_SUPABASE_ANON_KEY` | Public/anon (or publishable) Supabase API key | Preview and Production |

Only a public/anon/publishable key belongs in the browser bundle. Never configure the Supabase service-role key or database password as a Vite variable.

**Current state:** the new Vercel project has no environment variables. The correct Supabase project is not confirmed; two Supabase projects are linked and only one was accessible for read-only database inspection. Do not add credentials until the intended database project is confirmed.

After confirmation, add the variables in Vercel → Project → Settings → Environment Variables for Preview and Production, then trigger a fresh deployment. Because Vite embeds these variables at build time, changing an environment variable does not update an existing deployment.

## Previous Vercel project

A separate Vercel project named `aurorapgcollegeerp.com` remains connected to `phaniinapakolla1-lang/erpfinal`, not this repository. It is an older v5.6.1 code line and had no configured environment variables in the connected account inspection. Do not disconnect, rename, delete, reassign domains, or overwrite it as part of this release.

## Deploy and verify

1. Confirm the Supabase production project and configure the two public frontend variables on the `college-cms` project.
2. Verify Preview and Production use the intended project ref.
3. Let Git integration build the intended branch.
4. Smoke-test:
   - `/`
   - `/admin`
   - `/student/attendance`
   - `/manifest.webmanifest`
   - `/icon.svg`
5. Verify sign-in, a read-only page, a scoped write, logout, and a non-Admin account.
6. Promote only after database/RLS tests pass and the college approves its custom domain.

Vercel build success proves the static app compiles; it does not prove Supabase connectivity or role permissions.
