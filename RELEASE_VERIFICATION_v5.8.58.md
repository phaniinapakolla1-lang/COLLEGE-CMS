# College ERP v5.8.58 — Integrated Release Verification

## Included in this package
- Existing College ERP source and feature set preserved.
- Phase 1/2 admission, onboarding, programme capacity, teaching-role, HOD recommendation, and Exam Controller verification workflows.
- Shared programme/intake batch identity across campuses; campus matching remains enforced between a student's profile and the destination section.
- Migration 084 duplicate preflight remains fail-closed and does not merge or delete legacy records.
- Migration 084 now records its migration-registry entry inside the same transaction as the schema/index changes.
- Removed an obsolete temporary migration file from the release package.

## Verification results

| Check | Result |
|---|---|
| Automated Node test suite | 136 passed, 0 failed |
| Shared-batch migration transaction regression | Passed |
| Build (`npm run build`) | Blocked: dependencies could not be installed; React, React Router and Lucide packages/types are unavailable |
| Supabase migrations 080–084 executed on staging | Not performed |
| Browser/E2E, live RLS role matrix, concurrency | Not performed |
| Production database changes from this release | None |
| GitHub push from this release | Not performed |

## Deployment gate
This is a source-verified staging candidate, not a production-certified build. Install dependencies in a network-enabled clean environment, run `npm run build`, apply migrations 080–084 to a staging clone after reviewing all read-only preflights, and complete browser/RLS/concurrency checks. Do not apply migrations to production until those gates pass and production migration state is reviewed.

## Data reset note
The user separately ran a public-schema TRUNCATE cleanup on the selected Supabase project. That operation removed public table rows, including the migration registry rows. It did not constitute a migration rollout. Reconcile the actual schema against migrations before applying any pending migration; do not assume that an empty migration registry means all migrations are unapplied or safe to replay.
