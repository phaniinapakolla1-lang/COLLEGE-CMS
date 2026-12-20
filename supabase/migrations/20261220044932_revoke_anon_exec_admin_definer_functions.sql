-- Revoke anonymous invocation of the guarded Admin SECURITY DEFINER RPCs.
-- Authenticated execution is preserved for application workflows; the function
-- bodies continue to enforce approved Admin/HOD/Exam Controller authorization.

DO $block$
DECLARE
  v_fn record;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname LIKE 'admin_%'
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT (
        lower(pg_get_functiondef(p.oid)) LIKE '%auth.uid%'
        OR lower(pg_get_functiondef(p.oid)) LIKE '%current_user_role%'
        OR lower(pg_get_functiondef(p.oid)) LIKE '%is_approved_user%'
        OR lower(pg_get_functiondef(p.oid)) LIKE '%is_admin%'
      )
  ) THEN
    RAISE EXCEPTION 'An anonymous-executable Admin SECURITY DEFINER function lacks a recognized caller guard. No grant changes were made.';
  END IF;

  FOR v_fn IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname LIKE 'admin_%'
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', v_fn.oid::regprocedure);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn.oid::regprocedure);
  END LOOP;
END;
$block$;
