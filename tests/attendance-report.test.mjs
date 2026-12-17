import assert from 'node:assert/strict';
import test from 'node:test';

import {
  aggregateByStudent,
  buildBulkStudentMatrix,
  buildMonthlyAttendanceRegister,
  computeAttendancePct,
  computeOverallAttendanceSummary,
} from '../src/lib/attendanceReportUtils.ts';

function fact(overrides = {}) {
  return {
    session_id: 'session-1',
    session_date: '2026-12-01',
    slot_no: 1,
    is_cancelled: false,
    department_id: 'department-1',
    department_code: 'MCA',
    department_name: 'Computer Applications',
    class_section_id: 'section-a',
    class_name: 'MCA Year 1',
    section_code: 'A',
    subject_id: 'subject-dbms',
    subject_code: 'CS501',
    subject_name: 'Database Management Systems',
    subject_type: 'theory',
    student_id: 'student-1',
    student_name: 'Test Student',
    roll_no: '26MCA001',
    permanent_htn: 'HTN-001',
    status: 'present',
    ...overrides,
  };
}

test('late percentage follows the configured college rule', () => {
  assert.equal(computeAttendancePct(5, 3, 10, true), 80);
  assert.equal(computeAttendancePct(5, 3, 10, false), 50);
  assert.equal(computeAttendancePct(0, 0, 0, true), 0);
});

test('OD is tracked separately but counts as attendance', () => {
  const facts = [
    fact({ session_id: 's1', status: 'present' }),
    fact({ session_id: 's2', status: 'od' }),
    fact({ session_id: 's3', status: 'late' }),
    fact({ session_id: 's4', status: 'absent' }),
  ];

  const summary = computeOverallAttendanceSummary(facts, true);
  assert.equal(summary.totalMarks, 4);
  assert.equal(summary.totalPresent, 1);
  assert.equal(summary.totalOD, 1);
  assert.equal(summary.totalLate, 1);
  assert.equal(summary.totalAbsent, 1);
  assert.equal(summary.overallPct, 75);

  const lateExcluded = computeOverallAttendanceSummary(facts, false);
  assert.equal(lateExcluded.overallPct, 50);

  const [student] = aggregateByStudent(facts, false, true);
  assert.equal(student.present, 1);
  assert.equal(student.od, 1);
  assert.equal(student.late, 1);
  assert.equal(student.absent, 1);
});

test('a student with history in two sections remains two separate section records', () => {
  const facts = [
    fact({ session_id: 'a1', class_section_id: 'section-a', class_name: 'MCA Year 1', section_code: 'A', status: 'present' }),
    fact({ session_id: 'a2', class_section_id: 'section-a', class_name: 'MCA Year 1', section_code: 'A', status: 'present' }),
    fact({ session_id: 'b1', class_section_id: 'section-b', class_name: 'MCA Year 2', section_code: 'B', status: 'absent' }),
  ];

  const rows = aggregateByStudent(facts);
  assert.equal(rows.length, 2);
  assert.deepEqual(new Set(rows.map((row) => row.class_section_id)), new Set(['section-a', 'section-b']));

  const matrix = buildBulkStudentMatrix(facts);
  assert.equal(matrix.rows.length, 2);
  assert.equal(matrix.rows.find((row) => row.class_section_id === 'section-a').overallPct, 100);
  assert.equal(matrix.rows.find((row) => row.class_section_id === 'section-b').overallPct, 0);

  const shortageRows = aggregateByStudent(facts, true);
  assert.equal(shortageRows.length, 1);
  assert.equal(shortageRows[0].class_section_id, 'section-b');
});

test('monthly register retains separate rows for section history and keeps OD count', () => {
  const facts = [
    fact({ session_id: 'a1', class_section_id: 'section-a', class_name: 'MCA Year 1', section_code: 'A', status: 'od' }),
    fact({ session_id: 'b1', session_date: '2026-12-02', class_section_id: 'section-b', class_name: 'MCA Year 2', section_code: 'B', status: 'late' }),
  ];

  const register = buildMonthlyAttendanceRegister(facts, 2026, 12, true);
  assert.equal(register.rows.length, 2);
  assert.equal(register.totals.studentCount, 2);
  assert.equal(register.totals.od, 1);
  assert.equal(register.rows.find((row) => row.class_section_id === 'section-a').pct, 100);
  assert.equal(register.rows.find((row) => row.class_section_id === 'section-b').pct, 100);

  const lateExcluded = buildMonthlyAttendanceRegister(facts, 2026, 12, false);
  assert.equal(lateExcluded.rows.find((row) => row.class_section_id === 'section-b').pct, 0);
});

test('cancelled sessions do not affect attendance counts or percentages', () => {
  const facts = [
    fact({ session_id: 's1', status: 'present' }),
    fact({ session_id: 's2', status: 'absent', is_cancelled: true }),
  ];

  const summary = computeOverallAttendanceSummary(facts);
  assert.equal(summary.totalMarks, 1);
  assert.equal(summary.uniqueSessions, 1);
  assert.equal(summary.overallPct, 100);

  const rows = aggregateByStudent(facts);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].conducted, 1);
});
