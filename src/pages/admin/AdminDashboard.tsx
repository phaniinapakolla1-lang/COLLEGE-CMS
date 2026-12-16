import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BookOpen, CalendarCheck, CheckSquare, ChevronLeft,
  ChevronRight, ExternalLink, GraduationCap, RefreshCw, Search,
  ShieldAlert, UserPlus, Users
} from 'lucide-react';
import { localISODate } from '../../lib/dates';
import { useAuth } from '../../contexts/AuthContext';
import { fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { UpcomingCalendarWidget } from '../../components/UpcomingCalendarWidget';
import { PromotionGovernancePanel } from '../../components/PromotionGovernancePanel';
import { UserRole } from '../../types/erp';
import { buildStudentDirectorySearchFilter } from '../../lib/postgrestSearch';

const PAGE_SIZE = 10;

type PendingUser = { id: string; name: string; email: string; requested: UserRole };
type DepartmentSummary = { id: string; code: string; name: string; faculty: number; students: number; subjects: number };
type DirectoryStudent = { id: string; name: string; email: string; roll_no: string; dept: string; class_label: string };
type TodaySectionAttendance = { sectionId: string; label: string; sessions: number; present: number; absent: number; od: number; total: number };

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'hod', label: 'HOD' },
  { value: 'exam_controller', label: 'Exam Controller' },
  { value: 'onboarding_staff', label: 'Onboarding Staff' },
  { value: 'admin', label: 'Admin' },
];

export const AdminDashboard: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [counts, setCounts] = useState(
    demo
      ? { students: 640, faculty: 42, pending: 12, sessionsToday: 18, departments: 4, classes: 12 }
      : { students: 0, faculty: 0, pending: 0, sessionsToday: 0, departments: 0, classes: 0 }
  );
  const [lifecycle, setLifecycle] = useState(
    demo
      ? { active: 590, passed_out: 38, detained: 6, backlog: 4, discontinued: 2 }
      : { active: 0, passed_out: 0, detained: 0, backlog: 0, discontinued: 0 }
  );
  const [todayClassAtt, setTodayClassAtt] = useState<TodaySectionAttendance[]>([]);
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [deptStats, setDeptStats] = useState<DepartmentSummary[]>([]);
  const [students, setStudents] = useState<DirectoryStudent[]>([]);
  const [studentSearchInput, setStudentSearchInput] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [directoryPage, setDirectoryPage] = useState(0);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [dashboardLoading, setDashboardLoading] = useState(!demo);
  const [directoryLoading, setDirectoryLoading] = useState(!demo);
  const [dashboardError, setDashboardError] = useState('');
  const [directoryError, setDirectoryError] = useState('');
  const [dashNotice, setDashNotice] = useState('');
  const [actionBusyId, setActionBusyId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [attendancePaused, setAttendancePaused] = useState(false);
  const [attendancePauseReason, setAttendancePauseReason] = useState('');
  const [pauseBusy, setPauseBusy] = useState(false);

  const loadDashboard = async () => {
    if (demo) return;
    setDashboardLoading(true);
    setDashboardError('');
    const today = localISODate();
    try {
      const [stProfRes, spStatusRes, fac, pend, sessCountRes, deptsRes, clsRes, pendListRes, summaryRes, erpSetRes] = await Promise.all([
        fetchAllRows((from, to) => supabase.from('profiles').select('id').eq('role', 'student').eq('status', 'approved').range(from, to)),
        fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, academic_status').range(from, to)),
        supabase.from('profiles').select('id', { count: 'exact', head: true }).in('role', ['faculty', 'hod']).eq('status', 'approved'),
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('attendance_sessions').select('id', { count: 'exact', head: true }).eq('session_date', today).eq('status', 'conducted'),
        supabase.from('departments').select('id', { count: 'exact', head: true }),
        supabase.from('class_sections').select('id', { count: 'exact', head: true }),
        supabase.from('profiles').select('id, full_name, email, role').eq('status', 'pending').order('created_at', { ascending: false }).limit(8),
        supabase.from('v_v55_admin_department_summary').select('department_id, department_code, department_name, faculty_count, student_count, subject_count').order('department_code'),
        supabase.from('erp_settings').select('attendance_paused, attendance_pause_reason').eq('id', 1).maybeSingle(),
      ]);
      if (!erpSetRes.error && erpSetRes.data) {
        setAttendancePaused(Boolean((erpSetRes.data as any).attendance_paused));
        setAttendancePauseReason((erpSetRes.data as any).attendance_pause_reason || '');
      }
      const spStatusMap = new Map<string, string>(
        ((spStatusRes.data || []) as any[]).map((r) => [r.user_id, r.academic_status || 'active'])
      );
      let activeStudentCount = 0;
      const lc = { active: 0, passed_out: 0, detained: 0, backlog: 0, discontinued: 0 };
      ((stProfRes.data || []) as any[]).forEach((row) => {
        const status = spStatusMap.get(row.id) || 'active';
        if (status === 'passed_out') lc.passed_out += 1;
        else if (status === 'discontinued') lc.discontinued += 1;
        else if (status === 'detained') { lc.detained += 1; activeStudentCount += 1; }
        else if (status === 'completed_with_backlog') { lc.backlog += 1; activeStudentCount += 1; }
        else { lc.active += 1; activeStudentCount += 1; }
      });
      setLifecycle(lc);
      const failed = [fac, pend, sessCountRes, deptsRes, clsRes, pendListRes, summaryRes].find((r) => r.error);
      if (failed?.error) setDashboardError(`Some dashboard information could not be loaded: ${failed.error.message}`);
      setCounts({
        students: activeStudentCount,
        faculty: fac.count || 0,
        pending: pend.count || 0,
        sessionsToday: sessCountRes.count || 0,
        departments: deptsRes.count || 0,
        classes: clsRes.count || 0,
      });
      // Non-blocking isolated loader for Today's Class-Wise Attendance
      try {
        const todaySessRes = await supabase
          .from('attendance_sessions')
          .select('id, teaching_assignments(class_section_id, class_sections(name, section_code, semesters(label)))')
          .eq('session_date', today)
          .eq('status', 'conducted');
        const todaySessions = (todaySessRes.data || []) as any[];
        if (!todaySessRes.error && todaySessions.length > 0) {
          const sessIds = todaySessions.map((x) => x.id);
          const recRes = await supabase.from('attendance_records').select('session_id, status').in('session_id', sessIds);
          const sessSecMap = new Map<string, { sectionId: string; label: string }>();
          const agg = new Map<string, TodaySectionAttendance>();
          todaySessions.forEach((sRow) => {
            const ta = Array.isArray(sRow.teaching_assignments) ? sRow.teaching_assignments[0] : sRow.teaching_assignments;
            const cs = Array.isArray(ta?.class_sections) ? ta.class_sections[0] : ta?.class_sections;
            const secId = ta?.class_section_id || 'unknown';
            const semLabel = cs?.semesters?.label ? ` (${cs.semesters.label})` : '';
            const label = cs ? `${cs.name} · Sec ${cs.section_code}${semLabel}` : 'Unassigned Section';
            sessSecMap.set(sRow.id, { sectionId: secId, label });
            if (!agg.has(secId)) agg.set(secId, { sectionId: secId, label, sessions: 0, present: 0, absent: 0, od: 0, total: 0 });
            agg.get(secId)!.sessions += 1;
          });
          (recRes.data || []).forEach((r: any) => {
            const info = sessSecMap.get(r.session_id);
            if (!info) return;
            const bucket = agg.get(info.sectionId);
            if (!bucket) return;
            bucket.total += 1;
            if (r.status === 'od') bucket.od += 1;
            else if (r.status === 'present' || r.status === 'late') bucket.present += 1;
            else bucket.absent += 1;
          });
          setTodayClassAtt(Array.from(agg.values()).sort((a, b) => a.label.localeCompare(b.label)));
        } else {
          setTodayClassAtt([]);
        }
      } catch {
        setTodayClassAtt([]);
      }
      if (pendListRes.data) {
        setPending(pendListRes.data.map((u: any) => ({
          id: u.id,
          name: u.full_name || 'New applicant',
          email: u.email || '',
          requested: u.role as UserRole,
        })));
      }
      if (summaryRes.data) {
        setDeptStats(summaryRes.data.map((d: any) => ({
          id: d.department_id,
          code: d.department_code,
          name: d.department_name,
          faculty: Number(d.faculty_count || 0),
          students: Number(d.student_count || 0),
          subjects: Number(d.subject_count || 0),
        })));
      }
    } catch (err: any) {
      setDashboardError(err?.message || 'Dashboard could not be loaded. Please try again.');
    } finally {
      setDashboardLoading(false);
    }
  };

  const loadStudentDirectory = async () => {
    if (demo) return;
    setDirectoryLoading(true);
    setDirectoryError('');
    const from = directoryPage * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    try {
      let query = supabase
        .from('v_student_directory')
        .select('student_id, full_name, email, roll_no, department_name, class_name, section_code, semester_label, status', { count: 'exact' })
        .eq('status', 'approved')
        .order('full_name', { ascending: true })
        .range(from, to);
      const filter = buildStudentDirectorySearchFilter(studentQuery);
      if (filter) query = query.or(filter);
      const { data, count, error } = await query;
      if (error) throw error;
      setDirectoryTotal(count || 0);
      setStudents((data || []).map((s: any) => ({
        id: s.student_id,
        name: s.full_name || 'Student',
        email: s.email || '',
        roll_no: s.roll_no || '—',
        dept: s.department_name || 'Unassigned',
        class_label: s.class_name
          ? `${s.class_name} · Sec ${s.section_code}${s.semester_label ? ` (${s.semester_label})` : ''}`
          : 'Not enrolled',
      })));
    } catch (err: any) {
      setDirectoryError(err?.message || 'Student directory could not be loaded.');
      setStudents([]);
      setDirectoryTotal(0);
    } finally {
      setDirectoryLoading(false);
    }
  };

  useEffect(() => { void loadDashboard(); }, [demo, refreshKey]);
  useEffect(() => { void loadStudentDirectory(); }, [demo, studentQuery, directoryPage, refreshKey]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDirectoryPage(0);
      setStudentQuery(studentSearchInput.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [studentSearchInput]);

  const handleQuickDecision = async (id: string, decision: 'approved' | 'rejected', role: UserRole) => {
    if (demo || actionBusyId) return;
    setActionBusyId(id);
    setDashNotice('');
    try {
      const { error } = await supabase.rpc('admin_review_registration_v55', {
        p_user_id: id,
        p_decision: decision,
        p_role: role,
      });
      if (error) throw error;
      setDashNotice(`Registration ${decision} successfully. The decision was recorded in the audit log.`);
      await loadDashboard();
    } catch (err: any) {
      setDashboardError(err?.message || 'The registration could not be updated.');
    } finally {
      setActionBusyId('');
    }
  };

  const pageCount = Math.max(1, Math.ceil(directoryTotal / PAGE_SIZE));
  const firstVisible = directoryTotal === 0 ? 0 : directoryPage * PAGE_SIZE + 1;
  const lastVisible = Math.min(directoryTotal, (directoryPage + 1) * PAGE_SIZE);

  return (
    <div className="erp-content admin-dashboard">
      <section className="dashboard-hero admin-hero">
        <div className="dashboard-hero-copy">
          <span className="dashboard-eyebrow"><ShieldAlert size={14} /> ADMINISTRATOR WORKSPACE</span>
          <h1>Welcome back, {profile?.full_name?.split(' ')[0] || 'Admin'}</h1>
          <p>Here is your college at a glance. Review important updates and manage academic operations from one place.</p>
          <div className="dashboard-hero-meta">
            <span><CalendarCheck size={14} /> {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <span className="dashboard-live-dot" />
            <span>{demo ? 'Sample preview data' : 'Live institutional overview'}</span>
          </div>
        </div>
        <div className="dashboard-hero-actions">
          <button className="btn hero-refresh-btn" onClick={() => setRefreshKey((v) => v + 1)} disabled={dashboardLoading || directoryLoading}>
            <RefreshCw size={15} className={dashboardLoading || directoryLoading ? 'spin' : ''} /> Refresh
          </button>
          <Link to="/admin/users?action=add" className="btn btn-primary hero-primary-action"><UserPlus size={16} /> Add a User</Link>
          <Link to="/admin/academic" className="btn hero-secondary-action"><BookOpen size={16} /> Academic Setup</Link>
          <Link to="/admin/reports" className="btn hero-secondary-action"><ShieldAlert size={16} /> Reports &amp; Issues</Link>
          <Link to="/admin/oversight" className="btn hero-secondary-action"><ExternalLink size={15} /> Audit &amp; Exports</Link>
          <button
            type="button"
            className="btn"
            disabled={pauseBusy || demo}
            style={{
              background: attendancePaused ? '#16a34a' : '#dc2626',
              color: '#fff',
              borderColor: attendancePaused ? '#15803d' : '#b91c1c',
              fontWeight: 700,
            }}
            onClick={async () => {
              const nextState = !attendancePaused;
              let reason: string | null = null;
              if (nextState) {
                reason = window.prompt('STOP ALL ATTENDANCE college-wide? Enter reason (e.g., Holiday, Exams, Audit):', 'Attendance stopped by Admin');
                if (reason === null) return;
              } else if (!window.confirm('Resume college-wide attendance marking for all Faculty?')) {
                return;
              }
              setPauseBusy(true);
              try {
                const { error } = await supabase.rpc('admin_toggle_universal_attendance_stop', { p_paused: nextState, p_reason: reason });
                if (error) {
                  setDashboardError(`Could not update Universal Attendance Stop (run Migration 066 first): ${error.message}`);
                } else {
                  setAttendancePaused(nextState);
                  setAttendancePauseReason(nextState ? (reason || 'Stopped by Admin') : '');
                  setDashNotice(nextState ? `Universal Attendance STOPPED college-wide (${reason || 'Stopped by Admin'}).` : 'Universal Attendance RESUMED for all Faculty.');
                }
              } finally {
                setPauseBusy(false);
              }
            }}
          >
            {attendancePaused ? '▶ Resume Attendance' : '🛑 Stop All Attendance'}
          </button>
        </div>
        <div className="hero-decoration hero-decoration-one" />
        <div className="hero-decoration hero-decoration-two" />
      </section>

      {attendancePaused && (
        <div className="erp-alert erp-alert-error" role="alert">
          <ShieldAlert size={17} />
          <span><strong>Universal Attendance is STOPPED college-wide:</strong> {attendancePauseReason || 'Paused by Admin'}. Faculty cannot mark or save attendance until resumed.</span>
        </div>
      )}
      {dashboardError && <div className="erp-alert erp-alert-error" role="alert"><ShieldAlert size={17} /><span>{dashboardError}</span><button className="btn btn-sm" onClick={() => setRefreshKey((v) => v + 1)}>Try again</button></div>}
      {dashNotice && <div className="erp-alert erp-alert-success" role="status"><CheckSquare size={17} /><span>{dashNotice}</span></div>}

      <section className="metric-grid" aria-label="Institution overview">
        <Link to="/admin/users" className="metric-card metric-blue">
          <div className="metric-topline"><span className="metric-icon"><GraduationCap size={19} /></span><span className="metric-link-hint"><ArrowRight size={15} /></span></div>
          <div className="metric-value">{dashboardLoading ? '—' : counts.students.toLocaleString()}</div>
          <div className="metric-label">Approved students</div>
          <div className="metric-foot">Across {counts.classes} configured classes</div>
        </Link>
        <Link to="/admin/users" className="metric-card metric-violet">
          <div className="metric-topline"><span className="metric-icon"><Users size={19} /></span><span className="metric-link-hint"><ArrowRight size={15} /></span></div>
          <div className="metric-value">{dashboardLoading ? '—' : counts.faculty.toLocaleString()}</div>
          <div className="metric-label">Faculty &amp; HODs</div>
          <div className="metric-foot">Across {counts.departments} departments</div>
        </Link>
        <Link to="/admin/users" className="metric-card metric-amber">
          <div className="metric-topline"><span className="metric-icon"><ShieldAlert size={19} /></span><span className="metric-link-hint"><ArrowRight size={15} /></span></div>
          <div className="metric-value">{dashboardLoading ? '—' : counts.pending.toLocaleString()}</div>
          <div className="metric-label">Pending approvals</div>
          <div className="metric-foot">Registrations waiting for review</div>
        </Link>
        <div className="metric-card metric-teal">
          <div className="metric-topline"><span className="metric-icon"><CheckSquare size={19} /></span><span className="metric-static-hint">TODAY</span></div>
          <div className="metric-value">{dashboardLoading ? '—' : counts.sessionsToday.toLocaleString()}</div>
          <div className="metric-label">Attendance sessions</div>
          <div className="metric-foot">Recorded across the college today</div>
        </div>
      </section>

      <section className="card" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>STUDENT LIFECYCLE</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link to="/admin/users" className="badge badge-success" style={{ textDecoration: 'none' }}>Active: {lifecycle.active}</Link>
          <Link to="/admin/academic" className="badge badge-primary" style={{ textDecoration: 'none' }}>Passed Out: {lifecycle.passed_out}</Link>
          <Link to="/admin/users" className="badge badge-warn" style={{ textDecoration: 'none' }}>Detained: {lifecycle.detained}</Link>
          <Link to="/admin/academic" className="badge badge-info" style={{ textDecoration: 'none' }}>Backlog: {lifecycle.backlog}</Link>
          <Link to="/admin/users" className="badge badge-danger" style={{ textDecoration: 'none' }}>Discontinued: {lifecycle.discontinued}</Link>
        </div>
      </section>

      {todayClassAtt.length > 0 && (
        <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong style={{ fontSize: 15 }}>Today&apos;s Class-Wise Attendance (From Faculty Marking)</strong>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Live summary across all periods marked today</div>
            </div>
            <Link to="/attendance-reports" className="panel-link">Full Attendance Reports <ArrowRight size={14} /></Link>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Class / Section</th>
                  <th>Periods Marked</th>
                  <th>Present</th>
                  <th>OD</th>
                  <th>Absent</th>
                  <th>Present %</th>
                </tr>
              </thead>
              <tbody>
                {todayClassAtt.map((row) => {
                  const pct = row.total > 0 ? Math.round(((row.present + row.od) / row.total) * 100) : 0;
                  return (
                    <tr key={row.sectionId}>
                      <td style={{ fontWeight: 600 }}>{row.label}</td>
                      <td className="mono">{row.sessions}</td>
                      <td><span className="badge badge-success">{row.present}</span></td>
                      <td><span className="badge badge-info">{row.od}</span></td>
                      <td><span className="badge badge-danger">{row.absent}</span></td>
                      <td className="mono" style={{ fontWeight: 700 }}>{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="dashboard-section-grid">
        <div className="card dashboard-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">NEEDS ATTENTION</span><h2>Registration approvals</h2><p>Check new account requests before giving access.</p></div>
            <Link to="/admin/users" className="panel-link">All users <ArrowRight size={14} /></Link>
          </div>
          {dashboardLoading ? <div className="panel-empty"><span className="loading-spinner" /> Loading registration requests…</div> : pending.length === 0 ? (
            <div className="panel-empty"><span className="empty-icon"><CheckSquare size={20} /></span><strong>You're all caught up</strong><span>No registrations are waiting for review.</span></div>
          ) : (
            <div className="approval-list">
              {pending.map((u) => (
                <div className="approval-row" key={u.id}>
                  <div className="approval-avatar">{u.name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}</div>
                  <div className="approval-person"><strong>{u.name}</strong><span>{u.email}</span></div>
                  <div className="approval-controls">
                    <select aria-label={`Requested role for ${u.name}`} value={u.requested} onChange={(e) => setPending((p) => p.map((x) => x.id === u.id ? { ...x, requested: e.target.value as UserRole } : x))}>
                      {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <div className="approval-actions">
                      <button className="btn btn-primary btn-sm" disabled={actionBusyId === u.id || Boolean(actionBusyId)} onClick={() => handleQuickDecision(u.id, 'approved', u.requested)}>{actionBusyId === u.id ? 'Saving…' : 'Approve'}</button>
                      <button className="btn btn-quiet btn-sm" disabled={actionBusyId === u.id || Boolean(actionBusyId)} onClick={() => handleQuickDecision(u.id, 'rejected', u.requested)}>Reject</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card dashboard-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">ACADEMIC STRUCTURE</span><h2>Department overview</h2><p>Quick view of people and subjects in each department.</p></div>
            <Link to="/admin/academic" className="panel-link">Manage <ArrowRight size={14} /></Link>
          </div>
          {dashboardLoading ? <div className="panel-empty"><span className="loading-spinner" /> Loading departments…</div> : deptStats.length === 0 ? (
            <div className="panel-empty"><span className="empty-icon"><BookOpen size={20} /></span><strong>No departments yet</strong><span>Start by creating your first department and programme.</span><Link to="/admin/academic" className="btn btn-primary btn-sm">Open Academic Setup</Link></div>
          ) : (
            <div className="department-list">
              {deptStats.map((d) => {
                const totalPeople = d.faculty + d.students;
                const studentShare = totalPeople ? Math.round((d.students / totalPeople) * 100) : 0;
                return <div className="department-row" key={d.id}>
                  <div className="department-mark">{d.code.slice(0, 2).toUpperCase()}</div>
                  <div className="department-info"><div><strong>{d.name}</strong><span>{d.code}</span></div><div className="department-progress"><i style={{ width: `${studentShare}%` }} /></div><small>{d.students} students · {d.faculty} faculty · {d.subjects} subjects</small></div>
                  <span className="department-count">{totalPeople}</span>
                </div>;
              })}
            </div>
          )}
        </div>
      </section>

      {!demo && (
        <section className="card dashboard-directory">
          <div className="panel-heading directory-heading">
            <div><span className="panel-kicker">PEOPLE DIRECTORY</span><h2>Find a student</h2><p>Search by student name, roll number or registered email.</p></div>
            <div className="directory-tools">
              <label className="directory-search"><Search size={16} /><input aria-label="Search students" placeholder="Search students…" value={studentSearchInput} onChange={(e) => setStudentSearchInput(e.target.value)} /><kbd>⌕</kbd></label>
              <span className="directory-total">{directoryTotal.toLocaleString()} students</span>
            </div>
          </div>
          {directoryError && <div className="erp-alert erp-alert-error" role="alert">{directoryError}</div>}
          <div className="directory-table-wrap">
            <table className="erp-table directory-table">
              <thead><tr><th>Student</th><th>Department</th><th>Class / Section</th><th /></tr></thead>
              <tbody>
                {directoryLoading ? <tr><td colSpan={4}><div className="table-loading"><span className="loading-spinner" /> Loading students…</div></td></tr> : students.length === 0 ? (
                  <tr><td colSpan={4}><div className="table-empty"><strong>No students found</strong><span>{studentQuery ? 'Try a different name, roll number or email.' : 'Approved student records will appear here.'}</span></div></td></tr>
                ) : students.map((s) => (
                  <tr key={s.id}>
                    <td><div className="directory-student"><span className="directory-student-avatar">{s.name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}</span><span><strong>{s.name}</strong><small>{s.roll_no} · {s.email}</small></span></div></td>
                    <td>{s.dept}</td>
                    <td>{s.class_label}</td>
                    <td><Link to={`/students/${s.id}`} className="directory-open-link">View profile <ExternalLink size={13} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="directory-pagination">
            <span>Showing {firstVisible}–{lastVisible} of {directoryTotal}</span>
            <div><button className="btn btn-sm" disabled={directoryPage === 0 || directoryLoading} onClick={() => setDirectoryPage((p) => Math.max(0, p - 1))}><ChevronLeft size={15} /> Previous</button><span className="page-indicator">Page {directoryPage + 1} of {pageCount}</span><button className="btn btn-sm" disabled={directoryPage + 1 >= pageCount || directoryLoading} onClick={() => setDirectoryPage((p) => Math.min(pageCount - 1, p + 1))}>Next <ChevronRight size={15} /></button></div>
          </div>
        </section>
      )}

      {!demo && <PromotionGovernancePanel mode="admin" />}
      <UpcomingCalendarWidget title="College-wide events & important dates" />
    </div>
  );
};
