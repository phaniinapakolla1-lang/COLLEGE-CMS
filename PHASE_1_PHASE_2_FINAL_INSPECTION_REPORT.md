# College ERP v5.8.58 — Phase 1 Re-inspection & Phase 2 Hardening Report

## Scope and safety
- Source baseline: `College_ERP_v5.8.57_Phase1_Phase2_Hardened_Source.zip`.
- Corrected working release: **v5.8.58**.
- Existing application structure and migrations 001–082 are preserved; migration 083 is additive.
- This is a source-level reinspection. No production Supabase SQL, data updates, Git operations, or deployments were performed.
- Selected production target `main_project` remains unchanged.

## Findings corrected in v5.8.58

### Phase 1 — Users & Approvals
1. Admin student creation previously performed several separate database writes after Auth signup. A failure could leave a partially configured student. Added `admin_finalize_student_v1` to finalize profile, department, programme, College Code, active batch, optional section, specializations, admission year, and admission metadata in one database transaction.
2. Admin student creation now captures Direct / TG ICET admission separately from Edit User state. TG ICET requires hall-ticket number and positive rank.
3. Removed the direct `student_profiles` table-update fallback from the Admin create/bulk placement flow. Secure RPC failure now stops the operation.
4. Bulk placement now uses the secure Admin finalization RPC and checks College Code, programme, batch, and optional section consistency before processing.
5. Admin creation retains the Auth user ID in the current UI session so a failed database finalization can be retried against the same Auth account.

### Phase 1 — Academic Setup and promotion
1. Rechecked existing programme, semester, section, batch, subject, faculty assignment, and promotion flows against migrations 056, 063, 065, 070–079 and the current Admin pages.
2. Rechecked the existing programme/semester-dependent subject selectors and lifecycle-safe promotion RPC usage.
3. Added strict faculty-role RPC validation in migration 083: active programme and semester, subject department/programme/semester compatibility, approved faculty/HOD account, and matching department.
4. Preserved the existing section, batch, enrollment history, and promotion architecture. No rebuild or data reset.

### Phase 2 — Admission and governance
1. TG ICET is the only supported ICET path. Hall-ticket number is normalized and unique; rank must be a positive integer.
2. Direct admission must have both ICET fields empty. Migration 083 now enforces that pair explicitly and stops if historical rows need Admin classification rather than silently clearing old rank values.
3. Onboarding Staff now calls `onboarding_finalize_student_v1`. The database finalization transaction validates and persists College Code, programme, existing active batch, optional section, admission type, hall-ticket number and rank. Auth signup remains a separate Supabase Auth operation.
4. The Onboarding Staff screen retains the new Auth user ID in the current session after a database failure and offers a same-email retry path.
5. Active enrollments now require exact programme, College Code and batch identity; NULL identity is not accepted for an active section enrollment. Migration 083 includes a read-only preflight and fails closed if existing rows need reconciliation.
6. Programme-level capacity remains centralized at enrollment writes; there is no section-level override.
7. Faculty roles remain Primary, Co-Teacher and Substitute; only one Primary is permitted per section/subject/semester. Temporary period substitutions remain separate.
8. HOD recommendation remains optional and cannot block Admin promotion.
9. Exam Controller verification is informational and can be updated only by an approved Exam Controller. It does not gate promotion; Admin retains oversight/read-only visibility.

## Automated and static verification

| Check | Result |
|---|---:|
| Automated tests | **131 passed, 0 failed** |
| Frontend `.rpc()` names found in SQL migrations | 76 / 76 matched |
| Broken relative imports | 0 |
| Version metadata | `5.8.58` synchronized in package, VERSION, README, AppShell and changelog |
| SECURITY DEFINER functions in migrations 082–083 missing `search_path` | 0 |
| Destructive `DROP TABLE`, `TRUNCATE`, `DELETE FROM` statements in migrations 080–083 | 0 |

## Not verified — release blockers
1. `npm install` timed out; no `node_modules` or lockfile was available in the supplied source. `npm run build` / full TypeScript build is therefore **not verified**. The global TypeScript check fails on missing React, React Router and Lucide packages; that is not a successful build.
2. Migrations 080–083 have **not** been executed against local PostgreSQL or Supabase staging. Static inspection and text tests do not prove SQL compiles or runs on the target schema.
3. Browser end-to-end tests, live RLS/role matrix, concurrency/load tests for section capacity, and real faculty/HOD/Exam Controller sessions remain outstanding.
4. Auth signup is necessarily separate from the database transaction. A failed finalization can leave an Auth account. The onboarding and single Admin create screens preserve the ID for same-session retry; bulk import reports failures but does not yet provide a dedicated persisted recovery queue across browser refreshes.
5. Migration 083 intentionally fails closed if active enrollments have missing/mismatched programme, College Code or batch identity, or if legacy admission records contain rank/hall-ticket combinations needing Admin classification. Run its read-only preflight and reconcile before applying.
6. Existing programme capacity default is 60 from migration 081. Admin must review and set the correct capacity for each programme before enabling live allocation. Do not assume 60 is the college's approved capacity.
7. HOD recommendation scope currently follows the HOD's department assignment. Confirm whether Aurora's HOD assignments are department-wide or campus-specific during staging role tests.

## Staging verification order
1. Install dependencies from the project package manifest in a clean environment; run `npm test` and `npm run build`.
2. Run the read-only preflights for 080, 081, 082 and 083; review all returned rows.
3. Reconcile any legacy ICET and active enrollment identity gaps without deleting student history.
4. Apply migrations 080, 081, 082, 083 in order to a staging clone only.
5. Verify direct/TG ICET uniqueness, positive rank, Admin and Onboarding Staff creation/edit paths, retry after database failure, bulk assignment, capacity boundary and concurrent enrollment, faculty primary uniqueness, HOD scope, Exam Controller permissions, and promotion without recommendation/verification.
6. Complete browser checks for all Phase 1 and Phase 2 roles before considering production.
7. Obtain explicit approval before applying anything to `main_project`, pushing GitHub changes, or deploying.

## Final assessment
The source-level corrections are implemented and the automated regression suite passes. **This package is a hardened staging candidate, not a production-certified release.** Production remains untouched.
