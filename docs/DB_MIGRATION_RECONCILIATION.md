# Supabase migration source-control reconciliation

**Status: PARTIALLY COMPLETE — production project confirmed; two current incremental migrations are present and applied; historical baseline, backup/restore and staging validation remain outstanding.**

## Verified current state (22 December 2026)

- Repository: `phaniinapakolla1-lang/COLLEGE-CMS`, default branch `main`, inspected HEAD `2b94e83b632d69b69269ce87f4aa36942159095b`.
- Production Supabase project: `rtfocxezjevrmopsddif` (active/healthy, PostgreSQL 17.12).
- The production application target is independently confirmed in the Cloudflare Workers Builds configuration: `college-cms` points to `https://rtfocxezjevrmopsddif.supabase.co` (project `rtfocxezjevrmopsddif`). Keep the separate `erpfinal` Worker and its Supabase project distinct.
- The repository contains two incremental source migrations:
  - `supabase/migrations/20261220044744_private_auth_rpc_and_support_role.sql`
  - `supabase/migrations/20261220044932_revoke_anon_exec_admin_definer_functions.sql`
- The confirmed production project's Supabase migration history contains seven rows. The five earlier rows are:
  - `20261216093457 optimize_submission_read_rls_policies_20261216`
  - `20261216094806 fix_review_student_request_column_names_20261216`
  - `20261216104239 admin_auth_signup_preflight_20261216`
  - `20261216105638 fix_admin_approve_student_code_required_20261216`
  - `20261216105717 canonical_student_code_roll_number_20261216`
- The two current source migrations are also present in production migration history:
  - `20261220044744 private_auth_rpc_and_support_role`
  - `20261220044932 revoke_anon_exec_admin_definer_functions`
- The two current SQL files were inspected in GitHub and correspond by version/name to the two latest remote migration-history rows. This confirms migration-history alignment for these two files only; it does not prove that the full schema is reproducible from the repository.
- The GitHub Actions validation run for the inspected HEAD completed successfully: dependency installation, regression tests, TypeScript/production build, and source ZIP packaging all passed. This is CI evidence, not live role/RLS or browser evidence.

## Historical baseline still missing

The five earlier migration-history entries are not represented by matching source files in the current repository. A separate private repository, `phaniinapakolla1-lang/erpfinal`, contains 57 SQL artifacts at commit `b014a06b214224a3ca152bbc873e211544cd8fa9`. Its application package is version 5.6.1 and its migration directory contains duplicate numeric prefixes 043–047. It is historical reference material, not a verified migration chain for current COLLEGE-CMS or the confirmed production database. Do not copy or replay it blindly.

The public `erp_schema_migrations` table is an application-level registry and is separate from Supabase-managed `supabase_migrations.schema_migrations`. An empty application registry is not proof that the database schema is empty or safe to replay.

## Required recovery sequence

1. Confirm a verified backup/restore point for project `rtfocxezjevrmopsddif`.
2. Obtain an isolated staging project or approved staging restore. Do not test DDL directly on production.
3. Pull the current remote schema using the Supabase CLI against the confirmed project and save the generated baseline for review.
4. Compare the baseline with all seven remote migration-history entries and the two source-controlled incremental migrations.
5. Recover the exact SQL for the five earlier migrations from trusted source/history. If any cannot be recovered, record them as unrecovered; never fabricate SQL to fill the gap.
6. Validate the baseline and all incremental migrations against staging, including role-negative tests, before preparing a production rollout.
7. Only after staging and restore validation, prepare a separately reviewed production migration plan with rollback/forward-repair instructions.

Typical operator CLI sequence after backup and project verification:

```bash
supabase login
supabase link --project-ref rtfocxezjevrmopsddif
supabase db pull
supabase migration list
```

Use `supabase migration repair` only to reconcile migration-history metadata after the actual schema has been inspected and the corresponding changes have been applied. It changes migration history; it does not apply SQL or repair the live schema.

## Current security findings requiring review

The Supabase database linter currently reports warnings including:
- 73 anonymous-executable SECURITY DEFINER functions.
- 150 authenticated-executable SECURITY DEFINER functions.
- Leaked-password protection disabled in Supabase Auth.
- 50 RLS policies with per-row auth initialization-plan warnings.
- 35 multiple-permissive-policy findings.
- 66 foreign keys without covering indexes.
- 35 unused-index findings and five duplicate-index findings.
- Two RLS-enabled tables with no policies: `certificate_sequences` and `login_identifier_rate_limits`.

These are linter findings, not proof that every function or policy is exploitable. Trigger functions, intentional public branding/auth flows, and guarded authenticated RPCs require signature-by-signature review. Do not blanket-revoke grants, remove indexes, or merge policies based only on lint output. In particular, verify the expected service-role-only access to `login_identifier_rate_limits` and the intended access to `certificate_sequences`.

The reviewed migrations already restrict direct browser execution of private identifier-resolution and SMTP-limit RPCs, add the `technical_support` enum value, and revoke anonymous execution from guarded `admin_*` SECURITY DEFINER RPCs while preserving authenticated execution. The second migration aborts if it finds an anonymous-executable Admin SECURITY DEFINER function without one of the recognized caller-check markers. This does not resolve the other linter findings.

## Production change boundary

No further production DDL or Auth configuration change is authorized by this reconciliation document. First establish backup/restore and staging validation, inspect exact function definitions and policy predicates, and then prepare targeted changes. Never reset the project, truncate tables, delete users, or fabricate a historical migration chain.
