# College ERP — Complete Operations & User Manual

**Audit snapshot:** 17 December 2026  
**Source repository:** phaniinapakolla1-lang/COLLEGE-CMS  
**Source branch:** main  
**Source commit inspected:** e1c4f059e909607f038d8d2b1a5343ac1b5ff005  
**Application package version:** 5.8.58  
**Purpose:** Explain the currently implemented ERP from institution setup through student graduation, including role workflows, screen controls, attendance, assignments, marks, examinations, reports, printing, and exports.

> **Important scope note:** This manual describes the source code and live database structure inspected on the date above. It distinguishes implemented behavior from operational recommendations and audit findings. It does not claim that every workflow has been tested. No tests, build, browser walkthrough, migration, or production write was performed for this audit.

---

## 1. How to read this manual

Each module uses three labels:

- **Implemented:** Visible in the current UI or represented in the current database functions, tables, views, or constraints.
- **Expected operating procedure:** A recommended sequence for staff to use the existing feature correctly.
- **Audit note:** A limitation, ambiguity, or issue found during static source/database inspection. It is not silently treated as a working feature.

The project is a role-based academic operations system. It is not currently a complete fee-accounting, HR/payroll, library, hostel, transport, or government-portal suite. A button that opens an external portal is not the same as an internal module that processes those transactions.

## 2. What the ERP manages

The application currently provides these main areas:

1. Institution identity, college codes, departments, programmes and academic configuration.
2. Student and staff accounts, approvals, onboarding, student identity, batches and sections.
3. Faculty subject assignments and a weekly timetable.
4. Faculty attendance, attendance summaries, bulk reports, monthly registers and printing.
5. Assignments, student submissions, evaluation, marks and feedback.
6. Departmental oversight and selected approval workflows.
7. Examination cycles, eligibility, hall tickets, seating, results, supplementary exams and revaluation.
8. Student leave, OD and certificate requests.
9. Academic calendar, notifications, resources, syllabus coverage, announcements and internal college mail.
10. System appearance, accessibility, error reports, audit history and selected CSV/Excel exports.

## 3. The academic model — understand these terms first

The ERP contains several related but different records. They must not be treated as interchangeable.

| Record | Meaning | Main use |
|---|---|---|
| College Code | Institutional campus/wings identity | Separates campus/college-code scope |
| Department | Academic department | Owns programmes and departmental scope |
| Programme | Course such as MCA or MBA | Defines duration, semesters and default section capacity |
| Academic Year | Date-bounded academic administration period | Sets start date, end date and current-year flag |
| Semester | A numbered academic term associated with an academic year | Enables or archives the current teaching term |
| Batch | A student intake/cohort with start and end years | Tracks the cohort through its course lifecycle |
| Specialization | Programme/department specialization, when used | Classifies student and curriculum specializations |
| Subject | A curricular subject, its code, type, category and credits | Curriculum and teaching |
| Class Section | A teaching group such as a class/section for a semester and batch | Enrollment and classroom attendance |
| Enrollment | A student's membership in a class section for a semester | Current placement and historical promotion chain |
| Teaching Assignment | A faculty-to-subject-to-section link | Determines what faculty can teach and mark |
| Timetable Slot | A recurring weekday/time/room for one teaching assignment | Calendar and faculty schedule |

**Crucial distinction:** An Academic Year is a date range. A Batch is the intake cohort. A Semester is a term in that academic year. A Class Section is the actual teaching group. A student's Enrollment links the student to that section. Changing one of these should not casually overwrite the others.

The current database stores academic-year dates in **academic_years**, semesters in **semesters**, intake cohorts in **batches**, class groups in **class_sections**, and student placement/history in **enrollments**.

## 4. Full college lifecycle — from initial setup to graduation

### Stage 1 — prepare institution identity

**Screen:** Admin → College Branding  
**Source:** AdminCollegeBrandingPage.tsx  
**Database:** erp_settings, RPC admin_save_college_branding

Set the institution's public identity before generating official documents.

Available identity fields include:
- College name and subtitle.
- Address and website.
- Tagline and description.
- College logo.
- Principal signature.
- College stamp.
- Controller of Examinations signature.
- Default examination instructions and hall-ticket template.

**Save** persists the branding. **Reset Changes** discards the unsaved local edits. Image validation is performed in the UI. Branding is reused by the login screen, application shell, hall tickets and printable certificate/report headers where the relevant page loads branding.

**Audit note:** Branding is not an academic record. It should be completed before mass printing. Confirm the logo, signatures, seal, address and exact spelling with the institution before printing official records.

### Stage 2 — define college codes

**Screen:** Admin → Academic Setup → 0. College Codes  
**Source:** AdminAcademicSetupPage.tsx  
**Database:** college_codes, department_college_codes

For each institutional wing/campus, enter:
- College Code (required; normalized to uppercase in the UI).
- Numeric/university code (optional).
- Campus/wing name (required).

**Add College Code** creates the institutional code. **Edit** opens inline editing. **Save** commits the edited code/name. **Cancel** discards the edit. An active/inactive control allows a code to be retired from new use while preserving the existing academic records.

Departments can be associated with one or more college codes through department_college_codes. College codes are not hardcoded to two particular campus names in the UI.

**Expected procedure:** Add and verify all institutional codes first. Then connect the relevant departments to the codes. Use the approved code consistently during admission, enrolment and section assignment.

**Audit note:** Do not deactivate or rename a code without checking existing students, active sections, batches and hall tickets. The database has a guard against unsafe deactivation/deletion when a code is in use.

### Stage 3 — create departments

**Screen:** Admin → Academic Setup → 1. Departments  
**Database:** departments, department_college_codes

A department has a code and name. Admin creates and edits departments and links each department to supported college codes.

A department provides the organizational boundary for:
- Programmes.
- Faculty/HOD membership and HOD oversight.
- Subject catalogues.
- Departmental dashboards and announcements.
- Department-specific calendar and examination workflows.

**Expected procedure:** Create the exact official department codes and names. Link each department to the proper institutional codes. Do not create duplicate departments merely because the same department is offered at more than one campus unless the institution's actual organizational structure requires it.

### Stage 4 — configure programmes

**Screen:** Admin → Academic Setup → 2. Programmes  
**Database:** programs

Programme fields currently represented include:
- Department.
- Programme code and name.
- Duration in years.
- Study years.
- Total semesters.
- Default section capacity.
- Active/inactive flag.

**Create Programme** adds the programme. Inline **Edit / Save / Cancel** controls change the programme configuration. The active toggle controls whether the programme is available for new setup; the code comments state existing records are retained when deactivated.

**Expected procedure:** Create one programme record for each actual academic programme. Check total semesters against the university-approved curriculum. Configure the default section capacity before student placement. Duration and total semesters are separate values; don't use duration years as a substitute for semester count.

**Audit note:** The default capacity is configured at programme level and enforced by a database trigger/view. Do not treat a UI count as permission to exceed capacity.

### Stage 5 — create academic years and semesters

**Screen:** Admin → Academic Setup → 3. Academic Years & Semesters  
**Database:** academic_years, semesters

An academic year stores:
- Label.
- Start date.
- End date.
- Current-year indicator.

A semester stores:
- Academic year link.
- Number.
- Label.
- Active flag.

**Expected procedure:**
1. Create the academic year with exact approved start and end dates.
2. Ensure its dates are chronologically valid.
3. Create the required semester records and their numbers/labels.
4. Activate the term that is currently being taught.
5. Archive/deactivate a completed term only after the institution has closed attendance, submissions, marks and examinations as appropriate.

**Create Semester** adds a term. **Activate / Archive** switches its operational state. **Delete** is a guarded administrative action: the UI calls admin_delete_semester and the database checks dependencies; a forced cascade is a destructive operation and must not be used as ordinary cleanup.

**Audit note:** The UI also has batch-related semester setup helpers. A semester should still be connected to the correct Academic Year. Do not create duplicate semester rows for every section. Sections point to semester records; sections are not semesters.

### Stage 6 — create and manage batches

**Screen:** Admin → Academic Setup → 2b. Batches & Promotion  
**Source:** AdminBatchesAndPassoutPanel.tsx  
**Database:** batches, enrollments, academic_years, semesters

A Batch is the intake cohort. Its core data includes:
- Programme.
- Batch label.
- Start year and end year.
- Status: active or passed_out.
- Optional notes.
- Maximum completion year (N+2 policy metadata).
- College-code identity.

**Create Batch** starts a cohort. **Edit / Save / Cancel** changes editable batch metadata. A batch can be associated with semester setup and the class sections that teach the cohort.

**Important:** Do not create a separate batch for every section. The batch represents the intake cohort; sections represent the groups within that cohort. The source contains explicit batch and section workflows. Whether the institution shares a cohort identifier across multiple campus codes must follow the current Phase-2 mapping rules and be confirmed against actual programme/campus records.

**Expected procedure:**
1. Create the intake batch for the right programme and approved intake years.
2. Verify its college-code association.
3. Prepare the semester sequence for that cohort.
4. Create class sections for the relevant semester.
5. Enroll students into the correct section.
6. Assign subjects and faculty.
7. Configure the weekly timetable.

### Stage 7 — create specializations (where required)

**Screen:** Admin → Academic Setup → 4. Specializations  
**Database:** specializations, student_specializations

A specialization has a department, code and name, and may have programme scope. Student specialization selections are stored separately in student_specializations.

**Add Specialization** creates one. **Edit / Save / Cancel** updates it. Student specializations are assigned through Users & Approvals.

**Expected procedure:** Only configure specializations that the programme actually uses. Keep the programme relationship explicit. A student must not be assigned to a specialization belonging to another programme; the database contains validation for this relationship.

### Stage 8 — create the subject catalogue

**Screen:** Admin → Academic Setup → 5. Subjects  
**Database:** subjects

Subject records include:
- Department and programme scope.
- Subject code and name.
- Credits.
- Delivery type (for example, theory or practical).
- Subject category (for example, core or specialization).
- Specialization scope, if applicable.
- Semester number.

**Create Subject** adds a subject. Inline **Edit / Save / Cancel** updates its metadata. The UI distinguishes the subject's category from its delivery type.

**Expected procedure:** Check each subject code, name, semester, credit value, theory/practical classification and specialization scope against the approved syllabus. Assigning a subject to a programme/semester is not the same as assigning it to an individual section.

### Stage 9 — create class sections and assign subjects

**Screen:** Admin → Academic Setup → 3b. Sections  
**Source:** AdminSectionsWorkspace.tsx  
**Database:** class_sections, class_section_subjects, batches, semesters, programs

A section is created with its programme, semester, batch, college code, name and section code.

The section workspace provides:
- **Subjects** sub-tab.
- **Faculties** sub-tab.
- **Students** sub-tab.
- Subject kind filters: All, Core, Specializations, Practicals/Labs.
- Select/add/remove controls.
- Section edit and remove actions.

**Add Selected** links selected subjects to a section using the section-subject mapping. **Remove** removes the subject mapping, subject to database dependency controls. **Edit Section / Save / Cancel** changes section metadata. **Remove Section** invokes the guarded removal flow.

**Expected procedure:** Create a single section for each actual class group. Attach the subjects that the section must study in that semester. Do not create one section for every subject.

### Stage 10 — enroll students into sections

**Screens:** Admin → Users & Approvals; Admin → Academic Setup → Sections  
**Database:** profiles, student_profiles, enrollments

The student account and the academic placement are separate concepts:
- profiles stores login/account identity and general personal fields.
- student_profiles stores student identity and lifecycle attributes.
- enrollments stores the semester/section placement and historical promotion chain.

Admin can:
- Create an individual account.
- Review pending registrations.
- Edit an existing student's profile.
- Assign college code, department, programme, batch, section, roll number, admission year, specialization and admission details.
- Bulk import students from CSV with preview/validation.
- Bulk assign selected students.
- Filter unassigned students and select the destination section.
- Use Auto-Split when multiple sections exist and there are unassigned students.

**Enroll Selected** commits a selected placement. **Select First** and selection checkboxes are selection helpers. **Move / Move All** changes the selected student's placement through the supported workflow. **Auto-Split** distributes an unassigned group across available sections according to the UI/backend rules; it must not be treated as arbitrary random placement.

The database includes a section-capacity enforcement trigger and a view that reports current active students and remaining seats. The DB also stores historical enrollment metadata so semester promotion can preserve the previous enrollment.

**Expected procedure:** Verify each student's programme, college code, batch and admission data before enrollment. Assign the student only to a section in the same correct programme/campus/semester context. Confirm capacity before a bulk operation.

### Stage 11 — admissions and onboarding roles

#### Onboarding Staff

**Screen:** Onboarding Staff Portal  
**Source:** OnboardingStaffPortal.tsx  
**Database:** onboarding_allowlist and student/profile/enrollment records through onboarding_finalize_student_v1

This role is create-only. Onboarding Staff can create new student login credentials and basic bio details, then view a read-only directory. The code explicitly restricts editing, deleting, deactivating existing accounts, changing roles and assigning Permanent Hall Ticket Numbers to Admin.

The admission form collects:
- Login email and password.
- Student name and roll number.
- Mobile and basic personal/bio fields.
- Department, programme and placement context.
- College code and batch.
- Admission type and ICET details where applicable.

**Create Student / Submit** starts account creation/finalization. If Auth account creation succeeds but profile finalization fails, the UI retains the pending email/user ID and asks staff to retry with the same email instead of making a duplicate account. **Copy Credentials** copies the login receipt to the clipboard.

**Credential safety:** The copied password must be handed to the student privately and changed/reset according to college policy. Do not place passwords in public spreadsheets, group chats or ordinary mail.

#### Admin approval

Admin can approve or reject pending user registrations. Approval finalizes role and academic details through the secure RPC workflow. For student accounts, the student code/roll number and programme/section association must be valid before approval is completed.

#### Admission type

The latest release notes describe two admission paths:
- **TG ICET:** ICET Hall Ticket Number is required and unique, and rank is required/positive.
- **Direct:** ICET rank and ICET Hall Ticket Number must not be retained.

This is business-rule documentation from the release notes; confirm the current form and validation against the live institution's approved admission policy before using it for an intake.

### Stage 12 — set up faculty profiles and teaching assignments

**Screens:** Admin → Users & Approvals; Academic Setup → 6. Class & Faculty Assignments  
**Sources:** AdminUsersPage.tsx, AdminFacultyAssignmentsWorkspace.tsx  
**Database:** profiles, faculty_profiles, teaching_assignments

A faculty account has a profile and a faculty-specific profile containing employee ID and designation. The teaching assignment then links:
- Faculty.
- Subject.
- Class Section.
- Semester.
- Teaching role (primary/co-teacher/substitute as configured).

The assignment workspace has two modes:
- **Assign by Faculty:** choose a faculty member and select relevant section/subject items.
- **Assign by Class / Section:** select a section and assign faculty for its subject groups.

It supports grouped subject checklists, bulk assignment and bulk removal, and a draft/save workflow for section assignments. Latest release notes describe one primary faculty per section-subject with multiple co-teachers allowed; substitute is a separate teaching role.

**Expected procedure:** First create and approve faculty accounts. Then assign subjects to the section. Then assign a primary teacher and any co-teachers. Verify the assignment appears in the faculty's class list before finalizing the timetable.

**Audit note:** One primary faculty per section-subject is a Phase-2 governance rule. Do not create two primary assignments to work around a staffing problem.

### Stage 13 — define daily periods and the weekly timetable

**Screen:** Admin → Academic Setup → 7. Periods & Timetable  
**Database:** erp_settings.class_periods, weekly_schedule_slots

Period configuration stores period labels and start/end times. UI shortcuts include **Load 6 Periods** and **Load 7 Periods**. These are presets, not proof of the institution's real timings.

The timetable workspace includes:
- Day selector.
- Period selector.
- Class/section and subject/faculty mapping.
- Room field.
- Add/delete timetable slot.
- Quick grid assignment.
- Copy timetable to another section.
- Auto-assign timetable.
- Class/teacher picker.
- Class/teacher view toggle.
- Print timetable.

**Add Slot** saves a recurring weekly slot. **Delete Slot** removes it. Copy/auto-assign helpers speed setup but every resulting slot must be checked. Database clash triggers protect overlapping assignments/rooms where the defined constraints apply.

**Print** opens a separate print document. The current print layout is A4 landscape and shows Monday–Saturday, period names/times, subject, class or faculty and room.

**Important calendar limitation:** The normal timetable is stored as recurring weekday slots. Calendar views project those slots into dates; the database does not store an individually dated historical occurrence for every future class. Changing a recurring slot can change the forward-looking projection. Do not treat the calendar as a versioned historical timetable archive.

### Stage 14 — resolve legacy programme mapping

**Screen:** Admin → Academic Setup → 8. Legacy Mapping Review  
**Database:** v_v55_programme_mapping_review and programme mapping RPCs

This tab exists to inspect older department-scoped subject, specialization and exam-cycle records and map them to the correct programme. Review the suggested target and scope note before saving a mapping.

**Expected procedure:** Map the old record to the correct programme in a controlled review. Do not delete and recreate old curriculum records just to make the review list disappear. Keep the operation non-destructive and retain the mapping history.

### Stage 15 — run the academic semester

After configuration and enrollment are complete:
1. Admin activates the current semester.
2. Faculty see their current active assignments.
3. Weekly timetable drives schedules and class availability.
4. Faculty mark attendance for each conducted slot.
5. Faculty publish assignments and evaluate submissions.
6. Faculty maintain syllabus coverage.
7. HOD monitors department teaching, attendance shortage and pending corrections.
8. Students use the active semester for attendance, assignments, marks, subjects and exam details.

The student Semester Switcher lists the student's enrolled semesters. Past semesters open in read-only archive mode. The banner explains whether the student is viewing a passed-out archive, completed-with-backlog archive or an earlier historical semester. **Return to Active Semester** returns to the current enrollment.

### Stage 16 — promote students to the next semester

**Screen:** Admin → Academic Setup → Batches & Promotion / Sections  
**Database:** enrollments, admin_promote_section_students, admin_promote_section_auto_next

Promotion should be a controlled change in enrollment, not a rewrite of the student's identity.

Current source/database concepts:
- Previous enrollment is linked using promoted_from_enrollment_id.
- Promotion date is recorded.
- A new active enrollment points to the next section.
- Detained students can be excluded from the regular promotion set.
- Discontinued and passed-out students are skipped by the lifecycle-safe promotion path.
- Same-programme and forward-semester guards are part of the promotion safety rules.
- HOD recommendation is optional in the Phase-2 workflow.
- Exam Controller verification is informational, not a substitute for the Admin promotion action.

**Recommended promotion sequence:**
1. Finish and publish the relevant results.
2. Review each student's academic status and pending backlogs.
3. Review the promotion preview and counts.
4. Separate detained students from the normal promotion set.
5. Obtain the HOD recommendation where the institution chooses to use it.
6. Run the supported promotion action.
7. Read the returned promoted/detained/skipped counts.
8. Verify the active section and the historical enrollment for a sample of affected records.
9. Use Undo Last Promotion only for a verified operational mistake and according to the confirmation flow.

### Stage 17 — detained, re-admitted, discontinued and backlog students

The student academic lifecycle is separate from login account status.

| Academic status | Meaning | Operational handling |
|---|---|---|
| active | Student is currently studying | Normal teaching, attendance, submissions and current-semester access |
| detained | Student did not progress normally | Exclude from regular promotion; use the official readmission/detention action |
| completed_with_backlog | Coursework completed but subject backlogs remain | Preserve academic history; supplementary exam process may remain available |
| passed_out | Course and academic lifecycle closed | Read-only academic archive and pass-out roster |
| discontinued | Student has discontinued/TC or other approved exit | Preserve records; block active teaching/attendance/request flows as guarded |

**Backlog Students** shows active-with-backlogs and post-course backlog cases. The ledger can be exported as CSV and printed as an A4 register. It is based on the database backlog ledger RPC, not a manually maintained spreadsheet.

**Pass-Out Batches** provides:
- Pass-out preview.
- Missing-results warning.
- Confirm & Mark Batch Passed Out.
- Pass-out roster archive.
- Export Pass-Out Roster CSV.
- Print Archive (A4).
- Reopen Batch, where permitted and confirmed.

Never mark a batch passed out without reviewing the preview. The database preserves discontinuation separately and protects archived records. Reopening a passed-out batch is an exceptional recovery workflow, not an ordinary edit.

### Stage 18 — final graduation / alumni archive

The final state should preserve:
- Student identity and admission fields.
- All historical enrollment rows.
- Attendance and correction history.
- Assignment submissions, versions and evaluations.
- Examination registrations, tickets, results and revaluation history.
- Backlog clearance and award information where available.
- Pass-out batch/archive record.

The system includes an auto-graduate-on-backlog-clear trigger described in the changelog. A completed-with-backlog student may transition to passed_out when the required published results clear the final backlog. The exact eligibility should be confirmed against the live function body and the institution's current university regulations before relying on it operationally.

---

## 5. Faculty attendance — complete workflow

### 5.1 What one attendance session represents

A session is keyed to a teaching assignment, date and period slot. It records who took it, whether it was conducted or cancelled, and the student's status records.

Main records:
- attendance_sessions: the class/subject/date/period session.
- attendance_records: one status per student for that session.
- attendance_corrections: audit trail of changed statuses.
- attendance_correction_requests: requests for a status correction.
- erp_settings: daily periods, pause state, edit-window and backdate settings.

### 5.2 Taking attendance

**Screen:** Faculty → Take Attendance  
**Source:** FacultyAttendancePage inside FacultyDashboard.tsx

**Step 1 — choose Class & Subject.** Select a teaching assignment from the class selector. The list comes from the faculty's assigned teaching assignments; inactive semesters and passed-out batches are filtered.

**Step 2 — choose Session Date.** The date control identifies the date of the class. Future dates are rejected by the save handler. Database guards also enforce allowed attendance dates/backdating.

**Step 3 — choose Period / Time Slot.** Select the slot whose configured start/end time matches the lecture/lab. The save handler validates slot number 1–12.

**Step 4 — choose Session Status.**
- Conducted: the session is an actual class and student records will be saved.
- Cancelled: the session is recorded as cancelled and student marks are not written for it.

**Step 5 — inspect the roster.** The page loads students with active enrollments in the selected class section. Discontinued and passed-out academic statuses are excluded. The roster is sorted by student name. When an existing session is reopened, the saved attendance statuses are loaded rather than resetting the whole class.

**Step 6 — mark each student.**
- Present: physically attended.
- Absent: did not attend.
- Late: attended late.
- OD (Approved): approved on-duty mark; the ordinary Present/Absent/Late controls are not shown for this protected record.

The current three status controls are selectable buttons. The selected state is intended to be visibly highlighted:
- Present = solid green background, white text.
- Absent = solid red background, white text.
- Late = solid amber background, dark text.
Only one of the three statuses is selected for a student at a time. The selection updates the local roster until the Save Attendance action persists it.

**Step 7 — review totals.** The summary badges show Present, OD, Absent and Late counts. Use the roster status filter or search field to narrow the displayed rows. Filtering the display does not define a different class roster.

**Step 8 — Save Attendance.** One save commits the session and its roster. The UI creates/updates the attendance session using the teaching assignment/date/slot conflict key, then upserts the roster statuses for a conducted session. The save button is disabled when attendance is globally paused, while a save is in progress, or when there is no roster.

**Step 9 — Export CSV (optional).** Exports the roster's roll, name and status for the selected date. It is a simple CSV snapshot, not an official signed register.

### 5.3 Existing session and re-opening

On selecting a previously recorded class/date/period, the page looks up the existing session and its attendance_records. Existing values should be displayed. The faculty member should inspect the status before saving again. Re-saving a conducted session upserts the currently displayed roster values; it can therefore change previously saved statuses when the user edits them.

### 5.4 Global attendance pause

Admin can stop attendance college-wide. Faculty sees a warning banner containing the admin reason. Save Attendance is disabled while the pause is active. Admin must resume attendance before faculty can save again.

### 5.5 OD handling

Approved OD is a separate status, not an ordinary faculty shortcut. Student requests support on-duty periods through slot_numbers; approved OD data can be linked to attendance_records through od_request_id and preserves original_status. The schema includes a semester-scoped OD cap in the release history. OD counts as present in the current attendance summary view and bulk matrix.

### 5.6 Attendance correction process

The database has:
- attendance_correction_requests, containing requested status, reason, requester and review state.
- attendance_corrections, recording old status, new status, reason, actor and date.
- HOD review RPC review_attendance_correction.

HOD Oversight exposes pending correction requests with Approve and Reject controls. Archived/cancelled session and policy guards are described in the changelog. A correction should have a reason and be reviewed through the authorized route, not directly overwritten in SQL or spreadsheet.

**Audit note:** Confirm the exact correction-request submission controls available to students/faculty in the current UI before describing a self-service request entry point as live. The database workflow exists, but the source inventory does not justify assuming every role can submit one.

### 5.7 Substituted attendance

If the assigned faculty is unavailable, the Proxy & Substituted Periods page handles a request/approval flow. The record identifies the original faculty, substitute faculty, date, slot, reason and status. After approval, the substitute faculty can open Take Substituted Attendance and mark the roster. The substituted-attendance RPC records the marks and notes, and the session records the substitution metadata. Database guards prevent double-booking and protect already recorded slots.

---

## 6. Attendance reports, bulk view, monthly register and printing

**Screen:** Attendance Reports & Bulk Print  
**Source:** AttendanceReportsPage.tsx and attendanceReportUtils.ts  
**Available roles:** Admin, HOD and Faculty

This is a reporting screen, not the normal faculty roll-call editor.

### 6.1 Report filters

The report page supports:
- Department.
- Class / Section.
- Subject.
- From date and To date.
- Student search (including student name, roll number and Permanent HTN where available).
- Eligibility band.
- Clear/reset filters.

Eligibility bands shown in the UI:
- All Students.
- At least 75% Eligible.
- 65%–74.9% Condonation Band.
- Below 65% Below Limit / Detained.

These bands are operational labels in the application. The institution must validate the actual threshold and condonation rules against its current university regulations before treating them as statutory outcomes.

### 6.2 Report views

| View | What it groups | Why to use it |
|---|---|---|
| Bulk Students View | Student rows with one column per subject and an overall percentage | Compare the whole class and identify shortage students |
| By Student | Attendance totals for each student | Inspect one student's attendance |
| By Class / Section | Aggregated counts by section | Compare sections/classes |
| By Subject | Aggregated attendance by subject | Identify subject-level teaching/attendance patterns |
| Daily Attendance | Sessions on a date or date range | Inspect daily registers |
| Monthly Register | One student row and day columns for a selected month | Print a month-wise register |

### 6.3 Bulk student matrix

The bulk matrix creates a student-by-subject grid. Each student's row includes:
- Roll number and name.
- Class/section label.
- Subject-specific totals/percentage.
- Overall conducted/present/late/absent totals.
- Overall percentage.
- Shortage marker.

It is designed to avoid separate manual calculation of every student's subject percentage. Use Department/Class/Subject/date filters before exporting or printing if only one unit is required.

### 6.4 Monthly attendance register

The monthly register displays days of the selected month as columns and students as rows. A day can contain more than one session because a student may have multiple periods on that date. The register utility retains multiple session marks within the date cell rather than collapsing them into one mark.

Blank cells remain blank; the utility explicitly does not silently convert missing cells to absences. This is important: a blank can mean no matching recorded session, not a verified absence.

### 6.5 Print and export actions

| Button | Output |
|---|---|
| Export Excel (.xlsx) | Styled attendance workbook for the currently selected filter/view payload |
| Export CSV | CSV export of current report data |
| Print A4 (Bulk Register) | Bulk register print layout containing the report tables |
| Print Bulk Student Slips | Individual student attendance slips in one bulk print job |
| Print Daily / Date-Range Register | Daily or selected-range session register |
| Print Monthly Register (A4 Landscape) | Month calendar/register in landscape format |
| Today's Attendance / Yesterday's Attendance | Quick-set the daily date filter |
| Clear Date Range | Clears selected date range |
| Eligibility buttons | Filter by attendance eligibility band |
| View tabs | Switch bulk/student/class/subject/daily/monthly report aggregation |

Use print preview before sending to a physical printer. A4 printouts may be saved as PDF from the browser print dialog. A CSV/Excel export is data output, not an approved signed attendance book.

---

## 7. Assignments, submissions, evaluation and marks

### 7.1 Faculty creates an assignment

**Screen:** Faculty → Assignments & Tracker  
**Source:** FacultyAssignmentsPage inside FacultyDashboard.tsx  
**Database:** assignments, assignment_resources, teaching_assignments

The faculty member chooses a teaching assignment/class/subject and creates an assignment with:
- Title.
- Category (preset or custom).
- Instructions/description.
- Assigned date and due date/time.
- Maximum marks.
- Late submission rule.
- Resubmission rule.
- Reference URL or supporting resource link.

The assignment can be kept as a draft or published. Only published assignments are visible to students as active work.

Controls include:
- **Create Assignment:** open the creation form.
- **Publish:** make the assignment visible to students.
- **Stop Accepting:** close the accepting state.
- **Accept Assignments:** reopen acceptance where the state allows.
- **Extend Date:** call faculty_extend_assignment_due.
- **Edit / Save Changes:** edit title, category, max marks, description and reference URL through faculty_update_assignment_details.
- **View Student List:** open the student submission tracker.
- **Approve / Reject:** review student resubmission requests.

A due date must not precede the assigned date. Archived sections are protected from ordinary writes.

### 7.2 Student submits an assignment

**Screen:** Student → Assignments  
**Database:** submissions and submission_versions

The student:
1. Opens the published assignment.
2. Reads instructions, due time and maximum marks.
3. Opens/preview the linked reference material, where supported.
4. Places the assignment file in Google Drive or another permitted HTTPS source.
5. Enters the permitted file/share URL.
6. Confirms the final submission using the explicit confirmation dialog.

The confirmation has **Yes, submit** and **Not yet**. Choosing Not yet closes/cancels the final submission action. Choosing Yes, submit calls submit_assignment, which stores the submission and file reference. A submission version records the version number, submission time, late flag and Drive URL/file ID.

The app stores a link and file metadata. The ERP does not become the storage host for the student's original Drive document.

### 7.3 Submission versions and resubmission

When resubmission is permitted, each submission version is retained. A student can expand **Details** / **Minimize** to view version history. **Ask Resubmission Request** opens the reason field; **Send Request** calls student_request_resubmission. Faculty reviews the request and approves or rejects it. A new version can make an earlier evaluation stale; the database trigger resets the stale evaluation association according to the release history.

### 7.4 Faculty evaluates a submission

**Screen:** Faculty → Evaluate Submissions  
**Source:** EvaluationWorkspace.tsx  
**Database:** submissions, submission_versions, evaluations

The evaluation screen allows:
- Assignment filter / Show All Assignments.
- Open the student list.
- Open a student's submission.
- Navigate Previous Student / Next Student.
- Toggle Fullscreen.
- Enter marks and feedback.
- **Save Draft:** save evaluation without publishing.
- **Publish:** release marks/feedback to the student.
- **Request Resubmission:** initiate the permitted resubmission review path.
- Back to Assignments / Back to Student List.

An evaluation records the submission ID and the specific graded version ID, marks, feedback, status, evaluator and timestamps. This ties a grade to the actual version reviewed.

**Expected procedure:** Open the student's current version, verify the submitted file, enter marks within the maximum, write feedback, save draft if still reviewing, and publish only after the marks are final.

### 7.5 Student sees marks

**Screen:** Student → Marks & Feedback  
Only published evaluations are surfaced in the student marks table. Columns include assignment, subject, marks obtained/max marks and faculty feedback. A draft evaluation is not a published result.

### 7.6 Assessment Marks Matrix

The faculty assignment tracker can build a category-wise marks matrix from assignment categories:
- Category groups.
- Student rows.
- Marks per assignment.
- Category subtotals.
- Grand total.
- Print/Save PDF.
- Export Excel (.xlsx).

**Print / Save PDF** opens a formatted print document. **Export Excel (.xlsx)** creates a workbook through assessmentMatrixUtils.ts. The output is a marks matrix for the selected class/assignment grouping, not the same record as the official university exam result.

### 7.7 What is not included

There is no evidence that the ERP currently performs automatic grade moderation, board-level result approval, an external LMS sync or direct Drive file-content download. The stored assignment documents are referenced through URLs. The exam-results module is separate from assignment evaluations.

---

## 8. Examination Controller — complete process

**Screen:** Exam Controller → Examination Control Centre  
**Source:** ExamControllerPortal.tsx  
**Database:** exam_cycles, exam_eligibility, exam_hall_tickets, exam_registrations, exam_results, exam_rooms, exam_seating_allocations, revaluation_requests

The current portal has seven tabs.

### Tab 1 — Student Verification & Hall Tickets

A student checklist row includes identity/contact, roll number, Permanent HTN, programme/department/semester, specialization, section, photo, bio completion, attendance percentage and ticket data.

Checklist flags include:
- Bio-data complete.
- Photo available.
- Attendance check.
- Fee check.
- Subject list check.

The officer reviews the flags and approves a hall ticket. Hall-ticket approval is audited. The ticket contains regular and/or supplementary subject lists and the exact scheduled dates derived from the exam cycle's subject_dates. The student can view and print their approved ticket.

Buttons/actions include:
- Set checklist values.
- Assign Permanent HTN (admin-governed helper).
- Preview / Print A4 for one ticket.
- Bulk Print Approved tickets.
- Close Preview.
- Users & Approvals navigation.
- Add supplementary candidate where allowed.

### Tab 2 — Internal PASS / FAIL & Supplementary

This section captures internal examination outcomes and synchronizes backlog/supplementary state. The publish/results workflow can generate supplementary cycles/tickets where configured. The database validates mark ranges and result consistency and the release history states that discontinued/passed-out candidates are excluded from normal processing.

**Save Outcome** stores the selected result state. Avoid using a manual pass/fail entry as a substitute for the complete marks policy when the university requires internal and external component checks.

### Tab 3 — Exam Cycles

An exam cycle contains:
- Title.
- Department/programme/semester scope.
- Semester label/number.
- Regular or supplementary type.
- Exam time/session.
- Subject dates.
- Maximum marks and minimum pass marks.
- Minimum internal and external pass marks.
- Instructions.
- Published result state and optional external result URL.

**Create Exam Cycle** creates a cycle. Published cycles are protected against unsafe deletion. The subject schedule should be checked before approving candidates or printing tickets.

### Tab 4 — Hall Ticket Settings

Admin/Exam Controller settings configure:
- Default exam instructions.
- Signature/stamp assets.
- Hall-ticket template.
- General print branding.

**Save Hall-Ticket Settings** persists these settings through exam_controller_save_hall_ticket_settings. The official output should be checked after every branding/template change.

### Tab 5 — Hall Ticket Designer

The designer provides a configurable print layout. Available template controls include adding required elements, clearing/resetting layout, moving elements up/down and saving the layout. It is designed so the officer can arrange the print sheet without changing the underlying candidate/subject data.

**Print** opens the current ticket design for printing. Do not treat a designer preview as an approved ticket; approval is a separate state.

### Tab 6 — Rooms & Seating

The portal manages:
- Room name.
- Building.
- Room capacity.
- Exam cycle.
- Candidate seat allocations.
- Seat numbers.
- Room attendance sheets.

**Add Exam Room** creates a room. Seating allocation is restricted to approved hall-ticket candidates, and database triggers enforce room capacity. **Print Room Attendance Sheet** generates the room-level print sheet. Print and compare room occupancy against physical room capacity before exam day.

### Tab 7 — Revaluation

The revaluation queue is controlled by the system setting. Each request is linked to an exam result and stores:
- Student and subject.
- Reason.
- Old marks.
- Review due date.
- Payment-verification state and verifier/time.
- New internal/external/total marks.
- Reviewer remarks and review metadata.

The officer can review and update the request. Revaluation is not enabled automatically; the global setting and configured per-subject fee apply. Student-facing request availability should be checked against the setting.

### Marks Memo / Grade Sheet

MarksMemoSheet.tsx renders an official memorandum/grade sheet with subject rows, internal/external/total marks, grade and result status. The grade helper checks absent marks, total pass threshold and any configured internal/external component threshold. It is an output component; it is distinct from the assignment marks matrix.

### Student Hall Ticket page

**Screen:** Student → Exam Hall Tickets  
The student selects an available ticket and clicks **Print Official A4 Hall Ticket**. The sheet uses the configured college identity, student information, hall-ticket number, subject/date data, photo and signature/stamp elements. Past semester access is governed by the semester archive rules.

---

## 9. Leave, OD and certificates

**Screen:** Leave, OD & Certificates  
**Source:** StudentAndAdminRequestsPage.tsx  
**Database:** student_requests, condonation_orders, certificate_sequences

Request types:
- Medical Leave.
- On-Duty (OD).
- Bonafide Certificate.
- Study Certificate.

A student selects the request type, date range, applicable periods for OD and reason, then submits the request. The reviewer side is available to HOD and Admin.

Review controls:
- **Approve:** asks for optional remarks.
- **Reject:** asks for a rejection reason.
- **Print A4:** opens the official certificate layout where a certificate is approved and printable.
- **Close Preview:** returns from the certificate preview.
- **Clear:** clears the relevant local filter/form state.

Bonafide/Study certificates use sequence numbers and the college branding/signatures. The page supports an official A4 preview and browser printing.

OD can be period-specific. The release history describes an OU 20-day cap per semester; this policy is hard-coded/validated in the relevant database/UI implementation and must be checked against current institutional/university rules before operational use. Passed-out/discontinued students are blocked from requesting ordinary leave/OD in the described lifecycle guards.

**Audit note:** A certificate number is official identifying information. The current anonymous execution grant on next_certificate_number is a high-priority database security finding documented in the Database Audit. Do not call the sequence RPC directly outside its authorized application flow.

---

## 10. HOD dashboard and department oversight

**Screens:** HOD Dashboard; Department Oversight  
**Source:** HodPortal.tsx  
**Database:** profiles, teaching_assignments, attendance_sessions, evaluations, attendance_correction_requests, v_student_attendance_summary, enrollments, exam_cycles

The HOD dashboard cards show departmental:
- Faculty count.
- Class/section count.
- Active student count.
- Sessions conducted today.
- Published evaluations.

The HOD can open **Department Oversight** or **Department Calendar**. The oversight page contains attendance/shortage summaries, staff and class information, evaluation metrics and correction requests.

Available actions include:
- Export departmental overview or attendance shortage CSV.
- View Dashboard.
- Approve / Reject attendance correction requests.
- Promotion Governance panel: enter HOD recommendation and optional remarks for a student's promotion record.
- Freeze exam eligibility for a class/section using hod_freeze_exam_eligibility.

**Scope:** HOD oversight is department-scoped. HOD is not the college-wide administrator and does not own the institution-wide student account configuration.

---

## 11. Calendar, timetable, event history and notifications

### Academic Calendar

**Screen:** Calendar  
**Source:** CalendarPage in CalendarAndSettings.tsx  
**Database:** calendar_events, assignments, weekly_schedule_slots, teaching_assignments, enrollments

Views:
- Month.
- Week.
- Day.
- Agenda.
- History.

Filters:
- Source.
- Event type.
- Start/end dates.
- Search query.

Calendar sources are loaded independently so one failed source can be reported without necessarily hiding every other source. It combines manually created calendar events with derived timetable and published-assignment entries.

Admin, HOD, Faculty and Exam Controller can create events. Admin has broader delete access; Faculty/HOD delete rights are constrained to events they created as described in the changelog/RLS. Students can read the events they are permitted to see.

Buttons include:
- Today.
- Previous / Next period.
- View mode selector.
- Source/type filter.
- Clear Filters.
- Create/Edit event.
- Delete event, where allowed.
- Refresh Calendar.

**History caveat:** The History view concerns calendar events available to the calendar module. The recurring weekly timetable is not stored as a dated historical snapshot for each class day.

### Notifications

**Screen:** Notifications  
**Database:** notifications

Notifications are per-user records. The page shows title/body/read state and optional link. Controls:
- Mark Read for one item.
- Mark All Read.
- Open linked destination where provided.

The read state is persisted against the logged-in user. It is not a full email/SMS push-notification service.

### Upcoming Calendar Widget

The dashboard widget displays upcoming events/deadlines and includes **View Calendar**. It is a shortcut, not a separate event-management module.

---

## 12. Resources, announcements, syllabus and college mail

### Learning Resources

**Screen:** Learning Resources  
**Source:** LearningResourcesPage  
**Database:** learning_resources, teaching_assignments

Faculty/HOD/Admin can publish a resource with title, description, resource type, subject/teaching assignment and URL. Types include notes, PDF, slides, video and link. **Share Resource** saves the resource; delete is available to the authorized creator/role. Students open the source URL.

The current model stores Drive/HTTPS links and metadata; it does not copy the full file into Supabase storage.

### Announcements

**Screen:** Announcements  
**Database:** announcements

A publisher creates a title/body and selects the target role and/or department scope. **Post Announcement** publishes it. Authorized publishers can remove an announcement. Users see announcements scoped to them.

### Syllabus Coverage

**Screen:** Syllabus & Coverage Tracker  
**Source:** SyllabusPage.tsx  
**Database:** syllabus_topics, teaching_assignments, enrollments, student_specializations

A syllabus topic includes:
- Teaching assignment.
- Unit title.
- Topic title.
- Planned periods.
- Status: not_started, in_progress, completed, revised.
- Completion date.
- Notes and updater.

Faculty/Admin/HOD can select the class/subject, filter by subject or unit, **Add Topic**, update coverage/status and delete where allowed. Students can view the syllabus relevant to their enrollment/specialization. Archived semester data is read-only.

### College Mail

**Screen:** College Mail System  
**Source:** CollegeMailPage.tsx  
**Database:** college_mails, college_mail_logs, erp_settings

Tabs:
- Inbox.
- Sent.
- Birthday Wishes (non-student administration view).
- Compose.
- Search Mail IDs.
- Safety Logs.

The identity card shows the current College Mail ID and directory visibility setting. **Public / Private** controls whether the user's address appears in the search directory. Compose requires recipient, subject and body. **Send** calls send_college_mail, inserts an internal message and logs the action.

**Important:** This is internal College ERP messaging. It does not mean a message is sent to an external Gmail/Outlook mailbox. The mail safety logs record send actions and limits. The system also has birthday-wish settings and a daily trigger path from AppShell.

---

## 13. Admin dashboards, reports, fees and system oversight

### Admin Dashboard

**Screen:** Admin Dashboard  
Cards/sections include:
- Approved students.
- Faculty & HODs.
- Pending approvals.
- Department overview.
- Student lifecycle counts (active, passed out, detained, backlog, discontinued).
- Attendance/report shortcuts.
- Find a Student directory.

Quick actions:
- Refresh.
- Add a User.
- Academic Setup.
- Reports & Issues.
- Audit & Exports.
- Full Attendance Reports.
- All Users.
- Open Academic Setup.
- View Profile.
- Previous / Next directory pages.
- Approve / Reject pending registration requests.

KPI cards are navigation shortcuts as well as counts where the card has a click handler. A count is only as fresh as the data load shown by that page.

### Users & Approvals

**Screen:** Admin → Users & Approvals  
Header actions:
- Manage Roles.
- Bulk Student CSV Import.
- Add New User.

KPI cards include:
- Pending Approvals.
- Total Students.
- Unassigned Students.
- Faculty/staff totals and assignment state where shown.

Directory controls:
- Students View / Faculty & Staff View.
- Grouped by Batch / Classic Flat Table.
- Search.
- Department filter.
- College-code, class/section, role/status and assigned/unassigned filters.
- Add Student.
- Add Faculty / Staff.
- Refresh Sync.
- Select First / Select Unassigned.
- Auto-Split.
- Bulk Move / Move All.
- Edit full profile.
- Approve / Reject single registrations.
- Approve / Reject selected pending registrations.
- Enroll Student.
- Manage Roles and custom roles.

Bulk CSV import includes a validation/preview step; only valid rows are imported. It must not be treated as a raw unvalidated database import.

### Problem Reports & Support Inbox

**Screen:** Admin → Problem Reports  
**Database:** problem_reports

The page lists user-reported technical/UI/data issues with reporter role/email, page path, category, subject, description, status and admin response. Status filters: All, Open, In Progress, Resolved. Actions include Mark In Progress and Mark Resolved. This is issue triage, not an automated bug repair service.

### Oversight, Audit History & Exports

**Screen:** Admin → Oversight & Integrity  
**Database:** v_student_directory, audit_logs, student_profiles, profiles, exam_results, submissions, submission_versions, learning_resources

Integrity indicators include:
- Missing roll/identity data.
- Unenrolled students.
- Unassigned department.
- Recent audit history.

Export cards generate CSV or XLSX output for selected data groups (students, faculty, marks, submissions, Drive references). Drive exports contain metadata and URLs, not original files.

**Critical naming distinction:** The screen is named Oversight, Audit History & Exports. It is not a full database backup/restore facility. No complete application backup/restore feature is present in the inspected source.

### Assignment Analytics

**Screen:** Admin → Assignment Analytics  
**Route:** /admin/assignments  
**Access:** Admin only (read-only)  
**Database:** assignments, teaching_assignments, subjects, class_sections, programs, departments, batches, semesters, academic_years, profiles, enrollments, submissions, submission_versions and evaluations.

This module gives Admin institution-wide visibility into assignment activity that Faculty previously tracked inside their own Assignments & Tracker workspace. It includes assignments from all teaching faculty and all subjects. It is not filtered to the currently signed-in faculty member.

**Default view:** All assignment records and all subjects.

**Filters:**
- Search assignment title, category, subject, faculty, creator, department, programme, batch, class, section, semester or college code.
- Department.
- Programme.
- Batch.
- Semester.
- Subject (defaults to All Subjects).
- Assigned Faculty.
- Assignment state: Draft, Published, Closed or Archived.
- Clear Filters resets all selections.

**KPI cards:**
- Assignments: number of assignment records matching the filters.
- Student Submissions: submitted latest versions compared with tracked student records.
- Marks Published: published evaluations compared with submitted work.
- Average Marks: average score percentage across scored latest submission versions.

**Assignment performance table:** One row per assignment. It includes assignment title, category, subject code/name, assigned faculty, creator, programme/class/section, semester/batch, assigned date, due date, maximum marks, tracked students, submission percentage, grading percentage, published percentage and average marks. Progress bars visually show the three completion percentages. The **View** button opens the student-level record for that assignment.

**Student-level detail:** For the selected assignment, Admin can see:
- Roll number, student name and email.
- Submitted/not-submitted status.
- Latest submission time and late flag.
- Latest submission version number.
- Evaluation state, including pending evaluation, evaluated-but-not-published, published, resubmission requested or newer version needing re-evaluation.
- Marks obtained, maximum marks and score percentage.
- Faculty feedback.
- Open file link for the latest submitted version.
- Whether the student's historical enrollment matched the assignment section/date.

**Percentage definitions:**
- **Submission %** = student records with a latest submitted version ÷ unique student records tracked for the assignment.
- **Grading %** = submitted records with marks for the latest submitted version ÷ submitted records.
- **Published %** = submitted records whose latest-version evaluation is published ÷ submitted records.
- **Average Marks %** = average of the scored students' marks as a percentage of the assignment's maximum marks. Unmarked and unsubmitted records are excluded.

The tracked denominator uses section enrollment history for the assignment date, not only today's active roster. If a submission exists but its historical enrollment cannot be matched, the record remains visible and is explicitly flagged. This avoids silently losing submission evidence; Admin should investigate the enrollment mismatch. Historical matching respects enrollment_status: promoted_at closes a prior row when its state is promoted or detained; a new active enrollment may also carry the promotion event timestamp and must still be treated as active after its enrolled_at date.

**Exports and print:**
- **Export Summary CSV:** one row per assignment in the current filter set.
- **Export All Student Records:** all student-level records for every assignment in the current filter set, across all subjects.
- **Export Student Records:** student-level records for the selected assignment, respecting the student search/status filter.
- **Print Report / Print Records:** browser print preview, with the assignment summary and selected detail. Save as PDF through the browser print dialog.

**Permission and data safety:** The page is read-only. Admin can inspect records, feedback and latest submission file links but cannot change Faculty assignments, submit work on behalf of students, overwrite marks or publish evaluations from this module. Faculty retains ownership of assignment creation and evaluation. Existing RLS policies and helper functions permit approved Admin reads of assignments, submissions, submission versions and evaluations; no database migration is needed for this screen.

### Fees Link

**Screen:** Admin → Fees Link  
**Database:** erp_settings.fee_portal_url, RPC admin_set_fee_portal_url

Admin saves an external fee portal URL. **Clear & Hide from Students** clears the URL and removes the student Fees button. The ERP itself does not implement a fee ledger, invoice engine, reconciliation, receipt management or payment gateway in this page.

### College Branding

See Stage 1. The same settings feed hall tickets, certificates, login and report headers where connected.

---

## 14. User settings, accessibility and help features

### Settings

**Screen:** Settings  
Controls include:
- Personal profile details.
- Appearance/theme mode.
- Custom wallpaper and URL.
- Wallpaper blur/tone.
- Accent color.
- Text color.
- Font selection.
- Sidebar color/preferences.
- Liquid Glass options.
- Beginner Mode / hover guide.
- System status.

Local appearance settings are persisted in the browser's local preferences rather than being academic database records. The user can reset individual setting groups to defaults.

### Shell accessibility controls

The top application shell includes:
- Reader / Viewer Accessibility.
- Text scale choices.
- Reader mode.
- High Contrast Viewer.
- Rendering Mode: Auto Detect, Mobile, Tablet, Desktop.
- Theme cycle control.
- Mobile navigation drawer and quick bottom navigation.

These controls modify presentation, not academic records.

### Beginner Mode and FAQ

Beginner Mode provides contextual hints and an initial guided tour. FAQ is role-scoped and provides category/module filters, search and bookmarks. Bookmarks are browser-local.

### Report Problem

The shell's Report Problem action opens a form and inserts a problem_reports record for Admin review. Global technical errors can also be reported by errorReporting.ts. Expected cancellations are suppressed to avoid treating routine user navigation as a bug.

---

## 15. Data states and what the status values mean

### Account status

- pending: waiting for approval.
- approved: can access permitted app routes.
- rejected: registration not approved.
- disabled: account access disabled.

### Assignment state

- draft: not yet published.
- published: available to students.
- closed: no longer accepting work.
- archived: preserved historical record.

### Session status

- conducted.
- cancelled.

### Attendance status

- present.
- absent.
- late.
- od.

### Submission status

- not_submitted.
- submitted.
- late.
- under_evaluation.
- evaluated.
- resubmission_requested.

### Evaluation status

- not_evaluated.
- draft.
- evaluated.
- published.

The account status and academic student status are different. An approved account can be a passed-out student; the account can remain enabled for read-only historical access.

---

## 16. Printing and exporting — what each output means

| Output | Where | Data scope |
|---|---|---|
| Weekly Timetable A4 landscape | Academic Setup | Class or teacher weekly recurring schedule |
| Attendance CSV | Faculty Take Attendance | Selected roster, roll, name, status |
| Bulk Attendance Register A4 | Attendance Reports | Filtered student/subject attendance |
| Bulk Student Slips | Attendance Reports | One print slip per student in selected result set |
| Daily/Date-Range Register | Attendance Reports | Session-by-session register |
| Monthly Register A4 landscape | Attendance Reports | Month days and multiple period marks |
| Attendance Excel/CSV | Attendance Reports | Current report/filter payload |
| Student Attendance A4 | Student Attendance | Overall percentage, subject summary, absent/late detail |
| Marks Matrix A4/PDF | Faculty Assignments Tracker | Category subtotals and grand total |
| Marks Matrix XLSX | Faculty Assignments Tracker | Category-wise Excel workbook |
| Student/Faculty/Marks/Submission/Drive export | Admin Oversight | Selected administrative export records |
| Backlog CSV/A4 | Academic Setup → Backlog Students | Backlog ledger |
| Pass-Out Roster CSV/A4 | Academic Setup → Pass-Out Batches | Archived batch roster |
| Hall Ticket A4 | Exam Controller / Student | One approved student's exam ticket |
| Bulk Hall Tickets A4 | Exam Controller | Approved tickets, one per page |
| Room Attendance Sheet | Exam Controller | Candidates assigned to one exam room |
| Certificate A4 | Requests | Approved bonafide/study certificate |

**Printing procedure:** Select the correct filters/candidate list, open the print preview, check the institution name, date, page orientation and page breaks, then print or save as PDF. Use Excel/CSV for analysis, not as a replacement for official approval or signatures.

---

## 17. Data protection and operational rules

1. Use the application UI and its approved RPCs; do not write directly to protected academic tables.
2. Never place a Supabase service-role key in frontend variables or in GitHub.
3. Do not bypass Row Level Security to fix a UI issue.
4. Do not delete historical enrollments to make a new semester look clean.
5. Do not create duplicate batches for individual sections.
6. Do not assign students to a programme, campus code or section that does not match their admission record.
7. Do not exceed programme section capacity.
8. Do not overwrite approved OD with an ordinary attendance mark.
9. Do not treat a missing attendance record as an absence without checking the session state and report semantics.
10. Do not publish a draft evaluation.
11. Do not print a hall ticket before required checklist/eligibility approvals.
12. Do not mark a batch passed out without reading the preview and missing-result warnings.
13. Do not use the Admin export cards as a complete backup.
14. Preserve correction, promotion, audit and examination history.

---

## 18. Known audit items that affect how staff should interpret the ERP

These are documented in more detail in ERP_DATABASE_SECURITY_AND_DATA_MODEL_AUDIT_2026-12-17.md and ERP_AUDIT_FINDINGS_AND_RECOMMENDATIONS_2026-12-17.md.

### Attendance calculation inconsistency

The database summary view, historical attendance view and browser reporting utilities do not all use the same denominator or late-mark treatment. In particular, the browser report utilities count late as present; the current summary view follows erp_settings.late_counts_as_present; and the historical view uses a different denominator definition. The institution needs one approved attendance formula and consistent behavior across Student, HOD, Admin, bulk and monthly reports.

### Migration and version tracking

The current source repository does not contain a supabase/migrations directory, although the live project has migration history in Supabase. The public erp_schema_migrations table currently has zero rows. An empty public registry does not mean the database schema is empty or safe to replay.

### Security-definer function permissions

The live project has many SECURITY DEFINER functions. Some are intentionally public, but privileged functions such as certificate-number generation and migration-registry recording require restrictive execution grants and authorization checks. See the database audit.

### Backup and deployment

The current Admin Oversight page exports selected data; it is not a complete restore-capable backup. The deployment configuration and historical Cloudflare instructions also require reconciliation before deployment.

---

## 19. What this manual does not claim

- No browser testing was performed for this documentation task.
- No automated tests were run.
- No build was run.
- No Supabase migration was applied.
- No production records or settings were changed.
- No UI feature was newly implemented as part of this documentation task.
- The guide does not certify compliance with a university/UGC/AICTE/OU regulation. Institutional policy and current university rules must be checked separately.

## 20. Related audit documents

- ERP Source Code & UI Inventory — file-by-file explanation of the checked-in source.
- ERP Database, Security & Data Model Audit — live schema, tables, functions, policies, views, triggers and security findings.
- ERP Audit Findings & Recommendations — prioritized corrections, workflow controls and decisions needed before the ERP is treated as production-ready.
- Existing technical handover and release verification notes — retained as historical project evidence, not silently treated as current certification.
