# College ERP Phase 2 — v5.8.58 Status

## Source-level implementation
- Direct and TG ICET admissions; unique hall-ticket number and positive rank for TG ICET.
- Admin and Onboarding Staff admission fields.
- Onboarding Staff database finalization RPC for profile, campus, programme, batch, optional section and admission data.
- Admin single and bulk student creation use an atomic database finalization RPC after Auth signup.
- Programme-level default section capacity, centrally enforced at enrollment writes.
- Strict active enrollment programme / College Code / batch identity.
- Primary / Co-Teacher / Substitute roles, with one Primary per section-subject-semester and academic-scope validation.
- Optional HOD recommendation; Admin promotion is never gated by it.
- Exam Controller verification is informational, role-restricted, and never gates promotion.

## Verification
- Automated suite: **131 passed, 0 failed**.
- Frontend RPC references: 75/75 matched to SQL migration definitions.
- Broken relative imports: 0.
- Version metadata: 5.8.58 synchronized.
- Full Vite/TypeScript build: not verified because dependency installation timed out and `node_modules` is absent.
- SQL execution on PostgreSQL/Supabase staging: not verified.
- Live RLS, role-based browser workflows, concurrency/load tests: pending.

## Migrations
- 080: ICET rank foundation.
- 081: admission fields, programme capacity, faculty roles and governance fields.
- 082: Admin admission editing and first security hardening.
- 083: atomic onboarding/Admin student creation, strict identity enforcement, academic-scope faculty validation, and null-safe governance checks.
- Read-only preflight for 083: `supabase/preflight/083_phase2_identity_preflight_read_only.sql`.

## Important rollout conditions
1. Run all 080–083 preflights on staging and review the returned rows before applying migrations.
2. Migration 083 stops if active enrollments have missing or mismatched programme, College Code or batch identity.
3. Migration 083 stops if historical admission records need Admin classification. Do not automatically erase old ICET rank data.
4. Admin must review the default section capacity of 60 for every programme before live allocation.
5. Auth signup remains separate from the database transaction. Onboarding and single Admin creation have same-session retry handling; bulk import still needs a persisted recovery queue for failures after Auth signup.
6. Complete staging SQL, RLS, browser/E2E and concurrency verification before production.

No production SQL/data changes, Supabase migration, Git push, or deployment has been performed.
