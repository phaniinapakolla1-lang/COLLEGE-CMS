# College ERP — Complete Project Documentation

**Release:** 5.6.0  
**Project type:** Role-based college academic operations web application  
**Frontend:** React 18, TypeScript, Vite  
**Backend:** Supabase Auth, PostgreSQL, PostgREST and Row Level Security  
**File integration:** Google Drive links and file metadata  
**Roles:** Admin, HOD, Faculty, Student, Exam Controller

## 1. Project overview

College ERP centralizes academic configuration and day-to-day academic workflows. It is an incremental continuation of the existing project, not a rewrite. The academic structure is institution-configurable; programme names such as MCA or MBA are not hardcoded as the only supported choices.

### Objectives
- Configure departments, programmes, academic years, semesters, specializations, subjects, sections and teaching assignments.
- Provide role-specific workspaces for five user roles.
- Support attendance, assignments, submissions, evaluation and examination workflows.
- Display timetable and assignment deadlines in a shared calendar.
- Provide administrative CSV exports for important academic data.
- Enforce data access through Supabase authentication, database permissions and RLS.

### Scope exclusions
No Principal or non-teaching-staff role is introduced. HR/payroll, Google Sheets, Gmail integration, full-system JSON/ZIP backup/restore, SMS delivery, browser push notifications, and native XLSX generation are not part of this release.

## 2. Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| UI | React 18 | Component-based interface |
| Language | TypeScript | Static typing |
| Build | Vite 6 | Development and production bundling |
| Routing | React Router 6 | Route navigation and role workspaces |
| Icons | lucide-react | Interface icons |
| Authentication | Supabase Auth | User authentication/session |
| Database | Supabase PostgreSQL | Persistent academic and operational data |
| API | Supabase JS / PostgREST | Frontend database access |
| Authorization | PostgreSQL RLS and RPCs | Data access enforcement |
| File references | Google Drive | External file URLs and metadata |

Node.js 22 or later is expected by the package configuration.

## 3. Roles and responsibilities

### Admin
Institution-wide configuration and oversight: dashboard, user approvals, academic setup, oversight/audit/exports, reports, fees, branding and exam administration. Admin configures the institution's academic hierarchy and timetable.

### HOD
Department-level dashboard and oversight. Data access must remain within the HOD's authorized department and permitted records.

### Faculty
Assigned classes, attendance, assignments, evaluation workspace, calendar, syllabus, resources, announcements and permitted substitution/request workflows. Access is based on teaching assignments and database authorization.

### Student
Own academic dashboard, subjects, attendance, assignments/submissions, marks, examinations, calendar, notifications, resources, syllabus and permitted requests. Student records must remain scoped to the authenticated student and active enrollment.

### Exam Controller
Examination operations, exam cycles/schedules, hall-ticket and seating-related workflows, and results. Exam Controller access is distinct from ordinary Faculty access.

## 4. Functional module catalogue

| Module | Source page/component | Purpose |
|---|---|---|
| Authentication | `LoginPage`, `ResetPasswordPage`, `AuthContext` | Sign-in, session and password recovery |
| Shared shell | `AppShell` | Shared navigation and layout |
| Admin dashboard | `AdminDashboard` | Administrative overview |
| User administration | `AdminUsersPage` | User management and approvals |
| Academic setup | `AdminAcademicSetupPage` | Academic hierarchy and weekly timetable |
| Oversight and exports | `AdminOversightBackupPage` | Integrity indicators, audit entries and CSV exports |
| Reports | `AdminReportsPage` | Administrative reporting |
| Fees | `AdminFeesPage` | Fee workflows |
| Branding | `AdminCollegeBrandingPage` | College branding |
| HOD portal | `HodPortal` | Department dashboard and oversight |
| Faculty portal | `FacultyDashboard` | Faculty dashboard, classes, attendance and assignments |
| Evaluation | `EvaluationWorkspace` | Assignment evaluation |
| Student portal | `StudentPortal` | Student dashboard, assignments, attendance and marks |
| Student subjects | `StudentSubjectsPage` | Student subject view |
| Student detail | `StudentDetailPage` | Student academic details |
| Student exams | `StudentExamPage` | Student examination and revaluation workflows |
| Exam Controller | `ExamControllerPortal` | Examination administration |
| Shared calendar/settings | `CalendarAndSettings` | Calendar, notifications and settings |
| Announcements/resources | `ResourcesAndAnnouncements` | Announcements and learning resources |
| Syllabus | `SyllabusPage` | Syllabus access |
| College mail | `CollegeMailPage` | In-app college mail workflows |
| Requests | `StudentAndAdminRequestsPage` | Student/admin requests |
| Substitutions | `ProxySubstitutionPage` | Faculty substitution workflows |

### Route access summary

| Route | Access |
|---|---|
| `/admin`, `/admin/users`, `/admin/academic`, `/admin/oversight`, `/admin/reports`, `/admin/fees`, `/admin/branding`, `/admin/exams` | Admin |
| `/exam_controller`, `/exam-controller` | Exam Controller, Admin |
| `/faculty`, `/faculty/classes`, `/faculty/attendance`, `/faculty/assignments`, `/faculty/evaluate` | Faculty |
| `/student`, `/student/subjects`, `/student/attendance`, `/student/assignments`, `/student/marks`, `/student/exams` | Student |
| `/hod`, `/hod/oversight` | HOD |
| `/students/:studentId` | Approved authenticated roles, subject to database authorization |
| `/calendar`, `/notifications`, `/settings`, `/resources`, `/syllabus`, `/announcements`, `/mail` | Authenticated users |
| `/requests` | Student, HOD, Admin |
| `/substitutions` | Faculty, HOD, Admin |

Frontend route guards are not a replacement for RLS. Database policies remain the authoritative data boundary.

## 5. Academic configuration model

Conceptual hierarchy:
1. Institution
2. Departments
3. Programmes
4. Academic years
5. Semesters/study periods
6. Specializations, where applicable
7. Subjects
8. Class sections
9. Student enrollments
10. Teaching assignments
11. Weekly timetable slots

### Configuration principles
- Admin creates the departments and programmes used by the institution.
- Programme duration is reference information, not a countdown or timer.
- Academic-year dates are institution-configured.
- Programme/semester relationships must be explicit.
- Subject category (Core/Elective/General, etc.) is separate from delivery type (Theory/Practical).
- Specializations may be department-shared or programme-specific where supported.
- Teaching assignments must map to the correct programme, class, subject and faculty.
- Period times and room names should be entered from the institution's actual timetable, not assumed defaults.

### Recommended setup order
1. Institution profile and branding.
2. Departments.
3. Programmes.
4. Academic years and dates.
5. Semesters/study periods.
6. Specializations, if applicable.
7. Subjects and category/delivery type.
8. Class sections.
9. Student enrollments.
10. Faculty teaching assignments.
11. Weekly timetable slots.
12. Verify calendar and role visibility.

## 6. Calendar behaviour

### Weekly timetable
`weekly_schedule_slots` is the source of truth. The calendar reads weekly slots and projects matching dates into a forward-looking six-month display window. These are derived display events, not individually inserted calendar rows.

- Editing or deleting a weekly slot changes future projected display.
- No effective-dated timetable version history is implemented.
- No historical timetable/calendar archive or backup is implemented or required for this release.
- The application does not reconstruct an old timetable after its source slot has changed or been removed.

### Assignment deadlines
Published assignments with `due_at` are shown as derived calendar entries. They are not duplicated into `calendar_events`.

### Limitations
The calendar is based on the current timetable and published assignment records. Six months is a projection horizon, not a retention period or historical archive.

## 7. Assignment notifications

Migration `048_assignment_reminder_scheduler.sql` prepares an hourly scheduled database function for in-app assignment reminders.

Intended behaviour:
- Published assignments due within the next 24 hours are eligible.
- Overdue assignments up to seven days past due are eligible.
- Active students enrolled in the linked class section are targeted.
- Submission statuses treated as submitted/evaluated are excluded by the function.
- Assignment ID in the notification title acts as the idempotency key.
- Generated reminders are removed when the assignment no longer qualifies, such as after submission, unpublishing, expiry or enrollment deactivation.

**Activation:** The migration is supplied but not automatically applied. The database operator must review and apply it in the intended Supabase environment. It requires `pg_cron` and a functioning cron job facility. Until then, the hourly reminder worker is not active.

This is in-app notification generation only. SMS and browser push delivery are not included.

## 8. Administrative exports

The Admin Oversight & Exports page provides CSV downloads:

| Export | Included fields |
|---|---|
| Student records | Roll number, name, email, department, programme/class, section, semester, admission year, status |
| Faculty records | Employee ID, name, email, mobile, designation, department, status |
| Examination marks | Student/roll number, exam, semester, subject, marks, max/pass marks, result status, publication state |
| Assignment submissions | Student, assignment, subject, submission status, version, submitted time, Drive filename and URL |
| Google Drive file index | File name, MIME type, size, linked entity type/ID, Drive file ID, URL and created date |

CSV files open in Excel and similar spreadsheet tools. Native `.xlsx` generation is not included. Drive URLs and metadata are exported; private Drive file contents are not downloaded or bundled. Exports may contain personal information and must be handled securely.

## 9. Security architecture

1. Supabase Auth establishes identity.
2. `AuthContext` loads the user profile/session.
3. React route guards restrict role-specific screens.
4. PostgreSQL RLS restricts rows.
5. Privileged RPCs/functions enforce sensitive operations.
6. Audit records are retained for supported administrative actions.

Security requirements:
- Never commit `.env` or service-role keys.
- Only the public/anon key belongs in browser variables.
- Keep service-role credentials on a trusted server only.
- Do not grant anonymous access to sensitive directory-resolution or mail-limit functions as a shortcut.
- Review RLS and function grants before applying migrations.
- Keep production and test Supabase projects separate.

## 10. Source-code structure

```text
College-ERP-v5.6.0/
├── docs/                         # Project and handover documentation
├── src/
│   ├── components/               # Shared UI components
│   ├── contexts/                 # Authentication/session context
│   ├── lib/                      # Supabase client and shared helpers
│   ├── pages/
│   │   ├── admin/
│   │   ├── exam/
│   │   ├── faculty/
│   │   ├── hod/
│   │   ├── shared/
│   │   └── student/
│   ├── styles/                   # Theme and global styles
│   ├── types/                    # Domain types
│   ├── App.tsx                   # Routes and role guards
│   └── main.tsx                  # Application entry point
├── supabase/
│   ├── migrations/               # SQL migrations
│   ├── tests/                    # SQL/RLS test scripts
│   └── seed_test_data.sql        # Test seed; review before use
├── tests/                        # Node regression tests
├── scripts/                      # Project scripts
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vercel.json
└── wrangler.jsonc
```

### Important source files
- `src/App.tsx`: routes, role guards, error boundary.
- `src/contexts/AuthContext.tsx`: authentication/profile state.
- `src/lib/supabase.ts`: Supabase client and helpers.
- `src/lib/driveLink.ts`: Google Drive link helper.
- `src/pages/admin/AdminAcademicSetupPage.tsx`: academic configuration and timetable.
- `src/pages/admin/AdminOversightBackupPage.tsx`: audit view and CSV exports.
- `src/pages/shared/CalendarAndSettings.tsx`: calendar, notifications and settings.
- `src/pages/student/StudentPortal.tsx`: student dashboard and workflows.
- `src/pages/faculty/FacultyDashboard.tsx`: faculty dashboard and workflows.
- `src/pages/hod/HodPortal.tsx`: HOD dashboard and oversight.
- `src/pages/exam/ExamControllerPortal.tsx`: examination workflows.

## 11. Environment configuration

Copy `.env.example` to `.env` and set:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Never put a Supabase service-role key in a `VITE_` variable. `.env` is intentionally excluded from the release ZIP.

## 12. Local development

Requirements: Node.js 22+ and npm.

```bash
npm install
npm test
npm run build
npm run dev
```

`npm run preview` previews an already-created production build.

## 13. Database and migrations

The repository includes numbered SQL migrations beginning at `001_schema.sql`, continuing through `048_assignment_reminder_scheduler.sql`, with some gaps and separate preflight/verification scripts. Important later programme/security migrations are:
- `045_v55_programme_hierarchy_foundation.sql`
- `046_v55_programme_aware_operations.sql`
- `047_v55_security_workflow_dashboard.sql`
- `048_assignment_reminder_scheduler.sql`

Never blindly rerun migrations. Compare the source with the target database migration history, review the SQL, run applicable preflight/verification scripts, and take an approved database backup before production schema changes. Migrations 045–047 cover programme hierarchy, programme-aware operations and security/workflow/dashboard changes. Migration 048 prepares the assignment reminder scheduler. No migration was executed against the user's live database during this release preparation.

## 14. Validation and release status

The recorded fast Node regression suite result is **80 passed, 0 failed**. The ZIP archive was checked for integrity. The following were not performed: dependency installation, production TypeScript/Vite build, local browser walkthrough, live Supabase integration testing, SQL migration execution against the live database, or deployment. Run the build and environment-specific tests locally before production.

## 15. Known limitations and non-goals

- No historical timetable snapshot/calendar archive is implemented or required.
- Calendar timetable entries are derived from current weekly timetable rows.
- Assignment reminder scheduler requires manual migration activation and `pg_cron`.
- Reminder delivery is in-app only; SMS and browser push are not included.
- CSV exports are provided; native XLSX generation is not included.
- Google Drive files are referenced by URL/metadata; attachments are not included in the ZIP.
- Full-system JSON/ZIP backup and restore is not included.
- No live integration test, browser walkthrough, migration execution or deployment was performed.

## 16. Handover checklist

- [ ] Extract ZIP and configure `.env`.
- [ ] Install dependencies locally.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Run `npm run dev` and test all five roles.
- [ ] Verify academic setup and calendar projections.
- [ ] Review migration 048 and `pg_cron` before activating reminders.
- [ ] Verify notification creation/cleanup and RLS.
- [ ] Verify each CSV export and Drive URL.
- [ ] Review production RLS/RPC grants.
- [ ] Approve deployment separately.

**This ZIP is a source-code handover package, not evidence of a completed production deployment or database migration.**
