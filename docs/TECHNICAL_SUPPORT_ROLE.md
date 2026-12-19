# Technical Support role and ticket workflow

## Role

The built-in role is **Technical Support** (database key: technical_support). Admins can assign it from Admin → Users & Approvals → Add New User or Edit User. It is a separate, least-privilege role, not an Admin alias.

The Technical Support workspace contains only the Support Inbox. Its route is role-protected. Access to the Admin dashboard, user directory, student profiles, academic setup, attendance reports and other shared ERP workspaces is not granted. The account can use its own notifications and profile/preferences.

## Ticket workflow

- Manual reports and automatically captured technical errors use the same submit_problem_report RPC.
- New tickets notify every approved Admin and every approved Technical Support account.
- Admin and Technical Support share the inbox and can update tickets.
- Existing database status resolved is labelled Completed in the UI.
- Admin and Technical Support can manually delete a ticket only after it is Completed.
- No 52-hour cleanup, scheduled job, trigger or automatic deletion is enabled.

## Database rollout

The repository does not contain the complete authoritative database migration chain. These scripts are reviewed deployment steps, not auto-applied migrations. Confirm the correct Supabase project and reconcile its live schema before running them.

1. Run docs/sql/20261219_01_add_technical_support_role.sql by itself and commit it.
2. After that enum change is committed, run docs/sql/20261219_02_support_inbox_rls_and_notifications.sql.
3. Create or assign the Technical Support account from the Admin user screen.

The second script extends the existing problem_reports RLS policies, grants DELETE (still constrained by RLS), and updates the report-submission RPC to notify both roles.

## Dormant developer credit

A one-line credit is present behind a disabled feature flag. It is restricted to Student and Faculty accounts only. It is currently invisible to everyone and never appears for Admin.
