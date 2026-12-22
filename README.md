# College ERP

**Application version metadata:** 5.8.58  
**Stack:** React 18 · TypeScript · Vite · Supabase  
**Audit/documentation snapshot:** 17 December 2026

A role-based academic operations system for college setup, admission, student lifecycle, academic delivery, attendance, assignments, evaluation, examinations, results, requests, communication and oversight.

## User roles

- Admin
- HOD
- Faculty
- Student
- Exam Controller
- Onboarding Staff
- Technical Support

## Current canonical documentation

These documents were prepared from the current main-branch source and a read-only live Supabase schema inspection on 17 December 2026.

1. [Complete ERP Operations & User Manual](docs/ERP_COMPLETE_OPERATIONS_MANUAL_2026-12-17.md) — the full operating lifecycle, every current module, roles, cards, filters, buttons, attendance, assignment submission, evaluation, exams, Hall Tickets, prints and exports.
2. [Source Code & UI Inventory](docs/ERP_SOURCE_CODE_AND_UI_INVENTORY_2026-12-17.md) — all 93 tracked files, route/role matrix, component inventory, UI controls, utility functions and database touchpoints.
3. [Live Database, Security & Data Model Audit](docs/ERP_DATABASE_SECURITY_AND_DATA_MODEL_AUDIT_2026-12-17.md) — all 55 public tables, 8 views, 7 enums, function/RLS/trigger counts, key relationships, attendance calculation discrepancy and security findings.
4. [Audit Findings & Recommendations](docs/ERP_AUDIT_FINDINGS_AND_RECOMMENDATIONS_2026-12-17.md) — end-to-end process maps, target operating model, role responsibilities, priority improvements and institutional decisions required.

- [Attendance Mapping & Calculation Review](docs/ATTENDANCE_MAPPING_AND_CALCULATION_FIX_2026-12-17.md)
- [Assignment Analytics Data-Loading Fix](docs/ASSIGNMENT_ANALYTICS_DATA_LOADING_FIX_2026-12-17.md) — canonical data mapping, percentage rule, historical-section handling and regression coverage.
- [Supabase Migration Reconciliation](docs/DB_MIGRATION_RECONCILIATION.md) — the confirmed project and missing historical SQL chain must be reconciled before new migrations are applied.
- [Security Definer Review](docs/SECURITY_DEFINER_REVIEW.md) — initial function grant audit and targeted controls.
- [Role Permission Test Matrix](docs/ROLE_PERMISSION_TEST_MATRIX.md) — required positive and negative tests for each role.
- [Backup & Restore Runbook](docs/OPERATIONS_BACKUP_AND_RESTORE.md) — database, Storage, source and deployment recovery procedure.

- [Cloudflare Workers deployment](CLOUDFLARE_DEPLOY.md) — selected Worker, public Supabase build variables, deployment and smoke checks.

## Supporting project records

- [Project handover](docs/CHATGPT_NEW_CHAT_HANDOVER_2026-12-17.md)
- [Project documentation (historical release snapshot)](docs/PROJECT_DOCUMENTATION.md)
- [User guide (historical snapshot)](docs/USER_GUIDE.md)
- [Technical architecture (historical snapshot)](docs/TECHNICAL_ARCHITECTURE.md)
- [Database and migrations notes (historical snapshot)](docs/DATABASE_AND_MIGRATIONS.md)
- [Local setup and release notes](docs/LOCAL_SETUP_TESTING_RELEASE.md)
- [Changelog](CHANGELOG.md)
- [Phase 1/2 final inspection report](PHASE_1_PHASE_2_FINAL_INSPECTION_REPORT.md)
- [Phase 2 implementation status](PHASE_2_IMPLEMENTATION_STATUS.md)
- [Release verification v5.8.58](RELEASE_VERIFICATION_v5.8.58.md)

Older reports and handover documents are retained for history. They should not override the dated 17 December 2026 manuals and live database audit above.

## Quick start

**Requirements:** Node.js 22 or later and npm.

~~~bash
# Copy .env.example to .env and set the public Supabase URL and anon key
npm install
npm run dev
~~~

To create a production bundle after installing dependencies:

~~~bash
npm run build
~~~

Only public Supabase URL and anon key belong in frontend variables. Never put a Supabase service-role key in a VITE_ variable or commit a local .env file.

### Current source-tree caveats

- The tracked tests directory contains source-level regression tests. They do not replace live Supabase RLS and role-negative tests.
- The tracked tree contains two incremental files under `supabase/migrations/` (private identifier authentication/support role and anonymous Admin RPC hardening). Both are recorded in the confirmed production project's Supabase migration history. The complete historical baseline is still unrecovered; do not infer that these two files constitute the full schema history or replay older scripts without reconciliation.
- The Admin Oversight screen exports selected datasets; it is not a complete database/Auth/storage backup and restore system.
- The fee page stores an external fee portal URL; it does not implement an internal fee ledger or payment processing.
- Timetable entries are recurring weekly slots projected into dates; a complete dated historical timetable snapshot is not currently evidenced.
- Cloudflare Workers deployment targets the existing `college-cms` Worker. `npm run deploy:cf-workers` validates the public Supabase build variables, builds the app, and deploys using `wrangler.jsonc`. See [Cloudflare deployment](CLOUDFLARE_DEPLOY.md).

## Audit boundary

The 17 December 2026 documentation audit was read-only. No tests, build, browser walk-through, migration, production database write or deployment were performed. The audit findings are not a production certification.
