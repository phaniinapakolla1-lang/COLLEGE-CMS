import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, Filter, Printer, RefreshCw, Table2, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { fetchCachedErpBranding } from '../../lib/dbCache';
import {
  aggregateByClass,
  aggregateByDate,
  aggregateByStudent,
  aggregateBySubject,
  attendanceScopeKey,
  buildMonthlyAttendanceRegister,
  MonthlyAttendanceDay,
  AttendanceReportFilters,
  buildBulkStudentMatrix,
  computeOverallAttendanceSummary,
  exportAttendanceWorkbookXlsx,
  filterAttendanceFacts,
  RawAttendanceFact,
} from '../../lib/attendanceReportUtils';
import { ToastMessage, ToastPopup } from '../../components/ToastPopup';

type ReportTab = 'bulk_matrix' | 'student' | 'class' | 'subject' | 'date' | 'monthly';
type PrintMode = 'complete_register' | 'bulk_individual_slips' | 'monthly_register' | 'daily_register';

const MONTH_LABELS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const formatMonthlyDay = (cell?: MonthlyAttendanceDay): string => {
  if (!cell || cell.conducted === 0) return '—';
  if (cell.conducted === 1) {
    if (cell.od) return 'OD';
    if (cell.present) return 'P';
    if (cell.late) return 'L';
    return 'A';
  }
  return [cell.present ? `${cell.present}P` : '', cell.late ? `${cell.late}L` : '', cell.absent ? `${cell.absent}A` : '', cell.od ? `${cell.od}OD` : ''].filter(Boolean).join(' ');
};

const formatMonthDayHeading = (year: number, month: number, day: number): string => {
  const date = new Date(year, month - 1, day);
  return `${day} ${date.toLocaleDateString(undefined, { weekday: 'short' })}`;
};

const DEMO_FACTS: RawAttendanceFact[] = [
  {
    session_id: 'demo-s1',
    session_date: '2026-12-01',
    slot_no: 1,
    is_cancelled: false,
    department_id: 'dept-cs',
    department_code: 'MCA',
    department_name: 'Computer Applications',
    class_section_id: 'cs-1',
    class_name: 'MCA Year 1',
    section_code: 'A',
    subject_id: 'sub-1',
    subject_code: 'CS501',
    subject_name: 'Database Management Systems',
    subject_type: 'theory',
    student_id: 'stu-1',
    student_name: 'Aarav Sharma',
    roll_no: '2026-001',
    permanent_htn: '26MCA001',
    status: 'present',
  },
  {
    session_id: 'demo-s2',
    session_date: '2026-12-02',
    slot_no: 2,
    is_cancelled: false,
    department_id: 'dept-cs',
    department_code: 'MCA',
    department_name: 'Computer Applications',
    class_section_id: 'cs-1',
    class_name: 'MCA Year 1',
    section_code: 'A',
    subject_id: 'sub-1',
    subject_code: 'CS501',
    subject_name: 'Database Management Systems',
    subject_type: 'theory',
    student_id: 'stu-1',
    student_name: 'Aarav Sharma',
    roll_no: '2026-001',
    permanent_htn: '26MCA001',
    status: 'absent',
  },
  {
    session_id: 'demo-s3',
    session_date: '2026-12-02',
    slot_no: 3,
    is_cancelled: false,
    department_id: 'dept-cs',
    department_code: 'MCA',
    department_name: 'Computer Applications',
    class_section_id: 'cs-1',
    class_name: 'MCA Year 1',
    section_code: 'A',
    subject_id: 'sub-2',
    subject_code: 'CS502',
    subject_name: 'Cloud Architecture',
    subject_type: 'theory',
    student_id: 'stu-1',
    student_name: 'Aarav Sharma',
    roll_no: '2026-001',
    permanent_htn: '26MCA001',
    status: 'present',
  },
];

export const AttendanceReportsPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [tab, setTab] = useState<ReportTab>('bulk_matrix');
  const [eligibilityBand, setEligibilityBand] = useState<'all' | 'eligible' | 'condonation' | 'detained'>('all');
  const [printMode, setPrintMode] = useState<PrintMode>('complete_register');
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [loading, setLoading] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [collegeName, setCollegeName] = useState('College ERP');
  const [facts, setFacts] = useState<RawAttendanceFact[]>(demo ? DEMO_FACTS : []);
  const [lateCountsAsPresent, setLateCountsAsPresent] = useState(true);
  const [filters, setFilters] = useState<AttendanceReportFilters>({
    departmentId: 'all',
    classSectionId: 'all',
    subjectId: 'all',
    studentQuery: '',
    fromDate: '',
    toDate: '',
    onlyShortage: false,
  });

  const loadData = async () => {
    if (demo) return;
    setLoading(true);
    try {
      const [brand, sessRes, recRes, profRes, spRes, settingsRes] = await Promise.all([
        fetchCachedErpBranding(),
        fetchAllRows((from, to) =>
          supabase
            .from('attendance_sessions')
            .select('id, session_date, slot_number, status, teaching_assignments(id, class_section_id, subject_id, class_sections(name, section_code, college_codes(code, numeric_code), programs(departments(id, code, name))), subjects(code, name, subject_type))')
            .order('session_date', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to),
          1000,
          100
        ),
        fetchAllRows((from, to) =>
          supabase
            .from('attendance_records')
            .select('session_id, student_id, status')
            .order('id', { ascending: true })
            .range(from, to),
          1000,
          100
        ),
        fetchAllRows((from, to) =>
          supabase
            .from('profiles')
            .select('id, full_name')
            .eq('role', 'student')
            .eq('status', 'approved')
            .range(from, to)
        ),
        fetchAllRows((from, to) =>
          supabase
            .from('student_profiles')
            .select('user_id, roll_no, permanent_htn, academic_status')
            .range(from, to)
        ),
        supabase.from('erp_settings').select('late_counts_as_present').eq('id', 1).maybeSingle(),
      ]);

      if (brand?.college_name) setCollegeName(brand.college_name);
      if (sessRes.error) throw sessRes.error;
      if (recRes.error) throw recRes.error;
      if (profRes.error) throw profRes.error;
      if (spRes.error) throw spRes.error;
      if (settingsRes.error) throw settingsRes.error;
      setLateCountsAsPresent(settingsRes.data?.late_counts_as_present ?? true);

      const sessMap = new Map<string, any>();
      for (const s of sessRes.data || []) {
        sessMap.set((s as any).id, s);
      }
      const nameMap = Object.fromEntries((profRes.data || []).map((p: any) => [p.id, p.full_name]));
      const spMap = Object.fromEntries((spRes.data || []).map((sp: any) => [sp.user_id, sp]));

      const assembled: RawAttendanceFact[] = [];
      for (const rec of (recRes.data || []) as any[]) {
        const s = sessMap.get(rec.session_id);
        if (!s || s.status === 'cancelled') continue;
        const ta = s.teaching_assignments;
        if (!ta) continue;
        const dept = ta.class_sections?.programs?.departments;
        assembled.push({
          session_id: s.id,
          session_date: s.session_date,
          slot_no: Number(s.slot_number || 1),
          is_cancelled: s.status === 'cancelled',
          department_id: dept?.id || 'unknown',
          department_code: dept?.code || '',
          department_name: dept?.name || 'General',
          class_section_id: ta.class_section_id || 'unknown',
          class_name: `${ta.class_sections?.college_codes?.code ? `[${ta.class_sections.college_codes.code}] ` : ''}${ta.class_sections?.name || 'Class'}`,
          section_code: ta.class_sections?.section_code || '',
          subject_id: ta.subject_id || 'unknown',
          subject_code: ta.subjects?.code || 'SUB',
          subject_name: ta.subjects?.name || 'Subject',
          subject_type: ta.subjects?.subject_type || 'theory',
          student_id: rec.student_id,
          student_name: `${nameMap[rec.student_id] || 'Student'}${spMap[rec.student_id]?.academic_status === 'discontinued' ? ' (TC)' : ''}`,
          roll_no: spMap[rec.student_id]?.roll_no || '—',
          permanent_htn: spMap[rec.student_id]?.permanent_htn || '',
          status: rec.status === 'od' ? 'od' : rec.status === 'present' ? 'present' : rec.status === 'late' ? 'late' : 'absent',
        });
      }
      setFacts(assembled);
    } catch (err: any) {
      setToast({ type: 'error', text: `Failed to load attendance data: ${err?.message || 'Unknown error'}` });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [demo]);

  const departmentOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of facts) {
      if (f.department_id && f.department_id !== 'unknown') {
        m.set(f.department_id, f.department_code ? `${f.department_code} — ${f.department_name || ''}` : f.department_name || 'Department');
      }
    }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [facts]);

  const classOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of facts) {
      if (filters.departmentId && filters.departmentId !== 'all' && (f.department_id || 'unknown') !== filters.departmentId) continue;
      m.set(f.class_section_id, `${f.class_name}${f.section_code ? ` (${f.section_code})` : ''}`);
    }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [facts, filters.departmentId]);

  const subjectOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of facts) {
      if (filters.departmentId && filters.departmentId !== 'all' && (f.department_id || 'unknown') !== filters.departmentId) continue;
      if (filters.classSectionId !== 'all' && f.class_section_id !== filters.classSectionId) continue;
      m.set(f.subject_id, `${f.subject_code} — ${f.subject_name}`);
    }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [facts, filters.departmentId, filters.classSectionId]);

  useEffect(() => {
    if (filters.classSectionId !== 'all' && !classOptions.some(([id]) => id === filters.classSectionId)) {
      setFilters((f) => ({ ...f, classSectionId: 'all', subjectId: 'all' }));
    }
  }, [classOptions, filters.classSectionId]);

  useEffect(() => {
    if (filters.subjectId !== 'all' && !subjectOptions.some(([id]) => id === filters.subjectId)) {
      setFilters((f) => ({ ...f, subjectId: 'all' }));
    }
  }, [subjectOptions, filters.subjectId]);

  const dateRangeInvalid = Boolean(filters.fromDate && filters.toDate && filters.fromDate > filters.toDate);

  const baseFilteredFacts = useMemo(
    () => (dateRangeInvalid ? [] : filterAttendanceFacts(facts, filters)),
    [facts, filters, dateRangeInvalid]
  );

  const eligibilityBands = useMemo(() => {
    const allStuds = aggregateByStudent(baseFilteredFacts, false, lateCountsAsPresent);
    const eligibleIds = new Set<string>();
    const condonationIds = new Set<string>();
    const detainedIds = new Set<string>();
    for (const s of allStuds) {
      if (s.pct >= 75) eligibleIds.add(s.scope_key);
      else if (s.pct >= 65) condonationIds.add(s.scope_key);
      else detainedIds.add(s.scope_key);
    }
    return {
      total: allStuds.length,
      eligibleIds,
      condonationIds,
      detainedIds,
    };
  }, [baseFilteredFacts, lateCountsAsPresent]);

  const filteredFacts = useMemo(() => {
    let scoped = baseFilteredFacts;
    if (filters.onlyShortage) {
      const shortageIds = new Set(
        aggregateByStudent(scoped, true, lateCountsAsPresent).map((r) => r.scope_key)
      );
      scoped = scoped.filter((f) => shortageIds.has(attendanceScopeKey(f)));
    }
    if (eligibilityBand === 'eligible') {
      scoped = scoped.filter((f) => eligibilityBands.eligibleIds.has(attendanceScopeKey(f)));
    } else if (eligibilityBand === 'condonation') {
      scoped = scoped.filter((f) => eligibilityBands.condonationIds.has(attendanceScopeKey(f)));
    } else if (eligibilityBand === 'detained') {
      scoped = scoped.filter((f) => eligibilityBands.detainedIds.has(attendanceScopeKey(f)));
    }
    return scoped;
  }, [baseFilteredFacts, filters.onlyShortage, eligibilityBand, eligibilityBands, lateCountsAsPresent]);

  const bulkMatrix = useMemo(() => buildBulkStudentMatrix(filteredFacts, filters.onlyShortage, lateCountsAsPresent), [filteredFacts, filters.onlyShortage, lateCountsAsPresent]);
  const studentRows = useMemo(() => aggregateByStudent(filteredFacts, filters.onlyShortage, lateCountsAsPresent), [filteredFacts, filters.onlyShortage, lateCountsAsPresent]);
  const classRows = useMemo(() => aggregateByClass(filteredFacts, lateCountsAsPresent), [filteredFacts, lateCountsAsPresent]);
  const subjectRows = useMemo(() => aggregateBySubject(filteredFacts, lateCountsAsPresent), [filteredFacts, lateCountsAsPresent]);
  const dateRows = useMemo(() => aggregateByDate(filteredFacts, lateCountsAsPresent), [filteredFacts, lateCountsAsPresent]);
  const overall = useMemo(() => computeOverallAttendanceSummary(filteredFacts, lateCountsAsPresent), [filteredFacts, lateCountsAsPresent]);

  const monthStart = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
  const monthEnd = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${new Date(selectedYear, selectedMonth, 0).getDate()}`;
  const monthlyFilteredFacts = useMemo(
    () => filterAttendanceFacts(facts, { ...filters, fromDate: monthStart, toDate: monthEnd }),
    [facts, filters.departmentId, filters.classSectionId, filters.subjectId, filters.studentQuery, monthStart, monthEnd]
  );
  const monthlyBaseRegister = useMemo(
    () => buildMonthlyAttendanceRegister(monthlyFilteredFacts, selectedYear, selectedMonth, lateCountsAsPresent),
    [monthlyFilteredFacts, selectedYear, selectedMonth, lateCountsAsPresent]
  );
  const monthlyFactsForDisplay = useMemo(() => {
    if (!filters.onlyShortage && eligibilityBand === 'all') return monthlyFilteredFacts;
    const includedIds = new Set(monthlyBaseRegister.rows.filter((row) => {
      if (filters.onlyShortage && !row.shortage) return false;
      if (eligibilityBand === 'eligible') return row.pct >= 75;
      if (eligibilityBand === 'condonation') return row.pct >= 65 && row.pct < 75;
      if (eligibilityBand === 'detained') return row.pct < 65;
      return true;
    }).map((row) => row.scope_key));
    return monthlyFilteredFacts.filter((fact) => includedIds.has(attendanceScopeKey(fact)));
  }, [monthlyFilteredFacts, monthlyBaseRegister, filters.onlyShortage, eligibilityBand]);
  const monthlyRegister = useMemo(
    () => buildMonthlyAttendanceRegister(monthlyFactsForDisplay, selectedYear, selectedMonth, lateCountsAsPresent),
    [monthlyFactsForDisplay, selectedYear, selectedMonth, lateCountsAsPresent]
  );
  const monthlyAttendanceDaysTotal = useMemo(
    () => monthlyRegister.rows.reduce((sum, row) => sum + row.attendanceDays, 0),
    [monthlyRegister.rows]
  );
  const monthlyEligibilityCounts = useMemo(() => ({
    total: monthlyBaseRegister.rows.length,
    eligible: monthlyBaseRegister.rows.filter((row) => row.pct >= 75).length,
    condonation: monthlyBaseRegister.rows.filter((row) => row.pct >= 65 && row.pct < 75).length,
    detained: monthlyBaseRegister.rows.filter((row) => row.pct < 65).length,
  }), [monthlyBaseRegister.rows]);
  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    for (const fact of facts) {
      const year = Number(fact.session_date.slice(0, 4));
      if (Number.isInteger(year) && year > 1900) years.add(year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [facts]);
  const monthlyFilterSummary = [
    filters.departmentId && filters.departmentId !== 'all'
      ? `Dept: ${departmentOptions.find(([id]) => id === filters.departmentId)?.[1] || ''}`
      : 'All Departments',
    filters.classSectionId !== 'all' ? `Class: ${classOptions.find(([id]) => id === filters.classSectionId)?.[1] || ''}` : 'All Classes',
    filters.subjectId !== 'all' ? `Subject: ${subjectOptions.find(([id]) => id === filters.subjectId)?.[1] || ''}` : 'All Subjects',
    filters.studentQuery.trim() ? `Search: "${filters.studentQuery.trim()}"` : '',
    `Month: ${MONTH_LABELS[selectedMonth - 1]} ${selectedYear}`,
    filters.onlyShortage ? 'Monthly shortage (<75%) only' : '',
    lateCountsAsPresent ? 'Late counts toward %' : 'Late excluded from %',
  ].filter(Boolean).join(' · ');

  const subjectAvgMap = useMemo(
    () => Object.fromEntries(subjectRows.map((s) => [s.subject_id, s.avg_pct])),
    [subjectRows]
  );

  const filterSummary = [
    filters.departmentId && filters.departmentId !== 'all'
      ? `Dept: ${departmentOptions.find(([id]) => id === filters.departmentId)?.[1] || ''}`
      : 'All Departments',
    filters.classSectionId !== 'all' ? `Class: ${classOptions.find(([id]) => id === filters.classSectionId)?.[1] || ''}` : 'All Classes',
    filters.subjectId !== 'all' ? `Subject: ${subjectOptions.find(([id]) => id === filters.subjectId)?.[1] || ''}` : 'All Subjects',
    filters.studentQuery.trim() ? `Search: "${filters.studentQuery.trim()}"` : '',
    filters.fromDate || filters.toDate ? `Dates: ${filters.fromDate || 'Start'} to ${filters.toDate || 'Today'}` : 'All Dates',
    filters.onlyShortage ? 'Shortage (<75%) Only' : '',
    lateCountsAsPresent ? 'Late counts toward %' : 'Late excluded from %',
  ]
    .filter(Boolean)
    .join(' · ');

  const overallSummaryLine = `Overall Attendance: ${overall.overallPct}% (${overall.totalPresent + overall.totalOD + (lateCountsAsPresent ? overall.totalLate : 0)}/${overall.totalMarks} attendance marks · Present: ${overall.totalPresent}, OD: ${overall.totalOD}, Late: ${overall.totalLate}, Absent: ${overall.totalAbsent} · Late counts as present: ${lateCountsAsPresent ? 'Yes' : 'No'} · Students: ${overall.uniqueStudents}, Sessions: ${overall.uniqueSessions}, Shortage <75%: ${overall.shortageStudents})`;

  const triggerPrint = (mode: PrintMode) => {
    setPrintMode(mode);
    setTimeout(() => window.print(), 60);
  };

  const applyDailyDate = (offsetDays = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    setTab('date');
    setFilters((current) => ({ ...current, fromDate: dateKey, toDate: dateKey }));
  };

  const getCurrentExportPayload = (): { title: string; fileStem: string; headers: string[]; rows: Array<Array<string | number>> } => {
    if (tab === 'monthly') {
      const headers = [
        'Roll No', 'Permanent HTN', 'Student Name', 'Class / Section',
        ...monthlyRegister.days.map((day) => formatMonthDayHeading(selectedYear, selectedMonth, day)),
        'Days Present', 'Sessions', 'Present', 'Late', 'Absent', 'OD', 'Attendance %',
      ];
      const rows = monthlyRegister.rows.map((row) => [
        row.roll_no, row.permanent_htn || '—', row.student_name, row.class_label,
        ...monthlyRegister.days.map((day) => formatMonthlyDay(row.days[day])),
        row.attendanceDays, row.conducted, row.present, row.late, row.absent, row.od, `${row.pct}%`,
      ]);
      rows.push([
        'OVERALL', '—', `${monthlyRegister.totals.studentCount} Students`, 'Selected filters',
        ...monthlyRegister.days.map((day) => formatMonthlyDay(monthlyRegister.dayTotals[day])),
        monthlyAttendanceDaysTotal, monthlyRegister.totals.conducted, monthlyRegister.totals.present, monthlyRegister.totals.late,
        monthlyRegister.totals.absent, monthlyRegister.totals.od, `${monthlyRegister.totals.pct}%`,
      ]);
      return { title: `${MONTH_LABELS[selectedMonth - 1]} ${selectedYear} Monthly Attendance Register`, fileStem: `attendance-register-${selectedYear}-${String(selectedMonth).padStart(2, '0')}`, headers, rows };
    }
    if (tab === 'bulk_matrix') {
      return {
        title: 'Bulk Student-Wise Subject & Overall Attendance Matrix',
        fileStem: 'attendance-bulk-student-matrix',
        headers: [
          'Roll No',
          'Permanent HTN',
          'Student Name',
          'Class / Section',
          ...bulkMatrix.subjects.map((s) => `${s.subject_code} (%)`),
          'Total Marks',
          'P / L / A / OD',
          'Overall %',
          'Status',
        ],
        rows: [
          ...bulkMatrix.rows.map((r) => [
            r.roll_no,
            r.permanent_htn || '—',
            r.student_name,
            r.class_label,
            ...bulkMatrix.subjects.map((s) => {
              const st = r.subjectStats[s.subject_id];
              return st ? `${st.pct}% (${st.present + st.od + (lateCountsAsPresent ? st.late : 0)}/${st.conducted})` : '—';
            }),
            r.totalConducted,
            `${r.totalPresent}/${r.totalLate}/${r.totalAbsent}/${r.totalOD}`,
            `${r.overallPct}%`,
            r.shortage ? 'SHORTAGE (<75%)' : 'OK',
          ]),
          [
            'OVERALL',
            '—',
            `${overall.uniqueStudents} Students`,
            'All Filtered',
            ...bulkMatrix.subjects.map((s) => `${subjectAvgMap[s.subject_id] ?? 0}%`),
            overall.totalMarks,
            `${overall.totalPresent}/${overall.totalLate}/${overall.totalAbsent}/${overall.totalOD}`,
            `${overall.overallPct}%`,
            overall.overallPct >= 75 ? 'OK' : 'SHORTAGE (<75%)',
          ],
        ],
      };
    }
    if (tab === 'student') {
      return {
        title: 'Student-Wise Attendance Report',
        fileStem: 'attendance-by-student',
        headers: ['Roll No', 'Permanent HTN', 'Student Name', 'Class / Section', 'Conducted', 'Present', 'Late', 'Absent', 'OD', 'Attendance %', 'Status'],
        rows: [
          ...studentRows.map((r) => [
            r.roll_no,
            r.permanent_htn || '—',
            r.student_name,
            r.class_label,
            r.conducted,
            r.present,
            r.late,
            r.absent,
            r.od,
            `${r.pct}%`,
            r.shortage ? 'SHORTAGE (<75%)' : 'OK',
          ]),
          ['OVERALL', '—', `${overall.uniqueStudents} Students`, 'All Filtered', overall.totalMarks, overall.totalPresent, overall.totalLate, overall.totalAbsent, overall.totalOD, `${overall.overallPct}%`, overall.overallPct >= 75 ? 'OK' : 'SHORTAGE (<75%)'],
        ],
      };
    }
    if (tab === 'class') {
      return {
        title: 'Class-Wise Attendance Summary',
        fileStem: 'attendance-by-class',
        headers: ['Class / Section', 'Students', 'Conducted Sessions', 'Present Marks', 'Late Marks', 'Absent Marks', 'OD Marks', 'Average %', 'Students <75%'],
        rows: [
          ...classRows.map((r) => [
            r.class_label,
            r.student_count,
            r.conducted_sessions,
            r.present,
            r.late,
            r.absent,
            r.od,
            `${r.avg_pct}%`,
            r.shortage_students,
          ]),
          ['OVERALL TOTAL', overall.uniqueStudents, overall.uniqueSessions, overall.totalPresent, overall.totalLate, overall.totalAbsent, overall.totalOD, `${overall.overallPct}%`, overall.shortageStudents],
        ],
      };
    }
    if (tab === 'subject') {
      return {
        title: 'Subject-Wise Attendance Summary',
        fileStem: 'attendance-by-subject',
        headers: ['Subject Code', 'Subject Name', 'Type', 'Conducted Sessions', 'Present Marks', 'Late Marks', 'Absent Marks', 'OD Marks', 'Average %'],
        rows: [
          ...subjectRows.map((r) => [
            r.subject_code,
            r.subject_name,
            r.subject_type.toUpperCase(),
            r.conducted_sessions,
            r.present,
            r.late,
            r.absent,
            r.od,
            `${r.avg_pct}%`,
          ]),
          ['OVERALL', `${subjectRows.length} Subjects`, 'ALL', overall.uniqueSessions, overall.totalPresent, overall.totalLate, overall.totalAbsent, overall.totalOD, `${overall.overallPct}%`],
        ],
      };
    }
    return {
      title: 'Date-Wise Session Attendance Register',
      fileStem: 'attendance-by-date',
      headers: ['Date', 'Slot', 'Class / Section', 'Subject', 'Present', 'Late', 'Absent', 'OD', 'Total Marked', 'Attendance %'],
      rows: [
        ...dateRows.map((r) => [
          r.session_date,
          `Slot ${r.slot_no}`,
          r.class_label,
          r.subject_label,
          r.present,
          r.late,
          r.absent,
          r.od,
          r.total_marked,
          `${r.pct}%`,
        ]),
        ['OVERALL', `${overall.uniqueSessions} Sessions`, 'All Filtered', 'All Subjects', overall.totalPresent, overall.totalLate, overall.totalAbsent, overall.totalOD, overall.totalMarks, `${overall.overallPct}%`],
      ],
    };
  };

  const handleExportXlsx = async () => {
    const payload = getCurrentExportPayload();
    if ((tab === 'monthly' ? monthlyRegister.rows.length : filteredFacts.length) === 0) {
      setToast({ type: 'error', text: 'No attendance rows to export for the current filters.' });
      return;
    }
    setExportingXlsx(true);
    try {
      await exportAttendanceWorkbookXlsx({
        fileName: `${payload.fileStem}.xlsx`,
        collegeName,
        reportTitle: payload.title,
        filterSummary: tab === 'monthly' ? monthlyFilterSummary : filterSummary,
        overallSummary: tab === 'monthly'
          ? `Monthly Attendance: ${monthlyRegister.totals.pct}% · ${monthlyRegister.totals.present} Present · ${monthlyRegister.totals.late} Late · ${monthlyRegister.totals.absent} Absent · ${monthlyRegister.totals.od} OD · ${monthlyRegister.totals.studentCount} Students`
          : overallSummaryLine,
        headers: payload.headers,
        rows: payload.rows,
      });
      setToast({ type: 'success', text: `Exported ${payload.fileStem}.xlsx (${payload.rows.length - 1} rows + overall total).` });
    } catch (err: any) {
      setToast({ type: 'error', text: `Excel export failed: ${err?.message || 'Unknown error'}` });
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleExportCsv = () => {
    const payload = getCurrentExportPayload();
    if ((tab === 'monthly' ? monthlyRegister.rows.length : filteredFacts.length) === 0) {
      setToast({ type: 'error', text: 'No attendance rows to export for the current filters.' });
      return;
    }
    exportToCsv(`${payload.fileStem}.csv`, payload.headers, payload.rows);
    setToast({ type: 'success', text: `Exported ${payload.fileStem}.csv (${payload.rows.length - 1} rows + overall total).` });
  };

  return (
    <div className="erp-content attendance-reports-page">
      <ToastPopup toast={toast} onClose={() => setToast(null)} />
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Attendance Reports &amp; Bulk Print</h1>
          <p className="page-sub">View daily attendance or a month-wise student register with day-by-day marks, attendance days and percentages. Print A4 registers or export the current view to Excel and CSV.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExportXlsx} disabled={exportingXlsx}>
            <FileSpreadsheet size={14} /> {exportingXlsx ? 'Preparing .xlsx...' : 'Export Excel (.xlsx)'}
          </button>
          <button type="button" className="btn" onClick={handleExportCsv}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className="btn" onClick={() => triggerPrint('complete_register')}>
            <Printer size={14} /> Print A4 (Bulk Register)
          </button>
          <button type="button" className="btn btn-primary" onClick={() => triggerPrint('bulk_individual_slips')}>
            <Printer size={14} /> Print Bulk Student Slips ({bulkMatrix.rows.length})
          </button>
          {(tab === 'date' || tab === 'student') && (
            <button type="button" className="btn btn-primary" onClick={() => triggerPrint('daily_register')} disabled={filteredFacts.length === 0}>
              <Printer size={14} /> Print Daily / Date-Range Register
            </button>
          )}
          {tab === 'monthly' && (
            <button type="button" className="btn btn-primary" onClick={() => triggerPrint('monthly_register')} disabled={monthlyRegister.rows.length === 0}>
              <Printer size={14} /> Print Monthly Register (A4 Landscape)
            </button>
          )}
        </div>
      </div>

      {/* On-Screen KPI Grid */}
      <div className="kpi-grid no-print attendance-report-kpis" style={{ marginBottom: 16 }}>
        <div className="kpi-card">
          <div className="kpi-label">Overall Attendance %</div>
          <div className="kpi-value" style={{ color: (tab === 'monthly' ? monthlyRegister.totals.pct : overall.overallPct) >= 75 ? 'var(--success)' : 'var(--danger)' }}>
            {tab === 'monthly' ? `${monthlyRegister.totals.pct}%` : overall.totalMarks > 0 ? `${overall.overallPct}%` : '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {tab === 'monthly'
              ? `${monthlyRegister.totals.present} P · ${monthlyRegister.totals.late} L · ${monthlyRegister.totals.absent} A · ${monthlyRegister.totals.od} OD (${monthlyRegister.totals.conducted} marks)`
              : `${overall.totalPresent} P · ${overall.totalLate} L · ${overall.totalAbsent} A · ${overall.totalOD} OD (${overall.totalMarks} marks)`}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Students Tracked</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>{tab === 'monthly' ? monthlyRegister.totals.studentCount : overall.uniqueStudents}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tab === 'monthly' ? 'With attendance entries in selected month' : 'Within active filters'}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Conducted Sessions</div>
          <div className="kpi-value">{tab === 'monthly' ? monthlyRegister.totals.uniqueSessions : overall.uniqueSessions}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Cancelled sessions excluded</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Attendance Shortage (&lt;75%)</div>
          <div className="kpi-value" style={{ color: (tab === 'monthly' ? monthlyRegister.rows.filter((row) => row.shortage).length : overall.shortageStudents) > 0 ? 'var(--danger)' : 'var(--success)' }}>{tab === 'monthly' ? monthlyRegister.rows.filter((row) => row.shortage).length : overall.shortageStudents}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{(tab === 'monthly' ? monthlyRegister.rows.filter((row) => row.shortage).length : overall.shortageStudents) > 0 ? 'Needs review / counselling' : 'All students ≥ 75%'}</div>
        </div>
      </div>

      {/* Filters Card */}
      <div className="card no-print attendance-report-filters" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
            <Filter size={15} /> Report Filters
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tab === 'monthly' ? monthlyFilterSummary : filterSummary}</span>
        </div>
        {tab !== 'monthly' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => applyDailyDate(0)}>Today&apos;s Attendance</button>
          <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => applyDailyDate(-1)}>Yesterday&apos;s Attendance</button>
          <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setFilters((current) => ({ ...current, fromDate: '', toDate: '' }))}>Clear Date Range</button>
        </div>
        )}
        {/* OU 3-Band Attendance Eligibility Strip: >=75% Eligible | 65%-74.9% Condonation | <65% Detained */}
      <div
        className="card no-print"
        style={{
          marginBottom: 14,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
          Attendance Eligibility Bands (OU Standard):
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${eligibilityBand === 'all' ? 'btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={() => setEligibilityBand('all')}
          >
            All Students ({tab === 'monthly' ? monthlyEligibilityCounts.total : eligibilityBands.total})
          </button>
          <button
            type="button"
            className={`btn ${eligibilityBand === 'eligible' ? 'btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 12, borderColor: 'rgba(16, 185, 129, 0.5)' }}
            onClick={() => setEligibilityBand('eligible')}
          >
            ≥ 75% Eligible ({tab === 'monthly' ? monthlyEligibilityCounts.eligible : eligibilityBands.eligibleIds.size})
          </button>
          <button
            type="button"
            className={`btn ${eligibilityBand === 'condonation' ? 'btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 12, borderColor: 'rgba(245, 158, 11, 0.6)' }}
            onClick={() => setEligibilityBand('condonation')}
          >
            65% – 74.9% Condonation Band ({tab === 'monthly' ? monthlyEligibilityCounts.condonation : eligibilityBands.condonationIds.size})
          </button>
          <button
            type="button"
            className={`btn ${eligibilityBand === 'detained' ? 'btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 12, borderColor: 'rgba(239, 68, 68, 0.6)' }}
            onClick={() => setEligibilityBand('detained')}
          >
            &lt; 65% Below Limit / Detained ({tab === 'monthly' ? monthlyEligibilityCounts.detained : eligibilityBands.detainedIds.size})
          </button>
        </div>
      </div>

      {dateRangeInvalid && tab !== 'monthly' && (
          <div className="badge badge-danger" style={{ marginBottom: 10, padding: '6px 10px', display: 'inline-block' }}>
            From Date cannot be later than To Date. Adjust the date range to view attendance records.
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10, alignItems: 'end' }}>
          {tab === 'monthly' && (
            <>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Month</label>
                <select value={selectedMonth} onChange={(e) => setSelectedMonth(Number(e.target.value))}>
                  {MONTH_LABELS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
                </select>
              </div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Year</label>
                <select value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))}>
                  {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </div>
            </>
          )}
          {departmentOptions.length > 0 && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Department</label>
              <select
                value={filters.departmentId || 'all'}
                onChange={(e) => setFilters((f) => ({ ...f, departmentId: e.target.value, classSectionId: 'all', subjectId: 'all' }))}
              >
                <option value="all">All Departments</option>
                {departmentOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Class / Section</label>
            <select
              value={filters.classSectionId}
              onChange={(e) => setFilters((f) => ({ ...f, classSectionId: e.target.value, subjectId: 'all' }))}
            >
              <option value="all">All Classes</option>
              {classOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Subject</label>
            <select value={filters.subjectId} onChange={(e) => setFilters((f) => ({ ...f, subjectId: e.target.value }))}>
              <option value="all">All Subjects</option>
              {subjectOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Student / Roll / HTN</label>
            <input
              value={filters.studentQuery}
              onChange={(e) => setFilters((f) => ({ ...f, studentQuery: e.target.value }))}
              placeholder="Search name, roll, or HTN..."
            />
          </div>
          {tab !== 'monthly' && (
            <>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>From Date</label>
                <input type="date" value={filters.fromDate} onChange={(e) => setFilters((f) => ({ ...f, fromDate: e.target.value }))} />
              </div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>To Date</label>
                <input type="date" value={filters.toDate} onChange={(e) => setFilters((f) => ({ ...f, toDate: e.target.value }))} />
              </div>
            </>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', paddingBottom: 6, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
              <input
                type="checkbox"
                style={{ width: 'auto' }}
                checked={filters.onlyShortage}
                onChange={(e) => setFilters((f) => ({ ...f, onlyShortage: e.target.checked }))}
              />
              Shortage (&lt;75%)
            </label>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => setFilters({ departmentId: 'all', classSectionId: 'all', subjectId: 'all', studentQuery: '', fromDate: '', toDate: '', onlyShortage: false })}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Screen Tab Switcher */}
      <div className="no-print attendance-report-tabs" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <button type="button" className={`btn ${tab === 'bulk_matrix' ? 'btn-primary' : ''}`} onClick={() => setTab('bulk_matrix')}>
          <Table2 size={14} /> Bulk Students View ({bulkMatrix.rows.length})
        </button>
        <button type="button" className={`btn ${tab === 'student' ? 'btn-primary' : ''}`} onClick={() => setTab('student')}>
          <Users size={14} /> By Student ({studentRows.length})
        </button>
        <button type="button" className={`btn ${tab === 'class' ? 'btn-primary' : ''}`} onClick={() => setTab('class')}>
          By Class / Section ({classRows.length})
        </button>
        <button type="button" className={`btn ${tab === 'subject' ? 'btn-primary' : ''}`} onClick={() => setTab('subject')}>
          By Subject ({subjectRows.length})
        </button>
        <button type="button" className={`btn ${tab === 'date' ? 'btn-primary' : ''}`} onClick={() => setTab('date')}>
          <Calendar size={14} /> Daily Attendance ({dateRows.length})
        </button>
        <button type="button" className={`btn ${tab === 'monthly' ? 'btn-primary' : ''}`} onClick={() => setTab('monthly')}>
          <Calendar size={14} /> Monthly Register ({monthlyRegister.rows.length})
        </button>
      </div>

      {/* Interactive On-Screen Table */}
      <div className="card no-print" style={{ padding: 0, overflow: 'hidden' }}>
        {tab === 'bulk_matrix' && (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Permanent HTN</th>
                  <th>Student Name</th>
                  <th>Class / Section</th>
                  {bulkMatrix.subjects.map((sub) => (
                    <th key={sub.subject_id} title={sub.subject_name}>
                      {sub.subject_code}
                    </th>
                  ))}
                  <th>P / L / A / OD</th>
                  <th>Exact Overall %</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bulkMatrix.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7 + bulkMatrix.subjects.length} style={{ color: 'var(--text-muted)' }}>
                      No bulk student attendance records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  bulkMatrix.rows.map((r) => (
                    <tr key={r.scope_key}>
                      <td className="mono">{r.roll_no}</td>
                      <td className="mono">{r.permanent_htn || '—'}</td>
                      <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                      <td>{r.class_label}</td>
                      {bulkMatrix.subjects.map((sub) => {
                        const st = r.subjectStats[sub.subject_id];
                        return (
                          <td key={`${r.student_id}-${sub.subject_id}`} className="mono">
                            {st ? (
                              <div>
                                <strong style={{ color: st.pct >= 75 ? 'var(--success)' : 'var(--danger)' }}>{st.pct}%</strong>
                                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{st.present + st.od + (lateCountsAsPresent ? st.late : 0)}/{st.conducted}</div>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        );
                      })}
                      <td className="mono">{r.totalPresent} / {r.totalLate} / {r.totalAbsent} / {r.totalOD}</td>
                      <td className="mono">
                        <strong style={{ color: r.overallPct >= 75 ? 'var(--success)' : 'var(--danger)' }}>{r.overallPct}%</strong>
                      </td>
                      <td>
                        <span className={`badge ${r.shortage ? 'badge-danger' : 'badge-success'}`}>
                          {r.shortage ? 'SHORTAGE (<75%)' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {bulkMatrix.rows.length > 0 && (
                <tfoot>
                  <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                    <td colSpan={4}>Overall Class / Filtered Total ({overall.uniqueStudents} Students)</td>
                    {bulkMatrix.subjects.map((sub) => (
                      <td key={`tot-${sub.subject_id}`} className="mono">
                        {subjectAvgMap[sub.subject_id] ?? 0}%
                      </td>
                    ))}
                    <td className="mono">{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td className="mono">{overall.overallPct}%</td>
                    <td>
                      <span className={`badge ${overall.overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>
                        {overall.overallPct >= 75 ? 'OK' : 'SHORTAGE'}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {tab === 'student' && (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Roll No</th><th>Permanent HTN</th><th>Student</th><th>Class / Section</th><th>Conducted</th><th>P / L / A / OD</th><th>Attendance %</th><th>Status</th></tr></thead>
              <tbody>
                {studentRows.length === 0 ? (
                  <tr><td colSpan={8} style={{ color: 'var(--text-muted)' }}>No student attendance records match the selected filters.</td></tr>
                ) : (
                  studentRows.map((r) => (
                    <tr key={r.scope_key}>
                      <td className="mono">{r.roll_no}</td>
                      <td className="mono">{r.permanent_htn || '—'}</td>
                      <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                      <td>{r.class_label}</td>
                      <td className="mono">{r.conducted}</td>
                      <td className="mono">{r.present} / {r.late} / {r.absent} / {r.od}</td>
                      <td className="mono"><strong>{r.pct}%</strong></td>
                      <td>
                        <span className={`badge ${r.shortage ? 'badge-danger' : 'badge-success'}`}>
                          {r.shortage ? 'SHORTAGE (<75%)' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {studentRows.length > 0 && (
                <tfoot>
                  <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                    <td colSpan={4}>Overall Attendance Total ({overall.uniqueStudents} Students)</td>
                    <td className="mono">{overall.totalMarks}</td>
                    <td className="mono">{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td className="mono">{overall.overallPct}%</td>
                    <td>
                      <span className={`badge ${overall.overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>
                        {overall.overallPct >= 75 ? 'OK' : 'SHORTAGE (<75%)'}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {tab === 'class' && (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Class / Section</th><th>Students</th><th>Sessions</th><th>P / L / A / OD Marks</th><th>Average %</th><th>Students &lt;75%</th></tr></thead>
              <tbody>
                {classRows.length === 0 ? (
                  <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>No class attendance records match the selected filters.</td></tr>
                ) : (
                  classRows.map((r) => (
                    <tr key={r.class_section_id}>
                      <td style={{ fontWeight: 600 }}>{r.class_label}</td>
                      <td className="mono">{r.student_count}</td>
                      <td className="mono">{r.conducted_sessions}</td>
                      <td className="mono">{r.present} / {r.late} / {r.absent} / {r.od}</td>
                      <td><span className={`badge ${r.avg_pct >= 75 ? 'badge-success' : 'badge-danger'}`}>{r.avg_pct}%</span></td>
                      <td className="mono">{r.shortage_students}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {classRows.length > 0 && (
                <tfoot>
                  <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                    <td>Overall Total</td>
                    <td className="mono">{overall.uniqueStudents}</td>
                    <td className="mono">{overall.uniqueSessions}</td>
                    <td className="mono">{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td><span className={`badge ${overall.overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>{overall.overallPct}%</span></td>
                    <td className="mono">{overall.shortageStudents}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {tab === 'subject' && (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Code</th><th>Subject</th><th>Type</th><th>Sessions</th><th>P / L / A / OD Marks</th><th>Average %</th></tr></thead>
              <tbody>
                {subjectRows.length === 0 ? (
                  <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>No subject attendance records match the selected filters.</td></tr>
                ) : (
                  subjectRows.map((r) => (
                    <tr key={r.subject_id}>
                      <td className="mono">{r.subject_code}</td>
                      <td style={{ fontWeight: 600 }}>{r.subject_name}</td>
                      <td><span className="badge">{r.subject_type.toUpperCase()}</span></td>
                      <td className="mono">{r.conducted_sessions}</td>
                      <td className="mono">{r.present} / {r.late} / {r.absent} / {r.od}</td>
                      <td><span className={`badge ${r.avg_pct >= 75 ? 'badge-success' : 'badge-danger'}`}>{r.avg_pct}%</span></td>
                    </tr>
                  ))
                )}
              </tbody>
              {subjectRows.length > 0 && (
                <tfoot>
                  <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                    <td colSpan={3}>Overall Total ({subjectRows.length} Subjects)</td>
                    <td className="mono">{overall.uniqueSessions}</td>
                    <td className="mono">{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td><span className={`badge ${overall.overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>{overall.overallPct}%</span></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {tab === 'monthly' && (
          <div className="erp-table-wrap" style={{ overflowX: 'auto' }}>
            <div className="no-print" style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: 12 }}>
              <strong>{MONTH_LABELS[selectedMonth - 1]} {selectedYear}</strong> · {monthlyRegister.totals.studentCount} students · {monthlyRegister.totals.uniqueSessions} sessions · {monthlyRegister.totals.pct}% attendance.
              {' '}P = Present, L = Late, A = Absent, OD = On Duty. A dash means no attendance entry was recorded for that student on that date; it is not counted as an absence.
            </div>
            <table className="erp-table attendance-monthly-register-table" style={{ minWidth: Math.max(1050, 500 + monthlyRegister.days.length * 48) }}>
              <thead><tr>
                <th>Roll No</th><th>Student Name</th><th>Class / Section</th>
                {monthlyRegister.days.map((day) => <th key={'m-head-' + day} title={formatMonthDayHeading(selectedYear, selectedMonth, day)} style={{ textAlign: 'center', minWidth: 40 }}>{formatMonthDayHeading(selectedYear, selectedMonth, day)}</th>)}
                <th>Days Present</th><th>Sessions</th><th>P</th><th>L</th><th>A</th><th>OD</th><th>Attendance %</th>
              </tr></thead>
              <tbody>
                {monthlyRegister.rows.length === 0 ? (
                  <tr><td colSpan={10 + monthlyRegister.days.length} style={{ color: 'var(--text-muted)' }}>No attendance entries found for {MONTH_LABELS[selectedMonth - 1]} {selectedYear} with the selected filters.</td></tr>
                ) : monthlyRegister.rows.map((row) => (
                  <tr key={'month-' + row.student_id}>
                    <td className="mono">{row.roll_no}</td><td style={{ fontWeight: 600 }}>{row.student_name}</td><td>{row.class_label}</td>
                    {monthlyRegister.days.map((day) => {
                      const cell = row.days[day];
                      const cellColor = !cell ? 'var(--text-muted)' : cell.absent ? 'var(--danger)' : cell.late ? 'var(--warning)' : 'var(--success)';
                      const cellTitle = cell ? ('Present: ' + cell.present + ', Late: ' + cell.late + ', Absent: ' + cell.absent + ', OD: ' + cell.od) : 'No attendance entry recorded';
                      return <td key={'month-' + row.student_id + '-' + day} title={cellTitle} className="mono" style={{ textAlign: 'center', fontSize: 11, fontWeight: cell ? 700 : 400, color: cellColor }}>{formatMonthlyDay(cell)}</td>;
                    })}
                    <td className="mono">{row.attendanceDays}</td><td className="mono">{row.conducted}</td><td className="mono">{row.present}</td><td className="mono">{row.late}</td><td className="mono">{row.absent}</td><td className="mono">{row.od}</td>
                    <td className="mono"><strong style={{ color: row.pct >= 75 ? 'var(--success)' : 'var(--danger)' }}>{row.pct}%</strong></td>
                  </tr>
                ))}
              </tbody>
              {monthlyRegister.rows.length > 0 && (
                <tfoot><tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                  <td colSpan={3}>Monthly Total ({monthlyRegister.totals.studentCount} Students)</td>
                  {monthlyRegister.days.map((day) => <td key={'month-total-' + day} className="mono" style={{ textAlign: 'center', fontSize: 11 }}>{formatMonthlyDay(monthlyRegister.dayTotals[day])}</td>)}
                  <td className="mono">{monthlyAttendanceDaysTotal}</td><td className="mono">{monthlyRegister.totals.conducted}</td><td className="mono">{monthlyRegister.totals.present}</td><td className="mono">{monthlyRegister.totals.late}</td><td className="mono">{monthlyRegister.totals.absent}</td><td className="mono">{monthlyRegister.totals.od}</td><td className="mono">{monthlyRegister.totals.pct}%</td>
                </tr></tfoot>
              )}
            </table>
          </div>
        )}

        {tab === 'date' && (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Date</th><th>Slot</th><th>Class / Section</th><th>Subject</th><th>P / L / A / OD</th><th>Marked</th><th>Attendance %</th></tr></thead>
              <tbody>
                {dateRows.length === 0 ? (
                  <tr><td colSpan={7} style={{ color: 'var(--text-muted)' }}>No date-wise sessions match the selected filters.</td></tr>
                ) : (
                  dateRows.map((r) => (
                    <tr key={r.session_id}>
                      <td className="mono">{r.session_date}</td>
                      <td className="mono">Slot {r.slot_no}</td>
                      <td>{r.class_label}</td>
                      <td style={{ fontWeight: 600 }}>{r.subject_label}</td>
                      <td className="mono">{r.present} / {r.late} / {r.absent} / {r.od}</td>
                      <td className="mono">{r.total_marked}</td>
                      <td><span className={`badge ${r.pct >= 75 ? 'badge-success' : 'badge-danger'}`}>{r.pct}%</span></td>
                    </tr>
                  ))
                )}
              </tbody>
              {dateRows.length > 0 && (
                <tfoot>
                  <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                    <td colSpan={4}>Overall Total ({overall.uniqueSessions} Sessions)</td>
                    <td className="mono">{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td className="mono">{overall.totalMarks}</td>
                    <td><span className={`badge ${overall.overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>{overall.overallPct}%</span></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Complete Official A4 Print Report: Mode 1 (Bulk Register + All 4 Summary Tables) OR Mode 2 (Bulk Individual Student Slips) */}
      <div className={printMode === "monthly_register" ? "print-only attendance-print-sheet attendance-monthly-print-sheet" : "print-only attendance-print-sheet"}>
        <div className="attendance-print-header">
          <h2 style={{ margin: 0, fontSize: '14pt' }}>
            {collegeName} — {printMode === 'monthly_register' ? 'Monthly Attendance Register' : printMode === 'daily_register' ? 'Daily / Date-Range Attendance Register' : printMode === 'bulk_individual_slips' ? 'Bulk Individual Student Attendance Slips' : 'Complete Bulk Attendance Report'}
          </h2>
          <div style={{ fontSize: '9pt', marginTop: 4 }}>{printMode === 'monthly_register' ? monthlyFilterSummary : filterSummary} · Printed on {new Date().toLocaleString()}</div>
        </div>

        <div className="attendance-print-summary">
          <div className="attendance-print-kpi">
            <div className="k-label">Overall Attendance %</div>
            <div className="k-val">{printMode === 'monthly_register' ? `${monthlyRegister.totals.pct}%` : overall.totalMarks > 0 ? `${overall.overallPct}%` : '—'}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Students Tracked</div>
            <div className="k-val">{printMode === 'monthly_register' ? monthlyRegister.totals.studentCount : overall.uniqueStudents}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Conducted Sessions</div>
            <div className="k-val">{printMode === 'monthly_register' ? monthlyRegister.totals.uniqueSessions : overall.uniqueSessions}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">P / L / A / OD Marks</div>
            <div className="k-val">{printMode === 'monthly_register' ? `${monthlyRegister.totals.present} / ${monthlyRegister.totals.late} / ${monthlyRegister.totals.absent} / ${monthlyRegister.totals.od} OD` : `${overall.totalPresent} / ${overall.totalLate} / ${overall.totalAbsent} / ${overall.totalOD}`}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Shortage (&lt;75%)</div>
            <div className="k-val">{printMode === 'monthly_register' ? monthlyRegister.rows.filter((row) => row.shortage).length : overall.shortageStudents}</div>
          </div>
        </div>

        {printMode === 'monthly_register' ? (
          <div className="attendance-monthly-print">
            <h3 className="attendance-print-section">{MONTH_LABELS[selectedMonth - 1]} {selectedYear} — Student Daily Attendance Register</h3>
            <table className="attendance-print-table attendance-monthly-register-table">
              <thead><tr>
                <th style={{ width: '12mm' }}>Roll No</th><th style={{ width: '30mm' }}>Student Name</th><th style={{ width: '17mm' }}>Class</th>
                {monthlyRegister.days.map((day) => <th key={'pm-month-' + day} style={{ width: '5.8mm', textAlign: 'center', padding: '2px 1px' }}>{day}</th>)}
                <th style={{ width: '9mm' }}>Days</th><th style={{ width: '8mm' }}>Cls</th><th style={{ width: '6mm' }}>P</th><th style={{ width: '6mm' }}>L</th><th style={{ width: '6mm' }}>A</th><th style={{ width: '7mm' }}>OD</th><th style={{ width: '9mm' }}>%</th>
              </tr></thead>
              <tbody>
                {monthlyRegister.rows.length === 0 ? (
                  <tr><td colSpan={10 + monthlyRegister.days.length}>No attendance entries found for this month and the selected filters.</td></tr>
                ) : monthlyRegister.rows.map((row) => (
                  <tr key={'pmr-' + row.scope_key}>
                    <td>{row.roll_no}</td><td>{row.student_name}</td><td>{row.class_label}</td>
                    {monthlyRegister.days.map((day) => <td key={'pmrc-' + row.scope_key + '-' + day} style={{ textAlign: 'center', padding: '2px 1px', fontSize: '6pt' }}>{formatMonthlyDay(row.days[day])}</td>)}
                    <td>{row.attendanceDays}</td><td>{row.conducted}</td><td>{row.present}</td><td>{row.late}</td><td>{row.absent}</td><td>{row.od}</td><td><strong>{row.pct}%</strong></td>
                  </tr>
                ))}
              </tbody>
              {monthlyRegister.rows.length > 0 && (
                <tfoot><tr>
                  <td colSpan={3}>Monthly Total ({monthlyRegister.totals.studentCount} Students)</td>
                  {monthlyRegister.days.map((day) => <td key={'pmrt-' + day} style={{ textAlign: 'center', padding: '2px 1px', fontSize: '6pt' }}>{formatMonthlyDay(monthlyRegister.dayTotals[day])}</td>)}
                  <td>{monthlyAttendanceDaysTotal}</td><td>{monthlyRegister.totals.conducted}</td><td>{monthlyRegister.totals.present}</td><td>{monthlyRegister.totals.late}</td><td>{monthlyRegister.totals.absent}</td><td>{monthlyRegister.totals.od}</td><td>{monthlyRegister.totals.pct}%</td>
                </tr></tfoot>
              )}
            </table>
            <div style={{ fontSize: '7pt', marginTop: 5 }}>P = Present · L = Late · A = Absent · OD = On Duty · — = No attendance entry recorded. Multiple marks on one date are shown as counts, for example 2P 1A.</div>
          </div>
        ) : printMode === 'daily_register' ? (
          <div>
            <h3 className="attendance-print-section">1. Student-Wise Attendance Register</h3>
            <table className="attendance-print-table">
              <thead><tr><th style={{ width: '13%' }}>Roll No</th><th style={{ width: '13%' }}>HTN</th><th style={{ width: '28%' }}>Student Name</th><th style={{ width: '20%' }}>Class / Section</th><th>Sessions</th><th>P</th><th>L</th><th>A</th><th>%</th></tr></thead>
              <tbody>
                {studentRows.length === 0 ? (
                  <tr><td colSpan={9}>No student attendance entries found for the selected date range.</td></tr>
                ) : studentRows.map((row) => (
                  <tr key={'daily-print-student-' + row.scope_key}>
                    <td>{row.roll_no}</td><td>{row.permanent_htn || '—'}</td><td>{row.student_name}</td><td>{row.class_label}</td>
                    <td>{row.conducted}</td><td>{row.present}</td><td>{row.late}</td><td>{row.absent}</td><td><strong>{row.pct}%</strong></td>
                  </tr>
                ))}
              </tbody>
              {studentRows.length > 0 && <tfoot><tr>
                <td colSpan={4}>Total ({overall.uniqueStudents} Students)</td><td>{overall.totalMarks}</td><td>{overall.totalPresent}</td><td>{overall.totalLate}</td><td>{overall.totalAbsent}</td><td>{overall.overallPct}%</td>
              </tr></tfoot>}
            </table>
            <h3 className="attendance-print-section">2. Session-Wise Daily Summary</h3>
            <table className="attendance-print-table">
              <thead><tr><th>Date</th><th>Slot</th><th>Class / Section</th><th>Subject</th><th>Present</th><th>Late</th><th>Absent</th><th>Marked</th><th>%</th></tr></thead>
              <tbody>
                {dateRows.length === 0 ? (
                  <tr><td colSpan={9}>No attendance sessions found for the selected date range.</td></tr>
                ) : dateRows.map((row) => (
                  <tr key={'daily-print-session-' + row.session_id}>
                    <td>{row.session_date}</td><td>Slot {row.slot_no}</td><td>{row.class_label}</td><td>{row.subject_label}</td>
                    <td>{row.present}</td><td>{row.late}</td><td>{row.absent}</td><td>{row.total_marked}</td><td>{row.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : printMode === 'bulk_individual_slips' ? (
          <div>
            {bulkMatrix.rows.length === 0 ? (
              <p>No student attendance records match the selected filters.</p>
            ) : (
              bulkMatrix.rows.map((stu) => (
                <div key={`slip-${stu.scope_key}`} className="attendance-bulk-slip">
                  <div className="attendance-bulk-slip-head">
                    <div>
                      <strong>{stu.student_name}</strong> · Roll: <span>{stu.roll_no}</span>
                      {stu.permanent_htn ? ` · HTN: ${stu.permanent_htn}` : ''} · {stu.class_label}
                    </div>
                    <div>
                      <strong>Overall: {stu.overallPct}%</strong> ({stu.totalPresent + stu.totalOD + (lateCountsAsPresent ? stu.totalLate : 0)}/{stu.totalConducted}) ·{' '}
                      <strong>{stu.shortage ? 'SHORTAGE (<75%)' : 'ELIGIBLE (≥75%)'}</strong>
                    </div>
                  </div>
                  <table className="attendance-print-table" style={{ marginBottom: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ width: '16%' }}>Code</th>
                        <th style={{ width: '40%' }}>Subject</th>
                        <th style={{ width: '12%' }}>Conducted</th>
                        <th style={{ width: '18%' }}>P / L / A / OD</th>
                        <th style={{ width: '14%' }}>Exact %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkMatrix.subjects
                        .filter((sub) => stu.subjectStats[sub.subject_id])
                        .map((sub) => {
                          const st = stu.subjectStats[sub.subject_id];
                          return (
                            <tr key={`slip-row-${stu.scope_key}-${sub.subject_id}`}>
                              <td>{sub.subject_code}</td>
                              <td>{sub.subject_name}</td>
                              <td>{st.conducted}</td>
                              <td>{st.present} / {st.late} / {st.absent} / {st.od}</td>
                              <td><strong>{st.pct}%</strong></td>
                            </tr>
                          );
                        })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={2}>Student Overall Exact Attendance</td>
                        <td>{stu.totalConducted}</td>
                        <td>{stu.totalPresent} / {stu.totalLate} / {stu.totalAbsent} / {stu.totalOD}</td>
                        <td>{stu.overallPct}%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            <h3 className="attendance-print-section">1. Bulk Student-Wise Subject &amp; Overall Percentage Matrix</h3>
            <table className="attendance-print-table">
              <thead>
                <tr>
                  <th style={{ width: '10%' }}>Roll No</th>
                  <th style={{ width: '11%' }}>HTN</th>
                  <th style={{ width: '18%' }}>Student</th>
                  {bulkMatrix.subjects.map((sub) => (
                    <th key={`pmh-${sub.subject_id}`}>{sub.subject_code}</th>
                  ))}
                  <th style={{ width: '10%' }}>Overall %</th>
                  <th style={{ width: '10%' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {bulkMatrix.rows.length === 0 ? (
                  <tr><td colSpan={5 + bulkMatrix.subjects.length}>No bulk student records match the selected filters.</td></tr>
                ) : bulkMatrix.rows.map((r) => (
                  <tr key={`pmb-${r.scope_key}`}>
                    <td>{r.roll_no}</td>
                    <td>{r.permanent_htn || '—'}</td>
                    <td>{r.student_name}</td>
                    {bulkMatrix.subjects.map((sub) => {
                      const st = r.subjectStats[sub.subject_id];
                      return <td key={`pmc-${r.scope_key}-${sub.subject_id}`}>{st ? `${st.pct}%` : '—'}</td>;
                    })}
                    <td><strong>{r.overallPct}%</strong></td>
                    <td>{r.shortage ? 'SHORTAGE' : 'OK'}</td>
                  </tr>
                ))}
              </tbody>
              {bulkMatrix.rows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={3}>Overall Total ({overall.uniqueStudents} Students)</td>
                    {bulkMatrix.subjects.map((sub) => (
                      <td key={`pmf-${sub.subject_id}`}>{subjectAvgMap[sub.subject_id] ?? 0}%</td>
                    ))}
                    <td>{overall.overallPct}%</td>
                    <td>{overall.overallPct >= 75 ? 'OK' : 'SHORTAGE'}</td>
                  </tr>
                </tfoot>
              )}
            </table>

            <h3 className="attendance-print-section">2. Class-Wise Attendance Summary</h3>
            <table className="attendance-print-table">
              <thead>
                <tr>
                  <th style={{ width: '30%' }}>Class / Section</th>
                  <th style={{ width: '12%' }}>Students</th>
                  <th style={{ width: '12%' }}>Sessions</th>
                  <th style={{ width: '20%' }}>P / L / A / OD</th>
                  <th style={{ width: '13%' }}>Average %</th>
                  <th style={{ width: '13%' }}>&lt;75% Count</th>
                </tr>
              </thead>
              <tbody>
                {classRows.length === 0 ? (
                  <tr><td colSpan={6}>No class attendance records match the selected filters.</td></tr>
                ) : classRows.map((r) => (
                  <tr key={`p-cls-${r.class_section_id}`}>
                    <td>{r.class_label}</td>
                    <td>{r.student_count}</td>
                    <td>{r.conducted_sessions}</td>
                    <td>{r.present} / {r.late} / {r.absent}</td>
                    <td><strong>{r.avg_pct}%</strong></td>
                    <td>{r.shortage_students}</td>
                  </tr>
                ))}
              </tbody>
              {classRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td>Overall Total</td>
                    <td>{overall.uniqueStudents}</td>
                    <td>{overall.uniqueSessions}</td>
                    <td>{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td>{overall.overallPct}%</td>
                    <td>{overall.shortageStudents}</td>
                  </tr>
                </tfoot>
              )}
            </table>

            <h3 className="attendance-print-section">3. Subject-Wise Attendance Summary</h3>
            <table className="attendance-print-table">
              <thead>
                <tr>
                  <th style={{ width: '13%' }}>Code</th>
                  <th style={{ width: '33%' }}>Subject</th>
                  <th style={{ width: '12%' }}>Type</th>
                  <th style={{ width: '11%' }}>Sessions</th>
                  <th style={{ width: '18%' }}>P / L / A / OD</th>
                  <th style={{ width: '13%' }}>Average %</th>
                </tr>
              </thead>
              <tbody>
                {subjectRows.length === 0 ? (
                  <tr><td colSpan={6}>No subject attendance records match the selected filters.</td></tr>
                ) : subjectRows.map((r) => (
                  <tr key={`p-sub-${r.subject_id}`}>
                    <td>{r.subject_code}</td>
                    <td>{r.subject_name}</td>
                    <td>{r.subject_type.toUpperCase()}</td>
                    <td>{r.conducted_sessions}</td>
                    <td>{r.present} / {r.late} / {r.absent}</td>
                    <td><strong>{r.avg_pct}%</strong></td>
                  </tr>
                ))}
              </tbody>
              {subjectRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={3}>Overall Total ({subjectRows.length} Subjects)</td>
                    <td>{overall.uniqueSessions}</td>
                    <td>{overall.totalPresent} / {overall.totalLate} / {overall.totalAbsent} / {overall.totalOD}</td>
                    <td>{overall.overallPct}%</td>
                  </tr>
                </tfoot>
              )}
            </table>

            <h3 className="attendance-print-section">4. Student-Wise Attendance Register</h3>
            <table className="attendance-print-table">
              <thead>
                <tr>
                  <th style={{ width: '11%' }}>Roll No</th>
                  <th style={{ width: '12%' }}>HTN</th>
                  <th style={{ width: '21%' }}>Student Name</th>
                  <th style={{ width: '16%' }}>Class</th>
                  <th style={{ width: '8%' }}>Cond.</th>
                  <th style={{ width: '12%' }}>P / L / A / OD</th>
                  <th style={{ width: '9%' }}>%</th>
                  <th style={{ width: '11%' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {studentRows.length === 0 ? (
                  <tr><td colSpan={8}>No student attendance records match the selected filters.</td></tr>
                ) : studentRows.map((r) => (
                  <tr key={`p-stu-${r.scope_key}`}>
                    <td>{r.roll_no}</td>
                    <td>{r.permanent_htn || '—'}</td>
                    <td>{r.student_name}</td>
                    <td>{r.class_label}</td>
                    <td>{r.conducted}</td>
                    <td>{r.present}/{r.late}/{r.absent}/{r.od}</td>
                    <td><strong>{r.pct}%</strong></td>
                    <td>{r.shortage ? 'SHORTAGE' : 'OK'}</td>
                  </tr>
                ))}
              </tbody>
              {studentRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={4}>Overall Total ({overall.uniqueStudents} Students)</td>
                    <td>{overall.totalMarks}</td>
                    <td>{overall.totalPresent}/{overall.totalLate}/{overall.totalAbsent}/{overall.totalOD}</td>
                    <td>{overall.overallPct}%</td>
                    <td>{overall.overallPct >= 75 ? 'OK' : 'SHORTAGE'}</td>
                  </tr>
                </tfoot>
              )}
            </table>

            <h3 className="attendance-print-section">5. Date-Wise Session Register</h3>
            <table className="attendance-print-table">
              <thead>
                <tr>
                  <th style={{ width: '13%' }}>Date</th>
                  <th style={{ width: '9%' }}>Slot</th>
                  <th style={{ width: '19%' }}>Class / Section</th>
                  <th style={{ width: '27%' }}>Subject</th>
                  <th style={{ width: '13%' }}>P / L / A / OD</th>
                  <th style={{ width: '9%' }}>Marked</th>
                  <th style={{ width: '10%' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {dateRows.length === 0 ? (
                  <tr><td colSpan={7}>No date-wise sessions match the selected filters.</td></tr>
                ) : dateRows.map((r) => (
                  <tr key={`p-dt-${r.session_id}`}>
                    <td>{r.session_date}</td>
                    <td>Slot {r.slot_no}</td>
                    <td>{r.class_label}</td>
                    <td>{r.subject_label}</td>
                    <td>{r.present}/{r.late}/{r.absent}/{r.od}</td>
                    <td>{r.total_marked}</td>
                    <td><strong>{r.pct}%</strong></td>
                  </tr>
                ))}
              </tbody>
              {dateRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={4}>Overall Total ({overall.uniqueSessions} Sessions)</td>
                    <td>{overall.totalPresent}/{overall.totalLate}/{overall.totalAbsent}/{overall.totalOD}</td>
                    <td>{overall.totalMarks}</td>
                    <td>{overall.overallPct}%</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </>
        )}
      </div>
    </div>
  );
};
