-- College ERP: allow an approved signed-in user to submit automatic technical reports
-- Run this once in Supabase Dashboard -> SQL Editor.
-- This does NOT grant access to other users' reports and does NOT allow anonymous inserts.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'problem_reports'
      AND policyname = 'pr_insert_own_approved'
  ) THEN
    CREATE POLICY pr_insert_own_approved
      ON public.problem_reports
      FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_approved_user()
        AND reporter_id = (SELECT auth.uid())
        AND reporter_email = (
          SELECT p.email
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
        )
        AND reporter_role = (
          SELECT p.role
          FROM public.profiles AS p
          WHERE p.id = (SELECT auth.uid())
        )
        AND category = 'bug'
        AND status = 'open'
        AND admin_response IS NULL
        AND resolved_by IS NULL
        AND resolved_at IS NULL
      );
  END IF;
END
$$;

-- Verify: this should return the new policy with command = INSERT.
SELECT policyname, roles, cmd, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'problem_reports'
  AND policyname = 'pr_insert_own_approved';
