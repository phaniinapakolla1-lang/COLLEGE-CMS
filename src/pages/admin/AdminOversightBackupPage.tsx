import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, History } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { exportAttendanceWorkbookXlsx } from '../../lib/attendanceReportUtils';
import { fetchCachedErpBranding } from '../../lib/dbCache';

export const AdminOversightBackupPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [integrity, setIntegrity] = useState({ missingRoll: 0, unenrolled: 0, unassignedDept: 0 });
  const [logs, setLogs] = useState<Array<{ id: string; time: string; text: string }>>(demo ? [{ id: 'l1', time: 'Demo', text: 'Demo audit log entry.' }] : []);
  const [exportError, setExportError] = useState('');
  const [exportBusy, setExportBusy] = useState('');

  useEffect(() => {
    if (demo) return;
    supabase.from('v_student_directory').select('roll_no, department_name, class_name').eq('status', 'approved').then(({ data }) => {
      if (data) setIntegrity({ missingRoll: data.filter((r: any) => !r.roll_no).length, unenrolled: data.filter((r: any) => !r.class_name).length, unassignedDept: data.filter((r: any) => !r.department_name).length });
    });
    supabase.from('audit_logs').select('id, action, table_name, reason, created_at').order('created_at', { ascending: false }).limit(10).then(({ data }) => {
      if (data) setLogs(data.map((d: any) => ({ id: d.id, time: new Date(d.created_at).toLocaleString(), text: `${d.action} on ${d.table_name}${d.reason ? ` (${d.reason})` : ''}` })));
    });
  }, [demo]);

  const runExport = async (kind: 'students' | 'faculty' | 'marks' | 'submissions' | 'drive', format: 'csv' | 'xlsx' = 'csv') => {
    setExportError(''); setExportBusy(`${kind}-${format}`);
    try {
      const emit = async (fileStem: string, title: string, headers: string[], rows: Array<Array<string | number>>) => {
        if (format === 'xlsx') {
          const brand = await fetchCachedErpBranding();
          await exportAttendanceWorkbookXlsx({
            fileName: `${fileStem}.xlsx`,
            collegeName: brand?.college_name || 'College ERP',
            reportTitle: title,
            filterSummary: 'Admin Oversight Export',
            headers,
            rows,
          });
        } else {
          exportToCsv(`${fileStem}.csv`, headers, rows);
        }
      };
      if (demo) {
        await emit(`college-${kind}-demo`, `Demo ${kind}`, ['Name', 'Email'], [['Demo User', 'demo@college.edu']]);
        return;
      }
      if (kind === 'students') {
        const [{ data, error }, spHtn] = await Promise.all([
          fetchAllRows((from, to) => supabase.from('v_student_directory').select('student_id, roll_no, full_name, email, department_code, department_name, class_name, section_code, semester_label, admission_year, status').eq('status', 'approved').order('roll_no').range(from, to)),
          fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, permanent_htn').range(from, to)),
        ]);
        if (error) throw error;
        const htnMap = Object.fromEntries((spHtn.data || []).map((x: any) => [x.user_id, x.permanent_htn || '']));
        await emit('college-students', 'Student Records', ['Hall Ticket No.','Name','Email','Department Code','Department','Programme / Class','Section','Semester','Admission Year','Status'], (data || []).map((r: any) => [r.roll_no || htnMap[r.student_id] || '', r.full_name, r.email, r.department_code || '', r.department_name || '', r.class_name || '', r.section_code || '', r.semester_label || '', r.admission_year || '', r.status]));
      } else if (kind === 'faculty') {
        const { data, error } = await fetchAllRows((from, to) => supabase.from('profiles').select('id, full_name, email, mobile, status, department_id, departments(code, name), faculty_profiles(employee_id, designation)').in('role', ['faculty','hod']).order('full_name').range(from, to));
        if (error) throw error;
        await emit('college-faculty', 'Faculty Records', ['Employee ID','Name','Email','Mobile','Designation','Department Code','Department','Status'], (data || []).map((r: any) => [r.faculty_profiles?.employee_id || '',r.full_name,r.email,r.mobile || '',r.faculty_profiles?.designation || '',r.departments?.code || '',r.departments?.name || '',r.status]));
      } else if (kind === 'marks') {
        const { data, error } = await fetchAllRows((from, to) => supabase.from('exam_results').select('marks_obtained, max_marks, pass_marks, status, is_published, profiles:student_id(full_name, email, student_profiles(roll_no)), subjects(code, name), exam_cycles(title, semester_label)').order('updated_at', { ascending: false }).range(from, to));
        if (error) throw error;
        await emit('college-internal-exam-outcomes', 'Internal Exam PASS/FAIL Records', ['Roll No','Student','Email','Exam','Semester','Subject Code','Subject','Marks','Maximum Marks','Pass Marks','Result','Published'], (data || []).map((r: any) => [r.profiles?.student_profiles?.roll_no || '',r.profiles?.full_name || '',r.profiles?.email || '',r.exam_cycles?.title || '',r.exam_cycles?.semester_label || '',r.subjects?.code || '',r.subjects?.name || '',r.marks_obtained ?? '',r.max_marks,r.pass_marks,r.status,r.is_published ? 'Yes' : 'No']));
      } else if (kind === 'submissions') {
        const { data, error } = await fetchAllRows((from, to) => supabase.from('submissions').select('status, updated_at, assignments!inner(title, teaching_assignments(subjects(name))), profiles:student_id(full_name, email, student_profiles(roll_no)), submission_versions(version_no, submitted_at, is_late, drive_url, drive_file_id)').order('updated_at', { ascending: false }).range(from, to));
        if (error) throw error;
        const rows = (data || []).flatMap((r: any) => {
          const sp = Array.isArray(r.profiles?.student_profiles) ? r.profiles.student_profiles[0] : r.profiles?.student_profiles;
          const versions = r.submission_versions?.length ? r.submission_versions : [null];
          return versions.map((version: any) => {
            const driveUrl = version?.drive_url || (version?.drive_file_id ? `https://drive.google.com/open?id=${encodeURIComponent(version.drive_file_id)}` : '');
            return [sp?.roll_no || '', r.profiles?.full_name || '', r.profiles?.email || '', r.assignments?.title || '', r.assignments?.teaching_assignments?.subjects?.name || '', r.status, version?.version_no ?? '', version?.submitted_at || '', version?.drive_file_id || '', driveUrl];
          });
        });
        await emit('college-assignment-submissions-drive-links', 'Assignment Submissions & Drive Links', ['Hall Ticket No.','Student','Email','Assignment','Subject','Submission Status','Version','Submitted At','Drive File ID','Drive URL'], rows);
      } else {
        const [subVerRes, resRes] = await Promise.all([
          fetchAllRows((from, to) => supabase.from('submission_versions').select('submission_id, version_no, drive_file_id, drive_url, submitted_at').order('submitted_at', { ascending: false }).range(from, to)),
          fetchAllRows((from, to) => supabase.from('learning_resources').select('id, title, resource_url, created_at').order('created_at', { ascending: false }).range(from, to)),
        ]);
        if (subVerRes.error) throw subVerRes.error;
        if (resRes.error) throw resRes.error;
        const driveRows: any[][] = [];
        (subVerRes.data || []).forEach((v: any) => {
          const url = v.drive_url || (v.drive_file_id ? `https://drive.google.com/open?id=${encodeURIComponent(v.drive_file_id)}` : '');
          if (url) driveRows.push(['Assignment Submission', `Version ${v.version_no ?? 1}`, v.submission_id || '', v.drive_file_id || '', url, v.submitted_at || '']);
        });
        (resRes.data || []).forEach((lr: any) => {
          if (lr.resource_url) driveRows.push(['Learning Resource', lr.title || 'Resource', lr.id || '', '', lr.resource_url, lr.created_at || '']);
        });
        await emit('college-google-drive-file-links', 'Google Drive File Index', ['Source Type','Title / Version','Linked Record ID','Drive File ID','Drive URL','Created / Submitted At'], driveRows);
      }
    } catch (error: any) {
      setExportError(`Export failed: ${error?.message || 'Unknown error'}`);
    } finally { setExportBusy(''); }
  };

  const exportCards = [
    { id: 'students' as const, title: 'Student records', detail: 'Approved student roster, roll numbers, department, class, semester and admission year.' },
    { id: 'faculty' as const, title: 'Faculty records', detail: 'Faculty and HOD contact, employee ID, designation and department.' },
    { id: 'marks' as const, title: 'Internal exam PASS/FAIL records', detail: 'Staff-only internal PASS/FAIL/ABSENT backlog records used for supplementary hall ticket generation.' },
    { id: 'submissions' as const, title: 'Assignment submissions & Drive links', detail: 'Submission status, versions, submitted dates, file names and direct Google Drive links.' },
    { id: 'drive' as const, title: 'Google Drive file index', detail: 'Drive file names, linked record IDs and direct Drive links. Files themselves are not downloaded.' },
  ];

  return <div className="erp-content">
    <div className="page-header"><div><h1 className="page-title">Oversight, Audit History & Exports</h1><p className="page-sub">Export important academic records and Google Drive references. CSV files open in Excel.</p></div></div>
    <div className="card" role="note" style={{ marginBottom: 14, padding: 12, border: '1px solid var(--warning)', fontSize: 13 }}>These are selected data exports, not a full database, Authentication, Storage and deployment backup. Follow the <a href="https://github.com/phaniinapakolla1-lang/COLLEGE-CMS/blob/feature/erp-critical-gap-fixes-2026-12-19/docs/OPERATIONS_BACKUP_AND_RESTORE.md" target="_blank" rel="noreferrer">Backup &amp; Restore Runbook</a> for recovery planning.</div>
    {exportError && <div className="badge badge-danger" style={{ marginBottom: 12, padding: '8px 12px' }}>{exportError}</div>}
    <div className="grid-2">
      {exportCards.map((item) => <div className="card" key={item.id}>
        <h2 style={{ fontSize: 16.5, margin: '0 0 8px' }}>{item.title}</h2><p style={{ fontSize: 14, color: 'var(--text-muted)', minHeight: 42 }}>{item.detail}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn btn-primary" disabled={!!exportBusy} onClick={() => void runExport(item.id, 'xlsx')}><FileSpreadsheet size={15} /> {exportBusy === `${item.id}-xlsx` ? 'Preparing…' : 'Export Excel (.xlsx)'}</button><button className="btn" disabled={!!exportBusy} onClick={() => void runExport(item.id, 'csv')}><Download size={15} /> {exportBusy === `${item.id}-csv` ? 'Preparing…' : 'Export CSV'}</button></div>
      </div>)}
      <div className="card"><h2 style={{ fontSize: 16.5, margin: '0 0 10px' }}>Data Integrity Monitor</h2><div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
        <div>Approved students missing Roll No: <span className={`badge ${integrity.missingRoll > 0 ? 'badge-warn' : 'badge-success'}`}>{integrity.missingRoll}</span></div>
        <div>Approved students not enrolled in a Class/Section: <span className={`badge ${integrity.unenrolled > 0 ? 'badge-warn' : 'badge-success'}`}>{integrity.unenrolled}</span></div>
        <div>Approved students without Department: <span className={`badge ${integrity.unassignedDept > 0 ? 'badge-warn' : 'badge-success'}`}>{integrity.unassignedDept}</span></div>
      </div></div>
    </div>
    <div className="card" style={{ marginTop: 18 }}><h2 style={{ fontSize: 16.5, margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}><History size={17} /> Recent Audit History</h2>
      <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 8 }}>{logs.length === 0 ? <div>No audit history recorded yet.</div> : logs.map((l) => <div key={l.id}><strong>{l.time}</strong> — {l.text}</div>)}</div>
    </div>
  </div>;
};
