# SECURITY DEFINER function review — initial findings

**Review date:** 2026-12-19  
**Scope:** Read-only catalog inspection of one accessible Supabase project. Production project identity is not yet confirmed.

## Observed counts

| Finding | Count |
|---|---:|
| Public SECURITY DEFINER functions | 162 |
| SECURITY DEFINER functions executable by `anon` | 109 |
| SECURITY DEFINER functions executable by `authenticated` | 152 |
| Anonymous-executable `admin_*` functions with a recognizable caller/role guard | 34 |

The Supabase linter also reported:
- Public can execute SECURITY DEFINER functions.
- Signed-in users can execute SECURITY DEFINER functions.
- Leaked password protection is disabled.

An execution grant is not by itself proof of an exploitable function. Function body authorization, search_path safety, call sites and returned data must be inspected. Trigger functions and login/signup endpoints have different requirements from application RPCs.

## Changes prepared in `20261219_03_critical_controls.sql`

- Revoke `PUBLIC` and `anon` execution from anonymous-executable SECURITY DEFINER functions named `admin_*`, but only when the function body contains one of the recognized caller checks. Keep `authenticated` execution for the existing application calls. The script aborts if it finds an unguarded function in that set.
- Restrict `next_certificate_number(text)` to approved Admin/HOD callers and remove public/anon access. The existing request-review RPC calls it after its own Admin/HOD authorization.
- Remove client execution of `record_erp_migration(text,text,text)`. Migration metadata recording is an operator/database-owner action, not a browser RPC.
- Keep the current role and review checks in the application; this is defense in depth, not a replacement for function-body authorization.
- Replace the existing trg_fn_block_student_attendance_correction behavior that rejected every Student request. The revised trigger accepts an approved Student only when requested_by and student_id both match auth.uid(); the new INSERT RLS policy still enforces conducted-session and historical enrollment scope. OD remains in the separate OD workflow.

## Findings still requiring a separate fix

1. `resolve_login_email(text)` is callable before login and returns a student's registered email when given a roll number, student code or Permanent HTN. The login flow currently relies on this mapping. Removing its public access without replacing the login flow would break roll-number login. Replace it with an opaque/verified authentication flow before changing its public contract.
2. The remaining anonymous-executable SECURITY DEFINER functions need a signature-by-signature inventory of direct frontend/Edge Function callers, search_path, role checks, data returned and side effects. Do not blanket-revoke them; some are required for public branding/signup and RLS helpers.
3. The Supabase Auth leaked-password-protection setting is a project-level Auth configuration and was not changed by this repository patch.
4. The full RLS negative-test suite has not yet been executed against a restored staging database.

## Required validation after approved deployment

- Confirm anonymous execution fails for the affected `admin_*`, `next_certificate_number` and `record_erp_migration` functions.
- Confirm authenticated approved Admin/HOD user creation, academic setup, promotion, certificate approval and reporting still work.
- Confirm unauthorized authenticated Student/Faculty users cannot execute privileged actions even if they invoke RPCs directly.
- Review every remaining SECURITY DEFINER function before deciding whether its grant should remain public, authenticated-only, service-role-only or owner-only.
