# User Guide — College ERP v5.6.0

## Admin

### Initial academic setup
1. Open Academic Setup.
2. Create departments and programmes.
3. Configure programme reference duration and active status.
4. Configure academic years and dates.
5. Configure semesters/study periods.
6. Add specializations where needed.
7. Create subjects and set both academic category and delivery type.
8. Create class sections.
9. Enroll students in the correct sections.
10. Create faculty teaching assignments.
11. Enter weekly timetable slots using the institution's actual days, times and rooms.

Do not rely on assumed default period times or room names.

### Users and approvals
Use Users & Approvals to review accounts and assign the appropriate role and academic associations. Approve only after checking the account and assignment details.

### Oversight and exports
Open Oversight, Audit History & Exports and choose one of the CSV exports: student records, faculty records, examination marks, assignment submissions/Drive links, or Drive file index. CSV opens in Excel. Drive exports contain links and metadata, not private attachment contents.

### Calendar
The calendar projects the current weekly timetable into dates in a forward-looking six-month window. Published assignment due dates are also displayed. The timetable is not a historical archive.

## HOD
Open the HOD dashboard, review department-level information and use oversight for authorized departmental records. HOD visibility must remain limited to the department and records allowed by database policies.

## Faculty
Open the Faculty dashboard, review assigned classes, manage attendance and assignments where permitted, evaluate submissions in the Evaluation Workspace, and use calendar, syllabus, resources, announcements and substitution workflows as required. Faculty access is based on teaching assignments and database authorization.

## Student
Open the Student dashboard, review subjects and attendance, open Assignments for published work and due dates, submit work through the configured workflow, and review marks/examination information. Check calendar and notifications. Scheduled assignment reminders require migration 048 to be activated by the database operator.

## Exam Controller
Use the Exam Controller portal for examination cycles/schedules, hall-ticket and seating workflows, and result operations. Verify candidate scope and publication state before releasing results.

## Calendar interpretation
- `weekly_schedule_slots` is the timetable source of truth.
- Calendar timetable items are derived display events, not separately stored occurrences.
- Published assignment deadlines are derived from assignment records.
- Changing a weekly slot changes future projected calendar display.
- No historical timetable archive is implemented or required.

## Notifications and privacy
Migration 048 must be reviewed and applied before scheduled assignment reminders become active. Student/faculty exports contain personal information; export only for approved institutional purposes and store files securely.
