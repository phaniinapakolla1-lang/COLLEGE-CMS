# College ERP — Live Database, Security & Data Model Audit

**Audit date:** 17 December 2026  
**Supabase project reference:** rtfocxezjevrmopsddif  
**Source branch/commit:** main / e1c4f059e909607f038d8d2b1a5343ac1b5ff005  
**Method:** Read-only catalog/schema inspection and source review. No inserts, updates, deletes, DDL, migrations or tests were executed.

> This is a metadata and source audit, not a penetration test or formal security certification. A count of SECURITY DEFINER functions granted to anon does not, by itself, prove that all those functions expose private data. Function bodies, grants, RLS, auth checks and execution context must be reviewed together.

---

## 1. Executive database snapshot

| Asset | Observed count | Interpretation |
|---|---:|---|
| Public base tables | 55 | Main operational schema |
| Public views | 8 | Reporting, integrity and directory views |
| Public functions | 169 | RPCs, helpers and trigger functions |
| SECURITY DEFINER functions | 162 | Execute with function owner's privileges |
| SECURITY DEFINER functions effectively executable by anon | 109 | Effective privilege query; public/default grants may contribute |
| SECURITY DEFINER functions executable by authenticated | 152 | Effective privilege query |
| RLS policies in public | 138 | All inspected policy role arrays target authenticated |
| Public base tables with RLS disabled | 0 | All 55 inspected public base tables have RLS enabled |
| Distinct public table triggers | 67 | Trigger names distinct by table/name |
| information_schema trigger event rows | 110 | INSERT/UPDATE/DELETE events are represented as separate rows |
| Public views with security_invoker=true | 8 of 8 | Views execute under the caller's permissions |
| Rows in public.erp_schema_migrations | 0 | Public registry currently empty; not proof schema is unapplied |

There are 7 public ENUM types. Their values are documented below.

### Interpretation

The live database has a significantly broader model than the early project guide described. It includes batch lifecycle, promotion, backlogs, exam seating, hall tickets, revaluation, internal mail, audit history, correction requests, substitution records and programme-integrity views.

The strongest positive baseline observations are:
- RLS is enabled on every inspected public base table.
- No anon role appears in the 138 inspected public table policies.
- Every inspected public view has security_invoker=true.
- Database triggers provide several integrity guards around capacity, enrollment, attendance, assignments, exams and archival state.

The most important review items are:
- The SECURITY DEFINER inventory and effective execution grants.
- Anonymous access to certificate numbering, migration-registry mutation and login-identifier resolution.
- Migration source/version drift between GitHub and the live project.
- Attendance calculation differences among database views, RPCs and browser report utilities.

## 2. Complete public table inventory (55)

### Identity, access and admission

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| profiles | Login/account and common person profile | id, full_name, email, mobile, role, status, department_id, personal details, avatar, custom_role_id, mail_visibility |
| student_profiles | Student-specific identity and lifecycle | user_id, roll_no, student_code, program_id, admission_year, permanent_htn, college_code_id, batch_id, academic_status, ICET fields, graduation/discontinuation/readmission metadata |
| faculty_profiles | Faculty identity | user_id, employee_id, designation |
| onboarding_allowlist | Controls which onboarding identities may use the create-only workflow | Allowlist metadata and account scope |
| login_identifier_rate_limits | Limits identifier-based login lookup attempts | identifier_hash, attempt_count, window_started_at, updated_at |
| custom_roles | Custom role catalog | Role names/metadata; linked from profiles.custom_role_id |

### Institution and academic structure

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| college_codes | Campus/institutional code | code, numeric_code, name, is_active |
| department_college_codes | Department-to-college-code association | department_id, college_code_id |
| departments | Academic departments | code, name |
| programs | Programmes under departments | department_id, code, name, duration_years, total_semesters, study_years, default_section_capacity, is_active |
| academic_years | Date-bounded academic years | label, start_date, end_date, is_current |
| semesters | Semester number/label linked to academic year | academic_year_id, number, label, is_active |
| batches | Student intake/cohort | program_id, label, start_year/end_year, status, passed_out_at, max_completion_year, college_code_id |
| specializations | Programme/department specializations | department_id, program_id, code, name |
| student_specializations | Student-to-specialization mapping | student_id/user_id and specialization_id |
| subjects | Programme/department subject catalogue | code, name, credits, subject_type, specialization_id, semester_number, program_id, subject_category |
| class_sections | Actual class/section for a programme-semester-batch | program_id, semester_id, name, section_code, college_code_id, batch_id |
| class_section_subjects | Subject mapping per section | class_section_id, subject_id |
| enrollments | Student's current and historical section placements | student_id, class_section_id, is_active, enrollment_status, promoted_from_enrollment_id, promoted_at, HOD recommendation, Exam Controller verification metadata |
| teaching_assignments | Faculty-to-subject-to-section relationship | faculty_id, subject_id, class_section_id, semester_id, teaching_role |
| weekly_schedule_slots | Recurring timetable slot | teaching_assignment_id, day_of_week, start_time, end_time, room |
| syllabus_topics | Topic-wise syllabus progress | teaching_assignment_id, unit_title, topic_title, planned_periods, status, completed_date, notes |

### Attendance, class operations and substitution

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| attendance_sessions | One teaching assignment/date/period session | teaching_assignment_id, session_date, slot_number, status, recorded_by, notes, substitution fields |
| attendance_records | One student's status in a session | session_id, student_id, status, original_status, od_request_id |
| attendance_correction_requests | Requested attendance status correction | session_id, student_id, requested_status, reason, requested_by, status, reviewed_by, previous_status, reviewed_at |
| attendance_corrections | Audit row for an attendance change | session_id, student_id, old_status, new_status, reason, actor_id |
| period_substitutions | Request/approval of a substituted teaching period | teaching_assignment_id, original_faculty_id, substitute_faculty_id, session_date, slot_number, reason, status, reviewer fields |

### Assignments, submissions and evaluations

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| assignments | Faculty-created work | teaching_assignment_id, title, instructions, assigned_date, due_at, max_marks, allow_resubmission, allow_late_submission, state, category |
| assignment_resources | Reference links/material for an assignment | assignment_id, title, drive_url, drive_file_id, created_by |
| submissions | Student's assignment submission state | assignment_id, student_id, status, resubmission_allowed_after_due |
| submission_versions | Each submitted version | submission_id, version_no, submitted_at, is_late, drive_url, drive_file_id |
| evaluations | Faculty assessment and publication | submission_id, graded_version_id, marks_obtained, feedback, status, evaluated_by, evaluated_at, published_at |
| resubmission_requests | Student resubmission request lifecycle | Submission link, reason, status, request/review metadata |

### Examinations and graduation

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| exam_cycles | Regular/supplementary exam schedule | title, programme/department/semester, exam_type, exam_time, subject_dates, max/pass/internal/external thresholds, result publication metadata |
| exam_eligibility | Candidate/subject eligibility frozen for a cycle | exam_cycle_id, student_id, subject_id, attendance_pct, eligibility_status, condonation_order_id, frozen_by/at |
| exam_hall_tickets | Candidate ticket and approval checklist | hall_ticket_no, exam_cycle_id, student_id, bio/photo/attendance/fee/subjects flags, is_approved, regular_subjects, supplementary_subjects |
| exam_registrations | Subject/date/session registration | exam_cycle_id, student_id, subject_id, exam_date, exam_session |
| exam_results | Subject result and grade | exam_cycle_id, student_id, subject_id, marks_obtained, max_marks, pass_marks, status, is_published, internal_marks, external_marks, credits, grade_letter, grade_point |
| exam_rooms | Exam room and capacity | room_name, building, capacity |
| exam_seating_allocations | Student seat in a room/cycle | exam_cycle_id, room_id, student_id, seat_no |
| condonation_orders | Approved attendance shortage condonation | student_id, subject_id, semester_id, exam_cycle_id, attendance_pct, order_number/date, approved_by |
| revaluation_requests | Student request and updated revaluation marks | exam_result_id, student_id, reason, status, review_due_at, old_marks, new marks, payment_verified and review fields |
| certificate_sequences | Official certificate number counter | cert_type, cert_year, last_seq |

### Requests, communication, notifications and system

| Table | Main purpose | Important fields/relationships |
|---|---|---|
| student_requests | Medical leave, OD and certificate requests | student_id, request_type, from_date, to_date, reason, status, certificate_no, reviewer metadata, slot_numbers |
| calendar_events | Manually created calendar events | title, description, event_type, start_at, end_at, department_id, class_section_id, created_by |
| announcements | Role/department-targeted announcements | title, body, target_role, department_id, created_by |
| learning_resources | Shared learning material references | resource title/type/URL, teaching assignment, creator |
| notifications | Per-user notification state | user_id, title, body, link_url, is_read |
| college_mails | Internal College ERP mail | sender/recipient, scope, subject/body, read state, delivery status, mail_category |
| college_mail_logs | Mail safety/action history | mail_id, sender/recipient, scope, subject, action, created_at |
| smtp_mail_events | Signup/reset outbound-email throttle events | event_type, email, created_at |
| problem_reports | User-reported product/support problems | reporter_id/email/role, category, page_path, subject, description, status, response, resolution fields |
| audit_logs | Database change history | table_name, record_id, action, old_data, new_data, changed_by, reason, actor and entity snapshots |
| erp_settings | Institution-wide configuration | branding, class_periods, attendance settings, mail limits, exam settings, revaluation fee/enabled, pause switch, birthday settings |
| erp_schema_migrations | Public migration metadata registry | migration_no, migration_name, status, applied_at, notes |

The list above groups all 55 tables. Some tables are accessed only indirectly by triggers/RPCs and do not have a dedicated page.

## 3. Entity relationship model — how records connect

### Person and role

- profiles.id is the main authenticated profile identity.
- student_profiles.user_id extends a Student profile with roll, student code, admission, Permanent HTN and academic lifecycle.
- faculty_profiles.user_id extends Faculty/HOD identities with employee and designation details.
- custom_roles may extend the role catalog where configured.

### Institutional hierarchy

A typical class teaching path is:

College Code → Department → Programme → Academic Year / Semester → Batch → Class Section → Subject Mapping → Teaching Assignment → Weekly Timetable Slot.

Nuances:
- academic_years uses real start/end dates.
- semesters belongs to one academic_year.
- batches represents intake and course years.
- class_sections links a programme, semester, batch and college-code context.
- subjects is a catalogue; class_section_subjects maps catalogue subjects to a teaching section.
- teaching_assignments links faculty/subject/section/semester.
- weekly_schedule_slots adds recurring time and room.

### Student placement history

- profiles and student_profiles remain the identity.
- enrollments records placement.
- On promotion, the current enrollment is made historical/inactive and the next enrollment is created with a link to the previous enrollment.
- One student's historical semester records should not be overwritten just because the active section changes.
- enrollment_status and student_profiles.academic_status are not interchangeable.

### Attendance

- A session belongs to a teaching assignment, date and slot.
- A record belongs to one session and student.
- OD can link to an approved student request and preserve the original status.
- Corrections create history in attendance_corrections and may have an approval request.
- A cancelled session is not a normal conducted session and should not count as a normal student absence.

### Assignment lifecycle

- An assignment belongs to a teaching assignment.
- A submission belongs to one assignment and one student.
- A submission can have multiple versions.
- An evaluation references a particular graded submission version.
- Published status controls whether marks are released to the student.

### Exam lifecycle

- An exam cycle defines programme/semester/type/date/marks.
- Eligibility rows decide student/subject eligibility.
- Condonation orders can justify an attendance shortage.
- Hall tickets link a candidate to the cycle and approved checklist.
- Exam registrations record subject date/session.
- Seating allocations require an exam room and approved ticket.
- Results are subject rows and can be revalued.
- Supplementary cycles and backlog status continue the student's academic lifecycle.

---

## 4. Database views (8)

All eight inspected views have reloptions including **security_invoker=true**, meaning queries run with the invoking user's permissions rather than relying only on the view owner's privileges.

| View | Purpose |
|---|---|
| v_phase2_section_capacity | Counts active enrollments per class section and derives available seats from programme default capacity. |
| v_student_attendance_summary | Subject/teaching-assignment attendance rollup for current enrollment scope. |
| v_student_historical_attendance | Semester-wise attendance history, including enrollment history. |
| v_student_directory | Student directory joined with roll, department, section and semester metadata. |
| v_v55_admin_department_summary | Admin dashboard aggregate by department (faculty, active students, subjects). |
| v_v55_programme_integrity_audit | Programme mapping/integrity review view. |
| v_v55_programme_mapping_review | Legacy subject/specialization/exam-cycle mapping review. |
| v_v55_programme_operations_audit | Programme-operation consistency/relationship audit view. |

### Attendance formula notes

The view definitions show a critical distinction:

**v_student_attendance_summary**
- Counts conducted sessions where an attendance record exists for the student in the denominator.
- Counts present and OD as present.
- Adds late to the numerator only when erp_settings.late_counts_as_present is true.
- Excludes cancelled sessions.

**v_student_historical_attendance**
- Counts all conducted sessions in the historical teaching-assignment path, even when no attendance record row exists.
- Its status handling is not identical to the current summary view.
- Excludes cancelled sessions.

The difference is not cosmetic. If a student has one conducted session with no attendance_records row:
- Current summary can omit that session from both numerator and denominator.
- Historical summary can count that session in the denominator.

A missing attendance row can therefore change the student's calculated percentage depending on which view is used. This needs an explicit business decision: should missing attendance mark be treated as absent after a session is finalized, or should it remain excluded pending reconciliation?

---

## 5. ENUM types

| Enum | Values |
|---|---|
| account_status | pending, approved, rejected, disabled |
| assignment_state | draft, published, closed, archived |
| attendance_status | present, absent, late, od |
| evaluation_status | not_evaluated, draft, evaluated, published |
| session_status | conducted, cancelled |
| submission_status | not_submitted, submitted, late, under_evaluation, evaluated, resubmission_requested |
| user_role | admin, hod, faculty, student, exam_controller, onboarding_staff |

This is the live schema list observed during the audit. TypeScript application types should remain synchronized with it.

---

## 6. RLS and view security

### Positive baseline

- RLS is enabled on all 55 inspected public base tables.
- The 138 public policies all target the authenticated role.
- No policy in the inspected policy inventory grants table access to anon.
- All 8 public views use security_invoker=true.
- The schema contains additional trigger guards beyond RLS.

### Admin Assignment Analytics read path

The new Admin Assignment Analytics screen uses the existing assignment/reporting tables. The inspected live RLS helper definitions support this Admin read path:

- assignments SELECT policy calls app_private.can_read_assignment(teaching_assignment_id, state). The helper returns true for an approved profile whose role is Admin.
- submissions SELECT policy calls app_private.can_read_submission_row(student_id, assignment_id). The helper returns true for an approved Admin.
- submission_versions SELECT policy calls app_private.can_read_submission_id(submission_id), which delegates to the submission-row helper; an approved Admin therefore passes.
- evaluations SELECT policy calls app_private.can_read_evaluation(submission_id, status, published_at). The helper returns true for an approved Admin.

The page also reads the related section enrollment roster and the student/faculty profiles through the authenticated Admin session. It performs no data writes. The route is also guarded as Admin-only in the frontend; RLS remains the backend enforcement.

**No database migration or additional RLS policy was required for the reporting module.** Preserve the current read-only nature. Do not add Admin mutation rights to faculty submissions/evaluations merely to support reporting.

### Why this does not prove the whole backend is secure

Postgres privileges are independent from RLS. A SECURITY DEFINER function can run with its owner's privileges and may access/change data even when direct table policies are strict. Therefore every RPC must be reviewed for:
- EXECUTE grants to anon/authenticated.
- Explicit caller identity.
- Role and account-status validation.
- Department/section ownership checks.
- Input validation.
- Search path safety.
- Whether it returns personally identifiable information.
- Whether a write can consume a sequence or alter an audit/migration record.
- Rate limits and abuse resistance.

### SECURITY DEFINER counts

The read-only effective privilege query returned:
- 162 SECURITY DEFINER functions.
- 109 effectively executable by anon.
- 152 effectively executable by authenticated.

These are effective privilege results and may include inherited PUBLIC execution, not necessarily an explicit GRANT EXECUTE TO anon statement. The totals do not mean all such functions permit arbitrary reads/writes; body-level authorization remains decisive. The scale does mean a complete privilege/function audit is required.

---

## 7. SECURITY DEFINER function review — priority functions

### High-priority: next_certificate_number(p_cert_type)

Observed body:
- Derives current year.
- Maps certificate kind to a prefix (BON, STY or CERT).
- Inserts/increments the certificate_sequences row.
- Returns a formatted sequence.

Observed permission:
- SECURITY DEFINER.
- Effective anon EXECUTE is true.

The inspected body contains no actor/role/auth.uid check. Because it is a write operation, an anonymous caller can consume certificate numbers and create gaps or exhaust numbers. This does not necessarily let an anonymous caller issue a valid certificate, but it is an avoidable public mutation surface.

**Recommended correction:** Revoke execute from PUBLIC/anon; grant only to authenticated roles that need the operation. Prefer a guarded application RPC that checks the request is authorized, validates certificate type and, ideally, verifies an approved request before issuing a number. Preserve atomic sequence semantics.

### High-priority: record_erp_migration(p_migration_no, p_migration_name, p_notes)

Observed body:
- Inserts a migration registry row.
- On conflict, updates its name/status/applied timestamp/notes.
- Sets status to APPLIED.

Observed permission:
- SECURITY DEFINER.
- Effective anon EXECUTE is true.

The inspected body contains no identity/role authorization. The function changes migration metadata, and the public registry is currently empty.

**Recommended correction:** Revoke PUBLIC/anon execution. Grant execute only to a trusted migration/admin process, preferably not to ordinary client sessions. The migration registry must be backed by immutable source migrations and controlled operational deployment.

### High-priority: resolve_login_email(p_identifier)

Observed body:
- Accepts a login identifier.
- Rate-limits by a hash of the identifier: 25 lookups per 15 minutes.
- If input contains @, returns a normalized email.
- Otherwise searches student_profiles by roll_no, student_code or Permanent HTN and returns profiles.email.
- Is SECURITY DEFINER and effectively executable by anon.

The rate limit reduces brute-force volume, but a public endpoint returning an email for known student identifiers is a privacy/identity enumeration surface. Student roll numbers and HTNs may be present on institutional documents.

**Recommended correction:** Review whether the client truly needs the email string. Prefer an opaque success/failure response, OTP delivery to the registered address, generic error messages and broader IP/device/identifier throttling. Keep email exposure to a necessary and authenticated context.

### Functions that appear intentionally public

**get_public_college_branding()**
- Returns public college name/subtitle/address/website/logo/tagline/description.
- SECURITY DEFINER and anon executable.
- This is consistent with a public login page, assuming the function never includes secrets or private contact data.

**check_and_log_smtp_limit(p_event_type, p_email)**
- Validates signup/password_reset event type and email.
- Deduplicates same email/type for 15 seconds.
- Per-email limit: 5 events/hour.
- College-wide hourly limit default: 150, configurable in erp_settings.
- Writes smtp_mail_events.
- SECURITY DEFINER and anon executable.
- A public rate-limit gate is an expected pattern for pre-auth signup/reset protection, but verify abuse resistance and that it cannot be repurposed for other event types.

### Helper functions which need grant review

The following functions have anonymous EXECUTE and return helper data/booleans or configuration:
- attendance_edit_window()
- is_section_active_for_faculty(p_section_id)
- is_ta_in_dept(p_ta_id, p_dept_id)

Their current inspected bodies return a time interval or an existence boolean. Confirm that these helpers expose no sensitive details beyond their boolean/time outputs and consider restricting them where public callers do not need them.

### Non-directly callable event trigger

**rls_auto_enable()** is a SECURITY DEFINER event-trigger function. It runs on table-creation DDL commands and enables RLS on new public tables. It is not an ordinary application RPC. Its effective function ACL should still be reviewed as part of database hardening, but event-trigger invocation rules are separate from normal RPC access.

### Admin wrapper example

**admin_delete_user(p_user_id)** is not an anonymous execute example in the inspected effective ACL. Its body states it is a compatibility wrapper and calls admin_deactivate_user_v55 instead of physically deleting academic history. This is preferable to hard deletion, provided the called function enforces Admin authorization.

### Overall recommendation for all 162 SECURITY DEFINER functions

Create a reviewed manifest with:
- Name and exact signature.
- Owner.
- SECURITY DEFINER status.
- Search_path.
- Effective PUBLIC/anon/authenticated execute grants.
- Call sites in frontend/server.
- Required role.
- Caller identity check.
- Department/programme/section scope.
- Read/write side effects.
- Data returned.
- Expected public or authenticated use.
- Approved grant decision.

Do not bulk-revoke blindly: some public functions (brand retrieval, signup throttling) are required by the unauthenticated login page. Do not assume that function name prefix admin_ guarantees an authorization check.

---

## 8. Trigger inventory — integrity rules

The information_schema trigger count was 110 event rows and 67 distinct table/trigger names. The difference is expected because one trigger name can be registered for both INSERT and UPDATE or more than one event.

The inspected names/bodies and changelog identify the following groups.

### Profile and access protection
- Audit profile changes.
- Set updated_at.
- Prevent self role escalation.
- Prevent removing/disabling the last approved Admin.
- Preserve profile data and account history.

### Programme and enrollment protection
- Validate programme/specialization scope.
- Validate programme capacity.
- Enforce active section capacity.
- Ensure enrollment and profile batch/college-code metadata remain synchronized.
- Prevent programme-semester shrinkage that would invalidate active records.
- Protect passed-out semester/section archives.
- Guard college-code changes while dependent records exist.

### Attendance protection
- Guard session date and backdate rules.
- Verify a student is enrolled in the section before recording attendance.
- Block attendance writes when Admin has paused attendance.
- Block unauthorized student-side corrections/unsafe status updates.
- Audit attendance changes.
- Exclude/guard cancelled or archived sessions where the relevant RPC performs correction.

### Assignment/submission/evaluation protection
- Due date must not precede assignment date.
- Maximum marks must obey floor/valid range.
- Reset stale evaluation when a new submission version is added.
- Guard archived section writes to assignments, submissions, evaluations and syllabus/resource records.
- Enforce submission and resubmission lifecycle.

### Examination protection
- Prevent deleting protected/published exam cycles.
- Validate exam cycle programme scope.
- Validate exam candidate/result scope.
- Enforce Hall Ticket checklist.
- Enforce a single valid HTN on ticket.
- Guard ticket academic status.
- Require approved ticket before seating.
- Enforce room capacity.
- Validate exam result marks.
- Auto-sync graduate status when backlog requirements are cleared.

### Requests/mail/system protection
- Guard student request lifecycle.
- Cap student mail recipients.
- Prevent unsafe period substitution when a semester is inactive.
- Audit Hall Ticket approvals.
- Auto-enable RLS for newly created public tables.

The above are grouped business protections. The exact trigger bodies and ordering should be exported as part of a future complete SQL source archive; this document does not reproduce all 67 definitions.

---

## 9. Function/API workflow map

The live database has 169 public functions. The following are the main functions evidenced in application code/release notes and their domain purpose.

### Admission and student administration
- admin_approve_pending_user_v59: finalizes/approves a pending account with role and academic placement metadata.
- admin_finalize_student_v1: admin student profile/admission finalization.
- onboarding_finalize_student_v1: retry-aware onboarding finalization for new students.
- onboarding_assign_new_student_batch: assigns a new student to a valid batch.
- admin_bulk_assign_students_v59: bulk academic placement.
- admin_enroll_student_section: individual section enrollment.
- admin_save_student_full_profile_v59: stores canonical college/department/programme/batch/section/roll/admission information.
- admin_set_student_admission_v1 and onboarding_set_student_admission_v1: admission type/ICET details.
- admin_set_student_specializations: specialization mapping.
- admin_change_student_semester: controlled semester change.
- admin_transfer_student_programme_v55: controlled programme transfer.
- admin_mark_student_discontinued: preserves a discontinued student state.
- admin_readmit_detained_student: re-admission of a detained student subject to applicable formal approval.
- admin_change_user_role: role change/offboarding.
- admin_deactivate_user_v55: disables rather than physically deletes account history.

### Academic setup
- admin_create_or_get_class_section_v57: creates or retrieves a class section.
- admin_assign_subject_to_section_v57: maps a subject to a section.
- admin_assign_faculty_to_section_v57: maps faculty to section/subject.
- admin_map_legacy_programme_record_v55: resolves old programme-scope records.
- admin_save_periods: saves the configured daily periods.
- admin_delete_semester: dependency-checked semester deletion.
- phase2 capacity trigger functions enforce default section capacity.

### Batch lifecycle
- admin_promote_section_students: lifecycle-safe cohort promotion.
- admin_promote_section_auto_next: auto-target next section/semester workflow.
- admin_rollback_section_promotion: controlled reversal of last promotion.
- admin_preview_batch_passout: pass-out preflight/preview.
- admin_mark_batch_passed_out: final archive action.
- admin_get_passout_batch_archive: archived batch roster.
- admin_get_backlog_students_ledger: backlog ledger.
- admin_reopen_batch: explicit reopen flow.

### Attendance
- student_subject_attendance: subject attendance summary for a student/date range/semester.
- attendance_edit_window: reads configured edit-window duration.
- review_attendance_correction: HOD correction review decision.
- record_substituted_attendance: saves attendance for an approved substitute.
- trg_fn_block_attendance_when_paused: blocks attendance writes during global pause.
- guard_attendance_session_date: validates session dates/backdating.
- guard_attendance_student_enrolled: verifies student enrollment in session section.
- audit_attendance_changes: records status changes.

### Assignments and evaluations
- submit_assignment: stores the student's submission link and creates submission state/version.
- student_request_resubmission: student asks for another attempt.
- faculty_update_assignment_details: updates editable assignment metadata.
- faculty_extend_assignment_due: extends assignment deadline.
- review_resubmission_request: authorized faculty review.
- reset_stale_evaluation_on_resubmission: invalidates/flags an old evaluation when the graded version changes.
- faculty_teaches_student: checks that faculty has a teaching relationship with a student.

### Examinations
- hod_freeze_exam_eligibility: freezes per-cycle eligibility for a section.
- exam_controller_save_hall_ticket_settings: saves Hall Ticket branding/instructions/template.
- publish_exam_results_and_auto_supp: publishes results and synchronizes supplementary processing.
- exam_controller_set_promotion_verification_v1: records informational verification.
- admin_assign_permanent_htn: assigns permanent student exam identity with Admin checks.
- review_revaluation_request: handles revaluation decisions.
- validate_exam_results_integrity: protects mark consistency.
- enforce_exam_seating_room_capacity: prevents over-allocation.

### Communication and system
- send_college_mail: sends internal mail and logs the operation.
- search_mail_directory: searches user directory entries subject to visibility.
- set_mail_visibility: changes a user's mail directory visibility.
- send_daily_birthday_wishes: scheduled/daily internal birthday message action.
- admin_save_birthday_wish_settings: changes template settings.
- submit_problem_report: receives a user/technical problem report.
- get_public_college_branding: public branding lookup.
- check_and_log_smtp_limit: public signup/reset throttling.

This is a feature map, not an exhaustive replacement for pg_get_functiondef for all 169 functions.

---

## 10. Attendance calculation audit — exact discrepancy

This is the highest-impact data-consistency issue found in the report calculations.

### Source A: v_student_attendance_summary

The view's numerator treats:
- present = present.
- od = present.
- late = counted as present only when erp_settings.late_counts_as_present is true.

Its denominator counts conducted sessions where an attendance record exists for that student.

### Source B: v_student_historical_attendance

The inspected view's denominator counts all conducted sessions in the historical teaching-assignment path. It does not use the same denominator predicate as v_student_attendance_summary. Its status handling should be reconciled with OD and late policy.

### Source C: attendanceReportUtils.ts

The browser report utility:
- computeAttendancePct(present, late, conducted) returns (present + late) / conducted.
- aggregateByStudent treats OD as present.
- buildBulkStudentMatrix treats OD as present.
- Late is always included in the percentage numerator.
- Shortage is hard-coded as below 75%.
- Cancelled sessions are excluded.
- Monthly register keeps separate status counts, including OD, and keeps empty days blank.

### Why this matters

When late_counts_as_present is false, the Student/DB view can produce a different percentage from the bulk Attendance Reports page because the browser utility still adds late to the numerator. The historical view may also produce a different percentage when a student has a conducted session without a record row.

### Required decision

Institution must define one formula:
- Denominator: all conducted sessions for enrolled student, or only sessions with an attendance mark?
- Missing record: pending/blank or absent after faculty finalizes the session?
- Late: count as present or not?
- OD: count as present?
- Cancelled: exclude?
- Transfer between sections: carry prior semester/subject history continuously?
- Shortage thresholds and condonation bands: which official policy version controls?

Then use one shared source of truth across:
- Student attendance page.
- Admin Attendance Reports.
- HOD shortage alerts.
- Exam eligibility freeze.
- Hall-ticket approval.
- Historical archive.
- CSV/XLSX/PDF print calculations.

Do not repair this by changing only a frontend number; reconcile SQL view/RPC logic and all report utilities together.

---

## 11. Migration and source-control audit

### Current repository state

The GitHub main tree has no supabase/migrations directory. The repo includes:
- Database/migration notes.
- A problem-report SQL policy reference.
- Phase/QA reports.
- Changelog/release docs.
- No complete authoritative sequence of SQL migrations at the audited commit.

### Live database state

Supabase's migration history includes recent entries:
- 20261216093457 — optimize_submission_read_rls_policies_20261216
- 20261216094806 — fix_review_student_request_column_names_20261216
- 20261216104239 — admin_auth_signup_preflight_20261216
- 20261216105638 — fix_admin_approve_student_code_required_20261216
- 20261216105717 — canonical_student_code_roll_number_20261216

This list is the recent migration metadata returned by the connected migration history API. It is not a complete source archive.

### Public registry inconsistency

The public erp_schema_migrations table currently contains zero rows. The release-verification note says a previous public-schema TRUNCATE cleanup removed public table rows, including the migration registry. Therefore an empty registry must not be interpreted as “no migrations ever ran” or “all migrations safe to replay”.

The SECURITY DEFINER RPC record_erp_migration can insert/update this registry and was found effectively executable by anon. This should be restricted.

### Required migration governance

1. Export the complete current live schema (DDL) and dependencies.
2. Obtain the exact source migration files used to create the live schema.
3. Reconcile migrations to the live schema, not just an empty public registry.
4. Store the immutable migration files in GitHub in chronological order.
5. Include non-destructive preflight/rollback notes for every migration.
6. Record migration checksums and applied states in a trusted source.
7. Prevent client/anon calls from recording an applied migration.
8. Use staging clone and explicit approval before production DDL.
9. Back up before destructive/cascading operations.
10. Never use live production as the migration discovery environment.

---

## 12. Other data and security observations

### RLS enabled versus EXECUTE privilege

The table-policy inventory is not a function ACL inventory. There are zero anon table policies but a large number of anon-executable SECURITY DEFINER functions. These are separate layers and must both be controlled.

### Function search_path

Most inspected SECURITY DEFINER functions define a search_path. Continue to use schema-qualified references and a safe search_path. Review each function for search-path injection risk and implicit object resolution.

### Audit logging

The database contains audit_logs and triggers for profile, attendance, assignment and Hall Ticket changes. Ensure sensitive actions include an actor, reason and before/after state. Retention and tamper-resistance are operational decisions not proven by counts alone.

### PII minimization

profiles/student_profiles contain personal fields, guardian information, roll/student codes and Permanent HTN. Directory functions and export pages should return only what each role needs. Public identifier lookups should avoid exposing a raw email without a clear reason.

### Internal mail

college_mails is an internal portal messaging system, not a guarantee of external SMTP mail delivery. smtp_mail_events separately rate-limits signup/password-reset messages. Keep internal messaging and authentication email concepts separate.

### Fee portal

The inspected AdminFeesPage only stores an external URL. No internal payment ledger is evidenced by that page. Do not assume payment status is verified by the ERP merely because a Fee button opens an external portal.

### Backup / restore

Selected exports are not a restorable database backup. A true recovery plan must cover:
- Postgres schema and rows.
- Supabase Auth identities/configuration.
- Storage objects and file references.
- Edge functions/secrets/config.
- Deployment config/aliases.
- RPO/RTO and restore drills.

---

## 13. Prioritized findings

| ID | Priority | Finding | Effect | Recommended treatment |
|---|---|---|---|---|
| DB-01 | Critical | Full migration source history is not present in GitHub; public registry is empty | Cannot safely prove or reproduce current schema from repo | Export schema, recover exact migration sequence, reconcile and check in immutable migrations |
| DB-02 | High | next_certificate_number is SECURITY DEFINER and anon executable without body-level auth check | Anonymous sequence consumption/DoS and number gaps | Revoke PUBLIC/anon; grant only authorized authenticated flow; add request authorization |
| DB-03 | High | record_erp_migration is SECURITY DEFINER and anon executable without role check | Anonymous tampering with migration metadata | Revoke PUBLIC/anon; trusted deployment-only execution |
| DB-04 | High | resolve_login_email returns student email for roll/student_code/HTN and is anon executable | Student email enumeration/privacy exposure | Replace return value with opaque OTP flow; stronger abuse controls |
| DB-05 | High | Attendance percentage rules differ across database views and browser utilities | Different percentages/shortage classifications across pages and exam eligibility | Approve one formula and centralize it across RPC, views, reports and exports |
| DB-06 | High | All 162 SECURITY DEFINER functions do not have a documented ACL/authorization manifest; 109 effective anon grants | Unknown/overbroad RPC surface | Audit each exact signature, owner, search path, grants, caller checks and returned data |
| DB-07 | High | No complete backup/restore feature in current Admin UI; selected exports only | Recovery expectations may be incorrect | Establish separate automated backup and tested restore plan |
| DB-08 | High | Live schema/migrations and frontend source release state are not one reproducible Git artifact | Drift and future unsafe deploys | Pin schema version; check in migrations/functions/types; CI drift check after validation |
| DB-09 | Medium | Student summary and historical attendance denominator differ | History/current percentage can diverge | Decide how missing marks are treated; align view/RPC logic |
| DB-10 | Medium | RLS policy coverage needs periodic role matrix review even though all tables have RLS | Policy count alone does not prove correct row-level isolation | Review all roles, department boundaries, creator ownership and negative access cases |
| DB-11 | Medium | Tests script references tests/*.test.mjs but no tests directory is in current tree | Documentation/dev command mismatch | Restore tests or update the script/document exact test source location |
| DB-12 | Medium | Version marker 5.8.58 differs from CSS changes through v5.8.60 | Release identity is ambiguous | Set one package/version/tag after release review |
| DB-13 | Medium | README links to missing report/presentation/release docs | New developers cannot open advertised documents | Replace stale links with current manuals and inventory |
| DB-14 | Medium | Cloudflare docs say Node 20 while package requires Node 22+; wrangler target needs reconciliation | Deployment may fail or target wrong Worker | Resolve exact Pages/Worker target and pin supported Node version before any deploy |
| DB-15 | Medium | Weekly timetable is recurring slot data, not a dated historical snapshot | Calendar history may not reconstruct an old timetable accurately | Add effective-dated timetable versioning if historical reconstruction is a requirement |
| DB-16 | Medium | Fee portal is only an external redirect | Users may assume fees are tracked internally | Clearly label as external portal; add ledger only as a separately scoped product decision |
| DB-17 | Medium | Attendance correction DB workflow exists, but self-service submit UI entry point must be confirmed | Workflow could be database-capable but not discoverable to users | Map request submission UX and role permissions; add help path only after confirming intended workflow |

---

## 14. What must be done before the database can be called production-audited

1. Export full DDL for every table, index, constraint, policy, function, trigger, enum and view.
2. Reconstruct the exact migration history from source artifacts and Supabase migration metadata.
3. Review all SECURITY DEFINER function definitions and EXECUTE grants one by one.
4. Resolve the three public RPC concerns: certificate numbering, migration registry, login email lookup.
5. Prove role boundaries for Admin, HOD, Faculty, Student, Exam Controller and Onboarding Staff using negative as well as positive cases.
6. Align attendance formulas and exam eligibility.
7. Reconcile TypeScript shared types with live enums and RPC signatures.
8. Establish backup, restore and recovery runbooks.
9. Add source-controlled migration and regression coverage.
10. Only then run controlled staging validation and later a production deployment review.

---

## 15. Audit boundary and verification status

This audit used:
- GitHub source tree and source-file content at the commit stated above.
- Supabase information_schema, pg_catalog and pg_policies reads.
- Public function definitions for selected security-sensitive routines.
- Supabase migration history metadata.

No tests were executed. No build was run. No browser interaction was performed. No database write, migration, role change, export, deploy or production data change was made. This document does not claim the ERP has passed a security penetration test or production certification.
