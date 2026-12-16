import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Mode = 'hod' | 'exam_controller' | 'admin';
interface Row {
  id: string; student_id: string; class_section_id: string; hod_recommendation: string | null;
  hod_remarks: string | null; exam_verification_status: string; exam_verification_remarks: string | null;
  student_name: string; roll_no: string; section_label: string;
}
export const PromotionGovernancePanel: React.FC<{ mode: Mode }> = ({ mode }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { decision: string; remarks: string }>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.from('enrollments')
        .select('id,student_id,class_section_id,hod_recommendation,hod_remarks,exam_verification_status,exam_verification_remarks')
        .eq('is_active', true).order('enrolled_at', { ascending: false }).limit(150);
      if (error) throw error;
      const base = data || [];
      const ids = [...new Set(base.map((r: any) => r.student_id))];
      const sectionIds = [...new Set(base.map((r: any) => r.class_section_id))];
      const [profiles, students, sections] = await Promise.all([
        ids.length ? supabase.from('profiles').select('id,full_name').in('id', ids) : Promise.resolve({ data: [], error: null } as any),
        ids.length ? supabase.from('student_profiles').select('user_id,roll_no').in('user_id', ids) : Promise.resolve({ data: [], error: null } as any),
        sectionIds.length ? supabase.from('class_sections').select('id,name,section_code,programs(code),semesters(label)').in('id', sectionIds) : Promise.resolve({ data: [], error: null } as any),
      ]);
      if (profiles.error || students.error || sections.error) throw profiles.error || students.error || sections.error;
      const pMap = new Map((profiles.data || []).map((r: any) => [r.id, r.full_name]));
      const sMap = new Map((students.data || []).map((r: any) => [r.user_id, r.roll_no]));
      const cMap = new Map((sections.data || []).map((r: any) => [r.id, `${r.programs?.code || ''} ${r.name} · ${r.section_code} ${r.semesters?.label || ''}`.trim()]));
      setRows(base.map((r: any) => ({ ...r, student_name: pMap.get(r.student_id) || 'Student', roll_no: sMap.get(r.student_id) || '—', section_label: cMap.get(r.class_section_id) || 'Section' })));
    } catch (e: any) { setNotice(e?.message || 'Could not load promotion records.'); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (row: Row) => {
    const draft = drafts[row.id] || { decision: mode === 'hod' ? row.hod_recommendation || 'recommend' : row.exam_verification_status === 'verified' ? 'verified' : 'not_verified', remarks: mode === 'hod' ? row.hod_remarks || '' : row.exam_verification_remarks || '' };
    setBusy(true); setNotice('');
    try {
      const result = mode === 'hod'
        ? await supabase.rpc('hod_set_promotion_recommendation_v1', { p_enrollment_id: row.id, p_recommendation: draft.decision, p_remarks: draft.remarks || null })
        : await supabase.rpc('exam_controller_set_promotion_verification_v1', { p_enrollment_id: row.id, p_verified: draft.decision === 'verified', p_remarks: draft.remarks || null });
      if (result.error) throw result.error;
      setNotice(mode === 'hod' ? 'Recommendation saved.' : 'Verification status saved.');
      await load();
    } catch (e: any) { setNotice(e?.message || 'Could not save.'); }
    finally { setBusy(false); }
  };
  return <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <div><h2 style={{ margin: 0, fontSize: 16, display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={17} /> {mode === 'hod' ? 'Optional Promotion Recommendation' : mode === 'exam_controller' ? 'Promotion Verification' : 'Promotion Governance Overview'}</h2>
        <small style={{ color: 'var(--text-muted)' }}>{mode === 'hod' ? 'Recommend or do not recommend, with remarks. Admin may promote directly either way.' : mode === 'exam_controller' ? 'Informational only. Verification does not block Admin promotion.' : 'Read-only status. Neither recommendation nor verification is a promotion gate.'}</small></div>
      <button type="button" className="btn" onClick={() => void load()} disabled={busy}><RefreshCw size={14} /> Refresh</button>
    </div>
    {notice && <div role="status" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{notice}</div>}
    {rows.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{busy ? 'Loading active enrollments…' : 'No active enrollment records are available.'}</div> : rows.map((row) => {
      const current = drafts[row.id] || { decision: mode === 'hod' ? row.hod_recommendation || 'recommend' : row.exam_verification_status === 'verified' ? 'verified' : 'not_verified', remarks: mode === 'hod' ? row.hod_remarks || '' : row.exam_verification_remarks || '' };
      return <div key={row.id} style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gridTemplateColumns: 'minmax(180px,1fr) minmax(150px,0.8fr) minmax(220px,1.2fr) auto', gap: 10, alignItems: 'end' }}>
        <div><strong>{row.student_name}</strong><div className="mono" style={{ fontSize: 12 }}>{row.roll_no}</div><small>{row.section_label}</small></div>
        {mode === 'admin' ? <div style={{ gridColumn: 'span 3', fontSize: 12.5 }}>
          <div><strong>HOD:</strong> {row.hod_recommendation ? row.hod_recommendation.replace('_', ' ') : 'No recommendation'}{row.hod_remarks ? ` — ${row.hod_remarks}` : ''}</div>
          <div><strong>Exam Controller:</strong> {row.exam_verification_status === 'verified' ? 'Verified' : 'Not Verified'}{row.exam_verification_remarks ? ` — ${row.exam_verification_remarks}` : ''}</div>
        </div> : <>
          <div><label className="form-label">{mode === 'hod' ? 'Recommendation' : 'Verification'}</label><select value={current.decision} onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...current, decision: e.target.value } }))}>
            {mode === 'hod' ? <><option value="recommend">Recommend</option><option value="not_recommend">Not Recommend</option></> : <><option value="not_verified">Not Verified</option><option value="verified">Verified</option></>}
          </select></div>
          <div><label className="form-label">Remarks</label><input value={current.remarks} onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...current, remarks: e.target.value } }))} placeholder="Optional remarks" /></div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(row)}><CheckCircle2 size={14} /> Save</button>
        </>}
      </div>;
    })}
  </section>;
};
