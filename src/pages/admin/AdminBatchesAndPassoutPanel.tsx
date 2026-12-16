import React, { useCallback, useEffect, useState } from 'react';
import { Archive, ArrowRight, Check, Download, GraduationCap, Info, Pencil, Printer, ShieldCheck, X } from 'lucide-react';
import { exportToCsv, localISODate, supabase } from '../../lib/supabase';
import { ToastMessage } from '../../components/ToastPopup';

interface ProgramRef {
  id: string;
  code: string;
  name: string;
  duration_years?: number;
}

interface SectionRef {
  id: string;
  name: string;
  section_code: string;
  program_id: string;
  semester_id: string;
  batch_id?: string | null;
  programs?: { code: string; name: string } | null;
  semesters?: { number: number; label: string } | null;
}

interface CollegeCodeRef {
  id: string;
  code: string;
  numeric_code?: string | null;
  name: string;
}

export interface BatchRow {
  id: string;
  program_id: string;
  college_code_id?: string | null;
  college_codes?: { code: string; numeric_code?: string | null } | null;
  label: string;
  start_year: number;
  end_year: number;
  status: 'active' | 'passed_out';
  max_completion_year?: number | null;
  passed_out_at?: string | null;
  notes?: string | null;
  programs?: { code: string; name: string; duration_years?: number } | null;
}

interface PassoutPreview {
  batch_id: string;
  batch_label: string;
  program_code: string;
  program_name: string;
  will_pass_out: number;
  will_complete_with_backlog: number;
  detained_count: number;
  students_missing_results?: number;
  warning_message?: string | null;
  total_students: number;
  students: Array<{
    user_id: string;
    roll_no: string;
    full_name: string;
    email: string;
    academic_status: string;
    backlog_count: number;
    projected_status: string;
  }>;
}

interface PassoutArchive {
  batch: {
    id: string;
    label: string;
    start_year: number;
    end_year: number;
    status: string;
    passed_out_at?: string | null;
    program_code: string;
    program_name: string;
  };
  students: Array<{
    user_id: string;
    roll_no: string;
    permanent_htn?: string | null;
    full_name: string;
    email: string;
    academic_status: string;
    graduated_at?: string | null;
    backlog_count: number;
    semesters_attended: number;
    overall_attendance_pct: number;
  }>;
}

interface BacklogStudentRow {
  user_id: string;
  roll_no: string;
  permanent_htn?: string | null;
  admission_year: number;
  academic_status: string;
  full_name: string;
  email: string;
  batch_id?: string | null;
  batch_label?: string | null;
  batch_start_year?: number | null;
  batch_end_year?: number | null;
  max_completion_year?: number | null;
  program_code?: string | null;
  program_name?: string | null;
  backlog_count: number;
  pending_subjects: Array<{ code: string; name: string; semester_number?: number | null }>;
  semesters_attended: number;
  overall_attendance_pct: number;
}

interface SemesterRef {
  id: string;
  number: number;
  label: string;
  is_active: boolean;
  academic_year_label?: string | null;
}

interface Props {
  mode: 'batches' | 'passout' | 'backlogs';
  programs: ProgramRef[];
  sections: SectionRef[];
  collegeCodes?: CollegeCodeRef[];
  semesters?: SemesterRef[];
  onOpenSemestersForBatch?: (batchId: string) => void;
  onToast: (t: ToastMessage) => void;
  onRefreshParent?: () => void;
}

export const AdminBatchesAndPassoutPanel: React.FC<Props> = ({
  mode,
  programs,
  sections,
  semesters = [],
  onOpenSemestersForBatch,
  onToast,
  onRefreshParent,
}) => {
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Create batch state
  const currentYear = new Date().getFullYear();
  const [progId, setProgId] = useState('');
  const [startYear, setStartYear] = useState<number>(currentYear);
  const [endYear, setEndYear] = useState<number>(currentYear + 2);
  const [label, setLabel] = useState(`${currentYear}-${currentYear + 2}`);
  const [notes, setNotes] = useState('');
  const [autoCreateSems, setAutoCreateSems] = useState(true);
  const [semSetupBusyId, setSemSetupBusyId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Inline edit state
  const [editId, setEditId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editStart, setEditStart] = useState<number>(currentYear);
  const [editEnd, setEditEnd] = useState<number>(currentYear + 2);
  const [editNotes, setEditNotes] = useState('');

  // Dry-run graduation preview state
  const [preview, setPreview] = useState<PassoutPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  // Section promotion state (auto-advance same/next-year section by default)
  const [fromSectionId, setFromSectionId] = useState('');
  const [toSectionId, setToSectionId] = useState('');
  const [autoAdvanceMode, setAutoAdvanceMode] = useState(true);
  const [nextSectionCode, setNextSectionCode] = useState('');
  const [nextSectionName, setNextSectionName] = useState('');
  const [fromStudents, setFromStudents] = useState<Array<{ student_id: string; full_name: string; roll_no: string }>>([]);
  const [detainedIds, setDetainedIds] = useState<Record<string, boolean>>({});
  const [promoteBusy, setPromoteBusy] = useState(false);

  // Pass-Out Archive drill-down state
  const [archive, setArchive] = useState<PassoutArchive | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);

  // Backlog Students Ledger state (post-2-year & active backlog tracking with N+2 limit)
  const [backlogRows, setBacklogRows] = useState<BacklogStudentRow[]>([]);
  const [backlogLoading, setBacklogLoading] = useState(false);
  const [backlogFilter, setBacklogFilter] = useState<'all' | 'post_course' | 'active'>('all');

  const loadBacklogLedger = useCallback(async () => {
    setBacklogLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_get_backlog_students_ledger');
      if (error) throw error;
      setBacklogRows((data || []) as BacklogStudentRow[]);
    } catch (err: any) {
      onToast({ type: 'error', text: `Could not load Backlog Students (run migration 061 in Supabase): ${err.message}` });
    } finally {
      setBacklogLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (mode === 'backlogs') {
      void loadBacklogLedger();
    }
  }, [mode, loadBacklogLedger]);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    try {
      let res = await supabase
        .from('batches')
        .select('id, program_id, label, start_year, end_year, max_completion_year, status, passed_out_at, notes, programs(code, name, duration_years)')
        .order('start_year', { ascending: false });
      if (res.error) {
        res = await supabase
          .from('batches')
          .select('id, program_id, label, start_year, end_year, max_completion_year, status, passed_out_at, notes, programs(code, name, duration_years)')
          .order('start_year', { ascending: false }) as any;
      }
      if (res.error) throw res.error;
      setBatches((res.data || []) as unknown as BatchRow[]);
    } catch (err: any) {
      onToast({ type: 'error', text: `Could not load batches (run migration 060 in Supabase): ${err.message}` });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  // Auto-calculate End Year & Batch Label when Programme or Start Year changes
  const handleProgramOrStartChange = (nextProgId: string, nextStart: number) => {
    setProgId(nextProgId);
    setStartYear(nextStart);
    const p = programs.find((x) => x.id === nextProgId);
    const dur = p?.duration_years && p.duration_years > 0 ? p.duration_years : 2;
    const calcEnd = nextStart + dur;
    setEndYear(calcEnd);
    setLabel(`${nextStart}-${calcEnd}`);
  };

  // Load active students in selected "From Section" for promotion
  useEffect(() => {
    if (!fromSectionId) {
      setFromStudents([]);
      setDetainedIds({});
      return;
    }
    (async () => {
      const { data, error } = await supabase
        .from('enrollments')
        .select('student_id, profiles:student_id(full_name, student_profiles(roll_no))')
        .eq('class_section_id', fromSectionId)
        .eq('is_active', true);
      if (error) {
        setFromStudents([]);
        setDetainedIds({});
        return;
      }
      const list = ((data || []) as any[]).map((r) => {
        const sp = Array.isArray(r.profiles?.student_profiles) ? r.profiles.student_profiles[0] : r.profiles?.student_profiles;
        return {
          student_id: r.student_id,
          full_name: r.profiles?.full_name || 'Student',
          roll_no: sp?.roll_no || '',
        };
      });
      setFromStudents(list);
      setDetainedIds({});
    })();
  }, [fromSectionId]);

  const getBatchSemesters = (b: BatchRow): SemesterRef[] => {
    const linkedSemIds = new Set(sections.filter((sec) => sec.batch_id === b.id).map((sec) => sec.semester_id));
    const y1Short = `${b.start_year}-${String(b.start_year + 1).slice(-2)}`;
    const y2Short = `${b.start_year + 1}-${String(b.end_year).slice(-2)}`;
    const y1Full = `${b.start_year}-${b.start_year + 1}`;
    const y2Full = `${b.start_year + 1}-${b.end_year}`;
    return semesters
      .filter((sem) => {
        if (linkedSemIds.has(sem.id)) return true;
        if (sem.academic_year_label && (sem.academic_year_label === b.label || sem.academic_year_label === y1Short || sem.academic_year_label === y2Short || sem.academic_year_label === y1Full || sem.academic_year_label === y2Full)) return true;
        if (sem.label && sem.label.includes(b.label)) return true;
        return false;
      })
      .sort((a, z) => a.number - z.number);
  };

  const ensureSemestersForBatch = async (batchLabel: string, sy: number, ey: number, totalSems = 4): Promise<number> => {
    const { data: ayLookup, error: ayLookupErr } = await supabase
      .from('academic_years')
      .select('id')
      .eq('label', batchLabel)
      .maybeSingle();
    if (ayLookupErr) throw ayLookupErr;
    let ayId = ayLookup?.id as string | undefined;
    if (!ayId) {
      await supabase.from('academic_years').update({ is_current: false }).eq('is_current', true);
      const { data: createdAy, error: ayErr } = await supabase
        .from('academic_years')
        .insert({
          label: batchLabel,
          start_date: `${sy}-07-01`,
          end_date: `${ey}-06-30`,
          is_current: true,
        })
        .select('id')
        .single();
      if (ayErr) throw ayErr;
      ayId = createdAy.id;
    }
    const { data: existingSems } = await supabase.from('semesters').select('number').eq('academic_year_id', ayId);
    const existingNums = new Set((existingSems || []).map((x: any) => Number(x.number)));
    const rows = Array.from({ length: totalSems }, (_, i) => i + 1)
      .filter((n) => !existingNums.has(n))
      .map((n) => ({
        academic_year_id: ayId,
        number: n,
        label: `Semester ${n} (${batchLabel})`,
        is_active: n === 1,
      }));
    if (rows.length === 0) return 0;
    const { error: insErr } = await supabase.from('semesters').insert(rows);
    if (insErr) throw insErr;
    return rows.length;
  };

  const handleSetupBatchSemesters = async (b: BatchRow) => {
    setSemSetupBusyId(b.id);
    try {
      const totalSems = Math.max(1, (b.programs?.duration_years || 2) * 2);
      const added = await ensureSemestersForBatch(b.label, b.start_year, b.end_year, totalSems);
      if (added > 0) {
        onToast({ type: 'success', text: `Created ${added} semester(s) for batch ${b.label}!` });
      } else {
        onToast({ type: 'success', text: `Semesters 1–${totalSems} already exist for batch ${b.label}.` });
      }
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Setup semesters failed: ${err.message}` });
    } finally {
      setSemSetupBusyId(null);
    }
  };

  const createBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progId || !label.trim()) {
      onToast({ type: 'error', text: 'Select a Programme and enter a Batch Label (e.g., 2026-2028).' });
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, any> = {
        program_id: progId,
        label: label.trim(),
        start_year: Number(startYear),
        end_year: Number(endYear),
        status: 'active',
        notes: notes.trim() || null,
      };
      const { error } = await supabase.from('batches').insert(payload);
      if (error) throw error;
      let semMsg = '';
      if (autoCreateSems) {
        const prog = programs.find((p) => p.id === progId);
        const semCount = Math.max(1, (prog?.duration_years || 2) * 2);
        const createdCount = await ensureSemestersForBatch(label.trim(), Number(startYear), Number(endYear), semCount);
        if (createdCount > 0) semMsg = ` Auto-created Semesters 1–${semCount}.`;
      }
      onToast({ type: 'success', text: `Batch ${label.trim()} created!${semMsg}` });
      setNotes('');
      await loadBatches();
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Create batch failed: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  const saveEditBatch = async (id: string) => {
    if (!editLabel.trim()) return;
    setBusy(true);
    try {
      const updatePayload: Record<string, any> = {
        label: editLabel.trim(),
        start_year: Number(editStart),
        end_year: Number(editEnd),
        notes: editNotes.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from('batches')
        .update(updatePayload)
        .eq('id', id);
      if (error) throw error;
      onToast({ type: 'success', text: 'Batch updated.' });
      setEditId(null);
      await loadBatches();
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Update failed: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  const runPassoutPreview = async (batchId: string) => {
    setPreviewBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_preview_batch_passout', { p_batch_id: batchId });
      if (error) throw error;
      setPreview(data as PassoutPreview);
    } catch (err: any) {
      onToast({ type: 'error', text: `Could not load preview: ${err.message}` });
    } finally {
      setPreviewBusy(false);
    }
  };

  const confirmMarkPassedOut = async (batchId: string) => {
    setPreviewBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_mark_batch_passed_out', { p_batch_id: batchId });
      if (error) throw error;
      const res = data as any;
      onToast({
        type: 'success',
        text: `Batch moved to Pass-Out Batches! Passed Out: ${res?.passed_out_count ?? 0}, With Backlog: ${res?.completed_with_backlog_count ?? 0}, Detained: ${res?.detained_count ?? 0}.`,
      });
      setPreview(null);
      await loadBatches();
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Mark Passed Out failed: ${err.message}` });
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleSelectFromSection = (secId: string) => {
    setFromSectionId(secId);
    const sec = sections.find((s) => s.id === secId);
    if (!sec) {
      setNextSectionCode('');
      setNextSectionName('');
      return;
    }
    const curSemNum = sec.semesters?.number || 1;
    const nextSemNum = curSemNum + 1;
    const nextYr = Math.max(1, Math.ceil(nextSemNum / 2));
    const isYearUpgrade = curSemNum % 2 === 0;
    const progPrefix = (sec.name || '').trim().split(/\s+/)[0] || 'Class';
    const curCode = (sec.section_code || '').trim().toUpperCase();
    setNextSectionCode(isYearUpgrade && curCode && !/^\d/.test(curCode) ? `${nextYr}${curCode}` : curCode);
    setNextSectionName(`${progPrefix} Year ${nextYr}`);
  };

  const runSectionPromotion = async () => {
    if (!fromSectionId) {
      onToast({ type: 'error', text: 'Select the current active From Section first.' });
      return;
    }
    if (!autoAdvanceMode && (!toSectionId || fromSectionId === toSectionId)) {
      onToast({ type: 'error', text: 'Choose two different sections (From Section → To Section).' });
      return;
    }
    const detainedList = Object.entries(detainedIds)
      .filter(([, checked]) => checked)
      .map(([id]) => id);
    setPromoteBusy(true);
    try {
      const { data, error } = autoAdvanceMode
        ? await supabase.rpc('admin_promote_section_auto_next', {
            p_from_section_id: fromSectionId,
            p_to_section_code: nextSectionCode.trim() || null,
            p_to_section_name: nextSectionName.trim() || null,
            p_detained_student_ids: detainedList,
          })
        : await supabase.rpc('admin_promote_section_students', {
            p_from_section_id: fromSectionId,
            p_to_section_id: toSectionId,
            p_detained_student_ids: detainedList,
          });
      if (error) throw error;
      const res = data as any;
      onToast({
        type: 'success',
        text: `Promotion complete! Promoted: ${res?.promoted_count ?? 0}, Detained (held back): ${res?.detained_count ?? 0}${res?.to_semester_label ? ` → ${res.to_semester_label} (${res.to_section_code})` : ''}. Past semester history preserved read-only.`,
      });
      setFromSectionId('');
      setToSectionId('');
      setNextSectionCode('');
      setNextSectionName('');
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Promotion failed: ${err.message}` });
    } finally {
      setPromoteBusy(false);
    }
  };

  const runRollbackPromotion = async () => {
    if (!toSectionId) {
      onToast({ type: 'error', text: 'Select the destination section in "To Section" to undo its last promotion.' });
      return;
    }
    if (!window.confirm('Undo the last promotion into the selected destination section? (Only allowed if zero attendance/submissions exist there.)')) return;
    setPromoteBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_rollback_section_promotion', { p_to_section_id: toSectionId });
      if (error) throw error;
      onToast({ type: 'success', text: `Rolled back promotion cleanly for ${(data as any)?.rolled_back_count ?? 0} student(s).` });
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Undo promotion blocked: ${err.message}` });
    } finally {
      setPromoteBusy(false);
    }
  };

  const runReopenBatch = async (batchId: string, batchLabel: string) => {
    const typed = window.prompt(`Type the exact batch label "${batchLabel}" to confirm reopening this passed-out batch:`);
    if (typed === null) return;
    if (typed.trim() !== batchLabel.trim()) {
      onToast({ type: 'error', text: `Reopen cancelled: typed label did not match "${batchLabel}".` });
      return;
    }
    const reason = window.prompt('Reason for reopening this passed-out batch (stored in audit log):', 'Admin correction');
    if (reason === null) return;
    setArchiveBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_reopen_batch', {
        p_batch_id: batchId,
        p_confirm_label: typed.trim(),
        p_reason: reason.trim() || 'Admin correction',
      });
      if (error) throw error;
      onToast({ type: 'success', text: `Batch ${batchLabel} reopened (${(data as any)?.restored_students ?? 0} student(s) restored to Active).` });
      setArchive(null);
      await loadBatches();
      onRefreshParent?.();
    } catch (err: any) {
      onToast({ type: 'error', text: `Reopen failed: ${err.message}` });
    } finally {
      setArchiveBusy(false);
    }
  };

  const openPassoutArchive = async (batchId: string) => {
    setArchiveBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_get_passout_batch_archive', { p_batch_id: batchId });
      if (error) throw error;
      setArchive(data as PassoutArchive);
    } catch (err: any) {
      onToast({ type: 'error', text: `Could not open archive: ${err.message}` });
    } finally {
      setArchiveBusy(false);
    }
  };

  const exportArchiveCsv = () => {
    if (!archive) return;
    const header = ['Hall Ticket No.', 'Student Name', 'Email', 'Batch', 'Programme', 'Final Status', 'Backlogs', 'Semesters Attended', 'Overall Attendance %', 'Graduated At'];
    const rows = archive.students.map((s) => [
      s.permanent_htn || s.roll_no || '',
      s.full_name || '',
      s.email || '',
      archive.batch.label,
      archive.batch.program_code,
      s.academic_status,
      String(s.backlog_count ?? 0),
      String(s.semesters_attended ?? 0),
      String(s.overall_attendance_pct ?? 0),
      s.graduated_at ? new Date(s.graduated_at).toLocaleDateString() : '',
    ]);
    exportToCsv(`PassOut_Batch_${archive.batch.program_code}_${archive.batch.label}.csv`, header, rows);
  };

  const activeBatches = batches.filter((b) => b.status === 'active');
  const passoutBatches = batches.filter((b) => b.status === 'passed_out');

  if (mode === 'backlogs') {
    const postCourseCount = backlogRows.filter((r) => r.academic_status === 'completed_with_backlog').length;
    const activeBacklogCount = backlogRows.filter((r) => r.academic_status !== 'completed_with_backlog').length;
    const visibleBacklogs = backlogRows.filter((r) => {
      if (backlogFilter === 'post_course') return r.academic_status === 'completed_with_backlog';
      if (backlogFilter === 'active') return r.academic_status !== 'completed_with_backlog';
      return true;
    });

    const exportBacklogCsv = () => {
      const header = ['Hall Ticket No.', 'Student Name', 'Original Batch', 'Admission Year', 'Programme', 'Max Completion (N+2)', 'Status', 'Backlog Count', 'Pending Subjects', 'Overall Attendance %'];
      const rows = visibleBacklogs.map((r) => [
        r.roll_no || '',
        r.permanent_htn || '',
        r.full_name || '',
        r.batch_label || String(r.admission_year || ''),
        String(r.admission_year || ''),
        r.program_code || '',
        String(r.max_completion_year || (r.admission_year ? r.admission_year + 4 : '')),
        r.academic_status,
        String(r.backlog_count ?? 0),
        (r.pending_subjects || []).map((s) => `${s.code} ${s.name}`).join('; '),
        String(r.overall_attendance_pct ?? 0),
      ]);
      exportToCsv(`Backlog_Students_Register_${localISODate()}.csv`, header, rows);
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <GraduationCap size={18} color="#d97706" /> Backlog Students Register (Original Batch &amp; N+2 Tracking)
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                Students who finished their 2-year programme with pending backlogs stay cleanly isolated here with their original admission batch, join year, OU <strong>N+2</strong> max completion deadline, pending papers, and full attendance history. Once their final supplementary paper is marked <strong>PASS</strong>, they automatically move to <strong>Pass-Out Batches</strong>.
              </p>
            </div>
            <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={exportBacklogCsv} disabled={visibleBacklogs.length === 0}>
                <Download size={14} /> Export CSV
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={14} /> Print Backlog Register (A4)
              </button>
            </div>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className={`btn ${backlogFilter === 'all' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setBacklogFilter('all')}>
              All Backlog Students ({backlogRows.length})
            </button>
            <button type="button" className={`btn ${backlogFilter === 'post_course' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setBacklogFilter('post_course')}>
              Post-2-Year Course Completed ({postCourseCount})
            </button>
            <button type="button" className={`btn ${backlogFilter === 'active' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setBacklogFilter('active')}>
              Currently Active w/ Backlogs ({activeBacklogCount})
            </button>
          </div>

          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Roll No / HTN</th>
                  <th>Student Name</th>
                  <th>Original Batch (Joined)</th>
                  <th>Programme</th>
                  <th>Max Completion (N+2)</th>
                  <th>Status</th>
                  <th>Pending Papers</th>
                  <th>Overall Att.</th>
                </tr>
              </thead>
              <tbody>
                {backlogLoading ? (
                  <tr><td colSpan={8} style={{ color: 'var(--text-muted)' }}>Loading backlog students...</td></tr>
                ) : visibleBacklogs.length === 0 ? (
                  <tr><td colSpan={8} style={{ color: 'var(--text-muted)' }}>No students with pending backlogs in this filter.</td></tr>
                ) : (
                  visibleBacklogs.map((r) => {
                    const maxYr = r.max_completion_year || (r.admission_year ? r.admission_year + 4 : null);
                    const expired = maxYr ? new Date().getFullYear() > maxYr : false;
                    return (
                      <tr key={r.user_id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{r.roll_no}</div>
                          {r.permanent_htn && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>HTN: {r.permanent_htn}</div>}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.full_name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.email}</div>
                        </td>
                        <td>
                          <strong>{r.batch_label || '—'}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Joined {r.admission_year} · {r.semesters_attended} sem(s)</div>
                        </td>
                        <td>{r.program_code || '—'}</td>
                        <td>
                          <span className={`badge ${expired ? 'badge-danger' : 'badge-info'}`}>
                            Up to {maxYr || '—'}{expired ? ' (Expired)' : ''}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${r.academic_status === 'completed_with_backlog' ? 'badge-warn' : 'badge-info'}`}>
                            {r.academic_status === 'completed_with_backlog' ? 'Course Completed (Backlog)' : r.academic_status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {(r.pending_subjects || []).length === 0 ? (
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.backlog_count} pending</span>
                            ) : (
                              r.pending_subjects.map((sub, idx) => (
                                <span key={`${r.user_id}-${sub.code}-${idx}`} className="badge badge-danger" style={{ fontSize: 11 }}>
                                  {sub.code}{sub.semester_number ? ` (S${sub.semester_number})` : ''}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td>{r.overall_attendance_pct}%</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'passout') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Archive size={18} color="var(--primary)" /> Pass-Out Batches (Admin-Only Historical Archive)
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                Completed batches are automatically hidden from Faculty &amp; HOD active views while all historical attendance, marks, and graduation records stay permanently preserved here for Admin audits &amp; Pass-Out roster archives.
              </p>
            </div>
          </div>

          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Pass-Out Batch</th>
                  <th>Programme</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>Passed-Out Date</th>
                  <th>Archive Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>Loading pass-out batches...</td></tr>
                ) : passoutBatches.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                      No pass-out batches yet. Once a batch finishes its final semester, use <strong>Batches → Preview Pass-Out</strong> to archive it here.
                    </td>
                  </tr>
                ) : (
                  passoutBatches.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 700 }}>{b.label}</td>
                      <td>{b.programs ? `${b.programs.code} — ${b.programs.name}` : '—'}</td>
                      <td>{b.start_year} to {b.end_year}</td>
                      <td><span className="badge badge-success">Passed Out</span></td>
                      <td>{b.passed_out_at ? new Date(b.passed_out_at).toLocaleDateString() : '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            disabled={archiveBusy}
                            onClick={() => openPassoutArchive(b.id)}
                          >
                            <ShieldCheck size={14} /> View Historical Archive
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            disabled={archiveBusy}
                            onClick={() => runReopenBatch(b.id, b.label)}
                          >
                            Reopen Batch
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {archive && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0 }}>
                  Pass-Out Ledger: {archive.batch.program_code} ({archive.batch.label})
                </h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {archive.batch.program_name} · {archive.students.length} student(s) · Read-Only Historical Record
                </div>
              </div>
              <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={exportArchiveCsv}>
                  <Download size={14} /> Export Pass-Out Roster CSV
                </button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={14} /> Print Archive (A4)
                </button>
                <button type="button" className="btn" onClick={() => setArchive(null)}>
                  <X size={14} /> Close
                </button>
              </div>
            </div>

            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Permanent HTN</th>
                    <th>Student Name</th>
                    <th>Pass-Out Batch</th>
                    <th>Final Status</th>
                    <th>Pending Backlogs</th>
                    <th>Semesters</th>
                    <th>Overall Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {archive.students.length === 0 ? (
                    <tr><td colSpan={8} style={{ color: 'var(--text-muted)' }}>No students tagged to this batch.</td></tr>
                  ) : (
                    archive.students.map((s) => (
                      <tr key={s.user_id}>
                        <td style={{ fontWeight: 600 }}>{s.roll_no}</td>
                        <td>{s.permanent_htn || '—'}</td>
                        <td>{s.full_name}</td>
                        <td>{archive.batch.label}</td>
                        <td>
                          <span
                            className={`badge ${
                              s.academic_status === 'passed_out'
                                ? 'badge-success'
                                : s.academic_status === 'completed_with_backlog'
                                ? 'badge-warn'
                                : 'badge-danger'
                            }`}
                          >
                            {s.academic_status === 'passed_out'
                              ? 'Passed Out'
                              : s.academic_status === 'completed_with_backlog'
                              ? 'Completed (Backlog)'
                              : s.academic_status}
                          </span>
                        </td>
                        <td>{s.backlog_count}</td>
                        <td>{s.semesters_attended}</td>
                        <td>{s.overall_attendance_pct}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Guided Create Batch Card */}
      <div className="card">
        <h3 style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <GraduationCap size={18} color="var(--primary)" /> Create Academic Batch
        </h3>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'rgba(59, 130, 246, 0.1)',
            border: '1px solid rgba(59, 130, 246, 0.28)',
            fontSize: 12.5,
            marginBottom: 14,
          }}
        >
          <Info size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <strong>How to build batches:</strong> Create one batch for each programme and intake. The same batch can be used by AURI and AURR; campus is selected later when creating sections. For 2-year PG programmes (<strong>MBA / MCA</strong>, 4 semesters), select the Programme and enter the admission Start Year (e.g., <code>2026</code>). End Year (<code>2028</code>) and Batch Label (<code>2026-2028</code>) auto-fill based on programme duration. Next year&apos;s intake becomes <code>2027-2029</code>.
          </span>
        </div>

        <form onSubmit={createBatch} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Programme *</label>
            <select value={progId} onChange={(e) => handleProgramOrStartChange(e.target.value, startYear)} required>
              <option value="">Select Programme...</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name} ({p.duration_years || 2} yrs)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Start Year *</label>
            <input
              type="number"
              min={2000}
              max={2100}
              value={startYear}
              onChange={(e) => handleProgramOrStartChange(progId, Number(e.target.value) || currentYear)}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>End Year *</label>
            <input
              type="number"
              min={2000}
              max={2100}
              value={endYear}
              onChange={(e) => {
                const ey = Number(e.target.value) || startYear + 2;
                setEndYear(ey);
                setLabel(`${startYear}-${ey}`);
              }}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Batch Label *</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="2026-2028" required />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Notes (Optional)</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g., Regular Intake" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving...' : '+ Add Batch'}
          </button>
          <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer', marginTop: 2 }}>
            <input type="checkbox" checked={autoCreateSems} onChange={(e) => setAutoCreateSems(e.target.checked)} style={{ width: 'auto' }} />
            <span><strong>Auto-create Semesters 1–{(programs.find((p) => p.id === progId)?.duration_years || 2) * 2}</strong> for this batch immediately (integrated with Tab 3 · Academic Years &amp; Semesters)</span>
          </label>
        </form>
      </div>

      {/* Active Batches List with Edit & Dry-Run Graduation Preview */}
      <div className="card">
        <h3 style={{ margin: '0 0 10px' }}>Active Batches ({activeBatches.length})</h3>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Batch Label</th>
                <th>Programme</th>
                <th>Years (Max N+2)</th>
                <th>Semesters</th>
                <th>Status</th>
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeBatches.length === 0 ? (
                <tr><td colSpan={7} style={{ color: 'var(--text-muted)' }}>No active batches created yet.</td></tr>
              ) : (
                activeBatches.map((b) => {
                  const isEditing = editId === b.id;
                  return (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 700 }}>
                        {isEditing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} style={{ width: 130 }} />
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>{b.label}</span>
                          </div>
                        )}
                      </td>
                      <td>{b.programs ? `${b.programs.code} — ${b.programs.name}` : '—'}</td>
                      <td>
                        {isEditing ? (
                          <div style={{ display: 'flex', gap: 4 }}>
                            <input type="number" value={editStart} onChange={(e) => setEditStart(Number(e.target.value))} style={{ width: 76 }} />
                            <input type="number" value={editEnd} onChange={(e) => setEditEnd(Number(e.target.value))} style={{ width: 76 }} />
                          </div>
                        ) : (
                          `${b.start_year} – ${b.end_year} (Max ${b.max_completion_year ?? b.end_year + 2})`
                        )}
                      </td>
                      <td>
                        {(() => {
                          const bSems = getBatchSemesters(b);
                          const expected = Math.max(1, (b.programs?.duration_years || 2) * 2);
                          return (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                              {bSems.length > 0 ? (
                                bSems.map((sem) => (
                                  <span key={sem.id} className={`badge ${sem.is_active ? 'badge-success' : ''}`} style={{ fontSize: 11 }}>
                                    S{sem.number}
                                  </span>
                                ))
                              ) : (
                                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>None</span>
                              )}
                              {bSems.length < expected && (
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '2px 7px', fontSize: 11 }}
                                  disabled={semSetupBusyId === b.id}
                                  onClick={() => void handleSetupBatchSemesters(b)}
                                >
                                  {semSetupBusyId === b.id ? '…' : `⚡ Setup S1–${expected}`}
                                </button>
                              )}
                              {onOpenSemestersForBatch && (
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '2px 7px', fontSize: 11 }}
                                  onClick={() => onOpenSemestersForBatch(b.id)}
                                >
                                  View →
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td><span className="badge badge-info">Active</span></td>
                      <td>
                        {isEditing ? <input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} /> : b.notes || '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => saveEditBatch(b.id)} disabled={busy}>
                                <Check size={13} /> Save
                              </button>
                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditId(null)}>
                                <X size={13} /> Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '4px 8px', fontSize: 12 }}
                                onClick={() => {
                                  setEditId(b.id);
                                  setEditLabel(b.label);
                                  setEditStart(b.start_year);
                                  setEditEnd(b.end_year);
                                  setEditNotes(b.notes || '');
                                }}
                              >
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '4px 10px', fontSize: 12 }}
                                disabled={previewBusy}
                                onClick={() => runPassoutPreview(b.id)}
                              >
                                <Archive size={13} /> Preview Pass-Out
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dry-Run Graduation Preview Panel */}
        {preview && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              borderRadius: 12,
              border: '1px solid rgba(16, 185, 129, 0.45)',
              background: 'rgba(16, 185, 129, 0.08)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <strong style={{ fontSize: 14.5 }}>
                  Dry-Run Pass-Out Preview: {preview.program_code} ({preview.batch_label})
                </strong>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3 }}>
                  Total Students: <strong>{preview.total_students}</strong> · Will Pass Out (0 Backlogs): <strong style={{ color: '#10b981' }}>{preview.will_pass_out}</strong> · Completed with Backlog: <strong style={{ color: '#d97706' }}>{preview.will_complete_with_backlog}</strong> · Detained: <strong>{preview.detained_count}</strong>
                </div>
                {preview.warning_message && (
                  <div style={{ marginTop: 8, padding: '6px 10px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.5)', fontSize: 12.5, fontWeight: 600, color: '#b45309' }}>
                    ⚠️ {preview.warning_message}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-primary" disabled={previewBusy} onClick={() => confirmMarkPassedOut(preview.batch_id)}>
                  <Check size={14} /> Confirm &amp; Mark Batch Passed Out
                </button>
                <button type="button" className="btn" onClick={() => setPreview(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section Promotion Tool (Immutable History + Detained Exclusion) */}
      <div className="card">
        <h3 style={{ margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ArrowRight size={18} color="var(--primary)" /> Promote Class Section to Next Semester
        </h3>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)' }}>
          Promotes active students into the next semester&apos;s section while locking their previous semester enrollment as Read-Only history (zero data deleted). Check any <strong>Detained</strong> students below to hold them back while keeping their original admission batch.
        </p>

        <div style={{ marginBottom: 10 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={autoAdvanceMode} onChange={(e) => setAutoAdvanceMode(e.target.checked)} style={{ width: 'auto' }} />
            <span><strong>Auto-Advance to Next Semester</strong> (auto-creates destination section if needed; supports Year 1 → Year 2 section rename like A → 2A / A1 → B1)</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>From Section (Current Active)</label>
            <select value={fromSectionId} onChange={(e) => handleSelectFromSection(e.target.value)}>
              <option value="">Select source section...</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · Sec {s.section_code} {s.semesters ? `— ${s.semesters.label}` : ''}
                </option>
              ))}
            </select>
          </div>
          {autoAdvanceMode ? (
            <>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Next Class Label (Auto)</label>
                <input value={nextSectionName} onChange={(e) => setNextSectionName(e.target.value)} placeholder="e.g. MCA Year 1 or Year 2" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Next Section Code (Same or Year-2 Rename)</label>
                <input value={nextSectionCode} onChange={(e) => setNextSectionCode(e.target.value.toUpperCase())} placeholder="e.g. A, 2A, B1" />
              </div>
            </>
          ) : (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>To Section (Existing Destination)</label>
              <select value={toSectionId} onChange={(e) => setToSectionId(e.target.value)}>
                <option value="">Select destination section...</option>
                {sections
                  .filter((s) => s.id !== fromSectionId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · Sec {s.section_code} {s.semesters ? `— ${s.semesters.label}` : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={promoteBusy || !fromSectionId || (!autoAdvanceMode && !toSectionId)}
              onClick={runSectionPromotion}
            >
              {promoteBusy ? 'Promoting...' : `Promote ${Math.max(0, fromStudents.length - Object.values(detainedIds).filter(Boolean).length)} Student(s)`}
            </button>
            <button
              type="button"
              className="btn"
              disabled={promoteBusy || !toSectionId}
              onClick={runRollbackPromotion}
              title="Safely undo last promotion into the selected To Section (blocked if attendance/submissions already exist)"
            >
              Undo Last Promotion
            </button>
          </div>
        </div>

        {fromStudents.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Optional: Mark Detained Students to Exclude from Promotion ({fromStudents.length} active in source section)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxHeight: 160, overflowY: 'auto' }}>
              {fromStudents.map((st) => (
                <label
                  key={st.student_id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    fontSize: 12,
                    cursor: 'pointer',
                    background: detainedIds[st.student_id] ? 'rgba(239, 68, 68, 0.14)' : 'var(--bg-muted)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(detainedIds[st.student_id])}
                    onChange={(e) => setDetainedIds((prev) => ({ ...prev, [st.student_id]: e.target.checked }))}
                  />
                  <span>{st.roll_no ? `${st.roll_no} · ` : ''}{st.full_name}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
