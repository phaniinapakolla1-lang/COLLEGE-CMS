import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Building2, Layers, Plus, Search, Trash2, UserCheck, Users } from 'lucide-react';
import { fetchAllRows, supabase } from '../../lib/supabase';

interface CollegeCodeRow {
  id: string;
  code: string;
  numeric_code: string | null;
  name: string;
  is_active: boolean;
}

interface DeptRow {
  id: string;
  code: string;
  name: string;
}

interface ProgramRow {
  id: string;
  code: string;
  name: string;
  department_id: string;
}

interface SemesterRow {
  id: string;
  number: number;
  label: string;
  is_active?: boolean;
}

interface SubjectRow {
  id: string;
  code: string;
  name: string;
  program_id?: string | null;
  subject_type?: string | null;
  subject_category?: string | null;
  specialization_id?: string | null;
  semester_number?: number | null;
}

interface SpecializationRow {
  id: string;
  code: string;
  name: string;
  department_id?: string | null;
  program_id?: string | null;
}

interface FacultyRow {
  id: string;
  full_name: string;
  email: string;
  department_id?: string | null;
}

interface SectionRow {
  id: string;
  name: string;
  section_code: string;
  program_id: string;
  semester_id: string;
  college_code_id: string | null;
  college_code_label: string;
  program_name: string;
  department_id?: string | null;
  semester_label: string;
  semester_number?: number;
}

interface MappingRow {
  id: string;
  faculty_id: string;
  subject_id: string;
  class_section_id: string;
  semester_id: string;
  faculty_name: string;
  subject_label: string;
}

interface EnrolledStudent {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  email: string;
  roll_no: string;
  department_id: string | null;
}

interface CandidateStudent {
  id: string;
  full_name: string;
  email: string;
  roll_no: string;
  department_id: string | null;
  current_sections: string[];
}

export interface AdminSectionsWorkspaceProps {
  demoMode: boolean;
  collegeCodes: CollegeCodeRow[];
  deptCollegeMap?: Record<string, string[]>;
  departments: DeptRow[];
  programs: ProgramRow[];
  semesters: SemesterRow[];
  subjects: SubjectRow[];
  specializations?: SpecializationRow[];
  facultyList: FacultyRow[];
  classSections: SectionRow[];
  mappings: MappingRow[];
  onNotice: (msg: string) => void;
  onRefreshParent: () => Promise<void>;
}

export const AdminSectionsWorkspace: React.FC<AdminSectionsWorkspaceProps> = ({
  demoMode,
  collegeCodes,
  deptCollegeMap = {},
  departments,
  programs,
  semesters,
  subjects,
  specializations = [],
  facultyList,
  classSections,
  mappings,
  onNotice,
  onRefreshParent,
}) => {
  // Filters
  const [filterCollegeCodeId, setFilterCollegeCodeId] = useState<string>('ALL');
  const [filterDeptId, setFilterDeptId] = useState<string>('ALL');
  const [filterSemId, setFilterSemId] = useState<string>('ALL');

  // Inline quick College Code creator
  const [showQuickCC, setShowQuickCC] = useState(false);
  const [newCCCode, setNewCCCode] = useState('');
  const [newCCNumeric, setNewCCNumeric] = useState('');
  const [newCCName, setNewCCName] = useState('');

  // Create Section(s) form
  const [secCollegeCodeId, setSecCollegeCodeId] = useState<string>('');
  const [secDeptId, setSecDeptId] = useState<string>('');
  const [secProgramId, setSecProgramId] = useState<string>('');
  const [secSemesterId, setSecSemesterId] = useState<string>('');
  const [secBatchId, setSecBatchId] = useState<string>('');
  const [batchesList, setBatchesList] = useState<Array<{ id: string; program_id: string; label: string; status: string }>>([]);
  const [secClassName, setSecClassName] = useState<string>('');
  const [secCodesInput, setSecCodesInput] = useState<string>('A1, A2, A3, A4');
  const [creatingSec, setCreatingSec] = useState(false);

  // Selected section & sub-tab
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [subTab, setSubTab] = useState<'subjects' | 'faculties' | 'students' | 'promote'>('subjects');
  const [rowFacultyDrafts, setRowFacultyDrafts] = useState<Record<string, string>>({});
  const [studentSortBy, setStudentSortBy] = useState<'roll_no' | 'name'>('roll_no');
  const [bulkPickCount, setBulkPickCount] = useState<number>(60);
  const [promoteNextCode, setPromoteNextCode] = useState<string>('');
  const [promoteNextName, setPromoteNextName] = useState<string>('');
  const [promoteDetainedIds, setPromoteDetainedIds] = useState<Record<string, boolean>>({});
  const [promoteBusy, setPromoteBusy] = useState<boolean>(false);
  const [editingSec, setEditingSec] = useState(false);
  const [editSecName, setEditSecName] = useState('');
  const [editSecCode, setEditSecCode] = useState('');
  const [editSecCollegeId, setEditSecCollegeId] = useState('');

  // Section-specific data
  const [sectionSubjects, setSectionSubjects] = useState<Array<{ link_id: string; subject_id: string; code: string; name: string }>>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<Set<string>>(new Set());
  const [subKindFilter, setSubKindFilter] = useState<'all' | 'core' | 'specialization' | 'practical'>('all');
  const [subSpecFilter, setSubSpecFilter] = useState<string>('ALL');
  const [showAllSemSubjects, setShowAllSemSubjects] = useState<boolean>(false);

  const [assignSubId, setAssignSubId] = useState<string>('');
  const [assignFacId, setAssignFacId] = useState<string>('');

  const [enrolledStudents, setEnrolledStudents] = useState<EnrolledStudent[]>([]);
  const [allStudents, setAllStudents] = useState<CandidateStudent[]>([]);
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [onlyUnenrolled, setOnlyUnenrolled] = useState<boolean>(true);
  const [onlySameDept, setOnlySameDept] = useState<boolean>(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  // Sync defaults
  useEffect(() => {
    if (!secCollegeCodeId && collegeCodes.length > 0) setSecCollegeCodeId(collegeCodes[0].id);
  }, [collegeCodes, secCollegeCodeId]);

  useEffect(() => {
    if (!secDeptId && departments.length > 0) setSecDeptId(departments[0].id);
  }, [departments, secDeptId]);

  const availableDeptsForCollege = useMemo(() => {
    if (!secCollegeCodeId) return departments;
    const scoped = departments.filter((d) => {
      const mapped = deptCollegeMap[d.id];
      return !mapped || mapped.length === 0 || mapped.includes(secCollegeCodeId);
    });
    return scoped.length > 0 ? scoped : departments;
  }, [departments, secCollegeCodeId, deptCollegeMap]);

  useEffect(() => {
    if (availableDeptsForCollege.length > 0 && !availableDeptsForCollege.some((d) => d.id === secDeptId)) {
      setSecDeptId(availableDeptsForCollege[0].id);
    }
  }, [availableDeptsForCollege, secDeptId]);

  const deptPrograms = useMemo(
    () => (secDeptId ? programs.filter((p) => p.department_id === secDeptId) : programs),
    [programs, secDeptId],
  );

  const matchingBatches = useMemo(() => {
    return batchesList.filter((b) => {
      if (b.status !== 'active') return false;
      if (secProgramId && b.program_id !== secProgramId) return false;
      return true;
    });
  }, [batchesList, secProgramId, secCollegeCodeId]);

  useEffect(() => {
    if (demoMode) return;
    (async () => {
      let res = await supabase
        .from('batches')
        .select('id, program_id, label, status')
        .eq('status', 'active')
        .order('start_year', { ascending: false });
      if (res.error) {
        res = await supabase
          .from('batches')
          .select('id, program_id, label, status')
          .eq('status', 'active')
          .order('start_year', { ascending: false }) as any;
      }
      if (!res.error && res.data) setBatchesList(res.data as any);
    })();
  }, [demoMode]);

  // Auto-select the shared active Batch by Programme; campus is a Section attribute, not a Batch attribute.
  useEffect(() => {
    if (matchingBatches.length > 0 && !matchingBatches.some((b) => b.id === secBatchId)) {
      setSecBatchId(matchingBatches[0].id);
    } else if (matchingBatches.length === 0 && secBatchId) {
      setSecBatchId('');
    }
  }, [matchingBatches, secBatchId]);

  // Prioritize semesters belonging to selected Batch
  const semestersForForm = useMemo(() => {
    const selBatch = batchesList.find((b) => b.id === secBatchId);
    if (!selBatch) return semesters;
    const matched = semesters.filter((s) => s.label && s.label.includes(selBatch.label));
    return matched.length > 0 ? matched : semesters;
  }, [semesters, batchesList, secBatchId]);

  useEffect(() => {
    if (semestersForForm.length > 0 && !semestersForForm.some((s) => s.id === secSemesterId)) {
      const preferred = semestersForForm.find((s) => s.number === 1) || semestersForForm.find((s) => s.is_active) || semestersForForm[0];
      setSecSemesterId(preferred.id);
    }
  }, [semestersForForm, secSemesterId]);

  // Keep Programme and Class Name ("<PROG> Year <N>") synced with Programme & Semester
  useEffect(() => {
    if (deptPrograms.length > 0 && !deptPrograms.some((p) => p.id === secProgramId)) {
      setSecProgramId(deptPrograms[0].id);
    }
  }, [deptPrograms, secProgramId]);

  useEffect(() => {
    const activeProg = programs.find((p) => p.id === secProgramId);
    if (!activeProg) return;
    const semObj = semesters.find((s) => s.id === secSemesterId);
    const yr = Math.max(1, Math.ceil((semObj?.number || 1) / 2));
    const trimmed = secClassName.trim();
    const autoPattern = /^[A-Za-z0-9]+\s+Year\s+\d+$/i;
    if (!trimmed || autoPattern.test(trimmed)) {
      const nextName = `${activeProg.code} Year ${yr}`;
      if (nextName !== secClassName) setSecClassName(nextName);
    }
  }, [secProgramId, secSemesterId, programs, semesters, secClassName]);

  const formatSectionDisplayName = (rawName: string, progCode: string) => {
    const clean = (rawName || '').trim();
    if (!progCode) return clean;
    const otherCodes = programs.map((p) => p.code).filter((c) => c && c.toUpperCase() !== progCode.toUpperCase());
    for (const oc of otherCodes) {
      const re = new RegExp(`^${oc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s+Year\\b.*)`, 'i');
      const m = clean.match(re);
      if (m) return `${progCode}${m[1]}`;
    }
    return clean;
  };

  // Program -> department lookup
  const programDeptMap = useMemo(() => {
    const m: Record<string, string> = {};
    programs.forEach((p) => { m[p.id] = p.department_id; });
    return m;
  }, [programs]);

  const deptMap = useMemo(() => {
    const m: Record<string, DeptRow> = {};
    departments.forEach((d) => { m[d.id] = d; });
    return m;
  }, [departments]);

  const filteredSections = useMemo(() => {
    return classSections.filter((cs) => {
      if (filterCollegeCodeId !== 'ALL' && (cs.college_code_id || '') !== filterCollegeCodeId) return false;
      const dId = cs.department_id || programDeptMap[cs.program_id] || '';
      if (filterDeptId !== 'ALL' && dId !== filterDeptId) return false;
      if (filterSemId !== 'ALL' && cs.semester_id !== filterSemId) return false;
      return true;
    });
  }, [classSections, filterCollegeCodeId, filterDeptId, filterSemId, programDeptMap]);

  useEffect(() => {
    if (filteredSections.length > 0 && !filteredSections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId(filteredSections[0].id);
    } else if (filteredSections.length === 0) {
      setSelectedSectionId('');
    }
  }, [filteredSections, selectedSectionId]);

  const selectedSection = useMemo(
    () => classSections.find((s) => s.id === selectedSectionId) || null,
    [classSections, selectedSectionId],
  );

  const selectedSectionDeptId = selectedSection ? (selectedSection.department_id || programDeptMap[selectedSection.program_id] || '') : '';

  const sectionMappings = useMemo(
    () => mappings.filter((m) => m.class_section_id === selectedSectionId),
    [mappings, selectedSectionId],
  );

  // Load section subjects & enrolled students whenever selectedSectionId changes
  const loadSectionDetails = async (secId: string) => {
    if (demoMode || !secId) {
      setSectionSubjects([]);
      setEnrolledStudents([]);
      return;
    }
    const [subRes, enrRes] = await Promise.all([
      supabase
        .from('class_section_subjects')
        .select('id, subject_id, subjects(code, name)')
        .eq('class_section_id', secId),
      supabase
        .from('enrollments')
        .select('id, student_id, profiles:student_id(full_name, email, department_id, student_profiles(roll_no))')
        .eq('class_section_id', secId)
        .eq('is_active', true),
    ]);

    if (!subRes.error && subRes.data) {
      setSectionSubjects(
        subRes.data.map((r: any) => ({
          link_id: r.id,
          subject_id: r.subject_id,
          code: r.subjects?.code || '',
          name: r.subjects?.name || 'Subject',
        })).sort((a, b) => a.code.localeCompare(b.code)),
      );
    }

    if (!enrRes.error && enrRes.data) {
      setEnrolledStudents(
        enrRes.data.map((r: any) => {
          const sp = Array.isArray(r.profiles?.student_profiles) ? r.profiles.student_profiles[0] : r.profiles?.student_profiles;
          return {
            enrollment_id: r.id,
            student_id: r.student_id,
            full_name: r.profiles?.full_name || 'Student',
            email: r.profiles?.email || '',
            roll_no: sp?.roll_no || '',
            department_id: r.profiles?.department_id || null,
          };
        }).sort((a, b) => (a.roll_no || a.full_name).localeCompare(b.roll_no || b.full_name)),
      );
    }
  };

  // Load all approved students once for enrollment picker
  const loadAllApprovedStudents = async () => {
    if (demoMode) return;
    const [stuRes, enrAllRes] = await Promise.all([
      fetchAllRows((from, to) =>
        supabase
          .from('profiles')
          .select('id, full_name, email, department_id, student_profiles(roll_no, academic_status)')
          .eq('role', 'student')
          .eq('status', 'approved')
          .order('full_name')
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        supabase
          .from('enrollments')
          .select('student_id, class_section_id')
          .eq('is_active', true)
          .range(from, to),
      ),
    ]);

    if (stuRes.error) return;
    const enrMap = new Map<string, string[]>();
    (enrAllRes.data || []).forEach((e: any) => {
      const arr = enrMap.get(e.student_id) || [];
      arr.push(e.class_section_id);
      enrMap.set(e.student_id, arr);
    });

    const mapped: CandidateStudent[] = (stuRes.data || [])
      .filter((p: any) => {
        const sp = Array.isArray(p.student_profiles) ? p.student_profiles[0] : p.student_profiles;
        return !['passed_out', 'discontinued'].includes(sp?.academic_status || 'active');
      })
      .map((p: any) => {
        const sp = Array.isArray(p.student_profiles) ? p.student_profiles[0] : p.student_profiles;
        return {
          id: p.id,
          full_name: p.full_name || 'Student',
          email: p.email || '',
          roll_no: sp?.roll_no || '',
          department_id: p.department_id || null,
          current_sections: enrMap.get(p.id) || [],
        };
      });
    setAllStudents(mapped);
  };

  useEffect(() => {
    setEditingSec(false);
    void loadSectionDetails(selectedSectionId);
    setSelectedStudentIds(new Set());
  }, [selectedSectionId]);

  const handleUpdateSelectedSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    const name = editSecName.trim();
    const section_code = editSecCode.trim().toUpperCase();
    if (!name || !section_code) {
      onNotice('Error: Class name and Section code are required.');
      return;
    }
    if (demoMode) {
      setEditingSec(false);
      onNotice(`Demo: Updated section to ${name} · Sec ${section_code}.`);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase
        .from('class_sections')
        .update({
          name,
          section_code,
          college_code_id: editSecCollegeId || null,
        })
        .eq('id', selectedSection.id);
      if (error) throw error;
      setEditingSec(false);
      onNotice(`Updated section to ${name} · Sec ${section_code}.`);
      await onRefreshParent();
    } catch (err: any) {
      onNotice(`Update section failed: ${err?.message || 'Could not update section.'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelectedSection = async () => {
    if (!selectedSection) return;
    if (!window.confirm(`Permanently remove section "${selectedSection.name} · Sec ${selectedSection.section_code}"? This cannot be undone.`)) return;
    if (demoMode) {
      onNotice(`Demo: Removed section ${selectedSection.name} · Sec ${selectedSection.section_code}.`);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('class_sections').delete().eq('id', selectedSection.id);
      if (error) throw error;
      onNotice(`Removed section ${selectedSection.name} · Sec ${selectedSection.section_code}.`);
      setSelectedSectionId('');
      await onRefreshParent();
    } catch (err: any) {
      onNotice(`Cannot remove section: ${err?.message || 'Remove enrolled students or faculty mappings from this section first.'}`);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void loadAllApprovedStudents();
  }, [demoMode]);

  // Actions
  const createQuickCollegeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCCCode.trim().toUpperCase();
    const name = newCCName.trim();
    if (!code || !name) return;
    if (demoMode) { onNotice('Demo mode: college code creation requires live Supabase.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from('college_codes')
        .insert({ code, numeric_code: newCCNumeric.trim() || null, name, is_active: true })
        .select('id')
        .single();
      if (error) { onNotice(`Could not create college code: ${error.message}`); return; }
      setNewCCCode('');
      setNewCCNumeric('');
      setNewCCName('');
      setShowQuickCC(false);
      await onRefreshParent();
      if (data?.id) {
        setSecCollegeCodeId(data.id);
        setFilterCollegeCodeId(data.id);
      }
      onNotice(`College code ${code} created.`);
    } finally {
      setBusy(false);
    }
  };

  const createSectionsBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secProgramId || !secSemesterId || !secClassName.trim() || !secCodesInput.trim()) {
      onNotice('Select campus, department/programme, shared batch, semester, class name, and section code(s).');
      return;
    }
    const codes = secCodesInput
      .split(/[,;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length === 0) {
      onNotice('Enter at least one section code (e.g., A1, A2, A3, A4).');
      return;
    }
    if (demoMode) { onNotice('Demo mode: section creation requires live Supabase.'); return; }

    setCreatingSec(true);
    try {
      let created = 0;
      let lastId = '';
      for (const code of codes) {
        let { data, error } = await supabase.rpc('admin_create_or_get_class_section_v57', {
          p_college_code_id: secCollegeCodeId || null,
          p_program_id: secProgramId,
          p_semester_id: secSemesterId,
          p_section_name: secClassName.trim(),
          p_section_code: code,
          p_batch_id: secBatchId || null,
        });
        if (error && /p_batch_id|function.*does not exist/i.test(error.message || '')) {
          ({ data, error } = await supabase.rpc('admin_create_or_get_class_section_v57', {
            p_college_code_id: secCollegeCodeId || null,
            p_program_id: secProgramId,
            p_semester_id: secSemesterId,
            p_section_name: secClassName.trim(),
            p_section_code: code,
          }));
        }
        if (error) {
          onNotice(`Failed creating section ${code}: ${error.message}`);
          return;
        }
        created++;
        if (typeof data === 'string') {
          lastId = data;
          if (secBatchId) {
            const { error: bUpdErr } = await supabase.from('class_sections').update({ batch_id: secBatchId }).eq('id', data);
            if (bUpdErr) onNotice(`Section created, but batch link failed: ${bUpdErr.message}`);
          }
        }
      }
      await onRefreshParent();
      if (lastId) setSelectedSectionId(lastId);
      onNotice(`Created/verified ${created} section(s): ${codes.join(', ')}.`);
    } finally {
      setCreatingSec(false);
    }
  };

  const classifySubject = (s: SubjectRow): 'core' | 'specialization' | 'practical' => {
    const t = String(s.subject_type || 'theory').toLowerCase();
    const cat = String(s.subject_category || 'core').toLowerCase();
    if (t === 'practical' || t === 'lab') return 'practical';
    if (s.specialization_id || cat === 'elective' || cat === 'specialization' || cat === 'open_elective') return 'specialization';
    return 'core';
  };

  const specNameById = useMemo(() => {
    const map: Record<string, string> = {};
    specializations.forEach((sp) => { map[sp.id] = `${sp.code} — ${sp.name}`; });
    return map;
  }, [specializations]);

  const addSelectedSubjectsToSection = async () => {
    if (!selectedSectionId || selectedSubjectIds.size === 0 || demoMode) return;
    setBusy(true);
    try {
      const ids = [...selectedSubjectIds];
      const rows = ids.map((subject_id) => ({ class_section_id: selectedSectionId, subject_id }));
      const { error } = await supabase
        .from('class_section_subjects')
        .upsert(rows, { onConflict: 'class_section_id,subject_id' });
      if (error) { onNotice(`Could not add subjects: ${error.message}`); return; }
      setSelectedSubjectIds(new Set());
      await loadSectionDetails(selectedSectionId);
      await onRefreshParent();
      onNotice(`Added ${ids.length} subject(s) to section.`);
    } finally {
      setBusy(false);
    }
  };

  const removeSubjectFromSection = async (linkId: string) => {
    if (demoMode) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('class_section_subjects').delete().eq('id', linkId);
      if (error) { onNotice(`Could not remove subject: ${error.message}`); return; }
      await loadSectionDetails(selectedSectionId);
      await onRefreshParent();
      onNotice('Subject removed from section.');
    } finally {
      setBusy(false);
    }
  };

  const assignFacultyToSection = async (subjectIdOverride?: string, facultyIdOverride?: string) => {
    const subId = subjectIdOverride || assignSubId;
    const facId = facultyIdOverride || assignFacId;
    if (!selectedSection || !subId || !facId || demoMode) return;

    // Pre-flight Programme & Semester guard so DB triggers never throw unhandled query errors
    const subObj = subjects.find((s) => s.id === subId);
    if (subObj?.program_id && selectedSection.program_id && subObj.program_id !== selectedSection.program_id) {
      onNotice(`Cannot assign ${subObj.code}: this subject belongs to a different Programme than ${selectedSection.name}.`);
      return;
    }
    if (subObj?.semester_number && selectedSemNumber && Number(subObj.semester_number) !== Number(selectedSemNumber)) {
      onNotice(`Cannot assign ${subObj.code} (Sem ${subObj.semester_number}) to a Sem ${selectedSemNumber} section. Update the subject's semester in Step 5 or remove it from this section.`);
      return;
    }

    // Safeguard Warning: warn (without blocking) if faculty is already assigned to another section or different College Code
    const facObj = facultyList.find((f) => f.id === facId);
    const otherMappings = mappings.filter((m) => m.faculty_id === facId && m.class_section_id !== selectedSection.id);
    if (otherMappings.length > 0) {
      const secById = new Map(classSections.map((s) => [s.id, s]));
      const crossCampus: string[] = [];
      const sameSubjectOtherSec: string[] = [];
      for (const m of otherMappings) {
        const otherSec = secById.get(m.class_section_id);
        const label = otherSec
          ? `${otherSec.college_code_label ? `${otherSec.college_code_label} · ` : ''}${otherSec.name} Sec ${otherSec.section_code}`
          : 'another section';
        if (m.subject_id === subId) sameSubjectOtherSec.push(label);
        if (
          selectedSection.college_code_id &&
          otherSec?.college_code_id &&
          otherSec.college_code_id !== selectedSection.college_code_id
        ) {
          crossCampus.push(label);
        }
      }
      if (crossCampus.length > 0 || sameSubjectOtherSec.length > 0) {
        const reasons: string[] = [];
        if (crossCampus.length > 0) reasons.push(`• Different College Code assignment(s): ${Array.from(new Set(crossCampus)).join(', ')}`);
        if (sameSubjectOtherSec.length > 0) reasons.push(`• Same subject in another section: ${Array.from(new Set(sameSubjectOtherSec)).join(', ')}`);
        const ok = window.confirm(
          `Faculty Safeguard Warning for ${facObj?.full_name || 'this faculty'}:\n\n${reasons.join('\n')}\n\nContinue assigning this faculty to ${selectedSection.name} · Sec ${selectedSection.section_code}?`
        );
        if (!ok) return;
      }
    }

    setBusy(true);
    try {
      await supabase
        .from('class_section_subjects')
        .upsert({ class_section_id: selectedSection.id, subject_id: subId }, { onConflict: 'class_section_id,subject_id' });

      const { error } = await supabase.from('teaching_assignments').insert({
        faculty_id: facId,
        subject_id: subId,
        class_section_id: selectedSection.id,
        semester_id: selectedSection.semester_id,
      });
      if (error) { onNotice(`Could not assign faculty: ${error.message}`); return; }
      if (!facultyIdOverride) setAssignFacId('');
      else setRowFacultyDrafts((prev) => ({ ...prev, [subId]: '' }));
      await loadSectionDetails(selectedSection.id);
      await onRefreshParent();
      onNotice('Faculty assigned to section.');
    } finally {
      setBusy(false);
    }
  };

  const openPromoteTabForSelected = () => {
    if (selectedSection) {
      const curSem = selectedSection.semester_number || semesters.find((s) => s.id === selectedSection.semester_id)?.number || 1;
      const nextSem = curSem + 1;
      const nextYr = Math.max(1, Math.ceil(nextSem / 2));
      const isYearUpgrade = curSem % 2 === 0;
      const dId = selectedSection.department_id || programDeptMap[selectedSection.program_id] || '';
      const progCode = deptMap[dId]?.code || (selectedSection.name || '').trim().split(/\s+/)[0] || 'Class';
      const curCode = (selectedSection.section_code || '').trim().toUpperCase();
      const suggestedCode = isYearUpgrade && curCode && !/^\d/.test(curCode) ? `${nextYr}${curCode}` : curCode;
      setPromoteNextName(`${progCode} Year ${nextYr}`);
      setPromoteNextCode(suggestedCode);
      setPromoteDetainedIds({});
    }
    setSubTab('promote');
  };

  const runDirectSectionPromote = async () => {
    if (!selectedSection || demoMode) return;
    if (!promoteNextCode.trim() || !promoteNextName.trim()) {
      onNotice('Enter the Next Class Label and Next Section Code before promoting.');
      return;
    }
    const detainedList = Object.entries(promoteDetainedIds).filter(([, v]) => v).map(([id]) => id);
    const curSem = selectedSection.semester_number || semesters.find((s) => s.id === selectedSection.semester_id)?.number || 1;
    const isYearUpgrade = curSem % 2 === 0;
    const confirmMsg = isYearUpgrade
      ? `Year Upgrade Promotion (Sem ${curSem} → Sem ${curSem + 1}):
Upgrade section "${selectedSection.section_code}" → "${promoteNextCode.trim().toUpperCase()}" (${promoteNextName.trim()})?

Promoted: ${Math.max(0, enrolledStudents.length - detainedList.length)} · Detained: ${detainedList.length}`
      : `Promote ${Math.max(0, enrolledStudents.length - detainedList.length)} student(s) from Sem ${curSem} → Sem ${curSem + 1} (${promoteNextName.trim()} · Sec ${promoteNextCode.trim().toUpperCase()})?`;
    if (!window.confirm(confirmMsg)) return;

    setPromoteBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_promote_section_auto_next', {
        p_from_section_id: selectedSection.id,
        p_to_section_code: promoteNextCode.trim().toUpperCase(),
        p_to_section_name: promoteNextName.trim(),
        p_detained_student_ids: detainedList,
      });
      if (error) throw error;
      const res = data as any;
      onNotice(`Promotion complete! Promoted: ${res?.promoted_count ?? 0}, Detained: ${res?.detained_count ?? 0} → ${res?.to_semester_label || 'Next Semester'} (Sec ${res?.to_section_code || promoteNextCode}).`);
      setPromoteDetainedIds({});
      await Promise.all([loadSectionDetails(selectedSection.id), loadAllApprovedStudents(), onRefreshParent()]);
      if (res?.to_section_id) setSelectedSectionId(res.to_section_id);
      setSubTab('subjects');
    } catch (err: any) {
      onNotice(`Promotion failed: ${err?.message || 'Could not promote section.'}`);
    } finally {
      setPromoteBusy(false);
    }
  };

  const removeFacultyMapping = async (mappingId: string) => {
    if (demoMode) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('teaching_assignments').delete().eq('id', mappingId);
      if (error) { onNotice(`Could not remove faculty assignment: ${error.message}`); return; }
      await onRefreshParent();
      onNotice('Faculty removed from section.');
    } finally {
      setBusy(false);
    }
  };

  const enrollSelectedStudents = async () => {
    if (!selectedSection || selectedStudentIds.size === 0 || demoMode) return;
    setBusy(true);
    try {
      const ids = [...selectedStudentIds];
      await supabase
        .from('enrollments')
        .update({ is_active: false, enrollment_status: 'transferred' })
        .in('student_id', ids)
        .eq('is_active', true)
        .neq('class_section_id', selectedSection.id);

      const rows = ids.map((student_id) => ({
        student_id,
        class_section_id: selectedSection.id,
        is_active: true,
        enrollment_status: 'active',
      }));
      const { error } = await supabase
        .from('enrollments')
        .upsert(rows, { onConflict: 'student_id,class_section_id' });
      if (error) { onNotice(`Could not enroll students: ${error.message}`); return; }

      // Sync college_code_id on student_profiles if section belongs to a college code
      if (selectedSection.college_code_id) {
        await supabase
          .from('student_profiles')
          .update({ college_code_id: selectedSection.college_code_id })
          .in('user_id', ids);
      }

      setSelectedStudentIds(new Set());
      await Promise.all([loadSectionDetails(selectedSection.id), loadAllApprovedStudents()]);
      onNotice(`Enrolled ${ids.length} student(s) into ${selectedSection.name} · Sec ${selectedSection.section_code}.`);
    } finally {
      setBusy(false);
    }
  };

  const removeStudentFromSection = async (enrollmentId: string) => {
    if (demoMode) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('enrollments').delete().eq('id', enrollmentId);
      if (error) { onNotice(`Could not remove student: ${error.message}`); return; }
      await Promise.all([loadSectionDetails(selectedSectionId), loadAllApprovedStudents()]);
      onNotice('Student removed from section.');
    } finally {
      setBusy(false);
    }
  };

  // Available subjects for this section (scoped by Programme + Semester unless "Show all semesters" is checked)
  const linkedSubIds = new Set(sectionSubjects.map((s) => s.subject_id));
  const selectedSemNumber = selectedSection?.semester_number || semesters.find((s) => s.id === selectedSection?.semester_id)?.number || null;
  const availableSubjectsToAdd = useMemo(() => {
    if (!selectedSection) return [];
    // Strictly keep only subjects matching this section's Programme (never leak another Programme's subjects)
    const progFiltered = subjects.filter(
      (s) => !linkedSubIds.has(s.id) && (!s.program_id || s.program_id === selectedSection.program_id)
    );
    if (showAllSemSubjects || !selectedSemNumber) return progFiltered;
    // Strictly match the section's semester number unless "All Semesters" is explicitly toggled
    return progFiltered.filter(
      (s) => !s.semester_number || Number(s.semester_number) === Number(selectedSemNumber)
    );
  }, [subjects, selectedSection, sectionSubjects, showAllSemSubjects, selectedSemNumber]);

  // Candidate students not yet in selectedSection
  const enrolledIdSet = new Set(enrolledStudents.map((e) => e.student_id));
  const candidateStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = allStudents.filter((s) => {
      if (enrolledIdSet.has(s.id)) return false;
      if (onlyUnenrolled && s.current_sections.length > 0) return false;
      if (onlySameDept && selectedSectionDeptId && s.department_id !== selectedSectionDeptId) return false;
      if (q && !`${s.roll_no} ${s.full_name} ${s.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      studentSortBy === 'name'
        ? a.full_name.localeCompare(b.full_name)
        : (a.roll_no || 'ZZZZ').localeCompare(b.roll_no || 'ZZZZ') || a.full_name.localeCompare(b.full_name)
    );
  }, [allStudents, enrolledStudents, onlyUnenrolled, onlySameDept, selectedSectionDeptId, studentSearch, studentSortBy]);

  const toggleCandidate = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top: Create College Code & Batch-Create Sections */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 16.5, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={18} color="var(--primary)" /> Create Campus Sections
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              Select a campus and create its sections using the shared programme batch. The same batch can be used by AURI and AURR.
            </p>
          </div>
          <button type="button" className="btn" onClick={() => setShowQuickCC((v) => !v)}>
            <Building2 size={15} /> {showQuickCC ? 'Close College Code Form' : '+ New College Code'}
          </button>
        </div>

        {showQuickCC && (
          <form onSubmit={createQuickCollegeCode} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr auto', gap: 10, padding: 12, marginBottom: 14, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-alt)' }}>
            <input placeholder="Code (e.g. AURR)" value={newCCCode} onChange={(e) => setNewCCCode(e.target.value)} required />
            <input placeholder="OU Numeric (e.g. 1325)" value={newCCNumeric} onChange={(e) => setNewCCNumeric(e.target.value)} />
            <input placeholder="Full College / Wing Name" value={newCCName} onChange={(e) => setNewCCName(e.target.value)} required />
            <button type="submit" className="btn btn-primary" disabled={busy}><Plus size={14} /> Add Code</button>
          </form>
        )}

        <form onSubmit={createSectionsBatch} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>1. College Code</label>
            <select value={secCollegeCodeId} onChange={(e) => setSecCollegeCodeId(e.target.value)}>
              <option value="">(Unassigned / Default)</option>
              {collegeCodes.map((cc) => (
                <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''} — {cc.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>2. Department</label>
            <select value={secDeptId} onChange={(e) => setSecDeptId(e.target.value)} required>
              {availableDeptsForCollege.length === 0 ? <option value="">No departments</option> : availableDeptsForCollege.map((d) => (
                <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>3. Programme</label>
            <select value={secProgramId} onChange={(e) => {
              const pid = e.target.value;
              setSecProgramId(pid);
              const pr = programs.find((x) => x.id === pid);
              if (pr) setSecClassName(`${pr.code} Year 1`);
            }} required>
              {deptPrograms.length === 0 ? <option value="">No programmes in dept</option> : deptPrograms.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>4. Shared Batch (Cohort)</label>
            <select value={secBatchId} onChange={(e) => setSecBatchId(e.target.value)}>
              <option value="">{matchingBatches.length === 0 ? 'No active batch yet' : 'Select Batch'}</option>
              {matchingBatches.map((b) => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>5. Semester (Start at Sem 1)</label>
            <select value={secSemesterId} onChange={(e) => setSecSemesterId(e.target.value)} required>
              {semestersForForm.map((s) => (
                <option key={s.id} value={s.id}>Sem {s.number} · {s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>5. Class Name</label>
            <input placeholder="e.g. MCA Year 1" value={secClassName} onChange={(e) => setSecClassName(e.target.value)} required />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>6. Section(s) (comma-separated)</label>
            <input placeholder="A1, A2, A3, A4" value={secCodesInput} onChange={(e) => setSecCodesInput(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={creatingSec} style={{ height: 38 }}>
            <Plus size={15} /> {creatingSec ? 'Creating…' : 'Create Section(s)'}
          </button>
        </form>
      </div>

      {/* Filter Bar for Sections */}
      <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 16px' }}>
        <strong style={{ fontSize: 13.5 }}>Filter Sections:</strong>
        <select value={filterCollegeCodeId} onChange={(e) => setFilterCollegeCodeId(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="ALL">All College Codes ({classSections.length})</option>
          {collegeCodes.map((cc) => (
            <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}</option>
          ))}
        </select>
        <select value={filterDeptId} onChange={(e) => setFilterDeptId(e.target.value)} style={{ maxWidth: 200 }}>
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
          ))}
        </select>
        <select value={filterSemId} onChange={(e) => setFilterSemId(e.target.value)} style={{ maxWidth: 200 }}>
          <option value="ALL">All Semesters</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>Sem {s.number} · {s.label}</option>
          ))}
        </select>
        <span className="badge badge-primary" style={{ marginLeft: 'auto' }}>{filteredSections.length} section(s)</span>
      </div>

      {/* Section Grid + Unified Section Manager */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(0, 2fr)', gap: 16, alignItems: 'start' }}>
        {/* Left: Sections List */}
        <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 620, overflowY: 'auto' }}>
          <div style={{ fontWeight: 700, fontSize: 14, padding: '2px 4px 6px', borderBottom: '1px solid var(--border)' }}>
            Sections ({filteredSections.length})
          </div>
          {filteredSections.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: 10 }}>
              No sections match the current filter. Create sections like A1, A2, A3, A4 above.
            </div>
          ) : (
            (() => {
              const groups = new Map<string, SectionRow[]>();
              for (const cs of filteredSections) {
                const key = cs.college_code_label || 'Shared / Unassigned';
                const arr = groups.get(key) || [];
                arr.push(cs);
                groups.set(key, arr);
              }
              return Array.from(groups.entries()).map(([ccLabel, items]) => (
                <div key={ccLabel} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--primary)', padding: '4px 4px 2px', borderBottom: '1px dashed var(--border)' }}>
                    {ccLabel} ({items.length})
                  </div>
                  {items.map((cs) => {
                    const dId = cs.department_id || programDeptMap[cs.program_id] || '';
                    const deptCode = deptMap[dId]?.code || '';
                    const facCount = mappings.filter((m) => m.class_section_id === cs.id).length;
                    const isSel = cs.id === selectedSectionId;
                    return (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() => setSelectedSectionId(cs.id)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          border: isSel ? '2px solid var(--primary)' : '1px solid var(--border)',
                          background: isSel ? 'var(--primary-soft)' : 'var(--surface-alt)',
                          color: 'var(--text)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: 14 }}>{formatSectionDisplayName(cs.name, deptCode)} · Sec {cs.section_code}</strong>
                          <span className="badge" style={{ fontSize: 10.5 }}>Sem {cs.semester_number || '?'}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {deptCode ? `${deptCode} · ` : ''}{cs.semester_label || 'Semester'} · {facCount} faculty
                        </div>
                      </button>
                    );
                  })}
                </div>
              ));
            })()
          )}
        </div>

        {/* Right: Selected Section Workspace (Subjects / Faculties / Students) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!selectedSection ? (
            <div style={{ color: 'var(--text-muted)', padding: 16 }}>Select a section on the left to manage its Subjects, Faculties, and Students.</div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: '1 1 260px' }}>
                  {editingSec ? (
                    <form onSubmit={handleUpdateSelectedSection} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      {collegeCodes.length > 0 && (
                        <select value={editSecCollegeId} onChange={(e) => setEditSecCollegeId(e.target.value)} style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
                          <option value="">Shared</option>
                          {collegeCodes.filter((c) => c.is_active).map((c) => (
                            <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? `-${c.numeric_code}` : ''}</option>
                          ))}
                        </select>
                      )}
                      <input value={editSecName} onChange={(e) => setEditSecName(e.target.value)} placeholder="Class Name" style={{ width: 150, padding: '5px 8px' }} required />
                      <input value={editSecCode} onChange={(e) => setEditSecCode(e.target.value)} placeholder="Sec Code (A1)" style={{ width: 95, padding: '5px 8px' }} required />
                      <button type="submit" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} disabled={busy}>Save</button>
                      <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setEditingSec(false)}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: 17 }}>{formatSectionDisplayName(selectedSection.name, deptMap[selectedSection.department_id || programDeptMap[selectedSection.program_id] || '']?.code || '')} · Section {selectedSection.section_code}</h3>
                        {selectedSection.college_code_label && <span className="badge badge-primary">{selectedSection.college_code_label}</span>}
                        {selectedSection.semester_label && <span className="badge">{selectedSection.semester_label}</span>}
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '3px 9px', fontSize: 11.5 }}
                          onClick={() => {
                            setEditSecName(selectedSection.name);
                            setEditSecCode(selectedSection.section_code);
                            setEditSecCollegeId(selectedSection.college_code_id || '');
                            setEditingSec(true);
                          }}
                        >
                          Edit Section
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: '3px 9px', fontSize: 11.5 }}
                          disabled={busy}
                          onClick={() => void handleDeleteSelectedSection()}
                        >
                          Remove Section
                        </button>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3 }}>
                        Manage subjects, assigned faculty, and enrolled students for this section.
                      </div>
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className={`btn ${subTab === 'subjects' ? 'btn-primary' : ''}`} onClick={() => setSubTab('subjects')}>
                    <BookOpen size={14} /> Subjects ({sectionSubjects.length})
                  </button>
                  <button type="button" className={`btn ${subTab === 'faculties' ? 'btn-primary' : ''}`} onClick={() => setSubTab('faculties')}>
                    <UserCheck size={14} /> Faculties ({sectionMappings.length})
                  </button>
                  <button type="button" className={`btn ${subTab === 'students' ? 'btn-primary' : ''}`} onClick={() => setSubTab('students')}>
                    <Users size={14} /> Students ({enrolledStudents.length})
                  </button>
                  <button type="button" className={`btn ${subTab === 'promote' ? 'btn-primary' : ''}`} onClick={openPromoteTabForSelected}>
                    <ArrowRight size={14} /> Promote
                  </button>
                </div>
              </div>

              {/* SUB-TAB 1: SUBJECTS */}
              {subTab === 'subjects' && (() => {
                const coreAvail = availableSubjectsToAdd.filter((s) => classifySubject(s) === 'core');
                const specAvailAll = availableSubjectsToAdd.filter((s) => classifySubject(s) === 'specialization');
                const specAvail = subSpecFilter === 'ALL'
                  ? specAvailAll
                  : specAvailAll.filter((s) => (s.specialization_id || '') === subSpecFilter);
                const pracAvail = availableSubjectsToAdd.filter((s) => classifySubject(s) === 'practical');
                const visibleAvail =
                  subKindFilter === 'core' ? coreAvail
                    : subKindFilter === 'specialization' ? specAvail
                    : subKindFilter === 'practical' ? pracAvail
                    : [...coreAvail, ...specAvail, ...pracAvail];

                const toggleGroup = (items: SubjectRow[]) => {
                  const allIn = items.length > 0 && items.every((it) => selectedSubjectIds.has(it.id));
                  setSelectedSubjectIds((prev) => {
                    const next = new Set(prev);
                    if (allIn) items.forEach((it) => next.delete(it.id));
                    else items.forEach((it) => next.add(it.id));
                    return next;
                  });
                };

                const renderGroup = (title: string, badgeClass: string, items: SubjectRow[]) => {
                  if (items.length === 0) return null;
                  const allIn = items.every((it) => selectedSubjectIds.has(it.id));
                  return (
                    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: 'var(--surface-alt)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className={`badge ${badgeClass}`}>{title}</span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{items.length} available</span>
                        </div>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => toggleGroup(items)}>
                          {allIn ? 'Clear Group' : `Select All ${title}`}
                        </button>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
                        {items.map((s) => {
                          const checked = selectedSubjectIds.has(s.id);
                          const specLabel = s.specialization_id ? specNameById[s.specialization_id] : '';
                          return (
                            <label
                              key={s.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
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
                                checked={checked}
                                style={{ width: 'auto', marginTop: 2 }}
                                onChange={() => setSelectedSubjectIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
                                  return next;
                                })}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div><strong className="mono">{s.code}</strong> — {s.name}</div>
                                {specLabel && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{specLabel}</div>}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                };

                const allVisibleSelected = visibleAvail.length > 0 && visibleAvail.every((s) => selectedSubjectIds.has(s.id));
                const subById = Object.fromEntries(subjects.map((s) => [s.id, s]));

                return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className={`btn ${subKindFilter === 'all' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setSubKindFilter('all')}>
                        All ({availableSubjectsToAdd.length})
                      </button>
                      <button type="button" className={`btn ${subKindFilter === 'core' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setSubKindFilter('core')}>
                        Core ({coreAvail.length})
                      </button>
                      <button type="button" className={`btn ${subKindFilter === 'specialization' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setSubKindFilter('specialization')}>
                        Specializations ({specAvailAll.length})
                      </button>
                      <button type="button" className={`btn ${subKindFilter === 'practical' ? 'btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setSubKindFilter('practical')}>
                        Practicals / Labs ({pracAvail.length})
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                        <input type="checkbox" checked={showAllSemSubjects} onChange={(e) => setShowAllSemSubjects(e.target.checked)} style={{ width: 'auto' }} />
                        All Semesters
                      </label>
                      {(subKindFilter === 'all' || subKindFilter === 'specialization') && specializations.length > 0 && (
                        <select value={subSpecFilter} onChange={(e) => setSubSpecFilter(e.target.value)} style={{ fontSize: 12, padding: '4px 8px' }}>
                          <option value="ALL">All Specializations</option>
                          {specializations
                            .filter((sp) => !selectedSection.program_id || !sp.program_id || sp.program_id === selectedSection.program_id)
                            .map((sp) => (
                              <option key={sp.id} value={sp.id}>{sp.code} — {sp.name}</option>
                            ))}
                        </select>
                      )}
                      {visibleAvail.length > 0 && (
                        <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => toggleGroup(visibleAvail)}>
                          {allVisibleSelected ? 'Clear All' : `Select All (${visibleAvail.length})`}
                        </button>
                      )}
                      <button type="button" className="btn btn-primary" disabled={selectedSubjectIds.size === 0 || busy} onClick={() => void addSelectedSubjectsToSection()}>
                        <Plus size={14} /> Add Selected ({selectedSubjectIds.size})
                      </button>
                    </div>
                  </div>

                  {visibleAvail.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '6px 2px' }}>
                      All matching subjects are already added to Section {selectedSection.section_code}.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(subKindFilter === 'all' || subKindFilter === 'core') && renderGroup('Core Subjects', 'badge-primary', coreAvail)}
                      {(subKindFilter === 'all' || subKindFilter === 'specialization') && renderGroup('Specialization / Elective Subjects', 'badge-info', specAvail)}
                      {(subKindFilter === 'all' || subKindFilter === 'practical') && renderGroup('Practical / Lab Subjects', 'badge-warn', pracAvail)}
                    </div>
                  )}

                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead><tr><th>Code</th><th>Subject Name</th><th>Category</th><th style={{ width: 90 }}>Action</th></tr></thead>
                      <tbody>
                        {sectionSubjects.length === 0 ? (
                          <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No subjects added to this section yet.</td></tr>
                        ) : sectionSubjects.map((s) => {
                          const meta = subById[s.subject_id];
                          const kind = meta ? classifySubject(meta) : 'core';
                          const specTxt = meta?.specialization_id ? specNameById[meta.specialization_id] : '';
                          return (
                          <tr key={s.link_id}>
                            <td className="mono">{s.code}</td>
                            <td><strong>{s.name}</strong></td>
                            <td>
                              {kind === 'practical' ? (
                                <span className="badge badge-warn">Practical / Lab</span>
                              ) : kind === 'specialization' ? (
                                <span className="badge badge-info">Specialization{specTxt ? ` · ${specTxt.split(' — ')[0]}` : ''}</span>
                              ) : (
                                <span className="badge badge-primary">Core</span>
                              )}
                            </td>
                            <td>
                              <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} disabled={busy} onClick={() => void removeSubjectFromSection(s.link_id)}>
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                );
              })()}

              {/* SUB-TAB 2: FACULTIES (Inline Subject Matrix + Cross-Section/Campus Safeguard) */}
              {subTab === 'faculties' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Assign faculty directly per subject below. A safeguard warning will prompt before assigning a faculty who already teaches the same subject in another section or across another College Code.
                  </div>
                  {sectionSubjects.length > 0 && (
                    <div className="erp-table-wrap">
                      <table className="erp-table">
                        <thead><tr><th>Section Subject</th><th>Assigned Faculty</th><th>Quick Assign Faculty</th></tr></thead>
                        <tbody>
                          {sectionSubjects.map((sub) => {
                            const rowMaps = sectionMappings.filter((m) => m.subject_id === sub.subject_id);
                            const draftFac = rowFacultyDrafts[sub.subject_id] || '';
                            return (
                              <tr key={sub.link_id}>
                                <td><strong className="mono">{sub.code}</strong> — {sub.name}</td>
                                <td>
                                  {rowMaps.length === 0 ? (
                                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Unassigned</span>
                                  ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                      {rowMaps.map((m) => (
                                        <span key={m.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                                          <span>{m.faculty_name}</span>
                                          <button type="button" className="btn btn-danger" style={{ padding: '2px 6px', fontSize: 11 }} disabled={busy} onClick={() => void removeFacultyMapping(m.id)}>
                                            <Trash2 size={11} />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <select
                                      value={draftFac}
                                      onChange={(e) => setRowFacultyDrafts((prev) => ({ ...prev, [sub.subject_id]: e.target.value }))}
                                      style={{ fontSize: 12, padding: '4px 6px', minWidth: 165 }}
                                    >
                                      <option value="">Select Faculty…</option>
                                      {facultyList.map((f) => (
                                        <option key={f.id} value={f.id}>{f.full_name}</option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      style={{ padding: '4px 9px', fontSize: 12 }}
                                      disabled={!draftFac || busy}
                                      onClick={() => void assignFacultyToSection(sub.subject_id, draftFac)}
                                    >
                                      <Plus size={12} /> Assign
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div style={{ borderTop: sectionSubjects.length > 0 ? '1px solid var(--border)' : 'none', paddingTop: sectionSubjects.length > 0 ? 10 : 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--text-muted)' }}>Or quick-assign any subject &amp; faculty:</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
                      <select value={assignSubId} onChange={(e) => setAssignSubId(e.target.value)}>
                        <option value="">Select Subject…</option>
                        {(sectionSubjects.length > 0 ? sectionSubjects.map((s) => ({ id: s.subject_id, code: s.code, name: s.name })) : subjects).map((s) => (
                          <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                        ))}
                      </select>
                      <select value={assignFacId} onChange={(e) => setAssignFacId(e.target.value)}>
                        <option value="">Select Faculty…</option>
                        {facultyList.map((f) => (
                          <option key={f.id} value={f.id}>{f.full_name} ({f.email})</option>
                        ))}
                      </select>
                      <button type="button" className="btn btn-primary" disabled={!assignSubId || !assignFacId || busy} onClick={() => void assignFacultyToSection()}>
                        <Plus size={14} /> Assign Faculty
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: STUDENTS */}
              {subTab === 'students' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Enrolled students */}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                      Currently Enrolled in {selectedSection.name} · Sec {selectedSection.section_code} ({enrolledStudents.length})
                    </div>
                    <div className="erp-table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
                      <table className="erp-table">
                        <thead><tr><th>Hall Ticket No.</th><th>Student Name</th><th>Email</th><th style={{ width: 80 }}>Remove</th></tr></thead>
                        <tbody>
                          {enrolledStudents.length === 0 ? (
                            <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No students enrolled in this section yet. Add students below.</td></tr>
                          ) : enrolledStudents.map((st) => (
                            <tr key={st.enrollment_id}>
                              <td className="mono">{st.roll_no || '—'}</td>
                              <td><strong>{st.full_name}</strong></td>
                              <td style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{st.email}</td>
                              <td>
                                <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} disabled={busy} onClick={() => void removeStudentFromSection(st.enrollment_id)}>
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Add students picker */}
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <strong style={{ fontSize: 13.5 }}>Add Students to Section {selectedSection.section_code}</strong>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                          <input type="checkbox" checked={onlyUnenrolled} onChange={(e) => setOnlyUnenrolled(e.target.checked)} /> Unenrolled only
                        </label>
                        {selectedSectionDeptId && (
                          <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                            <input type="checkbox" checked={onlySameDept} onChange={(e) => setOnlySameDept(e.target.checked)} /> Same department
                          </label>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={selectedStudentIds.size === 0 || busy}
                          onClick={() => void enrollSelectedStudents()}
                        >
                          <Plus size={14} /> Enroll Selected ({selectedStudentIds.size})
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                      <div style={{ position: 'relative', flex: '1 1 200px' }}>
                        <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
                        <input
                          style={{ paddingLeft: 30 }}
                          placeholder="Search student by Hall Ticket No., name, or email…"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                        />
                      </div>
                      <select value={studentSortBy} onChange={(e) => setStudentSortBy(e.target.value as 'roll_no' | 'name')} style={{ width: 'auto', fontSize: 12, padding: '6px 8px' }}>
                        <option value="roll_no">Sort: Roll / HTN</option>
                        <option value="name">Sort: Name (A–Z)</option>
                      </select>
                      {candidateStudents.length > 0 && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={bulkPickCount}
                            onChange={(e) => setBulkPickCount(Math.max(1, Number(e.target.value) || 1))}
                            style={{ width: 64, fontSize: 12, padding: '5px 6px' }}
                            title="Number of students to select from the top of the sorted list"
                          />
                          <button
                            type="button"
                            className="btn"
                            style={{ fontSize: 12, padding: '5px 9px' }}
                            onClick={() => setSelectedStudentIds(new Set(candidateStudents.slice(0, bulkPickCount).map((c) => c.id)))}
                          >
                            Select First {Math.min(bulkPickCount, candidateStudents.length)}
                          </button>
                        </div>
                      )}
                      {candidateStudents.length > 0 && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            if (selectedStudentIds.size === candidateStudents.length) {
                              setSelectedStudentIds(new Set());
                            } else {
                              setSelectedStudentIds(new Set(candidateStudents.map((s) => s.id)));
                            }
                          }}
                        >
                          {selectedStudentIds.size === candidateStudents.length ? 'Clear All' : `Select All (${candidateStudents.length})`}
                        </button>
                      )}
                    </div>
                    <div className="erp-table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
                      <table className="erp-table">
                        <thead><tr><th style={{ width: 40 }}></th><th>Hall Ticket No.</th><th>Student Name</th><th>Email</th></tr></thead>
                        <tbody>
                          {candidateStudents.length === 0 ? (
                            <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No matching approved students found. Uncheck "Unenrolled only" to view already-enrolled students.</td></tr>
                          ) : candidateStudents.slice(0, 100).map((st) => (
                            <tr key={st.id} onClick={() => toggleCandidate(st.id)} style={{ cursor: 'pointer' }}>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={selectedStudentIds.has(st.id)}
                                  onChange={() => toggleCandidate(st.id)}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </td>
                              <td className="mono">{st.roll_no || '—'}</td>
                              <td><strong>{st.full_name}</strong></td>
                              <td style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{st.email}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 4: DIRECT PROMOTE TO NEXT SEMESTER (With Year Upgrade Prompt) */}
              {subTab === 'promote' && (() => {
                const curSem = selectedSection.semester_number || semesters.find((s) => s.id === selectedSection.semester_id)?.number || 1;
                const isYearUpgrade = curSem % 2 === 0;
                const detainedCount = Object.values(promoteDetainedIds).filter(Boolean).length;
                const promoteCount = Math.max(0, enrolledStudents.length - detainedCount);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isYearUpgrade ? '1px solid rgba(245, 158, 11, 0.55)' : '1px solid var(--border)',
                      background: isYearUpgrade ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-alt)',
                      fontSize: 12.5,
                    }}>
                      {isYearUpgrade ? (
                        <>
                          <strong>Year Upgrade (Sem {curSem} → Sem {curSem + 1}):</strong> Confirm or edit the upgraded Year-{Math.ceil((curSem + 1) / 2)} section code below (for example: <code>A → 2A</code>, <code>B → 2B</code>, or <code>A1 → B1</code>).
                        </>
                      ) : (
                        <>
                          <strong>Same-Year Promotion (Sem {curSem} → Sem {curSem + 1}):</strong> Students stay in the same section code (<code>{selectedSection.section_code}</code>). Previous semester records remain locked read-only.
                        </>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end' }}>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Next Class Label</label>
                        <input value={promoteNextName} onChange={(e) => setPromoteNextName(e.target.value)} placeholder="e.g. MCA Year 2" />
                      </div>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          {isYearUpgrade ? 'Upgraded Section Code (Year Upgrade)' : 'Next Section Code (Same Section)'}
                        </label>
                        <input value={promoteNextCode} onChange={(e) => setPromoteNextCode(e.target.value.toUpperCase())} placeholder="e.g. 2A, B1" />
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={promoteBusy || enrolledStudents.length === 0 || !promoteNextCode.trim()}
                        onClick={() => void runDirectSectionPromote()}
                      >
                        <ArrowRight size={14} /> {promoteBusy ? 'Promoting…' : `Promote ${promoteCount} Student(s)`}
                      </button>
                    </div>

                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                        Optional: Check Detained Students to Hold Back ({enrolledStudents.length} active in this section)
                      </div>
                      {enrolledStudents.length === 0 ? (
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No active students enrolled in this section to promote.</div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                          {enrolledStudents.map((st) => (
                            <label
                              key={st.student_id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '5px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border)',
                                fontSize: 12,
                                cursor: 'pointer',
                                background: promoteDetainedIds[st.student_id] ? 'rgba(239, 68, 68, 0.14)' : 'var(--surface-alt)',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(promoteDetainedIds[st.student_id])}
                                onChange={(e) => setPromoteDetainedIds((prev) => ({ ...prev, [st.student_id]: e.target.checked }))}
                              />
                              <span>{st.roll_no ? `${st.roll_no} · ` : ''}{st.full_name}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
