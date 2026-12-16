import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Award, Building2, CheckCircle2, Eye, Palette, Plus, Printer, RefreshCw, Save, Search, Ticket, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { compressImageFileToDataUrl } from '../../lib/localPrefs';
import { fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { invalidateDbCache } from '../../lib/dbCache';
import { ToastMessage, ToastPopup } from '../../components/ToastPopup';
import {
  buildInternalPassFailPayload,
  canAssignPermanentHtn,
  canToggleRevaluation,
  InternalExamOutcome,
  resolveStudentHallTicketNo,
  validatePermanentHtn,
} from '../../lib/examPolicyUtils';
import { buildRegularSubjectsForStudent, getDynamicSemesterNumbers } from '../../lib/hallTicketUtils';
import {
  CollegeBranding,
  DEFAULT_HALL_TICKET_TEMPLATE,
  DrivePhotoImg,
  HallTicketPrintData,
  HallTicketSheet,
  HallTicketSubjectItem,
  HallTicketTemplateConfig,
} from '../../components/HallTicketSheet';
import { PromotionGovernancePanel } from '../../components/PromotionGovernancePanel';

interface ExamCycleRow {
  id: string;
  title: string;
  department_id?: string | null;
  program_id?: string | null;
  semester_number?: number | null;
  semester_label: string;
  exam_type: 'regular' | 'supplementary';
  exam_time?: string;
  max_marks: number;
  min_pass_marks: number;
  min_internal_pass?: number;
  min_external_pass?: number;
  instructions: string;
  results_published: boolean;
  results_external_url: string | null;
  subject_dates?: Record<string, string> | null;
}

interface StudentChecklistRow {
  student_id: string;
  full_name: string;
  father_name: string;
  mother_name: string;
  email: string;
  roll_no: string;
  permanent_htn: string;
  department_id: string | null;
  program_id: string | null;
  department: string;
  semester_number: number | null;
  specialization_id: string | null;
  specialization_ids: string[];
  specialization: string;
  class_name: string;
  section_code: string;
  class_section_id: string | null;
  photo_drive_url: string;
  bio_complete: boolean;
  attendance_pct: number | null;
  ticket_id?: string;
  hall_ticket_no: string;
  chk_biodata: boolean;
  chk_photo: boolean;
  chk_attendance: boolean;
  chk_fee: boolean;
  chk_subjects: boolean;
  is_approved: boolean;
  regular_subjects: HallTicketSubjectItem[];
  supplementary_subjects: HallTicketSubjectItem[];
}

export const ExamControllerPortal: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [tab, setTab] = useState<'checklist' | 'results' | 'cycles' | 'branding' | 'designer' | 'seating' | 'revaluation'>('checklist');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Exam Cycles
  const [cycles, setCycles] = useState<ExamCycleRow[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [newCycleTitle, setNewCycleTitle] = useState('');
  const [departmentsList, setDepartmentsList] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [programsList, setProgramsList] = useState<Array<{ id: string; department_id: string; code: string; name: string; total_semesters: number | null; is_active: boolean }>>([]);
  const [newCycleProgramId, setNewCycleProgramId] = useState('');
  const [semestersList, setSemestersList] = useState<Array<{ id: string; number: number; label: string; is_active: boolean }>>([]);
  const [specializationsList, setSpecializationsList] = useState<Array<{ id: string; code: string; name: string; department_id?: string | null; program_id?: string | null }>>([]);
  const [newCycleDeptId, setNewCycleDeptId] = useState('');
  const [newCycleSemNum, setNewCycleSemNum] = useState<number | ''>(1);
  const [newCycleSem, setNewCycleSem] = useState('Semester 1');
  const [newCycleType, setNewCycleType] = useState<'regular' | 'supplementary'>('regular');
  const [newCycleTime, setNewCycleTime] = useState('10.00 AM to 12.30 PM');
  const [newCycleMax, setNewCycleMax] = useState(100);
  const [newCyclePass, setNewCyclePass] = useState(40);
  const [newCycleMinInt, setNewCycleMinInt] = useState(0);
  const [newCycleMinExt, setNewCycleMinExt] = useState(0);
  const [newCycleInstr, setNewCycleInstr] = useState('');

  // Students + Hall Tickets + Subjects
  const [students, setStudents] = useState<StudentChecklistRow[]>([]);
  const [allSubjects, setAllSubjects] = useState<Array<{ id: string; code: string; name: string; subject_type: string; subject_category?: string; credits?: number; department_id?: string | null; program_id?: string | null; semester_number?: number | null; specialization_id?: string | null }>>([]);
  const [sectionTeachingMap, setSectionTeachingMap] = useState<Record<string, Array<{ code: string; name: string; subject_type?: string | null; semester_number?: number | null; specialization_id?: string | null }>>>({});
  const [syncingTickets, setSyncingTickets] = useState(false);
  const [savingDates, setSavingDates] = useState(false);
  const [allocatingSeats, setAllocatingSeats] = useState(false);
  const loadSeqRef = useRef(0);

  const [previewTicket, setPreviewTicket] = useState<HallTicketPrintData | null>(null);
  const [bulkPreviewTickets, setBulkPreviewTickets] = useState<HallTicketPrintData[] | null>(null);
  const [suppModalStudentId, setSuppModalStudentId] = useState<string | null>(null);
  const [suppSubjectId, setSuppSubjectId] = useState('');
  const [suppDate, setSuppDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending'>('all');
  const [subjectDates, setSubjectDates] = useState<Record<string, string>>({});

  // Internal PASS/FAIL Tracking (Hidden from Students — Official Results Live Externally)
  const [resStudentId, setResStudentId] = useState('');
  const [resSubjectId, setResSubjectId] = useState('');
  const [resOutcome, setResOutcome] = useState<InternalExamOutcome>('pass');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkOutcomeDraft, setBulkOutcomeDraft] = useState<Record<string, InternalExamOutcome | ''>>({});
  const [bulkSaving, setBulkSaving] = useState(false);
  const [resExternalUrl, setResExternalUrl] = useState('');
  const [revaluationEnabled, setRevaluationEnabled] = useState(false);
  const [togglingReval, setTogglingReval] = useState(false);
  const isAdmin = canAssignPermanentHtn(profile?.role);
  const [cycleResults, setCycleResults] = useState<Array<{ id: string; student_name: string; roll_no: string; subject: string; internal_marks: number | null; external_marks: number | null; marks_obtained: number | null; max_marks: number; pass_marks: number; grade_letter: string; grade_point: number; status: string; is_published: boolean }>>([]);

  // Exam Rooms & Seating Allocation
  const [rooms, setRooms] = useState<Array<{ id: string; room_name: string; building: string; capacity: number }>>([]);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomBldg, setNewRoomBldg] = useState('Main Block');
  const [newRoomCap, setNewRoomCap] = useState(30);
  const [seating, setSeating] = useState<Array<{ id: string; room_id: string; room_name: string; student_id: string; student_name: string; roll_no: string; hall_ticket_no: string; seat_no: string }>>([]);
  const [selectedRoomId, setSelectedRoomId] = useState('all');
  const [revalQueue, setRevalQueue] = useState<Array<{
    id: string;
    exam_result_id: string;
    student_name: string;
    roll_no: string;
    subject: string;
    old_marks: number | null;
    max_marks: number;
    pass_marks: number;
    reason: string;
    status: string;
    payment_verified: boolean;
    review_due_at: string;
    new_marks: number | null;
  }>>([]);

  // Branding (DB stored)
  const [branding, setBranding] = useState<CollegeBranding>({
    college_name: 'College ERP',
    college_subtitle: 'Autonomous College · Self-Center Examinations',
    college_address: '',
    college_website: '',
    college_tagline: 'One unified portal for Students, Faculty, HODs, Exam Controllers, and Administrators.',
    college_description: 'Sign in with your registered email or student roll number to access attendance, assignments, Hall Tickets, results, and internal college mail.',
    college_logo_data: '',
    principal_sign_data: '',
    college_stamp_data: '',
    coe_sign_data: '',
    default_exam_instructions: DEFAULT_HALL_TICKET_TEMPLATE ? '1. Carry this Hall Ticket and College ID.\n2. Report 15 minutes early.\n3. Electronic gadgets are prohibited.' : '',
    hall_ticket_template: DEFAULT_HALL_TICKET_TEMPLATE,
  });
  const [template, setTemplate] = useState<HallTicketTemplateConfig>(DEFAULT_HALL_TICKET_TEMPLATE);

  const loadAll = async (overrideCycleId?: string) => {
    if (demo) return;
    const seq = ++loadSeqRef.current;
    try {
    const [setRes, cycRes, subRes, taRes, profRes, spRes, enrRes, deptRes, specRes, attRes, semRes, stuSpecRes, progRes, cssRes] = await Promise.all([
      supabase.from('erp_settings').select('college_name, college_subtitle, college_address, college_website, college_tagline, college_description, college_logo_data, principal_sign_data, college_stamp_data, coe_sign_data, default_exam_instructions, hall_ticket_template, revaluation_enabled').eq('id', 1).maybeSingle(),
      supabase.from('exam_cycles').select('*').order('created_at', { ascending: false }),
      supabase.from('subjects').select('id, code, name, subject_type, subject_category, credits, department_id, program_id, semester_number, specialization_id').order('semester_number').order('code'),
      supabase.from('teaching_assignments').select('class_section_id, subjects(code, name, subject_type, program_id, semester_number, specialization_id)'),
      fetchAllRows((from, to) => supabase.from('profiles').select('id, full_name, email, mobile, gender, dob, address, guardian_name, mother_name, department_id, specialization_id, photo_drive_url').eq('role', 'student').eq('status', 'approved').order('full_name').range(from, to)),
      fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, permanent_htn, program_id, academic_status').range(from, to)).then(async (r) => r.error ? fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, permanent_htn, program_id').range(from, to)) : r),
      fetchAllRows((from, to) => supabase.from('enrollments').select('student_id, class_section_id, class_sections(name, section_code, program_id, semesters(number))').eq('is_active', true).range(from, to)),
      supabase.from('departments').select('id, code, name').order('code'),
      supabase.from('specializations').select('id, code, name, department_id, program_id').order('name'),
      fetchAllRows((from, to) => supabase.from('v_student_attendance_summary').select('student_id, class_section_id, conducted_sessions, attendance_pct').range(from, to)),
      supabase.from('semesters').select('id, number, label, is_active').order('number'),
      supabase.from('student_specializations').select('student_id, specialization_id'),
      supabase.from('programs').select('id, department_id, code, name, total_semesters, is_active').eq('is_active', true).order('name'),
      supabase.from('class_section_subjects').select('class_section_id, subjects(code, name, subject_type, program_id, semester_number, specialization_id)'),
    ]);
    if (seq !== loadSeqRef.current) return;

    if (setRes.data) {
      const b: CollegeBranding = {
        college_name: setRes.data.college_name || 'College ERP',
        college_subtitle: setRes.data.college_subtitle || '',
        college_address: setRes.data.college_address || '',
        college_website: setRes.data.college_website || '',
        college_tagline: setRes.data.college_tagline || '',
        college_description: setRes.data.college_description || '',
        college_logo_data: setRes.data.college_logo_data || '',
        principal_sign_data: setRes.data.principal_sign_data || '',
        college_stamp_data: setRes.data.college_stamp_data || '',
        coe_sign_data: setRes.data.coe_sign_data || '',
        default_exam_instructions: setRes.data.default_exam_instructions || '',
        hall_ticket_template: setRes.data.hall_ticket_template || DEFAULT_HALL_TICKET_TEMPLATE,
      };
      setBranding(b);
      setRevaluationEnabled(Boolean((setRes.data as any).revaluation_enabled));
      if (setRes.data.hall_ticket_template) {
        setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, ...setRes.data.hall_ticket_template });
      }
      if (!newCycleInstr && b.default_exam_instructions) setNewCycleInstr(b.default_exam_instructions);
    }

    const cycList = (cycRes.data || []) as ExamCycleRow[];
    setCycles(cycList);
    const targetCycleId = overrideCycleId ?? selectedCycleId;
    const activeCycle = targetCycleId && cycList.some((c) => c.id === targetCycleId) ? targetCycleId : (cycList[0]?.id || '');
    if (activeCycle && activeCycle !== selectedCycleId) setSelectedCycleId(activeCycle);

    const subs = (subRes.data || []) as Array<{ id: string; code: string; name: string; subject_type: string; subject_category?: string; credits?: number; department_id?: string | null; program_id?: string | null; semester_number?: number | null; specialization_id?: string | null }>;
    setAllSubjects(subs);
    if (subs.length > 0 && !resSubjectId) setResSubjectId(subs[0].id);
    if (subs.length > 0 && !suppSubjectId) setSuppSubjectId(subs[0].id);

    const semsData = (semRes.data || []) as Array<{ id: string; number: number; label: string; is_active: boolean }>;
    setSemestersList(semsData);

    const activeCycObj = cycList.find((c) => c.id === activeCycle);
    const cycDates = (activeCycObj?.subject_dates && typeof activeCycObj.subject_dates === 'object') ? activeCycObj.subject_dates : {};
    const secSubMap: Record<string, Array<{ code: string; name: string; subject_type?: string | null; program_id?: string | null; semester_number?: number | null; specialization_id?: string | null }>> = {};
    (taRes.data || []).forEach((ta: any) => {
      if (!ta.class_section_id || !ta.subjects) return;
      secSubMap[ta.class_section_id] = secSubMap[ta.class_section_id] || [];
      if (!secSubMap[ta.class_section_id].some((x) => x.code === ta.subjects.code)) {
        secSubMap[ta.class_section_id].push({
          code: ta.subjects.code,
          name: ta.subjects.name,
          subject_type: ta.subjects.subject_type || 'theory',
          program_id: ta.subjects.program_id || null,
          semester_number: ta.subjects.semester_number ?? null,
          specialization_id: ta.subjects.specialization_id || null,
        });
      }
    });
    // Also merge subjects assigned directly to a Class / Section (class_section_subjects from migration 056)
    const cssRows = cssRes?.data;
    (cssRows || []).forEach((row: any) => {
      if (!row.class_section_id || !row.subjects) return;
      secSubMap[row.class_section_id] = secSubMap[row.class_section_id] || [];
      if (!secSubMap[row.class_section_id].some((x) => x.code === row.subjects.code)) {
        secSubMap[row.class_section_id].push({
          code: row.subjects.code,
          name: row.subjects.name,
          subject_type: row.subjects.subject_type || 'theory',
          program_id: row.subjects.program_id || null,
          semester_number: row.subjects.semester_number ?? null,
          specialization_id: row.subjects.specialization_id || null,
        });
      }
    });
    setSectionTeachingMap(secSubMap);


    const rollMap = Object.fromEntries((spRes.data || []).map((r: any) => [r.user_id, r.roll_no]));
    const spMap = Object.fromEntries((spRes.data || []).map((r: any) => [r.user_id, r]));
    setDepartmentsList((deptRes.data || []) as Array<{ id: string; code: string; name: string }>);
    const activePrograms = (progRes.data || []) as Array<{ id: string; department_id: string; code: string; name: string; total_semesters: number | null; is_active: boolean }>;
    setProgramsList(activePrograms);
    if (!newCycleProgramId && activePrograms.length > 0) setNewCycleProgramId(activePrograms[0].id);
    const deptMap = Object.fromEntries((deptRes.data || []).map((d: any) => [d.id, d.name]));
    const specsData = (specRes.data || []) as Array<{ id: string; code: string; name: string; department_id?: string | null; program_id?: string | null }>;
    setSpecializationsList(specsData);
    const specMap = Object.fromEntries(specsData.map((sp) => [sp.id, sp.name]));
    const stuSpecMap: Record<string, string[]> = {};
    if (!stuSpecRes.error && Array.isArray(stuSpecRes.data)) {
      for (const row of stuSpecRes.data as any[]) {
        if (!row.student_id || !row.specialization_id) continue;
        stuSpecMap[row.student_id] = stuSpecMap[row.student_id] || [];
        if (!stuSpecMap[row.student_id].includes(row.specialization_id)) {
          stuSpecMap[row.student_id].push(row.specialization_id);
        }
      }
    }
    const enrMap: Record<string, { secId: string; name: string; code: string; programId: string | null; semNum: number | null }> = {};
    (enrRes.data || []).forEach((e: any) => {
      if (e.class_sections) {
        enrMap[e.student_id] = {
          secId: e.class_section_id,
          name: e.class_sections.name,
          code: e.class_sections.section_code,
          programId: e.class_sections.program_id || null,
          semNum: e.class_sections.semesters?.number ? Number(e.class_sections.semesters.number) : null,
        };
      }
    });

    const attMap: Record<string, { conducted: number; weighted: number }> = {};
    (attRes.data || []).forEach((a: any) => {
      const activeSec = enrMap[a.student_id]?.secId;
      if (activeSec && a.class_section_id && a.class_section_id !== activeSec) return;
      const cur = attMap[a.student_id] || { conducted: 0, weighted: 0 };
      cur.conducted += Number(a.conducted_sessions);
      cur.weighted += Number(a.attendance_pct) * Number(a.conducted_sessions);
      attMap[a.student_id] = cur;
    });

    let htMap: Record<string, any> = {};
    if (activeCycle) {
      const [htRes, resQ] = await Promise.all([
        fetchAllRows((from, to) => supabase.from('exam_hall_tickets').select('*').eq('exam_cycle_id', activeCycle).range(from, to)),
        fetchAllRows((from, to) => supabase.from('exam_results').select('id, student_id, internal_marks, external_marks, marks_obtained, max_marks, pass_marks, grade_letter, grade_point, status, is_published, subjects(code, name)').eq('exam_cycle_id', activeCycle).order('updated_at', { ascending: false }).range(from, to)),
      ]);
      (htRes.data || []).forEach((h: any) => { htMap[h.student_id] = h; });

      const profNameMap = Object.fromEntries((profRes.data || []).map((p: any) => [p.id, p.full_name]));
      if (resQ.data) {
        setCycleResults(
          resQ.data.map((r: any) => ({
            id: r.id,
            student_name: profNameMap[r.student_id] || 'Student',
            roll_no: rollMap[r.student_id] || '—',
            subject: r.subjects ? `${r.subjects.code} — ${r.subjects.name}` : 'Subject',
            internal_marks: r.internal_marks !== null && r.internal_marks !== undefined ? Number(r.internal_marks) : null,
            external_marks: r.external_marks !== null && r.external_marks !== undefined ? Number(r.external_marks) : null,
            marks_obtained: r.marks_obtained !== null ? Number(r.marks_obtained) : null,
            max_marks: Number(r.max_marks),
            pass_marks: Number(r.pass_marks),
            grade_letter: r.grade_letter || '—',
            grade_point: Number(r.grade_point ?? 0),
            status: r.status,
            is_published: Boolean(r.is_published),
          }))
        );
      }
    }

    const mappedStudents: StudentChecklistRow[] = (profRes.data || []).map((p: any) => {
      const roll = rollMap[p.id] || '—';
      const enr = enrMap[p.id];
      const att = attMap[p.id];
      const attPct = att && att.conducted > 0 ? Math.round((att.weighted / att.conducted) * 10) / 10 : null;
      const ht = htMap[p.id];
      const bioOk = Boolean(p.mobile && p.gender && p.dob && p.address);
      const combinedSpecIds = Array.from(
        new Set<string>([
          ...(stuSpecMap[p.id] || []),
          ...(p.specialization_id ? [p.specialization_id] : []),
        ])
      );
      const specNames = combinedSpecIds.map((id) => specMap[id]).filter(Boolean);
      // Build regular_subjects from subjects table matching (student.department_id, target semester) + core/matching specializations, merged with same-semester teaching_assignments
      const rawSecSubs = enr?.secId ? (secSubMap[enr.secId] || []) : [];
      const defaultRegs: HallTicketSubjectItem[] = buildRegularSubjectsForStudent({
        studentDeptId: p.department_id || null,
        studentProgramId: spMap[p.id]?.program_id || enr?.programId || null,
        studentSpecId: p.specialization_id || null,
        studentSpecIds: combinedSpecIds,
        studentSemesterNumber: enr?.semNum ?? null,
        cycleDeptId: activeCycObj?.department_id ?? null,
        cycleProgramId: activeCycObj?.program_id ?? null,
        cycleSemesterNumber: activeCycObj?.semester_number ?? null,
        allSubjects: subs,
        sectionTeachingSubjects: rawSecSubs,
        subjectDates: cycDates,
      });
      return {
        student_id: p.id,
        full_name: p.full_name,
        father_name: p.guardian_name || '',
        mother_name: p.mother_name || '',
        email: p.email,
        roll_no: roll,
        permanent_htn: spMap[p.id]?.permanent_htn || '',
        academic_status: spMap[p.id]?.academic_status || 'active',
        department_id: p.department_id || null,
        program_id: spMap[p.id]?.program_id || enr?.programId || null,
        department: deptMap[p.department_id] || 'Unassigned',
        semester_number: enr?.semNum ?? null,
        specialization_id: combinedSpecIds[0] || null,
        specialization_ids: combinedSpecIds,
        specialization: specNames.length > 0 ? specNames.join(' & ') : 'General',
        class_name: enr?.name || 'Not Enrolled',
        section_code: enr?.code || '—',
        class_section_id: enr?.secId || null,
        photo_drive_url: p.photo_drive_url || '',
        bio_complete: bioOk,
        attendance_pct: attPct,
        ticket_id: ht?.id,
        hall_ticket_no: resolveStudentHallTicketNo({
          permanentHtn: spMap[p.id]?.permanent_htn,
          existingTicketNo: ht?.hall_ticket_no,
          rollNo: roll,
          fallbackId: p.id,
        }),
        chk_biodata: ht ? Boolean(ht.chk_biodata) : bioOk,
        chk_photo: ht ? Boolean(ht.chk_photo) : Boolean(p.photo_drive_url),
        chk_attendance: ht ? Boolean(ht.chk_attendance) : (attPct !== null && attPct >= 75),
        chk_fee: ht ? Boolean(ht.chk_fee) : false,
        chk_subjects: ht ? Boolean(ht.chk_subjects) : defaultRegs.length > 0,
        is_approved: Boolean(ht?.is_approved),
        regular_subjects: Array.isArray(ht?.regular_subjects) && ht.regular_subjects.length > 0 ? ht.regular_subjects : defaultRegs,
        supplementary_subjects: Array.isArray(ht?.supplementary_subjects) ? ht.supplementary_subjects : [],
      };
    });

    setStudents(mappedStudents);
    if (mappedStudents.length > 0 && !resStudentId) setResStudentId(mappedStudents[0].student_id);

    // Load Revaluation Requests Queue
    const { data: rvRows } = await supabase
      .from('revaluation_requests')
      .select('id, exam_result_id, student_id, reason, status, payment_verified, review_due_at, old_marks, new_marks, exam_results(marks_obtained, max_marks, pass_marks, subjects(code, name))')
      .order('created_at', { ascending: false })
      .limit(100);
    const stuNameMap = Object.fromEntries(mappedStudents.map((s) => [s.student_id, s]));
    setRevalQueue(
      (rvRows || []).map((rv: any) => ({
        id: rv.id,
        exam_result_id: rv.exam_result_id,
        student_name: stuNameMap[rv.student_id]?.full_name || 'Student',
        roll_no: stuNameMap[rv.student_id]?.roll_no || '—',
        subject: rv.exam_results?.subjects ? `${rv.exam_results.subjects.code} — ${rv.exam_results.subjects.name}` : 'Subject',
        old_marks: rv.old_marks ?? rv.exam_results?.marks_obtained ?? null,
        max_marks: Number(rv.exam_results?.max_marks ?? 100),
        pass_marks: Number(rv.exam_results?.pass_marks ?? 40),
        reason: rv.reason || '',
        status: rv.status,
        payment_verified: Boolean(rv.payment_verified),
        review_due_at: rv.review_due_at,
        new_marks: rv.new_marks ?? null,
      }))
    );

    // Load Exam Rooms & Seating Allocations
    const [rmRes, seatRes] = await Promise.all([
      supabase.from('exam_rooms').select('id, room_name, building, capacity').order('room_name'),
      activeCycle ? fetchAllRows((from, to) => supabase.from('exam_seating_allocations').select('id, room_id, student_id, seat_no').eq('exam_cycle_id', activeCycle).order('room_id').order('seat_no').range(from, to)) : Promise.resolve({ data: [] }),
    ]);
    const rmList = (rmRes.data || []) as Array<{ id: string; room_name: string; building: string; capacity: number }>;
    setRooms(rmList);
    const rmNameMap = Object.fromEntries(rmList.map((r) => [r.id, r.room_name]));
    const stuById = Object.fromEntries(mappedStudents.map((s) => [s.student_id, s]));
    setSeating(
      ((seatRes as any).data || []).map((a: any) => ({
        id: a.id,
        room_id: a.room_id,
        room_name: rmNameMap[a.room_id] || 'Room',
        student_id: a.student_id,
        student_name: stuById[a.student_id]?.full_name || 'Student',
        roll_no: stuById[a.student_id]?.roll_no || '—',
        hall_ticket_no: stuById[a.student_id]?.hall_ticket_no || '—',
        seat_no: a.seat_no,
      }))
    );
    } catch (err: any) {
      setToast({ type: 'error', text: `Failed to load exam data: ${err?.message || 'Unexpected error'}` });
    }
  };

  useEffect(() => {
    loadAll();
  }, [demo, selectedCycleId]);

  useEffect(() => {
    const cyc = cycles.find((c) => c.id === selectedCycleId);
    setResExternalUrl(cyc?.results_external_url || '');
    setSubjectDates(cyc?.subject_dates && typeof cyc.subject_dates === 'object' ? cyc.subject_dates : {});
  }, [selectedCycleId, cycles]);

  const activeCycleObj = useMemo(() => cycles.find((c) => c.id === selectedCycleId), [cycles, selectedCycleId]);
  const cycleScopedStudents = useMemo(
    () =>
      students.filter((s: any) => {
        const st = s.academic_status || 'active';
        if (st === 'discontinued' || st === 'passed_out') return false;
        if (!activeCycleObj) return true;
        const isSupp = activeCycleObj.exam_type === 'supplementary';
        if (!isSupp && st === 'completed_with_backlog') return false;
        const matchDept = !activeCycleObj.department_id || s.department_id === activeCycleObj.department_id;
        const matchProgram = !activeCycleObj.program_id || s.program_id === activeCycleObj.program_id;
        const matchSem = !activeCycleObj.semester_number || (isSupp && (st === 'completed_with_backlog' || Boolean(s.ticket_id) || (s.semester_number !== null && s.semester_number >= activeCycleObj.semester_number))) || s.semester_number === activeCycleObj.semester_number;
        return matchDept && matchProgram && matchSem;
      }),
    [students, activeCycleObj]
  );
  const cycleScopedSubjects = useMemo(
    () =>
      allSubjects.filter((sub) => {
        if (!activeCycleObj) return true;
        const matchDept = !activeCycleObj.department_id || sub.department_id === activeCycleObj.department_id;
        const matchProgram = !activeCycleObj.program_id || !sub.program_id || sub.program_id === activeCycleObj.program_id;
        const matchSem = !activeCycleObj.semester_number || (sub.semester_number ?? 1) === activeCycleObj.semester_number;
        return matchDept && matchProgram && matchSem;
      }),
    [allSubjects, activeCycleObj]
  );
  const displaySubjects = useMemo(
    () => (activeCycleObj ? cycleScopedSubjects : allSubjects),
    [cycleScopedSubjects, allSubjects]
  );
  const filteredStudents = useMemo(
    () =>
      cycleScopedStudents.filter((s) => {
        const q = searchQuery.trim().toLowerCase();
        const matchQ =
          !q ||
          (s.full_name || '').toLowerCase().includes(q) ||
          (s.roll_no || '').toLowerCase().includes(q) ||
          (s.permanent_htn || '').toLowerCase().includes(q) ||
          (s.hall_ticket_no || '').toLowerCase().includes(q) ||
          (s.class_name || '').toLowerCase().includes(q) ||
          (s.department || '').toLowerCase().includes(q) ||
          (s.specialization || '').toLowerCase().includes(q);
        const matchStatus = statusFilter === 'all' || (statusFilter === 'approved' ? s.is_approved : !s.is_approved);
        return matchQ && matchStatus;
      }),
    [cycleScopedStudents, searchQuery, statusFilter]
  );
  const readyCount = useMemo(
    () => cycleScopedStudents.filter((s) => s.chk_biodata && s.chk_photo && s.chk_attendance && s.chk_fee && s.chk_subjects).length,
    [cycleScopedStudents]
  );
  const approvedCount = useMemo(() => cycleScopedStudents.filter((s) => s.is_approved).length, [cycleScopedStudents]);
  const unassignedSemCount = useMemo(() => cycleScopedStudents.filter((s) => s.semester_number === null).length, [cycleScopedStudents]);
  const semesterScopeOptions = useMemo(() => getDynamicSemesterNumbers(semestersList), [semestersList]);
  const publishedCount = useMemo(() => cycleResults.filter((r) => r.is_published).length, [cycleResults]);
  const resultsStudentOptions = useMemo(
    () => (cycleScopedStudents.length > 0 ? cycleScopedStudents : students),
    [cycleScopedStudents, students]
  );

  useEffect(() => {
    if (displaySubjects.length > 0 && !displaySubjects.some((s) => s.id === resSubjectId)) {
      setResSubjectId(displaySubjects[0].id);
    }
  }, [selectedCycleId, displaySubjects, resSubjectId]);

  useEffect(() => {
    if (resultsStudentOptions.length > 0 && !resultsStudentOptions.some((s) => s.student_id === resStudentId)) {
      setResStudentId(resultsStudentOptions[0].student_id);
    }
  }, [selectedCycleId, resultsStudentOptions, resStudentId]);

  const upsertTicket = async (stu: StudentChecklistRow, patch: Partial<StudentChecklistRow>, successText?: string) => {
    if (!selectedCycleId) {
      setToast({ type: 'error', text: 'Create an Exam Cycle first.' });
      return;
    }
    const merged = { ...stu, ...patch };
    const { error } = await supabase.from('exam_hall_tickets').upsert(
      {
        exam_cycle_id: selectedCycleId,
        student_id: stu.student_id,
        hall_ticket_no: merged.hall_ticket_no,
        chk_biodata: merged.chk_biodata,
        chk_photo: merged.chk_photo,
        chk_attendance: merged.chk_attendance,
        chk_fee: merged.chk_fee,
        chk_subjects: merged.chk_subjects,
        is_approved: merged.is_approved,
        approved_by: merged.is_approved ? profile!.id : null,
        approved_at: merged.is_approved ? new Date().toISOString() : null,
        regular_subjects: merged.regular_subjects,
        supplementary_subjects: merged.supplementary_subjects,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'exam_cycle_id,student_id' }
    );
    if (error) {
      setToast({ type: 'error', text: `Error saving Hall Ticket: ${error.message}` });
    } else {
      let seatMsg = '';
      // Automatically keep Room Seating Allocations in sync when approving or holding a Hall Ticket
      let seatingError = '';
      if (patch.is_approved === true && rooms.length > 0) {
        const seatResult = await syncSeatingForCycle(selectedCycleId, [stu.student_id]);
        if (seatResult.error) seatingError = ` Hall Ticket saved, but seating allocation failed: ${seatResult.error}`;
        else if (seatResult.assignedLabel) seatMsg = ` Assigned seat: ${seatResult.assignedLabel}.`;
        else if (seatResult.capacityFull) seatMsg = ' Exam rooms are full; this student remains unseated. Add room capacity in Tab 6.';
      } else if (patch.is_approved === false) {
        await supabase
          .from('exam_seating_allocations')
          .delete()
          .eq('exam_cycle_id', selectedCycleId)
          .eq('student_id', stu.student_id);
      }
      if (successText) setToast({ type: seatingError ? 'error' : 'success', text: `${successText}${seatMsg}${seatingError}` });
      await loadAll();
    }
  };

  const syncSeatingForCycle = async (
    cycleId: string,
    newlyApprovedIds: string[] = []
  ): Promise<{ allocated: number; totalApproved: number; capacityFull: boolean; assignedLabel?: string; error?: string }> => {
    if (!cycleId || rooms.length === 0) {
      return { allocated: 0, totalApproved: 0, capacityFull: false };
    }

    const approvedIdSet = new Set<string>([
      ...students.filter((s) => s.is_approved).map((s) => s.student_id),
      ...newlyApprovedIds,
    ]);
    const approvedStus = students
      .filter((s) => approvedIdSet.has(s.student_id))
      .sort((a, b) => a.roll_no.localeCompare(b.roll_no));

    // Remove only stale allocations. Existing valid seats are deliberately preserved
    // so approving one more student never silently reshuffles the whole room.
    const { data: existingRows, error: existingError } = await supabase
      .from('exam_seating_allocations')
      .select('id, room_id, student_id, seat_no')
      .eq('exam_cycle_id', cycleId);
    if (existingError) {
      return { allocated: 0, totalApproved: approvedStus.length, capacityFull: false, error: existingError.message };
    }

    const staleIds = (existingRows || [])
      .filter((row: any) => !approvedIdSet.has(row.student_id))
      .map((row: any) => row.id);
    if (staleIds.length > 0) {
      const { error: staleDeleteError } = await supabase
        .from('exam_seating_allocations')
        .delete()
        .in('id', staleIds);
      if (staleDeleteError) {
        return { allocated: 0, totalApproved: approvedStus.length, capacityFull: false, error: staleDeleteError.message };
      }
    }

    if (approvedStus.length === 0) {
      return { allocated: 0, totalApproved: 0, capacityFull: false };
    }

    const approvedRows = (existingRows || []).filter((row: any) => approvedIdSet.has(row.student_id));
    const alreadySeated = new Set(approvedRows.map((row: any) => row.student_id));
    const usedSeatsByRoom = new Map<string, Set<number>>();
    const occupiedByRoom = new Map<string, number>();
    for (const row of approvedRows as Array<{ room_id: string; seat_no: string }>) {
      if (!usedSeatsByRoom.has(row.room_id)) usedSeatsByRoom.set(row.room_id, new Set<number>());
      occupiedByRoom.set(row.room_id, (occupiedByRoom.get(row.room_id) || 0) + 1);
      const match = /^S-(\d+)$/i.exec(String(row.seat_no || '').trim());
      if (match) usedSeatsByRoom.get(row.room_id)!.add(Number(match[1]));
    }

    const allocs: Array<{ exam_cycle_id: string; room_id: string; student_id: string; seat_no: string }> = [];
    let assignedLabel: string | undefined;
    const unseatedStudents = approvedStus.filter((student) => !alreadySeated.has(student.student_id));

    for (const student of unseatedStudents) {
      let assigned = false;
      for (const room of rooms) {
        const occupied = occupiedByRoom.get(room.id) || 0;
        if (occupied >= room.capacity) continue;
        if (!usedSeatsByRoom.has(room.id)) usedSeatsByRoom.set(room.id, new Set<number>());
        const used = usedSeatsByRoom.get(room.id)!;
        let seatNumber = 1;
        while (seatNumber <= room.capacity && used.has(seatNumber)) seatNumber++;
        if (seatNumber > room.capacity) continue;

        const seatNo = `S-${String(seatNumber).padStart(2, '0')}`;
        allocs.push({
          exam_cycle_id: cycleId,
          room_id: room.id,
          student_id: student.student_id,
          seat_no: seatNo,
        });
        used.add(seatNumber);
        occupiedByRoom.set(room.id, occupied + 1);
        if (newlyApprovedIds.length === 1 && student.student_id === newlyApprovedIds[0]) {
          assignedLabel = `${room.room_name} · ${seatNo}`;
        }
        assigned = true;
        break;
      }
      if (!assigned) break;
    }

    if (allocs.length > 0) {
      const { error: allocationError } = await supabase
        .from('exam_seating_allocations')
        .insert(allocs);
      if (allocationError) {
        return { allocated: approvedRows.length, totalApproved: approvedStus.length, capacityFull: false, error: allocationError.message };
      }
    }

    const totalSeated = approvedRows.length + allocs.length;
    return {
      allocated: totalSeated,
      totalApproved: approvedStus.length,
      capacityFull: totalSeated < approvedStus.length,
      assignedLabel,
    };
  };

  const buildPrintData = (stu: StudentChecklistRow): HallTicketPrintData => ({
    hall_ticket_no: stu.hall_ticket_no,
    exam_title: activeCycleObj?.title || 'End-Semester Examinations',
    semester_number: activeCycleObj?.semester_number ?? stu.semester_number ?? null,
    semester_label: activeCycleObj?.semester_label || (stu.semester_number ? `Semester ${stu.semester_number}` : 'Semester 1'),
    exam_type: activeCycleObj?.exam_type || 'regular',
    exam_time: activeCycleObj?.exam_time || '10.00 AM to 12.30 PM',
    student_name: stu.full_name,
    father_name: stu.father_name,
    mother_name: stu.mother_name,
    roll_no: stu.roll_no,
    department: stu.department,
    specialization: stu.specialization,
    class_name: stu.class_name,
    section_code: stu.section_code,
    photo_drive_url: stu.photo_drive_url,
    regular_subjects: stu.regular_subjects,
    supplementary_subjects: stu.supplementary_subjects,
    instructions: activeCycleObj?.instructions || branding.default_exam_instructions,
  });

  const samplePreviewData: HallTicketPrintData = students[0]
    ? buildPrintData(students[0])
    : {
        hall_ticket_no: 'HT-2026-001',
        exam_title: activeCycleObj?.title || 'Semester 1 End-Sem Examinations',
        semester_label: 'Semester 1',
        exam_type: 'regular',
        student_name: 'Student Name',
        roll_no: '2026-001',
        department: 'Computer Science',
        specialization: 'AI & ML',
        class_name: 'Programme A · Year 1',
        section_code: 'A',
        photo_drive_url: '',
        regular_subjects: [
          { code: 'CS501', name: 'Database Management Systems', type: 'theory', exam_date: '2026-12-05' },
          { code: 'CS503L', name: 'DBMS & SQL Lab', type: 'practical', exam_date: '2026-12-08' },
        ],
        supplementary_subjects: [{ code: 'CS402', name: 'Discrete Mathematics', type: 'supplementary', exam_date: '2026-12-12' }],
        instructions: branding.default_exam_instructions,
      };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= template.sections.length) return;
    const copy = [...template.sections];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setTemplate({ ...template, preset: 'custom', sections: copy });
  };

  return (
    <div className="erp-content">
      <ToastPopup toast={toast} onClose={() => setToast(null)} />

      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Examination Control Centre</h1>
          <p className="page-sub">Verify student checklists (✅), approve printable Hall Tickets, publish results with auto-supplementary generation, and configure examination-specific hall-ticket settings.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {cycles.length > 0 && (
            <select style={{ width: 'auto', minWidth: 240 }} value={selectedCycleId} onChange={(e) => setSelectedCycleId(e.target.value)}>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>{c.title} ({c.exam_type.toUpperCase()})</option>
              ))}
            </select>
          )}
          <Link to="/calendar" className="btn" style={{ textDecoration: 'none' }}>Academic Calendar</Link>
        </div>
      </div>

      {!demo && <div className="no-print" style={{ marginBottom: 18 }}><PromotionGovernancePanel mode={profile?.role === 'admin' ? 'admin' : 'exam_controller'} /></div>}

      <div className="kpi-grid no-print" style={{ marginBottom: 18 }}>
        <div className="kpi-card">
          <div className="kpi-label">Cycle Students</div>
          <div className="kpi-value">{cycleScopedStudents.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {activeCycleObj ? `${students.length} total approved students` : 'Active approved students'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Checklist 5/5 Ready</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>{readyCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>All 5 checks marked ✅</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Hall Tickets Approved</div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>{approvedCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{activeCycleObj ? activeCycleObj.title : 'Select exam cycle'}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Results Published</div>
          <div className="kpi-value">{publishedCount} / {cycleResults.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cycles.length} exam cycle(s)</div>
        </div>
      </div>

      <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <button type="button" className={`btn ${tab === 'checklist' ? 'btn-primary' : ''}`} onClick={() => setTab('checklist')}><Ticket size={15} /> 1. Student Verification &amp; Hall Tickets</button>
        <button type="button" className={`btn ${tab === 'results' ? 'btn-primary' : ''}`} onClick={() => setTab('results')}><Award size={15} /> 2. Internal PASS/FAIL &amp; Supplementary</button>
        <button type="button" className={`btn ${tab === 'cycles' ? 'btn-primary' : ''}`} onClick={() => setTab('cycles')}><Plus size={15} /> 3. Exam Cycles</button>
        <button type="button" className={`btn ${tab === 'branding' ? 'btn-primary' : ''}`} onClick={() => setTab('branding')}><Building2 size={15} /> 4. Hall Ticket Settings</button>
        <button type="button" className={`btn ${tab === 'designer' ? 'btn-primary' : ''}`} onClick={() => setTab('designer')}><Palette size={15} /> 5. Hall Ticket Designer</button>
        <button type="button" className={`btn ${tab === 'seating' ? 'btn-primary' : ''}`} onClick={() => setTab('seating')}><Building2 size={15} /> 6. Rooms &amp; Seating</button>
        <button type="button" className={`btn ${tab === 'revaluation' ? 'btn-primary' : ''}`} onClick={() => setTab('revaluation')}><CheckCircle2 size={15} /> 7. Revaluation ({revalQueue.filter((r) => r.status === 'pending' || r.status === 'payment_verified').length})</button>
      </div>

      {/* Live Print Preview Modal (Single) */}
      {previewTicket && (
        <div style={{ marginBottom: 22 }}>
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong>Hall Ticket A4 Preview — {previewTicket.student_name} ({previewTicket.roll_no})</strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print Official A4</button>
              <button type="button" className="btn" onClick={() => setPreviewTicket(null)}>Close Preview</button>
            </div>
          </div>
          <HallTicketSheet data={previewTicket} branding={branding} template={template} />
        </div>
      )}

      {/* Live Bulk Print Preview (All Approved Hall Tickets — 1 per A4 Page) */}
      {bulkPreviewTickets && bulkPreviewTickets.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <strong>Bulk Approved Hall Tickets Preview — {bulkPreviewTickets.length} Approved Student(s)</strong>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Each approved student&apos;s Hall Ticket prints on its own dedicated A4 page.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> Print All {bulkPreviewTickets.length} Approved Hall Tickets (A4)
              </button>
              <button type="button" className="btn" onClick={() => setBulkPreviewTickets(null)}>Close Bulk Preview</button>
            </div>
          </div>
          <div className="hall-ticket-bulk-print-stack">
            {bulkPreviewTickets.map((tk, idx) => (
              <div key={`${tk.hall_ticket_no || tk.roll_no}-${idx}`} className="hall-ticket-bulk-page">
                <HallTicketSheet data={tk} branding={branding} template={template} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: STUDENT CHECKLIST & HALL TICKET APPROVALS */}
      {tab === 'checklist' && !previewTicket && !bulkPreviewTickets && (
        <div className="no-print">
          {cycles.length === 0 ? (
            <div className="card">
              <strong>No Exam Cycle created yet.</strong> Go to <strong>3. Exam Cycles</strong> first to create an exam cycle (e.g., Semester 1 End-Sem Exam).
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <strong>Student Eligibility Verification Checklist ({filteredStudents.length} / {cycleScopedStudents.length}) — Click badges to toggle ✅ (no strikethrough)</strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      style={{ paddingLeft: 28, width: 200, fontSize: 12.5 }}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, roll, class..."
                    />
                  </div>
                  <select style={{ width: 'auto', fontSize: 12.5 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
                    <option value="all">All Status</option>
                    <option value="pending">Pending Approval</option>
                    <option value="approved">Approved Only</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12, padding: '6px 10px' }}
                    disabled={filteredStudents.filter((s) => s.is_approved).length === 0}
                    title="Preview and bulk print A4 Hall Tickets for all approved students in this view (1 per page)"
                    onClick={() => {
                      const approvedList = filteredStudents.filter((s) => s.is_approved);
                      if (approvedList.length === 0) {
                        setToast({ type: 'error', text: 'No approved Hall Tickets found in the current view.' });
                        return;
                      }
                      setPreviewTicket(null);
                      setBulkPreviewTickets(approvedList.map((s) => buildPrintData(s)));
                    }}
                  >
                    <Printer size={14} /> Bulk Print Approved ({filteredStudents.filter((s) => s.is_approved).length})
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={syncingTickets}
                    style={{ fontSize: 12, padding: '6px 10px' }}
                    title="Refresh regular subjects & exam dates on existing Hall Tickets in this active cycle"
                    onClick={async () => {
                      if (!selectedCycleId || !activeCycleObj) return;
                      const existingToSync = cycleScopedStudents.filter((s) => Boolean(s.ticket_id));
                      if (existingToSync.length === 0) {
                        setToast({ type: 'error', text: 'No existing Hall Tickets found in this cycle yet. New tickets automatically use the latest subjects and dates.' });
                        return;
                      }
                      if (!window.confirm(`Sync subjects & exam dates on ${existingToSync.length} existing Hall Ticket(s) in "${activeCycleObj.title}"?`)) return;
                      setSyncingTickets(true);
                      let updatedCount = 0;
                      let firstError = '';
                      try {
                        const cycDates = activeCycleObj.subject_dates && typeof activeCycleObj.subject_dates === 'object' ? activeCycleObj.subject_dates : {};
                        for (let i = 0; i < existingToSync.length; i += 10) {
                          const chunk = existingToSync.slice(i, i + 10);
                          const results = await Promise.all(
                            chunk.map((stu) => {
                              const rawSecSubs = stu.class_section_id ? (sectionTeachingMap[stu.class_section_id] || []) : [];
                              const freshRegs = buildRegularSubjectsForStudent({
                                studentDeptId: stu.department_id,
                                studentProgramId: stu.program_id,
                                studentSpecId: stu.specialization_id,
                                studentSpecIds: stu.specialization_ids,
                                studentSemesterNumber: stu.semester_number,
                                cycleDeptId: activeCycleObj.department_id ?? null,
                                cycleProgramId: activeCycleObj.program_id ?? null,
                                cycleSemesterNumber: activeCycleObj.semester_number ?? null,
                                allSubjects,
                                sectionTeachingSubjects: rawSecSubs,
                                subjectDates: cycDates,
                              });
                              const freshSupps = stu.supplementary_subjects.map((sb) => ({
                                ...sb,
                                exam_date: cycDates[sb.code] || sb.exam_date || 'TBA',
                              }));
                              const nextChkSubjects = freshRegs.length > 0 ? true : (stu.is_approved ? stu.chk_subjects : freshSupps.length > 0);
                              return supabase
                                .from('exam_hall_tickets')
                                .update({
                                  regular_subjects: freshRegs,
                                  supplementary_subjects: freshSupps,
                                  chk_subjects: nextChkSubjects,
                                  updated_at: new Date().toISOString(),
                                })
                                .eq('id', stu.ticket_id!);
                            })
                          );
                          for (const r of results) {
                            if (r.error) {
                              if (!firstError) firstError = r.error.message;
                            } else {
                              updatedCount += 1;
                            }
                          }
                        }
                      } finally {
                        setSyncingTickets(false);
                      }
                      if (firstError) {
                        setToast({ type: 'error', text: `Synced ${updatedCount}/${existingToSync.length} ticket(s). Error: ${firstError}` });
                      } else {
                        setToast({ type: 'success', text: `Synced subjects & dates for ${updatedCount} Hall Ticket(s) in "${activeCycleObj.title}"!` });
                      }
                      await loadAll();
                    }}
                  >
                    <RefreshCw size={14} /> {syncingTickets ? 'Syncing...' : 'Sync Subjects & Dates'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 12, padding: '6px 10px' }}
                    disabled={filteredStudents.filter((s) => !s.chk_fee).length === 0}
                    title="Mark Exam Fee Paid ✅ for all currently visible students"
                    onClick={async () => {
                      const targets = filteredStudents.filter((s) => !s.chk_fee);
                      if (targets.length === 0 || !selectedCycleId) return;
                      if (!window.confirm(`Mark Fee Paid ✅ for ${targets.length} visible student(s)?`)) return;
                      const rows = targets.map((s) => ({
                        exam_cycle_id: selectedCycleId,
                        student_id: s.student_id,
                        hall_ticket_no: s.hall_ticket_no,
                        chk_biodata: s.chk_biodata,
                        chk_photo: s.chk_photo,
                        chk_attendance: s.chk_attendance,
                        chk_fee: true,
                        chk_subjects: s.chk_subjects,
                        is_approved: s.is_approved,
                        regular_subjects: s.regular_subjects,
                        supplementary_subjects: s.supplementary_subjects,
                        updated_at: new Date().toISOString(),
                      }));
                      const { error } = await supabase.from('exam_hall_tickets').upsert(rows, { onConflict: 'exam_cycle_id,student_id' });
                      if (error) setToast({ type: 'error', text: error.message });
                      else {
                        setToast({ type: 'success', text: `Marked Fee Paid ✅ for ${targets.length} student(s).` });
                        await loadAll();
                      }
                    }}
                  >
                    Mark Fee Paid ({filteredStudents.filter((s) => !s.chk_fee).length})
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12, padding: '6px 10px' }}
                    onClick={async () => {
                      const eligible = cycleScopedStudents.filter((s: any) => !s.is_approved && s.chk_biodata && s.chk_photo && s.chk_attendance && s.chk_fee && s.chk_subjects && !(activeCycleObj?.exam_type === 'regular' && s.academic_status === 'detained'));
                      if (eligible.length === 0) {
                        setToast({ type: 'error', text: 'No unapproved students have all 5 checklist items marked ✅ yet.' });
                        return;
                      }
                      if (!window.confirm(`Approve Hall Tickets for all ${eligible.length} verified (5/5 ✅) student(s)?`)) return;
                      const rows = eligible.map((s) => ({
                        exam_cycle_id: selectedCycleId,
                        student_id: s.student_id,
                        hall_ticket_no: s.hall_ticket_no,
                        chk_biodata: true,
                        chk_photo: true,
                        chk_attendance: true,
                        chk_fee: true,
                        chk_subjects: true,
                        is_approved: true,
                        approved_by: profile!.id,
                        approved_at: new Date().toISOString(),
                        regular_subjects: s.regular_subjects,
                        supplementary_subjects: s.supplementary_subjects,
                        updated_at: new Date().toISOString(),
                      }));
                      const { error } = await supabase.from('exam_hall_tickets').upsert(rows, { onConflict: 'exam_cycle_id,student_id' });
                      if (error) setToast({ type: 'error', text: error.message });
                      else {
                        let seatSuffix = '';
                        let seatingFailure = '';
                        if (rooms.length > 0) {
                          const seatRes = await syncSeatingForCycle(selectedCycleId, eligible.map((e) => e.student_id));
                          if (seatRes.error) seatingFailure = ` Seating allocation failed: ${seatRes.error}`;
                          else if (seatRes.allocated > 0) {
                            seatSuffix = ` Seating updated (${seatRes.allocated}/${seatRes.totalApproved} seated).`;
                            if (seatRes.capacityFull) seatingFailure = ' Some approved students remain unseated because room capacity is insufficient.';
                          }
                        }
                        setToast({ type: seatingFailure ? 'error' : 'success', text: `Approved ${eligible.length} Hall Ticket(s).${seatSuffix}${seatingFailure}` });
                        await loadAll();
                      }
                    }}
                  >
                    <CheckCircle2 size={14} /> Approve All 5/5 Ready
                  </button>
                </div>
              </div>
              {unassignedSemCount > 0 && (
                <div style={{ padding: '10px 18px', background: '#fffbeb', borderBottom: '1px solid #fde68a', color: '#92400e', fontSize: 12.5 }}>
                  <strong>⚠ {unassignedSemCount} student(s)</strong> in this list have no assigned semester (Not Enrolled). Assign them to a class section in <Link to="/admin/users" style={{ fontWeight: 700, color: '#92400e', textDecoration: 'underline' }}>Users &amp; Approvals</Link> so semester scoping and Hall Tickets are accurate.
                </div>
              )}
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Student &amp; Photo</th>
                      <th>Roll / Class</th>
                      <th>Attendance</th>
                      <th>Verification Checklist (✅)</th>
                      <th>Supplementary</th>
                      <th>Hall Ticket</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((stu) => {
                      return (
                        <tr key={stu.student_id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{ width: 38, height: 44, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface-alt)', display: 'grid', placeItems: 'center', flexShrink: 0, fontSize: 10 }}>
                                <DrivePhotoImg url={stu.photo_drive_url} alt={stu.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} fallback="No Pic" />
                              </div>
                              <div>
                                <Link to={`/students/${stu.student_id}`} style={{ fontWeight: 600, color: 'var(--primary)', textDecoration: 'none' }} title="Open full student bio-data & attendance dashboard">{stu.full_name}</Link>
                                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{stu.email}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="mono" style={{ fontWeight: 600 }}>{stu.roll_no}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                              <span className={`badge mono ${stu.permanent_htn ? 'badge-primary' : ''}`} style={{ fontSize: 10.5 }}>
                                HTN: {stu.permanent_htn || 'Not Assigned'}
                              </span>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '1px 6px', fontSize: 10.5 }}
                                  onClick={async () => {
                                    const entered = window.prompt(
                                      `Assign Permanent Hall Ticket Number for ${stu.full_name} (Roll: ${stu.roll_no}). Leave blank to clear:`,
                                      stu.permanent_htn || ''
                                    );
                                    if (entered === null) return;
                                    const check = validatePermanentHtn(entered);
                                    if (!check.valid) {
                                      setToast({ type: 'error', text: check.error || 'Invalid Hall Ticket Number.' });
                                      return;
                                    }
                                    const { error } = await supabase.rpc('admin_assign_permanent_htn', {
                                      p_student_id: stu.student_id,
                                      p_permanent_htn: check.normalized,
                                    });
                                    if (error) setToast({ type: 'error', text: error.message });
                                    else {
                                      setToast({
                                        type: 'success',
                                        text: check.normalized
                                          ? `Assigned permanent HTN ${check.normalized} to ${stu.full_name}.`
                                          : `Cleared permanent HTN for ${stu.full_name}.`,
                                      });
                                      await loadAll();
                                    }
                                  }}
                                >
                                  {stu.permanent_htn ? 'Edit HTN' : 'Assign HTN'}
                                </button>
                              ) : (
                                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }} title="Only College Admin can assign permanent Hall Ticket Numbers">
                                  (Admin-only)
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                              {stu.department} · {stu.class_name} · {stu.section_code}
                              {stu.semester_number !== null ? ` · Sem ${stu.semester_number}` : ''}
                            </div>
                            {stu.specialization && stu.specialization !== 'General' && (
                              <div style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 600, marginTop: 2 }}>
                                Spec: {stu.specialization}
                              </div>
                            )}
                            {stu.semester_number === null && (
                              <span className="badge badge-warn" style={{ fontSize: 10.5, marginTop: 3 }}>⚠ No Semester Assigned</span>
                            )}
                          </td>
                          <td>
                            <span className={`badge ${stu.attendance_pct !== null && stu.attendance_pct >= 75 ? 'badge-success' : 'badge-warn'}`}>
                              {stu.attendance_pct !== null ? `${stu.attendance_pct}%` : '—'}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              {([
                                ['chk_biodata', 'Bio-Data'],
                                ['chk_photo', 'Photo'],
                                ['chk_attendance', 'Attendance'],
                                ['chk_fee', 'Fee Paid'],
                                ['chk_subjects', `Subjects (${stu.regular_subjects.length})`],
                              ] as const).map(([field, label]) => {
                                const checked = stu[field];
                                return (
                                  <button
                                    key={field}
                                    type="button"
                                    className="btn"
                                    style={{
                                      padding: '3px 8px',
                                      fontSize: 11.5,
                                      borderColor: checked ? 'var(--success)' : 'var(--border)',
                                      background: checked ? 'var(--success-soft)' : 'transparent',
                                      color: checked ? 'var(--success)' : 'var(--text-muted)',
                                      textDecoration: 'none',
                                    }}
                                    onClick={() => upsertTicket(stu, { [field]: !checked })}
                                  >
                                    {checked ? '✅ ' : '⬜ '}{label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontSize: 12 }}>
                              {stu.supplementary_subjects.length === 0 ? (
                                <span style={{ color: 'var(--text-muted)' }}>None</span>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {stu.supplementary_subjects.map((sb) => (
                                    <span key={sb.code} className="badge badge-danger mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                                      {sb.code}
                                      <button
                                        type="button"
                                        title={`Remove ${sb.code}`}
                                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', display: 'inline-flex' }}
                                        onClick={() => {
                                          const nextSupps = stu.supplementary_subjects.filter((x) => x.code !== sb.code);
                                          void upsertTicket(stu, { supplementary_subjects: nextSupps }, `Removed supplementary ${sb.code}.`);
                                        }}
                                      >
                                        <X size={11} />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '2px 7px', fontSize: 11, marginTop: 4 }}
                                onClick={() => setSuppModalStudentId(suppModalStudentId === stu.student_id ? null : stu.student_id)}
                              >
                                + Add Supp
                              </button>
                              {suppModalStudentId === stu.student_id && (
                                <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                                  <select style={{ width: 130, padding: 3, fontSize: 11 }} value={suppSubjectId} onChange={(e) => setSuppSubjectId(e.target.value)}>
                                    {allSubjects.filter((s) => (!activeCycleObj?.program_id || !s.program_id || s.program_id === activeCycleObj.program_id) && (!activeCycleObj?.department_id || s.department_id === activeCycleObj.department_id)).map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                                  </select>
                                  <input type="date" style={{ width: 115, padding: 3, fontSize: 11 }} value={suppDate} onChange={(e) => setSuppDate(e.target.value)} />
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ padding: '3px 7px', fontSize: 11 }}
                                    onClick={() => {
                                      const sub = allSubjects.find((x) => x.id === suppSubjectId && (!activeCycleObj?.program_id || !x.program_id || x.program_id === activeCycleObj.program_id) && (!activeCycleObj?.department_id || x.department_id === activeCycleObj.department_id));
                                      if (!sub) return;
                                      const nextSupps = [...stu.supplementary_subjects.filter((x) => x.code !== sub.code), { code: sub.code, name: sub.name, type: 'supplementary', exam_date: suppDate || 'TBA' }];
                                      void upsertTicket(stu, { supplementary_subjects: nextSupps }, `Added supplementary ${sub.code} for ${stu.full_name}.`);
                                      setSuppModalStudentId(null);
                                    }}
                                  >
                                    Save
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className={`btn ${stu.is_approved ? '' : 'btn-primary'}`}
                                style={{ padding: '4px 10px', fontSize: 12 }}
                                onClick={() => upsertTicket(stu, { is_approved: !stu.is_approved }, !stu.is_approved ? `Hall Ticket approved for ${stu.full_name}!` : `Hall Ticket held for ${stu.full_name}.`)}
                              >
                                {stu.is_approved ? '✅ Approved' : 'Approve Ticket'}
                              </button>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '4px 9px', fontSize: 12 }}
                                onClick={() => setPreviewTicket(buildPrintData(stu))}
                              >
                                <Eye size={13} /> Print A4
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERNAL PASS/FAIL TRACKING & AUTO-SUPPLEMENTARY (HIDDEN FROM STUDENTS) */}
      {tab === 'results' && !previewTicket && !bulkPreviewTickets && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card" style={{ borderColor: 'var(--primary)', background: 'var(--surface-alt)' }}>
            <strong style={{ fontSize: 14 }}>Internal Backlog &amp; Supplementary Tracking Only (Hidden from Students)</strong>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '4px 0 0' }}>
              Official semester marks and results are published on the college&apos;s separate external results website. Students <strong>cannot view</strong> any records entered here (enforced in both the UI and database RLS). Enter <strong>PASS</strong>, <strong>FAIL</strong>, or <strong>ABSENT</strong> solely to track backlogs and auto-generate Supplementary Hall Tickets.
            </p>
          </div>
          {!activeCycleObj ? (
            <div className="card">Create an Exam Cycle in Tab 3 first.</div>
          ) : (
            <>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h2 style={{ fontSize: 16, margin: 0 }}>
                    Record Internal PASS / FAIL Outcome — {activeCycleObj.title}
                  </h2>
                  <button type="button" className={`btn ${bulkMode ? 'btn-primary' : ''}`} style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => setBulkMode((v) => !v)}>
                    {bulkMode ? 'Switch to Single Student Entry' : 'Bulk Class Grid Mode (Fast)'}
                  </button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const subObj = displaySubjects.find((s) => s.id === resSubjectId);
                    if (!subObj) {
                      setToast({ type: 'error', text: 'Select a subject belonging to this examination programme and semester.' });
                      return;
                    }
                    const payload = buildInternalPassFailPayload({
                      status: resOutcome,
                      maxMarks: activeCycleObj.max_marks,
                      passMarks: activeCycleObj.min_pass_marks,
                    });
                    const { error } = await supabase.from('exam_results').upsert(
                      {
                        exam_cycle_id: activeCycleObj.id,
                        student_id: resStudentId,
                        subject_id: resSubjectId,
                        internal_marks: payload.internal_marks,
                        external_marks: payload.external_marks,
                        marks_obtained: payload.marks_obtained,
                        max_marks: payload.max_marks,
                        pass_marks: payload.pass_marks,
                        credits: subObj?.credits ?? 4,
                        grade_letter: payload.grade_letter,
                        grade_point: payload.grade_point,
                        status: payload.status,
                        entered_by: profile!.id,
                        updated_at: new Date().toISOString(),
                      },
                      { onConflict: 'exam_cycle_id,student_id,subject_id' }
                    );
                    if (error) setToast({ type: 'error', text: error.message });
                    else {
                      setToast({ type: 'success', text: `Saved internal outcome: ${payload.status.toUpperCase()} (not visible to students).` });
                      await loadAll();
                    }
                  }}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end' }}
                >
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Student *</label>
                    <select value={resStudentId} onChange={(e) => setResStudentId(e.target.value)} required>
                      {resultsStudentOptions.map((s) => (
                        <option key={s.student_id} value={s.student_id}>
                          {s.full_name} ({s.permanent_htn || s.roll_no})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Subject *</label>
                    <select value={resSubjectId} onChange={(e) => setResSubjectId(e.target.value)} required>
                      {displaySubjects.map((s) => <option key={s.id} value={s.id}>[S{s.semester_number ?? 1}] {s.code} — {s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Internal Outcome *</label>
                    <select value={resOutcome} onChange={(e) => setResOutcome(e.target.value as InternalExamOutcome)}>
                      <option value="pass">PASS (Cleared)</option>
                      <option value="fail">FAIL (Backlog — Needs Supplementary)</option>
                      <option value="absent">ABSENT (Backlog — Needs Supplementary)</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary">Save Outcome</button>
                </form>

                {bulkMode && (
                  <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13.5 }}>Bulk Entry Subject:</strong>
                        <select style={{ width: 'auto', minWidth: 240 }} value={resSubjectId} onChange={(e) => setResSubjectId(e.target.value)}>
                          {displaySubjects.map((s) => <option key={s.id} value={s.id}>[S{s.semester_number ?? 1}] {s.code} — {s.name}</option>)}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={bulkSaving}
                        onClick={async () => {
                          const subObj = displaySubjects.find((s) => s.id === resSubjectId);
                          if (!subObj) {
                            setToast({ type: 'error', text: 'Select a subject belonging to this examination programme and semester.' });
                            return;
                          }
                          const rowsToUpsert: any[] = [];
                          for (const stu of cycleScopedStudents) {
                            const status = bulkOutcomeDraft[stu.student_id];
                            if (!status) continue;
                            const payload = buildInternalPassFailPayload({
                              status,
                              maxMarks: activeCycleObj.max_marks,
                              passMarks: activeCycleObj.min_pass_marks,
                            });
                            rowsToUpsert.push({
                              exam_cycle_id: activeCycleObj.id,
                              student_id: stu.student_id,
                              subject_id: resSubjectId,
                              internal_marks: payload.internal_marks,
                              external_marks: payload.external_marks,
                              marks_obtained: payload.marks_obtained,
                              max_marks: payload.max_marks,
                              pass_marks: payload.pass_marks,
                              credits: subObj?.credits ?? 4,
                              grade_letter: payload.grade_letter,
                              grade_point: payload.grade_point,
                              status: payload.status,
                              entered_by: profile!.id,
                              updated_at: new Date().toISOString(),
                            });
                          }
                          if (rowsToUpsert.length === 0) {
                            setToast({ type: 'error', text: 'Select PASS, FAIL, or ABSENT for at least one student first.' });
                            return;
                          }
                          setBulkSaving(true);
                          const { error } = await supabase.from('exam_results').upsert(rowsToUpsert, { onConflict: 'exam_cycle_id,student_id,subject_id' });
                          setBulkSaving(false);
                          if (error) setToast({ type: 'error', text: error.message });
                          else {
                            setToast({ type: 'success', text: `Saved ${rowsToUpsert.length} internal PASS/FAIL record(s) in one batch!` });
                            setBulkOutcomeDraft({});
                            await loadAll();
                          }
                        }}
                      >
                        <Save size={14} /> {bulkSaving ? 'Saving Batch...' : 'Save Selected Outcomes'}
                      </button>
                    </div>
                    <div className="erp-table-wrap">
                      <table className="erp-table">
                        <thead><tr><th>Roll / HTN</th><th>Student</th><th>Internal Outcome</th></tr></thead>
                        <tbody>
                          {cycleScopedStudents.map((stu) => {
                            const cur = bulkOutcomeDraft[stu.student_id] || '';
                            return (
                              <tr key={stu.student_id}>
                                <td className="mono">{stu.permanent_htn || stu.roll_no}</td>
                                <td style={{ fontWeight: 600 }}>{stu.full_name}</td>
                                <td>
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {(['pass', 'fail', 'absent'] as const).map((opt) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        className={`btn ${cur === opt ? 'btn-primary' : ''}`}
                                        style={{ padding: '3px 10px', fontSize: 11.5 }}
                                        onClick={() =>
                                          setBulkOutcomeDraft((prev) => ({
                                            ...prev,
                                            [stu.student_id]: prev[stu.student_id] === opt ? '' : opt,
                                          }))
                                        }
                                      >
                                        {opt.toUpperCase()}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="card" style={{ borderColor: 'var(--primary)' }}>
                <h2 style={{ fontSize: 16, marginTop: 0 }}>Sync Backlogs &amp; Auto-Generate Supplementary Hall Tickets 🎟️</h2>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
                  Automatically generates approved Supplementary Hall Tickets (using each student&apos;s Permanent Hall Ticket Number) for every student marked <strong>FAIL</strong> or <strong>ABSENT</strong>. Internal PASS/FAIL rows remain hidden from students. Optionally include the college&apos;s external results website URL to post an announcement link.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    style={{ flex: 1, minWidth: 260 }}
                    type="url"
                    value={resExternalUrl}
                    onChange={(e) => setResExternalUrl(e.target.value)}
                    placeholder="Optional external results website URL (https://results.college.edu)"
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      if (!window.confirm(`Sync internal PASS/FAIL outcomes for "${activeCycleObj.title}" and auto-generate Supplementary Hall Tickets for failed/absent students?`)) return;
                      const { data, error } = await supabase.rpc('publish_exam_results_and_auto_supp', {
                        p_exam_cycle_id: activeCycleObj.id,
                        p_external_url: resExternalUrl.trim() || null,
                        p_auto_generate_supp: true,
                      });
                      if (error) setToast({ type: 'error', text: error.message });
                      else {
                        setToast({
                          type: 'success',
                          text: data?.already_published
                            ? `Backlogs re-synced! Supplementary tickets updated: ${data?.supplementary_hall_tickets_generated || 0}.`
                            : `Synced internal outcomes! Auto-generated ${data?.supplementary_hall_tickets_generated || 0} Supplementary Hall Ticket(s).`,
                        });
                        await loadAll();
                      }
                    }}
                  >
                    <CheckCircle2 size={15} /> Sync Backlogs &amp; Generate Supp Tickets
                  </button>
                </div>
              </div>

              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
                  Internal PASS / FAIL Records ({cycleResults.length}) — Staff View Only
                </div>
                <div className="erp-table-wrap">
                  <table className="erp-table">
                    <thead><tr><th>Roll No</th><th>Student</th><th>Subject</th><th>Outcome</th><th>Backlog / Supp</th><th>Synced</th></tr></thead>
                    <tbody>
                      {cycleResults.length === 0 ? (
                        <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>No internal PASS/FAIL outcomes recorded for this cycle yet.</td></tr>
                      ) : (
                        cycleResults.map((r) => (
                          <tr key={r.id}>
                            <td className="mono">{r.roll_no}</td>
                            <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                            <td>{r.subject}</td>
                            <td>
                              <span className={`badge ${r.status === 'pass' ? 'badge-success' : 'badge-danger'}`}>
                                {r.status.toUpperCase()}
                              </span>
                            </td>
                            <td style={{ fontSize: 12, color: r.status === 'pass' ? 'var(--text-muted)' : 'var(--danger)', fontWeight: r.status === 'pass' ? 400 : 600 }}>
                              {r.status === 'pass' ? 'Cleared' : 'Needs Supplementary'}
                            </td>
                            <td><span className={`badge ${r.is_published ? 'badge-primary' : ''}`}>{r.is_published ? 'Synced' : 'Draft'}</span></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: EXAM CYCLES */}
      {tab === 'cycles' && !previewTicket && !bulkPreviewTickets && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newCycleTitle.trim()) return;
              if (!newCycleProgramId) { setToast({ type: 'error', text: 'Select a programme for the examination cycle.' }); return; }
              if (newCyclePass > newCycleMax) {
                setToast({ type: 'error', text: 'Pass Marks Criteria cannot exceed Max Marks.' });
                return;
              }
              const { error } = await supabase.from('exam_cycles').insert({
                title: newCycleTitle.trim(),
                program_id: newCycleProgramId,
                department_id: newCycleDeptId || programsList.find((p) => p.id === newCycleProgramId)?.department_id || null,
                semester_number: newCycleSemNum === '' ? null : Number(newCycleSemNum),
                semester_label: newCycleSem.trim() || (newCycleSemNum ? `Semester ${newCycleSemNum}` : 'Semester 1'),
                exam_type: newCycleType,
                exam_time: newCycleTime.trim() || '10.00 AM to 12.30 PM',
                max_marks: newCycleMax,
                min_pass_marks: newCyclePass,
                min_internal_pass: newCycleMinInt,
                min_external_pass: newCycleMinExt,
                instructions: newCycleInstr.trim() || branding.default_exam_instructions,
                created_by: profile!.id,
              });
              if (error) setToast({ type: 'error', text: error.message });
              else {
                setToast({ type: 'success', text: `Created exam cycle "${newCycleTitle.trim()}".` });
                setNewCycleTitle('');
                await loadAll();
              }
            }}
            className="card"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}
          >
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Exam Title *</label><input value={newCycleTitle} onChange={(e) => setNewCycleTitle(e.target.value)} placeholder="e.g. Semester 1 Regular Examination" required /></div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Programme *</label>
              <select value={newCycleProgramId} onChange={(e) => {
                const id = e.target.value;
                setNewCycleProgramId(id);
                const selected = programsList.find((p) => p.id === id);
                setNewCycleDeptId(selected?.department_id || '');
                if (selected?.total_semesters && Number(newCycleSemNum) > selected.total_semesters) {
                  setNewCycleSemNum(selected.total_semesters);
                  setNewCycleSem(`Semester ${selected.total_semesters}`);
                }
              }} required>
                <option value="">Select programme</option>
                {programsList.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Department Scope</label>
              <select value={newCycleDeptId} disabled={Boolean(newCycleProgramId)} onChange={(e) => setNewCycleDeptId(e.target.value)}>
                <option value="">All Departments</option>
                {departmentsList.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Semester Scope</label>
              <select
                value={String(newCycleSemNum)}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Number(e.target.value);
                  setNewCycleSemNum(val);
                  if (val !== '') setNewCycleSem(`Semester ${val}`);
                }}
              >
                <option value="">All Semesters</option>
                {semesterScopeOptions.filter((n) => !programsList.find((p) => p.id === newCycleProgramId)?.total_semesters || n <= (programsList.find((p) => p.id === newCycleProgramId)?.total_semesters || 12)).map((n) => <option key={n} value={n}>Semester {n}</option>)}
              </select>
            </div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Semester Label</label><input value={newCycleSem} onChange={(e) => setNewCycleSem(e.target.value)} required /></div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Type</label>
              <select value={newCycleType} onChange={(e) => setNewCycleType(e.target.value as any)}>
                <option value="regular">Regular</option>
                <option value="supplementary">Supplementary</option>
              </select>
            </div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Examination Time</label><input value={newCycleTime} onChange={(e) => setNewCycleTime(e.target.value)} placeholder="10.00 AM to 12.30 PM" /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Max Marks</label><input type="number" min={1} value={newCycleMax} onChange={(e) => setNewCycleMax(Number(e.target.value))} required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Total Pass Marks</label><input type="number" min={0} value={newCyclePass} onChange={(e) => setNewCyclePass(Number(e.target.value))} required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Min Internal Pass (0=Off)</label><input type="number" min={0} value={newCycleMinInt} onChange={(e) => setNewCycleMinInt(Number(e.target.value))} /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Min External Pass (0=Off)</label><input type="number" min={0} value={newCycleMinExt} onChange={(e) => setNewCycleMinExt(Number(e.target.value))} /></div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Exam Instructions (Printed on Hall Ticket)</label>
              <textarea rows={3} value={newCycleInstr} onChange={(e) => setNewCycleInstr(e.target.value)} />
            </div>
            <div><button type="submit" className="btn btn-primary"><Plus size={15} /> Create Exam Cycle</button></div>
          </form>

          {activeCycleObj && allSubjects.length > 0 && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 15 }}>Subject Exam Timetable (Day &amp; Date on Hall Tickets) — {activeCycleObj.title}</strong>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Set the exam date for each subject; Hall Tickets automatically print the exact Day and Date (e.g. Monday 16-02-2026).</div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingDates}
                  onClick={async () => {
                    setSavingDates(true);
                    try {
                      const { error } = await supabase
                        .from('exam_cycles')
                        .update({ subject_dates: subjectDates })
                        .eq('id', activeCycleObj.id);
                      if (error) {
                        setToast({ type: 'error', text: error.message });
                        return;
                      }
                      // Refresh both subjects (including newly added specialization subjects) and dates on existing Hall Tickets in parallel chunks
                      const existingToUpdate = cycleScopedStudents.filter((s) => Boolean(s.ticket_id));
                      let syncFailed = 0;
                      for (let i = 0; i < existingToUpdate.length; i += 10) {
                        const chunk = existingToUpdate.slice(i, i + 10);
                        const chunkRes = await Promise.all(
                          chunk.map((stu) => {
                            const rawSecSubs = stu.class_section_id ? (sectionTeachingMap[stu.class_section_id] || []) : [];
                            const freshRegs = buildRegularSubjectsForStudent({
                              studentDeptId: stu.department_id,
                              studentSpecId: stu.specialization_id,
                              studentSpecIds: stu.specialization_ids,
                              studentProgramId: stu.program_id,
                              studentSemesterNumber: stu.semester_number,
                              cycleDeptId: activeCycleObj.department_id ?? null,
                              cycleProgramId: activeCycleObj.program_id ?? null,
                              cycleSemesterNumber: activeCycleObj.semester_number ?? null,
                              allSubjects,
                              sectionTeachingSubjects: rawSecSubs,
                              subjectDates,
                            });
                            const updSupp = stu.supplementary_subjects.map((s) => ({
                              ...s,
                              exam_date: subjectDates[s.code] || s.exam_date || 'TBA',
                            }));
                            return supabase
                              .from('exam_hall_tickets')
                              .update({ regular_subjects: freshRegs, supplementary_subjects: updSupp, updated_at: new Date().toISOString() })
                              .eq('id', stu.ticket_id!);
                          })
                        );
                        syncFailed += chunkRes.filter((r) => r.error).length;
                      }
                      if (syncFailed > 0) {
                        setToast({ type: 'error', text: `Saved cycle dates, but ${syncFailed} Hall Ticket(s) failed to sync. Please retry.` });
                      } else {
                        setToast({ type: 'success', text: `Subject exam dates & specialization subjects applied to ${existingToUpdate.length} Hall Ticket(s)!` });
                      }
                      await loadAll();
                    } finally {
                      setSavingDates(false);
                    }
                  }}
                >
                  <Save size={14} /> {savingDates ? 'Saving & Syncing...' : 'Save & Apply Dates to Hall Tickets'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {displaySubjects.map((sub) => {
                  const specObj = sub.specialization_id ? specializationsList.find((sp) => sp.id === sub.specialization_id) : null;
                  return (
                  <div key={sub.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary)' }}>{sub.code}</span>
                        <span className="badge" style={{ fontSize: 10, padding: '1px 5px' }}>{specObj ? specObj.code : 'CORE'}</span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.name}</div>
                    </div>
                    <input
                      type="date"
                      style={{ width: 138, padding: '4px 6px', fontSize: 12 }}
                      value={subjectDates[sub.code] || ''}
                      onChange={(e) => setSubjectDates((prev) => ({ ...prev, [sub.code]: e.target.value }))}
                    />
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Exam Title</th><th>Department</th><th>Semester</th><th>Type</th><th>Pass / Max</th><th>Results</th><th>Action</th></tr></thead>
                <tbody>
                  {cycles.map((c) => {
                    const cDept = c.department_id ? departmentsList.find((d) => d.id === c.department_id) : null;
                    return (
                    <tr key={c.id}>
                      <td style={{ fontWeight: 600 }}>{c.title}</td>
                      <td><span className="badge">{cDept ? cDept.code : 'All Depts'}</span></td>
                      <td>{c.semester_label}</td>
                      <td><span className="badge badge-primary">{c.exam_type.toUpperCase()}</span></td>
                      <td className="mono">{c.min_pass_marks} / {c.max_marks}</td>
                      <td><span className={`badge ${c.results_published ? 'badge-success' : 'badge-warn'}`}>{c.results_published ? 'Published' : 'Pending'}</span></td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={c.results_published}
                          title={c.results_published ? 'Published exam cycles cannot be deleted' : 'Delete exam cycle'}
                          style={{ padding: '4px 8px', fontSize: 11.5, opacity: c.results_published ? 0.5 : 1 }}
                          onClick={async () => {
                            if (!window.confirm(`Delete exam cycle "${c.title}" and its hall tickets/results?`)) return;
                            const { error } = await supabase.from('exam_cycles').delete().eq('id', c.id);
                            if (error) setToast({ type: 'error', text: error.message });
                            else {
                              setToast({ type: 'success', text: `Deleted exam cycle "${c.title}".` });
                              await loadAll();
                            }
                          }}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXAMINATION-CELL HALL TICKET SETTINGS — global college identity is Admin-only */}
      {tab === 'branding' && !previewTicket && !bulkPreviewTickets && (
        <form
          className="card no-print"
          style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 820 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const { error } = await supabase.rpc('exam_controller_save_hall_ticket_settings', {
              p_coe_sign_data: branding.coe_sign_data || '',
              p_default_exam_instructions: branding.default_exam_instructions,
              p_hall_ticket_template: template,
            });
            if (error) setToast({ type: 'error', text: error.message });
            else {
              invalidateDbCache(['erp_branding']);
              window.dispatchEvent(new Event('erp-branding-updated'));
              setToast({ type: 'success', text: 'Examination hall-ticket settings saved.' });
            }
          }}
        >
          <h2 style={{ fontSize: 16.5, margin: 0 }}>Examination Hall-Ticket Settings</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>These settings affect examination documents only. College name, logo, principal signature, official stamp and public login branding are managed by the Admin.</p>
          <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Controller of Examinations Signature</div>
            <div style={{ minHeight: 82, display: 'grid', placeItems: 'center', background: '#fff', border: '1px dashed var(--border-strong)', borderRadius: 6, marginBottom: 8 }}>
              {branding.coe_sign_data ? <img src={branding.coe_sign_data} alt="Controller of Examinations signature" style={{ maxHeight: 72, maxWidth: '95%', objectFit: 'contain' }} /> : <span style={{ color: '#64748b', fontSize: 12 }}>No COE signature uploaded</span>}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <label className="btn" style={{ cursor: 'pointer' }}>Upload COE signature
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
                  const input = e.currentTarget;
                  const file = input.files?.[0]; if (!file) return;
                  try { const dataUrl = await compressImageFileToDataUrl(file, 320); setBranding((prev) => ({ ...prev, coe_sign_data: dataUrl })); }
                  catch (err: any) { setToast({ type: 'error', text: err.message }); }
                  input.value = '';
                }} />
              </label>
              {branding.coe_sign_data && <button type="button" className="btn btn-danger" onClick={() => setBranding((prev) => ({ ...prev, coe_sign_data: '' }))}>Clear</button>}
            </div>
          </div>
          <div><label style={{ fontSize: 12, fontWeight: 600 }}>Default Examination Instructions</label><textarea rows={5} value={branding.default_exam_instructions} onChange={(e) => setBranding({ ...branding, default_exam_instructions: e.target.value })} /></div>
          <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Hall Ticket Visual Design Preset</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([
                ['official', 'Official College', '#3b2f8c', 'solid', true],
                ['classic', 'Classic Navy', '#1e3a8a', 'double', true],
                ['modern', 'Modern Teal', '#0f766e', 'solid', true],
                ['university_gold', 'University Maroon', '#7f1d1d', 'double', true],
                ['emerald_crest', 'Emerald Crest', '#065f46', 'solid', true],
                ['minimal_ink', 'Minimal Print-Saver', '#0f172a', 'minimal', false],
              ] as const).map(([key, label, color, border, wm]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn ${template.preset === key ? 'btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '5px 10px' }}
                  onClick={() => setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: key, accentColor: color, borderStyle: border, showWatermark: wm })}
                >
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, display: 'inline-block', marginRight: 5 }} />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div><button type="submit" className="btn btn-primary"><Save size={15} /> Save Hall-Ticket Settings</button></div>
        </form>
      )}

      {/* TAB 5: HALL TICKET TEMPLATE DESIGNER (3 PRESETS + CUSTOM BLANK PAGE) */}
      {tab === 'designer' && !previewTicket && !bulkPreviewTickets && (
        <div className="designer-grid">
          <div className="card no-print" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 15.5, margin: 0 }}>Hall Ticket Designer</h2>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>1. Choose Preset or Blank Custom</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {([
                  ['official', 'Official College (Exact)'],
                  ['classic', 'Classic Formal Navy'],
                  ['modern', 'Modern Clean Teal'],
                  ['compact', 'Compact Official'],
                  ['university_gold', 'University Maroon & Gold'],
                  ['emerald_crest', 'Academic Emerald Crest'],
                  ['minimal_ink', 'Print-Saver Minimal Ink'],
                  ['custom', 'Custom Blank'],
                ] as const).map(([p, lbl]) => (
                  <button
                    key={p}
                    type="button"
                    className={`btn ${template.preset === p ? 'btn-primary' : ''}`}
                    style={{ fontSize: 12, padding: '6px 8px', gridColumn: p === 'official' ? '1 / -1' : undefined }}
                    onClick={() => {
                      if (p === 'official') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'official', borderStyle: 'solid', accentColor: '#3b2f8c' });
                      else if (p === 'classic') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'classic', borderStyle: 'double', accentColor: '#1e3a8a' });
                      else if (p === 'modern') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'modern', borderStyle: 'solid', accentColor: '#0f766e' });
                      else if (p === 'compact') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'compact', borderStyle: 'minimal', fontSize: 11.5, accentColor: '#334155' });
                      else if (p === 'university_gold') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'university_gold', borderStyle: 'double', accentColor: '#7f1d1d', showWatermark: true, watermarkOpacity: 0.08 });
                      else if (p === 'emerald_crest') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'emerald_crest', borderStyle: 'solid', accentColor: '#065f46', showWatermark: true, watermarkOpacity: 0.06 });
                      else if (p === 'minimal_ink') setTemplate({ ...DEFAULT_HALL_TICKET_TEMPLATE, preset: 'minimal_ink', borderStyle: 'minimal', accentColor: '#0f172a', fontSize: 11.5, showWatermark: false });
                      else setTemplate({ ...template, preset: 'custom', sections: template.sections.map((s) => ({ ...s, enabled: false })) });
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Accent Color</label>
                <input type="color" value={template.accentColor} onChange={(e) => setTemplate({ ...template, preset: 'custom', accentColor: e.target.value })} style={{ height: 36, padding: 2 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Border Style</label>
                <select value={template.borderStyle} onChange={(e) => setTemplate({ ...template, preset: 'custom', borderStyle: e.target.value as any })}>
                  <option value="double">Double Formal</option>
                  <option value="solid">Solid Clean</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
                <span>Logo Watermark Opacity</span>
                <span className="mono">{Math.round(template.watermarkOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.25}
                step={0.01}
                value={template.watermarkOpacity}
                onChange={(e) => setTemplate({ ...template, watermarkOpacity: Number(e.target.value), showWatermark: Number(e.target.value) > 0 })}
                style={{ padding: 0 }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>2. Hall Ticket Requirements (Add / Reorder)</span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  onClick={() => setTemplate({ ...template, sections: template.sections.map((s) => ({ ...s, enabled: true })) })}
                >
                  Add All
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {template.sections.map((sec, idx) => (
                  <div key={sec.key} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      style={{ width: 'auto' }}
                      checked={sec.enabled}
                      onChange={(e) => {
                        const next = template.sections.map((x) => (x.key === sec.key ? { ...x, enabled: e.target.checked } : x));
                        setTemplate({ ...template, preset: 'custom', sections: next });
                      }}
                    />
                    <span style={{ flex: 1 }}>{sec.label}</span>
                    <button type="button" className="btn" style={{ padding: '2px 4px' }} disabled={idx === 0} onClick={() => moveSection(idx, -1)}><ArrowUp size={12} /></button>
                    <button type="button" className="btn" style={{ padding: '2px 4px' }} disabled={idx === template.sections.length - 1} onClick={() => moveSection(idx, 1)}><ArrowDown size={12} /></button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={async () => {
                  const { error } = await supabase.rpc('exam_controller_save_hall_ticket_settings', {
                    p_hall_ticket_template: template,
                  });
                  if (error) setToast({ type: 'error', text: error.message });
                  else setToast({ type: 'success', text: 'Custom Hall Ticket template saved for all students!' });
                }}
              >
                <Save size={14} /> Save Layout
              </button>
              <button type="button" className="btn" onClick={() => window.print()}><Printer size={14} /> Print</button>
            </div>
          </div>

          <div>
            <HallTicketSheet data={samplePreviewData} branding={branding} template={template} />
          </div>
        </div>
      )}
    
      {/* TAB 6: EXAM ROOMS & SEATING ALLOCATION */}
      {tab === 'seating' && !previewTicket && !bulkPreviewTickets && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <form
            className="card no-print"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newRoomName.trim()) return;
              if (!Number.isInteger(newRoomCap) || newRoomCap < 1 || newRoomCap > 500) {
                setToast({ type: 'error', text: 'Room capacity must be a whole number from 1 to 500.' });
                return;
              }
              const { error } = await supabase.from('exam_rooms').insert({
                room_name: newRoomName.trim(),
                building: newRoomBldg.trim() || 'Main Block',
                capacity: newRoomCap,
              });
              if (error) setToast({ type: 'error', text: error.message });
              else {
                setToast({ type: 'success', text: `Added exam room "${newRoomName.trim()}".` });
                setNewRoomName('');
                await loadAll();
              }
            }}
          >
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Room Name / No *</label><input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder="e.g. Room 201 / Seminar Hall" required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Block / Floor</label><input value={newRoomBldg} onChange={(e) => setNewRoomBldg(e.target.value)} placeholder="Main Block - 2nd Floor" /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Seat Capacity</label><input type="number" min={1} max={500} value={newRoomCap} onChange={(e) => setNewRoomCap(Number(e.target.value))} required /></div>
            <div><button type="submit" className="btn btn-primary"><Plus size={14} /> Add Exam Room</button></div>
          </form>

          <div className="card no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <strong>Auto-Allocate Seating Plan ({activeCycleObj?.title || 'Select Exam Cycle'})</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                {rooms.length} room(s) · Total Capacity: {rooms.reduce((a, r) => a + r.capacity, 0)} seats · Approved Hall Tickets: {cycleScopedStudents.filter((s) => s.is_approved).length} · Seated: {seating.length}
              </div>
              {(() => {
                const seatedIds = new Set(seating.map((x) => x.student_id));
                const unseated = cycleScopedStudents.filter((s) => s.is_approved && !seatedIds.has(s.student_id));
                return unseated.length > 0 ? (
                  <div style={{ fontSize: 12, color: '#b45309', fontWeight: 600, marginTop: 4 }}>
                    ⚠ {unseated.length} approved student(s) are not yet assigned a seat. Click &ldquo;Auto-Allocate Approved Students&rdquo; to place them.
                  </div>
                ) : null;
              })()}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={allocatingSeats}
                onClick={async () => {
                  if (!selectedCycleId) { setToast({ type: 'error', text: 'Select an Exam Cycle first.' }); return; }
                  if (rooms.length === 0) { setToast({ type: 'error', text: 'Add at least one Exam Room first.' }); return; }
                  const approvedCountInCycle = cycleScopedStudents.filter((s) => s.is_approved).length;
                  if (approvedCountInCycle === 0) { setToast({ type: 'error', text: 'No approved Hall Tickets to allocate yet.' }); return; }
                  setAllocatingSeats(true);
                  try {
                    const res = await syncSeatingForCycle(selectedCycleId);
                    if (res.error) {
                      setToast({ type: 'error', text: res.error });
                    } else {
                      setSelectedRoomId('all');
                      setToast({
                        type: res.capacityFull ? 'error' : 'success',
                        text: res.capacityFull
                          ? `Allocated ${res.allocated} of ${res.totalApproved} approved student(s). Add more exam rooms for the remaining ${res.totalApproved - res.allocated} student(s).`
                          : `Allocated all ${res.allocated} approved student(s) across exam rooms!`,
                      });
                      await loadAll();
                    }
                  } finally {
                    setAllocatingSeats(false);
                  }
                }}
              >
                <CheckCircle2 size={14} /> {allocatingSeats ? 'Allocating...' : 'Auto-Allocate Approved Students'}
              </button>
              <button type="button" className="btn" onClick={() => window.print()}>
                <Printer size={14} /> Print Room Attendance Sheet
              </button>
              {seating.length > 0 && selectedCycleId && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={allocatingSeats}
                  onClick={async () => {
                    if (!window.confirm(`Clear all ${seating.length} seat allocation(s) for this exam cycle so you can re-allocate rooms?`)) return;
                    setAllocatingSeats(true);
                    try {
                      const { error } = await supabase.from('exam_seating_allocations').delete().eq('exam_cycle_id', selectedCycleId);
                      if (error) setToast({ type: 'error', text: error.message });
                      else {
                        setToast({ type: 'success', text: 'Cleared all room seat allocations for this exam cycle.' });
                        await loadAll();
                      }
                    } finally {
                      setAllocatingSeats(false);
                    }
                  }}
                >
                  Clear Seating
                </button>
              )}
            </div>
          </div>

          {rooms.length > 0 && (
            <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {rooms.map((rm) => {
                const occ = seating.filter((x) => x.room_id === rm.id).length;
                const pct = rm.capacity > 0 ? Math.min(100, Math.round((occ / rm.capacity) * 100)) : 0;
                const active = selectedRoomId === rm.id;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    className="card"
                    onClick={() => setSelectedRoomId(active ? 'all' : rm.id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      borderColor: active ? 'var(--primary)' : undefined,
                      boxShadow: active ? '0 0 0 2px var(--primary-soft)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{rm.room_name}</strong>
                      <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{occ}/{rm.capacity}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{rm.building}</div>
                    <div style={{ height: 5, borderRadius: 99, background: 'var(--border)', marginTop: 8, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: pct >= 100 ? 'var(--danger)' : 'var(--primary)', transition: 'width 0.2s' }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="card seating-print-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="print-only" style={{ padding: '0 0 10px 0', borderBottom: '2px solid #0f172a', marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 800, textTransform: 'uppercase' }}>{branding.college_name || 'College ERP'}</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>
                Room-Wise Seating &amp; Invigilator Attendance Sheet — {activeCycleObj?.title || 'Examination'}
              </div>
              <div style={{ fontSize: 10.5, color: '#334155', marginTop: 2 }}>
                Room Filter: {selectedRoomId === 'all' ? 'All Rooms' : (rooms.find((r) => r.id === selectedRoomId)?.room_name || 'Selected Room')} · Total Seated: {seating.filter((x) => selectedRoomId === 'all' || x.room_id === selectedRoomId).length}
              </div>
            </div>
            <div className="no-print" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong>Room-Wise Seating &amp; Invigilator Attendance Sheet ({seating.filter((x) => selectedRoomId === 'all' || x.room_id === selectedRoomId).length})</strong>
              <select style={{ width: 'auto', minWidth: 180 }} value={selectedRoomId} onChange={(e) => setSelectedRoomId(e.target.value)}>
                <option value="all">All Rooms</option>
                {rooms.map((rm) => <option key={rm.id} value={rm.id}>{rm.room_name} ({rm.building})</option>)}
              </select>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr><th>Room</th><th>Seat No</th><th>Hall Ticket / Roll No</th><th>Student Name</th><th>Answer Booklet No</th><th>Student Signature</th></tr>
                </thead>
                <tbody>
                  {seating.filter((x) => selectedRoomId === 'all' || x.room_id === selectedRoomId).length === 0 ? (
                    <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>No seating allocated yet. Add rooms and click Auto-Allocate Approved Students.</td></tr>
                  ) : (
                    seating
                      .filter((x) => selectedRoomId === 'all' || x.room_id === selectedRoomId)
                      .map((row) => (
                        <tr key={row.id}>
                          <td style={{ fontWeight: 600 }}>{row.room_name}</td>
                          <td className="mono">{row.seat_no}</td>
                          <td className="mono">{row.hall_ticket_no} / {row.roll_no}</td>
                          <td style={{ fontWeight: 600 }}>{row.student_name}</td>
                          <td style={{ minWidth: 110 }} />
                          <td style={{ minWidth: 120 }} />
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    
      {/* TAB 7: REVALUATION (OFF BY DEFAULT — ADMIN-ONLY TOGGLE, NO PAYMENT WORKFLOW) */}
      {tab === 'revaluation' && !previewTicket && !bulkPreviewTickets && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderColor: revaluationEnabled ? 'var(--success)' : 'var(--border)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15 }}>Re-Evaluation Feature Status</strong>
                <span className={`badge ${revaluationEnabled ? 'badge-success' : 'badge-warn'}`}>
                  {revaluationEnabled ? 'ENABLED' : 'DISABLED (Default)'}
                </span>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '4px 0 0' }}>
                Re-evaluation is kept <strong>OFF by default</strong> (database trigger blocks new requests while disabled). There is no external payment workflow in the ERP.
              </p>
            </div>
            {canToggleRevaluation(profile?.role) ? (
              <button
                type="button"
                className={`btn ${revaluationEnabled ? 'btn-danger' : 'btn-primary'}`}
                disabled={togglingReval}
                onClick={async () => {
                  setTogglingReval(true);
                  const nextState = !revaluationEnabled;
                  const { error } = await supabase.rpc('admin_set_revaluation_enabled', { p_enabled: nextState });
                  setTogglingReval(false);
                  if (error) setToast({ type: 'error', text: error.message });
                  else {
                    setRevaluationEnabled(nextState);
                    setToast({
                      type: 'success',
                      text: nextState ? 'Re-evaluation enabled by Admin.' : 'Re-evaluation disabled by Admin.',
                    });
                  }
                }}
              >
                {togglingReval ? 'Updating...' : revaluationEnabled ? 'Disable Re-Evaluation' : 'Enable Re-Evaluation (Admin)'}
              </button>
            ) : (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Only College Admin can enable or disable re-evaluation.</span>
            )}
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
              Re-Evaluation Records ({revalQueue.length})
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Student</th><th>Subject</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {revalQueue.length === 0 ? (
                    <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No re-evaluation requests recorded.</td></tr>
                  ) : (
                    revalQueue.map((rv) => (
                      <tr key={rv.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{rv.student_name}</div>
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{rv.roll_no}</div>
                        </td>
                        <td>{rv.subject}</td>
                        <td>{rv.reason}</td>
                        <td>
                          <span className={`badge ${rv.status === 'approved' ? 'badge-success' : rv.status === 'rejected' ? 'badge-danger' : 'badge-warn'}`}>
                            {rv.status.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          {(rv.status === 'pending' || rv.status === 'payment_verified') && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '4px 9px', fontSize: 12 }}
                                onClick={async () => {
                                  const rem = window.prompt('Audit remark for marking PASS after re-evaluation:', 'Updated to PASS after re-evaluation') || '';
                                  const { error } = await supabase.rpc('review_revaluation_request', {
                                    p_request_id: rv.id,
                                    p_decision: 'approved',
                                    p_new_total: rv.pass_marks,
                                    p_new_grade: 'PASS',
                                    p_new_gp: 0,
                                    p_new_status: 'pass',
                                    p_remarks: rem,
                                  });
                                  if (error) setToast({ type: 'error', text: error.message });
                                  else {
                                    setToast({ type: 'success', text: 'Re-evaluation approved and internal status updated to PASS.' });
                                    await loadAll();
                                  }
                                }}
                              >
                                Approve (PASS)
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: '4px 9px', fontSize: 12 }}
                                onClick={async () => {
                                  const rem = window.prompt('Reason for no change / rejection:', 'No change after re-evaluation');
                                  if (rem === null) return;
                                  const { error } = await supabase.rpc('review_revaluation_request', {
                                    p_request_id: rv.id,
                                    p_decision: 'rejected',
                                    p_remarks: rem,
                                  });
                                  if (error) setToast({ type: 'error', text: error.message });
                                  else {
                                    setToast({ type: 'success', text: 'Re-evaluation closed (no change).' });
                                    await loadAll();
                                  }
                                }}
                              >
                                No Change
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
