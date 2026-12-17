# Attendance Mapping & Calculation Review — 17 December 2026

## Scope

This correction aligns the Admin Attendance Reports, Student Dashboard and Student Attendance page with the live attendance policy. It also corrects student identity mapping in report rows when a student has attendance history in more than one class section.

## Canonical source mapping

The report is assembled from the recorded attendance path:

1. `attendance_records` identifies the student, session and status.
2. `attendance_sessions` supplies the session date, period and session state.
3. `teaching_assignments` supplies the class section and subject for that session.
4. `class_sections` supplies the historical class/section label.
5. `profiles` and `student_profiles` supply the student's name, roll number and Permanent HTN.

The attendance row is therefore attributed to the section attached to that teaching session, not automatically to the student's current active section. Student report aggregation uses the composite key `class_section_id + student_id`. A student who moved from one section to another remains visible in both historical sections instead of having the two histories combined under one class label.

Roll Number and Permanent HTN are separate fields. The report no longer substitutes Permanent HTN into an empty Roll Number field.

## Attendance percentage rule

The live setting `erp_settings.late_counts_as_present` was read-only checked during this review. Its observed value on 17 December 2026 was `true`.

The active `student_subject_attendance` RPC and `v_student_attendance_summary` view follow this rule:

```text
attendance % =
  (Present + OD + Late when late_counts_as_present is true)
  / conducted sessions with a recorded student mark
  * 100
```

The output is rounded to one decimal place. Cancelled sessions are excluded. A conducted session without a student attendance row is not silently turned into an absence by these two active sources. The Admin report, Student summary and fallback calculation now use the same setting and numerator. Overall Student Dashboard percentage is recomputed from the summed raw counts instead of averaging rounded subject percentages.

OD remains a separate count in the UI, CSV, Excel and print layouts. It contributes to the attendance numerator as Present-equivalent attendance, but it is not mislabeled as Present.

## Changes made

- `src/lib/attendanceReportUtils.ts`: configured Late calculation; separate OD counts; section-scoped student/monthly aggregations; cancelled-session exclusion.
- `src/pages/shared/AttendanceReportsPage.tsx`: loads the college Late setting; rejects failed profile/roll/settings reads; separates Roll Number and HTN; section-aware shortage filters and React keys; OD displayed/exported.
- `src/pages/student/StudentPortal.tsx`: exact overall percentage from raw counts; uses the college Late setting in the fallback; separates OD in summary/print; reports load failures visibly.
- `src/pages/admin/AdminAssignmentAnalyticsPage.tsx`: fixes nullable evaluation marks handling found by TypeScript compilation.
- `tests/attendance-report.test.mjs`: five regression cases for Late configuration, OD, section history, monthly section rows and cancelled sessions.
- `.github/workflows/validate.yml`: Node 22 install, regression test and production build pipeline.

## Database reconciliation item — not changed

The live `v_student_historical_attendance` view has a different definition from the active sources: it uses all conducted sessions in its denominator, including sessions without a student mark, and its inspected percentage expression does not include OD. The current main-branch UI does not reference that view.

Do not use this historical view as an interchangeable source until its intended historical denominator and OD semantics are reviewed. The repository currently has no checked-in `supabase/migrations` source directory, so this review did not rewrite the live view or apply a database migration. This is a remaining database-level consistency item, not a frontend mapping change.

## Verification boundary

The regression tests were run through GitHub Actions on Node 22. The TypeScript/production build is being run by the same workflow. The workflow result must be checked on the final latest commit before treating the source as build-verified.

This work did not modify attendance records, enrollments, student identities, Supabase schema, RLS policies or live database functions. No production deployment was performed.
