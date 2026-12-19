-- Prerequisite: run docs/sql/20261219_01_add_technical_support_role.sql first and commit it.
-- This updates only support-inbox access and notifications. No automatic cleanup is created.
-- Existing DB status "resolved" is displayed to users as "Completed".
BEGIN;

DROP POLICY IF EXISTS pr_select ON public.problem_reports;
CREATE POLICY pr_select
  ON public.problem_reports
  FOR SELECT
  TO authenticated
  USING (
    public.is_approved_user()
    AND (
      reporter_id = (SELECT auth.uid())
      OR public.current_user_role() IN (
        'admin'::public.user_role,
        'technical_support'::public.user_role
      )
    )
  );

DROP POLICY IF EXISTS pr_update_admin ON public.problem_reports;
DROP POLICY IF EXISTS pr_update_admin_and_support ON public.problem_reports;
CREATE POLICY pr_update_admin_and_support
  ON public.problem_reports
  FOR UPDATE
  TO authenticated
  USING (
    public.is_approved_user()
    AND public.current_user_role() IN (
      'admin'::public.user_role,
      'technical_support'::public.user_role
    )
  )
  WITH CHECK (
    public.is_approved_user()
    AND public.current_user_role() IN (
      'admin'::public.user_role,
      'technical_support'::public.user_role
    )
  );

DROP POLICY IF EXISTS pr_delete_completed_admin_support ON public.problem_reports;
CREATE POLICY pr_delete_completed_admin_support
  ON public.problem_reports
  FOR DELETE
  TO authenticated
  USING (
    public.is_approved_user()
    AND status = 'resolved'
    AND public.current_user_role() IN (
      'admin'::public.user_role,
      'technical_support'::public.user_role
    )
  );

GRANT DELETE ON TABLE public.problem_reports TO authenticated;

-- Keep the existing RPC signature; notify all approved Admin and Technical Support users.
CREATE OR REPLACE FUNCTION public.submit_problem_report(
  p_category text,
  p_page_path text,
  p_subject text,
  p_description text
)
RETURNS public.problem_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_profile record;
  v_row public.problem_reports;
  v_recipient record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.id, p.email, p.role, p.full_name, p.status
  INTO v_profile
  FROM public.profiles AS p
  WHERE p.id = v_uid;

  IF NOT FOUND OR v_profile.status <> 'approved' THEN
    RAISE EXCEPTION 'Approved account required';
  END IF;

  IF btrim(coalesce(p_subject, '')) = '' OR btrim(coalesce(p_description, '')) = '' THEN
    RAISE EXCEPTION 'Subject and description are required';
  END IF;

  INSERT INTO public.problem_reports (
    reporter_id, reporter_email, reporter_role, category, page_path, subject, description
  )
  VALUES (
    v_uid,
    v_profile.email,
    v_profile.role,
    CASE WHEN p_category IN ('bug', 'ui', 'access', 'academic', 'other') THEN p_category ELSE 'other' END,
    nullif(btrim(coalesce(p_page_path, '')), ''),
    btrim(p_subject),
    btrim(p_description)
  )
  RETURNING * INTO v_row;

  FOR v_recipient IN
    SELECT p.id
    FROM public.profiles AS p
    WHERE p.role IN ('admin'::public.user_role, 'technical_support'::public.user_role)
      AND p.status = 'approved'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, is_read)
    VALUES (
      v_recipient.id,
      'New Support Ticket from ' || coalesce(v_profile.full_name, v_profile.email),
      '[' || upper(v_row.category) || '] ' || v_row.subject,
      false
    );
  END LOOP;

  RETURN v_row;
END;
$function$;

COMMIT;
