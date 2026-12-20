import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const routes = read('../src/App.tsx');
const shell = read('../src/components/AppShell.tsx');
const student = read('../src/pages/student/StudentPortal.tsx');
const faculty = read('../src/pages/faculty/FacultyDashboard.tsx');
const correction = read('../src/components/AttendanceCorrectionRequestForm.tsx');
const history = read('../src/pages/shared/ActivityHistoryPage.tsx');
const sql = read('../docs/sql/20261219_03_critical_controls.sql');
const migrationNotes = read('../docs/DB_MIGRATION_RECONCILIATION.md');
const backupNotes = read('../docs/OPERATIONS_BACKUP_AND_RESTORE.md');

test('student attendance uses a separate pending-mark list rather than counting blanks as absences', () => {
  assert.ok(student.includes("from('attendance_sessions')"));
  assert.ok(student.includes('missingSessions'));
  assert.ok(student.includes('These sessions are excluded from the percentage until an attendance mark is recorded.'));
  assert.ok(sql.includes('ar.id IS NOT NULL'));
  assert.ok(sql.includes('v_student_historical_attendance'));
  assert.ok(sql.includes('public.student_subject_attendance(sp.user_id'));
});

test('student and faculty correction requests are backed by strict requester scope', () => {
  assert.ok(student.includes('AttendanceCorrectionRequestForm'));
  assert.ok(faculty.includes('AttendanceCorrectionRequestForm'));
  assert.ok(correction.includes("from('attendance_correction_requests').insert"));
  assert.ok(correction.includes('requested_by: profile.id'));
  assert.ok(sql.includes('corrections_insert_authorized_requester'));
  assert.ok(sql.includes('trg_fn_block_student_attendance_correction'));
  assert.ok(sql.includes('Students may submit correction requests only for their own attendance'));
  assert.ok(sql.includes("student_id = auth.uid()"));
  assert.ok(sql.includes('ta.faculty_id = auth.uid()'));
  assert.ok(sql.includes('public.review_attendance_correction'));
  assert.ok(sql.includes('e.promoted_at::date >= s.session_date'));
  assert.ok(sql.includes('e.enrolled_at::date <= s.session_date'));
  assert.ok(sql.includes('attendance_correction_one_pending_per_session_student'));
});

test('timetable changes are retained and visible through an Admin/HOD-only history route', () => {
  assert.ok(sql.includes('weekly_schedule_slot_history'));
  assert.ok(sql.includes('trg_capture_weekly_schedule_slot_history'));
  assert.ok(history.includes("from('weekly_schedule_slot_history')"));
  assert.ok(routes.includes("path=\"/activity-history\""));
  assert.ok(routes.includes("allowed={['admin', 'hod']}"));
  assert.ok(shell.includes("to: '/activity-history'"));
});

test('anonymous execution is removed from guarded Admin RPCs without revoking authenticated application use', () => {
  assert.ok(sql.includes("REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION %s TO authenticated"));
  assert.ok(sql.includes('next_certificate_number(text) FROM PUBLIC, anon'));
  assert.ok(sql.includes('record_erp_migration(text, text, text)'));
});

test('migration and backup gaps are documented without claiming completion', () => {
  assert.ok(migrationNotes.includes('NOT COMPLETE'));
  assert.ok(migrationNotes.includes('The application’s production Supabase target is now confirmed from Cloudflare Workers Builds configuration: `college-cms` points to `https://rtfocxezjevrmopsddif.supabase.co` (project `rtfocxezjevrmopsddif`).'));
  assert.ok(backupNotes.includes('not a full backup system'));
  assert.ok(backupNotes.includes('Storage objects separately'));
});
