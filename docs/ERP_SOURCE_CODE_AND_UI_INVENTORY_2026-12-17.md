# College ERP — Source Code & UI Inventory

**Audit date:** 17 December 2026  
**Repository:** phaniinapakolla1-lang/COLLEGE-CMS  
**Branch:** main  
**Commit inspected:** e1c4f059e909607f038d8d2b1a5343ac1b5ff005  
**Tracked source/config/documentation files:** 93  
**Application version metadata:** 5.8.58

> This is a source walkthrough at file, component, logical-block, exported-function and UI-action level. It explains what each tracked file is responsible for and how the screens connect. It is not a copy of every syntax token or an assertion that the code was executed. No tests, build or browser walkthrough were run for this audit.

---

## 1. Repository inventory at the inspected commit

The inspected tree contains 93 tracked files. The repository does not contain a checked-in supabase/migrations directory or a tests directory at this commit.

### Root, deployment, scripts and docs

| File | What it is responsible for |
|---|---|
| .env.example | Documents the only frontend environment variables expected: public Supabase URL and anon key. A service-role key must never be exposed in a VITE_ variable. |
| CHANGELOG.md | Incremental feature/fix history. Its latest top entry is v5.8.58 (15 December 2026). Use it as historical change evidence, not as proof that every migration listed there has been executed in the current database. |
| CLOUDFLARE_DEPLOY.md | Historical Cloudflare deployment instructions. It names an older application release and Node 20, so it is stale against package.json requiring Node 22 or later. |
| PHASE2_QA_HANDOVER_2026-12-15.md | Phase-2 admission/capacity/governance handover. |
| PHASE2_SHARED_BATCH_ALIGNMENT.md | Phase-2 design notes for batch/programme alignment. |
| PHASE_1_PHASE_2_FINAL_INSPECTION_REPORT.md | Phase 1/2 workflow and inspection record. |
| PHASE_2_IMPLEMENTATION_STATUS.md | Phase-2 implementation status record. |
| README.md | Main project entry point and quick-start instructions. Some linked historical artifacts are missing from the current tree; see findings. |
| RELEASE_VERIFICATION_v5.8.58.md | Release verification record. It reports older test/build/migration status; it is not a current verification of this inspected commit. |
| VERSION.txt | Version marker currently showing 5.8.58. |
| docs/CHATGPT_NEW_CHAT_HANDOVER_2026-12-17.md | Detailed project handover for continuing code work. |
| docs/DATABASE_AND_MIGRATIONS.md | Earlier database architecture and migration notes; should be read alongside the live database audit. |
| docs/LOCAL_SETUP_TESTING_RELEASE.md | Local setup and release commands. |
| docs/PHASE_07_FINAL_HANDOVER_AND_DEPLOYMENT.md | Earlier deployment handover. |
| docs/PROJECT_DOCUMENTATION.md | Earlier general project documentation; heading still describes release 5.6.0 and is stale as a current user manual. |
| docs/TECHNICAL_ARCHITECTURE.md | Earlier technical architecture description. |
| docs/USER_GUIDE.md | Earlier user guide; update/replace against the current routes and controls. |
| docs/problem_reports_insert_policy.sql | Policy reference for inserting technical/problem reports. It is a SQL reference file, not an instruction to reapply blindly. |
| index.html | Vite page shell and metadata/title entry point. |
| package.json | Package identity, version, runtime requirements, scripts and dependencies. |
| public/_headers | Static host response/security/cache header configuration. |
| public/icon.svg | Application icon artwork. |
| public/manifest.webmanifest | Installable web-app name, icons, display and theme metadata. |
| scripts/supabase-keepalive-worker.js | Cloudflare Worker helper for Supabase keepalive/ping behavior. |
| start.bat | Windows convenience launcher. |
| start.sh | Shell convenience launcher. |
| tsconfig.json | TypeScript compiler configuration. |
| vite.config.ts | Vite development/build configuration. |
| wrangler.jsonc | Cloudflare Worker/static asset configuration. Current Worker name is erpfinal; reconcile this with the known active worker name before any deployment. |

### Application bootstrap and app shell

| File | Responsibility and logical blocks |
|---|---|
| src/main.tsx | Browser entry point. Initializes global technical error reporting and renders the React App. |
| src/App.tsx | Composes AppErrorBoundary, AuthProvider, SemesterProvider, BrowserRouter, route tree and GlobalQueryStatusPopup. Defines RequireRole and approved-account route protection. |
| src/components/AppShell.tsx | Global authenticated layout. Defines role-specific navigation groups, sidebar, topbar, mobile drawer/bottom navigation, search, theme selector, rendering mode, accessibility controls, student semester switcher, profile menu, FAQs, Beginner Mode and Report Problem. |
| src/contexts/AuthContext.tsx | Auth/session state, profile loading, Supabase auth listener, sign-in/sign-out, demo-role switching, theme state and profile refresh. |
| src/contexts/SemesterContext.tsx | Student enrollment/semester selection and current-vs-historical archive behavior. Prevents student writes when browsing a historical semester. |

### Pages

| File | Exported screen(s) | Main responsibility |
|---|---|---|
| src/pages/LoginPage.tsx | LoginPage | Sign-in, registration/onboarding entry, role-aware login identifiers, password reset initiation, rate-limit handling and demo previews. |
| src/pages/ResetPasswordPage.tsx | ResetPasswordPage | Password recovery completion. |
| src/pages/admin/AdminPortal.tsx | Admin re-exports | Thin barrel/re-export surface for AdminDashboard, AdminAcademicSetupPage, AdminUsersPage and AdminOversightBackupPage. |
| src/pages/admin/AdminDashboard.tsx | AdminDashboard | Institution KPI cards, pending registrations, department summary and admin quick actions. |
| src/pages/admin/AdminUsersPage.tsx | AdminUsersPage | User approvals, student/faculty directories, creation/editing, bulk CSV import, batch/section placement, roles and student lifecycle administration. |
| src/pages/admin/AdminAcademicSetupPage.tsx | AdminAcademicSetupPage | Multi-stage academic setup: codes, departments, programmes, years/semesters, specializations, subjects, batches, sections, teaching assignments, periods, timetable, legacy mapping and backlogs/pass-out. |
| src/pages/admin/AdminBatchesAndPassoutPanel.tsx | AdminBatchesAndPassoutPanel | Batch creation/editing, cohort promotion, detention exclusion, promotion rollback/reopen, pass-out preview/archive and backlog ledger. |
| src/pages/admin/AdminSectionsWorkspace.tsx | AdminSectionsWorkspace | Section-level subject mapping, faculty mapping and student enrollment tabs. |
| src/pages/admin/AdminFacultyAssignmentsWorkspace.tsx | AdminFacultyAssignmentsWorkspace | Faculty-first and section-first teaching assignment workspaces, bulk assignments and removals. |
| src/pages/admin/AdminCollegeBrandingPage.tsx | AdminCollegeBrandingPage | College identity, logo, signatures, seal, default exam instructions and Hall Ticket template settings. |
| src/pages/admin/AdminFeesPage.tsx | AdminFeesPage | Saves/clears an external fee portal URL; it does not process fees internally. |
| src/pages/admin/AdminAssignmentAnalyticsPage.tsx | AdminAssignmentAnalyticsPage | Institution-wide, read-only assignment reporting across all subjects, faculty, batches and semesters; includes submission/evaluation percentages, student records, latest Drive links and CSV/print outputs. |
| src/pages/admin/AdminOversightBackupPage.tsx | AdminOversightBackupPage | Data integrity indicators, recent audit log and selected CSV/XLSX exports. It is not a complete backup/restore module. |
| src/pages/admin/AdminReportsPage.tsx | AdminReportsPage | Problem Reports support inbox, status filters, response handling and resolution state. |
| src/pages/exam/ExamControllerPortal.tsx | ExamControllerPortal | Exam cycles, candidate checklist, Hall Ticket approval/printing, internal result state, Hall Ticket designer/settings, rooms/seating and revaluation. |
| src/pages/faculty/FacultyDashboard.tsx | FacultyDashboard, FacultyClassesPage, FacultyAttendancePage, FacultyAssignmentsPage | Faculty dashboard, assigned classes, roll call, assignment creation/tracker and marks matrix. |
| src/pages/faculty/EvaluationWorkspace.tsx | EvaluationWorkspace | Student submission review, marks/feedback, save draft, publish and resubmission handling. |
| src/pages/hod/HodPortal.tsx | HodDashboard, HodOversightPage | Department dashboard, staff/class/student oversight, attendance shortage, correction review, promotion recommendation and eligibility freeze. |
| src/pages/onboarding/OnboardingStaffPortal.tsx | OnboardingStaffPortal | Create-only student onboarding, retry-aware finalization, basic bio capture, read-only directory and credential receipt. |
| src/pages/shared/AttendanceReportsPage.tsx | AttendanceReportsPage | Student/class/subject/daily/monthly attendance reporting, bulk matrix, A4 print and CSV/XLSX export. |
| src/pages/shared/CalendarAndSettings.tsx | CalendarPage, NotificationsPage, SettingsPage | Shared calendar, per-user notification center and profile/appearance/accessibility settings. |
| src/pages/shared/CollegeMailPage.tsx | CollegeMailPage | Internal inbox/sent/compose/directory/birthday-wish/safety-log workflows. |
| src/pages/shared/ProxySubstitutionPage.tsx | ProxySubstitutionPage | Period substitution request, review, assignment and substituted attendance. |
| src/pages/shared/ResourcesAndAnnouncements.tsx | LearningResourcesPage, AnnouncementsPage | Learning material links and scoped announcements. |
| src/pages/shared/StudentAndAdminRequestsPage.tsx | StudentRequestsPage | Medical leave, OD, bonafide/study certificate requests, approval and printable certificate preview. |
| src/pages/shared/SyllabusPage.tsx | SyllabusPage | Unit/topic list, planned periods, completion status, date and notes. |
| src/pages/student/StudentDetailPage.tsx | StudentDetailPage | Student profile and academic detail, attendance/submission context and Admin-controlled identity operations. |
| src/pages/student/StudentExamPage.tsx | StudentExamPage | Student Hall Ticket list/preview/print and external result links. |
| src/pages/student/StudentPortal.tsx | StudentDashboard, StudentAttendancePage, StudentAssignmentsPage, StudentMarksPage | Student landing page, attendance, assignment submission/version history and published marks. |
| src/pages/student/StudentSubjectsPage.tsx | StudentSubjectsPage | Enrolled subject listing and relevant subject/faculty/timetable details. |

### Components

| File | Responsibility |
|---|---|
| src/components/BeginnerModeOverlay.tsx | On-hover element explanations and guided onboarding tour. |
| src/components/FaqModal.tsx | Role-filtered FAQ modules, search, category filter and local bookmarks. |
| src/components/GlobalQueryStatusPopup.tsx | Global notification for query success/error/loading state and event to open the Report Problem modal. |
| src/components/HallTicketSheet.tsx | Hall Ticket data model, template configuration, Drive photo URL resolution, print sheet and exact print styling. |
| src/components/MarksMemoSheet.tsx | Official marks memo/grade sheet presentation and grade calculation helper. |
| src/components/PromotionGovernancePanel.tsx | HOD promotion recommendation/remarks and Exam Controller informational verification/remarks. Admin view is read-only. |
| src/components/ToastPopup.tsx | Reusable success/error/info toast. |
| src/components/UpcomingCalendarWidget.tsx | Dashboard card that shows upcoming class events/deadlines and links to the full calendar. |

### Utility and library files

| File | Exported helpers / responsibility |
|---|---|
| src/lib/assessmentMatrixUtils.ts | Default assessment categories, category normalization, assessment matrix model builder, print HTML generator and Excel workbook export. |
| src/lib/attendanceReportUtils.ts | Attendance facts/filter types, percentage computation, overall totals, bulk student matrix, student/class/subject/date aggregation, monthly register and workbook export. |
| src/lib/avatarIcons.ts | Default avatar icon definitions. |
| src/lib/beginnerMode.ts | Local guide state, first-tour state, hover help, target explanation resolver and role-specific tour module metadata. |
| src/lib/brandingUtils.ts | Logo/image MIME/extension/size validation and college website URL validation. |
| src/lib/calendarUtils.ts | Calendar event date-span logic, filters, local-week date helpers and isolated source loading. |
| src/lib/dates.ts | Local ISO date formatting and local-to-UTC conversion. |
| src/lib/dbCache.ts | Cached database/college branding reads and cache invalidation. |
| src/lib/deviceView.ts | Device mode detection, manual/auto rendering mode preference and responsive DOM application. |
| src/lib/driveLink.ts | Google Drive URL parsing and file ID extraction. |
| src/lib/errorReporting.ts | Global error capture, deduplication/fingerprinting and problem_reports submission. |
| src/lib/examPolicyUtils.ts | Permanent HTN normalization/validation, canonical HTN selection, exam eligibility helpers, revaluation gates and internal result payload building. |
| src/lib/faqData.ts | Role-based FAQ categories, module items, search/filter and bookmark helpers. |
| src/lib/hallTicketUtils.ts | Semester number parsing, year/semester derivation, semester list helpers and regular-subject construction. |
| src/lib/localPrefs.ts | Theme, wallpaper, blur/tone, accent, font, sidebar, accessibility, text-color and liquid-glass preference persistence/application. |
| src/lib/onboardingUtils.ts | Student onboarding input validation and temporary password generation. |
| src/lib/periods.ts | Reads and saves institution daily period configuration. |
| src/lib/postgrestSearch.ts | Escapes/builds PostgREST student directory search filters. |
| src/lib/supabase.ts | Supabase clients/config detection, request classification, CSV-safe export, date helper, pagination helper and demo-profile detection. |

### Styles and type declarations

| File | Responsibility |
|---|---|
| src/styles/theme.css | Design tokens, base layout, cards/buttons/forms/tables, light/dark/glass themes, mobile/tablet/desktop behavior, navigation and print layouts. The selected attendance buttons have three high-contrast active states. |
| src/types/erp.ts | Shared TS types for roles, account state, attendance, assignment, submission, evaluation, Profile, evaluation queue and attendance summary. |
| src/vite-env.d.ts | Vite and environment type declarations. |

---

## 2. Application bootstrap — how the UI becomes available

### 2.1 Startup sequence

1. Browser loads index.html.
2. Vite entry src/main.tsx imports styles and initializes global error reporting.
3. App renders AppErrorBoundary.
4. AuthProvider checks the Supabase auth session and listens for changes.
5. SemesterProvider loads the student's enrollment context when the authenticated role is Student.
6. BrowserRouter resolves the current route.
7. AppRoutes checks whether auth is loading, recovering a password, or requires the LoginPage.
8. For an approved user, AppShell renders and the role-specific screen is placed in its Outlet.
9. GlobalQueryStatusPopup listens for application query status events.

### 2.2 Route guard behavior

RequireRole checks:
- A profile exists.
- Profile status is approved.
- The current role is in the route's allowed role array.

An unapproved user is redirected to the sign-in/home flow. An approved but unauthorized user is redirected to their own role home. This is frontend navigation control only; database RLS and RPC authorization remain required.

### 2.3 Error boundary

AppErrorBoundary catches a React rendering exception and displays:
- Error title/message.
- **Reload Portal**.
- **Reset Session**.

The error is passed to reportTechnicalError with the component stack. Reset Session removes the app auth storage key and returns to the root login route. It does not delete the user's Supabase account or academic data.

---

## 3. Complete route and role matrix

| Route | Component | Allowed role(s) |
|---|---|---|
| /admin | AdminDashboard | Admin |
| /admin/users | AdminUsersPage | Admin |
| /admin/assignments | AdminAssignmentAnalyticsPage | Admin |
| /admin/academic | AdminAcademicSetupPage | Admin |
| /admin/oversight | AdminOversightBackupPage | Admin |
| /admin/reports | AdminReportsPage | Admin |
| /admin/fees | AdminFeesPage | Admin |
| /admin/branding | AdminCollegeBrandingPage | Admin |
| /admin/exams | ExamControllerPortal | Admin |
| /exam_controller | ExamControllerPortal | Exam Controller, Admin |
| /exam-controller | ExamControllerPortal | Exam Controller, Admin |
| /onboarding_staff | OnboardingStaffPortal | Onboarding Staff, Admin |
| /onboarding | OnboardingStaffPortal | Onboarding Staff, Admin |
| /faculty | FacultyDashboard | Faculty |
| /faculty/classes | FacultyClassesPage | Faculty |
| /faculty/attendance | FacultyAttendancePage | Faculty |
| /faculty/assignments | FacultyAssignmentsPage | Faculty |
| /faculty/evaluate | EvaluationWorkspace | Faculty |
| /student | StudentDashboard | Student |
| /student/subjects | StudentSubjectsPage | Student |
| /student/attendance | StudentAttendancePage | Student |
| /student/assignments | StudentAssignmentsPage | Student |
| /student/marks | StudentMarksPage | Student |
| /student/exams | StudentExamPage | Student |
| /students/:studentId | StudentDetailPage | Admin, HOD, Faculty, Student, Exam Controller (subject to row-level data rules) |
| /hod | HodDashboard | HOD |
| /hod/oversight | HodOversightPage | HOD |
| /resources | LearningResourcesPage | Approved authenticated users |
| /syllabus | SyllabusPage | Approved authenticated users |
| /mail | CollegeMailPage | Approved authenticated users |
| /requests | StudentRequestsPage | Student, HOD, Admin |
| /substitutions | ProxySubstitutionPage | Faculty, HOD, Admin |
| /attendance-reports | AttendanceReportsPage | Admin, HOD, Faculty |
| /announcements | AnnouncementsPage | Approved authenticated users |
| /calendar | CalendarPage | Approved authenticated users |
| /notifications | NotificationsPage | Approved authenticated users |
| /settings | SettingsPage | Approved authenticated users |
| * | Navigate to role home | Approved authenticated users |

**Exam Controller home:** The portal is available at both /exam_controller and /exam-controller. The Admin also has /admin/exams, which renders the same portal but remains behind the Admin route guard. The UI's Admin view does not mean the Admin automatically receives every editable Exam Controller action; the component distinguishes its role modes.

---

## 4. Global AppShell — every persistent UI area

### 4.1 Sidebar

The shell defines navigation groups for each role. The selected sidebar link uses an active style and the navigation list scrolls independently. On mobile the sidebar becomes a drawer.

The mobile bottom navigation displays the first three links in the role's nav-group order plus a **Menu** button. It is a shortcut, not the full navigation list.

### 4.2 Topbar and profile area

The shell provides:
- College/application identity.
- Current role/workspace label.
- Profile/avatar and account actions.
- Theme toggle.
- Student semester selector when the role is Student and enrollment options exist.
- Quick student search for Admin/HOD/Exam Controller where enabled.
- Reader/Viewer accessibility menu.
- Rendering Mode menu.
- Sign Out.

### 4.3 Rendering Mode menu

- **Auto Detect:** Uses device detection.
- **Mobile View:** Applies the mobile rendering preference.
- **Tablet View:** Applies tablet rendering preference.
- **Desktop View:** Applies desktop rendering preference.
- Close icon: closes the menu.

This changes presentation, not the academic data.

### 4.4 Accessibility menu

- Text-size buttons: 90%, 100%, 115%, 130%.
- Reader Mode.
- High Contrast Viewer.
- Close icon.

The choices are stored locally and applied to the UI. They do not change per-user marks/attendance data.

### 4.5 Theme button

Cycles the configured theme modes such as Light, Dark and Liquid Glass Dark. Settings offers the deeper appearance controls. Theme changes are presentation preferences.

### 4.6 Student semester selector

Students can switch among semester enrollments. The active semester is the default. A historical semester is read-only. When in archive mode a banner explains the archive and **Return to Active Semester** returns to the active enrollment.

### 4.7 FAQs and Beginner Mode

FAQ opens role-filtered material. It offers search, module/category filtering and bookmark toggles. Beginner Mode provides hover-target explanations and an initial role-based tour. These are help features; they do not make hidden data accessible.

### 4.8 Report Problem

The **Report Problem** action opens the support report form. Fields describe category, page path, subject and detailed issue; report is inserted into problem_reports for the Admin support inbox. Technical errors can be submitted automatically through the global error helper.

### 4.9 Notifications badge

The shell can display unread notification state and refresh when the Notifications screen marks messages read. It uses the notifications table and per-user filtering.

---

## 5. Page-by-page controls, cards and actions

This section records the UI controls visible in the current source and the expected effect. Icon-only controls are described by their action rather than their SVG artwork.

### 5.1 Admin Dashboard

**Cards**
- Students: institutional/active student count.
- Faculty & HODs: approved academic staff.
- Pending Approvals: registrations waiting for review.
- Other department or academic summary KPIs.
- Attendance/global system status where shown.

**Actions**
- Search/Find Student: locates an allowed student record.
- Previous / Next: changes directory/result pages where provided.
- Approve: approves a pending account through the Admin approval workflow.
- Reject: rejects a pending account.
- Add a User: navigates to Users & Approvals.
- Academic Setup: navigates to institutional academic configuration.
- Reports & Issues: opens Problem Reports.
- Audit & Exports: opens Oversight & Integrity.
- Full Attendance Reports: opens the shared report page.
- Refresh: reloads dashboard data.

### 5.2 Users & Approvals

**Header actions**
- Manage Roles: opens custom/built-in role management.
- Bulk Student CSV Import: opens the CSV upload/parse/validation/preview workflow.
- Add New User: opens the single-user creation panel.

**KPI cards**
- Pending Approvals: clicking the card/list view focuses pending registrations.
- Total Students: switches to student directory.
- Unassigned Students: switches to students without a section.
- Faculty/staff cards: show role totals or directory summaries where enabled.

**Directory view controls**
- Students View.
- Faculty & Staff View.
- Grouped by Batch.
- Classic Flat Table.
- Search.
- Department selector.
- College Code selector when relevant.
- Class/Section filter.
- Role and account status filters.
- Assignment filter (all/assigned/unassigned).
- Showing count badge.
- Add Student.
- Add Faculty / Staff.
- Row edit and profile actions.
- Select checkboxes and bulk action area.

**Batch-grouped view controls**
- All (count).
- Unassigned (count).
- Section chip(s) with count.
- Auto-Split (for a batch with more than one eligible section and unassigned students).
- Select batch students.
- Destination-section selector.
- Bulk assignment action.

**Approval controls**
- Approve selected.
- Reject selected.
- Approve one.
- Reject one.
- Retry when Admin data failed to load.

**Creation/edit panel**
- Full Name.
- Email.
- Password.
- Mobile.
- Role selector.
- Account status selector.
- For students: college code, department, programme, batch, section, roll number, admission year, admission type, ICET number/rank and specialization, with conditional fields.
- For faculty: employee ID/designation/profile details.
- Save/Create.
- Close/Cancel.

**Bulk CSV controls**
- File selection.
- Parse/preview.
- Per-row validation errors.
- Valid row count.
- Import Valid Students.
- Clear/cancel preview.
  
The import count shown by the button is the number of valid rows, not the total source CSV row count.

### 5.2A Admin Assignment Analytics

**Route:** /admin/assignments  
**Role guard:** Admin only  
**Source:** src/pages/admin/AdminAssignmentAnalyticsPage.tsx

The page loads assignment rows for all teaching assignments, then loads the associated creator/faculty profiles, historical section enrollments, submissions, submission versions and evaluations. It uses the existing authenticated Admin read policies; it does not call a mutation RPC or add a schema permission.

**Filter controls**
- Search assignment/category/subject/faculty/creator/department/programme/batch/class/section/semester/college code.
- Department, Programme, Batch, Semester and Subject selectors.
- Assigned Faculty selector.
- Assignment state selector.
- Clear Filters.

**KPI cards**
- Assignments in the filtered result.
- Submitted latest versions / tracked student records.
- Published marks / submitted work.
- Average marks percentage across scored latest versions.

**Assignment table**
- Assignment and category.
- Subject code/name.
- Assigned faculty and creator.
- Programme, class/section, semester and batch.
- Assigned date and due date.
- Student submission count.
- Submission, grading and publication percentages.
- Average marks and average percentage.
- View button for the student-level record.

**Student detail table**
- Roll number, name and email.
- Submission state, timestamp, late flag and version.
- Evaluation status for the latest submitted version.
- Marks, maximum marks, score percentage and faculty feedback.
- Open latest submitted Drive file.
- Historical enrollment-match indicator.

**Export/print controls**
- Export Summary CSV: assignment-level records after the selected filters.
- Export All Student Records: student-level ledger for all assignments in the current filter result.
- Export Student Records: currently selected assignment, respecting student search/status filters.
- Print Report and Print Records: browser print layout; user may save to PDF.

**Calculation rules**
- Submission % = latest submitted versions / tracked student records.
- Grading % = latest submitted versions with marks / submitted versions.
- Published % = submitted versions with a published latest-version evaluation / submitted versions.
- Average Marks % = mean marks percentage among scored latest versions only.
- Historical enrollment intervals are used where available. The report treats promoted_at as an end boundary only when enrollment_status is promoted or detained; an active destination enrollment can also carry the promotion event timestamp and remains active after enrolled_at. A submission whose student cannot be matched to the section's enrollment history remains visible and is flagged rather than silently discarded.

**Read-only guarantee:** No buttons create assignments, update submissions, edit marks or publish evaluations. Existing faculty workflows remain the source of assignment creation and grading.

### 5.3 Academic Setup

The Academic Setup page has 13 tab keys:
college_codes, departments, programs, batches, sections, specializations, subjects, faculty_map, timetable, semesters, reconciliation, passout_batches, backlog_students.

It also has a stage navigation presentation mode:
- Dropdown mode.
- Expanded mode.
- Stage dropdown triggers.
- Outside click closes open stage menu.
- Escape closes open stage menu.
- URL query tab keeps the selected stage shareable/deep-linkable.

#### College Codes controls
- Code field.
- Numeric/university code field.
- Campus/wing name field.
- Add College Code.
- Edit.
- Save.
- Cancel.
- Active/inactive toggle.
- Delete where no dependent usage blocks it.

#### Departments controls
- Code and name fields.
- Add Department.
- Edit / Save / Cancel.
- Connect/disconnect college-code associations.
- Refresh parent data after a mutation.
- Delete only where backend dependencies allow it.

#### Programme controls
- Department selector.
- Code.
- Name.
- Duration years.
- Study years.
- Total semesters.
- Default section capacity.
- Add Programme.
- Edit / Save / Cancel.
- Active/inactive toggle.

#### Semester/academic-year controls
- Academic-year label and dates.
- Create Academic Year.
- Batch selector for semester creation helpers.
- Semester number and label.
- Create Semester.
- Activate / Archive.
- Edit / Save / Cancel.
- Delete (dependency check; optional cascade is high risk).
- Quick-create semester sequence for a selected batch.

#### Specialization controls
- Department selector.
- Programme selector.
- Code.
- Name.
- Add Specialization.
- Edit / Save / Cancel.
- Delete where dependencies permit.

#### Subject controls
- Department/programme scope.
- Subject code/name.
- Credits.
- Semester number.
- Delivery type.
- Category.
- Specialization link.
- Add Subject.
- Edit / Save / Cancel.
- Delete where dependencies permit.

#### Batch & Promotion panel
- Batch filter/selector.
- Create Batch.
- Edit / Save / Cancel.
- Semester setup for batch.
- Source section selector.
- Target section selector.
- Detained student selection.
- Preview Promotion.
- Promote.
- Undo Last Promotion.
- Reopen Batch.
- Pass-Out Preview.
- Confirm Mark Batch Passed Out.
- View Archive.
- Backlog Students view.
- CSV export.
- Print A4.

#### Section controls
- Sections list.
- Add/Create Section.
- Edit / Save / Cancel.
- Subjects / Faculties / Students sub-tabs.
- Subject-kind filter.
- Select multiple subjects.
- Add Selected.
- Remove selected subject mapping.
- Select faculty and mapping.
- Enroll Selected.
- Bulk move students.
- Remove selected students from the section.
- Refresh data.

#### Faculty Assignment controls
- By Faculty mode.
- By Class/Section mode.
- Faculty selector.
- Section selector.
- Subject checklist.
- Primary / Co-Teacher / Substitute role selector where present.
- Select All / Clear selection.
- Add/Assign.
- Save All section drafts.
- Bulk remove selected assignments.
- Refresh.

#### Periods & Timetable controls
- Period count/preset selector.
- Load 6 Periods.
- Load 7 Periods.
- Add Period.
- Remove Period.
- Period label and start/end time editor.
- Day selector.
- Section/teacher view toggle.
- Class/section selector.
- Teaching assignment selector.
- Subject/faculty selector.
- Room input.
- Add Slot.
- Quick grid cell assignment.
- Copy Timetable to Section.
- Auto-Assign Timetable.
- Delete Slot.
- Print Timetable.

#### Legacy mapping controls
- Record-type filter (subject/specialization/exam cycle).
- Target programme selector.
- Mapping preview/scope note.
- Save Mapping.
- Refresh/reload data.

### 5.4 Batch, pass-out and backlog panel

**Batch view**
- Active batch list and batch state.
- Edit metadata.
- View associated semesters/sections.

**Promotion view**
- Source section.
- Target section.
- Student preview counts.
- HOD recommendation status.
- Exam Controller verification status.
- Detained student selection.
- Preview and Promote.
- Rollback/Undo Last Promotion.

**Pass-Out view**
- Preview eligible students.
- Missing-results indicator.
- Confirm Mark Batch Passed Out.
- View archived roster.
- Reopen Batch (typed/explicit confirmation where current RPC signature requires it).
- Export roster CSV.
- Print archive.

**Backlog view**
- Backlog student ledger.
- Original batch/admission context.
- N+2 completion limit metadata.
- Pending subject counts.
- Attendance percentage.
- Export CSV.
- Print A4 register.

### 5.5 Faculty Dashboard and My Classes

**Dashboard cards**
- Sessions Marked Today.
- Submissions Received.
- Assigned Classes.
- Published Assignments.

**My Timetable Slots card**
- Time.
- Class & Subject.
- Room.
- Mark/Attendance action.
- Full Calendar link.

**Quick Actions**
- Grade Submissions.
- Manage Assignments.

**My Classes cards**
- Class name.
- Subject.
- Room/assigned label.
- Attendance link.
- Assignments link.

### 5.6 Faculty Take Attendance

**Header**
- Export CSV.
- Save Attendance.

**Selection card**
- Class & Subject.
- Session Date.
- Period / Time Slot.
- Session Status (Conducted/Cancelled).

**Status summary**
- Present count.
- OD count.
- Absent count.
- Late count.

**Roster toolbar**
- Search by student name/roll.
- Filter by attendance status.

**Roster table**
- Roll.
- Student name link.
- Present button.
- Absent button.
- Late button.
- Approved OD badge (protected; no ordinary status buttons).

**Button behavior**
- Selecting a status changes the local roster state only.
- aria-pressed reflects the chosen button.
- The selected style is state-based and uses solid contrasting colors.
- Save Attendance persists the entire session roster in one save action.
- Future date and invalid slot are rejected.
- If Admin has paused attendance, the banner is shown and saving is disabled.

### 5.7 Faculty Assignments Tracker

**Assignment table/card**
- Assignment title.
- Class/subject.
- Category.
- Due date.
- Maximum marks.
- Current state.
- Student submission counts/status.

**Controls**
- Create Assignment.
- Edit assignment details.
- Publish.
- Stop accepting.
- Accept assignments.
- Extend Due Date.
- View Student List.
- Review/approve/reject resubmission request.
- Export marks CSV.
- Open selected assignment for marks matrix.

**Assessment Marks Matrix**
- Category-wise grouped headers.
- Per-student mark values.
- Subtotals per category.
- Grand total.
- Print / Save PDF.
- Export Excel (.xlsx).

### 5.8 Faculty Evaluation Workspace

**Filter/list controls**
- Assignment selector.
- Show All Assignments.
- Student list.
- Selected student submission card.
- Link/document preview.
- Previous Student.
- Next Student.
- Fullscreen.
- Back to student/assignment list.

**Evaluation controls**
- Marks field.
- Feedback field.
- Save Draft.
- Publish.
- Request Resubmission.
  
The selected submission version is persisted in graded_version_id. The grade should never be assumed to reference the newest version unless the selected version is the one evaluated.

### 5.9 Student Dashboard

**Cards**
- Overall Attendance.
- Pending Assignments.
- Latest Published Mark.
- Total Subjects.

**Header actions**
- My Assignments.
- View Marks.

**Profile completion card**
- Complete Your Student Bio-Data.
- Fill Bio-Data Now (routes to Settings).

**Other cards**
- Upcoming class schedule.
- Deadlines.
- Recent activity and quick links.
- Upcoming Calendar Widget.

### 5.10 Student Subjects

**Subject list cards/rows**
- Subject code/name.
- Subject type/category.
- Subject/faculty details.
- Timetable/context where available.

Actions can include View Syllabus and Send Mail. The data is scoped to the student's selected enrollment/semester and permitted specialization.

### 5.11 Student Attendance

**Tabs**
- Summary.
- Absent Days (with count).
- Month View.

**KPI cards**
- Overall Attendance %.
- Subjects Tracked.
- Absent / Late Sessions.

**Controls**
- Calendar month input/navigation.
- Select calendar date.
- Attendance detail panel.
- Today’s schedule tab.
- Events & holidays tab.
- Notices & deadlines tab.
- Print Attendance.

**Print sheet**
- Student name/identity.
- Printed date.
- Overall percentage.
- Conducted sessions.
- Present/Late/Absent totals.
- Eligibility/standing label.
- Subject-wise summary.
- Absent/late detail table.

### 5.12 Student Assignments

**Assignment cards**
- Title.
- Subject.
- Due date/time.
- Max marks.
- Published/closed state.
- Description/reference link.

**Actions**
- Preview document/reference link.
- Enter Google Drive/share URL.
- Confirm submission.
- Yes, submit.
- Not yet.
- Details / Minimize submission history.
- Ask Resubmission Request.
- Enter reason.
- Send Request.

**Receipt**
- Assignment title.
- Submission version number.
- Timestamp.
- Status.

Historical semester mode is read-only and blocks fresh submission actions.

### 5.13 Student Marks & Feedback

Table columns:
- Assignment.
- Subject.
- Marks.
- Faculty Feedback.

Only marks published by faculty are displayed. Empty state reads that no marks have been published yet. This view covers assignment evaluations; the official exam results and marks memo belong to the Exam Controller workflow.

### 5.14 Student Detail

**Header**
- Student name.
- Identity/HTN.
- Back navigation.

**Cards/sections**
- Profile & Contact Details.
- Academic details.
- Attendance by subject.
- Assignment submission/evaluation context.
- Specialization and batch information.

**Actions**
- Back.
- Manage in Users & Approvals (Admin-oriented route).
- Assign/Edit Permanent HTN where Admin privileges and policy allow.

### 5.15 Student Exams

- Hall Ticket selector/list.
- Ticket preview.
- External results link where configured.
- Print Official A4 Hall Ticket.
- Branding and student subject data loaded for print.

### 5.16 HOD Dashboard and Oversight

**Dashboard cards**
- Faculty count.
- Classes.
- Students.
- Sessions Today.
- Published evaluations.

**Quick navigation**
- Department Oversight.
- Department Calendar.

**Oversight controls**
- Export.
- View Dashboard.
- Attendance shortage list.
- Attendance correction request rows.
- Approve.
- Reject.
- Promotion recommendation selector.
- Remarks.
- Save.
- Refresh.
- Freeze exam eligibility.

HOD views are department-scoped.

### 5.17 Exam Controller portal

Tabs:
1. Student Verification & Hall Tickets.
2. Internal PASS/FAIL & Supplementary.
3. Exam Cycles.
4. Hall Ticket Settings.
5. Hall Ticket Designer.
6. Rooms & Seating.
7. Revaluation.

**Checklist:** Bio-data, photo, attendance, fee, subjects.  
**Hall Ticket actions:** approve, preview, Print A4, Bulk Print Approved.  
**Exam cycle actions:** create, edit, save, schedule subjects/dates, publish results, set external result URL.  
**Designer actions:** add/reorder/remove template elements, save/reset.  
**Room actions:** add room, capacity, allocate seats, select room, print attendance sheet.  
**Revaluation actions:** filter/review requests, verify payment state, enter new marks and remarks, save decision.

### 5.18 Requests

**Student form controls**
- Request type selector.
- From date.
- To date.
- OD slot selection.
- Reason.
- Submit request.

**Reviewer controls**
- Search/filter.
- Status filter: All/Pending/Approved/Rejected.
- Date-range filter.
- Approve.
- Reject.
- Remarks prompt.
- Request history.

**Certificate preview**
- Official A4 preview.
- Print Official A4.
- Close Preview.

### 5.19 Calendar

**View mode controls**
- Month.
- Week.
- Day.
- Agenda.
- History.

**Filters**
- Source filter.
- Event type.
- Date from/to.
- Search text.
- Clear filters.

**Event controls**
- Create.
- Edit.
- Save.
- Cancel.
- Delete, subject to creator/Admin rules.
- Previous/Next/Today navigation.

### 5.20 Notifications

- Notification title/body.
- Read/unread badge.
- Mark Read.
- Mark All Read.
- Link to the related page if link_url exists.

### 5.21 Settings

**Profile fields:** name, mobile, gender, DOB, address and other editable allowed personal data. Academic identity fields remain Admin-managed.

**Appearance controls:** theme, wallpaper, wallpaper URL, blur, wallpaper tone, accent presets, mixed accent, text color, font, sidebar settings and liquid-glass preferences.

**Other controls:** hover help/Beginner Mode and status messages. Local browser preference files do not update academic records.

### 5.22 Learning Resources and Announcements

**Resources form**
- Teaching assignment/class.
- Title.
- Type.
- URL.
- Description.
- Share Resource.
- Delete.

**Announcements form**
- Title.
- Body.
- Target role.
- Department scope.
- Post Announcement.
- Delete.

### 5.23 Syllabus

- Teaching assignment selector.
- Subject filter.
- Unit filter.
- Topic list.
- Unit title.
- Topic title.
- Planned periods.
- Status selector.
- Completion date.
- Notes.
- Add Topic.
- Delete Topic.

### 5.24 College Mail

Tabs:
- Inbox.
- Sent.
- Birthday Wishes.
- Compose.
- Search Mail IDs.
- Safety Logs.

Controls:
- Public / Private directory visibility.
- Search name/email/roll number.
- Recipient.
- Subject.
- Body.
- Send.
- Read/open message.
- Birthday wish settings and manual trigger for Admin.
- Safety log filter/view.

### 5.25 Proxy & Substituted Periods

**Request form**
- Teaching assignment.
- Substitute faculty.
- Session date.
- Slot number.
- Reason.
- Submit/request.

**Approval**
- Pending requests list.
- Approve / Decline.
- Review status.
- Requester/reviewer details.

**Substituted attendance**
- Open approved substitution.
- Roster.
- Present / Absent / Late buttons.
- Notes.
- Save Attendance.
- Close.

### 5.26 Admin Oversight & Exports

**Cards**
- Student records.
- Faculty records.
- Internal exam PASS/FAIL records.
- Submissions.
- Drive link/resource references.

**Buttons**
- Export CSV.
- Export Excel (.xlsx).

**Data Integrity Monitor**
- Missing roll.
- Unenrolled.
- Unassigned department.

**Recent Audit History**
- Timestamp.
- Action.
- Table.
- Reason.

This is selected-data export. It does not implement a complete snapshot + restore process for PostgreSQL, Supabase Auth, storage objects and deployment settings.

### 5.27 Problem Reports

- Status filter: All/Open/In Progress/Resolved.
- Report details: reporter, role, category, page, subject, description, created time.
- Mark In Progress.
- Mark Resolved.
- Admin response field where present.
- Toast/error feedback.

---

## 6. Core utility source walkthrough

### attendanceReportUtils.ts

1. Defines input facts and filters.
2. computeAttendancePct calculates a percentage from present, late and conducted counts.
3. filterAttendanceFacts removes cancelled sessions and applies department/section/subject/date/student filters.
4. computeOverallAttendanceSummary calculates marked totals, unique students/sessions and shortage count.
5. buildBulkStudentMatrix constructs the student-by-subject matrix and its overall percentages.
6. aggregateByStudent groups by student.
7. aggregateByClass groups by section/class.
8. aggregateBySubject groups by subject.
9. aggregateByDate groups daily session rows.
10. buildMonthlyAttendanceRegister constructs day cells and day totals, preserving multiple sessions and blank cells.
11. exportAttendanceWorkbookXlsx generates the Excel workbook.

### assessmentMatrixUtils.ts

1. Defines the default assessment categories.
2. normalizeAssessmentCategory canonicalizes a category label.
3. buildAssessmentMatrixModel groups assignments and student marks.
4. escapeHtml prevents user-entered content from breaking a generated print HTML document.
5. buildAssessmentMatrixPrintHtml creates print-ready HTML.
6. exportAssessmentMatrixXlsx generates a formatted Excel workbook.

### hallTicketUtils.ts

- Parses semester labels/numbers.
- Derives course year and semester display.
- Generates dynamic semester number lists.
- Builds regular subject lists for a student based on their current/historical programme, semester and specialization.

### examPolicyUtils.ts

- Normalizes a Permanent HTN.
- Validates its format.
- Resolves canonical HTN from student/ticket values.
- Controls who may assign HTN.
- Checks revaluation settings.
- Builds internal exam pass/fail payloads.

### driveLink.ts

Parses supported Google Drive URLs and extracts the file ID for preview/link metadata. It does not download protected Google Drive file content.

### periods.ts

Reads and saves configured periods from erp_settings and admin_save_periods.

### calendarUtils.ts

Provides date-span comparison, filters and local week helpers. Its isolated source loader keeps timetable/event/assignment source failures separated.

### dates.ts

Provides local calendar date strings and local-to-UTC conversions to avoid assuming a UTC date from a local user date.

### supabase.ts

- Checks Supabase environment configuration.
- Exports the main authenticated client.
- Exports a separate sign-up-only client configured not to persist/replace the current Admin session.
- Classifies Supabase REST requests for global status behavior.
- Exports formula-safe CSV generation.
- Provides local date helper.
- Provides paginated fetchAllRows.
- Detects demo profiles.

### errorReporting.ts

Captures window errors, unhandled rejections and React-render failures. Fingerprinting/deduplication limits repeated reports. Expected cancellation/navigation outcomes are intentionally suppressed. The reporting RPC stores errors in problem_reports.

### dbCache.ts

Caches ERP branding/public branding reads and exposes invalidation.

### localPrefs.ts

Implements persisted preferences for wallpaper, blur, tone, glass, accessibility, accent, fonts, sidebar colors, text colors and liquid glass. These are device/browser preferences.

### deviceView.ts

Detects Auto/Mobile/Tablet/Desktop view and applies the chosen mode to the document.

### faqData.ts and beginnerMode.ts

Provide role-scoped help content, search, bookmarks, tour modules and hover-guide explanation resolution.

### onboardingUtils.ts

Validates basic onboarding student fields and generates temporary-password strings. It is not a replacement for server-side auth policy.

### postgrestSearch.ts

Builds a student directory search expression for PostgREST and protects the query expression from raw malformed search syntax.

### brandingUtils.ts

Validates brand asset type, extension, file size and college website URL.

---

## 7. Database touchpoints by module

| UI module | Main tables/views | Key RPCs |
|---|---|---|
| Authentication | profiles, student_profiles, login_identifier_rate_limits, smtp_mail_events | resolve_login_email, check_and_log_smtp_limit |
| Admin academic setup | college_codes, department_college_codes, departments, programs, academic_years, semesters, batches, specializations, subjects, class_sections, class_section_subjects, weekly_schedule_slots, teaching_assignments, erp_settings | admin_create_or_get_class_section_v57, admin_assign_subject_to_section_v57, admin_assign_faculty_to_section_v57, admin_save_periods, admin_delete_semester, programme mapping RPCs |
| Users & approvals | profiles, student_profiles, faculty_profiles, enrollments | admin_approve_pending_user_v59, admin_finalize_student_v1, admin_bulk_assign_students_v59, admin_upsert_faculty_profile, admin_change_user_role, admin_transfer_student_programme_v55, admin_mark_student_discontinued |
| Onboarding | profiles, student_profiles, enrollments, onboarding_allowlist | onboarding_finalize_student_v1, onboarding_assign_new_student_batch |
| Faculty attendance | attendance_sessions, attendance_records, enrollments, teaching_assignments, erp_settings | none for ordinary save (upsert); substituted path uses record_substituted_attendance |
| Attendance correction | attendance_correction_requests, attendance_corrections | review_attendance_correction |
| Attendance reports | v_student_attendance_summary, v_student_historical_attendance, attendance_sessions, attendance_records, profiles/student_profiles, teaching_assignments | student_subject_attendance for student scope |
| Assignments | assignments, assignment_resources, submissions, submission_versions, evaluations | faculty_update_assignment_details, faculty_extend_assignment_due, submit_assignment, student_request_resubmission |
| Promotion | batches, enrollments, profiles, student_profiles, class_sections | admin_promote_section_students, admin_promote_section_auto_next, admin_rollback_section_promotion, admin_reopen_batch |
| Exams | exam_cycles, exam_eligibility, exam_hall_tickets, exam_registrations, exam_results, exam_rooms, exam_seating_allocations, revaluation_requests | hod_freeze_exam_eligibility, publish_exam_results_and_auto_supp, exam_controller_save_hall_ticket_settings, review_revaluation_request |
| Requests | student_requests, condonation_orders, certificate_sequences | review_student_request, next_certificate_number |
| Calendar | calendar_events, weekly_schedule_slots, assignments | source-specific table operations |
| Mail | college_mails, college_mail_logs, profiles, erp_settings | send_college_mail, search_mail_directory, set_mail_visibility, send_daily_birthday_wishes |
| System support | problem_reports, audit_logs | submit_problem_report |

The UI touches more tables than listed in this high-level map. The live database audit includes the full 55-table and 169-function inventory.

---

## 8. Status and calculation logic worth understanding

### Attendance status types

The TypeScript type defines present, absent, late and od. The database enum contains the same four statuses. Cancelled is a session state, not a student attendance status.

### Account lifecycle vs academic lifecycle

Account status (pending/approved/rejected/disabled) is separate from student academic status (active/detained/completed_with_backlog/passed_out/discontinued). The profile's role is also separate. Do not infer graduation or eligibility from the login account being approved.

### Assignment lifecycle

Draft → Published → Closed/Archived is separate from the student submission lifecycle and from evaluation state. A published assignment does not mean each student has submitted; an evaluated draft is not yet a published mark.

### Evaluation version binding

An evaluation records the graded version ID. On resubmission, the earlier grade may become stale; the UI should make the latest version clear before publication.

---

## 9. Audit observations about the codebase itself

1. **93 tracked files** in the inspected tree.
2. **No supabase/migrations folder** is present, even though the connected Supabase project has live migration records and a much larger database schema.
3. **No tests directory** is present in the inspected tree, but package.json's test script references tests/*.test.mjs.
4. The README links to historical documents that are not in the current tree, including Major Project Report, Project Presentation and older release notes.
5. docs/PROJECT_DOCUMENTATION.md still identifies itself as release 5.6.0, while package.json and VERSION.txt say 5.8.58.
6. CSS comments identify later responsive changes through v5.8.60, so the package/version marker has not been consistently advanced for all current source changes.
7. CLOUDFLARE_DEPLOY.md says Node 20, while package.json requires Node 22 or later.
8. wrangler.jsonc says Worker name erpfinal. Deployment target must be checked against the currently active Cloudflare Worker before using the deploy script.
9. The Admin page named Oversight & Exports is not a full backup/restore facility.
10. Attendance calculation logic needs reconciliation; see the database audit.

---

## 10. Source review boundary

This inventory was produced from the GitHub main branch at the stated commit and a read-only live-schema snapshot. It is not a compiler/static-analysis report. No line numbers are asserted because the source is changing; the named files and exported components are the stable navigation points. No tests, build, browser actions, database writes, migrations or deployment actions were performed.
