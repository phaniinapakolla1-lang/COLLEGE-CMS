/**
 * Pure attendance report aggregation and Excel (.xlsx) export utilities
 * for V5.6.1 Baseline (v5.6.5 — Phase 4, enhanced in v5.7.7 for bulk student matrix, overall %, and department filters).
 */

export interface RawAttendanceFact {
  session_id: string;
  session_date: string; // YYYY-MM-DD
  slot_no: number;
  is_cancelled: boolean;
  department_id?: string;
  department_code?: string;
  department_name?: string;
  class_section_id: string;
  class_name: string;
  section_code: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  student_id: string;
  student_name: string;
  roll_no: string;
  permanent_htn: string;
  status: 'present' | 'late' | 'absent' | 'od';
}

export interface AttendanceReportFilters {
  departmentId?: string;
  classSectionId: string;
  subjectId: string;
  studentQuery: string;
  fromDate: string;
  toDate: string;
  onlyShortage: boolean;
}

export interface OverallAttendanceSummary {
  totalMarks: number;
  totalPresent: number;
  totalLate: number;
  totalAbsent: number;
  totalOD: number;
  overallPct: number;
  uniqueStudents: number;
  uniqueSessions: number;
  shortageStudents: number;
}

export interface BulkStudentSubjectStat {
  conducted: number;
  present: number;
  late: number;
  absent: number;
  od: number;
  pct: number;
}

export interface BulkStudentMatrixSubject {
  subject_id: string;
  subject_code: string;
  subject_name: string;
}

export interface BulkStudentMatrixRow {
  student_id: string;
  scope_key: string;
  class_section_id: string;
  roll_no: string;
  permanent_htn: string;
  student_name: string;
  class_label: string;
  subjectStats: Record<string, BulkStudentSubjectStat>;
  totalConducted: number;
  totalPresent: number;
  totalLate: number;
  totalAbsent: number;
  totalOD: number;
  overallPct: number;
  shortage: boolean;
}

export interface StudentAttendanceReportRow {
  student_id: string;
  scope_key: string;
  class_section_id: string;
  roll_no: string;
  permanent_htn: string;
  student_name: string;
  class_label: string;
  conducted: number;
  present: number;
  late: number;
  absent: number;
  od: number;
  pct: number;
  shortage: boolean;
}

export interface ClassAttendanceReportRow {
  class_section_id: string;
  class_label: string;
  student_count: number;
  conducted_sessions: number;
  present: number;
  late: number;
  absent: number;
  od: number;
  avg_pct: number;
  shortage_students: number;
}

export interface SubjectAttendanceReportRow {
  subject_id: string;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  conducted_sessions: number;
  present: number;
  late: number;
  absent: number;
  od: number;
  avg_pct: number;
}

export interface DateAttendanceReportRow {
  session_id: string;
  session_date: string;
  slot_no: number;
  class_label: string;
  subject_label: string;
  present: number;
  late: number;
  absent: number;
  od: number;
  total_marked: number;
  pct: number;
}

export function computeAttendancePct(
  present: number,
  late: number,
  conducted: number,
  lateCountsAsPresent = true
): number {
  if (conducted <= 0) return 0;
  const countedAttendance = present + (lateCountsAsPresent ? late : 0);
  return Math.round((countedAttendance / conducted) * 1000) / 10;
}

/** Each student's attendance is scoped to the section in which each session was recorded. */
export function attendanceScopeKey(fact: Pick<RawAttendanceFact, 'student_id' | 'class_section_id'>): string {
  return `${fact.class_section_id || 'unknown'}::${fact.student_id}`;
}

export function filterAttendanceFacts(
  facts: RawAttendanceFact[],
  filters: AttendanceReportFilters
): RawAttendanceFact[] {
  const q = filters.studentQuery.trim().toLowerCase();
  return facts.filter((f) => {
    if (f.is_cancelled) return false;
    if (filters.departmentId && filters.departmentId !== 'all' && (f.department_id || 'unknown') !== filters.departmentId) {
      return false;
    }
    if (filters.classSectionId && filters.classSectionId !== 'all' && f.class_section_id !== filters.classSectionId) {
      return false;
    }
    if (filters.subjectId && filters.subjectId !== 'all' && f.subject_id !== filters.subjectId) {
      return false;
    }
    if (filters.fromDate && f.session_date < filters.fromDate) {
      return false;
    }
    if (filters.toDate && f.session_date > filters.toDate) {
      return false;
    }
    if (q) {
      const hay = `${f.student_name} ${f.roll_no} ${f.permanent_htn}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeOverallAttendanceSummary(
  facts: RawAttendanceFact[],
  lateCountsAsPresent = true
): OverallAttendanceSummary {
  let totalPresent = 0;
  let totalLate = 0;
  let totalAbsent = 0;
  let totalOD = 0;
  const sessions = new Set<string>();
  const studentIds = new Set<string>();
  const shortageStudentIds = new Set<string>();
  for (const f of facts) {
    if (f.is_cancelled) continue;
    sessions.add(f.session_id);
    studentIds.add(f.student_id);
    if (f.status === 'present') totalPresent += 1;
    else if (f.status === 'od') totalOD += 1;
    else if (f.status === 'late') totalLate += 1;
    else totalAbsent += 1;
  }
  const totalMarks = totalPresent + totalOD + totalLate + totalAbsent;
  const scopedRows = aggregateByStudent(facts, false, lateCountsAsPresent);
  scopedRows.filter((row) => row.shortage).forEach((row) => shortageStudentIds.add(row.student_id));
  return {
    totalMarks,
    totalPresent,
    totalLate,
    totalAbsent,
    totalOD,
    overallPct: computeAttendancePct(totalPresent + totalOD, totalLate, totalMarks, lateCountsAsPresent),
    uniqueStudents: studentIds.size,
    uniqueSessions: sessions.size,
    shortageStudents: shortageStudentIds.size,
  };
}

/**
 * Builds a bulk student-by-subject matrix showing each student's separate exact
 * attendance percentage per subject AND their exact overall percentage.
 */
export function buildBulkStudentMatrix(
  facts: RawAttendanceFact[],
  onlyShortage = false,
  lateCountsAsPresent = true
): { subjects: BulkStudentMatrixSubject[]; rows: BulkStudentMatrixRow[] } {
  const subjectMap = new Map<string, BulkStudentMatrixSubject>();
  const studentMap = new Map<string, BulkStudentMatrixRow>();

  for (const f of facts) {
    if (f.is_cancelled) continue;
    if (!subjectMap.has(f.subject_id)) {
      subjectMap.set(f.subject_id, {
        subject_id: f.subject_id,
        subject_code: f.subject_code,
        subject_name: f.subject_name,
      });
    }
    const scopeKey = attendanceScopeKey(f);
    const row = studentMap.get(scopeKey) || {
      student_id: f.student_id,
      scope_key: scopeKey,
      class_section_id: f.class_section_id,
      roll_no: f.roll_no || '—',
      permanent_htn: f.permanent_htn || '',
      student_name: f.student_name,
      class_label: `${f.class_name}${f.section_code ? ` (${f.section_code})` : ''}`,
      subjectStats: {},
      totalConducted: 0,
      totalPresent: 0,
      totalLate: 0,
      totalAbsent: 0,
      totalOD: 0,
      overallPct: 0,
      shortage: false,
    };
    const subStat = row.subjectStats[f.subject_id] || {
      conducted: 0,
      present: 0,
      late: 0,
      absent: 0,
      od: 0,
      pct: 0,
    };
    subStat.conducted += 1;
    row.totalConducted += 1;
    if (f.status === 'present') {
      subStat.present += 1;
      row.totalPresent += 1;
    } else if (f.status === 'od') {
      subStat.od += 1;
      row.totalOD += 1;
    } else if (f.status === 'late') {
      subStat.late += 1;
      row.totalLate += 1;
    } else {
      subStat.absent += 1;
      row.totalAbsent += 1;
    }
    row.subjectStats[f.subject_id] = subStat;
    studentMap.set(scopeKey, row);
  }

  const subjects = Array.from(subjectMap.values()).sort((a, b) =>
    a.subject_code.localeCompare(b.subject_code) || a.subject_name.localeCompare(b.subject_name)
  );

  const rows = Array.from(studentMap.values()).map((r) => {
    const finalizedStats: Record<string, BulkStudentSubjectStat> = {};
    for (const [subId, st] of Object.entries(r.subjectStats)) {
      finalizedStats[subId] = {
        ...st,
        pct: computeAttendancePct(st.present + st.od, st.late, st.conducted, lateCountsAsPresent),
      };
    }
    const overallPct = computeAttendancePct(r.totalPresent + r.totalOD, r.totalLate, r.totalConducted, lateCountsAsPresent);
    return {
      ...r,
      subjectStats: finalizedStats,
      overallPct,
      shortage: r.totalConducted > 0 && overallPct < 75,
    };
  });

  const filtered = onlyShortage ? rows.filter((r) => r.shortage) : rows;
  filtered.sort((a, b) =>
    a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }) ||
    a.student_name.localeCompare(b.student_name) ||
    a.class_label.localeCompare(b.class_label)
  );
  return { subjects, rows: filtered };
}

export function aggregateByStudent(
  facts: RawAttendanceFact[],
  onlyShortage = false,
  lateCountsAsPresent = true
): StudentAttendanceReportRow[] {
  const map = new Map<string, StudentAttendanceReportRow>();
  for (const f of facts) {
    if (f.is_cancelled) continue;
    const scopeKey = attendanceScopeKey(f);
    const existing = map.get(scopeKey) || {
      student_id: f.student_id,
      scope_key: scopeKey,
      class_section_id: f.class_section_id,
      roll_no: f.roll_no || '—',
      permanent_htn: f.permanent_htn || '',
      student_name: f.student_name,
      class_label: `${f.class_name}${f.section_code ? ` (${f.section_code})` : ''}`,
      conducted: 0,
      present: 0,
      late: 0,
      absent: 0,
      od: 0,
      pct: 0,
      shortage: false,
    };
    existing.conducted += 1;
    if (f.status === 'present') existing.present += 1;
    else if (f.status === 'od') existing.od += 1;
    else if (f.status === 'late') existing.late += 1;
    else existing.absent += 1;
    map.set(scopeKey, existing);
  }

  const rows = Array.from(map.values()).map((r) => {
    const pct = computeAttendancePct(r.present + r.od, r.late, r.conducted, lateCountsAsPresent);
    return { ...r, pct, shortage: r.conducted > 0 && pct < 75 };
  });

  const filtered = onlyShortage ? rows.filter((r) => r.shortage) : rows;
  return filtered.sort((a, b) =>
    a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }) ||
    a.student_name.localeCompare(b.student_name) ||
    a.class_label.localeCompare(b.class_label)
  );
}

export function aggregateByClass(
  facts: RawAttendanceFact[],
  lateCountsAsPresent = true
): ClassAttendanceReportRow[] {
  const map = new Map<
    string,
    {
      class_section_id: string;
      class_label: string;
      sessions: Set<string>;
      studentFacts: RawAttendanceFact[];
      present: number;
      late: number;
      absent: number;
      od: number;
    }
  >();

  for (const f of facts) {
    if (f.is_cancelled) continue;
    const cur = map.get(f.class_section_id) || {
      class_section_id: f.class_section_id,
      class_label: `${f.class_name}${f.section_code ? ` (${f.section_code})` : ''}`,
      sessions: new Set<string>(),
      studentFacts: [],
      present: 0,
      late: 0,
      absent: 0,
      od: 0,
    };
    cur.sessions.add(f.session_id);
    cur.studentFacts.push(f);
    if (f.status === 'present') cur.present += 1;
    else if (f.status === 'od') cur.od += 1;
    else if (f.status === 'late') cur.late += 1;
    else cur.absent += 1;
    map.set(f.class_section_id, cur);
  }

  return Array.from(map.values())
    .map((c) => {
      const stuRows = aggregateByStudent(c.studentFacts, false, lateCountsAsPresent);
      const total = c.present + c.late + c.absent + c.od;
      return {
        class_section_id: c.class_section_id,
        class_label: c.class_label,
        student_count: stuRows.length,
        conducted_sessions: c.sessions.size,
        present: c.present,
        late: c.late,
        absent: c.absent,
        od: c.od,
        avg_pct: computeAttendancePct(c.present + c.od, c.late, total, lateCountsAsPresent),
        shortage_students: stuRows.filter((s) => s.shortage).length,
      };
    })
    .sort((a, b) => a.class_label.localeCompare(b.class_label));
}

export function aggregateBySubject(
  facts: RawAttendanceFact[],
  lateCountsAsPresent = true
): SubjectAttendanceReportRow[] {
  const map = new Map<
    string,
    {
      subject_id: string;
      subject_code: string;
      subject_name: string;
      subject_type: string;
      sessions: Set<string>;
      present: number;
      late: number;
      absent: number;
      od: number;
    }
  >();

  for (const f of facts) {
    if (f.is_cancelled) continue;
    const cur = map.get(f.subject_id) || {
      subject_id: f.subject_id,
      subject_code: f.subject_code,
      subject_name: f.subject_name,
      subject_type: f.subject_type || 'theory',
      sessions: new Set<string>(),
      present: 0,
      late: 0,
      absent: 0,
      od: 0,
    };
    cur.sessions.add(f.session_id);
    if (f.status === 'present') cur.present += 1;
    else if (f.status === 'od') cur.od += 1;
    else if (f.status === 'late') cur.late += 1;
    else cur.absent += 1;
    map.set(f.subject_id, cur);
  }

  return Array.from(map.values())
    .map((s) => {
      const total = s.present + s.late + s.absent + s.od;
      return {
        subject_id: s.subject_id,
        subject_code: s.subject_code,
        subject_name: s.subject_name,
        subject_type: s.subject_type,
        conducted_sessions: s.sessions.size,
        present: s.present,
        late: s.late,
        absent: s.absent,
        od: s.od,
        avg_pct: computeAttendancePct(s.present + s.od, s.late, total, lateCountsAsPresent),
      };
    })
    .sort((a, b) => a.subject_code.localeCompare(b.subject_code));
}

export function aggregateByDate(
  facts: RawAttendanceFact[],
  lateCountsAsPresent = true
): DateAttendanceReportRow[] {
  const map = new Map<string, DateAttendanceReportRow>();
  for (const f of facts) {
    if (f.is_cancelled) continue;
    const cur = map.get(f.session_id) || {
      session_id: f.session_id,
      session_date: f.session_date,
      slot_no: f.slot_no,
      class_label: `${f.class_name}${f.section_code ? ` (${f.section_code})` : ''}`,
      subject_label: `${f.subject_code} — ${f.subject_name}`,
      present: 0,
      late: 0,
      absent: 0,
      od: 0,
      total_marked: 0,
      pct: 0,
    };
    cur.total_marked += 1;
    if (f.status === 'present') cur.present += 1;
    else if (f.status === 'od') cur.od += 1;
    else if (f.status === 'late') cur.late += 1;
    else cur.absent += 1;
    map.set(f.session_id, cur);
  }

  return Array.from(map.values())
    .map((r) => ({
      ...r,
      pct: computeAttendancePct(r.present + r.od, r.late, r.total_marked, lateCountsAsPresent),
    }))
    .sort((a, b) => b.session_date.localeCompare(a.session_date) || a.slot_no - b.slot_no);
}

export interface MonthlyAttendanceDay {
  conducted: number;
  present: number;
  late: number;
  absent: number;
  od: number;
}

export interface MonthlyAttendanceRegisterRow {
  student_id: string;
  scope_key: string;
  class_section_id: string;
  roll_no: string;
  permanent_htn: string;
  student_name: string;
  class_label: string;
  days: Record<number, MonthlyAttendanceDay>;
  conducted: number;
  attendanceDays: number;
  present: number;
  late: number;
  absent: number;
  od: number;
  pct: number;
  shortage: boolean;
}

export interface MonthlyAttendanceRegisterResult {
  days: number[];
  dayTotals: Record<number, MonthlyAttendanceDay>;
  rows: MonthlyAttendanceRegisterRow[];
  totals: {
    studentCount: number;
    uniqueSessions: number;
    conducted: number;
    present: number;
    late: number;
    absent: number;
    od: number;
    pct: number;
  };
}

/**
 * Creates a calendar-style register for one month. Each cell contains all
 * attendance marks recorded for that student on that date, so multiple
 * sessions in a day are retained instead of being collapsed into one mark.
 * Missing cells remain blank; they are not silently converted into absences.
 */
export function buildMonthlyAttendanceRegister(
  facts: RawAttendanceFact[],
  year: number,
  month: number,
  lateCountsAsPresent = true
): MonthlyAttendanceRegisterResult {
  const safeMonth = Math.min(12, Math.max(1, month));
  const daysInMonth = new Date(year, safeMonth, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, index) => index + 1);
  const students = new Map<string, MonthlyAttendanceRegisterRow>();
  const dayTotals: Record<number, MonthlyAttendanceDay> = {};
  const sessions = new Set<string>();

  const emptyDay = (): MonthlyAttendanceDay => ({
    conducted: 0,
    present: 0,
    late: 0,
    absent: 0,
    od: 0,
  });

  for (const day of days) dayTotals[day] = emptyDay();

  const addMark = (target: MonthlyAttendanceDay, status: RawAttendanceFact['status']) => {
    target.conducted += 1;
    if (status === 'present') target.present += 1;
    else if (status === 'late') target.late += 1;
    else if (status === 'od') target.od += 1;
    else target.absent += 1;
  };

  for (const fact of facts) {
    if (fact.is_cancelled) continue;
    const date = new Date(`${fact.session_date}T00:00:00`);
    if (date.getFullYear() !== year || date.getMonth() + 1 !== safeMonth) continue;

    const day = date.getDate();
    sessions.add(fact.session_id);
    const scopeKey = attendanceScopeKey(fact);
    let row = students.get(scopeKey);
    if (!row) {
      row = {
        student_id: fact.student_id,
        scope_key: scopeKey,
        class_section_id: fact.class_section_id,
        roll_no: fact.roll_no || '—',
        permanent_htn: fact.permanent_htn || '',
        student_name: fact.student_name,
        class_label: `${fact.class_name}${fact.section_code ? ` (${fact.section_code})` : ''}`,
        days: {},
        conducted: 0,
        attendanceDays: 0,
        present: 0,
        late: 0,
        absent: 0,
        od: 0,
        pct: 0,
        shortage: false,
      };
      students.set(scopeKey, row);
    }

    const cell = row.days[day] || emptyDay();
    addMark(cell, fact.status);
    row.days[day] = cell;
    addMark(dayTotals[day], fact.status);
    row.conducted += 1;
    if (fact.status === 'present') row.present += 1;
    else if (fact.status === 'late') row.late += 1;
    else if (fact.status === 'od') row.od += 1;
    else row.absent += 1;
  }

  const rows = Array.from(students.values()).map((row) => {
    const attendanceDays = Object.values(row.days).filter((cell) => cell.present + cell.late + cell.od > 0).length;
    const pct = computeAttendancePct(row.present + row.od, row.late, row.conducted, lateCountsAsPresent);
    return { ...row, attendanceDays, pct, shortage: row.conducted > 0 && pct < 75 };
  }).sort((a, b) =>
    a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }) ||
    a.student_name.localeCompare(b.student_name) ||
    a.class_label.localeCompare(b.class_label)
  );

  const totals = rows.reduce(
    (sum, row) => ({
      studentCount: sum.studentCount + 1,
      uniqueSessions: sum.uniqueSessions,
      conducted: sum.conducted + row.conducted,
      present: sum.present + row.present,
      late: sum.late + row.late,
      absent: sum.absent + row.absent,
      od: sum.od + row.od,
      pct: 0,
    }),
    { studentCount: 0, uniqueSessions: sessions.size, conducted: 0, present: 0, late: 0, absent: 0, od: 0, pct: 0 }
  );
  totals.pct = computeAttendancePct(totals.present + totals.od, totals.late, totals.conducted, lateCountsAsPresent);

  return { days, dayTotals, rows, totals };
}

export async function exportAttendanceWorkbookXlsx(params: {
  fileName: string;
  collegeName: string;
  reportTitle: string;
  filterSummary: string;
  overallSummary?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): Promise<void> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = params.collegeName || 'College ERP';
  wb.created = new Date();

  const ws = wb.addWorksheet('Attendance Report', {
    views: [{ state: 'frozen', ySplit: params.overallSummary ? 5 : 4 }],
  });

  const colCount = Math.max(params.headers.length, 1);

  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `${params.collegeName || 'College ERP'} — ${params.reportTitle}`;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(1).height = 24;

  ws.mergeCells(2, 1, 2, colCount);
  const metaCell = ws.getCell(2, 1);
  metaCell.value = `Filters: ${params.filterSummary} · Generated: ${new Date().toLocaleString()}`;
  metaCell.font = { size: 10, color: { argb: 'FF475569' } };
  ws.getRow(2).height = 18;

  if (params.overallSummary) {
    ws.mergeCells(3, 1, 3, colCount);
    const overallCell = ws.getCell(3, 1);
    overallCell.value = params.overallSummary;
    overallCell.font = { bold: true, size: 10.5, color: { argb: 'FF1E3A8A' } };
    ws.getRow(3).height = 19;
  }

  ws.addRow([]);

  const headerRow = ws.addRow(params.headers);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  for (const r of params.rows) {
    const row = ws.addRow(r);
    row.eachCell((cell) => {
      cell.font = { size: 10.5 };
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
    });
  }

  for (let i = 0; i < params.headers.length; i++) {
    const headerLen = String(params.headers[i] || '').length;
    const maxDataLen = params.rows.reduce((acc, row) => Math.max(acc, String(row[i] ?? '').length), 0);
    ws.getColumn(i + 1).width = Math.min(Math.max(headerLen, maxDataLen) + 4, 38);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.fileName.endsWith('.xlsx') ? params.fileName : `${params.fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
