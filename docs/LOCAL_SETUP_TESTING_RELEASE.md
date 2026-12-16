# Local Setup, Testing & Release Checklist

## Prerequisites
- Node.js 22+
- npm
- Access to the intended Supabase project
- Google Drive access/configuration for Drive-backed workflows

## Local setup
1. Extract the ZIP.
2. Open a terminal in the project folder.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the intended test project.
5. Install and test:

```bash
npm install
npm test
npm run build
npm run dev
```

Open the local URL printed by Vite. `npm run preview` previews an existing production build.

## Fast local verification

### Authentication
- [ ] Admin, HOD, Faculty, Student and Exam Controller login/logout
- [ ] Unapproved users cannot access protected workspaces
- [ ] Password reset flow

### Academic setup
- [ ] Create department and programme
- [ ] Configure academic year and dates
- [ ] Configure semester and specialization if applicable
- [ ] Create subjects with category and delivery type
- [ ] Create class section and enroll student
- [ ] Create faculty teaching assignment
- [ ] Configure weekly timetable slot

### Calendar
- [ ] Timetable appears on matching dates
- [ ] Projection covers expected forward window
- [ ] Assignment due dates appear
- [ ] Student sees relevant events only
- [ ] Editing a weekly slot updates future projection
- [ ] Confirm no historical archive is expected

### Assignment reminders
- [ ] Review migration 048
- [ ] Confirm `pg_cron` support in the test project
- [ ] Apply only in the intended test environment
- [ ] Confirm hourly job exists
- [ ] Verify one due-soon reminder is generated
- [ ] Verify repeat runs do not duplicate reminders
- [ ] Submit assignment and verify reminder cleanup
- [ ] Verify notification RLS

### Exports
- [ ] Student CSV
- [ ] Faculty CSV
- [ ] Marks CSV
- [ ] Assignment submission/Drive links CSV
- [ ] Drive file index CSV
- [ ] Open CSVs in Excel
- [ ] Verify scope and Drive URLs

### Roles and responsive UI
- [ ] Admin configuration and oversight
- [ ] HOD department-scoped oversight
- [ ] Faculty assigned classes, attendance and evaluation
- [ ] Student own attendance, assignments, marks and exams
- [ ] Exam Controller workflows
- [ ] Desktop/mobile navigation and wide tables
- [ ] Loading, error and empty states

## Production release
- [ ] `npm test` passes
- [ ] `npm run build` succeeds
- [ ] No secrets committed
- [ ] Production environment variables configured
- [ ] Supabase migration history reviewed
- [ ] SQL changes reviewed and approved
- [ ] RLS and RPC grants reviewed
- [ ] Migration 048 activated only if reminders are required
- [ ] All five roles smoke-tested
- [ ] Exports verified
- [ ] Deployment approved and completed
- [ ] Post-deployment smoke test completed

## Rollback
Use the hosting provider's approved previous-deployment process for frontend rollback. Database rollback requires a reviewed reverse migration or the institution's restore process; not every migration is automatically reversible. Take an approved backup before production database changes.
