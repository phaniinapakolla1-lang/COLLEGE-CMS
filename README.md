# College ERP v5.8.58

Role-based academic operations platform built with React, TypeScript, Vite and Supabase.

## Roles
Admin · HOD · Faculty · Student · Exam Controller

## Documentation
- [Major Project Report v5.6.1](docs/MAJOR_PROJECT_REPORT_v5.6.1.md)
- [Complete project documentation](docs/PROJECT_DOCUMENTATION.md)
- [User guide](docs/USER_GUIDE.md)
- [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Database and migrations](docs/DATABASE_AND_MIGRATIONS.md)
- [Local setup, testing and release](docs/LOCAL_SETUP_TESTING_RELEASE.md)
- [Project presentation](docs/PROJECT_PRESENTATION.md)
- [Release notes v5.6.1](RELEASE_NOTES_v5.6.1.md)
- [Release notes v5.6.0](RELEASE_NOTES_v5.6.0.md)
- [Local release checklist](LOCAL_RELEASE_CHECKLIST_v5.6.0.md)

## Quick start
Requirements: Node.js 22+ and npm.

```bash
# Copy .env.example to .env and set the Supabase URL and anon key
npm install
npm test
npm run build
npm run dev
```

On Windows, copy `.env.example` to `.env` manually. Only public Supabase URL and anon key belong in frontend variables. Never put a service-role key in a `VITE_` variable or commit `.env`.

## Important release notes
- Calendar timetable entries are derived from current `weekly_schedule_slots` and projected for six months; they are not individually stored occurrences.
- No historical timetable/calendar archive or backup is implemented or required.
- Published assignment due dates are derived into the calendar.
- Scheduled assignment reminders require manual review/application of `supabase/migrations/048_assignment_reminder_scheduler.sql` and Supabase `pg_cron`.
- Admin exports are CSV (Excel-compatible), not native `.xlsx`.
- Google Drive exports contain file metadata and URLs, not Drive file contents.
- No live database migration, live Supabase test, browser walkthrough or deployment was performed for this handover.
- Run `npm run build` locally before deployment.
