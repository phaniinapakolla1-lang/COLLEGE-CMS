# College ERP — New Chat Project Handover
Last checked: 17 December 2026 (Asia/Kolkata)
Repository: https://github.com/phaniinapakolla1-lang/COLLEGE-CMS
Default branch: main
Application source baseline at handover: 7a80c5121b8782ec6a64ea51161c35275c0ef312 (the handover document was then added in docs-only commit a0279396d9ecc0d2308bef7a86775d3607b9b122)
Package version: 5.8.58

## 1. Purpose of this file

This is the continuity record for a new ChatGPT conversation. Read this before editing code, SQL, deployment configuration, or data. The user wants work to continue on the existing College ERP project, not a rewrite or a new starter application.

## 2. Repository and full-source access

The repository is public. The full source archive for the current main branch is:

https://github.com/phaniinapakolla1-lang/COLLEGE-CMS/archive/refs/heads/main.zip

Repository browser:
https://github.com/phaniinapakolla1-lang/COLLEGE-CMS

Clone:
    git clone https://github.com/phaniinapakolla1-lang/COLLEGE-CMS.git
    cd COLLEGE-CMS
    git checkout main

At the checked HEAD the repository tree had 92 tracked files, 64 files under src/, and 109 tree entries including directories. The ZIP archive from GitHub is the full repository snapshot, not only the React src directory. It includes docs, scripts, public assets, package metadata and config. It deliberately does not include a local .env file or production secrets.

Do not ask the user to paste the entire source into chat. Have them attach the GitHub ZIP to the new chat, or work from the connected GitHub repository and inspect current main before making edits.

## 3. Product overview and technology

College ERP is a role-based academic management system for:
- Admin
- HOD
- Faculty
- Student
- Exam Controller
- Onboarding staff (also present in the live database user_role enum)

Frontend:
- React 18
- TypeScript 5.6
- Vite 6
- React Router 6
- lucide-react
- ExcelJS

Backend:
- Supabase Auth
- Supabase PostgreSQL
- PostgREST / Supabase JavaScript client
- PostgreSQL Row Level Security, grants, triggers and RPC functions
- Google Drive URLs/metadata for assignment documents (the ERP does not bundle private Drive file contents)

The package currently requires Node.js >=22. Package scripts:
- npm run dev
- npm test
- npm run build (tsc && vite build)
- npm run preview
- npm run deploy:cf-pages (build then deploys Cloudflare Pages project erpfinal)
- npm run deploy:cf-workers (build then Wrangler deploys the Worker named by wrangler.jsonc)

## 4. Safe local setup

1. Install Node.js 22 or later.
2. Clone the repository or extract the GitHub main ZIP.
3. Copy .env.example to .env.
4. Set only:
   VITE_SUPABASE_URL
   VITE_SUPABASE_ANON_KEY
5. Run npm install.
6. Run npm test and npm run build.
7. Run npm run dev and test the role workflows locally.

Never put the Supabase service-role key in a VITE_ variable, frontend source, GitHub, or a chat attachment. Never commit .env. The anon key is intended for frontend use with RLS; it is not a substitute for RLS.

Important test caveat: in the checked repository tree there was no tests/ directory, while package.json has a test script pointing to tests/*.test.mjs. Confirm whether this is still true on the current branch before describing npm test as passing. Do not rely on old test counts from stale handover documents.

## 5. Important architecture and code entry points

- src/main.tsx — React bootstrap, device view setup, global error reporting initialization.
- src/App.tsx — routes, role guards, React error boundary.
- src/contexts/AuthContext.tsx — authenticated profile and role context.
- src/contexts/SemesterContext.tsx — selected semester and class section.
- src/lib/supabase.ts — Supabase client, query wrapper, pagination and shared helpers.
- src/lib/errorReporting.ts — global browser/Promise/React/API error reporting.
- src/lib/dates.ts — local date helpers.
- src/lib/periods.ts — class periods.
- src/pages/admin/AdminAcademicSetupPage.tsx — Academic Setup, section setup and cohort promotion.
- src/pages/shared/AttendanceReportsPage.tsx — Admin attendance bulk reports, date/month registers, export/print.
- src/pages/faculty/FacultyDashboard.tsx — Faculty dashboard, classes, attendance and assignments.
- src/pages/student/StudentPortal.tsx — Student dashboard, attendance, assignments and marks.
- src/pages/shared/CalendarAndSettings.tsx — Interactive Academic Calendar, notifications and settings.
- src/components/UpcomingCalendarWidget.tsx — compact upcoming events widget.
- src/components/PromotionGovernancePanel.tsx — HOD recommendation / Exam Controller verification presentation.
- src/lib/attendanceReportUtils.ts — attendance aggregation and monthly register calculations.
- src/lib/calendarUtils.ts — calendar filtering, date spans and source loading.
- src/components/GlobalQueryStatusPopup.tsx — global request error notice UI.
- docs/problem_reports_insert_policy.sql — INSERT RLS policy for user-submitted technical issue reports.

Database authorization is authoritative. Frontend role guards and hidden buttons are UX controls only; never weaken RLS/RPC checks to work around a UI mismatch.

## 6. Current attendance work committed to main

The current main branch includes the following attendance work. These are source changes, not a confirmation that a production build or browser test passed.

### Admin attendance reports
File: src/pages/shared/AttendanceReportsPage.tsx
- Bulk student matrix, by-student, by-class, by-subject, daily/date and monthly-register views.
- Department, class/section, subject, student/roll/HTN, date range, shortage and eligibility-band filters.
- Monthly day-by-day register with Present, Late, Absent and OD counts.
- Excel/CSV exports and A4 print modes.
- Pagination uses fetchAllRows in the report load path.
- Current additions are responsive layout hooks/classes for phone layouts and horizontally scrollable report tabs/tables.

Commit: e72b9f5e20fb086fd4a743d7c784bebfd104ee66

### Faculty attendance
File: src/pages/faculty/FacultyDashboard.tsx
- Search by student name or roll.
- Attendance status filter: all, present, absent, late, OD.
- Per-student compact status selector.
- Bulk Present/Absent/Late actions apply only to currently filtered/visible students.
- Approved OD status is protected from normal bulk status changes.
- Live totals and visible count.
- Save Attendance and CSV export retained.
- Responsive roster toolbar/mobile styles.

Commit: ab65a0d958f162eb7c7917178a21a390e8b65e75

### Student attendance month view
File: src/pages/student/StudentPortal.tsx
- Compact calendar cells show number of attendance sessions and P/OD, Late, Absent indicators instead of long subject labels in every date.
- Selecting a date opens a detail panel below the calendar.
- Dropdown options: Attendance; Today’s schedule; Events & holidays; Notices & deadlines.
- Attendance view shows selected-date subject, period and status.
- Schedule loads weekly_schedule_slots for the selected day of week and selected class section.
- Events are read from calendar_events and scoped by class section / department where those fields are present.
- "Notices & deadlines" currently filters calendar_events where event_type is class_note. It does not yet query the separate announcements table or notifications table.
- The displayed schedule is based on the current weekly timetable projection. There is no effective-dated historical timetable snapshot. Do not tell users it represents a historically frozen timetable for a past date.
- This UI is in StudentAttendancePage only; the student dashboard is not supposed to contain this month-view detail logic.

Latest placement fix: 7a80c5121b8782ec6a64ea51161c35275c0ef312
Earlier student calendar UI commit: dd01403a5cc29bfe23ed291b13849366064a3649

### Shared academic calendar
File: src/pages/shared/CalendarAndSettings.tsx
- Existing source, event-type, date-range and text filters.
- Month/year direct selectors and existing month/week/day/agenda/history modes.
- Responsive layout hooks for stacked calendar/details and scrollable filters on phones.
- Calendar timetable items are derived from weekly_schedule_slots and projected into future dates; they are not individually persisted as occurrence records.
- Published assignment due dates are derived from assignment data.
- No historical timetable version archive is implemented.

Commit: 4185cc0b1ab8c8226027a366076fd3b62c2d3a3c

### Shared responsive styles
File: src/styles/theme.css
Includes student attendance month view, faculty roster, admin report and shared calendar mobile styling.
Commit: 6a842c75d16e03bc6f8009d5c414d1b824cb75e4

## 7. Promotion workflow and permissions

- Admin cohort promotion remains under Academic Setup -> Batches & Sections -> Batches & Promotion (label may vary slightly).
- HOD recommendation and Exam Controller verification are optional information and are not promotion gates.
- Admin's promotion governance panel is read-only and integrated into the cohort promotion area as an expandable "Optional promotion review" section.
- Exam Controller owns the editable verification action.
- RPC exam_controller_set_promotion_verification_v1 intentionally requires an approved Exam Controller. Do not broaden this RPC to admins unless the user and a reviewed authorization design explicitly request that.
- The earlier bug was an admin page rendering editable Exam Controller controls. The UI was changed so Admin sees read-only state, while the Exam Controller portal retains editing.

Relevant commits:
- Original mode fix: b1da85f716ca92f865dbf1f77d4c9e748dc5930e
- Collapsible admin review: 564fbed37e467f82f13be234218f7c2d12e3ecc7
- Integrate into cohort promotion: 9b5176e1cce0fe6fcf1636b6046add3728d907fc
- Keep Exam Controller controls separate: 2a71dd216179ed1f5c1ac57238d05025779fde4d

## 8. Technical error reporting

- src/lib/errorReporting.ts listens for browser runtime errors, unhandled promise rejections, React render errors, script/style resource failures and errors emitted from the Supabase request wrapper.
- Reports are inserted into public.problem_reports as category bug for an authenticated, approved user.
- Diagnostics are sanitized to redact common token/password patterns and email strings. Request bodies, form values, cookies and passwords are intentionally not collected.
- Duplicate fingerprints are throttled client-side.
- The global query status component no longer displays routine successful write pop-ups; important request errors remain visible.
- Student assignment submission includes a deliberate Yes, submit / Not yet confirmation.
- The support inbox subtitle was updated to mention automatic technical errors.

The one-time RLS policy file is in the repo: docs/problem_reports_insert_policy.sql.
A live database inspection on 17 Dec 2026 confirmed policy pr_insert_own_approved exists on public.problem_reports for INSERT to authenticated, alongside pr_select and pr_update_admin. Therefore it was already applied at the time of this handover; do not reapply blindly. Verify before any further policy changes.

Potential future hardening: review the error-report queue behavior if reports are generated while a report insert is already in progress or if an insert fails. Do not send secret request payloads to the report inbox.

## 9. Live Supabase environment — observed state

Project ref: rtfocxezjevrmopsddif
The project is used as production in the user's ERP workflow. Use read-only introspection first. Never apply destructive SQL, reset tables, delete auth users, or alter RLS without a precise request and a migration/rollback plan.

Latest read-only catalog counts observed during handover:
- 55 public base tables
- 8 public views
- 169 public functions
- 7 public enum types
- 138 public RLS policies
- 110 entries in information_schema.triggers
- public.problem_reports exists
- public.erp_schema_migrations exists but returned no rows in the latest query
- supabase_migrations.schema_migrations exists and recent records include:
  20261216105717 canonical_student_code_roll_number_20261216
  20261216105638 fix_admin_approve_student_code_required_20261216
  20261216104239 admin_auth_signup_preflight_20261216
  20261216094806 fix_review_student_request_column_names_20261216
  20261216093457 optimize_submission_read_rls_policies_20261216

Live enum types observed:
- account_status: pending, approved, rejected, disabled
- assignment_state: draft, published, closed, archived
- attendance_status: present, absent, late, od
- evaluation_status: not_evaluated, draft, evaluated, published
- session_status: conducted, cancelled
- submission_status: not_submitted, submitted, late, under_evaluation, evaluated, resubmission_requested
- user_role: admin, hod, faculty, student, exam_controller, onboarding_staff

Core tables include profiles, student_profiles, faculty_profiles, academic_years, programs, departments, semesters, specializations, batches, college_codes, department_college_codes, class_sections, class_section_subjects, teaching_assignments, enrollments, weekly_schedule_slots, attendance_sessions, attendance_records, attendance_corrections, attendance_correction_requests, assignments, submissions, submission_versions, evaluations, exam_cycles, exam_registrations, exam_results, exam_hall_tickets, exam_rooms, exam_seating_allocations, exam_eligibility, calendar_events, announcements, notifications, student_requests, resubmission_requests, revaluation_requests, period_substitutions, problem_reports, audit_logs and more.

These are live inspection observations, not a dump of student data. Recheck counts/migrations when continuing because the DB can change.

Previous recorded schema audit (older than this live count): 43 tables, 62 functions, 7 enums, 15 non-internal triggers, 119 policies and 3 views. Prefer the newer live count above.

## 10. Live Cloudflare / deployment caution

Cloudflare account identifier: 819ec1370ebd3d1f46842a127226d074
Active Worker name observed: college-cms
Most recent active Worker deployment observed: 16 Dec 2026 19:47:34 UTC (17 Dec 2026 01:17:34 IST), version number 24.
Deployed version ID: a7a0d923-2655-4f15-8985-c45c2f306680

Source main HEAD at handover was committed at 16 Dec 2026 20:01:09 UTC (17 Dec 2026 01:31:09 IST), therefore the latest source is newer than that observed active Worker deployment. Do not claim the latest attendance/calendar changes are live.

Critical mismatch:
- wrangler.jsonc currently has name = erpfinal.
- The active Worker observed is college-cms.
- npm run deploy:cf-workers blindly runs wrangler deploy and will target the name in wrangler.jsonc, which is not the active Worker.
- npm run deploy:cf-pages targets Pages project erpfinal.
Do not run either deployment script blindly. Confirm the intended target, environment bindings/assets and rollback plan first. The build must pass before deployment.

## 11. Important repository/documentation mismatches

The current main Git tree contained no supabase/ directory and no tests/ directory. There are documentation files that refer to numbered migration sources up to 048 and to SQL migrations 070–083, but those SQL files are not present in this checked main snapshot. The live Supabase database does have migration-history records. Treat docs as context, not a substitute for the actual migration SQL. Ask for the relevant migration ZIP/SQL or recover the exact intended migration source before editing database schema.

Other documentation is older than current source:
- README references prior release notes/documentation and is version-stale.
- TECHNICAL_ARCHITECTURE doc title describes v5.6.0.
- CLOUDFLARE_DEPLOY.md describes v5.8.14 and mentions Node 20, while package.json currently requires Node >=22.
- package.json version remains 5.8.58.
- Do not bump product version or rewrite docs unless asked; first establish the intended release/versioning rule.

## 12. Current verification status

Not confirmed at handover:
- npm install
- npm test against the current main tree
- npm run build
- browser/device testing
- Supabase integration tests across all roles
- RLS/RPC adversarial authorization tests
- new attendance/calendar screens on an actual phone
- production deploy of source commits after 2026-12-16 19:47:34 UTC

GitHub commit statuses and workflow runs for the recent changes were empty. Cloudflare Worker version 24 is older than current main HEAD. Always be honest about tested vs. untested behavior.

## 13. Recommended next work order

1. Download/attach the GitHub main ZIP and keep the repository at current main HEAD.
2. Run npm install, npm test and npm run build using Node 22+. Resolve compile/test failures before further UI work.
3. Finish verification of the student selected-date calendar:
   - confirm the selected date and timezone boundary;
   - validate timetable rows for selected day;
   - distinguish actual announcements/notices from class_note calendar events;
   - ensure section/department filtering cannot leak another student's or department's details;
   - decide how past dates should display because weekly_schedule_slots is the current timetable, not historical timetable history.
4. Test faculty attendance in desktop and phone widths:
   - search and status filter;
   - bulk actions only affect filtered visible non-OD students;
   - OD remains unchanged;
   - save, reopen and confirm existing session statuses persist;
   - cancelled session behavior;
   - do not add default-present bulk behavior without explicit review.
5. Test admin daily/monthly attendance reports, large pagination, export and A4 print on realistic datasets.
6. Test shared academic calendar month/week/day/agenda/history, event filters and phone layout.
7. Review the technical error reporting queue and ensure reporting failures never break the ERP.
8. Confirm the Cloudflare target and production configuration; resolve erpfinal vs college-cms before deploying.
9. Only after build and role-based tests pass, prepare a deployment/rollback plan.
10. For any DB changes, inspect the live schema and migration history, request/recover the exact SQL source, use read-only preflight first, stage before production and provide rollback SQL where safe.

## 14. Working rules for the next chat

- Continue the existing COLLEGE-CMS repository; do not generate a new project or replace the current architecture.
- Start by fetching the latest main branch files and comparing with the handover SHA.
- Preserve existing features, authorization, RLS, data history and user workflows.
- Do not drop/truncate tables, reset Supabase, delete users, or broadly grant privileges.
- Do not guess column names or RPC signatures; inspect the real database definitions first.
- Do not deploy to erpfinal by mistake. The live Worker name observed was college-cms.
- Do not claim build, browser test, SQL execution or deployment unless it was actually performed.
- Prefer small, coherent commits with clear messages and verify each commit.
- Return a downloadable source archive/link and a concise list of exact commits after changes.
- The user prefers simple, direct practical explanations and expects the existing project to be preserved.

## 15. Start-here request for the next chat

Read this handover and the uploaded current source ZIP. Verify that current main contains application source baseline 7a80c5121b8782ec6a64ea51161c35275c0ef312 and the docs-only handover commit a0279396d9ecc0d2308bef7a86775d3607b9b122. Inspect the attendance/calendar changes and deployment mismatch. First run or guide local Node 22 setup, npm install, npm test and npm run build; do not deploy until the build and target are verified. Then continue the user's next requested College ERP improvement in the existing source.
