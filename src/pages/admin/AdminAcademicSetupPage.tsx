import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, Copy, Pencil, Plus, Printer, Trash2, X, RefreshCw, CheckCircle2, Circle } from 'lucide-react';
import { fetchPeriods, Period, savePeriods } from '../../lib/periods';
import { useAuth } from '../../contexts/AuthContext';
import { isDemoProfile, supabase } from '../../lib/supabase';
import { getDynamicSemesterNumbers } from '../../lib/hallTicketUtils';
import { AdminBatchesAndPassoutPanel } from './AdminBatchesAndPassoutPanel';
import { AdminSectionsWorkspace } from './AdminSectionsWorkspace';
import { AdminFacultyAssignmentsWorkspace } from './AdminFacultyAssignmentsWorkspace';
import { PromotionGovernancePanel } from '../../components/PromotionGovernancePanel';


export const AdminAcademicSetupPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  type AcademicSetupTab = 'college_codes' | 'departments' | 'programs' | 'batches' | 'sections' | 'specializations' | 'subjects' | 'faculty_map' | 'timetable' | 'semesters' | 'reconciliation' | 'passout_batches' | 'backlog_students';
  const [searchParams, setSearchParams] = useSearchParams();
  const VALID_TABS: AcademicSetupTab[] = ['college_codes', 'departments', 'programs', 'batches', 'sections', 'specializations', 'subjects', 'faculty_map', 'timetable', 'semesters', 'reconciliation', 'passout_batches', 'backlog_students'];
  const initialTab = (VALID_TABS.includes(searchParams.get('tab') as AcademicSetupTab) ? searchParams.get('tab') : 'departments') as AcademicSetupTab;
  const [tab, setTabState] = useState<AcademicSetupTab>(initialTab);
  const [stageNavMode, setStageNavMode] = useState<'dropdown' | 'expanded'>('dropdown');
  const [openStageMenu, setOpenStageMenu] = useState<number | null>(null);
  const stageNavRef = useRef<HTMLDivElement | null>(null);
  const setTab = (next: AcademicSetupTab) => {
    setTabState(next);
    setOpenStageMenu(null);
    setSearchParams((prev) => { const p = new URLSearchParams(prev); p.set('tab', next); return p; }, { replace: true });
  };
  useEffect(() => {
    if (openStageMenu === null) return;
    const onDocClick = (e: MouseEvent) => {
      if (stageNavRef.current && !stageNavRef.current.contains(e.target as Node)) {
        setOpenStageMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenStageMenu(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [openStageMenu]);
  useEffect(() => {
    const q = searchParams.get('tab') as AcademicSetupTab | null;
    if (q && VALID_TABS.includes(q) && q !== tab) setTabState(q);
  }, [searchParams]);
  const [userSyncStats, setUserSyncStats] = useState<{ pending: number; students: number; faculty: number }>({ pending: 0, students: 0, faculty: 0 });
  useEffect(() => {
    if (demo) return;
    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('status', 'approved'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).in('role', ['faculty', 'hod']).eq('status', 'approved'),
    ]).then(([pRes, sRes, fRes]) => {
      setUserSyncStats({
        pending: pRes.count || 0,
        students: sRes.count || 0,
        faculty: fRes.count || 0,
      });
    }).catch(() => {});
  }, [demo, tab]);
  const [legacyMappings, setLegacyMappings] = useState<Array<{ record_type: 'subject' | 'specialization' | 'exam_cycle'; record_id: string; department_id: string | null; record_code: string | null; record_name: string; semester_number: number | null; scope_note: string }>>([]);
  const [mappingProgramDrafts, setMappingProgramDrafts] = useState<Record<string, string>>({});
  const [programs, setPrograms] = useState<Array<{ id: string; department_id: string; code: string; name: string; duration_years: number; total_semesters: number | null; study_years: number | null; default_section_capacity: number; is_active: boolean }>>([]);
  const [programDeptId, setProgramDeptId] = useState('');
  const [programCode, setProgramCode] = useState('');
  const [programName, setProgramName] = useState('');
  const [programDurationYears, setProgramDurationYears] = useState(0); // informational programme metadata
  const [programTotalSemesters, setProgramTotalSemesters] = useState(0);
  const [programStudyYears, setProgramStudyYears] = useState(0);
  const [programDrafts, setProgramDrafts] = useState<Record<string, { code: string; name: string; duration_years: number; total_semesters: number; study_years: number; default_section_capacity: number }>>({});
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [specs, setSpecs] = useState<Array<{ id: string; department_id: string; program_id?: string | null; code: string; name: string; dept_name?: string; program_name?: string }>>([]);
  const [specDeptId, setSpecDeptId] = useState('');
  const [specCode, setSpecCode] = useState('');
  const [specName, setSpecName] = useState('');
  const [specProgramId, setSpecProgramId] = useState('');
  const [subSpecId, setSubSpecId] = useState('');
  const [notice, setNotice] = useState('');
  const [setupLoading, setSetupLoading] = useState(!demo);
  const [showSetupChecklist, setShowSetupChecklist] = useState(false);

  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>(
    demo ? [{ id: 'd1', code: 'CS', name: 'Computer Science & Applications' }] : []
  );
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptCollegeMap, setDeptCollegeMap] = useState<Record<string, string[]>>({});
  const [newDeptCollegeIds, setNewDeptCollegeIds] = useState<string[]>([]);

  // Dynamic Admin-managed College Codes (zero hardcoded codes)
  const [collegeCodes, setCollegeCodes] = useState<Array<{ id: string; code: string; numeric_code: string | null; name: string; is_active: boolean }>>([]);
  const [ccCode, setCcCode] = useState('');
  const [ccNumeric, setCcNumeric] = useState('');
  const [ccName, setCcName] = useState('');

  // Class / Sections & Section-to-Subject mappings
  const [classSections, setClassSections] = useState<Array<{ id: string; name: string; section_code: string; program_id: string; semester_id: string; batch_id?: string | null; college_code_id: string | null; college_code_label: string; program_code: string; department_id: string; semester_number: number | null; semester_label: string; label: string }>>([]);
  const [sectionSubjects, setSectionSubjects] = useState<Array<{ id: string; class_section_id: string; subject_id: string; subject_code: string; subject_name: string; semester_number: number | null }>>([]);
  const [secCollegeCodeId, setSecCollegeCodeId] = useState('');
  const [assignSectionId, setAssignSectionId] = useState('');
  const [assignSectionSubjectId, setAssignSectionSubjectId] = useState('');
  const [facSectionId, setFacSectionId] = useState('');
  const [facSectionSubjectId, setFacSectionSubjectId] = useState('');

  const [subjects, setSubjects] = useState<Array<{ id: string; code: string; name: string; credits: number; subject_type?: string; subject_category?: string; department_id?: string; program_id?: string | null; semester_number?: number; specialization_id?: string | null }>>(
    demo ? [{ id: 's1', code: 'CS501', name: 'Database Management Systems', credits: 4 }] : []
  );
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subProgramId, setSubProgramId] = useState('');
  const [subCategory, setSubCategory] = useState('core');
  const [subCredits, setSubCredits] = useState<number>(4);
  const [subSemester, setSubSemester] = useState(1);
  const [subFilterDept, setSubFilterDept] = useState('all');
  const [subFilterSem, setSubFilterSem] = useState<'all' | number>('all');
  const [semDraft, setSemDraft] = useState<Record<string, number>>({});
  const [mapSemesterId, setMapSemesterId] = useState('');
  const [creditDraft, setCreditDraft] = useState<Record<string, string>>({});
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [subType, setSubType] = useState<'theory' | 'practical'>('theory');
  const [promoSourceSec, setPromoSourceSec] = useState('');
  const [promoTargetSec, setPromoTargetSec] = useState('');
  const [promoSections, setPromoSections] = useState<Array<{ id: string; label: string }>>([]);

  const [facultyList, setFacultyList] = useState<Array<{ id: string; full_name: string; email: string; role: string }>>(
    demo ? [{ id: 'f1', full_name: 'Dr. Ananya Rao', email: 'ananya@college.edu', role: 'faculty' }] : []
  );
  const [mappings, setMappings] = useState<Array<{ id: string; faculty: string; faculty_id?: string; cls: string; class_section_id?: string; subject: string; subject_id?: string }>>(
    demo ? [{ id: 'm1', faculty: 'Dr. Ananya Rao', faculty_id: 'f1', cls: 'Programme A · Year 1 · Section A', class_section_id: 'cs1', subject: 'CS501 — Database Management Systems', subject_id: 's1' }] : []
  );
  const [quickFacDraft, setQuickFacDraft] = useState<Record<string, string>>({});
  const [mappingFilterSec, setMappingFilterSec] = useState('all');
  const [mappingSearch, setMappingSearch] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState(demo ? 'f1' : '');
  const [clsName, setClsName] = useState('');
  const [clsSection, setClsSection] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState(demo ? 's1' : '');

  const [periods, setPeriods] = useState<Period[]>([]);
  const [editingPeriodIdx, setEditingPeriodIdx] = useState<number | null>(null);
  const [newPeriodLabel, setNewPeriodLabel] = useState('');
  const [newPeriodStart, setNewPeriodStart] = useState('');
  const [newPeriodEnd, setNewPeriodEnd] = useState('');

  const [timetable, setTimetable] = useState<Array<{ id: string; day: string; dayNum?: number; startTime?: string; endTime?: string; period: string; cls: string; class_section_id?: string; faculty_id?: string; subject_id?: string; subject: string; faculty: string; room: string; semMismatch?: boolean }>>(
    demo ? [{ id: 't1', day: 'Monday', dayNum: 1, startTime: '09:30', endTime: '10:30', period: '09:30 – 10:30', cls: 'Programme A · Year 1 · A', class_section_id: 'cs1', faculty_id: 'f1', subject_id: 's1', subject: 'CS501 — DBMS', faculty: 'Dr. Ananya Rao', room: 'Lab 302' }] : []
  );
  const [ttMappingId, setTtMappingId] = useState(demo ? 'm1' : '');
  const [ttDay, setTtDay] = useState('1');
  const [ttPeriodIdx, setTtPeriodIdx] = useState(0);
  const [ttRoom, setTtRoom] = useState('');
  const [ttViewMode, setTtViewMode] = useState<'grid' | 'teacher' | 'list'>('grid');
  const [ttFilterSecId, setTtFilterSecId] = useState('');
  const [ttFilterFacultyId, setTtFilterFacultyId] = useState(demo ? 'f1' : '');
  const [ttCopyTargetSecId, setTtCopyTargetSecId] = useState('');
  const [ttShowCopyBar, setTtShowCopyBar] = useState(false);
  const [ttAutoBusy, setTtAutoBusy] = useState(false);
  const [ttAutoPerWeek, setTtAutoPerWeek] = useState(4);
  const [ttAutoRoom, setTtAutoRoom] = useState('');
  const [quickSemBusy, setQuickSemBusy] = useState(false);
  const [ttQuickCell, setTtQuickCell] = useState<{ dayNum: number; periodIdx: number; editSlotId?: string } | null>(null);

  const [semesters, setSemesters] = useState<Array<{ id: string; number: number; label: string; is_active: boolean; academic_year_id?: string | null; academic_year_label?: string | null; academic_year_start?: string | null; academic_year_end?: string | null }>>(
    demo ? [{ id: 'sem1', number: 1, label: '2026–27 · Semester 1', is_active: true, academic_year_label: '2026-2028' }] : []
  );
  const [batches, setBatches] = useState<Array<{
    id: string;
    label: string;
    start_year: number;
    end_year: number;
    status: string;
    program_id: string;
    college_code_id?: string | null;
    program_code: string;
    program_name: string;
    total_semesters: number;
    college_code_label: string;
  }>>([]);
  const [semViewMode, setSemViewMode] = useState<'by_batch' | 'table'>('by_batch');
  const [semFilterBatchId, setSemFilterBatchId] = useState<string>('all');
  const [newSemBatchId, setNewSemBatchId] = useState<string>('');
  const [newSemYear, setNewSemYear] = useState('');
  const [newSemYearStart, setNewSemYearStart] = useState('');
  const [newSemYearEnd, setNewSemYearEnd] = useState('');
  const [newSemNum, setNewSemNum] = useState(1);
  const [newSemLabel, setNewSemLabel] = useState('');

  // Inline Edit states across all Academic Setup tabs
  const [editCcId, setEditCcId] = useState<string | null>(null);
  const [editCcDraft, setEditCcDraft] = useState({ code: '', numeric_code: '', name: '' });
  const [editDeptId, setEditDeptId] = useState<string | null>(null);
  const [editDeptDraft, setEditDeptDraft] = useState({ code: '', name: '' });
  const [editSemId, setEditSemId] = useState<string | null>(null);
  const [editSemDraft, setEditSemDraft] = useState({ number: 1, label: '' });
  const [editSpecId, setEditSpecId] = useState<string | null>(null);
  const [editSpecDraft, setEditSpecDraft] = useState({ code: '', name: '' });
  const [editSubId, setEditSubId] = useState<string | null>(null);
  const [editSubDraft, setEditSubDraft] = useState({ code: '', name: '', subject_category: 'core', subject_type: 'theory', semester_number: 1, credits: 3 });
  const [editSecId, setEditSecId] = useState<string | null>(null);
  const [editSecDraft, setEditSecDraft] = useState({ college_code_id: '', name: '', section_code: '' });
  const [editSlotId, setEditSlotId] = useState<string | null>(null);
  const [editSlotDraft, setEditSlotDraft] = useState({ room: '' });

  const DAY_NAMES: Record<number, string> = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };
  const dynamicSemesterNumbers = getDynamicSemesterNumbers(semesters);
  const selectedSubjectProgram = programs.find((p) => p.id === subProgramId);
  const subjectProgramSemesterOptions = dynamicSemesterNumbers.filter((n) => !selectedSubjectProgram?.total_semesters || n <= selectedSubjectProgram.total_semesters);
  const subjectSemesterOptions = getDynamicSemesterNumbers(
    semesters,
    subjects.map((s) => s.semester_number)
  );

  const loadAllLive = async () => {
    if (demo) return;
    setSetupLoading(true);
    try {
    const results = await Promise.all([
      supabase.from('departments').select('id, code, name').order('name'),
      supabase.from('programs').select('id, department_id, code, name, duration_years, total_semesters, study_years, default_section_capacity, is_active').order('name'),
      supabase.from('specializations').select('id, department_id, program_id, code, name, departments(code, name), programs(code, name)').order('name'),
      supabase.from('subjects').select('id, code, name, credits, subject_type, subject_category, department_id, program_id, semester_number, specialization_id, programs(code, name)').order('semester_number').order('code'),
      supabase.from('profiles').select('id, full_name, email, role').in('role', ['faculty', 'hod']).eq('status', 'approved').order('full_name'),
      supabase.from('semesters').select('id, number, label, is_active, academic_year_id, academic_years(id, label, start_date, end_date)').order('number'),
      supabase.from('teaching_assignments').select('id, faculty_id, class_section_id, subject_id, profiles:faculty_id(full_name), subjects(code, name, semester_number), class_sections(name, section_code, semesters(label))'),
      supabase.from('weekly_schedule_slots').select('id, day_of_week, start_time, end_time, room, teaching_assignments(class_section_id, faculty_id, subject_id, profiles:faculty_id(full_name), subjects(code, name, semester_number), class_sections(name, section_code, semesters(number, label)))').order('day_of_week'),
      supabase.from('v_v55_programme_mapping_review').select('record_type, record_id, department_id, record_code, record_name, semester_number, scope_note').order('record_type').order('record_name'),
      supabase.from('college_codes').select('id, code, numeric_code, name, is_active').order('code'),
      supabase.from('class_sections').select('id, name, section_code, program_id, semester_id, batch_id, college_code_id, college_codes(code, numeric_code), semesters(number, label), programs(code, department_id, departments(code))').order('name'),
      supabase.from('class_section_subjects').select('id, class_section_id, subject_id, subjects(code, name, semester_number)'),
      Promise.resolve(supabase.from('department_college_codes').select('department_id, college_code_id')).then((r) => r, () => ({ data: null, error: true as any })),
      Promise.resolve(
        supabase
          .from('batches')
          .select('id, label, start_year, end_year, status, program_id, college_code_id, programs(code, name, duration_years, total_semesters), college_codes(code, numeric_code)')
          .order('start_year', { ascending: false })
      ).then((r) => r, () => ({ data: null, error: true as any })),
    ]);
    const [deptsRes, programsRes, specsRes, subsRes, facRes, semRes, taRes, slotsRes, mappingRes, ccRes, csRes, cssRes, dccRes, bRes] = results;
    const coreFailed = [deptsRes, programsRes, specsRes, subsRes, facRes, semRes, taRes, slotsRes].find((result) => result.error);
    if (coreFailed?.error) throw coreFailed.error;

    if (mappingRes.data) {
      const rows = mappingRes.data as any[];
      setLegacyMappings(rows);
      setMappingProgramDrafts((prev) => Object.fromEntries(rows.map((row) => [row.record_id, prev[row.record_id] || ''])));
    }
    if (deptsRes.data) {
      setDepartments(deptsRes.data);
      if (deptsRes.data.length > 0 && !selectedDeptId) setSelectedDeptId(deptsRes.data[0].id);
      if (deptsRes.data.length > 0 && !specDeptId) setSpecDeptId(deptsRes.data[0].id);
    }
    if (programsRes.data) {
      const rows = programsRes.data as any[];
      setPrograms(rows.map((p) => ({ ...p, duration_years: Number(p.duration_years), total_semesters: p.total_semesters == null ? null : Number(p.total_semesters), study_years: p.study_years == null ? null : Number(p.study_years), is_active: p.is_active !== false })));
      setProgramDrafts(Object.fromEntries(rows.map((p) => [p.id, { code: p.code, name: p.name, duration_years: Number(p.duration_years), total_semesters: Number(p.total_semesters || 0), study_years: Number(p.study_years || 0), default_section_capacity: Number(p.default_section_capacity || 60) }])));
      const firstActive = rows.find((p) => p.is_active !== false);
      const selectedStillActive = rows.some((p) => p.id === selectedProgramId && p.is_active !== false);
      if (firstActive && !selectedStillActive) setSelectedProgramId(firstActive.id);
      if (firstActive && !subProgramId) setSubProgramId(firstActive.id);
      if (!firstActive) setSelectedProgramId('');
      if (deptsRes.data?.length && !programDeptId) setProgramDeptId(deptsRes.data[0].id);
    }
    if (specsRes.data) {
      setSpecs(specsRes.data.map((sp: any) => ({ id: sp.id, department_id: sp.department_id, program_id: sp.program_id || null, code: sp.code, name: sp.name, dept_name: sp.departments ? `${sp.departments.code} — ${sp.departments.name}` : '', program_name: sp.programs ? `${sp.programs.code} — ${sp.programs.name}` : 'All programmes in department' })));
    }
    if (subsRes.data) {
      setSubjects(subsRes.data);
      setCreditDraft(Object.fromEntries(subsRes.data.map((sb: any) => [sb.id, String(sb.credits ?? 4)])));
      if (subsRes.data.length > 0 && !selectedSubjectId) setSelectedSubjectId(subsRes.data[0].id);
    }
    if (facRes.data) {
      setFacultyList(facRes.data);
      if (facRes.data.length > 0 && !selectedFacultyId) setSelectedFacultyId(facRes.data[0].id);
      if (facRes.data.length > 0 && !ttFilterFacultyId) setTtFilterFacultyId(facRes.data[0].id);
    }
    if (semRes.data) {
      const sList = (semRes.data as any[]).map((row) => ({
        id: row.id,
        number: row.number,
        label: row.label,
        is_active: row.is_active,
        academic_year_id: row.academic_year_id || null,
        academic_year_label: row.academic_years?.label || null,
        academic_year_start: row.academic_years?.start_date || null,
        academic_year_end: row.academic_years?.end_date || null,
      }));
      setSemesters(sList);
      if (sList.length > 0) {
        const activeFirst = sList.find((x) => x.is_active) || sList[0];
        if (!mapSemesterId) setMapSemesterId(activeFirst.id);
        const availNums = getDynamicSemesterNumbers(sList);
        if (!availNums.includes(subSemester)) {
          setSubSemester(Number(activeFirst.number) || availNums[0]);
        }
      }
    }
    if (!ccRes.error && ccRes.data) {
      setCollegeCodes(ccRes.data as any[]);
      setNewDeptCollegeIds((prev) => (prev.length > 0 ? prev : (ccRes.data as any[]).filter((c) => c.is_active).map((c) => c.id)));
    }
    if (!dccRes.error && dccRes.data) {
      const dcm: Record<string, string[]> = {};
      (dccRes.data as any[]).forEach((row) => {
        dcm[row.department_id] = [...(dcm[row.department_id] || []), row.college_code_id];
      });
      setDeptCollegeMap(dcm);
    }
    if (!bRes.error && bRes.data) {
      setBatches(
        (bRes.data as any[]).map((b) => ({
          id: b.id,
          label: b.label,
          start_year: Number(b.start_year),
          end_year: Number(b.end_year),
          status: b.status || 'active',
          program_id: b.program_id,
          college_code_id: b.college_code_id || null,
          program_code: b.programs?.code || '',
          program_name: b.programs?.name || '',
          total_semesters: Number(b.programs?.total_semesters || ((b.programs?.duration_years || 2) * 2) || 4),
          college_code_label: b.college_codes?.code ? `${b.college_codes.code}${b.college_codes.numeric_code ? `-${b.college_codes.numeric_code}` : ''}` : '',
        }))
      );
    }
    if (csRes.error) {
      // Fallback if migration 056 has not been applied yet on an older DB
      const { data: legacyCs, error: legacyErr } = await supabase.from('class_sections').select('id, name, section_code, program_id, semester_id, semesters(number, label), programs(code, department_id, departments(code))').order('name');
      if (legacyErr) throw legacyErr;
      const mappedLegacy = (legacyCs || []).map((c: any) => {
        const dCode = c.programs?.departments?.code;
        const pCode = c.programs?.code || '';
        const label = `${dCode ? `[${dCode}] ` : ''}${pCode ? `${pCode} · ` : ''}${c.name} · Sec ${c.section_code}${c.semesters?.label ? ` (${c.semesters.label})` : ''}`;
        return {
          id: c.id,
          name: c.name,
          section_code: c.section_code,
          program_id: c.program_id,
          semester_id: c.semester_id,
          college_code_id: null,
          college_code_label: '',
          program_code: pCode,
          department_id: c.programs?.department_id || '',
          semester_number: c.semesters?.number ?? null,
          semester_label: c.semesters?.label || '',
          label,
        };
      });
      setClassSections(mappedLegacy);
      setPromoSections(mappedLegacy.map((x) => ({ id: x.id, label: x.label })));
      if (mappedLegacy.length > 0 && !promoSourceSec) setPromoSourceSec(mappedLegacy[0].id);
      if (mappedLegacy.length > 1 && !promoTargetSec) setPromoTargetSec(mappedLegacy[1].id);
      if (mappedLegacy.length > 0 && !assignSectionId) setAssignSectionId(mappedLegacy[0].id);
      if (mappedLegacy.length > 0 && !facSectionId) setFacSectionId(mappedLegacy[0].id);
    } else if (csRes.data) {
      const mappedFull = (csRes.data as any[]).map((c: any) => {
        const ccCodeTxt = c.college_codes?.code ? `${c.college_codes.code}${c.college_codes.numeric_code ? `-${c.college_codes.numeric_code}` : ''}` : '';
        const pCode = c.programs?.code || '';
        const dCode = c.programs?.departments?.code || '';
        const prefix = ccCodeTxt ? `[${ccCodeTxt}] ` : dCode ? `[${dCode}] ` : '';
        const label = `${prefix}${pCode ? `${pCode} · ` : ''}${c.name} · Sec ${c.section_code}${c.semesters?.label ? ` (${c.semesters.label})` : ''}`;
        return {
          id: c.id,
          name: c.name,
          section_code: c.section_code,
          program_id: c.program_id,
          semester_id: c.semester_id,
          batch_id: c.batch_id || null,
          college_code_id: c.college_code_id || null,
          college_code_label: ccCodeTxt,
          program_code: pCode,
          department_id: c.programs?.department_id || '',
          semester_number: c.semesters?.number ?? null,
          semester_label: c.semesters?.label || '',
          label,
        };
      });
      setClassSections(mappedFull);
      setPromoSections(mappedFull.map((x) => ({ id: x.id, label: x.label })));
      if (mappedFull.length > 0 && !promoSourceSec) setPromoSourceSec(mappedFull[0].id);
      if (mappedFull.length > 1 && !promoTargetSec) setPromoTargetSec(mappedFull[1].id);
      if (mappedFull.length > 0 && !assignSectionId) setAssignSectionId(mappedFull[0].id);
      if (mappedFull.length > 0 && !facSectionId) setFacSectionId(mappedFull[0].id);
      if (mappedFull.length > 0 && !ttFilterSecId) setTtFilterSecId(mappedFull[0].id);
    }
    if (!cssRes.error && cssRes.data) {
      setSectionSubjects(
        (cssRes.data as any[]).map((row) => ({
          id: row.id,
          class_section_id: row.class_section_id,
          subject_id: row.subject_id,
          subject_code: row.subjects?.code || '',
          subject_name: row.subjects?.name || '',
          semester_number: row.subjects?.semester_number ?? null,
        }))
      );
    }
    if (taRes.data) {
      const mapped = taRes.data.map((m: any) => ({
        id: m.id,
        faculty: m.profiles?.full_name || 'Faculty',
        faculty_id: m.faculty_id || '',
        cls: m.class_sections ? `${m.class_sections.name} · Sec ${m.class_sections.section_code}${m.class_sections.semesters?.label ? ` (${m.class_sections.semesters.label})` : ''}` : 'Class',
        class_section_id: m.class_section_id || '',
        subject: m.subjects ? `[S${m.subjects.semester_number ?? 1}] ${m.subjects.code} — ${m.subjects.name}` : 'Subject',
        subject_id: m.subject_id || '',
      }));
      setMappings(mapped);
      if (mapped.length > 0 && !ttMappingId) setTtMappingId(mapped[0].id);
    }
    if (slotsRes.data) {
      setTimetable(
        slotsRes.data.map((s: any) => {
          const cs = s.teaching_assignments?.class_sections;
          const sb = s.teaching_assignments?.subjects;
          const clsSemNum = cs?.semesters?.number !== null && cs?.semesters?.number !== undefined ? Number(cs.semesters.number) : null;
          const subSemNum = sb?.semester_number !== null && sb?.semester_number !== undefined ? Number(sb.semester_number) : null;
          return {
            id: s.id,
            day: DAY_NAMES[s.day_of_week] || `Day ${s.day_of_week}`,
            dayNum: Number(s.day_of_week),
            startTime: String(s.start_time).slice(0, 5),
            endTime: String(s.end_time).slice(0, 5),
            period: `${String(s.start_time).slice(0, 5)} – ${String(s.end_time).slice(0, 5)}`,
            cls: cs ? `${cs.name} · Sec ${cs.section_code}${cs.semesters?.label ? ` (${cs.semesters.label})` : ''}` : 'Class',
            class_section_id: s.teaching_assignments?.class_section_id || '',
            faculty_id: s.teaching_assignments?.faculty_id || '',
            subject_id: s.teaching_assignments?.subject_id || '',
            subject: sb ? `[S${subSemNum ?? 1}] ${sb.code} — ${sb.name}` : 'Subject',
            faculty: s.teaching_assignments?.profiles?.full_name || 'Faculty',
            room: s.room || 'TBA',
            semMismatch: clsSemNum !== null && subSemNum !== null && clsSemNum !== subSemNum,
          };
        })
      );
    }
    } catch (error: any) {
      setNotice(`Could not load Academic Setup: ${error?.message || 'Please check your connection and retry.'}`);
    } finally {
      setSetupLoading(false);
    }
  };

  useEffect(() => {
    void loadAllLive();
  }, [demo]);

  // Keep selectedSubjectId strictly synced to the chosen semester in Step 4 (never silently fall back to wrong-semester subjects)
  useEffect(() => {
    const chosenSemNum = semesters.find((x) => x.id === mapSemesterId)?.number;
    const selectedProgram = programs.find((p) => p.id === selectedProgramId);
    const inProgramDepartment = selectedProgram ? subjects.filter((s) => s.department_id === selectedProgram.department_id && (!s.program_id || s.program_id === selectedProgram.id)) : [];
    const matching = (chosenSemNum ? inProgramDepartment.filter((s) => (s.semester_number ?? 1) === chosenSemNum) : inProgramDepartment);
    if (matching.length === 0) {
      if (selectedSubjectId !== '') setSelectedSubjectId('');
    } else if (!matching.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(matching[0].id);
    }
  }, [mapSemesterId, semesters, subjects, programs, selectedProgramId, selectedSubjectId]);


  const handleMapLegacyRecord = async (row: (typeof legacyMappings)[number]) => {
    if (demo) return;
    const targetProgramId = mappingProgramDrafts[row.record_id];
    const targetProgram = programs.find((program) => program.id === targetProgramId);
    if (!targetProgram) { setNotice('Select a target programme before mapping this record.'); return; }
    if (row.department_id && targetProgram.department_id !== row.department_id) {
      setNotice('The selected programme belongs to a different department.');
      return;
    }
    if (!window.confirm(`Map ${row.record_type} “${row.record_name}” to ${targetProgram.code} — ${targetProgram.name}?`)) return;
    const { error } = await supabase.rpc('admin_map_legacy_programme_record_v55', {
      p_record_type: row.record_type,
      p_record_id: row.record_id,
      p_program_id: targetProgram.id,
      p_reason: 'Admin confirmed legacy programme mapping in Academic Setup',
    });
    setNotice(error ? `Mapping not saved: ${error.message}` : `${row.record_type} mapped to ${targetProgram.code}.`);
    if (!error) await loadAllLive();
  };

  const handleAddCollegeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = ccCode.trim().toUpperCase();
    const cleanName = ccName.trim();
    if (!cleanCode || !cleanName) return;
    if (demo) {
      setCollegeCodes([{ id: String(Date.now()), code: cleanCode, numeric_code: ccNumeric.trim() || null, name: cleanName, is_active: true }, ...collegeCodes]);
    } else {
      const { error } = await supabase.from('college_codes').insert({
        code: cleanCode,
        numeric_code: ccNumeric.trim() || null,
        name: cleanName,
        is_active: true,
      });
      setNotice(error ? `Error: ${error.message}` : `College code ${cleanCode} added.`);
      if (!error) await loadAllLive();
    }
    setCcCode('');
    setCcNumeric('');
    setCcName('');
  };

  const handleCreateClassSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenProgram = programs.find((p) => p.id === selectedProgramId);
    const chosenSemObj = semesters.find((x) => x.id === mapSemesterId);
    if (!chosenProgram || !chosenProgram.is_active) {
      setNotice('Select an active Programme (e.g. MCA or MBA) first.');
      return;
    }
    if (!chosenSemObj) {
      setNotice('Select an Academic Semester first.');
      return;
    }
    if (!clsName.trim() || !clsSection.trim()) {
      setNotice('Enter the Class / Year label (e.g. Year 1) and Section code (e.g. 1A, 1B, 1A1).');
      return;
    }
    if (demo) {
      setNotice(`Demo: created class section ${chosenProgram.code} · ${clsName.trim()} · Sec ${clsSection.trim().toUpperCase()}.`);
      return;
    }
    const { data: secId, error } = await supabase.rpc('admin_create_or_get_class_section_v57', {
      p_college_code_id: secCollegeCodeId || null,
      p_program_id: chosenProgram.id,
      p_semester_id: chosenSemObj.id,
      p_section_name: clsName.trim(),
      p_section_code: clsSection.trim().toUpperCase(),
    });
    if (error) {
      setNotice(`Error: ${error.message}`);
    } else {
      setNotice(`Class / Section ${chosenProgram.code} · ${clsName.trim()} · Sec ${clsSection.trim().toUpperCase()} saved.`);
      if (secId) {
        setAssignSectionId(String(secId));
        setFacSectionId(String(secId));
      }
      setClsSection('');
      await loadAllLive();
    }
  };

  const handleAssignSubjectToSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignSectionId || !assignSectionSubjectId) return;
    if (demo) {
      setNotice('Demo: subject assigned to class section.');
      return;
    }
    const { error } = await supabase.rpc('admin_assign_subject_to_section_v57', {
      p_class_section_id: assignSectionId,
      p_subject_id: assignSectionSubjectId,
    });
    setNotice(error ? `Error: ${error.message}` : 'Subject assigned to class/section — enrolled students now have access.');
    if (!error) await loadAllLive();
  };

  const handleAssignFacultyToSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facSectionId || !facSectionSubjectId || !selectedFacultyId) return;
    if (demo) {
      setNotice('Demo: faculty assigned to class section.');
      return;
    }
    const { error } = await supabase.rpc('admin_assign_faculty_to_section_v57', {
      p_faculty_id: selectedFacultyId,
      p_class_section_id: facSectionId,
      p_subject_id: facSectionSubjectId,
    });
    setNotice(error ? `Error: ${error.message}` : 'Faculty assigned to the selected class/section and subject.');
    if (!error) await loadAllLive();
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptCode.trim() || !deptName.trim()) return;
    const code = deptCode.toUpperCase();
    if (demo) {
      setDepartments([{ id: String(Date.now()), code, name: deptName }, ...departments]);
    } else {
      const { data: createdDept, error } = await supabase.from('departments').insert({ code, name: deptName }).select('id').single();
      let collegeMappingError = '';
      if (!error && createdDept?.id && newDeptCollegeIds.length > 0) {
        const { error: mappingError } = await supabase.from('department_college_codes').insert(
          newDeptCollegeIds.map((college_code_id) => ({ department_id: createdDept.id, college_code_id }))
        );
        if (mappingError) collegeMappingError = mappingError.message;
      }
      setNotice(error
        ? `Could not create department: ${error.message}`
        : collegeMappingError
          ? `Department ${code} was created, but its college-code links could not be saved: ${collegeMappingError}. Open the department row and set the applicable college codes.`
          : `Department ${code} and its college-code links were saved.`);
      if (!error) await loadAllLive();
    }
    setDeptCode('');
    setDeptName('');
  };

  const toggleDeptCollegeCode = async (departmentId: string, collegeCodeId: string) => {
    if (demo) return;
    const current = deptCollegeMap[departmentId] || [];
    const has = current.includes(collegeCodeId);
    if (has) {
      const { error } = await supabase
        .from('department_college_codes')
        .delete()
        .eq('department_id', departmentId)
        .eq('college_code_id', collegeCodeId);
      if (error) { setNotice(`Error: ${error.message}`); return; }
      setDeptCollegeMap((prev) => ({ ...prev, [departmentId]: (prev[departmentId] || []).filter((x) => x !== collegeCodeId) }));
    } else {
      const { error } = await supabase
        .from('department_college_codes')
        .upsert({ department_id: departmentId, college_code_id: collegeCodeId }, { onConflict: 'department_id,college_code_id' });
      if (error) { setNotice(`Error: ${error.message}`); return; }
      setDeptCollegeMap((prev) => ({ ...prev, [departmentId]: [...(prev[departmentId] || []), collegeCodeId] }));
    }
  };

  const handleAddProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programDeptId || !programCode.trim() || !programName.trim()) {
      setNotice('Select a department and enter the programme code and name.');
      return;
    }
    if (programDurationYears < 1 || programDurationYears > 10 || programTotalSemesters < 1 || programTotalSemesters > 12 || programStudyYears < 1 || programStudyYears > programDurationYears || programStudyYears > programTotalSemesters) {
      setNotice('Check duration (1–10 years), total semesters (1–12), and study years (not greater than duration or total semesters).');
      return;
    }
    if (demo) {
      const id = String(Date.now());
      setPrograms((prev) => [{ id, department_id: programDeptId, code: programCode.trim().toUpperCase(), name: programName.trim(), duration_years: programDurationYears, total_semesters: programTotalSemesters, study_years: programStudyYears, default_section_capacity: 60, is_active: true }, ...prev]);
      setSelectedProgramId(id);
    } else {
      const { data, error } = await supabase.from('programs').insert({
        department_id: programDeptId,
        code: programCode.trim().toUpperCase(),
        name: programName.trim(),
        duration_years: programDurationYears,
        total_semesters: programTotalSemesters,
        study_years: programStudyYears,
        default_section_capacity: 60,
        is_active: true,
      }).select('id').single();
      if (error) {
        setNotice(`Could not create programme: ${error.message}`);
        return;
      }
      setNotice(`Programme ${programCode.trim().toUpperCase()} created.`);
      if (data?.id) setSelectedProgramId(data.id);
      await loadAllLive();
    }
    setProgramCode('');
    setProgramName('');
  };

  const handleSaveProgram = async (programId: string) => {
    const draft = programDrafts[programId];
    if (!draft || !draft.code.trim() || !draft.name.trim()) return;
    if (draft.duration_years < 1 || draft.duration_years > 10 || draft.total_semesters < 1 || draft.total_semesters > 12 || draft.study_years < 1 || draft.study_years > draft.duration_years || draft.study_years > draft.total_semesters) {
      setNotice('Invalid programme configuration. Check duration, semesters, and study years.');
      return;
    }
    if (demo) {
      setPrograms((prev) => prev.map((p) => p.id === programId ? { ...p, ...draft, code: draft.code.trim().toUpperCase(), name: draft.name.trim() } : p));
      setNotice('Programme updated in demo mode.');
      return;
    }
    const { error } = await supabase.from('programs').update({
      code: draft.code.trim().toUpperCase(),
      name: draft.name.trim(),
      duration_years: draft.duration_years,
      total_semesters: draft.total_semesters,
      study_years: draft.study_years,
      default_section_capacity: draft.default_section_capacity,
    }).eq('id', programId);
    setNotice(error ? `Could not update programme: ${error.message}` : 'Programme updated.');
    if (!error) await loadAllLive();
  };

  const handleToggleProgram = async (programId: string, isActive: boolean) => {
    if (!window.confirm(isActive ? 'Deactivate this programme? Existing academic records will be retained; new sections and teaching assignments will be blocked.' : 'Reactivate this programme?')) return;
    if (demo) {
      setPrograms((prev) => prev.map((p) => p.id === programId ? { ...p, is_active: !isActive } : p));
      if (isActive && selectedProgramId === programId) setSelectedProgramId('');
      return;
    }
    const { error } = await supabase.from('programs').update({ is_active: !isActive }).eq('id', programId);
    if (!error && isActive && selectedProgramId === programId) setSelectedProgramId('');
    setNotice(error ? `Could not change programme status: ${error.message}` : `Programme ${isActive ? 'deactivated' : 'reactivated'}.`);
    if (!error) await loadAllLive();
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode.trim() || !subName.trim()) return;
    const code = subCode.toUpperCase();
    const targetProgram = programs.find((p) => p.id === subProgramId && p.is_active);
    if (demo) {
      setSubjects([{ id: String(Date.now()), code, name: subName, credits: Number(subCredits) || 0, subject_type: subType, subject_category: subCategory, program_id: subProgramId }, ...subjects]);
    } else {
      if (!targetProgram) {
        setNotice('Select an active programme before creating a subject.');
        return;
      }
      if (targetProgram.total_semesters == null || subSemester > targetProgram.total_semesters) {
        setNotice('Configure the programme semester count and choose a semester within its limit.');
        return;
      }
      const selectedSpec = specs.find((sp) => sp.id === subSpecId);
      if (selectedSpec && selectedSpec.program_id && selectedSpec.program_id !== targetProgram.id) {
        setNotice('The selected specialization belongs to a different programme.');
        return;
      }
      const { error } = await supabase.from('subjects').insert({ department_id: targetProgram.department_id, program_id: targetProgram.id, subject_category: subCategory.trim().toLowerCase(), specialization_id: subSpecId || null, semester_number: subSemester, code, name: subName, credits: Number(subCredits) || 0, subject_type: subType });
      setNotice(error ? error.message : `Subject ${code} saved for ${targetProgram.code}.`);
      if (!error) await loadAllLive();
    }
    setSubCode('');
    setSubName('');
  };

  const handleAssignFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacultyId || !selectedSubjectId) return;
    if (demo) {
      const fac = facultyList.find((f) => f.id === selectedFacultyId)?.full_name || 'Faculty';
      const sub = subjects.find((f) => f.id === selectedSubjectId);
      setMappings([{ id: String(Date.now()), faculty: fac, cls: `${clsName} · Sec ${clsSection}`, subject: sub ? `${sub.code} — ${sub.name}` : 'Subject' }, ...mappings]);
      return;
    }
    try {
      const chosenProgram = programs.find((p) => p.id === selectedProgramId);
      const chosenSemObj = semesters.find((x) => x.id === mapSemesterId);
      const chosenSubObj = subjects.find((x) => x.id === selectedSubjectId);
      if (!chosenProgram || !chosenProgram.is_active) throw new Error('Select an active programme first. Create or activate it in Academic Setup → Programmes.');
      if (chosenProgram.total_semesters == null || chosenProgram.study_years == null) throw new Error('Configure the programme total semesters and study years in Academic Setup → Programmes before assigning classes.');
      if (!chosenSemObj) throw new Error('Create/select an academic semester first in Academic Setup → Semesters. No semester will be created automatically.');
      if (!clsName.trim() || !clsSection.trim()) throw new Error('Enter the class/study-year label and section code.');
      if (!chosenSubObj) throw new Error('Select a subject before assigning this class.');
      if (chosenSubObj.program_id && chosenSubObj.program_id !== chosenProgram.id) {
        throw new Error('The selected subject belongs to a different programme.');
      }
      if (chosenProgram.total_semesters != null && chosenSemObj.number > chosenProgram.total_semesters) {
        throw new Error(`${chosenProgram.name} has ${chosenProgram.total_semesters} configured semesters; Semester ${chosenSemObj.number} is outside this programme.`);
      }
      if (!chosenSubObj || chosenSubObj.department_id !== chosenProgram.department_id) {
        throw new Error('The selected subject does not belong to the selected programme department.');
      }
      if ((chosenSubObj.semester_number ?? 1) !== chosenSemObj.number) {
        throw new Error(`Semester mismatch: ${chosenSubObj.code} belongs to Semester ${chosenSubObj.semester_number ?? 1}, but you selected ${chosenSemObj.label}.`);
      }
      const { error: assignError } = await supabase.rpc('admin_assign_faculty_to_programme_v55', {
        p_faculty_id: selectedFacultyId,
        p_subject_id: selectedSubjectId,
        p_program_id: chosenProgram.id,
        p_semester_id: chosenSemObj.id,
        p_section_name: clsName.trim(),
        p_section_code: clsSection.trim().toUpperCase(),
      });
      if (assignError) throw assignError;
      setNotice('Faculty assigned successfully to the selected programme, semester, and section.');
      await loadAllLive();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  };

  const handleDeleteMapping = async (id: string) => {
    setMappings((prev) => prev.filter((x) => x.id !== id));
    if (!demo) {
      const { error } = await supabase.from('teaching_assignments').delete().eq('id', id);
      if (error) {
        setNotice(`Cannot remove this assignment (it probably has attendance or assignments attached): ${error.message}`);
        await loadAllLive(); // restore the row that was optimistically removed
      }
    }
  };

  useEffect(() => { if (!demo) fetchPeriods().then(setPeriods); }, [demo]);

  const persistPeriods = async (next: Period[]) => {
    const prev = periods;
    setPeriods(next.map((p, i) => ({ ...p, id: String(i + 1) })));
    if (demo) return;
    const err = await savePeriods(next);
    if (err) {
      setPeriods(prev);
      setNotice(`Error saving periods: ${err}`);
    } else {
      setNotice('Periods saved. Faculty attendance now uses these periods.');
    }
  };

  const handleAddPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newPeriodLabel.trim();
    if (!cleanLabel || newPeriodEnd <= newPeriodStart) {
      setNotice('Enter a period name and an end time after the start time.');
      return;
    }
    const dupName = periods.find(
      (p, i) => i !== editingPeriodIdx && p.label.trim().toLowerCase() === cleanLabel.toLowerCase()
    );
    if (dupName) {
      setNotice(`"${dupName.label}" already exists. Click it below to edit its timings instead of adding a duplicate.`);
      return;
    }
    const overlap = periods.find(
      (p, i) => i !== editingPeriodIdx && newPeriodStart < p.end && newPeriodEnd > p.start
    );
    if (overlap) {
      setNotice(`Time ${newPeriodStart}–${newPeriodEnd} overlaps with ${overlap.label} (${overlap.start}–${overlap.end}). Click ${overlap.label} to edit it or choose a non-overlapping time.`);
      return;
    }
    const nextList =
      editingPeriodIdx !== null
        ? periods.map((p, i) => (i === editingPeriodIdx ? { ...p, label: cleanLabel, start: newPeriodStart, end: newPeriodEnd } : p))
        : [...periods, { id: String(periods.length + 1), label: cleanLabel, start: newPeriodStart, end: newPeriodEnd }];
    const sorted = [...nextList].sort((a, b) => a.start.localeCompare(b.start));
    void persistPeriods(sorted);
    setEditingPeriodIdx(null);
    setNewPeriodLabel(`Period ${sorted.length + 1}`);
  };

  const handleRemovePeriod = (idx: number) => {
    if (periods.length <= 1) return;
    if (!window.confirm('Remove this period? Existing attendance sessions keep their period number, so only remove duplicate or unused periods.')) return;
    if (editingPeriodIdx === idx) setEditingPeriodIdx(null);
    void persistPeriods(periods.filter((_, i) => i !== idx));
  };

  const handleQuickAssignSubjectFaculty = async (sectionId: string, subjectId: string, facultyId: string) => {
    if (!sectionId || !subjectId || !facultyId) {
      setNotice('Choose a Faculty member before clicking Assign.');
      return;
    }
    if (demo) {
      setNotice('Assigned faculty to subject (Demo).');
      return;
    }
    const { error } = await supabase.from('teaching_assignments').upsert(
      { class_section_id: sectionId, subject_id: subjectId, faculty_id: facultyId },
      { onConflict: 'class_section_id,subject_id,faculty_id' }
    );
    if (error) {
      setNotice(`Error assigning faculty: ${error.message}`);
      return;
    }
    setNotice('Teacher assigned to class subject!');
    await loadAllLive();
  };

  const handleLoadPeriodPreset = async (count: 6 | 7) => {
    const preset: Period[] = count === 6
      ? [
          { id: '1', label: 'Period 1', start: '09:30', end: '10:25' },
          { id: '2', label: 'Period 2', start: '10:25', end: '11:20' },
          { id: '3', label: 'Period 3', start: '11:30', end: '12:25' },
          { id: '4', label: 'Period 4', start: '13:15', end: '14:10' },
          { id: '5', label: 'Period 5', start: '14:10', end: '15:05' },
          { id: '6', label: 'Period 6', start: '15:05', end: '16:00' },
        ]
      : [
          { id: '1', label: 'Period 1', start: '09:00', end: '09:50' },
          { id: '2', label: 'Period 2', start: '09:50', end: '10:40' },
          { id: '3', label: 'Period 3', start: '10:50', end: '11:40' },
          { id: '4', label: 'Period 4', start: '11:40', end: '12:30' },
          { id: '5', label: 'Period 5', start: '13:20', end: '14:10' },
          { id: '6', label: 'Period 6', start: '14:10', end: '15:00' },
          { id: '7', label: 'Period 7', start: '15:00', end: '15:50' },
        ];
    if (periods.length > 0 && !window.confirm(`Replace existing ${periods.length} period(s) with standard ${count}-period schedule?`)) return;
    setPeriods(preset);
    if (!demo) {
      const err = await savePeriods(preset);
      setNotice(err ? `Error saving periods: ${err}` : `Loaded standard ${count}-period college timings! You can edit any period anytime.`);
    } else {
      setNotice(`Loaded standard ${count}-period timings (Demo).`);
    }
  };

  const handleQuickSaveGridSlot = async (dayNum: number, periodIdx: number, mappingId: string, room: string, editSlotId?: string) => {
    const p = periods[periodIdx];
    if (!p || !mappingId) {
      setNotice('Select a Subject & Teacher for this slot.');
      return;
    }
    if (demo) {
      setNotice(editSlotId ? 'Slot updated in weekly grid (Demo).' : 'Slot added to weekly grid (Demo).');
      setTtQuickCell(null);
      return;
    }
    const payload = {
      teaching_assignment_id: mappingId,
      day_of_week: dayNum,
      start_time: p.start,
      end_time: p.end,
      room: room.trim() || null,
    };
    const { error } = editSlotId
      ? await supabase.from('weekly_schedule_slots').update(payload).eq('id', editSlotId)
      : await supabase.from('weekly_schedule_slots').insert(payload);
    if (error) {
      setNotice(`Clash / Error: ${error.message}`);
      return;
    }
    setNotice(editSlotId ? 'Timetable slot updated!' : 'Timetable slot saved! Repeats every week automatically.');
    setTtQuickCell(null);
    setTtRoom('');
    await loadAllLive();
  };

  const handleCopyTimetableToSection = async (sourceSecId: string, targetSecId: string) => {
    if (!sourceSecId || !targetSecId || sourceSecId === targetSecId) {
      setNotice('Choose a different target Class / Section to copy into.');
      return;
    }
    const sourceSlots = timetable.filter((sl) => sl.class_section_id === sourceSecId);
    if (sourceSlots.length === 0) {
      setNotice('The selected source Class / Section has no weekly timetable slots to copy.');
      return;
    }
    if (demo) {
      setNotice(`Copied ${sourceSlots.length} slot(s) to target section (Demo).`);
      setTtShowCopyBar(false);
      return;
    }
    const targetMaps = mappings.filter((m) => m.class_section_id === targetSecId);
    if (targetMaps.length === 0) {
      setNotice('Assign teachers to subjects for the target section in Step 6 first.');
      return;
    }
    let copied = 0;
    let skippedNoSubject = 0;
    let skippedClash = 0;
    for (const sl of sourceSlots) {
      const matchMap =
        targetMaps.find((m) => m.subject_id === sl.subject_id && m.faculty_id === sl.faculty_id) ||
        targetMaps.find((m) => m.subject_id === sl.subject_id);
      if (!matchMap || !sl.dayNum || !sl.startTime || !sl.endTime) {
        skippedNoSubject += 1;
        continue;
      }
      const { error } = await supabase.from('weekly_schedule_slots').insert({
        teaching_assignment_id: matchMap.id,
        day_of_week: sl.dayNum,
        start_time: sl.startTime,
        end_time: sl.endTime,
        room: sl.room && sl.room !== 'TBA' ? sl.room : null,
      });
      if (error) {
        skippedClash += 1;
      } else {
        copied += 1;
      }
    }
    const parts = [`Copied ${copied} slot(s)`];
    if (skippedClash > 0) parts.push(`${skippedClash} skipped (clash/already filled)`);
    if (skippedNoSubject > 0) parts.push(`${skippedNoSubject} skipped (subject not assigned in target section)`);
    setNotice(parts.join(' · ') + '.');
    setTtShowCopyBar(false);
    await loadAllLive();
  };

  const handleAutoAssignTimetable = async (scope: 'single' | 'all') => {
    if (periods.length === 0) {
      setNotice('Configure at least one daily period above before auto-assigning the timetable.');
      return;
    }
    const targetSecIds =
      scope === 'single'
        ? [ttFilterSecId || classSections[0]?.id || ''].filter(Boolean)
        : classSections.map((cs) => cs.id);
    if (targetSecIds.length === 0) {
      setNotice('Create a Class / Section and assign Faculty & Subjects in Step 6 first.');
      return;
    }
    const eligibleCount = targetSecIds.filter((sid) => mappings.some((m) => m.class_section_id === sid)).length;
    if (eligibleCount === 0) {
      setNotice('No Faculty & Subject assignments found for the selected class(es). Assign teachers in Step 6 first.');
      return;
    }
    const label = scope === 'single'
      ? (classSections.find((cs) => cs.id === targetSecIds[0])?.label || 'this class')
      : `${eligibleCount} class section(s)`;
    if (!window.confirm(`Auto-assign clash-free Mon–Sat periods (up to ${ttAutoPerWeek} periods/subject/week) for ${label}? Existing slots will be preserved.`)) {
      return;
    }
    if (demo) {
      setNotice(`Demo mode: Auto-assigned periods for ${label}.`);
      return;
    }

    setTtAutoBusy(true);
    try {
      // Build global occupancy maps across ALL existing slots to prevent any class or faculty clash
      // (while allowing merged specialization/elective classes sharing the same faculty + subject_id)
      const classBusy = new Set<string>();
      const facultyBusy = new Map<string, string>();
      const specSubIds = new Set(
        subjects
          .filter((sb) => Boolean(sb.specialization_id) || ['elective', 'specialization', 'open_elective', 'discipline_elective'].includes(String(sb.subject_category || '').toLowerCase()))
          .map((sb) => sb.id)
      );
      const existingCountByMapping = new Map<string, number>();
      const mappingDayUsed = new Set<string>();

      for (const sl of timetable) {
        if (sl.class_section_id) classBusy.add(`${sl.class_section_id}|${sl.dayNum}|${sl.startTime}`);
        if (sl.faculty_id) facultyBusy.set(`${sl.faculty_id}|${sl.dayNum}|${sl.startTime}`, sl.subject_id || '__busy__');
        const mk = `${sl.class_section_id || ''}|${sl.subject_id || ''}|${sl.faculty_id || ''}`;
        if (sl.class_section_id && sl.subject_id) {
          existingCountByMapping.set(mk, (existingCountByMapping.get(mk) || 0) + 1);
          mappingDayUsed.add(`${mk}|${sl.dayNum}`);
        }
      }

      const toInsert: Array<{ teaching_assignment_id: string; day_of_week: number; start_time: string; end_time: string; room: string | null }> = [];
      const cleanRoom = ttAutoRoom.trim() || null;

      for (const secId of targetSecIds) {
        const secMaps = mappings.filter((m) => m.class_section_id === secId && m.id);
        if (secMaps.length === 0) continue;

        const targetPerMap = Math.max(1, Math.min(6, ttAutoPerWeek));
        const counts = new Map<string, number>();
        const mapKey = (m: typeof secMaps[number]) => `${m.class_section_id || ''}|${m.subject_id || ''}|${m.faculty_id || ''}`;
        for (const m of secMaps) {
          counts.set(m.id, existingCountByMapping.get(mapKey(m)) || 0);
        }

        // Fill Monday (1) through Saturday (6), period by period, balancing subjects across days
        for (let dayNum = 1; dayNum <= 6; dayNum++) {
          for (let pIdx = 0; pIdx < periods.length; pIdx++) {
            const per = periods[pIdx];
            const classKey = `${secId}|${dayNum}|${per.start}`;
            if (classBusy.has(classKey)) continue;

            // Pick a mapping under targetPerMap whose faculty is free at this day+period
            // Prefer subjects not yet scheduled on this day, with lowest total count so far
            const candidates = secMaps
              .filter((m) => {
                if ((counts.get(m.id) || 0) >= targetPerMap) return false;
                if (m.faculty_id) {
                  const bookedSub = facultyBusy.get(`${m.faculty_id}|${dayNum}|${per.start}`);
                  const isMergedAllowed = Boolean(bookedSub && m.subject_id && bookedSub === m.subject_id && specSubIds.has(m.subject_id));
                  if (bookedSub && !isMergedAllowed) return false;
                }
                return true;
              })
              .sort((a, b) => {
                const aSameDay = mappingDayUsed.has(`${mapKey(a)}|${dayNum}`) ? 1 : 0;
                const bSameDay = mappingDayUsed.has(`${mapKey(b)}|${dayNum}`) ? 1 : 0;
                if (aSameDay !== bSameDay) return aSameDay - bSameDay;
                return (counts.get(a.id) || 0) - (counts.get(b.id) || 0);
              });

            const chosen = candidates[0];
            if (!chosen) continue;

            toInsert.push({
              teaching_assignment_id: chosen.id,
              day_of_week: dayNum,
              start_time: per.start,
              end_time: per.end,
              room: cleanRoom,
            });
            classBusy.add(classKey);
            if (chosen.faculty_id) facultyBusy.set(`${chosen.faculty_id}|${dayNum}|${per.start}`, chosen.subject_id || '__busy__');
            mappingDayUsed.add(`${mapKey(chosen)}|${dayNum}`);
            counts.set(chosen.id, (counts.get(chosen.id) || 0) + 1);
          }
        }
      }

      if (toInsert.length === 0) {
        setNotice(`No additional clash-free periods were needed or available for ${label}.`);
        return;
      }

      let inserted = 0;
      let skipped = 0;
      for (const row of toInsert) {
        const { error } = await supabase.from('weekly_schedule_slots').insert(row);
        if (error) skipped++;
        else inserted++;
      }
      setNotice(`Auto-assigned ${inserted} period(s) for ${label}${skipped ? ` (${skipped} skipped due to DB constraint/clash)` : ' with zero clashes!'}.`);
      await loadAllLive();
    } finally {
      setTtAutoBusy(false);
    }
  };

  const handleQuickCreateFourSemesters = async () => {
    if (demo) {
      setNotice('Demo mode: Created Semesters 1–4.');
      return;
    }
    if (!newSemYear.trim()) {
      setNotice('Enter an Academic Year label (e.g. 2026-27) first.');
      return;
    }
    setQuickSemBusy(true);
    try {
      let ayId: string;
      const { data: ay, error: ayErrLookup } = await supabase.from('academic_years').select('id').eq('label', newSemYear.trim()).maybeSingle();
      if (ayErrLookup) throw ayErrLookup;
      if (!ay) {
        if (!newSemYearStart || !newSemYearEnd) {
          throw new Error('Enter Start Date and End Date once for this new Academic Year before creating Semesters 1–4.');
        }
        if (newSemYearEnd <= newSemYearStart) throw new Error('Academic year end date must be after its start date.');
        await supabase.from('academic_years').update({ is_current: false }).eq('is_current', true);
        const { data: createdAy, error: ayErr } = await supabase
          .from('academic_years')
          .insert({ label: newSemYear.trim(), start_date: newSemYearStart, end_date: newSemYearEnd, is_current: true })
          .select('id')
          .single();
        if (ayErr) throw ayErr;
        ayId = createdAy.id;
      } else {
        ayId = ay.id;
      }

      const { data: existingSems } = await supabase.from('semesters').select('number').eq('academic_year_id', ayId);
      const existingNums = new Set((existingSems || []).map((x: any) => Number(x.number)));
      const rows = [1, 2, 3, 4]
        .filter((n) => !existingNums.has(n))
        .map((n) => ({
          academic_year_id: ayId,
          number: n,
          label: `Semester ${n}`,
          is_active: n === 1,
        }));
      if (rows.length === 0) {
        setNotice(`Semesters 1–4 already exist for ${newSemYear.trim()}.`);
        return;
      }
      const { error } = await supabase.from('semesters').insert(rows);
      if (error) throw error;
      setNotice(`Created ${rows.map((r) => r.label).join(', ')} for ${newSemYear.trim()}!`);
      await loadAllLive();
    } catch (err: any) {
      setNotice(`Error: ${err?.message || 'Could not create semesters.'}`);
    } finally {
      setQuickSemBusy(false);
    }
  };

  const handlePrintTimetable = (mode: 'class' | 'teacher', titleLabel: string, slotsToPrint: typeof timetable) => {
    const esc = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const win = window.open('', '_blank', 'width=1100,height=760');
    if (!win) {
      setNotice('Pop-up blocked — allow pop-ups to print the timetable.');
      return;
    }
    const headerCells = periods
      .map((p) => `<th><div>${esc(p.label)}</div><div style="font-size:10px;font-weight:400;color:#475569">${esc(p.start)}–${esc(p.end)}</div></th>`)
      .join('');
    const bodyRows = [1, 2, 3, 4, 5, 6]
      .map((dayNum) => {
        const cells = periods
          .map((p) => {
            const cell = slotsToPrint.find((sl) => sl.dayNum === dayNum && (sl.startTime === p.start || sl.period.startsWith(p.start)));
            if (!cell) return '<td style="color:#94a3b8;text-align:center">—</td>';
            const subLine = mode === 'teacher' ? cell.cls : cell.faculty;
            return `<td><div style="font-weight:700;font-size:11.5px">${esc(cell.subject)}</div><div style="font-size:10.5px;color:#334155">${esc(subLine)}</div><div style="font-size:10px;color:#64748b">${esc(cell.room)}</div></td>`;
          })
          .join('');
        return `<tr><td style="font-weight:700;background:#f8fafc">${esc(DAY_NAMES[dayNum])}</td>${cells}</tr>`;
      })
      .join('');
    win.document.write(`<!doctype html><html><head><title>Weekly Timetable — ${esc(titleLabel)}</title><style>
      @page { size: A4 landscape; margin: 10mm; }
      body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 12px; }
      h1 { font-size: 16px; margin: 0 0 4px; }
      p { font-size: 11.5px; color: #475569; margin: 0 0 12px; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      th, td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; word-break: break-word; }
      th { background: #f1f5f9; font-size: 11.5px; text-align: left; }
    </style></head><body>
      <h1>Weekly Timetable (${mode === 'teacher' ? "Teacher's Week" : 'Class Schedule'}) — ${esc(titleLabel)}</h1>
      <p>Repeats every week (Monday – Saturday)</p>
      <table><thead><tr><th style="width:92px">Day</th>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>
      <script>window.onload = function(){ window.print(); };</script>
    </body></html>`);
    win.document.close();
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = periods[ttPeriodIdx] || periods[0];
    if (!p) {
      setNotice('Configure at least one daily period above before adding a timetable slot.');
      return;
    }
    if (demo) {
      setTimetable([{ id: String(Date.now()), day: DAY_NAMES[Number(ttDay)], period: `${p.start} – ${p.end}`, cls: clsName, subject: 'Subject', faculty: 'Faculty', room: ttRoom }, ...timetable]);
      return;
    }
    if (!ttMappingId) {
      setNotice('Assign a Faculty & Subject in Step 6 first.');
      return;
    }
    const { error } = await supabase.from('weekly_schedule_slots').insert({
      teaching_assignment_id: ttMappingId,
      day_of_week: Number(ttDay),
      start_time: p.start,
      end_time: p.end,
      room: ttRoom,
    });
    setNotice(error ? `Error: ${error.message}` : 'Timetable slot added!');
    if (!error) await loadAllLive();
  };

  const handleDeleteSlot = async (id: string) => {
    setTimetable((prev) => prev.filter((x) => x.id !== id));
    if (!demo) {
      const { error } = await supabase.from('weekly_schedule_slots').delete().eq('id', id);
      if (error) {
        setNotice(`Error: ${error.message}`);
        await loadAllLive();
      }
    }
  };

  const getSemestersForBatch = (b: { id: string; label: string; start_year: number; end_year: number }) => {
    const linkedSemIds = new Set(classSections.filter((cs) => cs.batch_id === b.id).map((cs) => cs.semester_id));
    const y1Short = `${b.start_year}-${String(b.start_year + 1).slice(-2)}`;
    const y2Short = `${b.start_year + 1}-${String(b.end_year).slice(-2)}`;
    const y1Full = `${b.start_year}-${b.start_year + 1}`;
    const y2Full = `${b.start_year + 1}-${b.end_year}`;
    return semesters
      .filter((sem) => {
        if (linkedSemIds.has(sem.id)) return true;
        if (
          sem.academic_year_label &&
          (sem.academic_year_label === b.label ||
            sem.academic_year_label === y1Short ||
            sem.academic_year_label === y2Short ||
            sem.academic_year_label === y1Full ||
            sem.academic_year_label === y2Full)
        ) {
          return true;
        }
        if (sem.label && sem.label.includes(b.label)) return true;
        return false;
      })
      .sort((a, z) => a.number - z.number);
  };

  const handleSelectSemBatch = (batchId: string) => {
    setNewSemBatchId(batchId);
    const b = batches.find((x) => x.id === batchId);
    if (!b) return;
    setNewSemYear(b.label);
    setNewSemYearStart(`${b.start_year}-07-01`);
    setNewSemYearEnd(`${b.end_year}-06-30`);
    setNewSemLabel(`Semester ${newSemNum} (${b.label})`);
  };

  const handleSetupSemestersForBatch = async (b: { id: string; label: string; start_year: number; end_year: number; total_semesters: number }) => {
    if (demo) {
      setNotice(`Demo mode: Semesters 1–${b.total_semesters} created for ${b.label}.`);
      return;
    }
    setQuickSemBusy(true);
    try {
      let ayId: string;
      const { data: ay, error: ayErrLookup } = await supabase.from('academic_years').select('id').eq('label', b.label).maybeSingle();
      if (ayErrLookup) throw ayErrLookup;
      if (!ay) {
        await supabase.from('academic_years').update({ is_current: false }).eq('is_current', true);
        const { data: createdAy, error: ayErr } = await supabase
          .from('academic_years')
          .insert({
            label: b.label,
            start_date: `${b.start_year}-07-01`,
            end_date: `${b.end_year}-06-30`,
            is_current: true,
          })
          .select('id')
          .single();
        if (ayErr) throw ayErr;
        ayId = createdAy.id;
      } else {
        ayId = ay.id;
      }
      const total = Math.max(1, b.total_semesters || 4);
      const { data: existingSems } = await supabase.from('semesters').select('number').eq('academic_year_id', ayId);
      const existingNums = new Set((existingSems || []).map((x: any) => Number(x.number)));
      const rows = Array.from({ length: total }, (_, idx) => idx + 1)
        .filter((n) => !existingNums.has(n))
        .map((n) => ({
          academic_year_id: ayId,
          number: n,
          label: `Semester ${n} (${b.label})`,
          is_active: n === 1,
        }));
      if (rows.length === 0) {
        setNotice(`Semesters 1–${total} already exist for batch ${b.label}.`);
        return;
      }
      const { error } = await supabase.from('semesters').insert(rows);
      if (error) throw error;
      setNotice(`Created ${rows.map((r) => `Sem ${r.number}`).join(', ')} for batch ${b.label}!`);
      await loadAllLive();
    } catch (err: any) {
      setNotice(`Error: ${err?.message || 'Could not set up batch semesters.'}`);
    } finally {
      setQuickSemBusy(false);
    }
  };

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSemLabel.trim()) return;
    if (demo) {
      setSemesters([{ id: String(Date.now()), number: newSemNum, label: newSemLabel, is_active: false }, ...semesters]);
      return;
    }
    try {
      let ayId: string;
      const { data: ay, error: ayLookupError } = await supabase.from('academic_years').select('id').eq('label', newSemYear.trim()).maybeSingle();
      if (ayLookupError) throw ayLookupError;
      if (!ay) {
        if (!newSemYearStart || !newSemYearEnd) throw new Error('Enter the academic year start and end dates before creating a new academic year.');
        if (newSemYearEnd <= newSemYearStart) throw new Error('Academic year end date must be after its start date.');
        const { error: clearCurrentError } = await supabase.from('academic_years').update({ is_current: false }).eq('is_current', true);
        if (clearCurrentError) throw clearCurrentError;
        const { data: createdAy, error: ayErr } = await supabase
          .from('academic_years')
          .insert({ label: newSemYear.trim(), start_date: newSemYearStart, end_date: newSemYearEnd, is_current: true })
          .select('id')
          .single();
        if (ayErr) throw ayErr;
        ayId = createdAy.id;
      } else {
        ayId = ay.id;
      }
      const { error } = await supabase.from('semesters').insert({
        academic_year_id: ayId,
        number: newSemNum,
        label: newSemLabel,
        is_active: false,
      });
      if (error) throw error;
      setNotice(`Created ${newSemLabel}.`);
      await loadAllLive();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  };

  const handleToggleSemester = async (id: string, currentActive: boolean) => {
    if (demo) {
      setSemesters((prev) => prev.map((x) => (x.id === id ? { ...x, is_active: !currentActive } : x)));
      return;
    }
    const { error } = await supabase.from('semesters').update({ is_active: !currentActive }).eq('id', id);
    if (error) setNotice(`Error: ${error.message}`);
    else await loadAllLive();
  };

  const handleDeleteSemester = async (id: string, label: string) => {
    if (!window.confirm(`Permanently delete semester "${label}"?`)) return;
    if (demo) {
      setSemesters((prev) => prev.filter((x) => x.id !== id));
      setNotice(`Deleted semester "${label}".`);
      return;
    }
    try {
      const { error } = await supabase.rpc('admin_delete_semester', {
        p_semester_id: id,
        p_force_cascade: false,
      });
      if (error) {
        const msg = String(error.message || '');
        if (msg.includes('SEMESTER_HAS_DEPENDENCIES')) {
          const forceOk = window.confirm(
            `${msg.replace('SEMESTER_HAS_DEPENDENCIES: ', '')}\n\nThis will permanently delete all linked class sections, teacher assignments, enrollments, attendance, and assignments for "${label}". Continue?`
          );
          if (!forceOk) return;
          const { error: forceErr } = await supabase.rpc('admin_delete_semester', {
            p_semester_id: id,
            p_force_cascade: true,
          });
          if (forceErr) throw forceErr;
        } else if (msg.toLowerCase().includes('could not find the function') || msg.toLowerCase().includes('admin_delete_semester')) {
          const { error: delErr } = await supabase.from('semesters').delete().eq('id', id);
          if (delErr) throw new Error(`${delErr.message} (Run migration 057_admin_delete_semester.sql to enable cascade semester deletion.)`);
        } else {
          throw error;
        }
      }
      setNotice(`Deleted semester "${label}".`);
      await loadAllLive();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  };

  const handleSaveCollegeCode = async (id: string) => {
    const code = editCcDraft.code.trim().toUpperCase();
    const name = editCcDraft.name.trim();
    const numeric_code = editCcDraft.numeric_code.trim() || null;
    if (!code || !name) { setNotice('Error: College code and name are required.'); return; }
    if (demo) {
      setCollegeCodes((prev) => prev.map((x) => x.id === id ? { ...x, code, numeric_code, name } : x));
      setEditCcId(null);
      setNotice(`Updated college code ${code}.`);
      return;
    }
    const { error } = await supabase.from('college_codes').update({ code, numeric_code, name }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditCcId(null);
    setNotice(`Updated college code ${code}.`);
    await loadAllLive();
  };

  const handleSaveDepartment = async (id: string) => {
    const code = editDeptDraft.code.trim().toUpperCase();
    const name = editDeptDraft.name.trim();
    if (!code || !name) { setNotice('Error: Department code and name are required.'); return; }
    if (demo) {
      setDepartments((prev) => prev.map((x) => x.id === id ? { ...x, code, name } : x));
      setEditDeptId(null);
      setNotice(`Updated department ${code}.`);
      return;
    }
    const { error } = await supabase.from('departments').update({ code, name }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditDeptId(null);
    setNotice(`Updated department ${code}.`);
    await loadAllLive();
  };

  const handleSaveSemester = async (id: string) => {
    const label = editSemDraft.label.trim();
    const number = Number(editSemDraft.number);
    if (!label || !number || number < 1 || number > 12) { setNotice('Error: Valid semester number (1–12) and label are required.'); return; }
    if (demo) {
      setSemesters((prev) => prev.map((x) => x.id === id ? { ...x, number, label } : x));
      setEditSemId(null);
      setNotice(`Updated semester "${label}".`);
      return;
    }
    const { error } = await supabase.from('semesters').update({ number, label }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditSemId(null);
    setNotice(`Updated semester "${label}".`);
    await loadAllLive();
  };

  const handleSaveSpecialization = async (id: string) => {
    const code = editSpecDraft.code.trim().toUpperCase();
    const name = editSpecDraft.name.trim();
    if (!code || !name) { setNotice('Error: Specialization code and name are required.'); return; }
    if (demo) {
      setSpecs((prev) => prev.map((x) => x.id === id ? { ...x, code, name } : x));
      setEditSpecId(null);
      setNotice(`Updated specialization ${code}.`);
      return;
    }
    const { error } = await supabase.from('specializations').update({ code, name }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditSpecId(null);
    setNotice(`Updated specialization ${code}.`);
    await loadAllLive();
  };

  const handleSaveSubjectEdit = async (id: string) => {
    const code = editSubDraft.code.trim().toUpperCase();
    const name = editSubDraft.name.trim();
    const credits = Number(editSubDraft.credits);
    const semester_number = Number(editSubDraft.semester_number);
    if (!code || !name) { setNotice('Error: Subject code and name are required.'); return; }
    if (demo) {
      setSubjects((prev) => prev.map((x) => x.id === id ? { ...x, code, name, subject_category: editSubDraft.subject_category, subject_type: editSubDraft.subject_type, semester_number, credits } : x));
      setEditSubId(null);
      setNotice(`Updated subject ${code}.`);
      return;
    }
    const { error } = await supabase.from('subjects').update({
      code,
      name,
      subject_category: editSubDraft.subject_category,
      subject_type: editSubDraft.subject_type,
      semester_number,
      credits,
    }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditSubId(null);
    setNotice(`Updated subject ${code} (${name}).`);
    await loadAllLive();
  };

  const handleSaveClassSection = async (id: string) => {
    const name = editSecDraft.name.trim();
    const section_code = editSecDraft.section_code.trim().toUpperCase();
    const college_code_id = editSecDraft.college_code_id || null;
    if (!name || !section_code) { setNotice('Error: Section name and section code are required.'); return; }
    if (demo) {
      setClassSections((prev) => prev.map((x) => x.id === id ? { ...x, name, section_code, college_code_id } : x));
      setEditSecId(null);
      setNotice(`Updated class section ${name} (${section_code}).`);
      return;
    }
    const { error } = await supabase.from('class_sections').update({ name, section_code, college_code_id }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditSecId(null);
    setNotice(`Updated class section ${name} · Sec ${section_code}.`);
    await loadAllLive();
  };

  const handleDeleteClassSection = async (id: string, label: string) => {
    if (!window.confirm(`Permanently remove section "${label}"?`)) return;
    if (demo) {
      setClassSections((prev) => prev.filter((x) => x.id !== id));
      setNotice(`Removed section ${label}.`);
      return;
    }
    const { error } = await supabase.from('class_sections').delete().eq('id', id);
    if (error) {
      setNotice(`Cannot remove section: ${error.message}`);
      return;
    }
    setNotice(`Removed section ${label}.`);
    await loadAllLive();
  };

  const activeBatchCount = batches.filter((batch) => batch.status === 'active').length;
  const setupChecklist: Array<{ key: AcademicSetupTab; title: string; detail: string; count: number; ready: boolean }> = [
    { key: 'college_codes', title: 'College codes', detail: 'Create the institution or campus codes used to keep records separated.', count: collegeCodes.filter((code) => code.is_active).length, ready: collegeCodes.some((code) => code.is_active) },
    { key: 'departments', title: 'Departments', detail: 'Create departments and connect them to applicable college codes.', count: departments.length, ready: departments.length > 0 },
    { key: 'programs', title: 'Programmes', detail: 'Configure active programmes, duration, study years and semester count.', count: programs.filter((program) => program.is_active).length, ready: programs.some((program) => program.is_active) },
    { key: 'semesters', title: 'Academic years & semesters', detail: 'Create the academic year and its semester records.', count: semesters.length, ready: semesters.length > 0 },
    { key: 'subjects', title: 'Shared subjects', detail: 'Map subjects to the correct programme and semester.', count: subjects.length, ready: subjects.length > 0 },
    { key: 'batches', title: 'Active intake batches', detail: 'Create the intake batch before opening its class sections.', count: activeBatchCount, ready: activeBatchCount > 0 },
    { key: 'sections', title: 'Class sections', detail: 'Create sections for the correct college code, programme, semester and batch.', count: classSections.length, ready: classSections.length > 0 },
    { key: 'faculty_map', title: 'Faculty / subject mappings', detail: 'Assign the primary faculty and any co-teachers to section subjects.', count: mappings.length, ready: mappings.length > 0 },
    { key: 'timetable', title: 'Weekly timetable', detail: 'Configure daily periods and add weekly timetable slots.', count: timetable.length, ready: timetable.length > 0 },
  ];
  const setupReadyCount = setupChecklist.filter((item) => item.ready).length;
  const setupReadyPercent = Math.round((setupReadyCount / setupChecklist.length) * 100);
  const nextSetupTask = setupChecklist.find((item) => !item.ready);

  const handleSaveTimetableSlot = async (id: string) => {
    const room = editSlotDraft.room.trim() || null;
    if (demo) {
      setTimetable((prev) => prev.map((x) => x.id === id ? { ...x, room: room || '—' } : x));
      setEditSlotId(null);
      setNotice('Updated timetable slot room.');
      return;
    }
    const { error } = await supabase.from('weekly_schedule_slots').update({ room }).eq('id', id);
    if (error) { setNotice(`Error: ${error.message}`); return; }
    setEditSlotId(null);
    setNotice('Updated timetable slot.');
    await loadAllLive();
  };

  return (
    <div className="erp-content">
      <div className="erp-v2-hero">
        <div>
          <span className="erp-v2-hero-eyebrow">Academic Architecture Studio</span>
          <h1 className="erp-v2-hero-title">Academic Setup</h1>
          <p className="erp-v2-hero-sub">Configure static college structure &amp; shared curriculum once, then run dynamic batches, sections, faculty matrix, timetables &amp; promotions cleanly.</p>
        </div>
        <div className="erp-v2-hero-actions">
          <button type="button" className="btn" onClick={() => void loadAllLive()} disabled={setupLoading}>
            <RefreshCw size={14} className={setupLoading ? 'spin' : ''} /> {setupLoading ? 'Refreshing…' : 'Refresh setup data'}
          </button>
          <Link
            to="/admin/users"
            className={`erp-v2-sync-pill ${userSyncStats.pending > 0 ? 'is-warn' : ''}`}
            style={{ padding: '8px 14px', fontSize: 12.5 }}
          >
            <span className={`erp-v2-dot ${userSyncStats.pending > 0 ? 'is-warn' : ''}`} />
            Users &amp; Approvals · Pending: <strong>{userSyncStats.pending}</strong> · Students: <strong>{userSyncStats.students}</strong> · Faculty: <strong>{userSyncStats.faculty}</strong> →
          </Link>
        </div>
      </div>

      <div className="erp-v2-kpi-grid">
        <div className={`erp-v2-kpi is-clickable ${['college_codes', 'departments', 'programs'].includes(tab) ? 'is-active' : ''}`} style={{ '--kpi-accent': 'var(--primary)' } as React.CSSProperties} onClick={() => setTab('programs')}>
          <div className="erp-v2-kpi-label"><span>Campuses &amp; Programmes</span><span className="badge" style={{ fontSize: 10 }}>Static</span></div>
          <div className="erp-v2-kpi-value">{collegeCodes.length} / {programs.length}</div>
          <div className="erp-v2-kpi-hint">{departments.length} department(s) configured</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${['subjects', 'specializations', 'semesters'].includes(tab) ? 'is-active' : ''}`} style={{ '--kpi-accent': '#6366f1' } as React.CSSProperties} onClick={() => setTab('subjects')}>
          <div className="erp-v2-kpi-label"><span>Shared Subjects</span><span className="badge" style={{ fontSize: 10 }}>Curriculum</span></div>
          <div className="erp-v2-kpi-value">{subjects.length}</div>
          <div className="erp-v2-kpi-hint">{specs.length} specialization(s) · {semesters.length} semester(s)</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${['sections', 'batches', 'faculty_map'].includes(tab) ? 'is-active' : ''}`} style={{ '--kpi-accent': 'var(--success)' } as React.CSSProperties} onClick={() => setTab('sections')}>
          <div className="erp-v2-kpi-label"><span>Active Sections</span><span className="badge badge-primary" style={{ fontSize: 10 }}>Dynamic</span></div>
          <div className="erp-v2-kpi-value">{classSections.length}</div>
          <div className="erp-v2-kpi-hint">{mappings.length} faculty-subject mapping(s)</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${['timetable', 'passout_batches', 'backlog_students'].includes(tab) ? 'is-active' : ''}`} style={{ '--kpi-accent': 'var(--warning)' } as React.CSSProperties} onClick={() => setTab('timetable')}>
          <div className="erp-v2-kpi-label"><span>Timetable Slots</span><span className="badge" style={{ fontSize: 10 }}>Schedule</span></div>
          <div className="erp-v2-kpi-value">{timetable.length}</div>
          <div className="erp-v2-kpi-hint">Weekly periods &amp; lifecycle archives</div>
        </div>
      </div>

      {setupLoading && <div className="erp-alert" role="status" style={{ marginBottom: 14 }}><span className="loading-spinner" /> Loading academic configuration…</div>}
      {notice && <div className="erp-alert" role="status" style={{ marginBottom: 14, flexWrap: 'wrap' }}>{notice}{notice.startsWith('Could not load Academic Setup:') && <button type="button" className="btn" onClick={() => void loadAllLive()}>Retry</button>}</div>}

      {!setupLoading && (
        <section className="admin-setup-readiness card" aria-labelledby="admin-setup-readiness-title">
          <div className="admin-setup-readiness-top">
            <div>
              <span className="admin-setup-readiness-eyebrow">Configuration health</span>
              <h2 id="admin-setup-readiness-title">Academic setup checklist</h2>
              <p>Track the core configuration from campus structure through timetable setup. Select any item to open its workspace.</p>
            </div>
            <div className="admin-setup-readiness-score">
              <strong>{setupReadyCount}<span> / {setupChecklist.length}</span></strong>
              <small>areas configured</small>
            </div>
          </div>
          <div className="admin-setup-progress-track" role="progressbar" aria-label="Academic setup completeness" aria-valuemin={0} aria-valuemax={setupChecklist.length} aria-valuenow={setupReadyCount}>
            <span style={{ width: setupReadyPercent + '%' }} />
          </div>
          <div className="admin-setup-readiness-footer">
            {nextSetupTask ? (
              <div><strong>Next recommended step:</strong> {nextSetupTask.title} <span>({nextSetupTask.count} configured)</span></div>
            ) : (
              <div className="is-complete"><CheckCircle2 size={15} /> All core setup areas have at least one configured record.</div>
            )}
            <div className="admin-setup-readiness-actions">
              {nextSetupTask && <button type="button" className="btn btn-primary" onClick={() => setTab(nextSetupTask.key)}>Open next step <span aria-hidden="true">→</span></button>}
              <button type="button" className="btn" onClick={() => setShowSetupChecklist((current) => !current)} aria-expanded={showSetupChecklist}>
                {showSetupChecklist ? 'Hide checklist' : 'View checklist'}
              </button>
            </div>
          </div>
          {showSetupChecklist && (
            <div className="admin-setup-checklist-grid">
              {setupChecklist.map((item, index) => (
                <button type="button" key={item.key} className={'admin-setup-checklist-item ' + (item.ready ? 'is-ready' : 'is-pending')} onClick={() => setTab(item.key)}>
                  <span className="admin-setup-checklist-icon">{item.ready ? <CheckCircle2 size={17} /> : <Circle size={17} />}</span>
                  <span className="admin-setup-checklist-copy">
                    <strong>{index + 1}. {item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                  <span className="admin-setup-checklist-count">{item.count}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {(() => {
        const stageDefs: Array<{
          num: number;
          shortTitle: string;
          title: string;
          badge: string;
          badgePrimary?: boolean;
          desc: string;
          items: Array<{ key: AcademicSetupTab; label: string }>;
        }> = [
          {
            num: 1,
            shortTitle: 'College Structure',
            title: 'Stage 1 · College Structure (Static)',
            badge: collegeCodes.some((code) => code.is_active) && departments.length > 0 && programs.some((program) => program.is_active) ? 'Ready' : 'Setup',
            desc: 'Define campuses (AURI / AURR), Departments & Programmes with semester counts. No batches needed here.',
            items: [
              { key: 'college_codes', label: `0. College Codes (${collegeCodes.length})` },
              { key: 'departments', label: `1. Departments (${departments.length})` },
              { key: 'programs', label: `2. Programmes (${programs.length})` },
            ],
          },
          {
            num: 2,
            shortTitle: 'Shared Curriculum',
            title: 'Stage 2 · Shared Curriculum (Static)',
            badge: semesters.length > 0 && subjects.length > 0 ? 'Ready' : 'Setup',
            desc: 'Add subjects once per Programme & Semester (shared across campuses) plus Year 2 specializations.',
            items: [
              { key: 'semesters', label: `3. Academic Years & Semesters (${semesters.length})` },
              { key: 'specializations', label: `4. Specializations (${specs.length})` },
              { key: 'subjects', label: `5. Subjects (${subjects.length})` },
            ],
          },
          {
            num: 3,
            shortTitle: 'Batches & Sections',
            title: 'Stage 3 · Batches & Sections (Dynamic)',
            badge: activeBatchCount > 0 && classSections.length > 0 && mappings.length > 0 ? 'Ready' : 'Setup',
            badgePrimary: true,
            desc: 'Manage active intake batches, sections, subjects, faculty matrix, bulk student enrollment & promotions.',
            items: [
              { key: 'batches', label: '2b. Batches & Promotion' },
              { key: 'sections', label: `3b. Sections (${classSections.length})` },
              { key: 'faculty_map', label: `6. Class & Faculty Assignments (${mappings.length})` },
            ],
          },
          {
            num: 4,
            shortTitle: 'Timetable & Archives',
            title: 'Stage 4 · Timetable & Archives',
            badge: timetable.length > 0 ? 'Configured' : 'Schedule next',
            desc: 'Weekly timetable for active sections, N+2 backlog ledger, and read-only pass-out archives.',
            items: [
              { key: 'timetable', label: `7. Periods & Timetable (${timetable.length})` },
              { key: 'passout_batches', label: '9. Pass-Out Batches' },
              { key: 'backlog_students', label: '10. Backlog Students' },
              { key: 'reconciliation', label: '8. Legacy Mapping Review' },
            ],
          },
        ];

        const activeItemLabel = stageDefs.flatMap((s) => s.items).find((i) => i.key === tab)?.label || tab;

        if (stageNavMode === 'dropdown') {
          return (
            <div ref={stageNavRef} className="admin-setup-tabs erp-v2-dropdown-bar">
              <div className="erp-v2-dropdown-triggers">
                {stageDefs.map((st) => {
                  const isStageActive = st.items.some((i) => i.key === tab);
                  const isOpen = openStageMenu === st.num;
                  return (
                    <div key={st.num} className="erp-v2-dropdown-wrap">
                      <button
                        type="button"
                        className={`erp-v2-dropdown-trigger ${isStageActive ? 'is-active' : ''} ${isOpen ? 'is-open' : ''}`}
                        onClick={() => setOpenStageMenu(isOpen ? null : st.num)}
                      >
                        <span className="erp-v2-stage-num" style={isStageActive ? { background: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' } : undefined}>{st.num}</span>
                        <span>{st.shortTitle}</span>
                        <span className={`badge ${st.badgePrimary ? 'badge-primary' : ''}`} style={{ fontSize: 10 }}>{st.badge}</span>
                        <ChevronDown size={14} className="erp-v2-chev" />
                      </button>
                      {isOpen && (
                        <div className="erp-v2-dropdown-menu" role="menu">
                          <div className="erp-v2-dropdown-menu-head">
                            <span className="erp-v2-dropdown-menu-title">{st.title}</span>
                            <span className={`badge ${st.badgePrimary ? 'badge-primary' : ''}`} style={{ fontSize: 10 }}>{st.badge}</span>
                          </div>
                          <div className="erp-v2-dropdown-menu-desc">{st.desc}</div>
                          {st.items.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              role="menuitem"
                              className={`erp-v2-dropdown-item ${tab === item.key ? 'is-active' : ''}`}
                              onClick={() => setTab(item.key)}
                            >
                              <span>{item.label}</span>
                              {tab === item.key && <Check size={14} />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="erp-v2-dropdown-active-pill">
                  Viewing: <strong style={{ color: 'var(--text)' }}>{activeItemLabel}</strong>
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => { setOpenStageMenu(null); setStageNavMode('expanded'); }}
                >
                  Expand All
                </button>
              </div>
            </div>
          );
        }

        return (
          <div className="admin-setup-tabs erp-v2-stage-grid">
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 2 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => setStageNavMode('dropdown')}
              >
                Switch to Dropdown View
              </button>
            </div>
            <div className={`erp-v2-stage ${['college_codes', 'departments', 'programs'].includes(tab) ? 'is-active' : ''}`}>
              <div className="erp-v2-stage-meta">
                <div className="erp-v2-stage-head">
                  <span className="erp-v2-stage-title"><span className="erp-v2-stage-num">1</span> Stage 1 · College Structure (Static)</span>
                  <span className="badge" style={{ fontSize: 10 }}>{departments.length > 0 && programs.length > 0 ? 'Ready' : 'Do First'}</span>
                </div>
              </div>
              <div className="erp-v2-stage-pills">
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'college_codes' ? 'btn-primary' : ''}`} onClick={() => setTab('college_codes')}>0. College Codes ({collegeCodes.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'departments' ? 'btn-primary' : ''}`} onClick={() => setTab('departments')}>1. Departments ({departments.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'programs' ? 'btn-primary' : ''}`} onClick={() => setTab('programs')}>2. Programmes ({programs.length})</button>
              </div>
            </div>
            <div className={`erp-v2-stage ${['semesters', 'specializations', 'subjects'].includes(tab) ? 'is-active' : ''}`}>
              <div className="erp-v2-stage-meta">
                <div className="erp-v2-stage-head">
                  <span className="erp-v2-stage-title"><span className="erp-v2-stage-num">2</span> Stage 2 · Shared Curriculum (Static)</span>
                  <span className="badge" style={{ fontSize: 10 }}>{subjects.length > 0 ? 'Ready' : 'Next'}</span>
                </div>
              </div>
              <div className="erp-v2-stage-pills">
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'semesters' ? 'btn-primary' : ''}`} onClick={() => setTab('semesters')}>3. Academic Years &amp; Semesters ({semesters.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'specializations' ? 'btn-primary' : ''}`} onClick={() => setTab('specializations')}>4. Specializations ({specs.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'subjects' ? 'btn-primary' : ''}`} onClick={() => setTab('subjects')}>5. Subjects ({subjects.length})</button>
              </div>
            </div>
            <div className={`erp-v2-stage ${['batches', 'sections', 'faculty_map'].includes(tab) ? 'is-active' : ''}`}>
              <div className="erp-v2-stage-meta">
                <div className="erp-v2-stage-head">
                  <span className="erp-v2-stage-title"><span className="erp-v2-stage-num">3</span> Stage 3 · Batches &amp; Sections (Dynamic)</span>
                  <span className="badge badge-primary" style={{ fontSize: 10 }}>Daily Hub</span>
                </div>
              </div>
              <div className="erp-v2-stage-pills">
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'batches' ? 'btn-primary' : ''}`} onClick={() => setTab('batches')}>2b. Batches &amp; Promotion</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'sections' ? 'btn-primary' : ''}`} onClick={() => setTab('sections')}>3b. Sections ({classSections.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'faculty_map' ? 'btn-primary' : ''}`} onClick={() => setTab('faculty_map')}>6. Class &amp; Faculty Assignments ({mappings.length})</button>
              </div>
            </div>
            <div className={`erp-v2-stage ${['timetable', 'passout_batches', 'backlog_students', 'reconciliation'].includes(tab) ? 'is-active' : ''}`}>
              <div className="erp-v2-stage-meta">
                <div className="erp-v2-stage-head">
                  <span className="erp-v2-stage-title"><span className="erp-v2-stage-num">4</span> Stage 4 · Timetable &amp; Archives</span>
                  <span className="badge" style={{ fontSize: 10 }}>Schedule &amp; Audit</span>
                </div>
              </div>
              <div className="erp-v2-stage-pills">
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'timetable' ? 'btn-primary' : ''}`} onClick={() => setTab('timetable')}>7. Periods &amp; Timetable ({timetable.length})</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'passout_batches' ? 'btn-primary' : ''}`} onClick={() => setTab('passout_batches')}>9. Pass-Out Batches</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'backlog_students' ? 'btn-primary' : ''}`} onClick={() => setTab('backlog_students')}>10. Backlog Students</button>
                <button type="button" className={`btn erp-v2-tab-pill ${tab === 'reconciliation' ? 'btn-primary' : ''}`} onClick={() => setTab('reconciliation')}>8. Legacy Mapping Review</button>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'sections' && (
        <AdminSectionsWorkspace
          demoMode={demo}
          collegeCodes={collegeCodes}
          deptCollegeMap={deptCollegeMap}
          departments={departments}
          programs={programs}
          semesters={semesters as any}
          subjects={subjects}
          specializations={specs}
          facultyList={facultyList}
          classSections={classSections.map((cs) => ({
            id: cs.id,
            name: cs.name,
            section_code: cs.section_code,
            program_id: cs.program_id,
            semester_id: cs.semester_id,
            college_code_id: cs.college_code_id,
            college_code_label: cs.college_code_label,
            program_name: cs.program_code || '',
            department_id: cs.department_id || null,
            semester_label: cs.semester_label || '',
            semester_number: cs.semester_number ?? undefined,
          }))}
          mappings={mappings.map((m) => ({
            id: m.id,
            faculty_id: m.faculty_id || '',
            subject_id: m.subject_id || '',
            class_section_id: m.class_section_id || '',
            semester_id: '',
            faculty_name: m.faculty,
            subject_label: m.subject,
          }))}
          onNotice={(msg) => setNotice(msg)}
          onRefreshParent={loadAllLive}
        />
      )}

      {tab === 'batches' && (
        <AdminBatchesAndPassoutPanel
          mode="batches"
          programs={programs}
          collegeCodes={collegeCodes}
          semesters={semesters}
          onOpenSemestersForBatch={(batchId) => {
            setSemFilterBatchId(batchId);
            setSemViewMode('by_batch');
            handleSelectSemBatch(batchId);
            setTab('semesters');
          }}
          sections={classSections.map((cs) => ({ ...cs, semesters: cs.semester_label ? { number: cs.semester_number ?? 0, label: cs.semester_label } : null })) as any}
          onToast={(t) => setNotice(t.text)}
          onRefreshParent={loadAllLive}
        />
      )}

      {tab === 'passout_batches' && (
        <AdminBatchesAndPassoutPanel
          mode="passout"
          programs={programs}
          collegeCodes={collegeCodes}
          sections={classSections.map((cs) => ({ ...cs, semesters: cs.semester_label ? { number: cs.semester_number ?? 0, label: cs.semester_label } : null })) as any}
          onToast={(t) => setNotice(t.text)}
          onRefreshParent={loadAllLive}
        />
      )}

      {tab === 'backlog_students' && (
        <AdminBatchesAndPassoutPanel
          mode="backlogs"
          programs={programs}
          sections={classSections.map((cs) => ({ ...cs, semesters: cs.semester_label ? { number: cs.semester_number ?? 0, label: cs.semester_label } : null })) as any}
          onToast={(t) => setNotice(t.text)}
          onRefreshParent={loadAllLive}
        />
      )}

      {tab === 'college_codes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h2 style={{ fontSize: 16, margin: '0 0 6px' }}>Dynamic College Codes / Institutional Wings</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
              Add as many college codes as your institution operates (for example, AURR / 1325, AURI, or additional campus codes). All college codes share the same Programmes (MCA, MBA) and Subjects, while keeping Class Sections, Students, Attendance, and Hall Tickets cleanly separated by code.
            </p>
            <form onSubmit={handleAddCollegeCode} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr auto', gap: 12, alignItems: 'end' }}>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>College Code *</label><input value={ccCode} onChange={(e) => setCcCode(e.target.value.toUpperCase())} placeholder="e.g. AURR or AURI" required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Numeric / University Code</label><input value={ccNumeric} onChange={(e) => setCcNumeric(e.target.value)} placeholder="e.g. 1325 (optional)" /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Campus / Wing Name *</label><input value={ccName} onChange={(e) => setCcName(e.target.value)} placeholder="e.g. Aurora's P.G. College (AURR)" required /></div>
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add College Code</button>
            </form>
          </div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Code</th><th>Numeric Code</th><th>Institution / Wing Name</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {collegeCodes.length === 0 ? (
                  <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No college codes added yet. Add any college code(s) above — none are hardcoded.</td></tr>
                ) : (
                  collegeCodes.map((cc) => {
                    const isEditing = editCcId === cc.id;
                    return (
                    <tr key={cc.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {isEditing ? <input value={editCcDraft.code} onChange={(e) => setEditCcDraft((p) => ({ ...p, code: e.target.value }))} style={{ width: 96, padding: '4px 6px' }} /> : cc.code}
                      </td>
                      <td className="mono">
                        {isEditing ? <input value={editCcDraft.numeric_code} onChange={(e) => setEditCcDraft((p) => ({ ...p, numeric_code: e.target.value }))} placeholder="Optional" style={{ width: 92, padding: '4px 6px' }} /> : (cc.numeric_code || '—')}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {isEditing ? <input value={editCcDraft.name} onChange={(e) => setEditCcDraft((p) => ({ ...p, name: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} /> : cc.name}
                      </td>
                      <td><span className={`badge ${cc.is_active ? 'badge-success' : 'badge-warn'}`}>{cc.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {isEditing ? (
                          <>
                            <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveCollegeCode(cc.id)}><Check size={14} /> Save</button>
                            <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditCcId(null)}><X size={14} /> Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit College Code" onClick={() => { setEditCcId(cc.id); setEditCcDraft({ code: cc.code, numeric_code: cc.numeric_code || '', name: cc.name }); }}><Pencil size={13} /> Edit</button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 8px', fontSize: 12 }}
                          onClick={async () => {
                            if (demo) { setCollegeCodes((prev) => prev.map((x) => x.id === cc.id ? { ...x, is_active: !x.is_active } : x)); return; }
                            const { error } = await supabase.from('college_codes').update({ is_active: !cc.is_active }).eq('id', cc.id);
                            setNotice(error ? `Error: ${error.message}` : `${cc.code} ${cc.is_active ? 'deactivated' : 'activated'}.`);
                            if (!error) await loadAllLive();
                          }}
                        >
                          {cc.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: '4px 9px' }}
                          title="Delete College Code"
                          onClick={async () => {
                            if (!window.confirm(`Delete college code ${cc.code}? Existing sections and students keep their records with college code cleared.`)) return;
                            if (demo) { setCollegeCodes((prev) => prev.filter((x) => x.id !== cc.id)); return; }
                            const { error } = await supabase.from('college_codes').delete().eq('id', cc.id);
                            setNotice(error ? `Error: ${error.message}` : `Deleted college code ${cc.code}.`);
                            if (!error) await loadAllLive();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {tab === 'departments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleAddDepartment} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: 12, alignItems: 'end' }}>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Dept Code</label><input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="e.g. MCA or MBA" required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Department Name</label><input value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="e.g. Master of Computer Applications" required /></div>
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Department</button>
            </div>
            {collegeCodes.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>Applicable College Codes:</span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 8px', fontSize: 11.5 }}
                  onClick={() => setNewDeptCollegeIds((prev) => prev.length === collegeCodes.length ? [] : collegeCodes.map((c) => c.id))}
                >
                  {newDeptCollegeIds.length === collegeCodes.length ? 'Clear All' : `Select All (${collegeCodes.length})`}
                </button>
                {collegeCodes.map((cc) => {
                  const checked = newDeptCollegeIds.includes(cc.id);
                  return (
                    <label key={cc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 8, border: checked ? '1px solid var(--primary)' : '1px solid var(--border)', background: checked ? 'var(--primary-soft)' : 'var(--surface-alt)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setNewDeptCollegeIds((prev) => prev.includes(cc.id) ? prev.filter((x) => x !== cc.id) : [...prev, cc.id])}
                      />
                      {cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}
                    </label>
                  );
                })}
              </div>
            )}
          </form>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Code</th><th>Department Name</th><th>College Codes Checklist</th><th>Action</th></tr></thead>
              <tbody>
                {departments.length === 0 ? (
                  <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No departments added yet. Add your first department above.</td></tr>
                ) : (
                  departments.map((d) => {
                    const isEditing = editDeptId === d.id;
                    return (
                    <tr key={d.id}>
                      <td className="mono">
                        {isEditing ? <input value={editDeptDraft.code} onChange={(e) => setEditDeptDraft((p) => ({ ...p, code: e.target.value }))} style={{ width: 96, padding: '4px 6px' }} /> : d.code}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {isEditing ? <input value={editDeptDraft.name} onChange={(e) => setEditDeptDraft((p) => ({ ...p, name: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} /> : d.name}
                      </td>
                      <td>
                        {collegeCodes.length === 0 ? (
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Add college codes first</span>
                        ) : (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {collegeCodes.map((cc) => {
                              const checked = (deptCollegeMap[d.id] || []).includes(cc.id);
                              return (
                                <label key={cc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 6, border: checked ? '1px solid var(--primary)' : '1px solid var(--border)', background: checked ? 'var(--primary-soft)' : 'transparent', fontSize: 12, cursor: 'pointer' }}>
                                  <input type="checkbox" checked={checked} onChange={() => void toggleDeptCollegeCode(d.id, cc.id)} />
                                  {cc.code}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveDepartment(d.id)}><Check size={14} /> Save</button>
                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditDeptId(null)}><X size={14} /> Cancel</button>
                            </>
                          ) : (
                            <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit Department" onClick={() => { setEditDeptId(d.id); setEditDeptDraft({ code: d.code, name: d.name }); }}><Pencil size={13} /> Edit</button>
                          )}
                          <button type="button"
                            className="btn btn-danger"
                            style={{ padding: '4px 9px' }}
                            title="Delete Department"
                            onClick={async () => {
                              if (!window.confirm(`Delete department ${d.code} (${d.name})?`)) return;
                              if (demo) { setDepartments((prev) => prev.filter((x) => x.id !== d.id)); return; }
                              const { error } = await supabase.rpc('admin_delete_department', { p_dept_id: d.id });
                              setNotice(error ? `Error: ${error.message}` : `Deleted department ${d.code}.`);
                              if (!error) await loadAllLive();
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {tab === 'programs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>Programme Configuration</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>Create each programme explicitly under its department. Configure duration, study years, and total semesters. Existing records are retained when a programme is deactivated.</p>
            <form onSubmit={handleAddProgram} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Department *</label><select value={programDeptId} onChange={(e) => setProgramDeptId(e.target.value)} required><option value="">Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}</select></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme Code *</label><input value={programCode} onChange={(e) => setProgramCode(e.target.value.toUpperCase())} placeholder="e.g. PROG" required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme Name *</label><input value={programName} onChange={(e) => setProgramName(e.target.value)} placeholder="e.g. Bachelor of Science" required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Reference Duration (years) *</label><input type="number" min={1} max={10} value={programDurationYears} onChange={(e) => setProgramDurationYears(Number(e.target.value))} required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Total Semesters *</label><input type="number" min={1} max={12} value={programTotalSemesters} onChange={(e) => setProgramTotalSemesters(Number(e.target.value))} required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Study Years *</label><input type="number" min={1} max={12} value={programStudyYears} onChange={(e) => setProgramStudyYears(Number(e.target.value))} required /></div>
              <button type="submit" className="btn btn-primary" disabled={departments.length === 0}><Plus size={15} /> Create Programme</button>
            </form>
          </div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}><strong>Configured Programmes</strong></div>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Department</th><th>Code</th><th>Programme Name</th><th>Duration</th><th>Semesters</th><th>Study Years</th><th>Default Section Capacity</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {programs.length === 0 ? <tr><td colSpan={9} style={{ color: 'var(--text-muted)' }}>No programmes configured. Add a department first, then create its programme here.</td></tr> : programs.map((p) => {
                  const d = departments.find((x) => x.id === p.department_id);
                  const draft = programDrafts[p.id] || { code: p.code, name: p.name, duration_years: p.duration_years, total_semesters: p.total_semesters || 0, study_years: p.study_years || 0, default_section_capacity: p.default_section_capacity || 60 };
                  const setDraft = (key: keyof typeof draft, value: string | number) => setProgramDrafts((prev) => ({ ...prev, [p.id]: { ...draft, [key]: value } }));
                  return <tr key={p.id}>
                    <td>{d ? `${d.code} — ${d.name}` : 'Department unavailable'}</td>
                    <td><input aria-label={`Programme code ${p.code}`} style={{ minWidth: 90 }} value={draft.code} onChange={(e) => setDraft('code', e.target.value.toUpperCase())} /></td>
                    <td><input aria-label={`Programme name ${p.name}`} style={{ minWidth: 180 }} value={draft.name} onChange={(e) => setDraft('name', e.target.value)} /></td>
                    <td><input aria-label="Duration years" type="number" min={1} max={10} style={{ width: 76 }} value={draft.duration_years} onChange={(e) => setDraft('duration_years', Number(e.target.value))} /></td>
                    <td><input aria-label="Total semesters" type="number" min={1} max={12} style={{ width: 76 }} value={draft.total_semesters} onChange={(e) => setDraft('total_semesters', Number(e.target.value))} /></td>
                    <td><input aria-label="Study years" type="number" min={1} max={12} style={{ width: 76 }} value={draft.study_years} onChange={(e) => setDraft('study_years', Number(e.target.value))} /></td>
                    <td><input aria-label="Default section capacity" type="number" min={1} max={1000} style={{ width: 88 }} value={draft.default_section_capacity} onChange={(e) => setDraft('default_section_capacity', Number(e.target.value))} /></td>
                    <td><span className={`badge ${p.is_active ? 'badge-success' : 'badge-warn'}`}>{p.is_active ? 'Active' : 'Inactive'}</span></td>
                    <td style={{ display: 'flex', gap: 6 }}><button type="button" className="btn btn-primary" style={{ padding: '4px 8px' }} onClick={() => handleSaveProgram(p.id)}>Save</button><button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => handleToggleProgram(p.id, p.is_active)}>{p.is_active ? 'Deactivate' : 'Activate'}</button></td>
                  </tr>;
                })}
              </tbody>
            </table></div>
          </div>
          <div className="card" style={{ fontSize: 13, color: 'var(--text-muted)' }}>Academic Year and Semester records remain shared calendar periods. A programme defines its permitted semester count; each class section links that programme to a specific academic semester. This preserves existing v5.4 semester history.</div>
        </div>
      )}

      {tab === 'specializations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!specDeptId || !specCode.trim() || !specName.trim()) return;
              const selectedSpecProgram = programs.find((p) => p.id === specProgramId);
              if (specProgramId && (!selectedSpecProgram || selectedSpecProgram.department_id !== specDeptId)) {
                setNotice('Choose a programme that belongs to the selected department.');
                return;
              }
              const { error } = await supabase.from('specializations').insert({
                department_id: specDeptId,
                program_id: specProgramId || null,
                code: specCode.trim().toUpperCase(),
                name: specName.trim(),
              });
              setNotice(error ? error.message : `Saved specialization ${specCode.trim().toUpperCase()}.`);
              if (!error) { setSpecCode(''); setSpecName(''); await loadAllLive(); }
            }}
            className="card"
            style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 0.8fr 1.6fr auto', gap: 12, alignItems: 'end' }}
          >
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Department</label>
              <select value={specDeptId} onChange={(e) => { setSpecDeptId(e.target.value); if (programs.find((p) => p.id === specProgramId)?.department_id !== e.target.value) setSpecProgramId(''); }} required>
                {departments.length === 0 ? <option value="">Add Dept first</option> : departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme Scope</label><select value={specProgramId} onChange={(e) => setSpecProgramId(e.target.value)}><option value="">Shared across department</option>{programs.filter((p) => p.department_id === specDeptId).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Code</label><input value={specCode} onChange={(e) => setSpecCode(e.target.value)} placeholder="e.g. AI-ML" required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Specialization Name</label><input value={specName} onChange={(e) => setSpecName(e.target.value)} placeholder="e.g. Artificial Intelligence & ML" required /></div>
            <button type="submit" className="btn btn-primary" disabled={departments.length === 0}><Plus size={15} /> Add Specialization</button>
          </form>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Code</th><th>Specialization</th><th>Department</th><th>Programme Scope</th><th>Action</th></tr></thead>
              <tbody>
                {specs.length === 0 ? (
                  <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No specializations added yet.</td></tr>
                ) : (
                  specs.map((sp) => {
                    const isEditing = editSpecId === sp.id;
                    return (
                    <tr key={sp.id}>
                      <td className="mono">
                        {isEditing ? <input value={editSpecDraft.code} onChange={(e) => setEditSpecDraft((p) => ({ ...p, code: e.target.value }))} style={{ width: 96, padding: '4px 6px' }} /> : sp.code}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {isEditing ? <input value={editSpecDraft.name} onChange={(e) => setEditSpecDraft((p) => ({ ...p, name: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} /> : sp.name}
                      </td>
                      <td>{sp.dept_name}</td>
                      <td>{sp.program_name}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveSpecialization(sp.id)}><Check size={14} /> Save</button>
                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSpecId(null)}><X size={14} /> Cancel</button>
                            </>
                          ) : (
                            <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit Specialization" onClick={() => { setEditSpecId(sp.id); setEditSpecDraft({ code: sp.code, name: sp.name }); }}><Pencil size={13} /> Edit</button>
                          )}
                          <button type="button"
                            className="btn btn-danger"
                            style={{ padding: '4px 9px' }}
                            title="Delete Specialization"
                            onClick={async () => {
                              if (!window.confirm(`Delete specialization ${sp.code}?`)) return;
                              if (demo) { setSpecs((prev) => prev.filter((x) => x.id !== sp.id)); return; }
                              const { error } = await supabase.from('specializations').delete().eq('id', sp.id);
                              setNotice(error ? `Error: ${error.message}` : `Deleted specialization ${sp.code}.`);
                              if (!error) await loadAllLive();
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleAddSubject} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme *</label>
              <select value={subProgramId} onChange={(e) => { setSubProgramId(e.target.value); setSubSpecId(''); }} required>
                <option value="">Select programme</option>
                {programs.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Department</label>
              <input value={departments.find((d) => d.id === programs.find((p) => p.id === subProgramId)?.department_id)?.name || 'Selected programme department'} readOnly />
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Semester</label>
              <select value={subSemester} onChange={(e) => setSubSemester(Number(e.target.value))}>
                {subjectProgramSemesterOptions.map((n) => <option key={n} value={n}>Semester {n}</option>)}
              </select>
            </div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Subject Code</label><input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="e.g. CS501" required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Subject Name</label><input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="e.g. Database Management Systems" required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Specialization</label><select value={subSpecId} onChange={(e) => setSubSpecId(e.target.value)}><option value="">Core / General</option>{specs.filter((sp) => sp.department_id === (programs.find((p) => p.id === subProgramId)?.department_id || selectedDeptId) && (!sp.program_id || sp.program_id === subProgramId)).map((sp) => <option key={sp.id} value={sp.id}>{sp.code} — {sp.name}</option>)}</select></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Category</label><input value={subCategory} onChange={(e) => setSubCategory(e.target.value)} placeholder="Core / Elective / Open Elective" maxLength={40} required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Delivery Type</label><select value={subType} onChange={(e) => setSubType(e.target.value as any)}><option value="theory">Theory</option><option value="practical">Practical</option></select></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Credits</label><input type="number" min={0} max={30} step={0.5} value={subCredits} onChange={(e) => setSubCredits(Number(e.target.value))} required /></div>
            <button type="submit" className="btn btn-primary" disabled={!programs.some((p) => p.is_active)}><Plus size={15} /> Create Subject</button>
          </form>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong>Programme → Semester → Subjects</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select style={{ width: 'auto', fontSize: 12.5 }} value={subFilterDept} onChange={(e) => setSubFilterDept(e.target.value)}>
                  <option value="all">All Departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                </select>
                <select style={{ width: 'auto', fontSize: 12.5 }} value={String(subFilterSem)} onChange={(e) => setSubFilterSem(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
                  <option value="all">All Semesters</option>
                  {subjectSemesterOptions.map((n) => <option key={n} value={n}>Semester {n}</option>)}
                </select>
              </div>
            </div>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Programme / Semester</th><th>Code</th><th>Subject Name</th><th>Category</th><th>Delivery Type</th><th>Semester / Credits</th><th>Action</th></tr></thead>
              <tbody>
                {subjects.filter((s) => (subFilterDept === 'all' || s.department_id === subFilterDept) && (subFilterSem === 'all' || (s.semester_number ?? 1) === subFilterSem)).length === 0 ? (
                  <tr><td colSpan={7} style={{ color: 'var(--text-muted)' }}>No subjects match this Department &amp; Semester filter.</td></tr>
                ) : (
                  subjects
                    .filter((s) => (subFilterDept === 'all' || s.department_id === subFilterDept) && (subFilterSem === 'all' || (s.semester_number ?? 1) === subFilterSem))
                    .map((s) => {
                      const dCode = departments.find((d) => d.id === s.department_id)?.code || 'DEPT';
                      const specObj = s.specialization_id ? specs.find((sp) => sp.id === s.specialization_id) : null;
                      const curSem = semDraft[s.id] ?? (s.semester_number ?? 1);
                      const isEditingSub = editSubId === s.id;
                      return (
                    <tr key={s.id}>
                      <td><span className="badge badge-primary">{programs.find((p) => p.id === s.program_id)?.code || `${dCode} · Legacy`} · Sem {s.semester_number ?? 1}</span></td>
                      <td className="mono">
                        {isEditingSub ? <input value={editSubDraft.code} onChange={(e) => setEditSubDraft((p) => ({ ...p, code: e.target.value }))} style={{ width: 96, padding: '4px 6px' }} /> : s.code}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {isEditingSub ? (
                          <input value={editSubDraft.name} onChange={(e) => setEditSubDraft((p) => ({ ...p, name: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} />
                        ) : (
                          <>
                            {s.name}
                            {specObj && <span className="badge" style={{ marginLeft: 6, fontSize: 10.5 }}>{specObj.code}</span>}
                          </>
                        )}
                      </td>
                      <td>
                        {isEditingSub ? (
                          <select value={editSubDraft.subject_category} onChange={(e) => setEditSubDraft((p) => ({ ...p, subject_category: e.target.value }))} style={{ padding: '4px 6px', fontSize: 12 }}>
                            <option value="core">core</option>
                            <option value="elective">elective</option>
                          </select>
                        ) : (s.subject_category || 'core')}
                      </td>
                      <td>
                        {isEditingSub ? (
                          <select value={editSubDraft.subject_type} onChange={(e) => setEditSubDraft((p) => ({ ...p, subject_type: e.target.value }))} style={{ padding: '4px 6px', fontSize: 12 }}>
                            <option value="theory">THEORY</option>
                            <option value="lab">LAB</option>
                          </select>
                        ) : <span className="badge">{(s.subject_type || 'theory').toUpperCase()}</span>}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <select
                            style={{ width: 92, padding: '4px 6px', fontSize: 12 }}
                            value={curSem}
                            onChange={(e) => setSemDraft((prev) => ({ ...prev, [s.id]: Number(e.target.value) }))}
                          >
                            {subjectSemesterOptions.filter((n) => { const rowProgram = programs.find((p) => p.id === s.program_id); return !rowProgram?.total_semesters || n <= rowProgram.total_semesters; }).map((n) => <option key={n} value={n}>Sem {n}</option>)}
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={30}
                            step={0.5}
                            style={{ width: 66, padding: '4px 8px' }}
                            value={creditDraft[s.id] ?? String(s.credits)}
                            onChange={(e) => setCreditDraft((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          />
                          <button type="button"
                            className="btn"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={async () => {
                              const val = Number(creditDraft[s.id] ?? s.credits);
                              if (demo) { setSubjects((prev) => prev.map((x) => (x.id === s.id ? { ...x, credits: val, semester_number: curSem } : x))); return; }
                              const { error } = await supabase.rpc('admin_update_subject_meta', { p_subject_id: s.id, p_credits: val, p_semester_number: curSem });
                              setNotice(error ? `Error: ${error.message}` : `Updated ${s.code} → Sem ${curSem}, ${val} credits.`);
                              if (!error) await loadAllLive();
                            }}
                          >
                            Save
                          </button>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {isEditingSub ? (
                            <>
                              <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveSubjectEdit(s.id)}><Check size={14} /> Save</button>
                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSubId(null)}><X size={14} /> Cancel</button>
                            </>
                          ) : (
                            <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit Subject" onClick={() => { setEditSubId(s.id); setEditSubDraft({ code: s.code, name: s.name, subject_category: s.subject_category || 'core', subject_type: s.subject_type || 'theory', semester_number: curSem, credits: Number(creditDraft[s.id] ?? s.credits) }); }}><Pencil size={13} /> Edit</button>
                          )}
                          <button type="button"
                            className="btn btn-danger"
                            style={{ padding: '4px 9px' }}
                            title="Delete Subject"
                            onClick={async () => {
                              if (!window.confirm(`Delete subject ${s.code} (${s.name})?`)) return;
                              if (demo) { setSubjects((prev) => prev.filter((x) => x.id !== s.id)); return; }
                              const { error } = await supabase.rpc('admin_delete_subject', { p_subject_id: s.id });
                              setNotice(error ? `Error: ${error.message}` : `Deleted subject ${s.code}.`);
                              if (!error) await loadAllLive();
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                      );
                    })
                )}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {tab === 'faculty_map' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <AdminFacultyAssignmentsWorkspace
            demoMode={demo}
            collegeCodes={collegeCodes}
            programs={programs}
            classSections={classSections}
            subjects={subjects}
            sectionSubjects={sectionSubjects}
            facultyList={facultyList}
            mappings={mappings}
            onNotice={(msg) => setNotice(msg)}
            onRefreshParent={loadAllLive}
            onDeleteMapping={handleDeleteMapping}
          />
          <details className="card" style={{ padding: '12px 16px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13.5, color: 'var(--text-muted)' }}>
              Classic Step-by-Step Section &amp; Faculty Tools (Legacy View)
            </summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 14 }}>
          {/* Step 6A: Create Class / Section under Dynamic College Code + Programme (MCA/MBA) */}
          <form onSubmit={handleCreateClassSection} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <strong style={{ fontSize: 14.5 }}>Step A — Create Class / Section (by College Code &amp; Programme)</strong>
              <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5 }}>
                Create sections such as 1A, 1B, 2A, 2B, 1A1, 1B2 under a College Code + Programme (MBA / MCA) + Semester. Then assign Subjects to that section and assign both Students and Teachers to the same section.
              </p>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>College Code</label>
              <select value={secCollegeCodeId} onChange={(e) => setSecCollegeCodeId(e.target.value)}>
                <option value="">Shared / No specific code</option>
                {collegeCodes.filter((c) => c.is_active).map((c) => (
                  <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? ` (${c.numeric_code})` : ''} — {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme (MCA/MBA) *</label>
              <select value={selectedProgramId} onChange={(e) => { setSelectedProgramId(e.target.value); setSelectedSubjectId(''); }} required>
                <option value="">Select programme</option>
                {programs.filter((p) => p.is_active).map((p) => { const d = departments.find((x) => x.id === p.department_id); return <option key={p.id} value={p.id}>{d?.code || 'DEPT'} — {p.code} · {p.name}</option>; })}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Semester *</label>
              <select value={mapSemesterId} onChange={(e) => setMapSemesterId(e.target.value)} required>
                {semesters.length === 0 ? <option value="">Create semester first</option> : semesters.map((sem) => <option key={sem.id} value={sem.id}>{sem.label}{sem.is_active ? ' (Active)' : ''}</option>)}
              </select>
            </div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Study Year / Class *</label><input value={clsName} onChange={(e) => setClsName(e.target.value)} placeholder="e.g. Year 1" required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Section Code *</label><input value={clsSection} onChange={(e) => setClsSection(e.target.value.toUpperCase())} placeholder="e.g. 1A, 1B, 1A1" required /></div>
            <button type="submit" className="btn btn-primary" disabled={programs.filter((p) => p.is_active).length === 0 || semesters.length === 0}><Plus size={15} /> Create Section</button>
          </form>

          {/* Step 6B: Assign Shared Subjects Directly to a Class / Section */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>Step B — Assign Subjects to Class / Section ({sectionSubjects.length} link(s))</strong>
              <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5 }}>
                Assign subjects directly to a section. Any student enrolled in that section automatically gets access to its subjects.
              </p>
            </div>
            <form onSubmit={handleAssignSubjectToSection} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.5fr auto', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Class / Section *</label>
                <select value={assignSectionId} onChange={(e) => { setAssignSectionId(e.target.value); setAssignSectionSubjectId(''); }} required>
                  {classSections.length === 0 ? <option value="">Create a class section above first</option> : classSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Shared Subject *</label>
                <select value={assignSectionSubjectId} onChange={(e) => setAssignSectionSubjectId(e.target.value)} required>
                  <option value="">Select subject to add</option>
                  {(() => {
                    const sec = classSections.find((c) => c.id === assignSectionId);
                    const list = sec
                      ? subjects.filter((s) => (!sec.program_id || !s.program_id || s.program_id === sec.program_id) && (!sec.semester_number || (s.semester_number ?? 1) === sec.semester_number))
                      : subjects;
                    return list.map((s) => (
                      <option key={s.id} value={s.id}>[S{s.semester_number ?? 1}] {s.code} — {s.name}</option>
                    ));
                  })()}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={classSections.length === 0 || !assignSectionSubjectId}><Plus size={15} /> Add Subject to Section</button>
            </form>
            {classSections.length > 0 && (
              <div className="erp-table-wrap"><table className="erp-table">
                <thead><tr><th>College Code</th><th>Class / Section</th><th>Assigned Subjects (Accessible by Enrolled Students)</th><th>Edit Section</th></tr></thead>
                <tbody>
                  {classSections.map((cs) => {
                    const linked = sectionSubjects.filter((ss) => ss.class_section_id === cs.id);
                    const isEditingSec = editSecId === cs.id;
                    return (
                      <tr key={cs.id}>
                        <td className="mono">
                          {isEditingSec ? (
                            <select value={editSecDraft.college_code_id} onChange={(e) => setEditSecDraft((p) => ({ ...p, college_code_id: e.target.value }))} style={{ padding: '4px 6px', fontSize: 12 }}>
                              <option value="">Shared</option>
                              {collegeCodes.map((cc) => <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}</option>)}
                            </select>
                          ) : (
                            cs.college_code_label ? <span className="badge badge-primary">{cs.college_code_label}</span> : <span style={{ color: 'var(--text-muted)' }}>Shared</span>
                          )}
                        </td>
                        <td style={{ fontWeight: 600 }}>
                          {isEditingSec ? (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <input value={editSecDraft.name} onChange={(e) => setEditSecDraft((p) => ({ ...p, name: e.target.value }))} placeholder="Class name" style={{ width: 130, padding: '4px 6px' }} />
                              <input value={editSecDraft.section_code} onChange={(e) => setEditSecDraft((p) => ({ ...p, section_code: e.target.value }))} placeholder="Sec (e.g. 1A)" style={{ width: 82, padding: '4px 6px' }} />
                            </div>
                          ) : cs.label}
                        </td>
                        <td>
                          {linked.length === 0 ? (
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>No subjects assigned yet</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {linked.map((ss) => (
                                <span key={ss.id} className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  {ss.subject_code} — {ss.subject_name}
                                  <button
                                    type="button"
                                    aria-label={`Remove ${ss.subject_code}`}
                                    style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0, fontWeight: 700 }}
                                    onClick={async () => {
                                      if (demo) return;
                                      const { error } = await supabase.from('class_section_subjects').delete().eq('id', ss.id);
                                      if (error) setNotice(`Error: ${error.message}`);
                                      else await loadAllLive();
                                    }}
                                  >×</button>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {isEditingSec ? (
                              <>
                                <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveClassSection(cs.id)}><Check size={14} /> Save</button>
                                <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSecId(null)}><X size={14} /> Cancel</button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit Section" onClick={() => { setEditSecId(cs.id); setEditSecDraft({ college_code_id: cs.college_code_id || '', name: cs.name, section_code: cs.section_code }); }}><Pencil size={13} /> Edit</button>
                                <button type="button" className="btn btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} title="Remove Section" onClick={() => void handleDeleteClassSection(cs.id, cs.label)}><Trash2 size={13} /> Remove</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
            )}
          </div>

          {/* Step 6C: User-Friendly Class-by-Class Teacher Assignment Board */}
          {classSections.length > 0 && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 15 }}>Step C — Assign Teachers to Class Subjects (1-Click Board)</strong>
                  <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: 12.5 }}>
                    Pick a Class / Section once, then assign a Lecturer directly on each subject row.
                  </p>
                </div>
                <div style={{ minWidth: 260 }}>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>Select Class / Section</label>
                  <select value={facSectionId} onChange={(e) => { setFacSectionId(e.target.value); setFacSectionSubjectId(''); }}>
                    {classSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
                  </select>
                </div>
              </div>

              {facultyList.length === 0 ? (
                <div className="badge badge-warn" style={{ padding: '8px 12px' }}>
                  No approved Faculty or HOD accounts found yet. Approve a staff member in User Approvals first.
                </div>
              ) : (() => {
                const sec = classSections.find((c) => c.id === facSectionId);
                const pinned = sectionSubjects.filter((ss) => ss.class_section_id === facSectionId);
                const subjectRows = pinned.length > 0
                  ? pinned.map((ss) => ({ id: ss.subject_id, code: ss.subject_code, name: ss.subject_name, sem: ss.semester_number }))
                  : (sec
                      ? subjects.filter((s) => (!sec.program_id || !s.program_id || s.program_id === sec.program_id) && (!sec.semester_number || (s.semester_number ?? 1) === sec.semester_number))
                      : subjects
                    ).map((s) => ({ id: s.id, code: s.code, name: s.name, sem: s.semester_number ?? 1 }));

                if (subjectRows.length === 0) {
                  return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No subjects mapped to this class yet. Add subjects in Step B above or Step 4 (Subjects).</div>;
                }
                return (
                  <div className="erp-table-wrap"><table className="erp-table">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Current Teacher(s)</th>
                        <th>Assign Teacher</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjectRows.map((sub) => {
                        const existingMaps = mappings.filter((m) => m.class_section_id === facSectionId && m.subject_id === sub.id);
                        const rowKey = `${facSectionId}:${sub.id}`;
                        const chosenFac = quickFacDraft[rowKey] || selectedFacultyId || facultyList[0]?.id || '';
                        return (
                          <tr key={sub.id}>
                            <td>
                              <span className="badge badge-primary mono" style={{ marginRight: 6 }}>{sub.code}</span>
                              <strong>{sub.name}</strong>
                            </td>
                            <td>
                              {existingMaps.length === 0 ? (
                                <span className="badge badge-warn">Unassigned</span>
                              ) : (
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {existingMaps.map((em) => (
                                    <span key={em.id} className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                      {em.faculty}
                                      <button
                                        type="button"
                                        title="Remove assignment"
                                        onClick={() => handleDeleteMapping(em.id)}
                                        style={{ border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                                      >×</button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td style={{ minWidth: 210 }}>
                              <select
                                value={chosenFac}
                                onChange={(e) => setQuickFacDraft((prev) => ({ ...prev, [rowKey]: e.target.value }))}
                                style={{ padding: '5px 8px', fontSize: 13 }}
                              >
                                {facultyList.map((f) => (
                                  <option key={f.id} value={f.id}>{f.full_name} ({f.role.toUpperCase()})</option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '5px 12px', fontSize: 12.5, whiteSpace: 'nowrap' }}
                                onClick={() => handleQuickAssignSubjectFaculty(facSectionId, sub.id, chosenFac)}
                              >
                                <Plus size={14} /> {existingMaps.length > 0 ? 'Add / Co-Teach' : 'Assign'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table></div>
                );
              })()}
            </div>
          )}

          {/* Collapsible Advanced Form: Create New Section & Assign Together */}
          <details className="card" style={{ padding: '12px 16px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13.5, color: 'var(--text-muted)' }}>
              Advanced: Create a New Section &amp; Assign Subject Together
            </summary>
            <form onSubmit={handleAssignFaculty} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 12, alignItems: 'end', marginTop: 14 }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Programme *</label>
                <select value={selectedProgramId} onChange={(e) => { setSelectedProgramId(e.target.value); setSelectedSubjectId(''); }} required>
                  <option value="">Select programme</option>
                  {programs.filter((p) => p.is_active).map((p) => { const d = departments.find((x) => x.id === p.department_id); return <option key={p.id} value={p.id}>{d?.code || 'DEPT'} — {p.code} · {p.name}</option>; })}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Semester</label>
                <select value={mapSemesterId} onChange={(e) => setMapSemesterId(e.target.value)} required>
                  {semesters.length === 0 ? <option value="">Create semester first</option> : semesters.map((sem) => <option key={sem.id} value={sem.id}>{sem.label}{sem.is_active ? ' (Active)' : ''}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Faculty</label>
                <select value={selectedFacultyId} onChange={(e) => setSelectedFacultyId(e.target.value)} required>
                  {facultyList.length === 0 ? <option value="">No approved faculty</option> : facultyList.map((f) => <option key={f.id} value={f.id}>{f.full_name} ({f.role.toUpperCase()})</option>)}
                </select>
              </div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Study Year / Class Label</label><input value={clsName} onChange={(e) => setClsName(e.target.value)} placeholder="e.g. Year 1" required /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Section</label><input value={clsSection} onChange={(e) => setClsSection(e.target.value)} placeholder="A1" required /></div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Subject (Filtered by Sem)</label>
                <select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(e.target.value)} required>
                  {(() => {
                    const chosenSemNum = semesters.find((x) => x.id === mapSemesterId)?.number;
                    const selectedProgram = programs.find((p) => p.id === selectedProgramId);
                    const scopedSubjects = selectedProgram ? subjects.filter((s) => s.department_id === selectedProgram.department_id && (s.program_id === selectedProgram.id || s.program_id == null)) : [];
                    const list = chosenSemNum ? scopedSubjects.filter((s) => (s.semester_number ?? 1) === chosenSemNum) : scopedSubjects;
                    return list.length === 0
                      ? <option value="">{!selectedProgram ? 'Select a programme first' : chosenSemNum ? `No subjects in this department for Semester ${chosenSemNum}` : 'Create a subject in this department first'}</option>
                      : list.map((s) => {
                          const dCode = departments.find((d) => d.id === s.department_id)?.code || '';
                          return <option key={s.id} value={s.id}>[{dCode} S{s.semester_number ?? 1}] {s.code} — {s.name}{s.program_id == null ? ' · Shared legacy subject' : ''}</option>;
                        });
                  })()}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={facultyList.length === 0 || programs.filter((p) => p.is_active).length === 0 || subjects.length === 0}><Plus size={15} /> Assign Class</button>
            </form>
          </details>

          {/* Searchable & Filterable All Assignments Overview */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong>All Faculty–Class Assignments ({mappings.length})</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select value={mappingFilterSec} onChange={(e) => setMappingFilterSec(e.target.value)} style={{ width: 'auto', minWidth: 200, padding: '5px 8px', fontSize: 12.5 }}>
                  <option value="all">All Classes / Sections</option>
                  {classSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
                </select>
                <input
                  value={mappingSearch}
                  onChange={(e) => setMappingSearch(e.target.value)}
                  placeholder="Search faculty or subject..."
                  style={{ width: 200, padding: '5px 10px', fontSize: 12.5 }}
                />
              </div>
            </div>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Assigned Faculty</th><th>Class &amp; Section</th><th>Subject</th><th>Action</th></tr></thead>
              <tbody>
                {(() => {
                  const q = mappingSearch.trim().toLowerCase();
                  const filteredMaps = mappings.filter((m) =>
                    (mappingFilterSec === 'all' || m.class_section_id === mappingFilterSec) &&
                    (!q || m.faculty.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q) || m.cls.toLowerCase().includes(q))
                  );
                  if (filteredMaps.length === 0) {
                    return <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No matching faculty assignments found.</td></tr>;
                  }
                  return filteredMaps.map((m) => (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 600 }}>{m.faculty}</td>
                      <td>{m.cls}</td>
                      <td>{m.subject}</td>
                      <td><button type="button" className="btn btn-danger" style={{ padding: '4px 9px' }} onClick={() => handleDeleteMapping(m.id)}><Trash2 size={14} /></button></td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table></div>
          </div>
            </div>
          </details>
        </div>
      )}

      {tab === 'timetable' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 1. Daily Periods Configuration with 1-Click 6/7-Period Presets */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <h2 style={{ fontSize: 15.5, margin: 0 }}>1. Configure Daily Periods &amp; Timings</h2>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Set up your 6 or 7 daily class periods once, or click a quick preset and adjust timings.</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleLoadPeriodPreset(6)}>
                  ⚡ Load 6 Periods
                </button>
                <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleLoadPeriodPreset(7)}>
                  ⚡ Load 7 Periods
                </button>
              </div>
            </div>
            <form onSubmit={handleAddPeriod} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end', marginBottom: 12 }}>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Period Name</label><input value={newPeriodLabel} onChange={(e) => setNewPeriodLabel(e.target.value)} placeholder="e.g. Period 1" required /></div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>Start Time</label><input type="time" value={newPeriodStart} onChange={(e) => setNewPeriodStart(e.target.value)} required /></div>
              <div><label style={{ fontSize: 12, fontWeight: 600 }}>End Time</label><input type="time" value={newPeriodEnd} onChange={(e) => setNewPeriodEnd(e.target.value)} required /></div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
                  <Plus size={15} /> {editingPeriodIdx !== null ? 'Update Period' : 'Add Period'}
                </button>
                {editingPeriodIdx !== null && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setEditingPeriodIdx(null);
                      setNewPeriodLabel('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {periods.map((p, idx) => (
                <span
                  key={`${p.id}-${idx}`}
                  className="badge badge-primary"
                  style={{
                    padding: '4px 10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    outline: editingPeriodIdx === idx ? '2px solid var(--primary)' : 'none',
                  }}
                >
                  <button
                    type="button"
                    title="Click to edit this period's name or timings"
                    onClick={() => {
                      setEditingPeriodIdx(idx);
                      setNewPeriodLabel(p.label);
                      setNewPeriodStart(p.start);
                      setNewPeriodEnd(p.end);
                    }}
                    style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}
                  >
                    {p.label} ({p.start}–{p.end})
                  </button>
                  <button type="button" onClick={() => handleRemovePeriod(idx)} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', marginLeft: 4 }} aria-label={`Remove ${p.label}`}>×</button>
                </span>
              ))}
            </div>
          </div>

          {/* 2. Recurring 1-Week Timetable Builder Header (Class/Teacher Picker + Copy + Print + Mode Toggle) */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <strong style={{ fontSize: 15 }}>2. Weekly Timetable Builder (Repeats Every Week)</strong>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Click any empty cell in the Mon–Sat grid to assign a lecture. Faculty, Class Section, and Room double-booking are blocked automatically.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {ttViewMode === 'teacher' ? (
                  <select
                    value={ttFilterFacultyId}
                    onChange={(e) => setTtFilterFacultyId(e.target.value)}
                    style={{ width: 'auto', minWidth: 230, padding: '6px 10px', fontSize: 13 }}
                  >
                    {facultyList.length === 0 ? (
                      <option value="">No approved faculty</option>
                    ) : (
                      facultyList.map((f) => <option key={f.id} value={f.id}>{f.full_name} ({f.role.toUpperCase()})</option>)
                    )}
                  </select>
                ) : (
                  <select
                    value={ttFilterSecId}
                    onChange={(e) => {
                      const nextSec = e.target.value;
                      setTtFilterSecId(nextSec);
                      setTtQuickCell(null);
                      const firstMap = mappings.find((m) => m.class_section_id === nextSec);
                      if (firstMap) setTtMappingId(firstMap.id);
                    }}
                    style={{ width: 'auto', minWidth: 240, padding: '6px 10px', fontSize: 13 }}
                  >
                    {classSections.length === 0 ? (
                      <option value="">Create a Class / Section in Step 6 first</option>
                    ) : (
                      classSections.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)
                    )}
                  </select>
                )}
                <button type="button" className={`btn ${ttViewMode === 'grid' ? 'btn-primary' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setTtViewMode('grid')}>
                  Weekly Grid
                </button>
                <button type="button" className={`btn ${ttViewMode === 'teacher' ? 'btn-primary' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => { setTtViewMode('teacher'); setTtQuickCell(null); setTtShowCopyBar(false); }}>
                  Teacher&apos;s Week
                </button>
                <button type="button" className={`btn ${ttViewMode === 'list' ? 'btn-primary' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => { setTtViewMode('list'); setTtShowCopyBar(false); }}>
                  All Slots List ({timetable.length})
                </button>
                {ttViewMode === 'grid' && classSections.length > 1 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '6px 10px', fontSize: 12.5 }}
                    onClick={() => {
                      const activeSec = ttFilterSecId || classSections[0]?.id || '';
                      const otherSec = classSections.find((cs) => cs.id !== activeSec);
                      if (otherSec && (!ttCopyTargetSecId || ttCopyTargetSecId === activeSec)) setTtCopyTargetSecId(otherSec.id);
                      setTtShowCopyBar((v) => !v);
                    }}
                  >
                    <Copy size={13} /> Copy to Section
                  </button>
                )}
                {ttViewMode !== 'list' && periods.length > 0 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '6px 10px', fontSize: 12.5 }}
                    onClick={() => {
                      if (ttViewMode === 'teacher') {
                        const activeFacId = ttFilterFacultyId || facultyList[0]?.id || '';
                        const facName = facultyList.find((f) => f.id === activeFacId)?.full_name || 'Faculty';
                        handlePrintTimetable('teacher', facName, timetable.filter((sl) => sl.faculty_id === activeFacId));
                      } else {
                        const activeSecId = ttFilterSecId || classSections[0]?.id || '';
                        const secLabel = classSections.find((cs) => cs.id === activeSecId)?.label || 'Class Section';
                        handlePrintTimetable('class', secLabel, timetable.filter((sl) => !activeSecId || sl.class_section_id === activeSecId));
                      }
                    }}
                  >
                    <Printer size={13} /> Print
                  </button>
                )}
              </div>
            </div>

            {ttViewMode === 'grid' && periods.length > 0 && classSections.length > 0 && (
              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5 }}>
                  <strong>⚡ Auto-Assign Periods:</strong>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span>Per Subject/Week</span>
                    <select
                      value={ttAutoPerWeek}
                      onChange={(e) => setTtAutoPerWeek(Number(e.target.value))}
                      style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                    >
                      {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} periods</option>)}
                    </select>
                  </label>
                  <input
                    value={ttAutoRoom}
                    onChange={(e) => setTtAutoRoom(e.target.value)}
                    placeholder="Default Room (optional)"
                    style={{ width: 155, padding: '4px 8px', fontSize: 12 }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '5px 11px', fontSize: 12 }}
                    disabled={ttAutoBusy}
                    onClick={() => void handleAutoAssignTimetable('single')}
                  >
                    {ttAutoBusy ? 'Assigning…' : '⚡ Auto-Assign This Class'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '5px 11px', fontSize: 12 }}
                    disabled={ttAutoBusy}
                    onClick={() => void handleAutoAssignTimetable('all')}
                  >
                    {ttAutoBusy ? 'Assigning…' : `⚡ Auto-Assign All Classes (${classSections.length})`}
                  </button>
                </div>
              </div>
            )}

            {ttShowCopyBar && ttViewMode === 'grid' && (
              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>Copy this section&apos;s weekly schedule to:</span>
                <select
                  value={ttCopyTargetSecId}
                  onChange={(e) => setTtCopyTargetSecId(e.target.value)}
                  style={{ width: 'auto', minWidth: 230, padding: '5px 8px', fontSize: 12.5 }}
                >
                  {classSections
                    .filter((cs) => cs.id !== (ttFilterSecId || classSections[0]?.id))
                    .map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
                </select>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '5px 12px', fontSize: 12.5 }}
                  onClick={() => handleCopyTimetableToSection(ttFilterSecId || classSections[0]?.id || '', ttCopyTargetSecId)}
                >
                  Copy Matching Subjects
                </button>
                <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12.5 }} onClick={() => setTtShowCopyBar(false)}>
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Visual Weekly Grid (Mon–Sat × Period 1..N) */}
          {ttViewMode === 'grid' && (() => {
            const activeSecId = ttFilterSecId || classSections[0]?.id || '';
            const secMappings = mappings.filter((m) => !activeSecId || m.class_section_id === activeSecId);
            const secSlots = timetable.filter((sl) => !activeSecId || sl.class_section_id === activeSecId);

            return (
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                {ttQuickCell && (
                  <div style={{ padding: '12px 16px', background: 'var(--surface-alt)', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
                    <div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Selected Slot</div>
                      <span className="badge badge-primary">
                        {DAY_NAMES[ttQuickCell.dayNum]} · {periods[ttQuickCell.periodIdx]?.label} ({periods[ttQuickCell.periodIdx]?.start}–{periods[ttQuickCell.periodIdx]?.end})
                      </span>
                    </div>
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 3 }}>Subject &amp; Lecturer *</label>
                      <select value={ttMappingId} onChange={(e) => setTtMappingId(e.target.value)}>
                        {secMappings.length === 0 ? (
                          <option value="">No teachers assigned to this class yet (go to Step 6)</option>
                        ) : (
                          secMappings.map((m) => <option key={m.id} value={m.id}>{m.subject} — {m.faculty}</option>)
                        )}
                      </select>
                    </div>
                    <div style={{ width: 140 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 3 }}>Room / Lab</label>
                      <input value={ttRoom} onChange={(e) => setTtRoom(e.target.value)} placeholder="e.g. Room 204" />
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={secMappings.length === 0 || !ttMappingId}
                      onClick={() => handleQuickSaveGridSlot(ttQuickCell.dayNum, ttQuickCell.periodIdx, ttMappingId, ttRoom, ttQuickCell.editSlotId)}
                    >
                      <Check size={14} /> {ttQuickCell.editSlotId ? 'Update Slot' : 'Save Slot'}
                    </button>
                    <button type="button" className="btn" onClick={() => setTtQuickCell(null)}>Cancel</button>
                  </div>
                )}

                {periods.length === 0 ? (
                  <div style={{ padding: 20, color: 'var(--text-muted)' }}>
                    Click <strong>⚡ Load 6 Periods</strong> or <strong>⚡ Load 7 Periods</strong> above (or add custom periods) to display the weekly timetable grid.
                  </div>
                ) : (
                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th style={{ minWidth: 105 }}>Day</th>
                          {periods.map((p, idx) => (
                            <th key={`${p.id}-${idx}`} style={{ minWidth: 155 }}>
                              <div>{p.label}</div>
                              <div className="mono" style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>{p.start}–{p.end}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5, 6].map((dayNum) => (
                          <tr key={dayNum}>
                            <td style={{ fontWeight: 700 }}>{DAY_NAMES[dayNum]}</td>
                            {periods.map((p, pIdx) => {
                              const cellSlot = secSlots.find(
                                (sl) => sl.dayNum === dayNum && (sl.startTime === p.start || sl.period.startsWith(p.start))
                              );
                              const isPicked = ttQuickCell?.dayNum === dayNum && ttQuickCell?.periodIdx === pIdx;
                              return (
                                <td key={`${dayNum}-${pIdx}`} style={{ verticalAlign: 'top', padding: 6 }}>
                                  {cellSlot ? (
                                    <div style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', borderLeft: `3px solid ${['#3b82f6', '#8b5cf6', '#14b8a6', '#f59e0b', '#ec4899', '#10b981'][Math.abs((cellSlot.subject || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 6]}`, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 4 }}>
                                        <strong style={{ fontSize: 12, lineHeight: 1.3 }}>{cellSlot.subject}</strong>
                                        <div style={{ display: 'inline-flex', gap: 3, flexShrink: 0 }}>
                                          <button
                                            type="button"
                                            title="Edit slot lecturer or room"
                                            onClick={() => {
                                              setTtQuickCell({ dayNum, periodIdx: pIdx, editSlotId: cellSlot.id });
                                              const curMap = secMappings.find((m) => m.subject_id === cellSlot.subject_id && m.faculty_id === cellSlot.faculty_id) || secMappings[0];
                                              if (curMap) setTtMappingId(curMap.id);
                                              setTtRoom(cellSlot.room === 'TBA' ? '' : cellSlot.room);
                                            }}
                                            style={{ border: 0, background: 'transparent', color: 'var(--primary)', cursor: 'pointer', padding: '0 2px' }}
                                          ><Pencil size={12} /></button>
                                          <button
                                            type="button"
                                            title="Remove slot"
                                            onClick={() => handleDeleteSlot(cellSlot.id)}
                                            style={{ border: 0, background: 'transparent', color: 'var(--danger)', cursor: 'pointer', padding: '0 2px', fontWeight: 700, fontSize: 13 }}
                                          >×</button>
                                        </div>
                                      </div>
                                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{cellSlot.faculty}</div>
                                      <div><span className="badge" style={{ fontSize: 10.5 }}>{cellSlot.room}</span></div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className={`btn ${isPicked ? 'btn-primary' : ''}`}
                                      style={{ width: '100%', padding: '10px 6px', fontSize: 12, opacity: isPicked ? 1 : 0.72, borderStyle: 'dashed' }}
                                      onClick={() => {
                                        setTtQuickCell({ dayNum, periodIdx: pIdx });
                                        if (secMappings.length > 0 && !secMappings.some((m) => m.id === ttMappingId)) {
                                          setTtMappingId(secMappings[0].id);
                                        }
                                      }}
                                    >
                                      + Assign
                                    </button>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Teacher's Week Grid (Mon–Sat × Period 1..N across all classes) */}
          {ttViewMode === 'teacher' && (() => {
            const activeFacId = ttFilterFacultyId || facultyList[0]?.id || '';
            const activeFac = facultyList.find((f) => f.id === activeFacId);
            const facSlots = timetable.filter((sl) => sl.faculty_id === activeFacId);
            return (
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong>{activeFac ? `${activeFac.full_name} — Weekly Teaching Schedule` : "Teacher's Weekly Schedule"}</strong>
                  <span className="badge badge-primary">{facSlots.length} period(s) / week</span>
                </div>
                {periods.length === 0 ? (
                  <div style={{ padding: 20, color: 'var(--text-muted)' }}>
                    Configure daily periods above to view the Teacher&apos;s Week grid.
                  </div>
                ) : (
                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th style={{ minWidth: 105 }}>Day</th>
                          {periods.map((p, idx) => (
                            <th key={`t-${p.id}-${idx}`} style={{ minWidth: 155 }}>
                              <div>{p.label}</div>
                              <div className="mono" style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>{p.start}–{p.end}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5, 6].map((dayNum) => (
                          <tr key={`t-day-${dayNum}`}>
                            <td style={{ fontWeight: 700 }}>{DAY_NAMES[dayNum]}</td>
                            {periods.map((p, pIdx) => {
                              const cellSlot = facSlots.find(
                                (sl) => sl.dayNum === dayNum && (sl.startTime === p.start || sl.period.startsWith(p.start))
                              );
                              return (
                                <td key={`t-${dayNum}-${pIdx}`} style={{ verticalAlign: 'top', padding: 6 }}>
                                  {cellSlot ? (
                                    <div style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 4 }}>
                                        <strong style={{ fontSize: 12, lineHeight: 1.3 }}>{cellSlot.subject}</strong>
                                        <button
                                          type="button"
                                          title="Remove slot"
                                          onClick={() => handleDeleteSlot(cellSlot.id)}
                                          style={{ border: 0, background: 'transparent', color: 'var(--danger)', cursor: 'pointer', padding: '0 2px', fontWeight: 700, fontSize: 13 }}
                                        >×</button>
                                      </div>
                                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{cellSlot.cls}</div>
                                      <div><span className="badge" style={{ fontSize: 10.5 }}>{cellSlot.room}</span></div>
                                    </div>
                                  ) : (
                                    <div style={{ padding: '10px 6px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', opacity: 0.55 }}>Free</div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {/* All Slots List View + Classic Add Form */}
          {ttViewMode === 'list' && (
            <>
              <form onSubmit={handleAddSlot} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>Day (Mon–Sat)</label>
                  <select value={ttDay} onChange={(e) => setTtDay(e.target.value)}>
                    {Object.entries(DAY_NAMES).map(([num, name]) => <option key={num} value={num}>{name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>Period / Time</label>
                  <select value={ttPeriodIdx} onChange={(e) => setTtPeriodIdx(Number(e.target.value))}>
                    {periods.length === 0 ? <option value="">Configure a period above first</option> : periods.map((p, idx) => <option key={`${p.id}-${idx}`} value={idx}>{p.label} ({p.start} – {p.end})</option>)}
                  </select>
                </div>
                <div style={{ gridColumn: 'span 2', minWidth: 260 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>Faculty · Class · Subject</label>
                  <select value={ttMappingId} onChange={(e) => setTtMappingId(e.target.value)} required>
                    {mappings.length === 0 ? <option value="">Assign Faculty in Step 6 first</option> : mappings.map((m) => <option key={m.id} value={m.id}>{m.faculty} · {m.cls} · {m.subject}</option>)}
                  </select>
                </div>
                <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Room</label><input value={ttRoom} onChange={(e) => setTtRoom(e.target.value)} placeholder="Optional room" /></div>
                <button type="submit" className="btn btn-primary" disabled={mappings.length === 0 || periods.length === 0}><Plus size={15} /> Add Slot</button>
              </form>

              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="erp-table-wrap"><table className="erp-table">
                  <thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Faculty</th><th>Room</th><th>Action</th></tr></thead>
                  <tbody>
                    {timetable.length === 0 ? (
                      <tr><td colSpan={7} style={{ color: 'var(--text-muted)' }}>No timetable slots created yet.</td></tr>
                    ) : (
                      timetable.map((t) => {
                        const isEditingSlot = editSlotId === t.id;
                        return (
                        <tr key={t.id}>
                          <td style={{ fontWeight: 600 }}>{t.day}</td>
                          <td className="mono">{t.period}</td>
                          <td>{t.cls}</td>
                          <td>
                            {t.subject}
                            {t.semMismatch && (
                              <span className="badge badge-warn" style={{ marginLeft: 6, fontSize: 10.5 }}>⚠ Sem mismatch</span>
                            )}
                          </td>
                          <td>{t.faculty}</td>
                          <td>
                            {isEditingSlot ? (
                              <input value={editSlotDraft.room} onChange={(e) => setEditSlotDraft({ room: e.target.value })} placeholder="Room" style={{ width: 96, padding: '4px 6px' }} />
                            ) : <span className="badge">{t.room}</span>}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {isEditingSlot ? (
                                <>
                                  <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveTimetableSlot(t.id)}><Check size={14} /> Save</button>
                                  <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSlotId(null)}><X size={14} /> Cancel</button>
                                </>
                              ) : (
                                <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} title="Edit Room" onClick={() => { setEditSlotId(t.id); setEditSlotDraft({ room: t.room === '—' ? '' : t.room }); }}><Pencil size={13} /> Edit</button>
                              )}
                              <button type="button" className="btn btn-danger" style={{ padding: '4px 9px' }} onClick={() => handleDeleteSlot(t.id)}><Trash2 size={14} /></button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table></div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'semesters' && (() => {
        const activeBatchesList = batches.filter((b) => b.status === 'active');
        const visibleBatches = semFilterBatchId === 'all'
          ? activeBatchesList
          : activeBatchesList.filter((b) => b.id === semFilterBatchId);
        const matchedSemIds = new Set<string>();
        const batchGroups = visibleBatches.map((b) => {
          const bSems = getSemestersForBatch(b);
          bSems.forEach((sm) => matchedSemIds.add(sm.id));
          return { batch: b, sems: bSems };
        });
        // Also mark semesters belonging to non-filtered active batches so they aren't mislabeled as unlinked
        activeBatchesList.forEach((b) => getSemestersForBatch(b).forEach((sm) => matchedSemIds.add(sm.id)));
        const unlinkedSemesters = semesters.filter((sm) => !matchedSemIds.has(sm.id));
        const selectedBatchObj = batches.find((b) => b.id === newSemBatchId) || null;

        return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleCreateSemester} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 12, alignItems: 'end' }}>
            {activeBatchesList.length > 0 && (
              <div style={{ minWidth: 0, gridColumn: 'span 2' }}>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Batch (Auto-fills Year &amp; Dates)</label>
                <select value={newSemBatchId} onChange={(e) => handleSelectSemBatch(e.target.value)}>
                  <option value="">Custom / Manual Academic Year...</option>
                  {activeBatchesList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.college_code_label ? `[${b.college_code_label}] ` : ''}{b.program_code} · {b.label} ({b.start_year}–{b.end_year})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div style={{ minWidth: 0 }}><label style={{ fontSize: 12.5, fontWeight: 600 }}>Academic Year / Batch Label *</label><input value={newSemYear} onChange={(e) => setNewSemYear(e.target.value)} placeholder="e.g. 2025-2027" required /></div>
            <div style={{ minWidth: 0 }}><label style={{ fontSize: 12.5, fontWeight: 600 }}>Start Date (new year)</label><input type="date" value={newSemYearStart} onChange={(e) => setNewSemYearStart(e.target.value)} /></div>
            <div style={{ minWidth: 0 }}><label style={{ fontSize: 12.5, fontWeight: 600 }}>End Date (new year)</label><input type="date" value={newSemYearEnd} onChange={(e) => setNewSemYearEnd(e.target.value)} /></div>
            <div style={{ minWidth: 0 }}><label style={{ fontSize: 12.5, fontWeight: 600 }}>Semester Number *</label><input type="number" min={1} max={12} value={newSemNum} onChange={(e) => { const n = Number(e.target.value); setNewSemNum(n); if (selectedBatchObj) setNewSemLabel(`Semester ${n} (${selectedBatchObj.label})`); }} required /></div>
            <div style={{ minWidth: 0 }}><label style={{ fontSize: 12.5, fontWeight: 600 }}>Semester Label *</label><input value={newSemLabel} onChange={(e) => setNewSemLabel(e.target.value)} placeholder="Semester 1 (2025-2027)" required /></div>
            <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap', justifyContent: 'center' }}><Plus size={15} /> Create Semester</button>
            <button
              type="button"
              className="btn"
              disabled={quickSemBusy}
              onClick={() => void (selectedBatchObj ? handleSetupSemestersForBatch(selectedBatchObj) : handleQuickCreateFourSemesters())}
              style={{ whiteSpace: 'nowrap', justifyContent: 'center' }}
            >
              {quickSemBusy ? 'Creating…' : selectedBatchObj ? `⚡ Setup Sem 1–${selectedBatchObj.total_semesters} (${selectedBatchObj.label})` : '⚡ Quick Create Sem 1–4'}
            </button>
            <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              Pick a <strong>Batch</strong> above to auto-fill its term dates and create all 4 semesters in one click, or manage individual semesters below. Start and end dates are required only when the academic year label does not already exist.
            </p>
          </form>

          {/* Batch-Integrated View Switcher & Filter */}
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: '12px 16px' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn ${semViewMode === 'by_batch' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => setSemViewMode('by_batch')}
              >
                Grouped by Batch ({activeBatchesList.length})
              </button>
              <button
                type="button"
                className={`btn ${semViewMode === 'table' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => setSemViewMode('table')}
              >
                All Semesters Table ({semesters.length})
              </button>
              {semViewMode === 'by_batch' && activeBatchesList.length > 0 && (
                <select
                  value={semFilterBatchId}
                  onChange={(e) => setSemFilterBatchId(e.target.value)}
                  style={{ width: 'auto', minWidth: 210, padding: '6px 10px', fontSize: 12.5 }}
                >
                  <option value="all">All Active Batches ({activeBatchesList.length})</option>
                  {activeBatchesList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.college_code_label ? `[${b.college_code_label}] ` : ''}{b.program_code} · {b.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button type="button" className="btn" style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setTab('batches')}>
              + Manage Batches (2b)
            </button>
          </div>

          {semViewMode === 'by_batch' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {batchGroups.length === 0 ? (
                <div className="card" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  No active batches created yet. Create a batch in <strong>2b. Batches &amp; Promotion</strong> (with auto-create Semesters checked), or switch to <strong>All Semesters Table</strong>.
                </div>
              ) : (
                batchGroups.map(({ batch, sems }) => (
                  <div key={batch.id} className="card" style={{ padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {batch.college_code_label && (
                          <span className="badge badge-primary" style={{ fontSize: 11 }}>{batch.college_code_label}</span>
                        )}
                        <strong style={{ fontSize: 15 }}>
                          {batch.program_code} · {batch.label}
                        </strong>
                        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          ({batch.start_year}–{batch.end_year} · {sems.length}/{batch.total_semesters} semesters)
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {sems.length < batch.total_semesters && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            disabled={quickSemBusy}
                            onClick={() => void handleSetupSemestersForBatch(batch)}
                          >
                            {quickSemBusy ? 'Creating…' : `⚡ Setup Sem 1–${batch.total_semesters}`}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => setTab('sections')}
                        >
                          Sections →
                        </button>
                      </div>
                    </div>

                    {sems.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '8px 0' }}>
                        No semesters linked to <strong>{batch.label}</strong> yet. Click <strong>⚡ Setup Sem 1–{batch.total_semesters}</strong> above to generate them automatically.
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                        {sems.map((s) => {
                          const isEditingSem = editSemId === s.id;
                          const linkedSecs = classSections.filter(
                            (cs) => cs.semester_id === s.id && (cs.batch_id === batch.id || (!cs.batch_id && cs.program_id === batch.program_id))
                          );
                          return (
                            <div
                              key={s.id}
                              style={{
                                border: '1px solid var(--border)',
                                borderRadius: 10,
                                padding: 12,
                                background: 'var(--surface-2, rgba(148,163,184,0.06))',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                                {isEditingSem ? (
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: '100%' }}>
                                    <input type="number" min={1} max={12} value={editSemDraft.number} onChange={(e) => setEditSemDraft((p) => ({ ...p, number: Number(e.target.value) }))} style={{ width: 58, padding: '3px 6px' }} title="Semester Number" />
                                    <input value={editSemDraft.label} onChange={(e) => setEditSemDraft((p) => ({ ...p, label: e.target.value }))} style={{ flex: 1, minWidth: 120, padding: '3px 6px' }} title="Semester Label" />
                                  </div>
                                ) : (
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{s.label}</div>
                                    {s.academic_year_label && (
                                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Term: {s.academic_year_label}</div>
                                    )}
                                  </div>
                                )}
                                <span className={`badge ${s.is_active ? 'badge-success' : ''}`} style={{ fontSize: 11, flexShrink: 0 }}>
                                  {s.is_active ? 'Active' : 'Archived'}
                                </span>
                              </div>

                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>
                                <span>Sections:</span>
                                {linkedSecs.length === 0 ? (
                                  <span>None yet</span>
                                ) : (
                                  linkedSecs.map((cs) => (
                                    <span key={cs.id} className="badge" style={{ fontSize: 10.5 }}>
                                      {cs.name} ({cs.section_code})
                                    </span>
                                  ))
                                )}
                              </div>

                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                                {isEditingSem ? (
                                  <>
                                    <button type="button" className="btn btn-primary" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => handleSaveSemester(s.id)}><Check size={13} /> Save</button>
                                    <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => setEditSemId(null)}><X size={13} /> Cancel</button>
                                  </>
                                ) : (
                                  <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => { setEditSemId(s.id); setEditSemDraft({ number: s.number, label: s.label }); }}><Pencil size={12} /> Edit</button>
                                )}
                                <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => handleToggleSemester(s.id, s.is_active)}>
                                  {s.is_active ? 'Archive' : 'Activate'}
                                </button>
                                <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5, color: 'var(--danger, #dc2626)', borderColor: 'rgba(220,38,38,0.35)' }} onClick={() => handleDeleteSemester(s.id, s.label)}>
                                  <Trash2 size={12} /> Delete
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}

              {unlinkedSemesters.length > 0 && semFilterBatchId === 'all' && (
                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>General / Unlinked Semesters ({unlinkedSemesters.length})</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Created without a matching batch label</span>
                  </div>
                  <div className="erp-table-wrap"><table className="erp-table">
                    <thead><tr><th>Academic Term</th><th>Year</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {unlinkedSemesters.map((s) => {
                        const isEditingSem = editSemId === s.id;
                        return (
                          <tr key={s.id}>
                            <td style={{ fontWeight: 600 }}>
                              {isEditingSem ? (
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                  <input type="number" min={1} max={12} value={editSemDraft.number} onChange={(e) => setEditSemDraft((p) => ({ ...p, number: Number(e.target.value) }))} style={{ width: 68, padding: '4px 6px' }} title="Semester Number" />
                                  <input value={editSemDraft.label} onChange={(e) => setEditSemDraft((p) => ({ ...p, label: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} title="Semester Label" />
                                </div>
                              ) : s.label}
                            </td>
                            <td>{s.academic_year_label || '—'}</td>
                            <td><span className={`badge ${s.is_active ? 'badge-success' : ''}`}>{s.is_active ? 'Active' : 'Archived (Read-Only)'}</span></td>
                            <td>
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                {isEditingSem ? (
                                  <>
                                    <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveSemester(s.id)}><Check size={14} /> Save</button>
                                    <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSemId(null)}><X size={14} /> Cancel</button>
                                  </>
                                ) : (
                                  <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => { setEditSemId(s.id); setEditSemDraft({ number: s.number, label: s.label }); }}><Pencil size={13} /> Edit</button>
                                )}
                                <button type="button" className="btn" onClick={() => handleToggleSemester(s.id, s.is_active)}>{s.is_active ? 'Archive Semester' : 'Activate'}</button>
                                <button type="button" className="btn" style={{ color: 'var(--danger, #dc2626)', borderColor: 'rgba(220,38,38,0.35)' }} onClick={() => handleDeleteSemester(s.id, s.label)}><Trash2 size={14} /> Delete</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table></div>
                </div>
              )}
            </div>
          )}

          {semViewMode === 'table' && (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Academic Term</th><th>Batch / Year</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {semesters.length === 0 ? (
                  <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>No semesters created yet.</td></tr>
                ) : (
                  semesters.map((s) => {
                    const isEditingSem = editSemId === s.id;
                    return (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>
                        {isEditingSem ? (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <input type="number" min={1} max={12} value={editSemDraft.number} onChange={(e) => setEditSemDraft((p) => ({ ...p, number: Number(e.target.value) }))} style={{ width: 68, padding: '4px 6px' }} title="Semester Number" />
                            <input value={editSemDraft.label} onChange={(e) => setEditSemDraft((p) => ({ ...p, label: e.target.value }))} style={{ minWidth: 180, padding: '4px 6px' }} title="Semester Label" />
                          </div>
                        ) : s.label}
                      </td>
                      <td>{s.academic_year_label || '—'}</td>
                      <td><span className={`badge ${s.is_active ? 'badge-success' : ''}`}>{s.is_active ? 'Active' : 'Archived (Read-Only)'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {isEditingSem ? (
                            <>
                              <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => handleSaveSemester(s.id)}><Check size={14} /> Save</button>
                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditSemId(null)}><X size={14} /> Cancel</button>
                            </>
                          ) : (
                            <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => { setEditSemId(s.id); setEditSemDraft({ number: s.number, label: s.label }); }}><Pencil size={13} /> Edit</button>
                          )}
                          <button type="button" className="btn" onClick={() => handleToggleSemester(s.id, s.is_active)}>{s.is_active ? 'Archive Semester' : 'Activate'}</button>
                          <button type="button" className="btn" style={{ color: 'var(--danger, #dc2626)', borderColor: 'rgba(220,38,38,0.35)' }} onClick={() => handleDeleteSemester(s.id, s.label)}><Trash2 size={14} /> Delete</button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table></div>
          </div>
          )}
          {!demo && (
            <div className="card">
              <h2 style={{ fontSize: 15.5, margin: '0 0 8px' }}>Promote students to the next semester</h2>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
                Move eligible active students into a higher-semester section. Previous enrollments and academic history remain saved.
              </p>
              {promoSections.length >= 2 ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr auto', gap: 12, alignItems: 'end' }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Current section</label>
                    <select value={promoSourceSec} onChange={(e) => setPromoSourceSec(e.target.value)}>
                      {promoSections.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Move students to</label>
                    <select value={promoTargetSec} onChange={(e) => setPromoTargetSec(e.target.value)}>
                      {promoSections.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      if (!promoSourceSec || !promoTargetSec || promoSourceSec === promoTargetSec) {
                        setNotice('Select two different class sections to promote.');
                        return;
                      }
                      const source = classSections.find((section) => section.id === promoSourceSec);
                      const target = classSections.find((section) => section.id === promoTargetSec);
                      if (!source || !target) {
                        setNotice('The selected source or target section is no longer available. Refresh Academic Setup and try again.');
                        return;
                      }
                      if (source.program_id !== target.program_id) {
                        setNotice('Promotion must stay within the same programme. Use the student transfer workflow for programme changes.');
                        return;
                      }
                      if (source.semester_number == null || target.semester_number == null || target.semester_number <= source.semester_number) {
                        setNotice('Choose a target section in a higher semester.');
                        return;
                      }
                      if (!window.confirm('Promote eligible active students to the higher-semester section? Previous enrolments and academic history will be preserved. Discontinued and passed-out students will be skipped.')) return;
                      const { data: promoRes, error: promoErr } = await supabase.rpc('admin_promote_section_students', {
                        p_from_section_id: promoSourceSec,
                        p_to_section_id: promoTargetSec,
                        p_detained_student_ids: [],
                      });
                      if (promoErr) {
                        setNotice(`Promotion failed: ${promoErr.message}`);
                      } else {
                        const result = promoRes as any;
                        const cnt = Number(result?.promoted_count || 0);
                        const detained = Number(result?.detained_count || 0);
                        const skipped = Number(result?.skipped_count || 0);
                        setNotice(`Promotion completed: ${cnt} promoted, ${detained} detained, ${skipped} skipped (discontinued/passed out).`);
                        await loadAllLive();
                      }
                    }}
                  >
                    Promote students
                  </button>
                </div>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '8px 0' }}>
                  Create at least two active class sections to enable cohort promotion.
                </div>
              )}
              <PromotionGovernancePanel mode="admin" sectionId={promoSourceSec || undefined} />
            </div>
          )}
        </div>
        );
      })()}

      {tab === 'reconciliation' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>Legacy Programme Mapping Review</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
              These records have no programme assigned. Review each one and map it only when you know its correct programme. Department-shared specializations and genuinely shared legacy subjects can remain unmapped. Existing exam cycles with tickets or results may be locked to protect history.
            </p>
          </div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Record</th><th>Department / Semester</th><th>Current Scope</th><th>Target Programme</th><th>Action</th></tr></thead>
              <tbody>
                {legacyMappings.length === 0 ? (
                  <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No legacy programme mappings need review.</td></tr>
                ) : legacyMappings.map((row) => (
                  <tr key={`${row.record_type}-${row.record_id}`}>
                    <td><strong>{row.record_name}</strong><div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{row.record_type}{row.record_code ? ` · ${row.record_code}` : ''}</div></td>
                    <td>{departments.find((d) => d.id === row.department_id)?.code || 'No department'}{row.semester_number ? ` · Sem ${row.semester_number}` : ''}</td>
                    <td style={{ maxWidth: 280, whiteSpace: 'normal', fontSize: 12, color: 'var(--text-muted)' }}>{row.scope_note}</td>
                    <td>
                      <select value={mappingProgramDrafts[row.record_id] || ''} onChange={(e) => setMappingProgramDrafts((prev) => ({ ...prev, [row.record_id]: e.target.value }))}>
                        <option value="">Keep current legacy/shared scope</option>
                        {programs.filter((program) => (!row.department_id || program.department_id === row.department_id) && (row.record_type === 'exam_cycle' || program.is_active)).map((program) => <option key={program.id} value={program.id}>{program.code} — {program.name}{program.is_active ? '' : ' (Inactive)'}</option>)}
                      </select>
                    </td>
                    <td><button type="button" className="btn btn-primary" disabled={!mappingProgramDrafts[row.record_id]} onClick={() => void handleMapLegacyRecord(row)}>Map</button></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        </div>
      )}
    </div>
  );
};

