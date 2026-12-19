import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Award, CheckCircle2, ClipboardList, Clock, ExternalLink, Eye, GraduationCap, Link2, Printer } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSemester } from '../../contexts/SemesterContext';
import { parseGoogleDriveLink } from '../../lib/driveLink';
import { localISODate } from '../../lib/dates';
import { computeAttendancePct } from '../../lib/attendanceReportUtils';
import { fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { buildRegularSubjectsForStudent } from '../../lib/hallTicketUtils';
import { UpcomingCalendarWidget } from '../../components/UpcomingCalendarWidget';
import { AttendanceCorrectionRequestForm } from '../../components/AttendanceCorrectionRequestForm';
import { ToastMessage, ToastPopup } from '../../components/ToastPopup';

const DAY_NAMES: Record<number, string> = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };

export const StudentDashboard: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId, selectedSemesterId } = useSemester();
  const demo = isDemoProfile(profile);
  const [stats, setStats] = useState(
    demo
      ? { attendancePct: '88.5%', pendingCount: 2, latestMark: '18 / 20', subjectsCount: 5 }
      : { attendancePct: '—', pendingCount: 0, latestMark: '—', subjectsCount: 0 }
  );
  const [timetable, setTimetable] = useState<Array<{ id: string; time: string; subject: string; faculty: string; room: string }>>(
    demo ? [{ id: 't1', time: 'Mon 09:30', subject: 'DBMS (CS501)', faculty: 'Dr. Ananya Rao', room: 'Lab 302' }] : []
  );
  const [enrolledLabel, setEnrolledLabel] = useState<string>('');
  const [studentMeta, setStudentMeta] = useState<{ rollNo: string; dept: string; spec: string; year: string }>({ rollNo: '', dept: '', spec: '', year: '' });
  const [upcoming, setUpcoming] = useState<Array<{ id: string; title: string; subject: string; maxMarks: number; due: string }>>(
    demo ? [{ id: 'u1', title: 'OS Process Scheduling Lab', subject: 'Operating Systems', maxMarks: 25, due: '2026-11-22' }] : []
  );

  useEffect(() => {
    if (demo) return;
    Promise.all([
      supabase.rpc('student_subject_attendance', { p_student_id: profile!.id, p_semester_id: selectedSemesterId || null }),
      supabase.from('assignments').select('id, title, description, reference_url, due_at, max_marks, state, teaching_assignments(class_section_id, class_sections(program_id), subjects(name))').eq('state', 'published').order('due_at', { ascending: true }),
      supabase.from('submissions').select('assignment_id').eq('student_id', profile!.id),
      supabase.from('evaluations').select('marks_obtained, submissions!inner(student_id, assignments(max_marks, teaching_assignments(class_section_id)))').eq('submissions.student_id', profile!.id).not('published_at', 'is', null).order('published_at', { ascending: false }),
      supabase.from('weekly_schedule_slots').select('id, day_of_week, start_time, room, teaching_assignments(class_section_id, class_sections(program_id), subjects(code, name, program_id, semester_number, specialization_id), profiles:faculty_id(full_name))').order('day_of_week'),
      supabase.from('teaching_assignments').select('id, class_section_id, subjects(code, name, subject_type, program_id, semester_number, specialization_id)'),
      (selectedClassSectionId ? supabase.from('enrollments').select('class_section_id, class_sections(name, section_code, program_id, college_codes(code, numeric_code), semesters(number, label))').eq('student_id', profile!.id).eq('class_section_id', selectedClassSectionId).limit(1) : supabase.from('enrollments').select('class_section_id, class_sections(name, section_code, program_id, college_codes(code, numeric_code), semesters(number, label))').eq('student_id', profile!.id).eq('is_active', true).limit(1)),
      supabase.from('student_profiles').select('roll_no, admission_year, program_id').eq('user_id', profile!.id).maybeSingle(),
      profile?.department_id ? supabase.from('departments').select('name').eq('id', profile.department_id).maybeSingle() : Promise.resolve({ data: null }),
      profile?.specialization_id ? supabase.from('specializations').select('name').eq('id', profile.specialization_id).maybeSingle() : Promise.resolve({ data: null }),
      profile?.department_id ? supabase.from('subjects').select('code, name, subject_type, department_id, semester_number, specialization_id').eq('department_id', profile.department_id) : Promise.resolve({ data: [] }),
      supabase.from('student_specializations').select('specialization_id, specializations(name)').eq('student_id', profile!.id),
      supabase.from('class_section_subjects').select('class_section_id, subjects(code, name, subject_type, program_id, semester_number, specialization_id)'),
      supabase.from('erp_settings').select('late_counts_as_present').eq('id', 1).maybeSingle(),
    ]).then(([att, asg, sub, ev, sl, taRows, enr, spRow, deptRow, specRow, catalogSubs, multiSpecRes, cssRows, attendanceSettingsRes]: any) => {
      const multiSpecIds: string[] = [];
      const multiSpecNames: string[] = [];
      if (!multiSpecRes?.error && Array.isArray(multiSpecRes?.data)) {
        for (const r of multiSpecRes.data) {
          if (r.specialization_id) multiSpecIds.push(r.specialization_id);
          if (r.specializations?.name) multiSpecNames.push(r.specializations.name);
        }
      }
      if (profile?.specialization_id && !multiSpecIds.includes(profile.specialization_id)) {
        multiSpecIds.push(profile.specialization_id);
      }
      const combinedSpecLabel = multiSpecNames.length > 0 ? Array.from(new Set(multiSpecNames)).join(' & ') : (specRow?.data?.name || '');
      setStudentMeta({ rollNo: spRow?.data?.roll_no || '', dept: deptRow?.data?.name || '', spec: combinedSpecLabel, year: spRow?.data?.admission_year ? String(spRow.data.admission_year) : '' });
      const activeSecId: string | null = enr.data?.[0]?.class_section_id || null;
      const activeProgramId: string | null = spRow?.data?.program_id || enr.data?.[0]?.class_sections?.program_id || null;
      const enrRow: any = enr.data?.[0]?.class_sections;
      const enrolledSemNum: number | null = enrRow?.semesters?.number !== null && enrRow?.semesters?.number !== undefined ? Number(enrRow.semesters.number) : null;
      if (enrRow) {
        const ccTag = enrRow.college_codes?.code ? `[${enrRow.college_codes.code}${enrRow.college_codes.numeric_code ? `-${enrRow.college_codes.numeric_code}` : ''}] ` : '';
        setEnrolledLabel(`${ccTag}${enrRow.name} · Sec ${enrRow.section_code}${enrRow.semesters?.label ? ` · ${enrRow.semesters.label}` : ''}`);
      }
      const rawSectionSubs = [
        ...(taRows.data || []),
        ...(!cssRows?.error && Array.isArray(cssRows?.data) ? cssRows.data : []),
      ];
      const seenSubCodes = new Set<string>();
      const sectionTaSubs = rawSectionSubs
        .filter((row: any) => row.subjects && (!activeSecId || row.class_section_id === activeSecId))
        .filter((row: any) => {
          const code = String(row.subjects.code || '');
          if (!code || seenSubCodes.has(code)) return false;
          seenSubCodes.add(code);
          return true;
        })
        .map((row: any) => ({
          code: row.subjects.code,
          name: row.subjects.name,
          subject_type: row.subjects.subject_type,
          semester_number: row.subjects.semester_number ?? null,
          specialization_id: row.subjects.specialization_id ?? null,
          program_id: row.subjects.program_id ?? null,
        }));
      const activeSubjects = buildRegularSubjectsForStudent({
        studentDeptId: profile?.department_id ?? null,
        studentProgramId: activeProgramId,
        studentSpecId: profile?.specialization_id ?? null,
        studentSpecIds: multiSpecIds,
        studentSemesterNumber: enrolledSemNum,
        cycleDeptId: null,
        cycleSemesterNumber: null,
        allSubjects: catalogSubs?.data || [],
        sectionTeachingSubjects: sectionTaSubs,
        subjectDates: {},
      });
      // Overall % = conducted-weighted average of the per-subject percentages from the authoritative view
      // (respects cancelled sessions and the late_counts_as_present setting).
      const totalConducted = (att.data || []).reduce((n: number, r: any) => n + Number(r.conducted_sessions || 0), 0);
      const lateCountsAsPresent = attendanceSettingsRes?.data?.late_counts_as_present ?? true;
      const countedAttendance = (att.data || []).reduce((n: number, r: any) =>
        n + Number(r.present_count || 0) + Number(r.od_count || 0) +
          (lateCountsAsPresent ? Number(r.late_count || 0) : 0), 0);
      const pct = totalConducted > 0
        ? `${computeAttendancePct(countedAttendance, 0, totalConducted)}%`
        : '—';

      const submittedIds = new Set((sub.data || []).map((s: any) => s.assignment_id));
      const pendingAsg = (asg.data || []).filter((a: any) =>
        activeSecId && a.teaching_assignments?.class_section_id === activeSecId &&
        (!activeProgramId || !a.teaching_assignments?.class_sections?.program_id || a.teaching_assignments.class_sections.program_id === activeProgramId) &&
        !submittedIds.has(a.id)
      );
      // Overdue assignments remain pending until submitted; server-side submit
      // validation continues to enforce the due date.

      const latestEv: any = (ev.data || []).find((e: any) => !activeSecId || e.submissions?.assignments?.teaching_assignments?.class_section_id === activeSecId);
      const latestMark = latestEv ? `${latestEv.marks_obtained} / ${latestEv.submissions?.assignments?.max_marks ?? '?'}` : '—';

      setStats({
        attendancePct: pct,
        pendingCount: pendingAsg.length,
        latestMark,
        subjectsCount: activeSubjects.length,
      });

      setUpcoming(
        pendingAsg.slice(0, 4).map((a: any) => ({
          id: a.id,
          title: a.title,
          subject: a.teaching_assignments?.subjects?.name || 'Subject',
          maxMarks: Number(a.max_marks),
          due: localISODate(new Date(a.due_at)),
        }))
      );

      if (sl.data) {
        const specSet = new Set<string>(multiSpecIds);
        const matchesSpec = (specId?: string | null) => !specId || specSet.has(specId);
        setTimetable(
          sl.data
            .filter((s: any) => {
              const ta = s.teaching_assignments;
              if (!ta) return false;
              if (activeSecId && ta.class_section_id && ta.class_section_id !== activeSecId) return false;
              if (activeProgramId && ta.class_sections?.program_id && ta.class_sections.program_id !== activeProgramId) return false;
              if (activeProgramId && ta.subjects?.program_id && ta.subjects.program_id !== activeProgramId) return false;
              const subSem = ta.subjects?.semester_number !== null && ta.subjects?.semester_number !== undefined ? Number(ta.subjects.semester_number) : null;
              if (enrolledSemNum !== null && subSem !== null && subSem !== enrolledSemNum) return false;
              return matchesSpec(ta.subjects?.specialization_id);
            })
            .map((s: any) => ({
            id: s.id,
            time: `${DAY_NAMES[s.day_of_week] || ''} ${String(s.start_time).slice(0, 5)}`,
            subject: s.teaching_assignments?.subjects ? `${s.teaching_assignments.subjects.name} (${s.teaching_assignments.subjects.code})` : 'Subject',
            faculty: s.teaching_assignments?.profiles?.full_name || 'Faculty',
            room: s.room || 'TBA',
          }))
        );
      }
    });
  }, [demo, profile?.id, selectedClassSectionId, selectedSemesterId]);



  return (
    <div className="erp-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Student Academic Portal</h1>
          <p className="page-sub">{demo ? 'Demo Preview · Aarav Sharma' : `${profile?.full_name}${studentMeta.rollNo ? ` · HTN: ${studentMeta.rollNo}` : ''}${studentMeta.dept ? ` · ${studentMeta.dept}` : ''}${studentMeta.spec ? ` (${studentMeta.spec})` : ''}${studentMeta.year ? ` · Batch ${studentMeta.year}` : ''} · ${enrolledLabel || 'Not enrolled in a class yet'}`}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/student/assignments" className="btn btn-primary" style={{ textDecoration: 'none' }}>My Assignments</Link>
          <Link to="/student/marks" className="btn" style={{ textDecoration: 'none' }}>View Marks</Link>
        </div>
      </div>
      {!demo && (!profile?.mobile || !profile?.gender || !profile?.dob || !profile?.address || !profile?.guardian_name) && (
        <div className="card" style={{ marginBottom: 18, borderColor: 'var(--warning)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertCircle size={18} color="var(--warning)" />
            <div>
              <strong>Complete Your Student Bio-Data</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Please fill in your personal details (mobile, gender, DOB, address, guardian contact, and blood group). Academic fields are managed by Admin.</div>
            </div>
          </div>
          <Link to="/settings" className="btn btn-primary" style={{ textDecoration: 'none' }}>Fill Bio-Data Now</Link>
        </div>
      )}
      <div className="grid-4" style={{ marginBottom: 22 }}>
        <div className="kpi-card"><div><div className="kpi-val">{stats.attendancePct}</div><div className="kpi-lbl">Overall Attendance</div><div className="kpi-sub">75% minimum required</div></div><div className="kpi-icon"><CheckCircle2 size={20} /></div></div>
        <div className="kpi-card"><div><div className="kpi-val">{stats.pendingCount}</div><div className="kpi-lbl">Pending Assignments</div><div className="kpi-sub" style={{ color: 'var(--warning)' }}>Published &amp; awaiting link</div></div><div className="kpi-icon"><ClipboardList size={20} /></div></div>
        <div className="kpi-card"><div><div className="kpi-val">{stats.latestMark}</div><div className="kpi-lbl">Latest Published Mark</div><div className="kpi-sub">Evaluated by faculty</div></div><div className="kpi-icon"><Award size={20} /></div></div>
        <div className="kpi-card"><div><div className="kpi-val">{stats.subjectsCount}</div><div className="kpi-lbl">Total Subjects</div><div className="kpi-sub">Active curriculum</div></div><div className="kpi-icon"><GraduationCap size={20} /></div></div>
      </div>

      <div className="grid-2">
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}><h2 style={{ fontSize: 16, margin: 0 }}>Class Timetable</h2></div>
          <div className="erp-table-wrap"><table className="erp-table">
            <thead><tr><th>Day &amp; Time</th><th>Subject</th><th>Faculty</th><th>Room</th></tr></thead>
            <tbody>
              {timetable.length === 0 ? (
                <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No timetable slots published yet.</td></tr>
              ) : (
                timetable.map((t) => (
                  <tr key={t.id}><td className="mono">{t.time}</td><td><strong>{t.subject}</strong></td><td>{t.faculty}</td><td>{t.room}</td></tr>
                ))
              )}
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>Upcoming Deadlines</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {upcoming.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>No pending assignments right now.</div>
            ) : (
              upcoming.map((u) => {
                const today = localISODate(new Date());
                const status = u.due < today ? 'Overdue' : u.due === today ? 'Due today' : `Due ${u.due}`;
                const statusClass = u.due < today ? 'badge badge-danger' : 'badge badge-warn';
                return (
                  <div key={u.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div><strong>{u.title}</strong><div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{u.subject} · Max {u.maxMarks} Marks</div></div>
                    <span className={statusClass}><Clock size={12} /> {status}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      <UpcomingCalendarWidget title="Holidays, College Events & Class Schedule" />
    </div>
  );
};

export const StudentAttendancePage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId, selectedSemesterId } = useSemester();
  const demo = isDemoProfile(profile);
  const [attTab, setAttTab] = useState<'summary' | 'absent' | 'month'>('summary');
  const [rows, setRows] = useState<Array<{ subject: string; subjectType: string; conducted: number; cancelled: number; present: number; late: number; absent: number; od: number; pct: number }>>(
    demo ? [{ subject: 'Database Management Systems', subjectType: 'theory', conducted: 24, cancelled: 1, present: 21, late: 1, absent: 2, od: 0, pct: 91.7 }] : []
  );
  const [attendanceError, setAttendanceError] = useState('');
  const [lateCountsAsPresent, setLateCountsAsPresent] = useState(true);
  const [allRecords, setAllRecords] = useState<Array<{ session_id: string; date: string; slot: number; subject: string; status: string }>>(
    demo ? [{ session_id: 's1', date: localISODate(), slot: 1, subject: 'DBMS', status: 'present' }] : []
  );
  const [missingSessions, setMissingSessions] = useState<Array<{ session_id: string; date: string; slot: number; subject: string }>>([]);
  const [calMonth, setCalMonth] = useState(() => localISODate().slice(0, 7));
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [dayPanel, setDayPanel] = useState<'attendance' | 'schedule' | 'events' | 'notices'>('attendance');
  const [daySchedule, setDaySchedule] = useState<Array<{ id: string; start_time: string; end_time?: string; room?: string; subject: string; faculty: string }>>([]);
  const [dayEvents, setDayEvents] = useState<Array<{ id: string; title: string; description: string; event_type: string; start_at: string; end_at: string }>>([]);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState('');


  useEffect(() => {
    if (demo) return;
    let cancelled = false;

    const loadAttendance = async () => {
      setAttendanceError('');
      try {
        const [sumRes, subRes, recRes, sessionRes, settingsRes] = await Promise.all([
          supabase.rpc('student_subject_attendance', { p_student_id: profile!.id, p_semester_id: selectedSemesterId || null }),
          supabase.from('subjects').select('name, subject_type'),
          fetchAllRows((from, to) => supabase.from('attendance_records').select('session_id, status, attendance_sessions(session_date, slot_number, status, teaching_assignments(class_section_id, semester_id, class_sections(program_id, semester_id), subjects(name)))').eq('student_id', profile!.id).order('session_id').range(from, to)),
          fetchAllRows((from, to) => supabase.from('attendance_sessions').select('id, session_date, slot_number, status, teaching_assignments(class_section_id, semester_id, class_sections(semester_id), subjects(name))').eq('status', 'conducted').order('session_date', { ascending: false }).range(from, to)),
          supabase.from('erp_settings').select('late_counts_as_present').eq('id', 1).maybeSingle(),
        ]);
        if (cancelled) return;
        if (recRes.error) throw recRes.error;
        if (sessionRes.error) throw sessionRes.error;
        if (settingsRes.error) throw settingsRes.error;

        const lateCountsAsPresentSetting = settingsRes.data?.late_counts_as_present ?? true;
        setLateCountsAsPresent(lateCountsAsPresentSetting);
        const typeMap = new Map<string, string>();
        (subRes.data || []).forEach((sb: any) => typeMap.set(sb.name, sb.subject_type || 'theory'));

        if (Array.isArray(sumRes.data) && !sumRes.error) {
          setRows(sumRes.data.map((r: any) => ({
            subject: r.subject_name,
            subjectType: typeMap.get(r.subject_name) || 'theory',
            conducted: Number(r.conducted_sessions || 0),
            cancelled: Number(r.cancelled_sessions || 0),
            present: Number(r.present_count || 0),
            late: Number(r.late_count || 0),
            absent: Number(r.absent_count || 0),
            od: Number(r.od_count || 0),
            pct: Number(r.percentage ?? r.attendance_pct ?? 0),
          })));
        }

        const scopedRecs = (selectedSemesterId || selectedClassSectionId)
          ? (recRes.data || []).filter((d: any) => {
              const ta = d.attendance_sessions?.teaching_assignments;
              const recSemId = ta?.semester_id || ta?.class_sections?.semester_id || null;
              if (selectedSemesterId && recSemId) return recSemId === selectedSemesterId;
              return selectedClassSectionId ? ta?.class_section_id === selectedClassSectionId : true;
            })
          : (recRes.data || []);

        const scopedSessions = (selectedSemesterId || selectedClassSectionId)
          ? (sessionRes.data || []).filter((session: any) => {
              const ta = session.teaching_assignments;
              const sessionSemId = ta?.semester_id || ta?.class_sections?.semester_id || null;
              if (selectedSemesterId && sessionSemId) return sessionSemId === selectedSemesterId;
              return selectedClassSectionId ? ta?.class_section_id === selectedClassSectionId : true;
            })
          : (sessionRes.data || []);
        const markedSessionIds = new Set(
          scopedRecs
            .filter((record: any) => record.attendance_sessions?.status === 'conducted')
            .map((record: any) => record.session_id)
        );
        setMissingSessions(scopedSessions
          .filter((session: any) => session.status === 'conducted' && !markedSessionIds.has(session.id))
          .map((session: any) => ({
            session_id: session.id,
            date: session.session_date,
            slot: Number(session.slot_number || 1),
            subject: session.teaching_assignments?.subjects?.name || 'Class',
          })));

        // Fallback for an RPC failure or non-array response. It uses the same
        // denominator and Late/OD rules as the authoritative attendance RPC.
        if (!Array.isArray(sumRes.data) || sumRes.error) {
          const bySub = new Map<string, { conducted: number; cancelled: number; present: number; late: number; absent: number; od: number }>();
          scopedRecs.forEach((d: any) => {
            const subName = d.attendance_sessions?.teaching_assignments?.subjects?.name || 'Class';
            const cur = bySub.get(subName) || { conducted: 0, cancelled: 0, present: 0, late: 0, absent: 0, od: 0 };
            if (d.attendance_sessions?.status === 'cancelled') {
              cur.cancelled += 1;
              bySub.set(subName, cur);
              return;
            }
            if (d.attendance_sessions?.status !== 'conducted') return;
            cur.conducted += 1;
            if (d.status === 'present') cur.present += 1;
            else if (d.status === 'od') cur.od += 1;
            else if (d.status === 'late') cur.late += 1;
            else if (d.status === 'absent') cur.absent += 1;
            bySub.set(subName, cur);
          });
          setRows(Array.from(bySub.entries()).map(([subject, stats]) => ({
            subject,
            subjectType: typeMap.get(subject) || 'theory',
            ...stats,
            pct: computeAttendancePct(stats.present + stats.od, stats.late, stats.conducted, lateCountsAsPresentSetting),
          })));
        }

        const all = scopedRecs
          .filter((d: any) => d.attendance_sessions?.session_date && d.attendance_sessions?.status === 'conducted')
          .map((d: any) => ({
            session_id: d.session_id,
            date: d.attendance_sessions.session_date,
            slot: Number(d.attendance_sessions.slot_number || 1),
            subject: d.attendance_sessions?.teaching_assignments?.subjects?.name || 'Class',
            status: d.status,
          }))
          .sort((a: any, b: any) => b.date.localeCompare(a.date));
        setAllRecords(all);
      } catch (error: any) {
        if (!cancelled) setAttendanceError(error?.message || 'Could not load attendance records.');
      }
    };

    void loadAttendance();
    return () => { cancelled = true; };
  }, [demo, profile?.id, selectedClassSectionId, selectedSemesterId]);

  const selectedDayRecords = useMemo(
    () => selectedCalendarDate ? allRecords.filter((record) => record.date === selectedCalendarDate) : [],
    [allRecords, selectedCalendarDate],
  );
  const calendarRecordsByDate = useMemo(() => {
    const grouped: Record<string, typeof allRecords> = {};
    allRecords.forEach((record) => {
      (grouped[record.date] ||= []).push(record);
    });
    return grouped;
  }, [allRecords]);

  useEffect(() => {
    if (!selectedCalendarDate) return;
    let cancelled = false;

    const loadSelectedDay = async () => {
      setDayLoading(true);
      setDayError('');
      if (demo) {
        setDaySchedule(
          selectedCalendarDate === localISODate()
            ? [{ id: 'demo-schedule-1', start_time: '09:30', end_time: '10:20', room: 'Room 302', subject: 'Database Management Systems', faculty: 'Dr. Ananya Rao' }]
            : [],
        );
        setDayEvents([]);
        setDayLoading(false);
        return;
      }

      const dayDate = new Date(`${selectedCalendarDate}T12:00:00`);
      const dayOfWeek = dayDate.getDay() === 0 ? 7 : dayDate.getDay();
      const dayStart = new Date(`${selectedCalendarDate}T00:00:00`).toISOString();
      const dayEnd = new Date(`${selectedCalendarDate}T23:59:59.999`).toISOString();

      try {
        const schedulePromise = selectedClassSectionId
          ? supabase
              .from('weekly_schedule_slots')
              .select('id, start_time, end_time, room, teaching_assignments!inner(class_section_id, subjects(code, name), profiles:faculty_id(full_name))')
              .eq('day_of_week', dayOfWeek)
              .eq('teaching_assignments.class_section_id', selectedClassSectionId)
              .order('start_time', { ascending: true })
          : Promise.resolve({ data: [], error: null } as any);

        const eventsPromise = supabase
          .from('calendar_events')
          .select('id, title, description, event_type, start_at, end_at, class_section_id, department_id')
          .lte('start_at', dayEnd)
          .gte('end_at', dayStart)
          .order('start_at', { ascending: true })
          .limit(100);

        const [scheduleResult, eventsResult] = await Promise.all([schedulePromise, eventsPromise]);
        if (cancelled) return;
        if (scheduleResult.error) throw scheduleResult.error;
        if (eventsResult.error) throw eventsResult.error;

        setDaySchedule((scheduleResult.data || []).map((slot: any) => ({
          id: slot.id,
          start_time: String(slot.start_time || '').slice(0, 5),
          end_time: slot.end_time ? String(slot.end_time).slice(0, 5) : '',
          room: slot.room || 'TBA',
          subject: slot.teaching_assignments?.subjects?.name || 'Class',
          faculty: slot.teaching_assignments?.profiles?.full_name || 'Faculty',
        })));

        const visibleEvents = (eventsResult.data || []).filter((event: any) =>
          (!event.class_section_id || event.class_section_id === selectedClassSectionId) &&
          (!event.department_id || event.department_id === profile?.department_id),
        );
        setDayEvents(visibleEvents as any);
      } catch (error: any) {
        if (!cancelled) setDayError(error?.message || 'Could not load this date’s schedule and notices.');
      } finally {
        if (!cancelled) setDayLoading(false);
      }
    };

    void loadSelectedDay();
    return () => { cancelled = true; };
  }, [selectedCalendarDate, selectedClassSectionId, profile?.department_id, demo]);

  const absentDays = allRecords.filter((r) => r.status === 'absent' || r.status === 'late');
  const totalConducted = rows.reduce((s, r) => s + r.conducted, 0);
  const totalCancelled = rows.reduce((s, r) => s + r.cancelled, 0);
  const totalPresent = rows.reduce((s, r) => s + r.present, 0);
  const totalLate = rows.reduce((s, r) => s + r.late, 0);
  const totalAbsent = rows.reduce((s, r) => s + r.absent, 0);
  const totalOD = rows.reduce((s, r) => s + r.od, 0);
  const overallPct = computeAttendancePct(totalPresent + totalOD, totalLate, totalConducted, lateCountsAsPresent);

  const [yrStr, moStr] = calMonth.split('-');
  const yr = Number(yrStr);
  const mo = Number(moStr) - 1;
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const firstDow = new Date(yr, mo, 1).getDay();

  return (
    <div className="erp-content">
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">My Attendance</h1>
          <p className="page-sub">Authoritative subject-wise attendance (excluding cancelled sessions) with Overall %, Absent Days &amp; Month View.</p>
        </div>
        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className={`btn ${attTab === 'summary' ? 'btn-primary' : ''}`} onClick={() => setAttTab('summary')}>Summary</button>
          <button className={`btn ${attTab === 'absent' ? 'btn-primary' : ''}`} onClick={() => setAttTab('absent')}>Absent Days ({absentDays.length})</button>
          <button className={`btn ${attTab === 'month' ? 'btn-primary' : ''}`} onClick={() => setAttTab('month')}>Month View</button>
          <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print Attendance</button>
        </div>
      </div>

      {attendanceError && <div className="card" role="alert" style={{ marginBottom: 16, borderColor: 'var(--danger)', color: 'var(--danger)' }}>Attendance could not be loaded: {attendanceError}</div>}

      <div className="kpi-grid no-print" style={{ marginBottom: 16 }}>
        <div className="kpi-card">
          <div className="kpi-label">Overall Attendance %</div>
          <div className="kpi-value" style={{ color: overallPct >= 75 ? 'var(--success)' : 'var(--danger)' }}>
            {totalConducted > 0 ? `${overallPct}%` : '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {totalPresent} P · {totalLate} L · {totalAbsent} A · {totalOD} OD ({totalConducted} sessions)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Subjects Tracked</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>{rows.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Cancelled excluded ({totalCancelled})</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Absent / Late Sessions</div>
          <div className="kpi-value" style={{ color: absentDays.length > 0 ? 'var(--warning)' : 'var(--success)' }}>{absentDays.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{overallPct >= 75 ? 'Standing: Eligible (≥ 75%)' : 'Below 75% threshold'}</div>
        </div>
      </div>

      {/* Complete A4 Print Sheet for Student Attendance (includes Overall %, Subject Table & Absent/Late Table) */}
      {missingSessions.length > 0 && (
        <div className="card no-print" style={{ marginBottom: 18 }}>
          <h3 style={{ marginTop: 0 }}>Attendance marks awaiting entry ({missingSessions.length})</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>These sessions are excluded from the percentage until an attendance mark is recorded. If the class was conducted but your mark is missing, submit a request for HOD/Admin review.</p>
          <div style={{ display: 'grid', gap: 10 }}>
            {missingSessions.slice(0, 30).map((session) => (
              <div key={session.session_id} className="student-calendar-detail-row" style={{ alignItems: 'start' }}>
                <div>
                  <strong>{session.subject}</strong>
                  <small>{session.date} · Period {session.slot}</small>
                </div>
                <AttendanceCorrectionRequestForm sessionId={session.session_id} studentId={profile!.id} currentStatus={null} compact />
              </div>
            ))}
          </div>
          {missingSessions.length > 30 && <small style={{ color: 'var(--text-muted)' }}>Showing the latest 30 sessions. Refine your semester/class selection to narrow the list.</small>}
        </div>
      )}

      <div className="print-only attendance-print-sheet">
        <div className="attendance-print-header">
          <h2 style={{ margin: 0, fontSize: '14pt' }}>Official Student Attendance Report</h2>
          <div style={{ fontSize: '9pt', marginTop: 4 }}>
            Student: <strong>{profile?.full_name}</strong> ({profile?.email}) · Printed on {new Date().toLocaleString()}
          </div>
        </div>
        <div className="attendance-print-summary">
          <div className="attendance-print-kpi">
            <div className="k-label">Overall Attendance %</div>
            <div className="k-val">{totalConducted > 0 ? `${overallPct}%` : '—'}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Conducted Sessions</div>
            <div className="k-val">{totalConducted}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Present / Late / Absent / OD</div>
            <div className="k-val">{totalPresent} / {totalLate} / {totalAbsent} / {totalOD}</div>
          </div>
          <div className="attendance-print-kpi">
            <div className="k-label">Standing</div>
            <div className="k-val">{overallPct >= 75 ? 'OK (≥75%)' : 'SHORTAGE'}</div>
          </div>
        </div>
        <h3 className="attendance-print-section">1. Subject-Wise Attendance Summary</h3>
        <table className="attendance-print-table">
          <thead>
            <tr>
              <th style={{ width: '34%' }}>Subject</th>
              <th style={{ width: '12%' }}>Type</th>
              <th style={{ width: '12%' }}>Conducted</th>
              <th style={{ width: '12%' }}>Cancelled</th>
              <th style={{ width: '17%' }}>P / L / A / OD</th>
              <th style={{ width: '13%' }}>Attendance %</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={6}>No attendance sessions recorded yet.</td></tr>
            ) : rows.map((r) => (
              <tr key={`ps-${r.subject}`}>
                <td>{r.subject}</td>
                <td>{r.subjectType.toUpperCase()}</td>
                <td>{r.conducted}</td>
                <td>{r.cancelled}</td>
                <td>{r.present} / {r.late} / {r.absent} / {r.od}</td>
                <td><strong>{r.pct}%</strong></td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={2}>Overall Attendance Total</td>
                <td>{totalConducted}</td>
                <td>{totalCancelled}</td>
                <td>{totalPresent} / {totalLate} / {totalAbsent} / {totalOD}</td>
                <td>{overallPct}%</td>
              </tr>
            </tfoot>
          )}
        </table>
        <h3 className="attendance-print-section">2. Absent &amp; Late Sessions ({absentDays.length})</h3>
        <table className="attendance-print-table">
          <thead>
            <tr>
              <th style={{ width: '18%' }}>Date</th>
              <th style={{ width: '14%' }}>Slot</th>
              <th style={{ width: '48%' }}>Subject</th>
              <th style={{ width: '20%' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {absentDays.length === 0 ? (
              <tr><td colSpan={4}>Zero absent or late sessions recorded.</td></tr>
            ) : absentDays.map((d, idx) => (
              <tr key={`pa-${d.session_id}-${idx}`}>
                <td>{d.date}</td>
                <td>Slot {d.slot}</td>
                <td>{d.subject}</td>
                <td>{d.status.toUpperCase()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {attTab === 'summary' && (
        <div className="card no-print" style={{ padding: 0, overflow: 'hidden', marginBottom: 20 }}>
          <div className="erp-table-wrap"><table className="erp-table">
            <thead><tr><th>Subject</th><th>Type</th><th>Conducted</th><th>Cancelled</th><th>Present / Late / Absent / OD</th><th>Progress</th><th>Percentage</th></tr></thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={7} style={{ color: 'var(--text-muted)' }}>No attendance sessions recorded for you yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.subject}>
                    <td style={{ fontWeight: 600 }}>{r.subject}</td>
                    <td><span className="badge">{r.subjectType.toUpperCase()}</span></td>
                    <td className="mono">{r.conducted}</td>
                    <td className="mono">{r.cancelled}</td>
                    <td className="mono">{r.present} / {r.late} / {r.absent} / {r.od}</td>
                    <td style={{ minWidth: 150 }}><div className="progress-track"><div className="progress-fill" style={{ width: `${r.pct}%` }} /></div></td>
                    <td><span className={`badge ${r.pct >= 75 ? 'badge-success' : 'badge-danger'}`}>{r.pct}%</span></td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr style={{ fontWeight: 700, background: 'var(--surface-alt)' }}>
                  <td colSpan={2}>Overall Attendance Total</td>
                  <td className="mono">{totalConducted}</td>
                  <td className="mono">{totalCancelled}</td>
                  <td className="mono">{totalPresent} / {totalLate} / {totalAbsent} / {totalOD}</td>
                  <td><div className="progress-track"><div className="progress-fill" style={{ width: `${overallPct}%` }} /></div></td>
                  <td><span className={`badge ${overallPct >= 75 ? 'badge-success' : 'badge-danger'}`}>{overallPct}%</span></td>
                </tr>
              </tfoot>
            )}
          </table></div>
        </div>
      )}

      {attTab === 'absent' && (
        <div className="card no-print" style={{ padding: 0, overflow: 'hidden', marginBottom: 20 }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>Absent &amp; Late Sessions ({absentDays.length})</div>
          <div className="erp-table-wrap"><table className="erp-table">
            <thead><tr><th>Date</th><th>Slot</th><th>Subject</th><th>Status</th></tr></thead>
            <tbody>
              {absentDays.length === 0 ? (
                <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>Zero absent or late days recorded.</td></tr>
              ) : (
                absentDays.map((d, idx) => (
                  <tr key={`${d.session_id}-${idx}`}>
                    <td className="mono">{d.date}</td>
                    <td className="mono">Slot {d.slot}</td>
                    <td style={{ fontWeight: 600 }}>{d.subject}</td>
                    <td><span className={`badge ${d.status === 'absent' ? 'badge-danger' : 'badge-warn'}`}>{d.status.toUpperCase()}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table></div>
        </div>
      )}

      {attTab === 'month' && (
        <div className="card no-print student-attendance-calendar" style={{ marginBottom: 20 }}>
          <div className="student-attendance-calendar-header">
            <div>
              <strong>Monthly Attendance Calendar</strong>
              <div className="student-calendar-legend">
                <span><i className="calendar-dot calendar-dot-present" /> Present / OD</span>
                <span><i className="calendar-dot calendar-dot-late" /> Late</span>
                <span><i className="calendar-dot calendar-dot-absent" /> Absent</span>
              </div>
            </div>
            <div className="student-calendar-month-tools">
              <button
                type="button"
                className="btn"
                aria-label="Previous month"
                onClick={() => {
                  const next = new Date(yr, mo - 1, 1);
                  setCalMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
                }}
              >‹</button>
              <input type="month" aria-label="Attendance calendar month" style={{ width: 'auto' }} value={calMonth} onChange={(e) => setCalMonth(e.target.value)} />
              <button
                type="button"
                className="btn"
                aria-label="Next month"
                onClick={() => {
                  const next = new Date(yr, mo + 1, 1);
                  setCalMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
                }}
              >›</button>
            </div>
          </div>

          <div className="student-attendance-calendar-grid">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <div key={day} className="student-calendar-weekday">{day}</div>
            ))}
            {Array.from({ length: firstDow }).map((_, index) => (
              <div key={`empty-${index}`} className="student-calendar-empty" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, index) => {
              const dayNumber = index + 1;
              const iso = `${calMonth}-${String(dayNumber).padStart(2, '0')}`;
              const records = calendarRecordsByDate[iso] || [];
              const present = records.filter((record) => record.status === 'present' || record.status === 'od').length;
              const late = records.filter((record) => record.status === 'late').length;
              const absent = records.filter((record) => record.status === 'absent').length;
              const selected = selectedCalendarDate === iso;
              const today = iso === localISODate();

              return (
                <button
                  key={iso}
                  type="button"
                  className={`student-calendar-day ${selected ? 'is-selected' : ''} ${today ? 'is-today' : ''} ${records.length ? 'has-attendance' : ''}`}
                  aria-pressed={selected}
                  aria-label={`${iso}: ${records.length} attendance sessions, ${present} present, ${late} late, ${absent} absent. Select to view details.`}
                  onClick={() => {
                    setSelectedCalendarDate(iso);
                    setDayPanel('attendance');
                  }}
                >
                  <span className="student-calendar-day-number">{dayNumber}</span>
                  {records.length > 0 ? (
                    <>
                      <span className="student-calendar-session-count">{records.length} {records.length === 1 ? 'class' : 'classes'}</span>
                      <span className="student-calendar-dots">
                        {present > 0 && <i className="calendar-dot calendar-dot-present" />}
                        {late > 0 && <i className="calendar-dot calendar-dot-late" />}
                        {absent > 0 && <i className="calendar-dot calendar-dot-absent" />}
                      </span>
                    </>
                  ) : (
                    <span className="student-calendar-no-record">—</span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedCalendarDate && (
            <section className="student-calendar-day-panel" aria-label={`Details for ${selectedCalendarDate}`}>
              <div className="student-calendar-day-panel-heading">
                <div>
                  <strong>{new Date(`${selectedCalendarDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                  <div className="student-calendar-day-summary">
                    {selectedDayRecords.length} attendance sessions recorded
                  </div>
                </div>
                <div className="student-calendar-day-picker">
                  <label htmlFor="student-day-detail-select">Show</label>
                  <select id="student-day-detail-select" value={dayPanel} onChange={(e) => setDayPanel(e.target.value as typeof dayPanel)}>
                    <option value="attendance">Attendance</option>
                    <option value="schedule">Today’s schedule</option>
                    <option value="events">Events &amp; holidays</option>
                    <option value="notices">Notices &amp; deadlines</option>
                  </select>
                </div>
              </div>

              {dayLoading ? (
                <div className="student-calendar-empty-state">Loading selected date…</div>
              ) : dayError ? (
                <div className="erp-alert erp-alert-error" role="alert">{dayError}</div>
              ) : dayPanel === 'attendance' ? (
                selectedDayRecords.length === 0 ? (
                  <div className="student-calendar-empty-state">No attendance has been recorded for this date.</div>
                ) : (
                  <div className="student-calendar-detail-list">
                    {selectedDayRecords
                      .slice()
                      .sort((a, b) => a.slot - b.slot || a.subject.localeCompare(b.subject))
                      .map((record) => (
                        <div key={record.session_id} className="student-calendar-detail-row">
                          <div>
                            <strong>{record.subject}</strong>
                            <small>Period {record.slot}</small>
                          </div>
                          <span className={`badge ${record.status === 'present' ? 'badge-success' : record.status === 'od' ? 'badge-primary' : record.status === 'late' ? 'badge-warn' : 'badge-danger'}`}>
                            {record.status === 'od' ? 'On Duty' : record.status.charAt(0).toUpperCase() + record.status.slice(1)}
                          </span>
                          <AttendanceCorrectionRequestForm sessionId={record.session_id} studentId={profile!.id} currentStatus={record.status} compact />
                        </div>
                      ))}
                  </div>
                )
              ) : dayPanel === 'schedule' ? (
                daySchedule.length === 0 ? (
                  <div className="student-calendar-empty-state">No classes are scheduled for this day.</div>
                ) : (
                  <div className="student-calendar-detail-list">
                    {daySchedule.map((slot) => (
                      <div key={slot.id} className="student-calendar-detail-row">
                        <div>
                          <strong>{slot.subject}</strong>
                          <small>{slot.faculty} · {slot.room || 'Room TBA'}</small>
                        </div>
                        <span className="badge badge-primary mono">{slot.start_time}{slot.end_time ? `–${slot.end_time}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                (() => {
                  const selectedTypeEvents = dayEvents.filter((event) =>
                    dayPanel === 'notices'
                      ? event.event_type === 'class_note'
                      : event.event_type !== 'class_note',
                  );
                  return selectedTypeEvents.length === 0 ? (
                    <div className="student-calendar-empty-state">
                      {dayPanel === 'notices' ? 'No notices or deadlines for this date.' : 'No events or holidays for this date.'}
                    </div>
                  ) : (
                    <div className="student-calendar-detail-list">
                      {selectedTypeEvents.map((event) => (
                        <div key={event.id} className="student-calendar-detail-row">
                          <div>
                            <strong>{event.title}</strong>
                            <small>{event.description || event.event_type.replace('_', ' ')}</small>
                          </div>
                          <span className="badge">{event.event_type.replace('_', ' ')}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()
              )}
            </section>
          )}
          {!selectedCalendarDate && (
            <div className="student-calendar-hint">Select a date to view its attendance, class schedule, events, or notices.</div>
          )}
        </div>
      )}

    </div>
  );
};

interface StudentAssignmentItem {
  id: string;
  title: string;
  subject: string;
  due: string;
  maxMarks: number;
  state: string;
  description?: string;
  referenceUrl?: string;
  submissionId?: string;
  submissionStatus?: string;
  marksPublished?: boolean;
  resubReqStatus?: 'pending' | 'approved' | 'rejected' | null;
  versions: Array<{ version: number; url: string; submittedAt: string }>;
}

export const StudentAssignmentsPage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId, isReadOnlyArchive } = useSemester();
  const demo = isDemoProfile(profile);
  const [assignments, setAssignments] = useState<StudentAssignmentItem[]>(
    demo ? [{ id: 'demo-a1', title: 'OS Process Scheduling Lab', subject: 'Operating Systems', due: '2026-11-22', maxMarks: 25, state: 'published', versions: [] }] : []
  );
  const [driveUrls, setDriveUrls] = useState<Record<string, string>>({});
  const [confirmedMap, setConfirmedMap] = useState<Record<string, boolean>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [iframeLoading, setIframeLoading] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<{ title: string; version: number; timestamp: string; status: string } | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [resubReasons, setResubReasons] = useState<Record<string, string>>({});
  const [showResubBox, setShowResubBox] = useState<Record<string, boolean>>({});
  const [expandedSubmitted, setExpandedSubmitted] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<StudentAssignmentItem | null>(null);

  const loadAssignments = async () => {
    if (demo) return;
    const [asgRes, subRes, reqRes] = await Promise.all([
      supabase
        .from('assignments')
        .select('id, title, description, reference_url, due_at, max_marks, state, teaching_assignments(class_section_id, class_sections(program_id), subjects(name))')
        .in('state', ['published', 'closed'])
        .order('due_at', { ascending: true }),
      supabase
        .from('submissions')
        .select('id, assignment_id, status, submission_versions(version_no, drive_url, submitted_at), evaluations(status)')
        .eq('student_id', profile!.id)
        .limit(500),
      supabase
        .from('resubmission_requests')
        .select('submission_id, status')
        .eq('student_id', profile!.id)
        .order('created_at', { ascending: false }),
    ]);

    if (asgRes.data) {
      const reqMap: Record<string, 'pending' | 'approved' | 'rejected'> = {};
      (reqRes.data || []).forEach((r: any) => {
        if (!reqMap[r.submission_id]) reqMap[r.submission_id] = r.status;
      });
      const subMap: Record<string, { id: string; status: string; marksPublished: boolean; versions: Array<{ version: number; url: string; submittedAt: string }> }> = {};
      (subRes.data || []).forEach((s: any) => {
        const vers = (s.submission_versions || [])
          .sort((a: any, b: any) => b.version_no - a.version_no)
          .map((v: any) => ({ version: v.version_no, url: v.drive_url, submittedAt: new Date(v.submitted_at).toLocaleString() }));
        const ev = Array.isArray(s.evaluations) ? s.evaluations[0] : s.evaluations;
        subMap[s.assignment_id] = {
          id: s.id,
          status: s.status,
          marksPublished: ev?.status === 'published',
          versions: vers,
        };
      });
      const scopedAsg = selectedClassSectionId
        ? asgRes.data.filter((a: any) => a.teaching_assignments?.class_section_id === selectedClassSectionId)
        : asgRes.data;
      setAssignments(
        scopedAsg.map((a: any) => {
          const sm = subMap[a.id];
          return {
            id: a.id,
            title: a.title,
            subject: a.teaching_assignments?.subjects?.name || 'Subject',
            due: localISODate(new Date(a.due_at)),
            maxMarks: Number(a.max_marks),
            state: a.state,
            description: a.description || '',
            referenceUrl: a.reference_url || '',
            submissionId: sm?.id,
            submissionStatus: sm?.status,
            marksPublished: sm?.marksPublished || false,
            resubReqStatus: sm?.id ? (reqMap[sm.id] || null) : null,
            versions: sm?.versions || [],
          };
        })
      );
    }
  };

  useEffect(() => {
    loadAssignments();
  }, [demo, profile?.id, selectedClassSectionId]);

  const handleSubmit = (e: React.FormEvent, asg: StudentAssignmentItem) => {
    e.preventDefault();
    if (isReadOnlyArchive) {
      setToast({ type: 'error', text: 'Archived semester is Read-Only. Switch to your active semester to submit assignments.' });
      return;
    }
    const parsed = parseGoogleDriveLink(driveUrls[asg.id] || '');
    if (!parsed.valid) return;
    if (!demo && submittingId === asg.id) return;
    if (!demo && !confirmedMap[asg.id]) {
      setNotice('Please review the preview and check the confirmation box before submitting.');
      return;
    }
    setPendingSubmit(asg);
  };

  const confirmAssignmentSubmit = async () => {
    const asg = pendingSubmit;
    if (!asg) return;

    if (isReadOnlyArchive) {
      setPendingSubmit(null);
      setToast({ type: 'error', text: 'Archived semester is Read-Only. Switch to your active semester to submit assignments.' });
      return;
    }

    const parsed = parseGoogleDriveLink(driveUrls[asg.id] || '');
    if (!parsed.valid || (!demo && !confirmedMap[asg.id])) {
      setPendingSubmit(null);
      setToast({ type: 'error', text: 'Please check the Drive link and review confirmation before submitting.' });
      return;
    }

    setPendingSubmit(null);
    if (demo) {
      setAssignments((prev) =>
        prev.map((item) =>
          item.id === asg.id
            ? { ...item, versions: [{ version: item.versions.length + 1, url: parsed.openUrl, submittedAt: new Date().toLocaleString() }, ...item.versions] }
            : item
        )
      );
      setPreviewId(asg.id);
      return;
    }

    setSubmittingId(asg.id);
    try {
      const { data, error } = await supabase.rpc('submit_assignment', {
        p_assignment_id: asg.id,
        p_drive_url: parsed.openUrl,
        p_drive_file_id: parsed.fileId || '',
      });
      if (error) throw error;

      const verNo = data?.version_no || asg.versions.length + 1;
      const isLate = Boolean(data?.is_late);
      setReceipt({
        title: asg.title,
        version: verNo,
        timestamp: new Date().toLocaleString(),
        status: isLate ? 'Submitted (Late)' : 'Submitted (On Time)',
      });
      setNotice(`Submitted v${verNo} for "${asg.title}" successfully!`);
      setConfirmedMap((prev) => ({ ...prev, [asg.id]: false }));
      await loadAssignments();
    } catch (err: any) {
      setNotice(`Error submitting: ${err.message}`);
      setToast({ type: 'error', text: `Submission failed: ${err.message}` });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="erp-content">
      <ToastPopup toast={toast} onClose={() => setToast(null)} />
      <div className="page-header">
        <div>
          <h1 className="page-title">My Assignments</h1>
          <p className="page-sub">Upload your PDF (under 25 MB) to Google Drive with "Anyone with the link – Commenter (Read-Only)" access, paste the link below, preview, and submit.</p>
        </div>
      </div>

      {notice && <div className="badge badge-primary" style={{ marginBottom: 14, padding: '6px 12px' }}>{notice}</div>}
      {receipt && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'var(--success)' }}>
          <strong>Submission Receipt:</strong> {receipt.title} · <span className="badge badge-success">v{receipt.version}</span> · {receipt.status} · <span className="mono">{receipt.timestamp}</span>
        </div>
      )}
      {pendingSubmit && (
        <div className="erp-confirm-backdrop" role="presentation">
          <section
            className="erp-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assignment-submit-confirm-title"
          >
            <h2 id="assignment-submit-confirm-title" style={{ margin: '0 0 8px', fontSize: 18 }}>
              {pendingSubmit.versions.length ? 'Confirm resubmission' : 'Confirm assignment submission'}
            </h2>
            <p style={{ margin: '0 0 8px', fontSize: 13.5 }}>
              Submit <strong>{pendingSubmit.title}</strong> using the Google Drive link you reviewed?
            </p>
            <p style={{ margin: '0 0 18px', color: 'var(--text-muted)', fontSize: 12.5 }}>
              {pendingSubmit.versions.length
                ? 'This will create a new submission version. Previous versions remain in your history.'
                : 'After submission, the work is locked. A resubmission may require faculty approval.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={() => setPendingSubmit(null)}>Not yet</button>
              <button type="button" className="btn btn-primary" onClick={() => void confirmAssignmentSubmit()}>
                Yes, submit
              </button>
            </div>
          </section>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {assignments.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>No assignments published by faculty yet.</div>
        ) : (
          assignments.map((asg) => {
            const rawUrl = driveUrls[asg.id] || '';
            const parsed = parseGoogleDriveLink(rawUrl);
            const showPrev = previewId === asg.id && parsed.previewUrl;
            const isClosed = asg.state !== 'published';
            const canSubmitForm = !isReadOnlyArchive && !isClosed && (asg.versions.length === 0 || asg.submissionStatus === 'resubmission_requested');
            const isLockedSubmitted = asg.versions.length > 0 && asg.submissionStatus !== 'resubmission_requested';
            const isCompactSubmitted = isLockedSubmitted && !expandedSubmitted[asg.id];
            if (isCompactSubmitted) {
              return (
                <div key={asg.id} className="card assignment-card assignment-card-submitted" style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className="badge badge-success">✅ Submitted (v{asg.versions[0].version})</span>
                      <strong style={{ fontSize: 14.5 }}>{asg.title}</strong>
                      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        {asg.subject} · Due: {asg.due} · {asg.maxMarks} marks
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {asg.versions[0]?.url && (
                        <a href={asg.versions[0].url} target="_blank" rel="noreferrer" className="btn" style={{ padding: '4px 10px', fontSize: 12 }}>
                          View File <ExternalLink size={12} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => setExpandedSubmitted((prev) => ({ ...prev, [asg.id]: true }))}
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <div key={asg.id} className={`card assignment-card ${isLockedSubmitted ? 'assignment-card-submitted' : 'assignment-card-pending'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                  <div>
                    <strong style={{ fontSize: 16 }}>{asg.title}</strong>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
                      {asg.subject} · Due: {asg.due} · Max Marks: {asg.maxMarks}
                    </div>
                    {asg.description && <div style={{ fontSize: 13, marginTop: 6 }}>{asg.description}</div>}
                    {asg.referenceUrl && <a href={asg.referenceUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, color: "var(--primary)" }}>Reference Material <ExternalLink size={12} /></a>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {isClosed && <span className="badge badge-danger">Closed by Faculty</span>}
                    <span className={`badge ${asg.versions.length ? 'badge-success' : 'badge-warn'}`}>
                      {asg.versions.length ? `✅ Submitted (v${asg.versions[0].version})` : 'Not Submitted'}
                    </span>
                    {isLockedSubmitted && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '3px 9px', fontSize: 12 }}
                        onClick={() => setExpandedSubmitted((prev) => ({ ...prev, [asg.id]: false }))}
                      >
                        Minimize
                      </button>
                    )}
                  </div>
                </div>

                {isLockedSubmitted && asg.submissionId && (
                  <div style={{ padding: 12, borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ fontSize: 13 }}>
                        <strong>{asg.marksPublished ? 'Marks Published — Submission Locked' : 'Submission Locked'}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Submitted work cannot be undone. Request faculty approval if you need to resubmit.</div>
                      </div>
                      {asg.resubReqStatus === 'pending' ? (
                        <span className="badge badge-warn">Resubmission Request Pending</span>
                      ) : isReadOnlyArchive ? (
                        <span className="badge">Archived (Read-Only)</span>
                      ) : (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setShowResubBox((prev) => ({ ...prev, [asg.id]: !prev[asg.id] }))}
                        >
                          Ask Resubmission Request
                        </button>
                      )}
                    </div>
                    {!isReadOnlyArchive && showResubBox[asg.id] && asg.resubReqStatus !== 'pending' && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const reason = (resubReasons[asg.id] || '').trim();
                          if (!reason || !asg.submissionId) return;
                          const { error } = await supabase.rpc('student_request_resubmission', {
                            p_submission_id: asg.submissionId,
                            p_reason: reason,
                          });
                          setNotice(error ? `Error: ${error.message}` : `Resubmission request sent to faculty for "${asg.title}".`);
                          setToast(error ? { type: 'error', text: `Request failed: ${error.message}` } : { type: 'success', text: `Resubmission request sent for "${asg.title}".` });
                          if (!error) {
                            setResubReasons((prev) => ({ ...prev, [asg.id]: '' }));
                            setShowResubBox((prev) => ({ ...prev, [asg.id]: false }));
                            await loadAssignments();
                          }
                        }}
                        style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}
                      >
                        <input
                          style={{ flex: 1, minWidth: 220 }}
                          value={resubReasons[asg.id] || ''}
                          onChange={(e) => setResubReasons((prev) => ({ ...prev, [asg.id]: e.target.value }))}
                          placeholder="Reason for requesting resubmission..."
                          required
                        />
                        <button type="submit" className="btn btn-primary">Send Request</button>
                      </form>
                    )}
                  </div>
                )}

                {canSubmitForm && (
                  <form onSubmit={(e) => handleSubmit(e, asg)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      <strong>Upload Requirements:</strong> File must be a <strong>PDF under 25 MB</strong> with Google Drive sharing set to <strong>Anyone with the link – Commenter (Read-Only)</strong> (so the live preview loads properly). Share <strong>individual assignment files only</strong>—never share an entire Drive folder.
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                      <div style={{ flex: 1, minWidth: 280 }}>
                        <input
                          type="url"
                          value={rawUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDriveUrls((prev) => ({ ...prev, [asg.id]: val }));
                            setConfirmedMap((prev) => ({ ...prev, [asg.id]: false }));
                            const p = parseGoogleDriveLink(val);
                            if (p.valid) { setPreviewId(asg.id); setIframeLoading(true); }
                          }}
                          placeholder="https://drive.google.com/file/d/****/view"
                          required
                        />
                      </div>
                      <button type="button" className="btn" disabled={!parsed.valid} onClick={() => { setPreviewId(previewId === asg.id ? null : asg.id); setIframeLoading(true); }}>
                        <Eye size={15} /> {previewId === asg.id ? 'Hide Preview' : 'Preview Link'}
                      </button>
                    </div>
                    {rawUrl.trim() && !parsed.valid && (
                      <div className="badge badge-danger" style={{ alignSelf: 'flex-start' }}>
                        Invalid document link. Use an HTTPS Google Drive/Docs link or a direct HTTPS .pdf, .doc, or .docx URL.
                      </div>
                    )}
                    {parsed.valid && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          style={{ width: 'auto' }}
                          checked={Boolean(confirmedMap[asg.id])}
                          onChange={(e) => setConfirmedMap((prev) => ({ ...prev, [asg.id]: e.target.checked }))}
                        />
                        <span>I have reviewed the preview and this is my final assignment.</span>
                      </label>
                    )}
                    <div>
                      <button type="submit" className="btn btn-primary" disabled={!parsed.valid || !confirmedMap[asg.id] || submittingId === asg.id}>
                        <Link2 size={15} /> {asg.versions.length ? 'Resubmit Assignment' : 'Submit Assignment'}
                      </button>
                    </div>
                  </form>
                )}

                {asg.versions.length > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>SUBMISSION VERSION HISTORY</div>
                    {asg.versions.map((v) => (
                      <div key={v.version} style={{ fontSize: 13, display: 'flex', gap: 10, alignItems: 'center', marginBottom: 4 }}>
                        <span className="badge badge-primary">v{v.version}</span>
                        <span className="mono">{v.submittedAt}</span>
                        <a href={v.url} target="_blank" rel="noreferrer">Open Drive Link</a>
                      </div>
                    ))}
                  </div>
                )}

                {showPrev && (
                  <div style={{ marginTop: 16, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                    <div style={{ padding: '8px 14px', background: 'var(--surface-alt)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <strong>Google Drive Live Preview {iframeLoading ? '(Loading...)' : ''}</strong>
                      <a href={parsed.openUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--primary)' }}>
                        Open in Google Drive <ExternalLink size={13} />
                      </a>
                    </div>
                    <iframe title={`Drive Preview ${asg.id}`} src={parsed.previewUrl || undefined} onLoad={() => setIframeLoading(false)} style={{ width: '100%', height: 420, border: 'none', background: '#fff' }} />
                    <div style={{ padding: '6px 14px', fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-alt)' }}>
                      If preview shows Download or Access Denied, ensure your file is a PDF under 25 MB and set Google Drive sharing to "Anyone with the link – Commenter or Editor", or click "Open in Google Drive" to verify.
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const StudentMarksPage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId } = useSemester();
  const demo = isDemoProfile(profile);
  const [marks, setMarks] = useState<Array<{ id: string; title: string; subject: string; obtained: number; max: number; feedback: string }>>(
    demo ? [{ id: 'm1', title: 'DBMS Assignment 01', subject: 'DBMS', obtained: 18, max: 20, feedback: 'Well-structured ER diagram.' }] : []
  );

  useEffect(() => {
    if (demo) return;
    supabase
      .from('evaluations')
      .select('id, marks_obtained, feedback, submissions!inner(student_id, assignments(title, max_marks, teaching_assignments(class_section_id, class_sections(program_id), subjects(name))))')
      .eq('submissions.student_id', profile!.id)
      .not('published_at', 'is', null)
      .order('published_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (data) {
          const scopedMarks = selectedClassSectionId
            ? data.filter((e: any) => e.submissions?.assignments?.teaching_assignments?.class_section_id === selectedClassSectionId)
            : data;
          setMarks(
            scopedMarks.map((e: any) => ({
              id: e.id,
              title: e.submissions?.assignments?.title || 'Assignment',
              subject: e.submissions?.assignments?.teaching_assignments?.subjects?.name || 'Subject',
              obtained: Number(e.marks_obtained || 0),
              max: Number(e.submissions?.assignments?.max_marks ?? 0),
              feedback: e.feedback || '',
            }))
          );
        }
      });
  }, [demo, profile?.id, selectedClassSectionId]);

  return (
    <div className="erp-content">
      <div className="page-header"><div><h1 className="page-title">Marks & Feedback</h1><p className="page-sub">Evaluations released by faculty.</p></div></div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="erp-table-wrap"><table className="erp-table">
          <thead><tr><th>Assignment</th><th>Subject</th><th>Marks</th><th>Faculty Feedback</th></tr></thead>
          <tbody>
            {marks.length === 0 ? (
              <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No marks published by faculty yet.</td></tr>
            ) : (
              marks.map((m) => (
                <tr key={m.id}>
                  <td style={{ fontWeight: 600 }}>{m.title}</td>
                  <td>{m.subject}</td>
                  <td><span className="badge badge-success">{m.obtained} / {m.max}</span></td>
                  <td>{m.feedback || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table></div>
      </div>
    </div>
  );
};
