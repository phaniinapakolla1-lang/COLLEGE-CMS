-- College ERP critical controls — REVIEWED DEPLOYMENT SCRIPT
-- Date: 2026-12-19
--
-- IMPORTANT:
-- 1. This is a draft deployment script, not a Supabase CLI migration.
-- 2. Confirm the actual production Supabase project before running it.
-- 3. Reconcile the complete remote schema and migration history first.
-- 4. Test against a restored staging copy and verify the SQL transaction before production.
-- 5. This script has NOT been applied to any Supabase project.
--
-- Attendance policy chosen for this implementation:
--   * Only a conducted session with an attendance_records row contributes to the percentage denominator.
--   * Present and approved OD count as attended.
--   * Late follows erp_settings.late_counts_as_present.
--   * A missing attendance row is an exception/pending mark, not silently an absence.
--
-- OD must continue through the approved OD request workflow. Attendance correction requests
-- allow Present / Absent / Late only.

BEGIN;

-- Keep the database role enum aligned with the application role model.
-- The new label is not referenced by statements later in this transaction.
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'technical_support';


-- ---------------------------------------------------------------------------
-- 1. Standardize historical attendance with the canonical student RPC formula.
-- Keep existing view columns in their existing order. od_count is appended to
-- preserve CREATE OR REPLACE VIEW compatibility with existing consumers.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_student_historical_attendance AS
SELECT
  e.student_id,
  sem.number AS semester_number,
  sem.label AS semester_label,
  e.is_active AS is_current_enrollment,
  ta.id AS teaching_assignment_id,
  sub.code AS subject_code,
  sub.name AS subject_name,
  COUNT(s.id) FILTER (
    WHERE s.status = 'conducted'::public.session_status
      AND ar.id IS NOT NULL
  ) AS conducted_sessions,
  COUNT(ar.id) FILTER (
    WHERE s.status = 'conducted'::public.session_status
      AND ar.status = 'present'::public.attendance_status
  ) AS present_count,
  COUNT(ar.id) FILTER (
    WHERE s.status = 'conducted'::public.session_status
      AND ar.status = 'late'::public.attendance_status
  ) AS late_count,
  COUNT(ar.id) FILTER (
    WHERE s.status = 'conducted'::public.session_status
      AND ar.status = 'absent'::public.attendance_status
  ) AS absent_count,
  CASE
    WHEN COUNT(s.id) FILTER (
      WHERE s.status = 'conducted'::public.session_status
        AND ar.id IS NOT NULL
    ) = 0 THEN 0::numeric
    ELSE ROUND(
      (
        (
          COUNT(ar.id) FILTER (
            WHERE s.status = 'conducted'::public.session_status
              AND ar.status IN ('present'::public.attendance_status, 'od'::public.attendance_status)
          )
          + CASE
              WHEN COALESCE((
                SELECT es.late_counts_as_present
                FROM public.erp_settings es
                WHERE es.id = 1
              ), true)
              THEN COUNT(ar.id) FILTER (
                WHERE s.status = 'conducted'::public.session_status
                  AND ar.status = 'late'::public.attendance_status
              )
              ELSE 0
            END
        )::numeric * 100.0
      )
      / COUNT(s.id) FILTER (
          WHERE s.status = 'conducted'::public.session_status
            AND ar.id IS NOT NULL
        )::numeric,
      1
    )
  END AS attendance_pct,
  COUNT(ar.id) FILTER (
    WHERE s.status = 'conducted'::public.session_status
      AND ar.status = 'od'::public.attendance_status
  ) AS od_count
FROM public.enrollments e
JOIN public.class_sections cs ON cs.id = e.class_section_id
JOIN public.semesters sem ON sem.id = cs.semester_id
JOIN public.teaching_assignments ta ON ta.class_section_id = cs.id
JOIN public.subjects sub ON sub.id = ta.subject_id
LEFT JOIN public.attendance_sessions s ON s.teaching_assignment_id = ta.id
LEFT JOIN public.attendance_records ar
  ON ar.session_id = s.id
 AND ar.student_id = e.student_id
GROUP BY
  e.student_id,
  sem.number,
  sem.label,
  e.is_active,
  ta.id,
  sub.code,
  sub.name;

ALTER VIEW public.v_student_historical_attendance SET (security_invoker = true);

-- ---------------------------------------------------------------------------
-- 2. Make the pass-out archive percentage use the same canonical calculation.
-- This prevents cancelled sessions and missing attendance rows from being
-- treated as absences and respects the configured Late rule.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_get_passout_batch_archive(p_batch_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_batch record;
  v_rows jsonb;
  v_late_counts boolean := true;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'::public.user_role
      AND p.status = 'approved'::public.account_status
  ) THEN
    RAISE EXCEPTION 'Only approved Administrators can access Pass-Out Batch archives.';
  END IF;

  SELECT COALESCE(es.late_counts_as_present, true)
    INTO v_late_counts
  FROM public.erp_settings es
  WHERE es.id = 1;

  SELECT
    b.id,
    b.label,
    b.start_year,
    b.end_year,
    b.status,
    b.passed_out_at,
    p.code AS program_code,
    p.name AS program_name
  INTO v_batch
  FROM public.batches b
  JOIN public.programs p ON p.id = b.program_id
  WHERE b.id = p_batch_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch not found.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY roll_no), '[]'::jsonb)
    INTO v_rows
  FROM (
    SELECT
      sp.user_id,
      sp.roll_no,
      sp.permanent_htn,
      pr.full_name,
      pr.email,
      sp.academic_status,
      sp.graduated_at,
      public.count_student_uncleared_backlogs(sp.user_id) AS backlog_count,
      (
        SELECT COUNT(DISTINCT cs.semester_id)::int
        FROM public.enrollments e
        JOIN public.class_sections cs ON cs.id = e.class_section_id
        WHERE e.student_id = sp.user_id
      ) AS semesters_attended,
      CASE
        WHEN COALESCE(att.conducted_sessions, 0) = 0 THEN 0::numeric
        ELSE ROUND(
          COALESCE(att.attended_sessions, 0)::numeric * 100.0
          / NULLIF(att.conducted_sessions, 0)::numeric,
          1
        )
      END AS overall_attendance_pct
    FROM public.student_profiles sp
    JOIN public.profiles pr ON pr.id = sp.user_id
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(SUM(sa.conducted_sessions), 0)::bigint AS conducted_sessions,
        COALESCE(SUM(
          sa.present_count
          + sa.od_count
          + CASE WHEN v_late_counts THEN sa.late_count ELSE 0 END
        ), 0)::bigint AS attended_sessions
      FROM public.student_subject_attendance(sp.user_id, NULL::date, NULL::date, NULL::uuid) sa
    ) att ON true
    WHERE sp.batch_id = p_batch_id
  ) row_data;

  RETURN jsonb_build_object(
    'batch', to_jsonb(v_batch),
    'students', v_rows
  );
END;
$function$;

-- Permit the Student role through the existing correction-request trigger.
-- The original trigger explicitly rejected all Student inserts, which would
-- override an otherwise-correct RLS policy. RLS remains the authority for
-- session, historical enrollment and requester-scope checks.
CREATE OR REPLACE FUNCTION public.trg_fn_block_student_attendance_correction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.role::text
    INTO v_role
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.status = 'approved'::public.account_status;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'hod', 'faculty', 'student') THEN
    RAISE EXCEPTION 'This account cannot submit attendance correction requests';
  END IF;

  IF NEW.requested_status::text NOT IN ('present', 'absent', 'late') THEN
    RAISE EXCEPTION 'On Duty must be submitted through the approved OD request workflow';
  END IF;

  IF v_role = 'student'
     AND (
       NEW.requested_by IS DISTINCT FROM v_uid
       OR NEW.student_id IS DISTINCT FROM v_uid
     ) THEN
    RAISE EXCEPTION 'Students may submit correction requests only for their own attendance';
  END IF;

  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Permit students and assigned faculty to request attendance corrections.
-- The existing HOD/Admin review RPC and review policies remain authoritative.
-- Requests are limited to conducted sessions and existing historical enrollment
-- windows. Students may request only their own record; faculty only their
-- assigned class. OD is excluded because it has a separate approval workflow.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS corrections_insert_staff_only
  ON public.attendance_correction_requests;

CREATE POLICY corrections_insert_authorized_requester
ON public.attendance_correction_requests
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_approved_user()
  AND requested_by = auth.uid()
  AND status = 'pending'
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND requested_status IN ('present', 'absent', 'late')
  AND (
    public.current_user_role() = 'admin'::public.user_role
    OR (
      public.current_user_role() = 'student'::public.user_role
      AND student_id = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.attendance_sessions s
        JOIN public.teaching_assignments ta
          ON ta.id = s.teaching_assignment_id
        JOIN public.enrollments e
          ON e.class_section_id = ta.class_section_id
         AND e.student_id = attendance_correction_requests.student_id
        WHERE s.id = attendance_correction_requests.session_id
          AND s.status = 'conducted'::public.session_status
          AND e.enrolled_at::date <= s.session_date
          AND (e.promoted_at IS NULL OR e.promoted_at::date >= s.session_date)
      )
    )
    OR (
      public.current_user_role() = 'faculty'::public.user_role
      AND EXISTS (
        SELECT 1
        FROM public.attendance_sessions s
        JOIN public.teaching_assignments ta
          ON ta.id = s.teaching_assignment_id
        JOIN public.enrollments e
          ON e.class_section_id = ta.class_section_id
         AND e.student_id = attendance_correction_requests.student_id
        WHERE s.id = attendance_correction_requests.session_id
          AND s.status = 'conducted'::public.session_status
          AND ta.faculty_id = auth.uid()
          AND e.enrolled_at::date <= s.session_date
          AND (e.promoted_at IS NULL OR e.promoted_at::date >= s.session_date)
      )
    )
    OR (
      public.current_user_role() = 'hod'::public.user_role
      AND EXISTS (
        SELECT 1
        FROM public.attendance_sessions s
        JOIN public.teaching_assignments ta
          ON ta.id = s.teaching_assignment_id
        JOIN public.class_sections cs ON cs.id = ta.class_section_id
        JOIN public.programs p ON p.id = cs.program_id
        JOIN public.enrollments e
          ON e.class_section_id = ta.class_section_id
         AND e.student_id = attendance_correction_requests.student_id
        WHERE s.id = attendance_correction_requests.session_id
          AND s.status = 'conducted'::public.session_status
          AND p.department_id = public.current_user_dept()
          AND e.enrolled_at::date <= s.session_date
          AND (e.promoted_at IS NULL OR e.promoted_at::date >= s.session_date)
      )
    )
  )
);

-- Stop duplicate open requests for the same student/session.
-- If pre-existing duplicate pending records exist, this statement intentionally
-- stops and requires manual review rather than deleting or merging requests.
DO $block$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.attendance_correction_requests
    WHERE status = 'pending'
    GROUP BY session_id, student_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate pending attendance correction requests exist. Review them before creating the unique index.';
  END IF;
END;
$block$;

CREATE UNIQUE INDEX IF NOT EXISTS attendance_correction_one_pending_per_session_student
ON public.attendance_correction_requests (session_id, student_id)
WHERE status = 'pending';

-- Ensure the existing reviewer can approve a valid correction for the enrollment
-- that was active on the original session date, even after the student is promoted.
-- HOD archive restrictions remain enforced by the existing function above; Admin
-- retains its existing explicit override for archived semesters/batches.
CREATE OR REPLACE FUNCTION public.review_attendance_correction(
  p_request_id uuid,
  p_decision text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_dept uuid;
  v_req record;
  v_prev public.attendance_status;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;

  SELECT role, department_id
    INTO v_role, v_dept
  FROM public.profiles
  WHERE id = v_uid AND status = 'approved';

  IF v_role IS NULL OR v_role NOT IN ('admin', 'hod') THEN
    RAISE EXCEPTION 'Only Admin or HOD can review attendance corrections';
  END IF;

  SELECT
    r.*,
    p.department_id AS sess_dept,
    s.status AS sess_status,
    s.session_date AS sess_date,
    ta.class_section_id AS sess_section_id
  INTO v_req
  FROM public.attendance_correction_requests r
  JOIN public.attendance_sessions s ON s.id = r.session_id
  JOIN public.teaching_assignments ta ON ta.id = s.teaching_assignment_id
  JOIN public.class_sections cs ON cs.id = ta.class_section_id
  JOIN public.programs p ON p.id = cs.program_id
  WHERE r.id = p_request_id
  FOR UPDATE OF r;

  IF NOT FOUND THEN RAISE EXCEPTION 'Correction request not found'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'Correction request has already been reviewed'; END IF;
  IF v_role = 'hod' AND v_req.sess_dept IS DISTINCT FROM v_dept THEN
    RAISE EXCEPTION 'HOD can only review attendance corrections in their own department';
  END IF;

  IF p_decision = 'approved' AND v_req.sess_status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot approve an attendance correction on a cancelled session.';
  END IF;

  IF v_role <> 'admin' AND NOT public.is_section_active_for_faculty(v_req.sess_section_id) THEN
    RAISE EXCEPTION 'Cannot modify attendance for an archived semester or passed-out batch. Only Admin can override archived records.';
  END IF;

  SELECT status
    INTO v_prev
  FROM public.attendance_records
  WHERE session_id = v_req.session_id
    AND student_id = v_req.student_id;

  UPDATE public.attendance_correction_requests
  SET status = p_decision,
      previous_status = COALESCE(previous_status, v_prev),
      reviewed_by = v_uid,
      reviewed_at = now()
  WHERE id = p_request_id;

  IF p_decision = 'approved' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.attendance_sessions s
      JOIN public.teaching_assignments ta
        ON ta.id = s.teaching_assignment_id
      JOIN public.enrollments e
        ON e.class_section_id = ta.class_section_id
      WHERE s.id = v_req.session_id
        AND s.status = 'conducted'
        AND e.student_id = v_req.student_id
        AND e.enrolled_at::date <= s.session_date
        AND (e.promoted_at IS NULL OR e.promoted_at::date >= s.session_date)
    ) THEN
      RAISE EXCEPTION 'Student was not enrolled in this class on the attendance session date';
    END IF;

    INSERT INTO public.attendance_records (session_id, student_id, status)
    VALUES (v_req.session_id, v_req.student_id, v_req.requested_status)
    ON CONFLICT (session_id, student_id)
    DO UPDATE SET status = EXCLUDED.status;
  END IF;

  INSERT INTO public.notifications (user_id, title, body, link_url)
  VALUES (
    v_req.student_id,
    'Attendance correction ' || p_decision,
    'Your attendance correction request was ' || p_decision || '.',
    '/student/attendance'
  );

  INSERT INTO public.audit_logs (
    table_name, record_id, action, old_data, new_data, changed_by, reason
  )
  VALUES (
    'attendance_correction_requests',
    p_request_id,
    'REVIEW_ATTENDANCE_CORRECTION',
    jsonb_build_object('previous_status', v_prev),
    jsonb_build_object('decision', p_decision, 'new_status', v_req.requested_status),
    v_uid,
    v_req.reason
  );
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Store an append-only history of weekly timetable slot changes.
-- Only Admin/HOD can read it (HOD rows are department-scoped). Inserts are
-- performed only by the SECURITY DEFINER trigger, not by browser clients.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.weekly_schedule_slot_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid,
  teaching_assignment_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  actor_id uuid,
  actor_snapshot jsonb,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS weekly_schedule_slot_history_created_at_idx
  ON public.weekly_schedule_slot_history (created_at DESC);
CREATE INDEX IF NOT EXISTS weekly_schedule_slot_history_teaching_assignment_idx
  ON public.weekly_schedule_slot_history (teaching_assignment_id, created_at DESC);

ALTER TABLE public.weekly_schedule_slot_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS weekly_schedule_slot_history_admin_read
  ON public.weekly_schedule_slot_history;
CREATE POLICY weekly_schedule_slot_history_admin_read
ON public.weekly_schedule_slot_history
FOR SELECT
TO authenticated
USING (
  public.is_approved_user()
  AND public.current_user_role() = 'admin'::public.user_role
);

DROP POLICY IF EXISTS weekly_schedule_slot_history_hod_department_read
  ON public.weekly_schedule_slot_history;
CREATE POLICY weekly_schedule_slot_history_hod_department_read
ON public.weekly_schedule_slot_history
FOR SELECT
TO authenticated
USING (
  public.is_approved_user()
  AND public.current_user_role() = 'hod'::public.user_role
  AND public.is_ta_in_dept(
    teaching_assignment_id,
    public.current_user_dept()
  )
);

GRANT SELECT ON public.weekly_schedule_slot_history TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.weekly_schedule_slot_history FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.capture_weekly_schedule_slot_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_assignment_id uuid;
  v_slot_id uuid;
  v_actor_snapshot jsonb;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old := to_jsonb(OLD);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new := to_jsonb(NEW);
  END IF;

  v_assignment_id := COALESCE(
    NULLIF(v_new->>'teaching_assignment_id', '')::uuid,
    NULLIF(v_old->>'teaching_assignment_id', '')::uuid
  );
  v_slot_id := COALESCE(
    NULLIF(v_new->>'id', '')::uuid,
    NULLIF(v_old->>'id', '')::uuid
  );

  SELECT jsonb_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'role', p.role,
    'department_id', p.department_id
  )
  INTO v_actor_snapshot
  FROM public.profiles p
  WHERE p.id = v_actor;

  INSERT INTO public.weekly_schedule_slot_history (
    slot_id,
    teaching_assignment_id,
    action,
    actor_id,
    actor_snapshot,
    old_data,
    new_data
  )
  VALUES (
    v_slot_id,
    v_assignment_id,
    TG_OP,
    v_actor,
    v_actor_snapshot,
    v_old,
    v_new
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_capture_weekly_schedule_slot_history
  ON public.weekly_schedule_slots;
CREATE TRIGGER trg_capture_weekly_schedule_slot_history
AFTER INSERT OR UPDATE OR DELETE
ON public.weekly_schedule_slots
FOR EACH ROW
EXECUTE FUNCTION public.capture_weekly_schedule_slot_history();

-- The trigger is the only writer for this table. The function is not an RPC.
REVOKE EXECUTE ON FUNCTION public.capture_weekly_schedule_slot_history()
  FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Remove anonymous execution from SECURITY DEFINER Admin RPCs whose bodies
-- were verified to enforce auth.uid()/approved-role checks. Keep authenticated
-- execution for existing app/HOD workflows. Abort if any matching function
-- lacks an explicit caller/role guard.
-- ---------------------------------------------------------------------------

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
    RAISE EXCEPTION 'An anonymous-executable Admin SECURITY DEFINER function lacks a recognized caller guard. Review manually; no grant changes were made.';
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

-- Certificate numbers may only be consumed by an approved Admin/HOD.
-- The existing request-review workflow invokes this function as a nested
-- SECURITY DEFINER call, so caller identity is still checked using auth.uid().
CREATE OR REPLACE FUNCTION public.next_certificate_number(p_cert_type text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_year int := EXTRACT(YEAR FROM CURRENT_DATE)::int;
  v_prefix text;
  v_seq int;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'approved'::public.account_status
      AND p.role IN ('admin'::public.user_role, 'hod'::public.user_role)
  ) THEN
    RAISE EXCEPTION 'Only approved Admin or HOD users can generate certificate numbers.';
  END IF;

  v_prefix := CASE p_cert_type
    WHEN 'bonafide_certificate' THEN 'BON'
    WHEN 'study_certificate' THEN 'STY'
    ELSE 'CERT'
  END;

  INSERT INTO public.certificate_sequences (cert_type, cert_year, last_seq)
  VALUES (v_prefix, v_year, 1)
  ON CONFLICT (cert_type, cert_year)
  DO UPDATE SET last_seq = public.certificate_sequences.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN v_prefix || '-' || v_year::text || '-' || LPAD(v_seq::text, 4, '0');
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.next_certificate_number(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_certificate_number(text) TO authenticated;

-- Pre-authentication lookups and SMTP quota accounting are internal to the
-- auth-by-identifier Edge Function. Do not expose their SECURITY DEFINER RPCs
-- directly through the browser/Data API.
REVOKE EXECUTE ON FUNCTION public.resolve_login_email(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.check_and_log_smtp_limit(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_log_smtp_limit(text, text) TO service_role;

-- The migration registry is an operator-owned control surface, not a client RPC.
REVOKE EXECUTE ON FUNCTION public.record_erp_migration(text, text, text)
  FROM PUBLIC, anon, authenticated;

COMMIT;

-- Post-deployment verification (run separately after a successful reviewed apply):
-- 1. Compare v_student_attendance_summary, v_student_historical_attendance,
--    student_subject_attendance and pass-out archive for the same test fixtures.
-- 2. Confirm late_counts_as_present=false and true both produce matching results.
-- 3. Confirm student self-request succeeds; cross-student and cross-section requests fail.
-- 4. Confirm duplicate pending request is rejected and HOD/Admin review still works.
-- 5. Insert/update/delete a timetable slot in staging and verify all 3 history events.
-- 6. Confirm Admin can read all timetable history and HOD can read only own department.
-- 7. Verify anon cannot execute any admin_* SECURITY DEFINER RPC, next_certificate_number,
--    or record_erp_migration; authenticated Admin/HOD app workflows still work.
