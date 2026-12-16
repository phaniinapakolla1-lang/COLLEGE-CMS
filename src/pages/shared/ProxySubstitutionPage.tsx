import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Send, UserCheck, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { localISODate } from '../../lib/dates';
import { DEFAULT_PERIODS, fetchPeriods, Period } from '../../lib/periods';
import { isDemoProfile, supabase } from '../../lib/supabase';
import { ToastMessage, ToastPopup } from '../../components/ToastPopup';

interface TaOption {
  id: string;
  faculty_id: string;
  faculty_name: string;
  class_section_id: string;
  label: string;
}

interface SubRow {
  id: string;
  teaching_assignment_id: string;
  class_section_id: string;
  class_label: string;
  original_faculty_id: string;
  original_faculty_name: string;
  substitute_faculty_id: string;
  substitute_faculty_name: string;
  session_date: string;
  slot_number: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

export const ProxySubstitutionPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const isHodOrAdmin = profile?.role === 'admin' || profile?.role === 'hod';

  const [periods, setPeriods] = useState<Period[]>(DEFAULT_PERIODS);
  const [taOptions, setTaOptions] = useState<TaOption[]>([]);
  const [facultyList, setFacultyList] = useState<Array<{ id: string; full_name: string; role: string }>>([]);
  const [subs, setSubs] = useState<SubRow[]>([]);

  const [selectedTaId, setSelectedTaId] = useState('');
  const [selectedSubFacId, setSelectedSubFacId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => localISODate());
  const [slotNumber, setSlotNumber] = useState(1);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Active Substituted Attendance Marking Modal/Panel
  const [markingSub, setMarkingSub] = useState<SubRow | null>(null);
  const [roster, setRoster] = useState<Array<{ student_id: string; full_name: string; roll_no: string; status: 'present' | 'absent' | 'late' }>>([]);
  const [attNotes, setAttNotes] = useState('');
  const [savingAtt, setSavingAtt] = useState(false);
  const [attendancePaused, setAttendancePaused] = useState(false);
  useEffect(() => {
    if (demo) return;
    supabase.from('erp_settings').select('attendance_paused').eq('id', 1).maybeSingle().then(({ data }) => {
      if (data) setAttendancePaused(Boolean((data as any).attendance_paused));
    });
  }, [demo]);

  const loadData = async () => {
    if (demo || !profile) return;
    const [perList, taRes, facRes, subRes] = await Promise.all([
      fetchPeriods(),
      supabase.from('teaching_assignments').select('id, faculty_id, class_section_id, profiles:faculty_id(full_name), subjects(code, name), class_sections(name, section_code)'),
      supabase.from('profiles').select('id, full_name, role').in('role', ['faculty', 'hod']).eq('status', 'approved').order('full_name'),
      supabase.from('period_substitutions').select('*').order('session_date', { ascending: false }).limit(100),
    ]);

    setPeriods(perList);
    const facMap = Object.fromEntries((facRes.data || []).map((f: any) => [f.id, f.full_name]));
    setFacultyList((facRes.data || []) as Array<{ id: string; full_name: string; role: string }>);

    const mappedTa: TaOption[] = (taRes.data || []).map((t: any) => ({
      id: t.id,
      faculty_id: t.faculty_id,
      faculty_name: t.profiles?.full_name || facMap[t.faculty_id] || 'Faculty',
      class_section_id: t.class_section_id,
      label: `${t.class_sections?.name || 'Class'} · Sec ${t.class_sections?.section_code || ''} — ${t.subjects?.code || ''} ${t.subjects?.name || ''} (${t.profiles?.full_name || 'Faculty'})`,
    }));
    setTaOptions(mappedTa);

    if (!selectedTaId) {
      const firstChoice = isHodOrAdmin
        ? mappedTa[0]
        : mappedTa.find((x) => x.faculty_id !== profile.id) || mappedTa[0];
      if (firstChoice) setSelectedTaId(firstChoice.id);
    }
    if (!selectedSubFacId && isHodOrAdmin && facRes.data && facRes.data.length > 0) {
      setSelectedSubFacId(facRes.data[0].id);
    }

    const taById = Object.fromEntries(mappedTa.map((x) => [x.id, x]));
    setSubs(
      (subRes.data || []).map((s: any) => ({
        id: s.id,
        teaching_assignment_id: s.teaching_assignment_id,
        class_section_id: taById[s.teaching_assignment_id]?.class_section_id || '',
        class_label: taById[s.teaching_assignment_id]?.label || 'Class Period',
        original_faculty_id: s.original_faculty_id,
        original_faculty_name: facMap[s.original_faculty_id] || 'Faculty',
        substitute_faculty_id: s.substitute_faculty_id,
        substitute_faculty_name: facMap[s.substitute_faculty_id] || 'Substitute',
        session_date: s.session_date,
        slot_number: Number(s.slot_number),
        reason: s.reason || '',
        status: s.status,
      }))
    );
  };

  useEffect(() => {
    loadData();
  }, [demo, profile?.id]);

  const openAttendanceForSub = async (sub: SubRow) => {
    setMarkingSub(sub);
    setAttNotes('');
    let { data: enrRows, error: enrErr } = await supabase
      .from('enrollments')
      .select('student_id, profiles:student_id(full_name, student_profiles(roll_no, academic_status))')
      .eq('class_section_id', sub.class_section_id)
      .eq('is_active', true);
    if (enrErr) {
      const fb = await supabase
        .from('enrollments')
        .select('student_id, profiles:student_id(full_name, student_profiles(roll_no))')
        .eq('class_section_id', sub.class_section_id)
        .eq('is_active', true);
      enrRows = fb.data as any;
    }

    const mapped = (enrRows || [])
      .filter((e: any) => {
        const sp = Array.isArray(e.profiles?.student_profiles) ? e.profiles.student_profiles[0] : e.profiles?.student_profiles;
        return !['discontinued', 'passed_out'].includes(sp?.academic_status || 'active');
      })
      .map((e: any) => {
        const sp = Array.isArray(e.profiles?.student_profiles) ? e.profiles.student_profiles[0] : e.profiles?.student_profiles;
        return {
          student_id: e.student_id,
          full_name: e.profiles?.full_name || 'Student',
          roll_no: sp?.roll_no || '—',
          status: 'present' as const,
        };
      })
      .sort((a, b) => a.roll_no.localeCompare(b.roll_no));
    setRoster(mapped);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaId || !profile) return;
    const targetSubFac = isHodOrAdmin ? selectedSubFacId : profile.id;
    const { data, error } = await supabase.rpc('request_or_assign_substitution', {
      p_teaching_assignment_id: selectedTaId,
      p_substitute_faculty_id: targetSubFac,
      p_session_date: sessionDate,
      p_slot_number: slotNumber,
      p_reason: reason.trim(),
    });
    if (error) {
      setToast({ type: 'error', text: error.message });
    } else {
      const st = (data as any)?.status;
      setToast({
        type: 'success',
        text: st === 'approved'
          ? 'Substitute faculty assigned and approved! They can now take attendance for this substituted period.'
          : 'Substitution request sent to the class faculty for acceptance!',
      });
      setReason('');
      await loadData();
    }
  };

  return (
    <div className="erp-content">
      <ToastPopup toast={toast} onClose={() => setToast(null)} />

      <div className="page-header">
        <div>
          <h1 className="page-title">Proxy &amp; Substituted Periods</h1>
          <p className="page-sub">
            {isHodOrAdmin
              ? 'Assign a temporary substitute faculty member for any period, or review faculty-to-faculty substitution requests.'
              : 'Request to take a colleague\'s period (once they accept, mark attendance as a Substituted Period) or respond to incoming requests.'}
          </p>
        </div>
      </div>

      {/* Substituted Period Attendance Marking Panel */}
      {markingSub && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <span className="badge badge-primary" style={{ marginBottom: 4 }}>SUBSTITUTED PERIOD ATTENDANCE</span>
              <h2 style={{ fontSize: 16, margin: 0 }}>{markingSub.class_label}</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Date: {markingSub.session_date} · Period {markingSub.slot_number} · Covering for {markingSub.original_faculty_name}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => setMarkingSub(null)}>Close</button>
          </div>

          <div style={{ marginBottom: 12 }}>
            <input value={attNotes} onChange={(e) => setAttNotes(e.target.value)} placeholder="Optional topic covered during this substituted period..." />
          </div>

          <div className="erp-table-wrap" style={{ marginBottom: 14 }}>
            <table className="erp-table">
              <thead><tr><th>Roll No</th><th>Student Name</th><th>Attendance Status</th></tr></thead>
              <tbody>
                {roster.length === 0 ? (
                  <tr><td colSpan={3} style={{ color: 'var(--text-muted)' }}>No active students enrolled in this section.</td></tr>
                ) : (
                  roster.map((st) => (
                    <tr key={st.student_id}>
                      <td className="mono">{st.roll_no}</td>
                      <td style={{ fontWeight: 600 }}>{st.full_name}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {(['present', 'late', 'absent'] as const).map((statusOpt) => (
                            <button
                              key={statusOpt}
                              type="button"
                              className={`btn ${st.status === statusOpt ? (statusOpt === 'absent' ? 'btn-danger' : 'btn-primary') : ''}`}
                              style={{ padding: '4px 10px', fontSize: 12 }}
                              onClick={() => setRoster((prev) => prev.map((x) => (x.student_id === st.student_id ? { ...x, status: statusOpt } : x)))}
                            >
                              {statusOpt.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={savingAtt || roster.length === 0 || attendancePaused}
            onClick={async () => {
              setSavingAtt(true);
              const { error } = await supabase.rpc('record_substituted_attendance', {
                p_substitution_id: markingSub.id,
                p_records: roster.map((r) => ({ student_id: r.student_id, status: r.status })),
                p_notes: attNotes,
              });
              setSavingAtt(false);
              if (error) setToast({ type: 'error', text: error.message });
              else {
                setToast({ type: 'success', text: 'Attendance saved and tagged as Substituted Period!' });
                setMarkingSub(null);
              }
            }}
          >
            <ClipboardCheck size={15} /> {attendancePaused ? 'Attendance Stopped by Admin' : savingAtt ? 'Saving...' : 'Save Substituted Period Attendance'}
          </button>
        </div>
      )}

      {/* Request / Assign Form */}
      <form onSubmit={handleSubmitRequest} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end', marginBottom: 18 }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <strong style={{ fontSize: 15 }}>
            {isHodOrAdmin ? 'Assign Temporary Proxy / Substitute Faculty' : 'Request to Take Another Faculty\'s Period'}
          </strong>
        </div>
        <div style={{ gridColumn: 'span 2' }}>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Class &amp; Original Faculty *</label>
          <select value={selectedTaId} onChange={(e) => setSelectedTaId(e.target.value)} required>
            {(isHodOrAdmin ? taOptions : taOptions.filter((t) => t.faculty_id !== profile?.id)).map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>
        {isHodOrAdmin && (
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>Substitute Faculty *</label>
            <select value={selectedSubFacId} onChange={(e) => setSelectedSubFacId(e.target.value)} required>
              {facultyList.map((f) => <option key={f.id} value={f.id}>{f.full_name} ({f.role.toUpperCase()})</option>)}
            </select>
          </div>
        )}
        <div>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Date *</label>
          <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} required />
        </div>
        <div>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Period *</label>
          <select value={slotNumber} onChange={(e) => setSlotNumber(Number(e.target.value))}>
            {periods.map((p, idx) => <option key={p.id} value={idx + 1}>{p.label} ({p.start}–{p.end})</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Reason / Note</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Faculty on leave / swap" />
        </div>
        <div>
          <button type="submit" className="btn btn-primary">
            {isHodOrAdmin ? <><UserCheck size={14} /> Assign Substitute</> : <><Send size={14} /> Send Request</>}
          </button>
        </div>
      </form>

      {/* Requests & Assignments Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
          Substitution Requests &amp; Authorized Proxy Periods ({subs.length})
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead><tr><th>Date / Period</th><th>Class &amp; Subject</th><th>Original → Substitute</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {subs.length === 0 ? (
                <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No substitution requests or proxy assignments yet.</td></tr>
              ) : (
                subs.map((s) => {
                  const canApprove = s.status === 'pending' && (s.original_faculty_id === profile?.id || isHodOrAdmin);
                  const canTakeAtt = s.status === 'approved' && s.substitute_faculty_id === profile?.id;
                  return (
                    <tr key={s.id}>
                      <td className="mono">{s.session_date} · P{s.slot_number}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.class_label}</div>
                        {s.reason && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{s.reason}</div>}
                      </td>
                      <td>{s.original_faculty_name} → <strong>{s.substitute_faculty_name}</strong></td>
                      <td>
                        <span className={`badge ${s.status === 'approved' ? 'badge-success' : s.status === 'rejected' ? 'badge-danger' : 'badge-warn'}`}>
                          {s.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {canApprove && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '4px 9px', fontSize: 12 }}
                                onClick={async () => {
                                  const { error } = await supabase.rpc('respond_period_substitution', { p_substitution_id: s.id, p_decision: 'approved' });
                                  if (error) setToast({ type: 'error', text: error.message });
                                  else { setToast({ type: 'success', text: 'Accepted! Substitute can now take attendance.' }); await loadData(); }
                                }}
                              >
                                <CheckCircle2 size={13} /> Accept
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: '4px 9px', fontSize: 12 }}
                                onClick={async () => {
                                  const { error } = await supabase.rpc('respond_period_substitution', { p_substitution_id: s.id, p_decision: 'rejected' });
                                  if (error) setToast({ type: 'error', text: error.message });
                                  else { setToast({ type: 'success', text: 'Request declined.' }); await loadData(); }
                                }}
                              >
                                <XCircle size={13} /> Decline
                              </button>
                            </>
                          )}
                          {canTakeAtt && (
                            <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => openAttendanceForSub(s)}>
                              <ClipboardCheck size={13} /> Take Substituted Attendance
                            </button>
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
      </div>
    </div>
  );
};
