import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Mode = 'hod' | 'exam_controller' | 'admin';
interface Row {
  id: string;
  student_id: string;
  class_section_id: string;
  hod_recommendation: string | null;
  hod_remarks: string | null;
  exam_verification_status: string;
  exam_verification_remarks: string | null;
  student_name: string;
  roll_no: string;
  section_label: string;
}

interface PromotionGovernancePanelProps {
  mode: Mode;
  sectionId?: string;
}

export const PromotionGovernancePanel: React.FC<PromotionGovernancePanelProps> = ({ mode, sectionId }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { decision: string; remarks: string }>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [adminExpanded, setAdminExpanded] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setNotice('');
    try {
      let enrollmentQuery = supabase.from('enrollments')
        .select('id,student_id,class_section_id,hod_recommendation,hod_remarks,exam_verification_status,exam_verification_remarks')
        .eq('is_active', true);

      if (sectionId) enrollmentQuery = enrollmentQuery.eq('class_section_id', sectionId);

      const { data, error } = await enrollmentQuery
        .order('enrolled_at', { ascending: false })
        .limit(150);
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
      const cMap = new Map((sections.data || []).map((r: any) => [
        r.id,
        `${r.programs?.code || ''} ${r.name} · ${r.section_code} ${r.semesters?.label || ''}`.trim(),
      ]));

      setRows(base.map((r: any) => ({
        ...r,
        student_name: pMap.get(r.student_id) || 'Student',
        roll_no: sMap.get(r.student_id) || '—',
        section_label: cMap.get(r.class_section_id) || 'Section',
      })));
    } catch (e: any) {
      setNotice(e?.message || 'Could not load promotion records.');
    } finally {
      setBusy(false);
    }
  }, [sectionId]);

  useEffect(() => {
    if (mode === 'admin') {
      if (adminExpanded) void load();
      return;
    }
    void load();
  }, [adminExpanded, load, mode]);

  const save = async (row: Row) => {
    const draft = drafts[row.id] || {
      decision: mode === 'hod'
        ? row.hod_recommendation || 'recommend'
        : row.exam_verification_status === 'verified' ? 'verified' : 'not_verified',
      remarks: mode === 'hod' ? row.hod_remarks || '' : row.exam_verification_remarks || '',
    };

    setBusy(true);
    setNotice('');
    try {
      const result = mode === 'hod'
        ? await supabase.rpc('hod_set_promotion_recommendation_v1', {
            p_enrollment_id: row.id,
            p_recommendation: draft.decision,
            p_remarks: draft.remarks || null,
          })
        : await supabase.rpc('exam_controller_set_promotion_verification_v1', {
            p_enrollment_id: row.id,
            p_verified: draft.decision === 'verified',
            p_remarks: draft.remarks || null,
          });

      if (result.error) throw result.error;
      setNotice(mode === 'hod' ? 'Recommendation saved.' : 'Verification status saved.');
      await load();
    } catch (e: any) {
      setNotice(e?.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const rowList = rows.length === 0 ? (
    <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '8px 0' }}>
      {busy ? 'Loading students…' : 'No active student records found for this section.'}
    </div>
  ) : rows.map((row) => {
    const current = drafts[row.id] || {
      decision: mode === 'hod'
        ? row.hod_recommendation || 'recommend'
        : row.exam_verification_status === 'verified' ? 'verified' : 'not_verified',
      remarks: mode === 'hod' ? row.hod_remarks || '' : row.exam_verification_remarks || '',
    };

    if (mode === 'admin') {
      const hodStatus = row.hod_recommendation === 'recommend'
        ? 'Recommended'
        : row.hod_recommendation === 'not_recommend' ? 'Not recommended' : 'No response';
      const examStatus = row.exam_verification_status === 'verified' ? 'Verified' : 'Not verified';

      return (
        <div key={row.id} style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(180px, 1fr) minmax(240px, 1.2fr)',
          gap: 10,
          padding: '10px 0',
          borderTop: '1px solid var(--border)',
          alignItems: 'center',
        }}>
          <div>
            <strong>{row.student_name}</strong>
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{row.roll_no}</div>
            <small style={{ color: 'var(--text-muted)' }}>{row.section_label}</small>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
            <span><strong>HOD:</strong> {hodStatus}</span>
            <span><strong>Exam:</strong> {examStatus}</span>
            {(row.hod_remarks || row.exam_verification_remarks) && (
              <div style={{ width: '100%', color: 'var(--text-muted)' }}>
                {[row.hod_remarks, row.exam_verification_remarks].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div key={row.id} style={{
        borderTop: '1px solid var(--border)',
        paddingTop: 10,
        display: 'grid',
        gridTemplateColumns: 'minmax(180px,1fr) minmax(150px,0.8fr) minmax(220px,1.2fr) auto',
        gap: 10,
        alignItems: 'end',
      }}>
        <div>
          <strong>{row.student_name}</strong>
          <div className="mono" style={{ fontSize: 12 }}>{row.roll_no}</div>
          <small>{row.section_label}</small>
        </div>
        <div>
          <label className="form-label">{mode === 'hod' ? 'Recommendation' : 'Verification'}</label>
          <select
            value={current.decision}
            onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...current, decision: e.target.value } }))}
          >
            {mode === 'hod'
              ? <><option value="recommend">Recommend</option><option value="not_recommend">Not Recommend</option></>
              : <><option value="not_verified">Not Verified</option><option value="verified">Verified</option></>}
          </select>
        </div>
        <div>
          <label className="form-label">Remarks</label>
          <input
            value={current.remarks}
            onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...current, remarks: e.target.value } }))}
            placeholder="Optional remarks"
          />
        </div>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(row)}>
          <CheckCircle2 size={14} /> Save
        </button>
      </div>
    );
  });

  if (mode === 'admin') {
    const verifiedCount = rows.filter((row) => row.exam_verification_status === 'verified').length;
    const recommendedCount = rows.filter((row) => row.hod_recommendation === 'recommend').length;

    return (
      <details
        onToggle={(event) => setAdminExpanded(event.currentTarget.open)}
        style={{ borderTop: '1px solid var(--border)', marginTop: 14, paddingTop: 12 }}
      >
        <summary style={{
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          listStyle: 'none',
        }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <strong style={{ fontSize: 13.5 }}>Optional promotion review</strong>
            <small style={{ color: 'var(--text-muted)' }}>
              View HOD and Exam Controller checks. They do not block promotion.
            </small>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0 }}>
            {!busy && rows.length > 0 && (
              <small style={{ color: 'var(--text-muted)' }}>
                {verifiedCount}/{rows.length} verified · {recommendedCount} recommended
              </small>
            )}
            <ChevronDown size={16} style={{ transform: adminExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }} />
          </span>
        </summary>
        <div style={{ paddingTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
            <small style={{ color: 'var(--text-muted)' }}>
              {sectionId ? 'Showing students in the selected source section.' : 'Showing active students.'}
            </small>
            <button type="button" className="btn" onClick={() => void load()} disabled={busy}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
          {notice && <div role="status" style={{ fontSize: 12, color: 'var(--danger, #dc2626)', margin: '6px 0' }}>{notice}</div>}
          {rowList}
        </div>
      </details>
    );
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldCheck size={17} /> {mode === 'hod' ? 'Promotion Recommendation' : 'Promotion Verification'}
          </h2>
          <small style={{ color: 'var(--text-muted)' }}>
            {mode === 'hod'
              ? 'Recommend or do not recommend with optional remarks.'
              : 'Update verification status for active student enrollments.'}
          </small>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={busy}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {notice && <div role="status" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{notice}</div>}
      {rowList}
    </section>
  );
};
