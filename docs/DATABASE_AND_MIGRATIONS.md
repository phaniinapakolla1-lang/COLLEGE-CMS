# Database & Migration Operations Guide

## Source of truth
Supabase PostgreSQL is the persistent source of truth. The frontend uses the Supabase JavaScript client and PostgREST, subject to database permissions and RLS.

## Migration inventory
The repository contains numbered migrations beginning with `001_schema.sql` and continuing through `048_assignment_reminder_scheduler.sql`, with some numbering gaps and separate preflight/verification scripts.

Important later migrations:
- `045_v55_programme_hierarchy_foundation.sql` — programme hierarchy foundation.
- `046_v55_programme_aware_operations.sql` — programme-aware operational workflows.
- `047_v55_security_workflow_dashboard.sql` — security, workflow and dashboard safeguards.
- `048_assignment_reminder_scheduler.sql` — scheduled assignment reminders.

## Safe operator procedure
1. Identify the exact Supabase environment.
2. Inspect that database's migration history.
3. Determine which migrations are already applied.
4. Read the candidate migration and dependencies.
5. Run provided preflight/verification SQL where appropriate.
6. Review RLS, grants, function security, constraints and extension requirements.
7. Take an approved backup before production schema changes.
8. Apply only pending, approved migrations.
9. Run verification and test with least-privilege accounts.

Never blindly rerun SQL because it exists in the repository. No migration was executed against the user's live database during this release preparation.

## Migration 048 — assignment reminder scheduler

Purpose: generate in-app reminders for published assignments due soon or recently overdue.

Requirements:
- Supabase PostgreSQL support for `pg_cron`.
- Permission to enable the extension and schedule a job.
- Expected assignment, teaching assignment, enrollment, submission, notification and subject relationships.
- Notification RLS allowing a student to read their own notification only.

The migration creates/replaces `public.v56_generate_assignment_reminders()`, revokes direct execution from `public`, `anon` and `authenticated`, replaces a cron job named `v56-assignment-reminders-hourly`, and schedules it hourly at minute zero.

It is supplied but not applied to the user's live Supabase project. Review target schema and submission status values before applying. If the live schema differs, stop and reconcile rather than forcing the migration.

### Verification after activation
- Confirm `pg_cron` is available.
- Confirm the named job exists in `cron.job`.
- In a controlled test environment, confirm due-soon and recently overdue reminders are created once.
- Confirm submitted assignments stop qualifying and generated reminders are removed.
- Confirm only active enrolled students are targeted.
- Confirm RLS prevents cross-student notification access.
- Inspect cron run history and database logs.

## Calendar data model
`weekly_schedule_slots` is the source for timetable calendar projection. Calendar occurrences are derived from current weekly rows. The release intentionally does not add historical timetable snapshots, effective-dated timetable versions, or a stored row for every occurrence. Assignment deadlines are derived from published assignment records and `due_at`.
