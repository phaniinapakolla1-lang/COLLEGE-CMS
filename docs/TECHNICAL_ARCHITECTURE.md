# Technical Architecture — College ERP v5.6.0

## System context

```text
Browser
  -> React 18 + TypeScript + Vite
      -> React Router (routes)
      -> AuthContext (session/profile)
      -> AppShell (shared layout)
      -> Role pages (Admin/HOD/Faculty/Student/Exam Controller)
  -> Supabase JavaScript Client
  -> Supabase API / PostgREST
  -> PostgreSQL (tables, constraints, RLS, RPCs, triggers, audit)
  -> Google Drive references / metadata
  -> pg_cron (only when migration 048 is activated)
```

## Frontend responsibilities
- `App.tsx`: route configuration, role guards and error boundary.
- `AuthContext.tsx`: authenticated profile/session state.
- `AppShell.tsx`: shared workspace shell and navigation.
- `pages/`: role-specific and shared workflows.
- `lib/`: Supabase client, date helpers, Drive links, cache and shared logic.
- `types/`: shared domain types.
- `styles/`: global theme and responsive styling.

## Authorization
The frontend checks that a profile exists, is approved and has an allowed role. This is a user-experience guard, not the authoritative data boundary. PostgreSQL RLS, grants and restricted RPCs must independently enforce user, role, department, class-section and teaching-assignment scope. Hiding a button or blocking a route is not sufficient authorization.

## Data flows

### Academic configuration
Admin UI -> Supabase client -> academic tables/RPCs -> PostgreSQL constraints/RLS -> refreshed UI.

### Calendar
`CalendarAndSettings.tsx` reads `weekly_schedule_slots` with linked teaching assignment, faculty, subject and class data. It also reads published assignments with `due_at`. Weekly occurrences are projected in the UI; occurrence rows are not inserted into the database.

### Assignment reminders
Supabase `pg_cron` -> `public.v56_generate_assignment_reminders()` -> assignment/enrollment/submission checks -> `notifications` insert/delete -> Notifications page. Migration 048 must be applied by the database operator.

### Exports
Admin-only Oversight route -> Supabase read queries -> browser CSV serialization -> browser download. Drive URLs are composed from stored Drive file IDs. File contents are not downloaded.

## Important files
- `src/App.tsx`
- `src/contexts/AuthContext.tsx`
- `src/components/AppShell.tsx`
- `src/lib/supabase.ts`
- `src/lib/driveLink.ts`
- `src/pages/admin/AdminAcademicSetupPage.tsx`
- `src/pages/admin/AdminOversightBackupPage.tsx`
- `src/pages/shared/CalendarAndSettings.tsx`
- `src/pages/faculty/FacultyDashboard.tsx`
- `src/pages/hod/HodPortal.tsx`
- `src/pages/student/StudentPortal.tsx`
- `src/pages/exam/ExamControllerPortal.tsx`

## Operational constraints
- Keep frontend environment variables public-only.
- Never expose service-role credentials in browser code.
- Do not bypass RLS to make a query work.
- Check migration history before applying SQL.
- Monitor cron execution after activating scheduled reminders.
- Treat exported personal data as confidential.
