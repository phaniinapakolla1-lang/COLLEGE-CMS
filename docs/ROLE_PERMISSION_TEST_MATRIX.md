# College ERP role permission test matrix

**Status:** Test specification prepared; backend/RLS negative tests must be executed against a confirmed staging project before production approval.

The frontend route guard is a usability control. The database RLS policies and RPC authorization checks must independently enforce every restriction.

## Role-to-capability matrix

| Role | Expected access | Explicitly denied |
|---|---|---|
| Admin | Institution-wide academic setup, users/approvals, students/faculty, attendance reports, exams, results, requests, exports, activity history and timetable history | Direct unreviewed database changes; bypassing audit/history guards |
| HOD | Own-department oversight, attendance review/corrections, faculty/section visibility in department, eligible academic review, department activity/timetable history | Other departments; global role management; unrestricted admission/account changes |
| Faculty | Own assigned sections, attendance sessions/records, assigned subjects, assignments/evaluation and correction requests for the assigned class | Other faculty's sections; other departments; student identity/admission/role changes; results publication outside the permitted workflow |
| Student | Own profile, enrollment, timetable, attendance, assignments, published marks, exams, requests and own correction requests | Another student's records; marking/changing attendance; changing enrollment, HTN, results or roles |
| Exam Controller | Exam cycles, eligibility, hall tickets, seating, results and revaluation workflows | Admin account/academic setup, general student profile changes, faculty attendance marking |
| Onboarding Staff | New student onboarding and retry of incomplete admission finalization | Editing/deleting existing users, changing roles/status, assigning Permanent HTN, modifying academic results |
| Technical Support | Shared problem-report inbox, ticket response/status and own preferences/notifications | Student/faculty directories, academic setup, attendance, assignments, exams, fees, exports and Admin settings |

## Required negative-access tests

Use separate approved test accounts for every role. Do not reuse Admin credentials to simulate another role. Run the tests against staging with test-only records.

### Authentication and routes

| Test | Expected result |
|---|---|
| Anonymous user opens any protected route | Redirect to login |
| Student opens \`/admin\`, \`/admin/users\`, \`/activity-history\` | Redirect to Student home |
| Faculty opens \`/admin/oversight\` or \`/admin/academic\` | Redirect to Faculty home |
| HOD opens \`/admin/users\` | Redirect to HOD home |
| Technical Support opens \`/admin\`, \`/students/:id\`, \`/attendance-reports\` | Redirect to Support Inbox |
| Technical Support opens \`/technical_support\` | Support Inbox loads |
| HOD opens \`/activity-history\` | Department-scoped activity only |
| Admin opens \`/activity-history\` | Institution-wide activity, subject to Admin RLS |

### Database/RPC tests

- Student cannot select another student's attendance, submissions, results, requests or private profile fields by calling Supabase directly.
- Student can insert a correction request only for their own student ID and a session in their historical enrollment window.
- Student cannot insert a correction request for another student or request On Duty as a correction status.
- Faculty can insert a correction request only when the teaching assignment belongs to that faculty member and the student was enrolled in that section on the session date.
- Faculty cannot review/approve correction requests or mutate attendance for a different teaching assignment.
- HOD can read and review correction requests only in their department; cross-department review must fail.
- Admin can review institution-wide correction requests.
- Exam Controller cannot change admission, student role, class placement or attendance records through direct table writes.
- Onboarding Staff cannot update or delete an existing approved user or alter the role of an account.
- Technical Support can read/update problem reports through the permitted inbox but cannot query student, enrollment, attendance, exam or assignment tables.
- An anonymous caller cannot execute guarded \`admin_*\` SECURITY DEFINER RPCs, \`next_certificate_number\`, or \`record_erp_migration\`.
- Authenticated Admin/HOD application flows that legitimately call the guarded RPCs continue to succeed.
- Attempts to insert/update/delete timetable history directly as a browser user fail; the timetable trigger records slot changes.
- HOD cannot read another department's timetable-history records. The existing audit_logs policy currently scopes by the acting user's department snapshot/profile, not always by the target record's department; verify this carefully in staging and reconcile entity-level scoping before treating it as full department isolation.

## Attendance calculation fixtures

For the same student/subject/enrollment history, compare Student, HOD, Admin, exam-eligibility and pass-out outputs.

| Fixture | Expected behavior |
|---|---|
| Conducted session with Present mark | Included in denominator and attended numerator |
| Conducted session with OD mark | Included in denominator and attended numerator |
| Conducted session with Late mark; setting true | Included in denominator and attended numerator |
| Conducted session with Late mark; setting false | Included in denominator, excluded from attended numerator |
| Conducted session with Absent mark | Included in denominator, excluded from attended numerator |
| Conducted session with no attendance row | Excluded from percentage denominator and shown as pending/missing mark |
| Cancelled session | Excluded from percentage and missing-mark exceptions |
| Student moved to another section | Historical session follows the section/enrollment active on the session date |
| No marked conducted sessions | Percentage is zero / displayed as unavailable according to the page's existing empty-state convention |

## Execution evidence to record

For each test, record: staging project reference (not secrets), test account role, route/table/RPC, expected result, actual result, timestamp, and screenshot or SQL/API evidence. Keep test data separate from real student records.

Do not mark role permission testing complete until all negative cases have been run against the actual RLS policies and privileged RPCs.
