# College ERP — Audit Findings, Target Operating Model & Recommendations

**Audit date:** 17 December 2026  
**Source:** GitHub main at e1c4f059e909607f038d8d2b1a5343ac1b5ff005 and read-only live Supabase metadata  
**Purpose:** Translate the full project inspection into an actionable ERP operating model and a prioritized improvement register.

> This document recommends how the existing features should be operated and governed. It does not claim the recommendations have been implemented. This audit task made documentation commits only; it did not alter application behavior or the database.

---

## 1. Overall assessment

The ERP already contains the core modules for an academic institution: student onboarding, academic setup, batches/sections, faculty allocation, attendance, assignments, evaluations, exams, Hall Tickets, results, leave/OD/certificates, calendar, resources, mail, system preferences and reporting.

The main risk is not the absence of every module. It is the need to make the workflows consistent, explainable and safely reproducible across:
- Frontend screens.
- Database policies and RPCs.
- Triggers and constraints.
- Printed outputs and exports.
- Source-controlled migrations.
- Release/deployment procedures.

The most important work is to standardize business rules, close public RPC permission gaps, preserve an auditable migration chain, and verify all roles and print outputs once the user later authorizes testing.

## 2. End-to-end process map

The intended academic operation should follow this sequence. The order matters because downstream records depend on upstream identities.

~~~~mermaid
flowchart TD
  A[Institution branding and college codes] --> B[Departments and programmes]
  B --> C[Academic years and semesters]
  C --> D[Batch / intake cohort]
  D --> E[Specializations and subject catalogue]
  E --> F[Class sections]
  F --> G[Student admission and approval]
  G --> H[Enrollment into batch and section]
  H --> I[Faculty and subject assignments]
  I --> J[Daily periods and weekly timetable]
  J --> K[Teaching operations]
  K --> L[Attendance sessions and corrections]
  K --> M[Assignments and submissions]
  M --> N[Evaluation and published marks]
  L --> O[Attendance and exam eligibility]
  N --> O
  O --> P[Exam cycle, Hall Ticket and seating]
  P --> Q[Exam results]
  Q --> R{Backlogs remain?}
  R -->|Yes| S[Backlog / supplementary / revaluation]
  S --> Q
  R -->|No| T[Promotion or pass-out review]
  T --> U[Next semester or read-only archive]
~~~~

### Critical control principle

A later stage must not be allowed to conceal an earlier incomplete stage. For example:
- A student must not be admitted without a valid college/programme/batch identity.
- A student must not be placed in a section from another programme/campus.
- A faculty member must not mark a class that is not assigned to them or approved as their substitution.
- A missing attendance row must not silently become either present or absent without a defined rule.
- A result must not publish before the correct exam cycle and candidate scope is verified.
- A batch must not pass out before results/backlogs and discontinuation state are checked.

## 3. Target workflow definitions

### 3.1 Institution setup

**Entry condition:** The institution has confirmed its official campus codes, department names, programme list, semester pattern and capacity rules.

**Required sequence:**
1. Save branding, official address and print assets.
2. Create college codes and numeric codes.
3. Link departments to the applicable college codes.
4. Create programmes, duration, total semesters and study years.
5. Configure approved section capacity.
6. Create Academic Years with exact dates.
7. Create semester records under the correct Academic Year.
8. Create valid specializations.
9. Add the complete subject catalogue with code, credits, delivery type and semester.
10. Create the intake batch.
11. Create class sections for each active semester.
12. Attach subjects to sections.
13. Create faculty/staff accounts and profiles.
14. Assign primary faculty and co-teachers.
15. Configure daily periods and weekly timetable.
16. Review capacity, programme integrity and legacy mapping before admission opens.

**Acceptance conditions for the data model:**
- No duplicate college code.
- No subject without a defined programme/semester scope where the curriculum requires it.
- No section outside a valid programme/semester/batch context.
- No duplicate active cohort placement for the same student where the system expects one active enrollment.
- No section above configured capacity.
- No overlapping faculty or room timetable slots.

### 3.2 Admission and onboarding

**Entry condition:** The target programme, batch, college code and at least one valid section exist.

**Onboarding Staff path:**
1. Confirm the student identity and admission documents outside or inside the approved institutional process.
2. Capture the basic account and student data.
3. Select the correct admission type.
4. For TG ICET, capture the unique Hall Ticket Number and mandatory rank.
5. For Direct admission, do not carry ICET values.
6. Create the account through the retry-aware onboarding path.
7. Verify the finalization receipt.
8. Hand credentials to the student privately.
9. Admin reviews the resulting account and academic placement as required by institutional policy.

**Admin path:**
1. Open Pending Approvals or Add New User.
2. Verify email/account identity and duplicate roll/HTN constraints.
3. Verify the college code and department.
4. Verify programme and batch.
5. Verify admission type and conditional ICET data.
6. Verify roll number/student code.
7. Select the destination section with available capacity.
8. Assign specialization where applicable.
9. Approve/finalize.
10. Check the student's active enrollment and directory row.

**Failure behavior:** If Auth creation succeeds but database finalization fails, the system should resume using the same Auth identity; it should not produce duplicate student accounts.

### 3.3 Semester teaching cycle

**Entry condition:** The semester and section are active, subjects are assigned, faculty mappings exist and timetable is published.

**Routine daily flow:**
1. Faculty sees the day's timetable.
2. Faculty opens the class/subject in Take Attendance.
3. Faculty selects date and period.
4. Faculty confirms whether the session was conducted or cancelled.
5. Faculty marks each student.
6. Faculty saves the roster once.
7. HOD monitors shortage/corrections.
8. Faculty publishes assignments and maintains syllabus coverage.
9. Students submit assignment links before due time.
10. Faculty grades the current submitted version.
11. Faculty publishes marks/feedback.
12. Students review marks and attendance.
13. HOD reviews departmental progress.
14. Admin handles institutional exceptions.

### 3.4 Attendance session lifecycle

~~~~mermaid
stateDiagram-v2
  [*] --> NotCreated
  NotCreated --> Conducted: Faculty saves Conducted session
  NotCreated --> Cancelled: Faculty saves Cancelled session
  Conducted --> Corrected: Approved correction changes status
  Conducted --> Conducted: Reopen and resave
  Corrected --> Corrected: Further authorized correction
  Cancelled --> [*]
  Conducted --> [*]: Session locked by policy
  Corrected --> [*]: Session locked by policy
~~~~

The institution must define when a session becomes locked, how long faculty can edit, and who can request/review corrections. The database currently stores attendance_edit_window_hours and attendance_backdate_days. The UI/source and DB values must agree.

### 3.5 Assignment lifecycle

~~~~mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Published: Faculty publishes
  Published --> Closed: Stop accepting / deadline policy
  Published --> Published: Due date extended
  Closed --> Published: Reopen accepting, if allowed
  Published --> Archived: Archive
  Closed --> Archived: Archive
  Archived --> [*]
~~~~

Student submission lifecycle is separate:
- not submitted.
- submitted or late.
- under evaluation.
- evaluated.
- resubmission requested.
- additional submission version when approved.

The evaluation must be linked to one specific submission version. A newer version should not silently inherit marks from the older version.

### 3.6 Examination lifecycle

~~~~mermaid
flowchart TD
  A[Create exam cycle] --> B[Set programme, semester, type, subject dates and marks]
  B --> C[Calculate/freeze candidate eligibility]
  C --> D[Resolve condonation orders where approved]
  D --> E[Candidate checklist]
  E --> F[Approve Hall Ticket]
  F --> G[Register subjects and schedule]
  G --> H[Allocate room and seat]
  H --> I[Conduct exam]
  I --> J[Enter internal/external marks]
  J --> K[Validate and publish result]
  K --> L{Backlog?}
  L -->|Yes| M[Supplementary or revaluation]
  M --> K
  L -->|No| N[Promotion/pass-out processing]
~~~~

**Exam Controller must confirm:**
- Correct programme/semester/regular-or-supplementary cycle.
- Correct dates and FN/AN session.
- Candidate identity and Permanent HTN.
- Attendance and approved condonation.
- Photo/biodata/fee/subject checklist.
- Valid room capacity and seat number.
- Internal/external pass thresholds.
- Published status and the student's historical/current semester.

### 3.7 Promotion, backlog and pass-out

Recommended promotion process:
1. Publish results and reconcile subject status.
2. Identify pass, detained, completed-with-backlog, discontinued and passed-out states.
3. Check source and target section programme/semester relationship.
4. Check target capacity.
5. Check optional HOD recommendation.
6. Record Exam Controller verification if the institution uses it.
7. Preview promoted, detained and skipped counts.
8. Run the lifecycle-safe promotion RPC.
9. Verify previous and new enrollments.
10. Roll back only if an actual erroneous promotion occurred and the supported rollback guards allow it.

Recommended pass-out process:
1. Select the correct batch.
2. Review pass-out preview.
3. Resolve missing results.
4. Confirm backlog state.
5. Verify discontinued students remain discontinued, not passed out.
6. Confirm pass-out.
7. Archive roster and keep historical records read-only.
8. Reopen only with explicit reason and elevated authorization.

## 4. Role responsibilities and least-privilege model

| Role | Should own | Should not own by default |
|---|---|---|
| Admin | Institution setup, users/approvals, programmes/batches/sections, capacity, admissions, promotion authorization, branding, system settings, oversight/export | Unreviewed direct database changes; bypassing history/constraints |
| HOD | Department oversight, faculty/class review, attendance corrections, optional promotion recommendation, exam eligibility freeze, departmental calendar | College-wide account/role changes; unrestricted access to other departments |
| Faculty | Assigned classes, attendance, teaching timetable, assignments, submission evaluation, syllabus coverage, class resources, substitution request | Other faculty's unrelated classes; student programme/batch identity |
| Student | Own profile's permitted bio fields, own attendance/subjects, assignments, submissions, published marks, requests, own mail/notifications | Editing attendance/results/admission/HTN; seeing another student's private records |
| Exam Controller | Exam cycles, candidate verification, Hall Tickets, subject dates, seating, results, revaluation | Programme/semester/admission management; Admin-only account changes |
| Onboarding Staff | New student identity/basic admission capture and retry of incomplete new-student finalization | Edit/delete existing users, change roles, disable accounts, assign Permanent HTN |

**Role check should exist in two places:** frontend route guard for usability and backend RLS/RPC for enforcement. Frontend hiding is not authorization.

## 5. UI behavior standard — how every card and button should behave

Use one consistent interaction contract across the whole ERP.

### Cards
- KPI cards that are clickable must have a visible hover/focus state and a clear destination.
- Non-clickable metric cards must not look like buttons.
- Every KPI must define the population it counts (active vs all, current vs historical, approved vs pending).
- Cards must show loading, empty, error and stale states, not only a zero.
- A card's subtitle must identify its scope or date range.
- KPI cards should be keyboard accessible if clickable.

### Buttons
- A button must have one unambiguous action.
- Destructive actions must use a confirmation dialog and show the exact object/count affected.
- Save buttons must be disabled while saving and show progress.
- A successful save must show what changed and refresh affected lists/totals.
- Repeated clicks must not produce duplicate rows.
- Icon-only buttons must have an accessible label/title.
- Toggle buttons must expose selected state through aria-pressed or equivalent.
- Disabled buttons must include the reason (for example, attendance paused or no assigned class).
- Cancel must discard local unsaved edits; it must not silently persist partial values.
- Retry must repeat the same failed operation safely; it must not create a duplicate.

### Form behavior
- Required fields have visible labels and clear errors.
- Dependent selectors clear stale child values when parent selection changes.
- Programme, batch, campus and section selectors must remain in scope.
- Date range start must not exceed end.
- Numeric values must enforce min/max and precision.
- Unique fields must be checked server-side; a frontend pre-check is only a convenience.
- Form submission must be idempotent or protect against duplicate clicks.
- Success and validation errors should be tied to the specific field/entity.

### Tables, filters and pagination
- Every table should declare a stable sort order.
- Search should identify which fields are searched.
- Filters should show current selections and have one clear reset action.
- Counts should match the visible filtered dataset or be labelled as global totals.
- Pagination should handle all records, not stop silently at the first 1,000 rows.
- Export should use the same selected filters as the table.
- Empty, loading, access denied and data error states must differ.

### Print and export
- Print preview should show institution, scope, date range, page orientation and generated-at time.
- Official prints must carry a template/version and authorized signatory where required.
- Bulk print actions should display how many records will be printed.
- CSV output must escape spreadsheet formula prefixes.
- XLSX outputs should preserve identifiers as text where leading zeros are meaningful.
- A printed snapshot is not automatically a signed/approved original.

## 6. Priority correction register

### P0 — fix before broad production use

| ID | Work | Desired outcome | Owner |
|---|---|---|---|
| P0-01 | Reconstruct and check in source-controlled Supabase migrations | Live DB can be reproduced and safely upgraded | DB/Release Admin |
| P0-02 | Remove anon access to next_certificate_number and add authorization | Anonymous users cannot consume official certificate sequence | DB Admin |
| P0-03 | Remove anon access to record_erp_migration | Anonymous users cannot alter migration history | DB/Release Admin |
| P0-04 | Rework resolve_login_email response | Student email is not enumerable from roll/HTN lookup | Auth/Security |
| P0-05 | Standardize attendance denominator and late/OD/missing record logic | Same percentage on Student, HOD, Admin, history, reports and exam eligibility | Academic Policy + DB |
| P0-06 | Document and review the 162 SECURITY DEFINER function grants | No unneeded public execution and all RPCs have a defined caller/role model | DB/Security |

### P1 — improve reliability and operational completeness

| ID | Work | Desired outcome |
|---|---|---|
| P1-01 | Add complete restorable backup/recovery process | Recovery covers database, Auth, storage and deployment |
| P1-02 | Reconcile deployment target and Node version docs | One reproducible Pages/Worker deployment target |
| P1-03 | Version source, database schema and frontend together | Release identity is unambiguous |
| P1-04 | Repair/replace test source and package script | A future authorized QA run is reproducible |
| P1-05 | Validate historical enrollment carry-forward | Transfers between sections do not lose attendance/results |
| P1-06 | Confirm and document correction request self-service UI | Students/faculty know how to report an attendance mistake |
| P1-07 | Make all print templates share branding and consistent date/scope labels | Official outputs are predictable |
| P1-08 | Validate bulk actions with capacity and duplicate safeguards | Bulk assignment cannot partly succeed without clear reconciliation |
| P1-09 | Add effective-dated timetable version history if required | Old timetable for historical dates can be reconstructed |
| P1-10 | Add a full role-action matrix backed by RLS policy tests later | Permissions are consistent for all six roles |

### P2 — usability and scale improvements

| ID | Work | Desired outcome |
|---|---|---|
| P2-01 | Unified activity/change history view | Admin/HOD can trace a student lifecycle action without jumping tables |
| P2-02 | Standardize table empty/loading/error states | Users can distinguish no data from an API failure |
| P2-03 | Add export manifests and record counts | Admin knows exact date/scope/filters in the exported file |
| P2-04 | Make KPI card scope visible | Avoid counts that mix historical and active students |
| P2-05 | Add clear print-preview step for all mass printing | Reduce wrong-cycle/wrong-class printing |
| P2-06 | Align settings/help text with current business rules | Users see live, not legacy, instructions |
| P2-07 | Version FAQ and Beginner Mode content by release | Help content remains accurate after UI changes |

## 7. Required decisions from the institution

These are business-policy decisions, not coding guesses. Record one approved answer for each before implementation.

| Decision | Current evidence | Required answer |
|---|---|---|
| Attendance denominator | Current summary and historical view differ | All conducted sessions or only rows with a mark? |
| Late mark | DB setting exists; browser reports currently count Late as present | Should late count toward attendance percentage? |
| Missing mark | Current views interpret missing record differently | Blank/pending or absent after session finalization? |
| OD calculation | OD is a distinct enum and often counts as present | Always present for percentage? Any caps and evidence rules? |
| Shortage/condonation thresholds | UI shows >=75 eligible, 65–74.9 condonation, below 65 below-limit/detained | Confirm against current university rules |
| Section capacity | Programme default capacity and database enforcement exist | Is capacity hard limit or Admin-approved override? |
| Promotion governance | Admin final, HOD recommendation optional, Exam Controller informational in Phase 2 | Confirm all roles and final authority |
| Primary teaching assignment | Phase 2 permits one primary and multiple co-teachers | Confirm whether any special multi-primary exception exists |
| Direct vs TG ICET admission | Release notes specify required ICET fields for TG ICET only | Confirm exact required fields and verification documents |
| N+2 course completion | Batch has max_completion_year | Confirm treatment of readmission/leave gaps |
| Pass-out eligibility | Missing-result preview, backlog and discontinuation guards | Define final clearance checklist |
| Fees | Current page redirects to external portal | Is that sufficient or is an internal fee ledger required? |
| Timetable history | Weekly repeating slots are projected to dates | Is historical timetable reconstruction required? |
| Backup | Exports exist, restore workflow does not | Define RPO, RTO, retention and restore owner |
| Certificate sequence | DB sequence generates number | Who is authorized to consume a number and at what step? |

## 8. Module coverage matrix

| Module | Current UI exists | Data model exists | Main audit point |
|---|---|---|---|
| Branding | Yes | Yes | Verify print assets and public fields |
| College codes | Yes | Yes | Prevent mismatched admission/section code |
| Departments | Yes | Yes | Department/code assignment correctness |
| Programmes | Yes | Yes | Capacity and curriculum scope |
| Academic years | Yes | Yes | Date/year-current lifecycle |
| Semesters | Yes | Yes | Activation/archive and dependencies |
| Batches | Yes | Yes | Cohort identity vs section identity |
| Specializations | Yes | Yes | Programme/student specialization integrity |
| Subjects | Yes | Yes | Subject semester/type/scope |
| Sections | Yes | Yes | Capacity and programme-semester consistency |
| Onboarding | Yes | Yes | Auth/database retry and identity privacy |
| User approvals | Yes | Yes | Duplicate checks and admin authority |
| Teaching assignments | Yes | Yes | One primary/co-teacher model |
| Timetable | Yes | Yes | Clashes and historic versioning |
| Faculty attendance | Yes | Yes | Formula consistency, pause, backdate and OD |
| Attendance reports | Yes | Yes | Calculation and export consistency |
| Attendance corrections | HOD review UI and DB records exist | Yes | Verify student/faculty submission entry point |
| Assignments | Yes | Yes | Due-date and assignment state |
| Admin Assignment Analytics | Yes (Admin-only, read-only) | Yes (existing assignment/submission/evaluation data) | Uses existing Admin SELECT RLS; verify historical roster denominator and latest-version matching during future QA |
| Submission versions | Yes | Yes | New version vs stale grade |
| Evaluations | Yes | Yes | Draft vs published |
| Marks matrix | Yes | Derived from assignment/evaluation data | Distinguish from university result |
| Syllabus coverage | Yes | Yes | Scope by historical semester |
| HOD oversight | Yes | Yes | Department isolation |
| Requests | Yes | Yes | OD policy and certificate sequence grant |
| Calendar | Yes | Yes | Repeating timetable vs historical event |
| Notifications | Yes | Yes | Per-user access and delivery scope |
| College mail | Yes | Yes | Internal message vs external email |
| Resources | Yes | Yes | URL/file availability and access |
| Announcements | Yes | Yes | Role/department audience restrictions |
| Exam cycles | Yes | Yes | Cycle scope and published lock |
| Eligibility | Yes | Yes | Attendance rule source of truth |
| Hall Tickets | Yes | Yes | Checklist/signature/date integrity |
| Seating | Yes | Yes | Capacity and approved candidate only |
| Results | Yes | Yes | Mark/component validation |
| Supplementary | Yes | Yes | Backlog sync and cycle chain |
| Revaluation | Yes | Yes | Fee/payment verification and audit |
| Pass-out archive | Yes | Yes | Preserve historical and discontinued records |
| Backlog ledger | Yes | Yes | Correct backlog definition and output |
| Admin exports | Yes | Data exists | Not a full backup/restore |
| System help/accessibility | Yes | Mostly browser-local | Keep help text aligned |
| Problem reports | Yes | Yes | Workflow status and response |
| Security audit | Partial UI/DB capabilities | Yes | Function ACL manifest absent |
| Migration management | No source migration directory in repo | Partial live migration metadata | Reconstruct exact migration source |

## 9. What the ERP is not yet evidenced to provide

Do not promise the following as implemented just because they are common ERP features:

- Full fee collection and accounting ledger.
- HR/payroll, leave encashment or employee appraisal.
- Hostel, transport, library circulation or inventory management.
- Native file storage for student/faculty submissions; current workflow stores external links.
- Complete automated backup and restoration from the Admin UI.
- Full SMS/push/email-delivery provider management.
- A complete historical timetable snapshot/version archive.
- An online examination engine with question paper authoring/proctoring.
- External university API integration for admission/results unless a separate connector is added.

These may be future modules, but they need requirements, data ownership, security and operational scope before being represented as part of the current platform.

## 10. Future validation plan — intentionally not executed in this audit

The user explicitly requested no testing at this stage. When the institution authorizes it, a separate plan should cover:

1. Build and dependency validation.
2. Route walk-through for all six roles.
3. RLS negative access tests (try to read/write another department/student/assignment).
4. Attendance calculation fixtures including missing mark, cancelled session, OD, Late toggle and transfer.
5. Capacity and concurrent enrollment attempts.
6. Promotion preview, promotion, rollback and pass-out edge cases.
7. Assignment late submission, resubmission, stale evaluation and published marks.
8. Exam eligibility, ticket approval, room capacity, results, supplementary and revaluation.
9. Print preview on mobile/desktop browser and PDF output.
10. CSV/XLSX row counts, formula safety and identifier formatting.
11. Database backup/restore exercise.
12. Staging migration rehearsal and rollback.

No portion of that plan was executed during this documentation audit.

## 11. Final operational recommendation

Treat the current project as an ERP with substantial academic lifecycle coverage but with documented consistency, security and release-governance work remaining. The right next engineering step is not a rewrite. It is a controlled reconciliation of policy, database, migration source and UI behavior, followed by narrowly scoped fixes in priority order. Preserve the existing project, academic history and database constraints while doing so.
