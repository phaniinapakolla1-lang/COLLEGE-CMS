## Unreleased — Assignment Analytics Data Loader
- Normalized PostgREST array/object relation responses before deriving faculty and section IDs.
- Replaced unguarded array chunking with a defensive helper that does not call `slice()` on untrusted API values.
- Added phase-specific load diagnostics and regression tests for array, object, null and malformed response shapes.
- Documented the fix in `docs/ASSIGNMENT_ANALYTICS_DATA_LOADING_FIX_2026-12-17.md`.

## Unreleased — Attendance Mapping & Calculation Corrections
- Aligned Admin and Student attendance percentages with the live `late_counts_as_present` setting; calculate overall percentages from summed counts rather than rounded subject percentages.
- Separated OD from Present in attendance screens, reports, CSV/Excel exports and print layouts while retaining OD's attendance credit.
- Scoped student attendance rows, monthly registers, shortage filters and React keys by both student and historical class section.
- Kept Roll Number and Permanent HTN in separate fields and surfaced failures in the attendance profile/settings reads.
- Added five Node 22 regression tests and a GitHub Actions validation workflow.
- Fixed nullable evaluation handling in Admin Assignment Analytics found by the new TypeScript build.
- Added `docs/ATTENDANCE_MAPPING_AND_CALCULATION_FIX_2026-12-17.md`; the unused historical attendance view remains a database reconciliation item and was not changed live.

## Unreleased — Admin Assignment Analytics
- Added an Admin-only, institution-wide Assignment Analytics module at /admin/assignments.
- Added all-subject filters for department, programme, batch, semester, subject, faculty and assignment state.
- Added assignment-level submission, grading, publication and average-marks percentages with student-level submission/evaluation records.
- Added historical enrollment matching, latest-version evaluation matching, Drive file links, faculty feedback, CSV exports and print view.
- The module is read-only and uses the existing Admin RLS read permissions; no database migration or data-write permission was added.

## v5.8.58 (2026-12-15) — Phase 1/2 Workflow Reinspection & Identity Hardening
- Replaced multi-call Onboarding Staff database finalization with one retry-aware RPC for profile, campus, programme, batch, optional section and admission metadata. Auth signup remains a separate operation.
- Enforced exact College Code, programme and batch identity for new onboarding and active enrollment writes; added a read-only reconciliation preflight.
- Corrected Direct/TG ICET field pairing so Direct admissions cannot retain ICET rank or hall-ticket data.
- Added independent admission fields to Admin student creation; removed direct-table fallback for secure student placement and moved bulk placement to the secure RPC.
- Added regression tests for the above Phase 1/2 corrections.
- Production migrations remain unapplied; staging SQL, browser/E2E, RLS and build verification are still required.

## v5.8.56 (2026-12-15) — Phase 2 Admission, Capacity & Governance Foundation

- Added Direct / TG ICET admission selection; TG ICET requires a unique hall ticket number and positive rank.
- Added programme default section capacity editor and database-side capacity enforcement.
- Added Primary / Co-Teacher / Substitute assignment roles and one-primary constraint.
- Added optional HOD recommendation and informational Exam Controller verification RPCs.
- Added additive migration 081 and Phase 2 regression coverage.

## v5.8.55 (2026-12-15) — Users & Approvals / Academic Setup Workflow Fixes
- **Promotion integrity:** Cohort promotion now calls the lifecycle-safe `admin_promote_section_students` RPC, validates that the source and target belong to the same programme and that the target semester is higher, skips discontinued/passed-out students, and refreshes Academic Setup after completion.
- **Promotion feedback:** Reports promoted, detained, and skipped counts from the database response instead of presenting a generic success message.
- **Approval / assignment safety:** Compatibility fallbacks now run only when Supabase confirms the RPC is missing; permission, validation, and other database errors are surfaced instead of triggering partial multi-step writes. Auto Split no longer falls back to section-only enrolment that could leave batch/programme data unsaved.
- **Sidebar UI:** Softened the active navigation treatment for custom sidebars, retaining the selected-state indicator while avoiding the saturated full-width accent block shown in the screenshot.
- **Regression coverage:** Added targeted tests for the promotion safeguards and Users & Approvals dependent academic selectors.

## v5.8.12 (2026-12-12) — Academic & Exam Integrity Pack (Migration 066)
- **One Attendance Truth (A1–A4):** Added `'od'` to `attendance_status` with `original_status` & `od_request_id` preservation, period-level `slot_numbers`, canonical `student_subject_attendance()` RPC preserving cross-section transfer history and excluding blank/cancelled sessions, and updated `v_student_attendance_summary` + semester-scoped 20-day OD cap.
- **Real Per-Subject Hall Ticket Gate (B1–B3, B5–B6):** Added `condonation_orders`, `exam_eligibility` + HOD `hod_freeze_exam_eligibility()` RPC, `exam_registrations` with unique `(student_id, exam_date, exam_session)` clash lock, and upgraded `trg_fn_enforce_hall_ticket_checklist` for both Regular & Supplementary cycles + per-subject eligibility + N+2 check.
- **Lifecycle, Security & Certificates (C1–C8, E2, F2–F3, F5):** Enforced `is_published = true` on backlog clearing, scoped faculty backlog reads to taught students, hardened `admin_change_student_semester`, disabled login & blocked Bonafide on TC (`discontinued`), added `admin_undo_detention`, typed-confirmation `admin_reopen_batch`, atomic `admin_disable_faculty_safe`, >7-day `attendance_corrections` audit logging, sequential certificate numbers, and renamed Pass-Out Roster CSV button.

## v5.8.11 — Six-Role Deep Business, Academic & Logical Audit Fixes (Migration 065)
- **Module 1 (Admin):** Fixed `admin_assign_faculty_to_section_v57` `semester_id` NOT NULL crash, excluded `passed_out`/`discontinued` students from Admin KPI & `v_v55_admin_department_summary`, wired Issue TC / Discontinue & Re-Admit Detained buttons + Programme/Section/Batch Bulk CSV Import in `AdminUsersPage`, hardened `admin_change_user_role` offboarding/enrollment cleanup, and protected Passed-Out Batch archives in `admin_delete_department` & `admin_delete_subject`.
- **Module 2 (HOD):** Dropped orphaned `ta_select_faculty_all` and tightened `ta_read` RLS, enforced HOD dept scope & pending-only guard in `respond_period_substitution`, blocked cancelled/archived attendance corrections in `review_attendance_correction`, enforced OU 20-day OD cap in `review_student_request` + `X / 20 days` UI badge, paginated shortage alerts with `fetchAllRows`, and added OU 65–74.9% Condonation vs <65% Detained split.
- **Module 3 (Faculty):** Prevented overwriting approved proxies or recorded attendance slots in `request_or_assign_substitution`, hardened `record_substituted_attendance`, extended `guard_archived_section_write` to `assignments`/`evaluations`/`syllabus_topics`/`learning_resources`, allowed HOD-as-Faculty in due-date extension & resubmission review, scoped `learning_resources` RLS, applied `isActiveFacultyAssignment` & dynamic default due date across `FacultyDashboard`, filtered discontinued/passed-out students from Proxy & Assignment trackers, and added stale-grade resubmission warning banner in `EvaluationWorkspace`.
- **Module 4 (Exam Controller):** Hardened `publish_exam_results_and_auto_supp` (skips discontinued/passed-out, stops infinite supplementary chaining, revokes stale supp tickets on re-sync), added `trg_guard_exam_cycle_delete` + disabled Delete on published cycles, paginated all exam tables via `fetchAllRows`, fixed `cycleScopedStudents` for promoted backlog students, excluded detained students from bulk regular approval, and surfaced Hall Ticket date-sync errors.
- **Module 5 (Onboarding Staff):** Blocked inactive semesters, passed-out batches, and future DOBs in `onboarding_create_student_v57` & UI, made `onboarding_assign_new_student_batch` idempotent and programme-checked, cleared `batchId` on department/programme change, pre-checked duplicate roll_no/email before `auth.signUp`, and paginated the student directory via `fetchAllRows`.
- **Module 6 (Student):** Added `'discontinued'` to `SemesterContext` read-only archive state, hardened `student_request_resubmission`, `update_own_profile`, and `guard_student_requests_lifecycle`, wired `useSemester()` into `SyllabusPage`, and matched each historical Hall Ticket's semester to its true historical section in `StudentExamPage`.

## v5.8.10 — Batch Discontinued Preservation, 1,000-Row Pagination & Security Hardening (Migration 064)
- **Fixed All-in-One SQL Enum (`'exam_controller'`)**: Corrected fresh setup script pre-seeding to use `'exam_controller'`.
- **Non-Destructive Migration `064_v5810_batch_discontinued_attendance_and_security_hardening.sql`**:
  - Preserved `'discontinued'` students in `admin_preview_batch_passout` & `admin_mark_batch_passed_out` (never overwritten as `'passed_out'`).
  - Updated `v_student_attendance_summary` to preserve mid-semester Section A → B transfer attendance continuity.
  - Hardened `check_and_log_smtp_limit` with email validation, 15s dedupe, and 5/hr per-email cap against quota DoS.
  - Authorized `v56_generate_assignment_reminders` (Admin / pg_cron only) and excluded discontinued/passed-out students & archived batches.
- **Frontend Hardening**: Added `fetchAllRows` pagination helper across Admin backups, Exam Controller attendance, and Student attendance; added `academic_status` filtering in Exam Controller, Faculty roll call, and Attendance Reports; routed Batch/Backlog CSV exports through formula-safe `exportToCsv`; replaced UTC date slices with `localISODate()`.

## v5.8.9 — Lifecycle, Security & Promotion Safeguards (Migration 063)
- **Non-Destructive Migration `063_v589_lifecycle_security_and_promotion_safeguards.sql`**:
  - Added `'discontinued'` academic status & `admin_mark_student_discontinued` RPC (with Admin Users filter).
  - Fixed mid-semester section-transfer attendance continuity & excluded `cancelled` sessions in `StudentPortal.tsx`.
  - Blocked `passed_out` and `discontinued` students from submitting Leave/OD requests.
  - Added 5-recipient cap trigger for student internal mail.
  - Added `admin_readmit_detained_student` RPC for OU re-admission into a junior batch.
  - Protected passed-out semesters and sections from accidental deletion (`trg_protect_passed_out_semester`, `trg_protect_passed_out_section`).
  - Fixed Supplementary Hall Ticket enrollment metadata fallback for `completed_with_backlog` students (`StudentExamPage.tsx`).
  - Hardened `admin_promote_section_students` (same-programme, forward-semester, active-batch, skip discontinued) + added `admin_rollback_section_promotion` (Undo Last Promotion) and `admin_reopen_batch` (Reopen Batch) with UI controls.
  - Added create-only `onboarding_assign_new_student_batch` RPC and wired `OnboardingStaffPortal.tsx`.
  - Added IDOR authorization locks on `count_student_uncleared_backlogs` & `get_student_semester_od_days` and Admin-only `p_force_date` guard on `send_daily_birthday_wishes`.
  - Added error checks on both `admin_upsert_faculty_profile` RPC calls in `AdminUsersPage.tsx`.

## v5.8.8 (17 Non-Destructive Comprehensive Integrity Guards)
- Added 100% additive, non-destructive `supabase/migrations/062_v588_comprehensive_integrity_guards.sql`:
  - `exam_results` bounds (`0 <= marks <= max_marks`, `pass_marks <= max_marks`) and PASS/FAIL/ABSENT consistency trigger.
  - `exam_hall_tickets` academic lifecycle guard (blocks `passed_out` & `detained` from Regular Hall Tickets; restricts `completed_with_backlog` to Supplementary cycles only).
  - `admin_preview_batch_passout` premature graduation safety warning (`students_missing_results`).
  - `period_substitutions` no-self-substitution check, no-double-booking partial unique index, and active-semester guard.
  - `attendance_sessions` future-date guard + `get_student_semester_od_days` OU 20-day cap helper.
  - `admin_check_faculty_offboarding` RPC warning before disabling faculty with active classes/ungraded submissions.
  - `evaluations` published-requires-marks constraint + `submission_versions` stale-evaluation reset on resubmission.
  - `assignments` due-date >= assigned-date guard, `academic_years` end > start check, case-insensitive normalized `roll_no` uniqueness.
  - `exam_seating_allocations` approved-Hall-Ticket guard, `class_section_subjects` & `student_specializations` cross-programme match triggers, `attendance_records` enrolled-student guard, and `college_codes` active-usage delete/deactivate guard.
- Wired Active Batch dropdown in `OnboardingStaffPortal.tsx`, Academic Lifecycle Status filter pills in `AdminUsersPage.tsx`, and missing-results warning in `AdminBatchesAndPassoutPanel.tsx`.

## v5.8.7 (Non-Destructive DB Hardening, Dedicated Backlog Students Register & OU 3-Band Attendance Eligibility)
- Added 100% additive, non-destructive `supabase/migrations/061_v587_ou_hardening_and_backlog_students.sql`:
  - Partial unique index `idx_enrollments_one_active_per_student` guaranteeing at most 1 active enrollment per student without deleting any historical row.
  - `trg_sync_student_batch_on_enrollment` auto-populating `student_profiles.batch_id` when NULL while preserving detained students' original admission batch.
  - `batches.max_completion_year` (Osmania University `N + 2` max duration, e.g., `2026-2028` -> `2030`).
  - Database-level Read-Only write-lock triggers (`trg_guard_archived_submissions`, `trg_guard_archived_attendance_sessions`) protecting archived semesters/batches from non-Admin edits.
  - `admin_get_backlog_students_ledger()` RPC for the dedicated Backlog Students register.
- Added **`10. Backlog Students`** tab in `AdminAcademicSetupPage.tsx` (`AdminBatchesAndPassoutPanel.tsx`) displaying post-2-year & active backlog students with original batch, admission year, `N + 2` limit, pending subjects, overall attendance %, CSV export, and A4 print.
- Added **OU 3-Band Attendance Eligibility Strip** (`≥ 75% Eligible`, `65% – 74.9% Condonation Band`, `< 65% Below Limit / Detained`) with live counts in `AttendanceReportsPage.tsx`.

## v5.8.6 (Academic Batches, Immutable Promotion History, Student Semester Switcher & Admin Pass-Out Batches)
- Added `supabase/migrations/060_batches_passout_lifecycle_and_semester_history.sql`:
  - Master `batches` table (`2026-2028`, `active` | `passed_out`) linked to Programmes & Class Sections.
  - 4-state `student_profiles.academic_status` (`active` | `detained` | `completed_with_backlog` | `passed_out`) + `graduated_at`.
  - Immutable `enrollments` promotion chain (`enrollment_status`, `promoted_from_enrollment_id`, `promoted_at`) so past semesters are never overwritten or deleted.
  - `auto_graduate_on_backlog_clear` trigger on `exam_results` automatically upgrading `completed_with_backlog` students to `passed_out` when their final supplementary backlog passes.
  - Admin RPCs: `admin_promote_section_students` (with Detained exclusion), `admin_preview_batch_passout` (Dry-Run Preview), `admin_mark_batch_passed_out`, and `admin_get_passout_batch_archive`.
  - PostgreSQL RLS `ta_read` updated via `is_section_active_for_faculty()` so Faculty & HODs automatically see only active batches & active semesters (zero clutter, zero deletion).
  - Updated `send_daily_birthday_wishes` to exclude `passed_out` alumni from active campus mailings.
- Added `SemesterContext` + Student top-corner Semester Switcher in `AppShell.tsx` (lists only enrolled semesters, defaults to active, opens past semesters in Read-Only mode with a banner, never shows future semesters).
- Wired `AdminBatchesAndPassoutPanel.tsx` into `AdminAcademicSetupPage.tsx` with `2b. Batches & Promotion` and `9. Pass-Out Batches` (with guided PG hints, Dry-Run Graduation Preview, Detained promotion safeguard, and NAAC CSV/Print export).

## v5.8.5 — Automatic Admin Birthday Wishes via Internal College Mail
- **Migration `059_auto_birthday_wishes_internal_mail.sql`**: Added separate `mail_category` (`'general' | 'birthday_wish'`) and `birthday_wish_year` columns on `college_mails` (with unique per-user-per-year index), Admin-editable default subject/message settings on `erp_settings`, `admin_save_birthday_wish_settings` RPC, and idempotent `send_daily_birthday_wishes` RPC (+ optional `pg_cron` daily schedule).
- **College Mail UI (`CollegeMailPage.tsx`)**: Added a dedicated **Birthday Wishes** tab and **Category** column, plus Admin controls to enable/disable auto-wishes, edit or reset the default message template (`{{name}}`, `{{college_name}}`, `{{role}}`), and trigger today's wishes on demand.
- **Automatic Daily Dispatch (`AppShell.tsx`)**: Silently invokes `send_daily_birthday_wishes` once per day so wishes send automatically even without `pg_cron`.

## v5.8.4 — Liquid Glass Dark Theme
- **Liquid Glass Dark (`liquid-glass-dark`)**: Added a dedicated frosted Liquid Glass Dark theme across `theme.css`, `localPrefs.ts`, `AuthContext.tsx`, `AppShell.tsx` (topbar `Droplets` toggle), and `Settings → Appearance & Themes`, featuring luminous ambient aurora gradients, `24px–28px` saturated backdrop blur, specular top-edge glass rims, frosted pills, and dark native dropdowns.

## v5.8.3 — Fixed Viewport App Frame (Locked Sidebar & Topbar)
- **App Frame Layout (`AppShell.tsx`, `theme.css`)**: Switched from page-level `sticky` to a true fixed-viewport two-frame layout (`.erp-shell` locked to `100dvh`, fixed left `.erp-sidebar` with independent `.erp-sidebar-nav` scroll, pinned `.erp-topbar`, and independent `.erp-main-scroll` right content pane that resets scroll on navigation), while preserving mobile/tablet slide-over drawers and unlocking heights under `@media print`.

## v5.8.2 — Full Inline Editing in Academic Setup & Auth/RLS Stability Fixes
- **Inline Edit across Academic Setup (`AdminAcademicSetupPage.tsx`)**: Added inline **Edit / Save / Cancel** controls for College Codes, Departments, Semesters, Specializations, Subjects, Class Sections, and Timetable Slots (joining Programmes).
- **Auth Trigger & RLS Recursion Fix (`058_fix_auth_trigger_and_rls_recursion.sql`)**: Fixed `handle_new_auth_user()` `SET search_path = public` and broke the mutual RLS recursion between `teaching_assignments`, `enrollments`, and `profiles`.

## v5.8.1 — Admin Semester Deletion & Fresh Database All-in-One Setup
- **Admin Delete Semester (`057_admin_delete_semester.sql`)**: Added Admin-only `admin_delete_semester(p_semester_id, p_force_cascade)` RPC with strict dependency check, optional double-confirmed cascade cleanup of linked class sections/enrollments/attendance/assignments/timetable, orphaned academic year cleanup, and audit logging.
- **Academic Setup UI (`AdminAcademicSetupPage.tsx`)**: Added **Delete** button beside **Archive Semester / Activate** in **3. Academic Years & Semesters**.
- **Fresh Database Setup SQL (`FRESH_DATABASE_SETUP_v5.8.1_ALL_IN_ONE.sql`)**: Combined migrations `001`–`057` into a single paste-ready SQL script for brand-new Supabase projects (pre-seeding all 6 `user_role` enum values and safely guarding optional `pg_cron` setup).

## v5.8.0 — Dynamic College Codes, Section-Subject Workflow, Bulk Approved Hall Tickets & Print/Sidebar Hardening
- **Dynamic College Codes & Section-First Academic Structure (Migration `056`):** Added Admin-managed `college_codes` (zero hardcoded codes), `class_section_subjects` for assigning shared MCA/MBA subjects directly to Class / Sections, automatic `student_profiles.college_code_id` sync trigger on enrollment/promotion, and full cascading wiring across Academic Setup, Users Directory (Students View), Student Onboarding, Student Portal, Attendance Reports, and Exam Controller.
- **Bulk Approved Hall Ticket Print & Hall Ticket A4 Layout Fix:** Added **Bulk Print Approved (N)** in Exam Controller (1 approved Hall Ticket per A4 page), fixed `min-width: max-content` right-side table clipping across Hall Tickets, Attendance A4 Print, and Room-Wise Seating Sheets, fixed top-right `HT NO` wrapping, and enforced strict print-only isolation.
- **Attendance Bulk View & A4 Print:** Added Bulk Students View (exact per-subject % and exact overall % per student), Print A4 Bulk Register (all 5 tables), Print Bulk Individual Student Slips, Student A4 print, and cascading Department/Class/Subject filters.
- **Navigation Sidebar & Academic Setup Fixes:** Fixed desktop sidebar clipping/scrolling (`overflow-x: clip` sticky fix + scrollable `<nav>`), dark-slate & Reader Mode contrast, tablet drawer backdrop, removed sidebar quick-filter clutter, and fixed Academic Setup `specs.length` / empty-periods / subjects table header issues.

## [5.7.7] - 2026-12-11
### Added & Fixed
- **Calendar Creator-Only Delete & Admin Full Access (`055_v577_calendar_creator_delete_rls.sql`)**: Enforced in both UI (`CalendarAndSettings.tsx`) and PostgreSQL RLS that Admin can access and delete any calendar event (including historical events and any faculty updates), Faculty/HOD can delete only events they themselves created (`created_by = auth.uid()`), and Students have zero delete access.
- **Calendar Fixed-Geometry Grid & Historical View**: Locked month grid to `repeat(7, minmax(0, 1fr))` with fixed `86px` cells, `overflow: hidden`, and single-line ellipsis truncation so long event titles never deshape the calendar; added a dedicated `History` view tab.
- **Separated Users Directory (`AdminUsersPage.tsx`)**: Split User Directory into dedicated **Students View** and **Faculty & Staff View** tabs with dedicated Student filters (Department, Class/Section, Assigned/Unassigned, College/Roll code, Status) and separate `+ Add Student` / `+ Add Faculty / Staff` buttons.
- **Refined Dark-Slate Sidebar & UI (`AppShell.tsx`, `theme.css`)**: Added sidebar quick module filter, dark-slate visual polish, active accent rail, and frosted topbar.

# Changelog — College ERP (V5.6.1 Baseline Evolution → v5.7.6)

## v5.7.2 — Onboarding Staff Role & Create-Only Student Onboarding
- Added `onboarding_staff` role to `public.user_role` (`supabase/migrations/053_onboarding_staff_role_and_student_create.sql`), `UserRole`, `AppShell`, `App.tsx` (`/onboarding_staff`), `AuthContext`, `AdminUsersPage`, and `AdminDashboard`.
- Created `src/pages/onboarding/OnboardingStaffPortal.tsx` and `src/lib/onboardingUtils.ts` so both Admin and Onboarding Staff can add new students simultaneously.
- Enforced strictly create-only access in both UI and DB (`public.onboarding_create_student_v57` RPC + read-only RLS): Onboarding Staff can create new student login credentials (Email ID + Password) with a basic bio form and view a read-only student directory, but cannot edit, delete, deactivate, change roles, or assign Permanent HTN on existing accounts.

All upgrades applied incrementally on top of the preserved **V5.6.1** baseline (`supabase/migrations/001`–`048`), with zero rebuild-from-scratch regressions and zero destructive database changes.

## v5.7.1 — V6 Feature Pack (HTN Login, Assignment Inline Editing, Student Profile HTN & Admin Excel Exports)
- **Database (`supabase/migrations/052_v571_htn_login_and_faculty_assignment_edit.sql`)**:
  - Extended `resolve_login_email(p_identifier text)` so students can sign in and reset passwords using their **Permanent Hall Ticket Number (`permanent_htn`)** in addition to Email, Roll Number, and Student Code.
  - Added `faculty_update_assignment_details` RPC (assigned faculty owner or Admin, audited in `audit_logs`) so faculty can edit an existing assignment's title, assessment category, description, reference URL, and max marks.
- **Login Page (`src/pages/LoginPage.tsx`)**: Updated identifier label and placeholder to support Email, Roll Number, or Permanent HTN.
- **Faculty Assignments (`src/pages/faculty/FacultyDashboard.tsx`)**: Added inline **Edit** panel on each assignment row to update title, category (preset or custom), max marks, description, and reference material link.
- **Student Detail Page (`src/pages/student/StudentDetailPage.tsx`)**: Displays the student's **Permanent HTN** badge alongside Roll No, with an **Admin-only** inline `Assign HTN / Edit HTN` button.
- **Admin Oversight Exports (`src/pages/admin/AdminOversightBackupPage.tsx`)**: Added styled **Excel (`.xlsx`)** export alongside CSV for all 5 Admin export cards, included `Permanent HTN` in Student Records export, and aligned exam export naming to **Internal Exam PASS/FAIL Records**.

## v5.7.0 — Phase 7: Final Security Audit, Handover & Release Package
- Completed full static security & integrity audit across `src/` and additive migrations `049`–`051` (zero hardcoded secrets, zero destructive SQL statements, strict RPC privileges).
- Added handover & deployment guide (`docs/PHASE_07_FINAL_HANDOVER_AND_DEPLOYMENT.md`) and release verification test suite.

## v5.6.7 — Phase 6: Academic Setup Guided Workflow & Internal Mail Verification
- Added **Setup Progress** next-step guidance bar and live record counts on all 7 operational tabs in `AdminAcademicSetupPage.tsx`; verified strictly internal DB-backed College Mail with zero SMTP quota usage; kept Syllabus Coverage deferred.

## v5.6.6 — Phase 5: Assessment Marks Matrix & Document Validation
- **Migration `051`:** Added `assignments.category` (`text not null default 'Assignment'`).
- **Assessment Marks Matrix (`assessmentMatrixUtils.ts`, `FacultyDashboard.tsx`):** Preset + custom categories, merged-header matrix with subtotals/totals, landscape A4 Print / Save PDF, and Excel (`.xlsx`) export via `exceljs`. Assignment reminders kept OFF.
- **Document Links (`driveLink.ts`, `StudentPortal.tsx`):** Direct HTTPS `.pdf`, `.doc`, and `.docx` validation and preview alongside Google Drive/Docs links.

## v5.6.5 — Phase 4: Attendance Reports, Excel (.xlsx) Export & Student Correction Lock
- **Migration `050`:** Locked `attendance_correction_requests` inserts to staff only (`corrections_insert_staff_only` RLS + trigger).
- **UI (`StudentPortal.tsx`, `AttendanceReportsPage.tsx`, `attendanceReportUtils.ts`):** Removed student correction controls; added `/attendance-reports` (Student, Class, Subject, Date views) with `.xlsx`, CSV, and A4 Print exports; added `exceljs` (`^4.4.0`).

## v5.6.4 — Phase 3: Examinations, Permanent HTN, Internal PASS/FAIL & Re-Evaluation Policy
- **Migration `049`:** Admin-only `student_profiles.permanent_htn`, student-hidden `exam_results_read`, OFF-by-default `revaluation_enabled` with Admin-only toggle, and updated `publish_exam_results_and_auto_supp`.
- **UI (`StudentExamPage.tsx`, `ExamControllerPortal.tsx`, `AppShell.tsx`, `examPolicyUtils.ts`):** Student nav renamed to **Exam Hall Tickets**, external results notice, Admin-only HTN assignment, internal PASS/FAIL/ABSENT entry, and Admin-only Re-evaluation toggle.

## v5.6.3 — Phase 2: College Branding & Logo Management
- Strict PNG/JPG/WebP (≤ 2 MB) logo validation and `http`/`https` URL validation (`src/lib/brandingUtils.ts`), Replace/Remove/Reset, and Live Official Header Preview.

## v5.6.2 — Phase 1: Calendar Polish & Error Isolation
- `Promise.allSettled` isolated loaders (`src/lib/calendarUtils.ts`), Day view, multi-day Week spanning, in-place Event Editing, source/search filters, and Today button.

## v5.6.1 — Preserved Baseline
- Complete working College ERP (44 source files, migrations `001`–`048`, framed sidebar navigation).

## v5.8.57 — Phase 2 hardening follow-up
- Added Admin admission metadata editing for Direct and TG ICET student records through an audited Admin-only RPC.
- Removed the Admin Edit User direct-table fallback when the secure full-profile RPC fails; the UI now reports the failure rather than bypassing database safeguards.
- Added migration 082 with a fail-closed active-enrollment identity preflight, strict programme/campus/batch matching, and scoped HOD / Exam Controller governance updates.
- Migration 082 is a draft for staging validation only; it has not been applied to production.
