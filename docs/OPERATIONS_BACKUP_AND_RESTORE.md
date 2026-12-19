# College ERP backup and restore runbook

**Status:** Operational procedure only. The ERP Admin export screen is not a full backup system and does not restore a project.

## What must be recoverable

A college recovery set must cover more than selected CSV/XLSX exports:

1. **Database** — academic, operational, settings, audit and relationship data.
2. **Authentication** — user identities and the project’s authentication configuration.
3. **Storage objects** — uploaded files, images and any documents stored outside the database. Database backups do not include the bytes of Supabase Storage objects.
4. **Application source** — exact Git commit and release tag.
5. **Deployment configuration** — Worker/Pages configuration, build/runtime versions, domains and non-secret deployment settings.
6. **Secrets and external services** — SMTP/API credentials and other secrets in an approved password manager or encrypted secret store. Never place service-role keys in GitHub or frontend variables.

## Recovery objectives to approve

The college/Admin must approve these values before scheduling backups:

| Decision | Meaning |
|---|---|
| RPO | Maximum acceptable amount of data loss, measured in time. |
| RTO | Maximum acceptable time to restore the service. |
| Retention | How many daily/weekly/monthly restore points must be retained. |
| Backup owner | Named role responsible for checking backup completion. |
| Restore approver | Named role authorized to approve a production restore. |
| Storage retention | Independent retention policy for uploaded files and media. |

Do not guess these values. Record the approved policy in the institution’s operations record.

## Backup procedure

- Confirm which Supabase project is production before taking or restoring any snapshot.
- Use Supabase-managed database backups/PITR where available on the subscribed plan.
- Create an additional encrypted logical database export on the cadence approved by the college. Use the supported Supabase CLI/database backup workflow and store its output outside this repository.
- Back up Storage objects separately. A database backup alone is not a file backup.
- Record the application commit SHA, release tag, deployment target and backup timestamp with each recovery point.
- Keep backup artifacts encrypted and access-controlled. Never put production data, raw exports, database dumps, credentials or service-role keys into this GitHub repository.
- Check the backup job result and file integrity; a green deployment is not proof that a backup completed.

## Restore procedure

1. Obtain the restore approval and identify the exact project, point-in-time and affected systems.
2. Restore into an isolated staging project first. Do not overwrite production as the first test.
3. Restore the database using the supported Supabase restore path for the project/plan.
4. Restore Storage objects from their independent backup and verify object counts and references.
5. Deploy the matching application commit and configuration with secrets injected from the approved secret store.
6. Run integrity checks: profiles/Auth identity links, enrollment history, attendance/session relationships, assignment submissions, exam results, certificate sequences, RLS and key RPC workflows.
7. Have Admin and academic owners validate sample student, faculty and examination workflows.
8. Approve production cutover only after the staging restore is signed off.
9. Record the restore time, data-loss window, validation result and any exceptions.

## Current application boundary

- Admin → Oversight & Integrity exports selected data sets; it is not a complete database/Auth/Storage/deployment backup.
- No full restore button or restore job is claimed as implemented in the UI.
- Automated backup scheduling, retention monitoring and restore testing are not yet implemented by this repository change.
- Production backup or restore actions must be performed by an authorized operator against the confirmed project.

## Official Supabase references

- [Backups](https://supabase.com/docs/guides/platform/backups)
- [Database backups and CLI workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase)
