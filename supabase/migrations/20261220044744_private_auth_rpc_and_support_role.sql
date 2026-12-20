-- Incremental, non-destructive production control migration.
-- Production target: rtfocxezjevrmopsddif (college-cms Cloudflare Worker).
-- The full historical migration baseline is still unrecovered; this file is
-- intentionally limited to the role enum and two pre-authentication RPC grants.

ALTER TYPE public.user_role
  ADD VALUE IF NOT EXISTS 'technical_support';

-- Only the server-side auth-by-identifier Edge Function should resolve a
-- student's private registered email from a roll number / student code / HTN.
REVOKE EXECUTE ON FUNCTION public.resolve_login_email(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text)
  TO service_role;

-- The same Edge Function is the only caller for signup/password-reset SMTP
-- limit accounting; do not expose the SECURITY DEFINER quota mutation RPC
-- directly to browser clients.
REVOKE EXECUTE ON FUNCTION public.check_and_log_smtp_limit(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_log_smtp_limit(text, text)
  TO service_role;
