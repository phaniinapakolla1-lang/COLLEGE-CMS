import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Layers, Plus, Search, Trash2, UserCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface CollegeCodeRef {
  id: string;
  code: string;
  numeric_code: string | null;
  name: string;
  is_active: boolean;
}

interface ProgramRef {
  id: string;
  code: string;
  name: string;
  department_id: string;
  is_active?: boolean;
}

interface SectionRef {
  id: string;
  label: string;
  name: string;
  section_code: string;
  program_id: string;
  semester_id: string;
  college_code_id: string | null;
  college_code_label: string;
  semester_number?: number | null;
}

interface SubjectRef {
  id: string;
  code: string;
  name: string;
  program_id?: string | null;
  semester_number?: number | null;
  subject_type?: string | null;
  subject_category?: string | null;
  specialization_id?: string | null;
}

interface SectionSubjectRef {
  id: string;
  class_section_id: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  semester_number?: number | null;
}

interface FacultyRef {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

interface MappingRef {
  id: string;
  faculty: string;
  faculty_id?: string;
  cls: string;
  class_section_id?: string;
  subject: string;
  subject_id?: string;
}

interface Props {
  demoMode: boolean;
  collegeCodes: CollegeCodeRef[];
  programs: ProgramRef[];
  classSections: SectionRef[];
  subjects: SubjectRef[];
  sectionSubjects: SectionSubjectRef[];
  facultyList: FacultyRef[];
  mappings: MappingRef[];
  onNotice: (msg: string) => void;
  onRefreshParent: () => Promise<void>;
  onDeleteMapping: (id: string) => Promise<void>;
}

const classifySubject = (s: SubjectRef): 'core' | 'specialization' | 'practical' => {
  const t = String(s.subject_type || 'theory').toLowerCase();
  const c = String(s.subject_category || 'core').toLowerCase();
  if (t === 'practical' || t === 'lab') return 'practical';
  if (s.specialization_id || c === 'elective' || c === 'specialization' || c === 'open_elective') return 'specialization';
  return 'core';
};

export const AdminFacultyAssignmentsWorkspace: React.FC<Props> = ({
  demoMode,
  collegeCodes,
  programs,
  classSections,
  subjects,
  sectionSubjects,
  facultyList,
  mappings,
  onNotice,
  onRefreshParent,
  onDeleteMapping,
}) => {
  const [mode, setMode] = useState<'by_faculty' | 'by_section'>('by_section');
  const [busy, setBusy] = useState(false);
  const [teachingRole, setTeachingRole] = useState<'primary' | 'co_teacher' | 'substitute'>('primary');

  // Mode 1: Assign by Faculty (multi-select sections + multi-select subjects)
  const [pickedFacultyId, setPickedFacultyId] = useState('');
  const [ccFilter, setCcFilter] = useState('ALL');
  const [progFilter, setProgFilter] = useState('ALL');
  const [selectedSecIds, setSelectedSecIds] = useState<Set<string>>(new Set());
  const [selectedSubIds, setSelectedSubIds] = useState<Set<string>>(new Set());

  // Mode 2: Assign by Section (staff all subjects of one section at once)
  const [secModeCc, setSecModeCc] = useState('ALL');
  const [secModeProg, setSecModeProg] = useState('ALL');
  const [secModeId, setSecModeId] = useState(() => classSections[0]?.id || '');
  const [rowFacultyDraft, setRowFacultyDraft] = useState<Record<string, string>>({});

  // Overview table filters & bulk remove
  const [ovSearch, setOvSearch] = useState('');
  const [ovFacFilter, setOvFacFilter] = useState('ALL');
  const [ovSecFilter, setOvSecFilter] = useState('ALL');
  const [selectedMapIds, setSelectedMapIds] = useState<Set<string>>(new Set());

  const facultyWorkload = useMemo(() => {
    const counts: Record<string, number> = {};
    mappings.forEach((m) => {
      if (m.faculty_id) counts[m.faculty_id] = (counts[m.faculty_id] || 0) + 1;
    });
    return counts;
  }, [mappings]);

  const filteredSectionsForFaculty = useMemo(
    () =>
      classSections.filter((cs) => {
        if (ccFilter !== 'ALL' && (cs.college_code_id || '') !== ccFilter) return false;
        if (progFilter !== 'ALL' && cs.program_id !== progFilter) return false;
        return true;
      }),
    [classSections, ccFilter, progFilter]
  );

  const candidateSubjectsForFaculty = useMemo(() => {
    const chosenSecs = classSections.filter((cs) => selectedSecIds.has(cs.id));
    if (chosenSecs.length === 0) {
      return progFilter === 'ALL'
        ? subjects
        : subjects.filter((s) => !s.program_id || s.program_id === progFilter);
    }
    const progIds = new Set(chosenSecs.map((c) => c.program_id).filter(Boolean));
    const semNums = new Set(chosenSecs.map((c) => Number(c.semester_number || 0)).filter((n) => n > 0));
    const matchesChosen = (s: SubjectRef) =>
      (!s.program_id || progIds.size === 0 || progIds.has(s.program_id)) &&
      (!s.semester_number || semNums.size === 0 || semNums.has(Number(s.semester_number)));
    const pinnedIds = new Set(
      sectionSubjects
        .filter((ss) => selectedSecIds.has(ss.class_section_id))
        .map((ss) => ss.subject_id)
    );
    if (pinnedIds.size > 0) {
      const pinnedMatches = subjects.filter((s) => pinnedIds.has(s.id) && matchesChosen(s));
      if (pinnedMatches.length > 0) return pinnedMatches;
    }
    return subjects.filter(matchesChosen);
  }, [subjects, classSections, selectedSecIds, sectionSubjects, progFilter]);

  const secModeFilteredSections = useMemo(
    () =>
      classSections.filter((cs) => {
        if (secModeCc !== 'ALL' && (cs.college_code_id || '') !== secModeCc) return false;
        if (secModeProg !== 'ALL' && cs.program_id !== secModeProg) return false;
        return true;
      }),
    [classSections, secModeCc, secModeProg]
  );

  const activeSecModeSection = useMemo(
    () => secModeFilteredSections.find((cs) => cs.id === secModeId) || secModeFilteredSections[0] || null,
    [secModeFilteredSections, secModeId]
  );

  const secModeSubjects = useMemo(() => {
    if (!activeSecModeSection) return [];
    const pinned = sectionSubjects.filter((ss) => ss.class_section_id === activeSecModeSection.id);
    if (pinned.length > 0) {
      const subById = Object.fromEntries(subjects.map((s) => [s.id, s]));
      return pinned.map((ss) => subById[ss.subject_id] || {
        id: ss.subject_id,
        code: ss.subject_code,
        name: ss.subject_name,
        semester_number: ss.semester_number,
      });
    }
    return subjects.filter(
      (s) =>
        (!activeSecModeSection.program_id || !s.program_id || s.program_id === activeSecModeSection.program_id) &&
        (!activeSecModeSection.semester_number || (s.semester_number ?? 1) === activeSecModeSection.semester_number)
    );
  }, [activeSecModeSection, sectionSubjects, subjects]);

  const assignOnePair = async (facultyId: string, section: SectionRef, subjectId: string) => {
    const subObj = subjects.find((s) => s.id === subjectId);
    if (subObj?.program_id && section.program_id && subObj.program_id !== section.program_id) {
      return { error: `Subject ${subObj.code} belongs to a different Programme than ${section.name}.` };
    }
    if (subObj?.semester_number && section.semester_number && Number(subObj.semester_number) !== Number(section.semester_number)) {
      return { error: `Subject ${subObj.code} (Sem ${subObj.semester_number}) does not match ${section.name} (Sem ${section.semester_number}).` };
    }
    const rpcRes = await supabase.rpc('admin_assign_faculty_role_v1', {
      p_faculty_id: facultyId,
      p_class_section_id: section.id,
      p_subject_id: subjectId,
      p_teaching_role: teachingRole,
    });
    if (rpcRes.error) throw rpcRes.error;
  };

  const handleBulkAssignByFaculty = async () => {
    if (demoMode) {
      onNotice('Demo mode: live faculty assignment requires Supabase.');
      return;
    }
    if (!pickedFacultyId || selectedSecIds.size === 0 || selectedSubIds.size === 0) {
      onNotice('Select a Faculty member, at least one Section, and at least one Subject.');
      return;
    }
    setBusy(true);
    let ok = 0;
    let fail = 0;
    try {
      const targetSecs = classSections.filter((cs) => selectedSecIds.has(cs.id));
      const subIds = [...selectedSubIds];
      for (const sec of targetSecs) {
        for (const subId of subIds) {
          try {
            await assignOnePair(pickedFacultyId, sec, subId);
            ok++;
          } catch {
            fail++;
          }
        }
      }
      setSelectedSecIds(new Set());
      setSelectedSubIds(new Set());
      await onRefreshParent();
      const facName = facultyList.find((f) => f.id === pickedFacultyId)?.full_name || 'Faculty';
      onNotice(`Assigned ${ok} class-subject link(s) to ${facName}${fail ? ` (${fail} skipped/failed)` : ''}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAllSectionDrafts = async () => {
    if (!activeSecModeSection || demoMode) return;
    const entries = Object.entries(rowFacultyDraft).filter(([k, facId]) => k.startsWith(`${activeSecModeSection.id}:`) && Boolean(facId));
    if (entries.length === 0) {
      onNotice('Pick a teacher on one or more subject rows first.');
      return;
    }
    setBusy(true);
    let ok = 0;
    let fail = 0;
    try {
      for (const [key, facId] of entries) {
        const subId = key.split(':')[1];
        try {
          await assignOnePair(facId, activeSecModeSection, subId);
          ok++;
        } catch {
          fail++;
        }
      }
      setRowFacultyDraft({});
      await onRefreshParent();
      onNotice(`Saved ${ok} faculty assignment(s) for ${activeSecModeSection.label}${fail ? ` (${fail} failed)` : ''}.`);
    } finally {
      setBusy(false);
    }
  };

  const filteredOverview = useMemo(() => {
    const q = ovSearch.trim().toLowerCase();
    return mappings.filter((m) => {
      if (ovFacFilter !== 'ALL' && (m.faculty_id || '') !== ovFacFilter) return false;
      if (ovSecFilter !== 'ALL' && (m.class_section_id || '') !== ovSecFilter) return false;
      if (q && !m.faculty.toLowerCase().includes(q) && !m.subject.toLowerCase().includes(q) && !m.cls.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mappings, ovFacFilter, ovSecFilter, ovSearch]);

  const handleBulkDeleteMappings = async () => {
    if (selectedMapIds.size === 0 || busy) return;
    if (!window.confirm(`Remove ${selectedMapIds.size} selected faculty assignment(s)?`)) return;
    setBusy(true);
    try {
      for (const id of [...selectedMapIds]) {
        await onDeleteMapping(id);
      }
      setSelectedMapIds(new Set());
    } finally {
      setBusy(false);
    }
  };

  const coreSubs = candidateSubjectsForFaculty.filter((s) => classifySubject(s) === 'core');
  const specSubs = candidateSubjectsForFaculty.filter((s) => classifySubject(s) === 'specialization');
  const pracSubs = candidateSubjectsForFaculty.filter((s) => classifySubject(s) === 'practical');

  const toggleSubGroup = (items: SubjectRef[]) => {
    const allIn = items.length > 0 && items.every((it) => selectedSubIds.has(it.id));
    setSelectedSubIds((prev) => {
      const next = new Set(prev);
      if (allIn) items.forEach((it) => next.delete(it.id));
      else items.forEach((it) => next.add(it.id));
      return next;
    });
  };

  const renderSubjectChecklistGroup = (title: string, badgeCls: string, items: SubjectRef[]) => {
    if (items.length === 0) return null;
    const allIn = items.every((it) => selectedSubIds.has(it.id));
    return (
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: 'var(--surface-alt)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span className={`badge ${badgeCls}`}>{title} ({items.length})</span>
          <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => toggleSubGroup(items)}>
            {allIn ? 'Clear Group' : `Select All ${title}`}
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
          {items.map((s) => {
            const checked = selectedSubIds.has(s.id);
            return (
              <label
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '6px 9px',
                  borderRadius: 8,
                  border: checked ? '1px solid var(--primary)' : '1px solid var(--border)',
                  background: checked ? 'var(--primary-soft)' : 'var(--surface)',
                  cursor: 'pointer',
                  fontSize: 12.5,
                }}
              >
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={checked}
                  onChange={() => setSelectedSubIds((prev) => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
                />
                <span><strong className="mono">{s.code}</strong> — {s.name}</span>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header & Mode Switcher */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 16, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserCheck size={18} color="var(--primary)" /> Faculty Assignment Studio
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Assign multiple classes and subjects to a teacher in one click, or staff all subjects of a section together.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`btn ${mode === 'by_faculty' ? 'btn-primary' : ''}`} onClick={() => setMode('by_faculty')}>
              <UserCheck size={14} /> Assign by Faculty
            </button>
            <button type="button" className={`btn ${mode === 'by_section' ? 'btn-primary' : ''}`} onClick={() => setMode('by_section')}>
              <Layers size={14} /> Assign by Class / Section
            </button>
          </div>
        </div>

        {facultyList.length === 0 ? (
          <div className="badge badge-warn" style={{ padding: '8px 12px' }}>
            No approved Faculty or HOD accounts found yet. Approve staff in Users &amp; Approvals first.
          </div>
        ) : mode === 'by_faculty' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Step 1: Pick Faculty + Scope Filters */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Teaching Role *</label>
                <select value={teachingRole} onChange={(e) => setTeachingRole(e.target.value as 'primary' | 'co_teacher' | 'substitute')}>
                  <option value="primary">Primary Teacher</option>
                  <option value="co_teacher">Co-Teacher</option>
                  <option value="substitute">Substitute Teacher</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>1. Select Faculty *</label>
                <select value={pickedFacultyId} onChange={(e) => setPickedFacultyId(e.target.value)}>
                  <option value="">Choose Faculty / HOD…</option>
                  {facultyList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.full_name} ({f.role.toUpperCase()}) · {facultyWorkload[f.id] || 0} assigned
                    </option>
                  ))}
                </select>
              </div>
              {collegeCodes.length > 0 && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Filter College Code</label>
                  <select value={ccFilter} onChange={(e) => { setCcFilter(e.target.value); setSelectedSecIds(new Set()); }}>
                    <option value="ALL">All College Codes</option>
                    {collegeCodes.map((cc) => (
                      <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Filter Programme</label>
                <select value={progFilter} onChange={(e) => { setProgFilter(e.target.value); setSelectedSecIds(new Set()); setSelectedSubIds(new Set()); }}>
                  <option value="ALL">All Programmes</option>
                  {programs.filter((p) => p.is_active !== false).map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 2: Multi-Select Sections */}
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: 'var(--surface-alt)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13 }}>2. Select Classes / Sections ({selectedSecIds.size} selected)</strong>
                {filteredSectionsForFaculty.length > 0 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 11.5 }}
                    onClick={() =>
                      setSelectedSecIds(
                        selectedSecIds.size === filteredSectionsForFaculty.length
                          ? new Set()
                          : new Set(filteredSectionsForFaculty.map((cs) => cs.id))
                      )
                    }
                  >
                    {selectedSecIds.size === filteredSectionsForFaculty.length
                      ? 'Clear All'
                      : `Select All (${filteredSectionsForFaculty.length})`}
                  </button>
                )}
              </div>
              {filteredSectionsForFaculty.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No sections match the current filter. Create sections in 3b. Sections first.</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
                  {filteredSectionsForFaculty.map((cs) => {
                    const checked = selectedSecIds.has(cs.id);
                    return (
                      <label
                        key={cs.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                          padding: '6px 9px',
                          borderRadius: 8,
                          border: checked ? '1px solid var(--primary)' : '1px solid var(--border)',
                          background: checked ? 'var(--primary-soft)' : 'var(--surface)',
                          cursor: 'pointer',
                          fontSize: 12.5,
                        }}
                      >
                        <input
                          type="checkbox"
                          style={{ width: 'auto' }}
                          checked={checked}
                          onChange={() => setSelectedSecIds((prev) => { const n = new Set(prev); if (n.has(cs.id)) n.delete(cs.id); else n.add(cs.id); return n; })}
                        />
                        <span>{cs.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 3: Multi-Select Subjects (Core / Specialization / Practical) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={14} /> 3. Select Subjects ({selectedSubIds.size} selected)
                </strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  {candidateSubjectsForFaculty.length > 0 && (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => toggleSubGroup(candidateSubjectsForFaculty)}
                    >
                      {candidateSubjectsForFaculty.every((s) => selectedSubIds.has(s.id))
                        ? 'Clear All Subjects'
                        : `Select All (${candidateSubjectsForFaculty.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !pickedFacultyId || selectedSecIds.size === 0 || selectedSubIds.size === 0}
                    onClick={() => void handleBulkAssignByFaculty()}
                  >
                    <Plus size={14} /> {busy ? 'Assigning…' : `Assign ${selectedSecIds.size * selectedSubIds.size} Link(s)`}
                  </button>
                </div>
              </div>
              {candidateSubjectsForFaculty.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No subjects available for the selected sections/programme.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {renderSubjectChecklistGroup('Core Subjects', 'badge-primary', coreSubs)}
                  {renderSubjectChecklistGroup('Specialization / Elective', 'badge-info', specSubs)}
                  {renderSubjectChecklistGroup('Practical / Lab', 'badge-warn', pracSubs)}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Mode 2: Assign by Class / Section */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, alignItems: 'end' }}>
              {collegeCodes.length > 0 && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>College Code</label>
                  <select value={secModeCc} onChange={(e) => { setSecModeCc(e.target.value); setSecModeId(''); }}>
                    <option value="ALL">All College Codes</option>
                    {collegeCodes.map((cc) => <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Programme</label>
                <select value={secModeProg} onChange={(e) => { setSecModeProg(e.target.value); setSecModeId(''); }}>
                  <option value="ALL">All Programmes</option>
                  {programs.filter((p) => p.is_active !== false).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Target Section</label>
                <select value={activeSecModeSection?.id || ''} onChange={(e) => setSecModeId(e.target.value)}>
                  {secModeFilteredSections.length === 0 ? (
                    <option value="">No matching sections</option>
                  ) : (
                    secModeFilteredSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)
                  )}
                </select>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !activeSecModeSection}
                onClick={() => void handleSaveAllSectionDrafts()}
              >
                <CheckCircle2 size={14} /> {busy ? 'Saving…' : 'Save All Drafts'}
              </button>
            </div>

            {activeSecModeSection && (
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Category</th>
                      <th>Assigned Faculty</th>
                      <th>Pick Faculty to Add</th>
                    </tr>
                  </thead>
                  <tbody>
                    {secModeSubjects.length === 0 ? (
                      <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No subjects linked to this section yet. Add them in 3b. Sections.</td></tr>
                    ) : secModeSubjects.map((sub) => {
                      const existing = mappings.filter((m) => m.class_section_id === activeSecModeSection.id && m.subject_id === sub.id);
                      const key = `${activeSecModeSection.id}:${sub.id}`;
                      const kind = classifySubject(sub);
                      return (
                        <tr key={sub.id}>
                          <td><span className="badge badge-primary mono" style={{ marginRight: 6 }}>{sub.code}</span><strong>{sub.name}</strong></td>
                          <td>
                            {kind === 'practical' ? <span className="badge badge-warn">Practical</span>
                              : kind === 'specialization' ? <span className="badge badge-info">Specialization</span>
                              : <span className="badge badge-primary">Core</span>}
                          </td>
                          <td>
                            {existing.length === 0 ? (
                              <span className="badge badge-warn">Unassigned</span>
                            ) : (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {existing.map((em) => (
                                  <span key={em.id} className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    {em.faculty}
                                    <button type="button" onClick={() => void onDeleteMapping(em.id)} style={{ border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0, fontWeight: 700 }}>×</button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td>
                            <select
                              value={rowFacultyDraft[key] || ''}
                              onChange={(e) => setRowFacultyDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                              style={{ fontSize: 12.5, padding: '4px 8px' }}
                            >
                              <option value="">Select teacher…</option>
                              {facultyList.map((f) => (
                                <option key={f.id} value={f.id}>{f.full_name} ({facultyWorkload[f.id] || 0})</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Overview & Bulk Remove */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong>Active Faculty Assignments ({filteredOverview.length})</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={ovFacFilter} onChange={(e) => setOvFacFilter(e.target.value)} style={{ width: 'auto', fontSize: 12.5, padding: '4px 8px' }}>
              <option value="ALL">All Faculty</option>
              {facultyList.map((f) => <option key={f.id} value={f.id}>{f.full_name}</option>)}
            </select>
            <select value={ovSecFilter} onChange={(e) => setOvSecFilter(e.target.value)} style={{ width: 'auto', fontSize: 12.5, padding: '4px 8px' }}>
              <option value="ALL">All Sections</option>
              {classSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
            </select>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 8, top: 9, color: 'var(--text-muted)' }} />
              <input value={ovSearch} onChange={(e) => setOvSearch(e.target.value)} placeholder="Search…" style={{ width: 165, padding: '4px 8px 4px 26px', fontSize: 12.5 }} />
            </div>
            {filteredOverview.length > 0 && (
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() =>
                  setSelectedMapIds(
                    selectedMapIds.size === filteredOverview.length
                      ? new Set()
                      : new Set(filteredOverview.map((m) => m.id))
                  )
                }
              >
                {selectedMapIds.size === filteredOverview.length ? 'Clear All' : `Select All (${filteredOverview.length})`}
              </button>
            )}
            {selectedMapIds.size > 0 && (
              <button type="button" className="btn btn-danger" style={{ padding: '4px 10px', fontSize: 12 }} disabled={busy} onClick={() => void handleBulkDeleteMappings()}>
                <Trash2 size={13} /> Remove ({selectedMapIds.size})
              </button>
            )}
          </div>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th style={{ width: 34 }} />
                <th>Faculty</th>
                <th>Class &amp; Section</th>
                <th>Subject</th>
                <th style={{ width: 80 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredOverview.length === 0 ? (
                <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No matching assignments found.</td></tr>
              ) : filteredOverview.map((m) => (
                <tr key={m.id}>
                  <td>
                    <input
                      type="checkbox"
                      style={{ width: 'auto' }}
                      checked={selectedMapIds.has(m.id)}
                      onChange={() => setSelectedMapIds((prev) => { const n = new Set(prev); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
                    />
                  </td>
                  <td style={{ fontWeight: 600 }}>{m.faculty}</td>
                  <td>{m.cls}</td>
                  <td>{m.subject}</td>
                  <td>
                    <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} disabled={busy} onClick={() => void onDeleteMapping(m.id)}>
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
