# Supabase migration source-control reconciliation

**Status: PARTIALLY COMPLETE — production target confirmed; historical migration baseline, backup and staging validation remain outstanding.**

## What was verified

- The current `COLLEGE-CMS` main tree contains 142 tracked paths and has no `supabase/migrations`, `migrations`, `db/migrations`, or `sql/migrations` directory.
- A separate private repository, `phaniinapakolla1-lang/erpfinal`, does contain 57 SQL artifacts under `supabase/migrations` at commit `b014a06b214224a3ca152bbc873e211544cd8fa9`. Its `package.json` identifies application version 5.6.1, whereas the current `COLLEGE-CMS` application is version 5.8.58. The legacy directory also has duplicated numeric prefixes 043–047 because it contains preflight/verification SQL alongside migration scripts. This older repository is a useful historical reference, but its scripts are not yet verified as the complete/current migration chain for `COLLEGE-CMS` or either linked Supabase project. Do not copy them blindly into an active Supabase CLI migration directory or execute them in sequence.
- No migration scripts were copied into the active `supabase/migrations` directory. The current reviewable change remains in `docs/sql/20261219_03_critical_controls.sql` and is not applied.
- A read-only connection to the Supabase project named `phaniinapakolla1-lang's Project` exposed five rows in Supabase-managed migration history:
  - `20261216093457 optimize_submission_read_rls_policies_20261216`
  - `20261216094806 fix_review_student_request_column_names_20261216`
  - `20261216104239 admin_auth_signup_preflight_20261216`
  - `20261216105638 fix_admin_approve_student_code_required_20261216`
  - `20261216105717 canonical_student_code_roll_number_20261216`
- A separate project named `erp final` is also present in the linked Supabase account, but its database could not be inspected with the available connection.
- The application’s production Supabase target is confirmed from Cloudflare Workers Builds configuration: `college-cms` points to `https://rtfocxezjevrmopsddif.supabase.co` (project `rtfocxezjevrmopsddif`). The separate `erpfinal` Worker points at another Supabase project and is not the target of this release.
- The public `erp_schema_migrations` table is a separate application-level registry. An empty registry is not proof that the Supabase schema is empty or that it can be replayed.

A separate private repository, [`phaniinapakolla1-lang/erpfinal`](https://github.com/phaniinapakolla1-lang/erpfinal/tree/b014a06b214224a3ca152bbc873e211544cd8fa9/supabase/migrations), contains 57 SQL files in its `supabase/migrations` directory at commit `b014a06b214224a3ca152bbc873e211544cd8fa9`. Its `package.json` is version 5.6.1. The directory contains versioned scripts through 048 plus preflight/verification scripts; numeric prefixes 043, 044, 045, 046 and 047 are duplicated. The legacy repository is not the current COLLEGE-CMS source tree (version 5.8.58), and the files have not been reconciled against the actual production schema. They are historical reference material, not an executable migration chain for the current application.

No migration files have been fabricated. No legacy scripts have been copied into the active `supabase/migrations` directory or applied to a database. The current reviewed change remains a deployment draft under `docs/sql`.

## Required recovery sequence

1. Production project identity is confirmed from the `college-cms` Cloudflare Worker build configuration. Keep `erpfinal` separate.
2. Take a verified backup and create a staging/restore copy first. A Supabase development branch currently incurs an estimated USD $0.01344/hour and does not copy production data; do not create it without budget approval and a verified backup/restore plan.
3. Link the Supabase CLI to that confirmed project using an operator-controlled database credential.
4. Pull the current remote schema into a baseline migration using the official CLI workflow. Review the generated SQL for extensions, policies, functions, triggers, grants, views and ownership.
5. Compare the local migration list with the remote migration list. Resolve drift only after inspecting the actual schema.
6. Check in the baseline and all recoverable subsequent SQL source. Mark unavailable historic migrations as unrecovered rather than fabricating their contents.
7. Test all future migrations on staging, including role/RLS negative tests, before production.

Typical CLI sequence after project verification:

```bash
supabase login
supabase link --project-ref <verified-project-ref>
supabase db pull
supabase migration list
```

Use `supabase migration repair` only to reconcile migration-history metadata after the schema has already been inspected and applied. It changes migration history; it does not apply the SQL or repair the live schema.

## Current draft SQL

`docs/sql/20261219_03_critical_controls.sql` contains the proposed attendance, correction-request, timetable-history and security changes. It is a reviewed deployment draft, **not yet a source-controlled Supabase migration**, and must not be run until the production target and baseline are verified.

The migration chain is intentionally not labelled complete until this reconciliation is done. Timetable change history in the proposed critical-controls script begins only when its trigger is installed; the change log cannot recreate timetable versions from before that date.
