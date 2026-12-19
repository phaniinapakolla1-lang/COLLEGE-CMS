import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Edit3, ExternalLink, Plus, UserX, UserPlus, X, Search, CheckCircle2, Clock3, AlertCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchAllRows, isDemoProfile, supabase, supabaseSignUpOnly } from '../../lib/supabase';
import { AccountStatus, UserRole } from '../../types/erp';

const isMissingRpc = (error: any, functionName: string) => {
  const message = String(error?.message || '').toLowerCase();
  return error?.code === 'PGRST202' || error?.code === '42883' ||
    (message.includes(functionName.toLowerCase()) && /could not find|does not exist|schema cache|unknown function/.test(message));
};

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: AccountStatus;
  department_id: string | null;
  program_id: string | null;
  college_code_id?: string | null;
  batch_id?: string | null;
  roll_no?: string | null;
  class_section_label?: string | null;
  admission_type?: 'direct' | 'tg_icet';
  icet_hall_ticket_number?: string | null;
  icet_rank?: number | null;
  batch_label?: string | null;
  academic_status?: 'active' | 'detained' | 'completed_with_backlog' | 'passed_out' | 'discontinued' | null;
  college_code_label?: string | null;
  class_section_id: string | null;
  enrolledClass?: string;
  semester_number?: number | null;
  section_code?: string | null;
  specialization_id: string | null;
  specialization_ids: string[];
  custom_role_id: string | null;
  gender: string;
  dob: string;
  address: string;
  avatar_icon: string;
}

export const AdminUsersPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [searchParams, setSearchParams] = useSearchParams();
  const [pending, setPending] = useState<Array<{ id: string; name: string; email: string; requested: string }>>(
    demo
      ? [
          { id: 'u1', name: 'Riya Patel', email: 'riya.patel@college.edu', requested: 'student' },
          { id: 'u2', name: 'Dr. Vikram Sen', email: 'vikram.sen@college.edu', requested: 'faculty' },
        ]
      : []
  );
  const [pendingDecisionId, setPendingDecisionId] = useState('');
  const [pendingSearch, setPendingSearch] = useState('');
  const [pendingRoleFilter, setPendingRoleFilter] = useState<'all' | UserRole>('all');
  const [allUsers, setAllUsers] = useState<AdminUserRow[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [programs, setPrograms] = useState<Array<{ id: string; department_id: string; code: string; name: string; is_active: boolean }>>([]);
  const [specializations, setSpecializations] = useState<Array<{ id: string; department_id: string; program_id?: string | null; code: string; name: string }>>([]);
  const [newSpecIds, setNewSpecIds] = useState<string[]>([]);
  const [newAdmYear, setNewAdmYear] = useState(String(new Date().getFullYear()));
  const [editSpecIds, setEditSpecIds] = useState<string[]>([]);
  const [editAdmYear, setEditAdmYear] = useState(String(new Date().getFullYear()));
  const [admYearMap, setAdmYearMap] = useState<Record<string, number>>({});
  const [collegeCodes, setCollegeCodes] = useState<Array<{ id: string; code: string; numeric_code: string | null; name: string; is_active: boolean }>>([]);
  const [sections, setSections] = useState<Array<{ id: string; label: string; programId: string; departmentId: string; collegeCodeId: string | null; collegeCodeLabel: string; batchId?: string | null }>>([]);
  const [deptCollegeMap, setDeptCollegeMap] = useState<Record<string, string[]>>({});
  const [semesters, setSemesters] = useState<Array<{ number: number; label: string; is_active: boolean }>>([]);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [enrollSectionId, setEnrollSectionId] = useState('');
  const [csvNotice, setCsvNotice] = useState('');
  const [usersLoading, setUsersLoading] = useState(!demo);
  const [rollMap, setRollMap] = useState<Record<string, string>>({});
  const [deptDraft, setDeptDraft] = useState<Record<string, string>>({});
  const [rollDraft, setRollDraft] = useState<Record<string, string>>({});
  const [roleDraft, setRoleDraft] = useState<Record<string, UserRole>>({});
  const [semDraft, setSemDraft] = useState<Record<string, string>>({});
  const [progDraft, setProgDraft] = useState<Record<string, string>>({});
  const [customRoleDraft, setCustomRoleDraft] = useState<Record<string, string>>({});
  const [customRoles, setCustomRoles] = useState<Array<{ id: string; name: string; base_portal: UserRole; description: string }>>([]);
  const [showRolesPanel, setShowRolesPanel] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleBase, setNewRoleBase] = useState<UserRole>('faculty');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  // Directory Search & Filter (Separated Students View vs Faculty & Staff View)
  const [directoryTab, setDirectoryTab] = useState<'students' | 'faculty'>('students');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [collegeCodeFilter, setCollegeCodeFilter] = useState<string>('');
  const [collegeCodeIdFilter, setCollegeCodeIdFilter] = useState<string>('all');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [academicStatusFilter, setAcademicStatusFilter] = useState<'all' | 'active' | 'detained' | 'completed_with_backlog' | 'passed_out' | 'discontinued'>('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [pendingDrafts, setPendingDrafts] = useState<Record<string, { collegeCodeId: string; deptId: string; programId: string; batchId: string; sectionId: string; rollNo: string; empId: string }>>({});
  const [selectedPendingIds, setSelectedPendingIds] = useState<Set<string>>(new Set());
  const [bulkApproveBusy, setBulkApproveBusy] = useState(false);
  const [selectedStudentDirIds, setSelectedStudentDirIds] = useState<Set<string>>(new Set());
  const [dirBulkCcId, setDirBulkCcId] = useState('');
  const [dirBulkProgId, setDirBulkProgId] = useState('');
  const [dirBulkBatchId, setDirBulkBatchId] = useState('');
  const [dirBulkSecId, setDirBulkSecId] = useState('');
  const [studentDirSort, setStudentDirSort] = useState<'roll_no' | 'name'>('roll_no');
  const [dirBulkPickCount, setDirBulkPickCount] = useState<number>(60);
  const [dirBulkBusy, setDirBulkBusy] = useState(false);
  const [studentViewMode, setStudentViewMode] = useState<'by_batch' | 'flat'>('by_batch');
  const [batchSecFilter, setBatchSecFilter] = useState<Record<string, string>>({});
  const [batchAssignTarget, setBatchAssignTarget] = useState<Record<string, string>>({});
  const [rowQuickSecDraft, setRowQuickSecDraft] = useState<Record<string, string>>({});
  const [noBatchTargetBatchId, setNoBatchTargetBatchId] = useState('');
  const [noBatchTargetSecId, setNoBatchTargetSecId] = useState('');

  // Add User Modal state
  const [showAddModal, setShowAddModal] = useState(searchParams.get('action') === 'add');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkCollegeCodeId, setBulkCollegeCodeId] = useState('');
  const [bulkProgramId, setBulkProgramId] = useState('');
  const [bulkSectionId, setBulkSectionId] = useState('');
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [activeBatches, setActiveBatches] = useState<Array<{ id: string; program_id: string; college_code_id?: string | null; label: string; start_year: number }>>([]);
  const [bulkPreview, setBulkPreview] = useState<Array<{ row: number; full_name: string; email: string; password: string; roll_no: string; mobile: string; error: string }>>([]);
  const [addBusy, setAddBusy] = useState(false);
  const [pendingAdminFinalizeUserId, setPendingAdminFinalizeUserId] = useState('');
  const [pendingAdminFinalizeEmail, setPendingAdminFinalizeEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [newStatus, setNewStatus] = useState<AccountStatus>('approved');
  const [newCollegeCodeId, setNewCollegeCodeId] = useState('');
  const [newDeptId, setNewDeptId] = useState('');
  const [newProgramId, setNewProgramId] = useState('');
  const [newBatchId, setNewBatchId] = useState('');
  const [newRollNo, setNewRollNo] = useState('');
  const [newAdmissionType, setNewAdmissionType] = useState<'direct' | 'tg_icet'>('direct');
  const [newIcetHallTicket, setNewIcetHallTicket] = useState('');
  const [newIcetRank, setNewIcetRank] = useState('');
  const [newSectionId, setNewSectionId] = useState('');
  const [newGender, setNewGender] = useState('');
  const [newDob, setNewDob] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newEmpId, setNewEmpId] = useState('');
  const [newDesig, setNewDesig] = useState('Assistant Professor');

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editStatus, setEditStatus] = useState<AccountStatus>('approved');
  const [editCollegeCodeId, setEditCollegeCodeId] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editProgramId, setEditProgramId] = useState('');
  const [editBatchId, setEditBatchId] = useState('');
  const [editAdmissionType, setEditAdmissionType] = useState<'direct' | 'tg_icet'>('direct');
  const [editIcetHallTicket, setEditIcetHallTicket] = useState('');
  const [editIcetRank, setEditIcetRank] = useState('');
  const [editRollNo, setEditRollNo] = useState('');
  const [editSectionId, setEditSectionId] = useState('');
  const [editSemNum, setEditSemNum] = useState('');
  const [editSectionCode, setEditSectionCode] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEmpId, setEditEmpId] = useState('');
  const [editDesig, setEditDesig] = useState('Assistant Professor');
  const [facMap, setFacMap] = useState<Record<string, { employee_id: string; designation: string }>>({});

  const loadUsers = async () => {
    if (demo) return;
    setUsersLoading(true);
    try {
    const userQueryResults = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role').eq('status', 'pending').order('created_at', { ascending: false }),
      fetchAllRows((from, to) => supabase.from('profiles').select('id, full_name, email, mobile, role, status, department_id, specialization_id, custom_role_id, gender, dob, address, avatar_icon').neq('status', 'pending').order('full_name').range(from, to)),
      supabase.from('departments').select('id, code, name').order('code'),
      supabase.from('programs').select('id, department_id, code, name, is_active').order('name'),
      supabase.from('class_sections').select('id, name, section_code, program_id, college_code_id, batch_id, college_codes(code, numeric_code), programs(department_id, code, name), semesters(label)').order('name'),
      fetchAllRows((from, to) => supabase.from('enrollments').select('student_id, class_section_id, class_sections(program_id, college_code_id, college_codes(code, numeric_code), programs(code), name, section_code, semesters(number, label))').eq('is_active', true).range(from, to)),
      fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, admission_year, program_id, college_code_id, batch_id, academic_status, admission_type, icet_hall_ticket_number, icet_rank').range(from, to)),
      supabase.from('specializations').select('id, department_id, program_id, code, name').order('name'),
      fetchAllRows((from, to) => supabase.from('faculty_profiles').select('user_id, employee_id, designation').range(from, to)),
      supabase.from('custom_roles').select('id, name, base_portal, description').order('name'),
      supabase.from('semesters').select('number, label, is_active').order('number'),
      fetchAllRows((from, to) => supabase.from('student_specializations').select('student_id, specialization_id').range(from, to)),
      supabase.from('college_codes').select('id, code, numeric_code, name, is_active').order('code'),
      supabase.from('batches').select('id, program_id, college_code_id, label, start_year, status').order('start_year', { ascending: false }),
      supabase.from('department_college_codes').select('department_id, college_code_id'),
    ]);
    let rollsRes: any = userQueryResults[6];
    if (rollsRes.error) {
      // Fallback if migration 060 (batch_id / academic_status) has not been run yet
      rollsRes = await fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, admission_year, program_id, college_code_id').range(from, to));
    }
    const coreFailed = [userQueryResults[0], userQueryResults[1], userQueryResults[2], userQueryResults[3], userQueryResults[4], userQueryResults[5]].find((r) => r.error);
    if (coreFailed?.error) throw coreFailed.error;
    const [{ data: pend }, { data: users }, { data: depts }, { data: progs }, { data: secs }, { data: enrs }, , { data: specRows }, { data: facRows }, { data: crRows }, { data: semRows }, stuSpecRes, { data: ccRows }, batchResPrimary, dccRes] = userQueryResults;
    const rolls = rollsRes.data || [];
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


    let batchRows = batchResPrimary.data;
    if (batchResPrimary.error) {
      const fb = await supabase.from('batches').select('id, program_id, label, start_year, status').order('start_year', { ascending: false });
      batchRows = fb.data as any;
    }
    if (!dccRes.error && Array.isArray(dccRes.data)) {
      const dcm: Record<string, string[]> = {};
      for (const row of dccRes.data as any[]) {
        if (!row.department_id || !row.college_code_id) continue;
        dcm[row.department_id] = [...(dcm[row.department_id] || []), row.college_code_id];
      }
      setDeptCollegeMap(dcm);
    }
    setActiveBatches(((batchRows || []) as any[]).filter((b) => b.status === 'active'));
    const ccList = (ccRows || []) as Array<{ id: string; code: string; numeric_code: string | null; name: string; is_active: boolean }>;
    setCollegeCodes(ccList);
    const ccLabelById = Object.fromEntries(ccList.map((c) => [c.id, `${c.code}${c.numeric_code ? `-${c.numeric_code}` : ''}`]));

    const rm = Object.fromEntries((rolls || []).map((r: any) => [r.user_id, r.roll_no]));
    const programMap = Object.fromEntries((rolls || []).map((r: any) => [r.user_id, r.program_id || null]));
    const stuCollegeCodeMap = Object.fromEntries((rolls || []).map((r: any) => [r.user_id, r.college_code_id || null]));
    // Optional fields are absent in legacy-schema fallback queries; keep defaults safe.
    const stuBatchMap = Object.fromEntries((rolls || []).map((r: any) => [r.user_id, r.batch_id || null]));
    const admissionMap = Object.fromEntries((rolls || []).map((r: any) => [r.user_id, {
      admission_type: r.admission_type || 'direct',
      icet_hall_ticket_number: r.icet_hall_ticket_number || null,
      icet_rank: r.icet_rank ?? null,
    }]));
    setAdmYearMap(Object.fromEntries((rolls || []).map((r: any) => [r.user_id, Number(r.admission_year || new Date().getFullYear())])));
    if (specRows) setSpecializations(specRows as any[]);
    if (crRows) setCustomRoles(crRows as any[]);
    if (semRows) {
      const byNum = new Map<number, { number: number; label: string; is_active: boolean }>();
      (semRows as any[]).forEach((s) => {
        const num = Number(s.number);
        const existing = byNum.get(num);
        if (!existing || (!existing.is_active && s.is_active)) {
          byNum.set(num, { number: num, label: s.label || `Semester ${num}`, is_active: Boolean(s.is_active) });
        }
      });
      setSemesters(Array.from(byNum.values()).sort((a, b) => a.number - b.number));
    }
    setFacMap(Object.fromEntries((facRows || []).map((f: any) => [f.user_id, { employee_id: f.employee_id, designation: f.designation }])));
    setRollMap(rm);
    setRollDraft(rm);
    if (pend) setPending(pend.map((u: any) => ({ id: u.id, name: u.full_name, email: u.email, requested: u.role })));

    const enrMap: Record<string, { label: string; sectionId: string; programId: string | null; collegeCodeId: string | null; collegeCodeLabel: string; semesterNumber: number | null; sectionCode: string | null }> = {};
    (enrs || []).forEach((e: any) => {
      if (e.class_sections) {
        const ccTxt = e.class_sections.college_codes?.code
          ? `${e.class_sections.college_codes.code}${e.class_sections.college_codes.numeric_code ? `-${e.class_sections.college_codes.numeric_code}` : ''}`
          : '';
        const pCode = e.class_sections.programs?.code || '';
        enrMap[e.student_id] = {
          sectionId: e.class_section_id,
          programId: e.class_sections.program_id || null,
          collegeCodeId: e.class_sections.college_code_id || null,
          collegeCodeLabel: ccTxt,
          label: `${ccTxt ? `[${ccTxt}] ` : ''}${pCode ? `${pCode} · ` : ''}${e.class_sections.name} · Sec ${e.class_sections.section_code}${e.class_sections.semesters?.label ? ` (${e.class_sections.semesters.label})` : ''}`,
          semesterNumber: e.class_sections.semesters?.number ?? null,
          sectionCode: e.class_sections.section_code ?? null,
        };
      }
    });

    if (users) {
      const mapped: AdminUserRow[] = users.map((u: any) => ({
        id: u.id,
        name: u.full_name,
        email: u.email,
        mobile: u.mobile || '',
        role: u.role,
        status: u.status,
        department_id: u.department_id,
        program_id: programMap[u.id] || enrMap[u.id]?.programId || null,
        college_code_id: stuCollegeCodeMap[u.id] || enrMap[u.id]?.collegeCodeId || null,
        batch_id: stuBatchMap[u.id] || null,
        roll_no: rm[u.id] || null,
        class_section_label: enrMap[u.id]?.label || null,
        admission_type: admissionMap[u.id]?.admission_type || 'direct',
        icet_hall_ticket_number: admissionMap[u.id]?.icet_hall_ticket_number || null,
        icet_rank: admissionMap[u.id]?.icet_rank ?? null,
        college_code_label: enrMap[u.id]?.collegeCodeLabel || (stuCollegeCodeMap[u.id] ? ccLabelById[stuCollegeCodeMap[u.id]] || '' : ''),
        specialization_id: u.specialization_id || null,
        specialization_ids:
          stuSpecMap[u.id] && stuSpecMap[u.id].length > 0
            ? stuSpecMap[u.id]
            : u.specialization_id
            ? [u.specialization_id]
            : [],
        custom_role_id: u.custom_role_id || null,
        class_section_id: enrMap[u.id]?.sectionId || null,
        enrolledClass: enrMap[u.id]?.label,
        semester_number: enrMap[u.id]?.semesterNumber ?? null,
        section_code: enrMap[u.id]?.sectionCode ?? null,
        gender: u.gender || '',
        dob: u.dob || '',
        address: u.address || '',
        avatar_icon: u.avatar_icon || '🎓',
      }));
      setAllUsers(mapped);
      setDeptDraft(Object.fromEntries(mapped.map((u) => [u.id, u.department_id || ''])));
      setRoleDraft(Object.fromEntries(mapped.map((u) => [u.id, u.role])));
      setCustomRoleDraft(Object.fromEntries(mapped.map((u) => [u.id, u.custom_role_id || ''])));
      const firstStu = mapped.find((u) => u.role === 'student' && u.status === 'approved');
      if (firstStu && !enrollStudentId) setEnrollStudentId(firstStu.id);
    }
    if (depts) setDepartments(depts);
    if (progs) setPrograms(progs.map((p: any) => ({ ...p, is_active: p.is_active !== false })));
    if (secs) {
      const mappedSecs = secs.map((s: any) => {
        const ccTxt = s.college_codes?.code ? `${s.college_codes.code}${s.college_codes.numeric_code ? `-${s.college_codes.numeric_code}` : ''}` : '';
        return {
          id: s.id,
          programId: s.program_id,
          departmentId: s.programs?.department_id || '',
          collegeCodeId: s.college_code_id || null,
          batchId: s.batch_id || null,
          collegeCodeLabel: ccTxt,
          label: `${ccTxt ? `[${ccTxt}] ` : ''}${s.programs?.code ? `${s.programs.code} · ` : ''}${s.name} · Sec ${s.section_code}${s.semesters?.label ? ` (${s.semesters.label})` : ''}`,
        };
      });
      setSections(mappedSecs);
      if (mappedSecs.length > 0 && !enrollSectionId) setEnrollSectionId(mappedSecs[0].id);
    }
    } catch (error: any) {
      setCsvNotice(`Admin data could not be loaded: ${error?.message || 'Check your connection and retry.'}`);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [demo]);

  useEffect(() => {
    if (searchParams.get('action') === 'add') setShowAddModal(true);
  }, [searchParams]);

  const getPendingDraft = (id: string) =>
    pendingDrafts[id] || { collegeCodeId: '', deptId: '', programId: '', batchId: '', sectionId: '', rollNo: '', empId: '' };

  const setPendingDraftField = (id: string, patch: Partial<{ collegeCodeId: string; deptId: string; programId: string; batchId: string; sectionId: string; rollNo: string; empId: string }>) => {
    setPendingDrafts((prev) => ({
      ...prev,
      [id]: { ...getPendingDraft(id), ...patch },
    }));
  };

  const approveOrRejectOne = async (id: string, status: 'approved' | 'rejected', role: string) => {
    const d = getPendingDraft(id);
    const { error } = await supabase.rpc('admin_approve_pending_user_v59', {
      p_user_id: id,
      p_decision: status,
      p_role: role as UserRole,
      p_college_code_id: d.collegeCodeId || null,
      p_department_id: d.deptId || null,
      p_program_id: d.programId || null,
      p_batch_id: d.batchId || null,
      p_class_section_id: d.sectionId || null,
      p_roll_no: d.rollNo.trim() || null,
      p_employee_id: d.empId.trim() || null,
    });
    if (error && isMissingRpc(error, 'admin_approve_pending_user_v59')) {
      const fb = await supabase.rpc('admin_review_registration_v55', {
        p_user_id: id,
        p_decision: status,
        p_role: role as UserRole,
      });
      if (fb.error) throw fb.error;
      if (status === 'approved') {
        const effDept = d.deptId || (d.programId ? programs.find((pr) => pr.id === d.programId)?.department_id || null : null);
        if (effDept) {
          const { error: dErr } = await supabase.from('profiles').update({ department_id: effDept }).eq('id', id);
          if (dErr) throw dErr;
        }
        if (role === 'student') {
          const approvalRollNo = (d.rollNo.trim() || `TEMP-${id.replace(/-/g, '').slice(0, 8)}`).toUpperCase();
          const spPayload: Record<string, any> = {
            user_id: id,
            roll_no: approvalRollNo,
            student_code: approvalRollNo,
            admission_year: activeBatches.find((b) => b.id === d.batchId)?.start_year || new Date().getFullYear(),
          };
          if (d.collegeCodeId) spPayload.college_code_id = d.collegeCodeId;
          if (d.programId) spPayload.program_id = d.programId;
          if (d.batchId) spPayload.batch_id = d.batchId;
          const { error: spErr } = await supabase.from('student_profiles').upsert(spPayload, { onConflict: 'user_id' });
          if (spErr) throw spErr;
          if (d.sectionId) {
            const { error: eErr } = await supabase.rpc('admin_enroll_student_section', { p_student_id: id, p_class_section_id: d.sectionId });
            if (eErr) throw eErr;
          }
        } else if ((role === 'faculty' || role === 'hod') && d.empId.trim()) {
          const { error: fpErr } = await supabase.from('faculty_profiles').upsert({ user_id: id, employee_id: d.empId.trim() }, { onConflict: 'user_id' });
          if (fpErr) throw fpErr;
        }
      }
    } else if (error) {
      throw error;
    }
  };

  const handleDecision = async (id: string, status: 'approved' | 'rejected', role: string) => {
    if (pendingDecisionId) return;
    if (demo) {
      setPending((p) => p.filter((x) => x.id !== id));
      setCsvNotice(`Demo preview: registration ${status}. No live account was changed.`);
      return;
    }
    setPendingDecisionId(id);
    try {
      await approveOrRejectOne(id, status, role);
      setSelectedPendingIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      setCsvNotice(`Registration ${status} and profile data stored successfully.`);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Could not review registration: ${err?.message || 'Please try again.'}`);
    } finally {
      setPendingDecisionId('');
    }
  };

  const handleBulkPendingDecision = async (status: 'approved' | 'rejected') => {
    if (selectedPendingIds.size === 0 || bulkApproveBusy) return;
    if (status === 'rejected' && !window.confirm('Reject ' + selectedPendingIds.size + ' selected registration request(s)?')) return;
    if (demo) {
      setPending((p) => p.filter((x) => !selectedPendingIds.has(x.id)));
      setSelectedPendingIds(new Set());
      setCsvNotice(`Demo preview: bulk ${status}.`);
      return;
    }
    setBulkApproveBusy(true);
    let ok = 0;
    let fail = 0;
    const failedIds: string[] = [];
    try {
      for (const pid of [...selectedPendingIds]) {
        const row = pending.find((x) => x.id === pid);
        if (!row) continue;
        try {
          await approveOrRejectOne(pid, status, row.requested);
          ok++;
        } catch {
          fail++;
          failedIds.push(pid);
        }
      }
      setSelectedPendingIds(new Set(failedIds));
      setCsvNotice(`Bulk ${status}: ${ok} succeeded${fail ? `, ${fail} failed. Failed requests remain selected for review and retry` : ''}.`);
      await loadUsers();
    } finally {
      setBulkApproveBusy(false);
    }
  };

  const handleBulkAssignDirectoryStudents = async () => {
    if (selectedStudentDirIds.size === 0 || dirBulkBusy || demo) return;
    if (!dirBulkCcId && !dirBulkProgId && !dirBulkBatchId && !dirBulkSecId) {
      setCsvNotice('Select at least one field (College Code, Programme, Batch, or Section) to assign.');
      return;
    }
    setDirBulkBusy(true);
    try {
      const ids = [...selectedStudentDirIds];
      const progObj = programs.find((pr) => pr.id === dirBulkProgId);
      const { error } = await supabase.rpc('admin_bulk_assign_students_v59', {
        p_student_ids: ids,
        p_college_code_id: dirBulkCcId || null,
        p_department_id: progObj?.department_id || null,
        p_program_id: dirBulkProgId || null,
        p_batch_id: dirBulkBatchId || null,
        p_class_section_id: dirBulkSecId || null,
      });
      if (error && isMissingRpc(error, 'admin_bulk_assign_students_v59')) {
        // Compatibility fallback only when migration 071 is genuinely absent.
        const batchObj = activeBatches.find((b) => b.id === dirBulkBatchId);
        const effDeptId = progObj?.department_id || null;
        for (const sid of ids) {
          if (effDeptId) {
            const { error: depErr } = await supabase.from('profiles').update({ department_id: effDeptId }).eq('id', sid); if (depErr) throw depErr;
          }
          const spPatch: Record<string, any> = {
            user_id: sid,
            roll_no: rollMap[sid] || `TEMP-${sid.replace(/-/g, '').slice(0, 8)}`,
            admission_year: batchObj?.start_year || admYearMap[sid] || new Date().getFullYear(),
          };
          if (dirBulkCcId) spPatch.college_code_id = dirBulkCcId;
          if (dirBulkProgId) spPatch.program_id = dirBulkProgId;
          if (dirBulkBatchId) spPatch.batch_id = dirBulkBatchId;
          const { error: uErr } = await supabase.from('student_profiles').upsert(spPatch, { onConflict: 'user_id' });
          if (uErr) throw uErr;
          if (dirBulkSecId) {
            const { error: enrErr } = await supabase.rpc('admin_enroll_student_section', { p_student_id: sid, p_class_section_id: dirBulkSecId });
            if (enrErr) throw enrErr;
          }
        }
      } else if (error) {
        throw error;
      }
      setSelectedStudentDirIds(new Set());
      setCsvNotice(`Updated ${ids.length} student(s) successfully.`);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Bulk assign failed: ${err?.message || 'Please retry.'}`);
    } finally {
      setDirBulkBusy(false);
    }
  };

  const assignStudentsToBatchSection = async (studentIds: string[], batchId: string | null, sectionId: string | null) => {
    if (studentIds.length === 0 || dirBulkBusy || demo) return;
    if (!batchId && !sectionId) {
      setCsvNotice('Select a Batch or Class Section first.');
      return;
    }
    setDirBulkBusy(true);
    try {
      const batchObj = activeBatches.find((b) => b.id === batchId) || null;
      const secObj = sections.find((sc) => sc.id === sectionId) || null;
      const effProgId = batchObj?.program_id || secObj?.programId || null;
      const effCcId = batchObj?.college_code_id || secObj?.collegeCodeId || null;
      const effDeptId = effProgId ? (programs.find((pr) => pr.id === effProgId)?.department_id || null) : null;

      const { error } = await supabase.rpc('admin_bulk_assign_students_v59', {
        p_student_ids: studentIds,
        p_college_code_id: effCcId,
        p_department_id: effDeptId,
        p_program_id: effProgId,
        p_batch_id: batchId || secObj?.batchId || null,
        p_class_section_id: sectionId || null,
      });
      if (error && isMissingRpc(error, 'admin_bulk_assign_students_v59')) {
        for (const sid of studentIds) {
          if (effDeptId) {
            const { error: depErr } = await supabase.from('profiles').update({ department_id: effDeptId }).eq('id', sid); if (depErr) throw depErr;
          }
          const spPayload: Record<string, any> = {
            user_id: sid,
            roll_no: rollMap[sid] || `TEMP-${sid.replace(/-/g, '').slice(0, 8)}`,
            admission_year: batchObj?.start_year || admYearMap[sid] || new Date().getFullYear(),
          };
          if (effCcId) spPayload.college_code_id = effCcId;
          if (effProgId) spPayload.program_id = effProgId;
          if (batchId || secObj?.batchId) spPayload.batch_id = batchId || secObj?.batchId;
          const { error: spErr } = await supabase.from('student_profiles').upsert(spPayload, { onConflict: 'user_id' });
          if (spErr) throw spErr;
          if (sectionId) {
            const { error: eErr } = await supabase.rpc('admin_enroll_student_section', { p_student_id: sid, p_class_section_id: sectionId });
            if (eErr) throw eErr;
          }
        }
      } else if (error) {
        throw error;
      }
      setSelectedStudentDirIds((prev) => {
        const next = new Set(prev);
        studentIds.forEach((id) => next.delete(id));
        return next;
      });
      setCsvNotice(`Assigned ${studentIds.length} student(s)${secObj ? ` to ${secObj.label}` : batchObj ? ` to batch ${batchObj.label}` : ''}.`);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Assignment failed: ${err?.message || 'Please retry.'}`);
    } finally {
      setDirBulkBusy(false);
    }
  };

  const handleAutoSplitBatchUnassigned = async (batchId: string, unassignedIds: string[], batchSecs: Array<{ id: string; label: string }>) => {
    if (unassignedIds.length === 0 || batchSecs.length < 2 || dirBulkBusy || demo) return;
    if (!window.confirm(`Evenly split ${unassignedIds.length} unassigned student(s) across ${batchSecs.map((x) => x.label).join(' & ')}?`)) return;
    setDirBulkBusy(true);
    try {
      const batchObj = activeBatches.find((b) => b.id === batchId) || null;
      const effProgId = batchObj?.program_id || null;
      const effCcId = batchObj?.college_code_id || null;
      const effDeptId = effProgId ? (programs.find((pr) => pr.id === effProgId)?.department_id || null) : null;
      const buckets: Record<string, string[]> = {};
      batchSecs.forEach((sc) => { buckets[sc.id] = []; });
      unassignedIds.forEach((sid, idx) => {
        const target = batchSecs[idx % batchSecs.length];
        buckets[target.id].push(sid);
      });
      for (const sc of batchSecs) {
        const chunk = buckets[sc.id];
        if (!chunk || chunk.length === 0) continue;
        const { error } = await supabase.rpc('admin_bulk_assign_students_v59', {
          p_student_ids: chunk,
          p_college_code_id: effCcId,
          p_department_id: effDeptId,
          p_program_id: effProgId,
          p_batch_id: batchId,
          p_class_section_id: sc.id,
        });
        if (error) {
          throw new Error(isMissingRpc(error, 'admin_bulk_assign_students_v59')
            ? 'Bulk assignment RPC is missing. Apply migration 071 before using Auto Split; no students were changed by this operation.'
            : error.message);
        }
      }
      setCsvNotice(`Auto-split ${unassignedIds.length} student(s) evenly across ${batchSecs.length} sections!`);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Auto-split failed: ${err?.message || 'Please retry.'}`);
    } finally {
      setDirBulkBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo) { setCsvNotice('User creation is available in live mode.'); return; }
    if (!newName.trim() || !newEmail.trim() || newPassword.length < 6) {
      setCsvNotice('Full Name, Email, and a Password (min 6 characters) are required.');
      return;
    }
    if (newRole === 'student' && newAdmissionType === 'tg_icet' &&
      (!newIcetHallTicket.trim() || !/^\d+$/.test(newIcetRank) || Number(newIcetRank) < 1)) {
      setCsvNotice('TG ICET admission requires a hall ticket number and a positive whole-number rank.');
      return;
    }
    if (newRole === 'student') {
      const selectedBatch = activeBatches.find((batch) => batch.id === newBatchId);
      const selectedSection = newSectionId ? sections.find((section) => section.id === newSectionId) : null;
      if (!newCollegeCodeId || !newProgramId || !selectedBatch || selectedBatch.program_id !== newProgramId) {
        setCsvNotice('Select a College Code, matching Programme and existing Active Batch. Batches are shared across campuses.');
        return;
      }
      if (newSectionId && (!selectedSection || selectedSection.programId !== newProgramId || selectedSection.collegeCodeId !== newCollegeCodeId || selectedSection.batchId !== newBatchId)) {
        setCsvNotice('The selected section must match the student College Code, Programme and Batch.');
        return;
      }
    }
    setAddBusy(true);
    try {
      let newUserId = pendingAdminFinalizeUserId;
      const normalizedEmail = newEmail.trim().toLowerCase();
      if (newUserId) {
        if (pendingAdminFinalizeEmail.toLowerCase() !== normalizedEmail) {
          throw new Error(`Auth account ${pendingAdminFinalizeEmail} is awaiting database finalization. Retry that same email first.`);
        }
        const { data: pendingIsValid, error: pendingCheckErr } = await supabase.rpc('admin_validate_new_auth_user_v1', {
          p_user_id: newUserId,
          p_email: normalizedEmail,
        });
        if (pendingCheckErr) throw pendingCheckErr;
        if (pendingIsValid !== true) {
          setPendingAdminFinalizeUserId('');
          setPendingAdminFinalizeEmail('');
          throw new Error('This pending Auth account is not a newly created, unfinalized account. It was not changed. Use a new, unused email for a new student account.');
        }
      } else {
        const { data: emailAvailable, error: emailCheckErr } = await supabase.rpc('admin_check_auth_email_available_v1', {
          p_email: normalizedEmail,
        });
        if (emailCheckErr) throw emailCheckErr;
        if (emailAvailable !== true) {
          throw new Error('This email already belongs to a Supabase Auth account. Use a different unused email, or resolve the existing account through the appropriate account-management workflow.');
        }
        const { data: signUpData, error: signUpErr } = await supabaseSignUpOnly.auth.signUp({
          email: normalizedEmail,
          password: newPassword,
          options: { data: { full_name: newName.trim() } },
        });
        if (signUpErr) throw signUpErr;
        newUserId = signUpData.user?.id || '';
        if (!newUserId) throw new Error('Could not create user account. Check the email and try again.');
        const { data: newAuthIsValid, error: newAuthCheckErr } = await supabase.rpc('admin_validate_new_auth_user_v1', {
          p_user_id: newUserId,
          p_email: normalizedEmail,
        });
        if (newAuthCheckErr) throw newAuthCheckErr;
        if (newAuthIsValid !== true) {
          throw new Error('Supabase did not create a new Auth account for this email. The existing account was not modified. Use a different unused email.');
        }
        setPendingAdminFinalizeUserId(newUserId);
        setPendingAdminFinalizeEmail(normalizedEmail);
      }

      if (newRole === 'student') {
        const { error: studentFinalizeErr } = await supabase.rpc('admin_finalize_student_v1', {
          p_user_id: newUserId,
          p_full_name: newName.trim(),
          p_mobile: newMobile.trim() || null,
          p_status: newStatus,
          p_department_id: newDeptId || null,
          p_program_id: newProgramId,
          p_college_code_id: newCollegeCodeId,
          p_batch_id: newBatchId,
          p_class_section_id: newSectionId || null,
          p_roll_no: newRollNo.trim(),
          p_gender: newGender || null,
          p_dob: newDob || null,
          p_address: newAddress.trim() || null,
          p_specialization_ids: newSpecIds,
          p_admission_year: Number(newAdmYear) || new Date().getFullYear(),
          p_admission_type: newAdmissionType,
          p_icet_hall_ticket_number: newAdmissionType === 'tg_icet' ? newIcetHallTicket.trim().toUpperCase() : null,
          p_icet_rank: newAdmissionType === 'tg_icet' ? Number(newIcetRank) : null,
        });
        if (studentFinalizeErr) throw new Error(`Atomic student creation failed. Auth account retained for safe retry: ${studentFinalizeErr.message}`);
      } else {
        const { error: rpcErr } = await supabase.rpc('admin_finalize_created_user_v55', {
          p_user_id: newUserId,p_full_name: newName.trim(),p_mobile: newMobile.trim() || null,
          p_role: newRole,p_status: newStatus,p_department_id: newDeptId || null,
          p_gender: newGender || null,p_dob: newDob || null,p_address: newAddress.trim() || null,
        });
        if (rpcErr) throw rpcErr;
      }
      setPendingAdminFinalizeUserId('');
      setPendingAdminFinalizeEmail('');
      if ((newRole === 'faculty' || newRole === 'hod') && newEmpId.trim()) {
        const { error: fpErr } = await supabase.rpc('admin_upsert_faculty_profile', { p_user_id: newUserId, p_employee_id: newEmpId.trim(), p_designation: newDesig.trim() || 'Assistant Professor' });
        if (fpErr) throw fpErr;
      }

      setCsvNotice(`Created user ${newName.trim()} (${newRole.toUpperCase()}) successfully!`);
      setShowAddModal(false);
      setSearchParams({});
      setNewName(''); setNewEmail(''); setNewPassword(''); setNewMobile(''); setNewRollNo(''); setNewAdmissionType('direct'); setNewIcetHallTicket(''); setNewIcetRank(''); setNewCollegeCodeId(''); setNewProgramId(''); setNewBatchId(''); setNewSectionId(''); setNewSpecIds([]); setNewGender(''); setNewDob(''); setNewAddress('');
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Error creating user: ${err.message}`);
    } finally {
      setAddBusy(false);
    }
  };

  const openEditModal = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditMobile(u.mobile);
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditCollegeCodeId(u.college_code_id || '');
    setEditDeptId(u.department_id || '');
    setEditProgramId(u.program_id || '');
    setEditBatchId(u.batch_id || '');
    setEditAdmissionType(u.admission_type || 'direct');
    setEditIcetHallTicket(u.icet_hall_ticket_number || '');
    setEditIcetRank(u.icet_rank == null ? '' : String(u.icet_rank));
    setEditSpecIds(u.specialization_ids && u.specialization_ids.length > 0 ? u.specialization_ids : (u.specialization_id ? [u.specialization_id] : []));
    setEditAdmYear(String(admYearMap[u.id] || new Date().getFullYear()));
    setEditRollNo(rollMap[u.id] || '');
    setEditSectionId(u.class_section_id || '');
    setEditSemNum(u.semester_number ? String(u.semester_number) : '');
    setEditSectionCode(u.section_code || '');
    setEditGender(u.gender);
    setEditDob(u.dob);
    setEditAddress(u.address);
    setEditEmpId(facMap[u.id]?.employee_id || '');
    setEditDesig(facMap[u.id]?.designation || 'Assistant Professor');
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || demo) return;
    if (editRole === 'student') {
      const chosenProgram = programs.find((p) => p.id === editProgramId);
      if (editProgramId && !editRollNo.trim()) {
        setCsvNotice('A roll number is required before assigning a programme to a student.');
        return;
      }
      if (editProgramId && (!chosenProgram || !chosenProgram.is_active || chosenProgram.department_id !== editDeptId)) {
        setCsvNotice('Select an active programme belonging to the selected department.');
        return;
      }
      if (editingUser.class_section_id && editProgramId !== (editingUser.program_id || '')) {
        const targetSection = sections.find((section) => section.id === editSectionId && section.programId === editProgramId);
        if (!targetSection) {
          setCsvNotice('For a cross-programme transfer, select a target class section belonging to the new programme.');
          return;
        }
      }
    }
    if (editRole === 'student' && editAdmissionType === 'tg_icet' && (!editIcetHallTicket.trim() || !/^\d+$/.test(editIcetRank) || Number(editIcetRank) < 1)) {
      setCsvNotice('TG ICET admission requires a hall ticket number and a positive whole-number rank.');
      return;
    }
    setEditBusy(true);
    try {
      const programmeChanged = editRole === 'student' && editProgramId !== (editingUser.program_id || '');
      const semChanged =
        editRole === 'student' && !programmeChanged &&
        editSemNum !== '' &&
        (Number(editSemNum) !== (editingUser.semester_number ?? null) ||
          (editSectionCode.trim().toUpperCase() !== (editingUser.section_code || '').toUpperCase()));

      if ((editRole === 'faculty' || editRole === 'hod') && editStatus === 'disabled' && editingUser.status !== 'disabled') {
        const { error: safeErr } = await supabase.rpc('admin_disable_faculty_safe', {
          p_faculty_id: editingUser.id,
        });
        if (safeErr) throw safeErr;
      }
      const { error } = await supabase.rpc('admin_update_user', {
        p_user_id: editingUser.id,
        p_full_name: editName.trim(),
        p_mobile: editMobile.trim() || null,
        p_role: editRole,
        p_status: editStatus,
        p_department_id: programmeChanged && editingUser.class_section_id ? (editingUser.department_id || null) : (editDeptId || null),
        p_roll_no: editRole === 'student' ? (editRollNo.trim() || null) : null,
        p_class_section_id: editRole === 'student' && !semChanged && !programmeChanged ? (editSectionId || null) : null,
        p_gender: editGender || null,
        p_dob: editDob || null,
        p_address: editAddress.trim() || null,
      });
      if (error) throw error;
      if (programmeChanged) {
        if (editingUser.class_section_id) {
          const { error: transferErr } = await supabase.rpc('admin_transfer_student_programme_v55', {
            p_student_id: editingUser.id,
            p_target_program_id: editProgramId,
            p_target_section_id: editSectionId,
            p_specialization_ids: editSpecIds,
            p_reason: 'Admin programme transfer from Edit User',
          });
          if (transferErr) throw transferErr;
        } else {
          const { error: programErr } = await supabase.rpc('admin_set_student_program_v55', {
            p_student_id: editingUser.id,
            p_program_id: editProgramId || null,
          });
          if (programErr) throw programErr;
        }
      }
      if (editRole === 'student') {
        if (!(programmeChanged && editingUser.class_section_id)) {
          const { error: msErr } = await supabase.rpc('admin_set_student_specializations', { p_student_id: editingUser.id, p_specialization_ids: editSpecIds });
          if (msErr) throw msErr;
        }
        const { error: metaErr } = await supabase.rpc('admin_set_student_academic_meta', { p_user_id: editingUser.id, p_specialization_id: editSpecIds[0] || null, p_admission_year: Number(editAdmYear) || null });
        if (metaErr) throw metaErr;
        const editFullRes = await supabase.rpc('admin_save_student_full_profile_v59', {
          p_user_id: editingUser.id,
          p_college_code_id: editCollegeCodeId || null,
          p_department_id: editDeptId || null,
          p_program_id: editProgramId || null,
          p_batch_id: editBatchId || null,
          p_class_section_id: !semChanged && !programmeChanged ? (editSectionId || null) : null,
          p_roll_no: editRollNo.trim() || null,
          p_admission_year: Number(editAdmYear) || null,
        });
        if (editFullRes.error) {
          throw new Error(`Secure student profile update failed; no direct-table fallback was attempted. ${editFullRes.error.message}`);
        }
        const { error: admissionErr } = await supabase.rpc('admin_set_student_admission_v1', {
          p_student_id: editingUser.id,
          p_admission_type: editAdmissionType,
          p_icet_hall_ticket_number: editAdmissionType === 'tg_icet' ? editIcetHallTicket.trim().toUpperCase() : null,
          p_icet_rank: editAdmissionType === 'tg_icet' ? Number(editIcetRank) : null,
        });
        if (admissionErr) throw admissionErr;
        if (semChanged) {
          const { error: semErr } = await supabase.rpc('admin_change_student_semester', {
            p_student_id: editingUser.id,
            p_semester_number: Number(editSemNum),
            p_section_code: editSectionCode.trim() || null,
            p_reason: 'Updated via Admin Edit User modal',
          });
          if (semErr) throw semErr;
        }
      }
      if ((editRole === 'faculty' || editRole === 'hod') && editEmpId.trim()) {
        const { error: fpErr } = await supabase.rpc('admin_upsert_faculty_profile', { p_user_id: editingUser.id, p_employee_id: editEmpId.trim(), p_designation: editDesig.trim() || 'Assistant Professor' });
        if (fpErr) throw fpErr;
      }
      setCsvNotice(`Updated ${editName.trim()} successfully.`);
      setEditingUser(null);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Error updating user: ${err.message}`);
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeactivateUser = async (u: AdminUserRow) => {
    if (demo) return;
    const confirmed = window.confirm(
      `Deactivate ${u.name} (${u.email})? They will lose ERP access, but their attendance, submissions, marks and audit history will be preserved. You can re-enable the account later by editing its status.`
    );
    if (!confirmed) return;
    try {
      const { error } = (u.role === 'faculty' || u.role === 'hod')
        ? await supabase.rpc('admin_disable_faculty_safe', { p_faculty_id: u.id })
        : await supabase.rpc('admin_deactivate_user_v55', { p_user_id: u.id });
      if (error) throw error;
      setCsvNotice(`Deactivated ${u.name}. All academic and audit history has been retained.`);
      await loadUsers();
    } catch (err: any) {
      setCsvNotice(`Deactivation failed: ${err?.message || 'Please try again.'}`);
    }
  };

  const studentCount = allUsers.filter((u) => u.role === 'student').length;
  const facultyStaffCount = allUsers.filter((u) => u.role !== 'student').length;

  const filteredUsers = allUsers.filter((u) => {
    // Keep Students View and Faculty & Staff View strictly separated
    if (directoryTab === 'students' && u.role !== 'student') return false;
    if (directoryTab === 'faculty' && u.role === 'student') return false;
    if (directoryTab === 'faculty' && roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (statusFilter !== 'all' && u.status !== statusFilter) return false;
    if (deptFilter !== 'all' && (u.department_id || '') !== deptFilter) return false;
    if (directoryTab === 'students') {
      const isEnrolled = Boolean(u.class_section_id);
      if (assignmentFilter === 'assigned' && !isEnrolled) return false;
      if (assignmentFilter === 'unassigned' && isEnrolled) return false;
      if (academicStatusFilter !== 'all' && (u.academic_status || 'active') !== academicStatusFilter) return false;
      if (classFilter === 'unassigned' && isEnrolled) return false;
      if (classFilter !== 'all' && classFilter !== 'unassigned' && (u.class_section_id || '') !== classFilter) return false;
      if (collegeCodeIdFilter !== 'all' && (u.college_code_id || '') !== collegeCodeIdFilter) return false;
      if (programFilter !== 'all' && (u.program_id || '') !== programFilter) return false;
      if (batchFilter === 'unassigned' && u.batch_id) return false;
      if (batchFilter !== 'all' && batchFilter !== 'unassigned' && (u.batch_id || '') !== batchFilter) return false;
      if (collegeCodeFilter.trim()) {
        const cc = collegeCodeFilter.trim().toLowerCase();
        const rollMatch = (rollMap[u.id] || '').toLowerCase().includes(cc);
        const deptObj = departments.find((d) => d.id === u.department_id);
        const deptMatch = (deptObj?.code || '').toLowerCase().includes(cc);
        const ccLabelMatch = (u.college_code_label || '').toLowerCase().includes(cc);
        if (!rollMatch && !deptMatch && !ccLabelMatch) return false;
      }
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q) || (rollMap[u.id] || '').toLowerCase().includes(q);
  });
  const sortedFilteredUsers = directoryTab === 'students'
    ? [...filteredUsers].sort((a, b) =>
        studentDirSort === 'name'
          ? (a.name || '').localeCompare(b.name || '')
          : (a.roll_no || 'ZZZZ').localeCompare(b.roll_no || 'ZZZZ') || (a.name || '').localeCompare(b.name || '')
      )
    : filteredUsers;

  const selectedEnrollmentStudent = allUsers.find((u) => u.id === enrollStudentId);
  const eligibleEnrollmentSections = selectedEnrollmentStudent?.program_id
    ? sections.filter((section) => section.programId === selectedEnrollmentStudent.program_id)
    : sections;

  useEffect(() => {
    if (!eligibleEnrollmentSections.some((section) => section.id === enrollSectionId)) {
      setEnrollSectionId(eligibleEnrollmentSections[0]?.id || '');
    }
  }, [enrollStudentId, sections, eligibleEnrollmentSections, enrollSectionId]);

  const unassignedStudentCount = allUsers.filter((x) => x.role === 'student' && !x.class_section_id).length;
  const filteredPending = pending.filter((user) => {
    if (pendingRoleFilter !== 'all' && user.requested !== pendingRoleFilter) return false;
    const query = pendingSearch.trim().toLowerCase();
    return !query || (user.name || '').toLowerCase().includes(query) || (user.email || '').toLowerCase().includes(query);
  });
  const visiblePendingIds = filteredPending.map((user) => user.id);
  const allVisiblePendingSelected = visiblePendingIds.length > 0 && visiblePendingIds.every((id) => selectedPendingIds.has(id));
  const pendingRoleCounts: Record<string, number> = pending.reduce((counts, user) => {
    counts[user.requested] = (counts[user.requested] || 0) + 1;
    return counts;
  }, {} as Record<string, number>);
  const toggleVisiblePendingSelection = () => {
    setSelectedPendingIds((previous) => {
      const next = new Set(previous);
      if (allVisiblePendingSelected) visiblePendingIds.forEach((id) => next.delete(id));
      else visiblePendingIds.forEach((id) => next.add(id));
      return next;
    });
  };

  return (
    <div className="erp-content">
      <div className="erp-v2-hero">
        <div>
          <span className="erp-v2-hero-eyebrow">People &amp; Access Control</span>
          <h1 className="erp-v2-hero-title">Users &amp; Approvals</h1>
          <p className="erp-v2-hero-sub">Approve registration requests, manage student &amp; staff accounts, and bulk-assign batches, sections, and roll numbers while preserving full academic history.</p>
        </div>
        {!demo && (
          <div className="erp-v2-hero-actions">
            <button type="button" className="btn" onClick={() => setShowRolesPanel((v) => !v)}>Manage Roles ({customRoles.length + 4})</button>
            <button type="button" className="btn" onClick={() => setShowBulkModal((v) => !v)}>Bulk Student CSV Import</button>
            <button type="button" className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              <UserPlus size={15} /> Add New User
            </button>
          </div>
        )}
      </div>

      {usersLoading && <div className="erp-alert" role="status" style={{ marginBottom: 14 }}><span className="loading-spinner" /> Loading users and academic records…</div>}
      {csvNotice && <div className="erp-alert" role="status" style={{ marginBottom: 14, flexWrap: 'wrap' }}>{csvNotice}{csvNotice.startsWith('Admin data could not be loaded:') && <button type="button" className="btn" onClick={() => void loadUsers()}>Retry</button>}</div>}

      <div className="erp-v2-kpi-grid">
        <div className="erp-v2-kpi" style={{ '--kpi-accent': pending.length > 0 ? 'var(--warning)' : 'var(--success)' } as React.CSSProperties}>
          <div className="erp-v2-kpi-label"><span>Pending Approvals</span><span className="badge" style={{ fontSize: 10 }}>{pending.length > 0 ? 'Action' : 'Clear'}</span></div>
          <div className="erp-v2-kpi-value">{pending.length}</div>
          <div className="erp-v2-kpi-hint">{pending.length > 0 ? 'Waiting for admin review' : 'All registration requests cleared'}</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${directoryTab === 'students' && assignmentFilter === 'all' ? 'is-active' : ''}`} style={{ '--kpi-accent': 'var(--primary)' } as React.CSSProperties} onClick={() => { setDirectoryTab('students'); setAssignmentFilter('all'); }}>
          <div className="erp-v2-kpi-label"><span>Total Students</span><span className="badge badge-primary" style={{ fontSize: 10 }}>Directory</span></div>
          <div className="erp-v2-kpi-value">{studentCount}</div>
          <div className="erp-v2-kpi-hint">Click to view all students</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${directoryTab === 'students' && assignmentFilter === 'unassigned' ? 'is-active' : ''}`} style={{ '--kpi-accent': unassignedStudentCount > 0 ? 'var(--danger)' : 'var(--success)' } as React.CSSProperties} onClick={() => { setDirectoryTab('students'); setAssignmentFilter('unassigned'); }}>
          <div className="erp-v2-kpi-label"><span>Unassigned Students</span><span className="badge" style={{ fontSize: 10 }}>{unassignedStudentCount > 0 ? 'Bulk Ready' : 'Done'}</span></div>
          <div className="erp-v2-kpi-value">{unassignedStudentCount}</div>
          <div className="erp-v2-kpi-hint">Click to filter &amp; bulk-assign sections</div>
        </div>
        <div className={`erp-v2-kpi is-clickable ${directoryTab === 'faculty' ? 'is-active' : ''}`} style={{ '--kpi-accent': '#6366f1' } as React.CSSProperties} onClick={() => setDirectoryTab('faculty')}>
          <div className="erp-v2-kpi-label"><span>Faculty &amp; Staff</span><span className="badge" style={{ fontSize: 10 }}>Team</span></div>
          <div className="erp-v2-kpi-value">{facultyStaffCount}</div>
          <div className="erp-v2-kpi-hint">Click to view faculty, HOD &amp; staff</div>
        </div>
      </div>

      {!demo && (
        <div className="erp-v2-sync-strip">
          <div className="erp-v2-sync-pills">
            <strong style={{ fontSize: 12, marginRight: 4, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Academic Setup Sync</strong>
            <Link to="/admin/academic?tab=college_codes" className={`erp-v2-sync-pill ${collegeCodes.length === 0 ? 'is-warn' : ''}`}>
              <span className={`erp-v2-dot ${collegeCodes.length === 0 ? 'is-warn' : ''}`} /> College Codes ({collegeCodes.length})
            </Link>
            <Link to="/admin/academic?tab=departments" className={`erp-v2-sync-pill ${departments.length === 0 ? 'is-warn' : ''}`}>
              <span className={`erp-v2-dot ${departments.length === 0 ? 'is-warn' : ''}`} /> Departments ({departments.length})
            </Link>
            <Link to="/admin/academic?tab=programs" className={`erp-v2-sync-pill ${programs.length === 0 ? 'is-warn' : ''}`}>
              <span className={`erp-v2-dot ${programs.length === 0 ? 'is-warn' : ''}`} /> Programmes ({programs.length})
            </Link>
            <Link to="/admin/academic?tab=batches" className={`erp-v2-sync-pill ${activeBatches.length === 0 ? 'is-warn' : ''}`}>
              <span className={`erp-v2-dot ${activeBatches.length === 0 ? 'is-warn' : ''}`} /> Active Batches ({activeBatches.length})
            </Link>
            <Link to="/admin/academic?tab=sections" className={`erp-v2-sync-pill ${sections.length === 0 ? 'is-warn' : ''}`}>
              <span className={`erp-v2-dot ${sections.length === 0 ? 'is-warn' : ''}`} /> Sections ({sections.length})
            </Link>
            <Link to="/admin/academic?tab=faculty_map" className="erp-v2-sync-pill">
              Faculty Assignments →
            </Link>
          </div>
          <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => void loadUsers()}>
            Refresh Sync
          </button>
        </div>
      )}

                  {showRolesPanel && !demo && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Manage User Roles (Built-in + Custom Roles)</h2>
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => setShowRolesPanel(false)}><X size={15} /></button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 0 }}>
            Core portals: <strong>Admin</strong>, <strong>HOD</strong>, <strong>Faculty</strong>, and <strong>Student</strong>. Add custom college roles below (e.g. Exam Controller, Lab Coordinator, Class Advisor) mapped to a base portal.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newRoleName.trim()) return;
              const { error } = await supabase.from('custom_roles').insert({
                name: newRoleName.trim(),
                base_portal: newRoleBase,
                description: newRoleDesc.trim() || null,
                created_by: profile!.id,
              });
              setCsvNotice(error ? `Error adding role: ${error.message}` : `Added role "${newRoleName.trim()}".`);
              if (!error) {
                setNewRoleName('');
                setNewRoleDesc('');
                await loadUsers();
              }
            }}
            style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.9fr 1.5fr auto', gap: 10, alignItems: 'end', marginBottom: 14 }}
          >
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Role Name *</label><input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="e.g. Exam Controller" required /></div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Base Portal *</label>
              <select value={newRoleBase} onChange={(e) => setNewRoleBase(e.target.value as UserRole)}>
                <option value="faculty">Faculty Portal</option>
                <option value="hod">HOD Portal</option>
                <option value="admin">Admin Portal</option>
                <option value="student">Student Portal</option>
                <option value="exam_controller">Exam Controller Portal</option><option value="onboarding_staff">Onboarding Staff Portal</option>
              </select>
            </div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Description</label><input value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} placeholder="Short description of responsibilities..." /></div>
            <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Role</button>
          </form>
          {customRoles.length > 0 && (
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Custom Role</th><th>Base Portal</th><th>Description</th><th>Action</th></tr></thead>
                <tbody>
                  {customRoles.map((cr) => (
                    <tr key={cr.id}>
                      <td style={{ fontWeight: 600 }}>{cr.name}</td>
                      <td><span className="badge badge-primary">{cr.base_portal.toUpperCase()}</span></td>
                      <td style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{cr.description || '—'}</td>
                      <td>
                        <button type="button"
                          className="btn btn-danger"
                          style={{ padding: '4px 8px' }}
                          onClick={async () => {
                            if (!window.confirm(`Delete custom role "${cr.name}"?`)) return;
                            const { error } = await supabase.from('custom_roles').delete().eq('id', cr.id);
                            setCsvNotice(error ? `Error: ${error.message}` : `Deleted role "${cr.name}".`);
                            if (!error) loadUsers();
                          }}
                        >
                          <UserX size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showBulkModal && !demo && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Bulk Student CSV Import (Preview &amp; Validate)</h2>
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => setShowBulkModal(false)}><X size={15} /></button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 0 }}>
            Paste CSV lines with columns: <span className="mono">full_name,email,password,roll_no,mobile</span> (header optional). Invalid rows are flagged and never silently imported.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>College Code (Optional)</label>
              <select value={bulkCollegeCodeId} onChange={(e) => { setBulkCollegeCodeId(e.target.value); setBulkBatchId(''); setBulkSectionId(''); }}>
                <option value="">All / Assign later</option>
                {collegeCodes.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? ` (${c.numeric_code})` : ''} — {c.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Programme (Optional)</label>
              <select value={bulkProgramId} onChange={(e) => { setBulkProgramId(e.target.value); setBulkSectionId(''); setBulkBatchId(''); }}>
                <option value="">Assign later</option>
                {programs.filter((p) => !bulkCollegeCodeId || !deptCollegeMap[p.department_id]?.length || deptCollegeMap[p.department_id].includes(bulkCollegeCodeId)).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Active Batch (Optional)</label>
              <select value={bulkBatchId} onChange={(e) => { setBulkBatchId(e.target.value); setBulkSectionId(''); }}>
                <option value="">Assign later</option>
                {activeBatches.filter((b) => (!bulkProgramId || b.program_id === bulkProgramId) && true).map((b) => {
                  const ccObj = collegeCodes.find((c) => c.id === b.college_code_id);
                  return <option key={b.id} value={b.id}>{ccObj ? `[${ccObj.code}] ` : ''}{b.label}</option>;
                })}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Class Section (Optional)</label>
              <select value={bulkSectionId} onChange={(e) => setBulkSectionId(e.target.value)}>
                <option value="">Assign later</option>
                {sections.filter((s) => (!bulkProgramId || s.programId === bulkProgramId) && (!bulkCollegeCodeId || !s.collegeCodeId || s.collegeCodeId === bulkCollegeCodeId) && (!bulkBatchId || !s.batchId || s.batchId === bulkBatchId)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </div>
          <textarea
            rows={4}
            value={bulkCsvText}
            onChange={(e) => {
              const val = e.target.value;
              setBulkCsvText(val);
              const existingEmails = new Set(allUsers.map((u) => (u.email || '').toLowerCase()));
              const seen = new Set<string>();
              const lines = val.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
              const parsed = lines
                .filter((l, idx) => !(idx === 0 && l.toLowerCase().startsWith('full_name')))
                .map((line, idx) => {
                  const [fn = '', em = '', pw = '', rn = '', mob = ''] = line.split(',').map((c) => c.trim());
                  const emailLow = em.toLowerCase();
                  let err = '';
                  if (!fn) err = 'Missing name';
                  else if (!emailLow.includes('@')) err = 'Invalid email';
                  else if (existingEmails.has(emailLow) || seen.has(emailLow)) err = 'Duplicate email';
                  else if (pw.length < 6) err = 'Password < 6 chars';
                  seen.add(emailLow);
                  return { row: idx + 1, full_name: fn, email: emailLow, password: pw, roll_no: rn, mobile: mob, error: err };
                });
              setBulkPreview(parsed);
            }}
            placeholder="Student One,user1****@***.com,Pass****,ROLL***,98*** ***10"
          />
          {bulkPreview.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="erp-table-wrap"><table className="erp-table" style={{ marginBottom: 12 }}>
                <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Roll No</th><th>Validation</th></tr></thead>
                <tbody>
                  {bulkPreview.map((r) => (
                    <tr key={r.row}>
                      <td className="mono">{r.row}</td>
                      <td>{r.full_name || '—'}</td>
                      <td className="mono">{r.email || '—'}</td>
                      <td className="mono">{r.roll_no || '—'}</td>
                      <td>{r.error ? <span className="badge badge-danger">{r.error}</span> : <span className="badge badge-success">Valid</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={bulkBusy || bulkPreview.filter((r) => !r.error).length === 0}
                onClick={async () => {
                  const chosenBatch = activeBatches.find((batch) => batch.id === bulkBatchId);
                  const chosenSection = bulkSectionId ? sections.find((section) => section.id === bulkSectionId) : null;
                  if (!bulkCollegeCodeId || !bulkProgramId || !chosenBatch || chosenBatch.program_id !== bulkProgramId) {
                    setCsvNotice('Choose a matching College Code, Programme and Admin-created Active Batch before bulk import.');
                    return;
                  }
                  if (bulkSectionId && (!chosenSection || chosenSection.programId !== bulkProgramId || chosenSection.collegeCodeId !== bulkCollegeCodeId || chosenSection.batchId !== bulkBatchId)) {
                    setCsvNotice('The bulk target section must match the selected College Code, Programme and Batch.');
                    return;
                  }
                  setBulkBusy(true);
                  let ok = 0;
                  let fail = 0;
                  const failedDetails: string[] = [];
                  for (const r of bulkPreview.filter((x) => !x.error)) {
                    try {
                      const { data: emailAvailable, error: emailCheckErr } = await supabase.rpc('admin_check_auth_email_available_v1', { p_email: r.email });
                      if (emailCheckErr || emailAvailable !== true) {
                        fail++;
                        failedDetails.push(`${r.email}: ${emailCheckErr?.message || 'Email already belongs to an Auth account.'}`);
                        continue;
                      }
                      const { data: su, error: suErr } = await supabaseSignUpOnly.auth.signUp({
                        email: r.email,
                        password: r.password,
                        options: { data: { full_name: r.full_name } },
                      });
                      if (suErr || !su.user?.id) {
                        fail++;
                        failedDetails.push(`${r.email}: ${suErr?.message || 'Auth signup did not return a new user.'}`);
                        continue;
                      }
                      const { data: newAuthIsValid, error: newAuthCheckErr } = await supabase.rpc('admin_validate_new_auth_user_v1', {
                        p_user_id: su.user.id,
                        p_email: r.email,
                      });
                      if (newAuthCheckErr || newAuthIsValid !== true) {
                        fail++;
                        failedDetails.push(`${r.email}: ${newAuthCheckErr?.message || 'Signup did not create a new Auth account.'}`);
                        continue;
                      }
                      const bulkProg = programs.find((p) => p.id === bulkProgramId);
                      const { error: placementErr } = await supabase.rpc('admin_finalize_student_v1', {
                        p_user_id: su.user.id,p_full_name: r.full_name,p_mobile: r.mobile || null,
                        p_status: 'approved',p_department_id: bulkProg?.department_id || null,
                        p_program_id: bulkProgramId,p_college_code_id: bulkCollegeCodeId,
                        p_batch_id: bulkBatchId,p_class_section_id: bulkSectionId || null,
                        p_roll_no: r.roll_no || null,p_gender: null,p_dob: null,p_address: null,
                        p_specialization_ids: [],p_admission_year: chosenBatch.start_year,
                        p_admission_type: 'direct',p_icet_hall_ticket_number: null,p_icet_rank: null,
                      });
                      if (placementErr) {
                        fail++;
                        failedDetails.push(`${r.email}: ${placementErr.message}`);
                        continue;
                      }
                      ok++;
                    } catch (error: any) {
                      fail++;
                      failedDetails.push(`${r.email}: ${error?.message || 'Unexpected error.'}`);
                    }
                  }
                  setBulkBusy(false);
                  const failureSummary = failedDetails.length ? ` First failures: ${failedDetails.slice(0, 3).join(' | ')}` : '';
                  setCsvNotice(`Bulk import complete: ${ok} student(s) imported, ${fail} failed.${failureSummary}`);
                  setShowBulkModal(false);
                  setBulkCsvText('');
                  setBulkPreview([]);
                  await loadUsers();
                }}
              >
                {bulkBusy ? 'Importing...' : `Import ${bulkPreview.filter((r) => !r.error).length} Valid Students`}
              </button>
            </div>
          )}
        </div>
      )}

      {showAddModal && !demo && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Create New User Account</h2>
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => { setShowAddModal(false); setSearchParams({}); }}><X size={15} /></button>
          </div>
          {pendingAdminFinalizeUserId && <div className="alert alert-warning" style={{ marginBottom: 12 }}>Auth account for {pendingAdminFinalizeEmail} is waiting for database finalization. Retry with the same email; do not create a duplicate account.</div>}
          <form onSubmit={handleCreateUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Full Name *</label><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Full Name" required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Email *</label><input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="user1****@***.com" required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Password (min 6) *</label><input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Min 6 characters (e.g. Pass****)" required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Mobile Number</label><input value={newMobile} onChange={(e) => setNewMobile(e.target.value)} placeholder="+91 98*** ***10" /></div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Role *</label>
              <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
                <option value="student">Student</option><option value="faculty">Faculty</option><option value="hod">HOD</option><option value="exam_controller">Exam Controller</option><option value="onboarding_staff">Onboarding Staff</option><option value="technical_support">Technical Support</option><option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Status *</label>
              <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as AccountStatus)}>
                <option value="approved">Approved</option><option value="pending">Pending</option>
              </select>
            </div>
            {newRole === 'student' && collegeCodes.length > 0 && (
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>College Code *</label>
                <select
                  value={newCollegeCodeId}
                  onChange={(e) => {
                    setNewCollegeCodeId(e.target.value);
                    setNewDeptId('');
                    setNewProgramId('');
                    setNewBatchId('');
                    setNewSectionId('');
                  }}
                  required
                >
                  <option value="">Select College Code...</option>
                  {collegeCodes.filter((c) => c.is_active).map((c) => (
                    <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? ` (${c.numeric_code})` : ''} — {c.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Department</label>
              <select
                value={newDeptId}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setNewDeptId(nextDept);
                  const matchingProgs = nextDept ? programs.filter((pr) => pr.is_active && pr.department_id === nextDept) : [];
                  setNewProgramId(matchingProgs.length === 1 ? matchingProgs[0].id : '');
                  setNewBatchId('');
                  setNewSectionId('');
                  setNewSpecIds((prev) => prev.filter((id) => specializations.some((sp) => sp.id === id && sp.department_id === nextDept)));
                }}
              >
                <option value="">Unassigned</option>
                {departments
                  .filter((d) => newRole !== 'student' || !newCollegeCodeId || !deptCollegeMap[d.id]?.length || deptCollegeMap[d.id].includes(newCollegeCodeId))
                  .map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </div>
            {newRole === 'student' && (
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Programme</label>
                <select value={newProgramId} onChange={(e) => { const id = e.target.value; setNewProgramId(id); setNewDeptId(programs.find((p) => p.id === id)?.department_id || newDeptId); setNewBatchId(''); setNewSectionId(''); setNewSpecIds([]); }}>
                  <option value="">Not assigned yet</option>
                  {programs.filter((p) => p.is_active && (!newDeptId || p.department_id === newDeptId)).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
                {newDeptId && programs.every((p) => p.department_id !== newDeptId) && <small style={{ color: 'var(--text-muted)' }}>No programme exists for this department yet. Create it in Academic Setup → Programmes.</small>}
              </div>
            )}
            {(newRole === 'faculty' || newRole === 'hod') && (
              <>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Employee ID</label><input value={newEmpId} onChange={(e) => setNewEmpId(e.target.value)} placeholder="e.g. FAC-***" /></div>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Designation</label><input value={newDesig} onChange={(e) => setNewDesig(e.target.value)} placeholder="Assistant Professor" /></div>
              </>
            )}
            {newRole === 'student' && (
              <>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Roll Number *</label><input value={newRollNo} onChange={(e) => setNewRollNo(e.target.value)} placeholder="Enter unique roll number" required /></div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Admission Type</label>
                  <select value={newAdmissionType} onChange={(e) => setNewAdmissionType(e.target.value as 'direct' | 'tg_icet')}>
                    <option value="direct">Direct Admission</option>
                    <option value="tg_icet">TG ICET Admission</option>
                  </select>
                </div>
                {newAdmissionType === 'tg_icet' && <>
                  <div><label style={{ fontSize: 12, fontWeight: 600 }}>TG ICET Hall Ticket Number *</label><input value={newIcetHallTicket} onChange={(e) => setNewIcetHallTicket(e.target.value.toUpperCase())} maxLength={40} required /></div>
                  <div><label style={{ fontSize: 12, fontWeight: 600 }}>TG ICET Rank *</label><input type="number" min="1" step="1" value={newIcetRank} onChange={(e) => setNewIcetRank(e.target.value)} required /></div>
                </>}
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, gap: 8 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>Specializations (Select 1 or more under Department)</label>
                    {newDeptId && (() => {
                      const avail = specializations.filter((sp) => sp.department_id === newDeptId && (!sp.program_id || sp.program_id === newProgramId));
                      if (avail.length === 0) return null;
                      const allSelected = avail.every((sp) => newSpecIds.includes(sp.id));
                      return (
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setNewSpecIds(allSelected ? [] : avail.map((sp) => sp.id))}>
                          {allSelected ? 'Clear All' : `Select All (${avail.length})`}
                        </button>
                      );
                    })()}
                  </div>
                  {!newDeptId ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Select a Department first to assign specializations.</div>
                  ) : specializations.filter((sp) => sp.department_id === newDeptId && (!sp.program_id || sp.program_id === newProgramId)).length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No specializations configured for this department yet (add in Academic Setup → 2. Specializations).</div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {specializations
                        .filter((sp) => sp.department_id === newDeptId && (!sp.program_id || sp.program_id === newProgramId))
                        .map((sp) => {
                          const checked = newSpecIds.includes(sp.id);
                          return (
                            <label
                              key={sp.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 6,
                                border: `1px solid ${checked ? 'var(--primary)' : 'var(--border)'}`,
                                background: checked ? 'var(--primary-soft, rgba(59,47,140,0.08))' : 'transparent',
                                fontSize: 12,
                                cursor: 'pointer',
                                fontWeight: checked ? 600 : 400,
                              }}
                            >
                              <input
                                type="checkbox"
                                style={{ width: 'auto' }}
                                checked={checked}
                                onChange={(e) =>
                                  setNewSpecIds((prev) =>
                                    e.target.checked ? [...prev, sp.id] : prev.filter((id) => id !== sp.id)
                                  )
                                }
                              />
                              {sp.code} — {sp.name}
                            </label>
                          );
                        })}
                    </div>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Active Batch *</label>
                  <select
                    required={newRole === 'student'}
                    value={newBatchId}
                    onChange={(e) => {
                      const nextB = e.target.value;
                      setNewBatchId(nextB);
                      setNewSectionId('');
                      const bObj = activeBatches.find((b) => b.id === nextB);
                      if (bObj) setNewAdmYear(String(bObj.start_year));
                    }}
                  >
                    <option value="">Select existing Admin-created batch...</option>
                    {activeBatches
                      .filter((b) => (!newProgramId || b.program_id === newProgramId) && true)
                      .map((b) => {
                        const ccObj = collegeCodes.find((c) => c.id === b.college_code_id);
                        return <option key={b.id} value={b.id}>{ccObj ? `[${ccObj.code}] ` : ''}{b.label}</option>;
                      })}
                  </select>
                </div>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Admission Year</label><input type="number" min={2000} max={2100} value={newAdmYear} onChange={(e) => setNewAdmYear(e.target.value)} /></div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Class &amp; Section</label>
                  <select value={newSectionId} onChange={(e) => setNewSectionId(e.target.value)}>
                    <option value="">Not enrolled yet</option>
                    {sections
                      .filter((s) => (!newProgramId || s.programId === newProgramId) && (!newCollegeCodeId || s.collegeCodeId === newCollegeCodeId) && (!newBatchId || s.batchId === newBatchId))
                      .map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </>
            )}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Gender</label>
              <select value={newGender} onChange={(e) => setNewGender(e.target.value)}>
                <option value="">Select</option><option value="Female">Female</option><option value="Male">Male</option><option value="Non-binary">Non-binary</option><option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Date of Birth</label><input type="date" value={newDob} onChange={(e) => setNewDob(e.target.value)} /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Address</label><input value={newAddress} onChange={(e) => setNewAddress(e.target.value)} placeholder="City / Hostel" /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={addBusy}>{addBusy ? 'Creating...' : 'Create User'}</button>
              <button type="button" className="btn" onClick={() => { setShowAddModal(false); setSearchParams({}); }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {editingUser && !demo && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Edit User: {editingUser.name} ({editingUser.email})</h2>
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => setEditingUser(null)}><X size={15} /></button>
          </div>
          <form onSubmit={handleUpdateUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Full Name *</label><input value={editName} onChange={(e) => setEditName(e.target.value)} required /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Mobile Number</label><input value={editMobile} onChange={(e) => setEditMobile(e.target.value)} /></div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Role</label>
              <select value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)}>
                <option value="student">Student</option><option value="faculty">Faculty</option><option value="hod">HOD</option><option value="exam_controller">Exam Controller</option><option value="onboarding_staff">Onboarding Staff</option><option value="technical_support">Technical Support</option><option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Status</label>
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as AccountStatus)}>
                <option value="approved">Approved</option><option value="pending">Pending</option><option value="disabled">Disabled</option><option value="rejected">Rejected</option>
              </select>
            </div>
            {editRole === 'student' && collegeCodes.length > 0 && (
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>College Code</label>
                <select
                  value={editCollegeCodeId}
                  onChange={(e) => {
                    setEditCollegeCodeId(e.target.value);
                    setEditBatchId('');
                    setEditSectionId('');
                  }}
                >
                  <option value="">Unassigned</option>
                  {collegeCodes.map((c) => (
                    <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? ` (${c.numeric_code})` : ''} — {c.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Department</label>
              <select
                value={editDeptId}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setEditDeptId(nextDept);
                  if (programs.find((p) => p.id === editProgramId)?.department_id !== nextDept) { setEditProgramId(''); setEditBatchId(''); setEditSectionId(''); }
                  setEditSpecIds((prev) => prev.filter((id) => specializations.some((sp) => sp.id === id && sp.department_id === nextDept && (!sp.program_id || sp.program_id === editProgramId))));
                }}
              >
                <option value="">Unassigned</option>
                {departments
                  .filter((d) => editRole !== 'student' || !editCollegeCodeId || !deptCollegeMap[d.id]?.length || deptCollegeMap[d.id].includes(editCollegeCodeId) || d.id === editDeptId)
                  .map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </div>
            {editRole === 'student' && (
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Programme</label>
                <select value={editProgramId} onChange={(e) => {
                  const id = e.target.value;
                  const targetProgram = programs.find((p) => p.id === id);
                  setEditProgramId(id);
                  if (targetProgram) setEditDeptId(targetProgram.department_id);
                  setEditSectionId('');
                  setEditSpecIds((prev) => prev.filter((specId) => specializations.some((sp) => sp.id === specId && (!sp.program_id || sp.program_id === id) && sp.department_id === targetProgram?.department_id)));
                }}>
                  <option value="">Not assigned</option>
                  {programs.filter((p) => p.is_active && (!editDeptId || p.department_id === editDeptId) || p.id === editProgramId).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
                {editingUser.class_section_id && editProgramId !== (editingUser.program_id || '') && <small style={{ color: 'var(--text-muted)' }}>Programme transfer requires selecting a target section below. The previous enrollment will be retained as history.</small>}
              </div>
            )}
            {(editRole === 'faculty' || editRole === 'hod') && (
              <>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Employee ID</label><input value={editEmpId} onChange={(e) => setEditEmpId(e.target.value)} placeholder="e.g. FAC-***" /></div>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Designation</label><input value={editDesig} onChange={(e) => setEditDesig(e.target.value)} placeholder="Assistant Professor" /></div>
              </>
            )}
            {editRole === 'student' && (
              <>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Roll Number *</label><input value={editRollNo} onChange={(e) => setEditRollNo(e.target.value)} placeholder="Enter unique roll number" required /></div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, gap: 8 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>Specializations (Select 1 or more under Department)</label>
                    {editDeptId && (() => {
                      const avail = specializations.filter((sp) => sp.department_id === editDeptId && (!sp.program_id || sp.program_id === editProgramId));
                      if (avail.length === 0) return null;
                      const allSelected = avail.every((sp) => editSpecIds.includes(sp.id));
                      return (
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setEditSpecIds(allSelected ? [] : avail.map((sp) => sp.id))}>
                          {allSelected ? 'Clear All' : `Select All (${avail.length})`}
                        </button>
                      );
                    })()}
                  </div>
                  {!editDeptId ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Select a Department first to assign specializations.</div>
                  ) : specializations.filter((sp) => sp.department_id === editDeptId && (!sp.program_id || sp.program_id === editProgramId)).length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No specializations configured for this department yet (add in Academic Setup → 2. Specializations).</div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {specializations
                        .filter((sp) => sp.department_id === editDeptId && (!sp.program_id || sp.program_id === editProgramId))
                        .map((sp) => {
                          const checked = editSpecIds.includes(sp.id);
                          return (
                            <label
                              key={sp.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 6,
                                border: `1px solid ${checked ? 'var(--primary)' : 'var(--border)'}`,
                                background: checked ? 'var(--primary-soft, rgba(59,47,140,0.08))' : 'transparent',
                                fontSize: 12,
                                cursor: 'pointer',
                                fontWeight: checked ? 600 : 400,
                              }}
                            >
                              <input
                                type="checkbox"
                                style={{ width: 'auto' }}
                                checked={checked}
                                onChange={(e) =>
                                  setEditSpecIds((prev) =>
                                    e.target.checked ? [...prev, sp.id] : prev.filter((id) => id !== sp.id)
                                  )
                                }
                              />
                              {sp.code} — {sp.name}
                            </label>
                          );
                        })}
                    </div>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Active Batch</label>
                  <select
                    value={editBatchId}
                    onChange={(e) => {
                      const nextB = e.target.value;
                      setEditBatchId(nextB);
                      const bObj = activeBatches.find((b) => b.id === nextB);
                      if (bObj) setEditAdmYear(String(bObj.start_year));
                    }}
                  >
                    <option value="">Unassigned</option>
                    {activeBatches
                      .filter((b) => (!editProgramId || b.program_id === editProgramId) || b.id === editBatchId)
                      .map((b) => {
                        const ccObj = collegeCodes.find((c) => c.id === b.college_code_id);
                        return <option key={b.id} value={b.id}>{ccObj ? `[${ccObj.code}] ` : ''}{b.label}</option>;
                      })}
                  </select>
                </div>
                <div><label style={{ fontSize: 12, fontWeight: 600 }}>Admission Year</label><input type="number" min={2000} max={2100} value={editAdmYear} onChange={(e) => setEditAdmYear(e.target.value)} /></div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Semester (Change Sem)</label>
                  <select value={editSemNum} onChange={(e) => setEditSemNum(e.target.value)}>
                    <option value="">Keep current / Unassigned</option>
                    {semesters.map((s) => (
                      <option key={s.number} value={String(s.number)} disabled={!s.is_active && editingUser.semester_number !== s.number}>
                        {s.label}{s.is_active ? '' : ' (Archived)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Section Code (e.g. A, B, A1)</label>
                  <input value={editSectionCode} onChange={(e) => setEditSectionCode(e.target.value)} placeholder={editingUser.section_code || 'A'} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Exact Class &amp; Section</label>
                  <select value={editSectionId} onChange={(e) => setEditSectionId(e.target.value)}>
                    <option value="">Unchanged / Auto from Sem</option>
                    {sections.filter((s) => (!editProgramId || s.programId === editProgramId) && (!editCollegeCodeId || !s.collegeCodeId || s.collegeCodeId === editCollegeCodeId) && (!editBatchId || !s.batchId || s.batchId === editBatchId) || s.id === editSectionId).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </>
            )}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Gender</label>
              <select value={editGender} onChange={(e) => setEditGender(e.target.value)}>
                <option value="">Select</option><option value="Female">Female</option><option value="Male">Male</option><option value="Non-binary">Non-binary</option><option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Date of Birth</label><input type="date" value={editDob} onChange={(e) => setEditDob(e.target.value)} /></div>
            <div><label style={{ fontSize: 12, fontWeight: 600 }}>Address</label><input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={editBusy}>{editBusy ? 'Saving...' : 'Save Changes'}</button>
              <button type="button" className="btn" onClick={() => setEditingUser(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <section className="admin-approval-panel card" aria-labelledby="admin-approval-title">
        <div className="admin-approval-heading">
          <div>
            <span className="admin-approval-eyebrow">Review queue</span>
            <h2 id="admin-approval-title">Pending Registrations &amp; Approvals</h2>
            <p>Review each request, confirm its portal role, and optionally attach the correct academic placement before approval.</p>
          </div>
          <div className="admin-approval-count"><strong>{pending.length}</strong><span>awaiting review</span></div>
        </div>
        <div className="admin-approval-toolbar">
          <label className="admin-approval-search">
            <Search size={16} />
            <input value={pendingSearch} onChange={(e) => setPendingSearch(e.target.value)} placeholder="Search applicant name or email" aria-label="Search pending applicants" />
            {pendingSearch && <button type="button" onClick={() => setPendingSearch('')} aria-label="Clear applicant search"><X size={14} /></button>}
          </label>
          <label className="admin-approval-role-filter">
            <span>Requested role</span>
            <select value={pendingRoleFilter} onChange={(e) => setPendingRoleFilter(e.target.value as 'all' | UserRole)}>
              <option value="all">All roles ({pending.length})</option>
              <option value="student">Students ({pendingRoleCounts.student || 0})</option>
              <option value="faculty">Faculty ({pendingRoleCounts.faculty || 0})</option>
              <option value="hod">HOD ({pendingRoleCounts.hod || 0})</option>
              <option value="exam_controller">Exam Controller ({pendingRoleCounts.exam_controller || 0})</option>
              <option value="onboarding_staff">Onboarding Staff ({pendingRoleCounts.onboarding_staff || 0})</option>
              <option value="technical_support">Technical Support ({pendingRoleCounts.technical_support || 0})</option>
              <option value="admin">Admin ({pendingRoleCounts.admin || 0})</option>
            </select>
          </label>
          <div className="admin-approval-visible-count">Showing <strong>{filteredPending.length}</strong> of {pending.length}</div>
        </div>
        {pending.length > 0 && (
          <div className="admin-approval-bulkbar">
            <label className="admin-approval-select-visible">
              <input type="checkbox" checked={allVisiblePendingSelected} onChange={toggleVisiblePendingSelection} />
              <span>Select visible ({filteredPending.length})</span>
            </label>
            <span className="admin-approval-selected-count">{selectedPendingIds.size} selected</span>
            <div className="admin-approval-bulk-actions">
              <button type="button" className="btn btn-primary" disabled={selectedPendingIds.size === 0 || bulkApproveBusy || Boolean(pendingDecisionId)} onClick={() => void handleBulkPendingDecision('approved')}>
                <CheckCircle2 size={14} /> {bulkApproveBusy ? 'Processing…' : 'Approve selected (' + selectedPendingIds.size + ')'}
              </button>
              <button type="button" className="btn btn-danger" disabled={selectedPendingIds.size === 0 || bulkApproveBusy || Boolean(pendingDecisionId)} onClick={() => void handleBulkPendingDecision('rejected')}>
                Reject selected ({selectedPendingIds.size})
              </button>
              {selectedPendingIds.size > 0 && <button type="button" className="btn" onClick={() => setSelectedPendingIds(new Set())}>Clear selection</button>}
            </div>
          </div>
        )}
        <div className="admin-approval-list">
          {pending.length === 0 ? (
            <div className="admin-approval-empty"><CheckCircle2 size={26} /><strong>No pending registrations</strong><span>All registration requests have been reviewed.</span></div>
          ) : filteredPending.length === 0 ? (
            <div className="admin-approval-empty"><Search size={24} /><strong>No matching applicants</strong><span>Try another name, email address, or requested role.</span><button type="button" className="btn" onClick={() => { setPendingSearch(''); setPendingRoleFilter('all'); }}>Clear filters</button></div>
          ) : filteredPending.map((u) => {
            const d = getPendingDraft(u.id);
            const isStu = u.requested === 'student';
            const needsDepartment = isStu || u.requested === 'faculty' || u.requested === 'hod';
            const pDepts = departments.filter((dep) => !isStu || !d.collegeCodeId || !deptCollegeMap[dep.id]?.length || deptCollegeMap[dep.id].includes(d.collegeCodeId));
            const pProgs = programs.filter((pr) => pr.is_active && (!d.deptId || pr.department_id === d.deptId));
            const pBatches = activeBatches.filter((b) =>
              (!d.programId || b.program_id === d.programId) &&
              (!d.collegeCodeId || !b.college_code_id || b.college_code_id === d.collegeCodeId)
            );
            const pSecs = sections.filter((section) =>
              (!d.programId || section.programId === d.programId) &&
              (!d.collegeCodeId || !section.collegeCodeId || section.collegeCodeId === d.collegeCodeId) &&
              (!d.batchId || !section.batchId || section.batchId === d.batchId)
            );
            const isSaving = pendingDecisionId === u.id;
            const isBusy = Boolean(pendingDecisionId) || bulkApproveBusy;
            const missingStudentPlacement = isStu ? [
              collegeCodes.some((code) => code.is_active) && !d.collegeCodeId ? 'college code' : '',
              !d.deptId ? 'department' : '',
              !d.programId ? 'programme' : '',
              !d.batchId ? 'batch' : '',
              !d.sectionId ? 'section' : '',
            ].filter(Boolean) : [];
            return (
              <article className="admin-approval-card" key={u.id}>
                <div className="admin-approval-card-top">
                  <label className="admin-approval-card-check">
                    <input type="checkbox" checked={selectedPendingIds.has(u.id)} disabled={isBusy} onChange={() => setSelectedPendingIds((previous) => {
                      const next = new Set(previous);
                      if (next.has(u.id)) next.delete(u.id);
                      else next.add(u.id);
                      return next;
                    })} aria-label={'Select ' + u.name} />
                  </label>
                  <div className="admin-approval-avatar">{(u.name || u.email || '?').trim().charAt(0).toUpperCase()}</div>
                  <div className="admin-approval-applicant"><strong>{u.name || 'Name not provided'}</strong><span>{u.email}</span></div>
                  <label className="admin-approval-requested-role">
                    <span>Portal role</span>
                    <select value={u.requested} disabled={isBusy} onChange={(e) => setPending((previous) => previous.map((item) => item.id === u.id ? { ...item, requested: e.target.value } : item))}>
                      <option value="student">Student</option>
                      <option value="faculty">Faculty</option>
                      <option value="hod">HOD</option>
                      <option value="exam_controller">Exam Controller</option>
                      <option value="onboarding_staff">Onboarding Staff</option><option value="technical_support">Technical Support</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                </div>
                {needsDepartment && (
                  <div className="admin-approval-placement">
                    <div className="admin-approval-placement-heading">
                      <div>
                        <strong>{isStu ? 'Student academic placement' : 'Staff department'}</strong>
                        <span>{isStu ? 'Attach the applicant to the correct campus and intake. Missing placement can be completed later.' : 'Assign the staff member to a department if applicable.'}</span>
                      </div>
                      {isStu && <span className={'badge ' + (missingStudentPlacement.length === 0 ? 'badge-success' : 'badge-warn')}>{missingStudentPlacement.length === 0 ? 'Placement ready' : missingStudentPlacement.length + ' detail(s) missing'}</span>}
                    </div>
                    <div className="admin-approval-fields">
                      {isStu && collegeCodes.some((code) => code.is_active) && (
                        <label><span>College code</span>
                          <select value={d.collegeCodeId} disabled={isBusy} onChange={(e) => setPendingDraftField(u.id, { collegeCodeId: e.target.value, deptId: '', programId: '', batchId: '', sectionId: '' })}>
                            <option value="">Select college code</option>
                            {collegeCodes.filter((code) => code.is_active).map((code) => <option key={code.id} value={code.id}>{code.code}{code.numeric_code ? '-' + code.numeric_code : ''} — {code.name}</option>)}
                          </select>
                        </label>
                      )}
                      <label><span>Department</span>
                        <select value={d.deptId} disabled={isBusy} onChange={(e) => {
                          const nextDepartmentId = e.target.value;
                          const matchingPrograms = nextDepartmentId ? programs.filter((program) => program.is_active && program.department_id === nextDepartmentId) : [];
                          setPendingDraftField(u.id, { deptId: nextDepartmentId, programId: matchingPrograms.length === 1 ? matchingPrograms[0].id : '', batchId: '', sectionId: '' });
                        }}>
                          <option value="">Select department</option>
                          {pDepts.map((department) => <option key={department.id} value={department.id}>{department.code} — {department.name}</option>)}
                        </select>
                      </label>
                      {isStu && (
                        <>
                          <label><span>Programme</span>
                            <select value={d.programId} disabled={isBusy || !d.deptId} onChange={(e) => setPendingDraftField(u.id, { programId: e.target.value, deptId: programs.find((program) => program.id === e.target.value)?.department_id || d.deptId, batchId: '', sectionId: '' })}>
                              <option value="">Select programme</option>
                              {pProgs.map((program) => <option key={program.id} value={program.id}>{program.code} — {program.name}</option>)}
                            </select>
                          </label>
                          <label><span>Intake batch</span>
                            <select value={d.batchId} disabled={isBusy || !d.programId} onChange={(e) => setPendingDraftField(u.id, { batchId: e.target.value, sectionId: '' })}>
                              <option value="">Select active batch</option>
                              {pBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.label}{batch.college_code_id ? '' : ' · Legacy/unscoped'}</option>)}
                            </select>
                          </label>
                          <label><span>Class / section</span>
                            <select value={d.sectionId} disabled={isBusy || !d.programId} onChange={(e) => setPendingDraftField(u.id, { sectionId: e.target.value })}>
                              <option value="">Select section</option>
                              {pSecs.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
                            </select>
                          </label>
                          <label><span>Student roll number</span><input value={d.rollNo} disabled={isBusy} placeholder="Optional; a temporary code may be used" onChange={(e) => setPendingDraftField(u.id, { rollNo: e.target.value })} /></label>
                        </>
                      )}
                      {(u.requested === 'faculty' || u.requested === 'hod') && (
                        <label><span>Employee ID</span><input value={d.empId} disabled={isBusy} placeholder="Optional employee ID" onChange={(e) => setPendingDraftField(u.id, { empId: e.target.value })} /></label>
                      )}
                    </div>
                    {isStu && missingStudentPlacement.length > 0 && (
                      <div className="admin-approval-placement-note"><AlertCircle size={14} /> Missing {missingStudentPlacement.join(', ')}. Approval remains available; complete placement now or assign the student afterwards.</div>
                    )}
                  </div>
                )}
                <div className="admin-approval-card-footer">
                  <span className="admin-approval-queue-state"><Clock3 size={14} /> Awaiting admin review</span>
                  <div>
                    <button type="button" className="btn btn-primary" disabled={isBusy} onClick={() => void handleDecision(u.id, 'approved', u.requested)}>
                      <CheckCircle2 size={14} /> {isSaving ? 'Saving…' : 'Approve'}
                    </button>
                    <button type="button" className="btn btn-danger" disabled={isBusy} onClick={() => void handleDecision(u.id, 'rejected', u.requested)}>Reject</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {!demo && (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 15.5, margin: '0 0 10px' }}>Enroll Approved Student in Class &amp; Section</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!enrollStudentId || !enrollSectionId) return;
                const secObj = sections.find((sc) => sc.id === enrollSectionId);
                await assignStudentsToBatchSection([enrollStudentId], secObj?.batchId || null, enrollSectionId);
              }}
              style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr auto', gap: 12, alignItems: 'end' }}
            >
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Approved Student</label>
                <select value={enrollStudentId} onChange={(e) => { setEnrollStudentId(e.target.value); setEnrollSectionId(''); }} required>
                  {allUsers.filter((u) => u.role === 'student' && u.status === 'approved').map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Class &amp; Section</label>
                <select value={enrollSectionId} onChange={(e) => setEnrollSectionId(e.target.value)} required>
                  {eligibleEnrollmentSections.length === 0 ? <option value="">{sections.length === 0 ? 'Create a class in Academic Setup first' : 'No sections in this student programme'}</option> : eligibleEnrollmentSections.map((sec) => <option key={sec.id} value={sec.id}>{sec.label}</option>)}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={!enrollStudentId || !enrollSectionId || !eligibleEnrollmentSections.some((section) => section.id === enrollSectionId)}>Enroll Student</button>
            </form>
          </div>

          <div className="card erp-v2-workspace-card" style={{ padding: 0 }}>
            <div className="erp-v2-toolbar">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="erp-v2-segmented">
                    <button
                      type="button"
                      className={`btn ${directoryTab === 'students' ? 'btn-primary' : ''}`}
                      onClick={() => { setDirectoryTab('students'); setRoleFilter('all'); }}
                    >
                      Students View ({studentCount})
                    </button>
                    <button
                      type="button"
                      className={`btn ${directoryTab === 'faculty' ? 'btn-primary' : ''}`}
                      onClick={() => { setDirectoryTab('faculty'); setClassFilter('all'); setAssignmentFilter('all'); }}
                    >
                      Faculty &amp; Staff View ({facultyStaffCount})
                    </button>
                  </div>
                  {directoryTab === 'students' && (
                    <div className="erp-v2-segmented">
                      <button
                        type="button"
                        className={`btn ${studentViewMode === 'by_batch' ? 'btn-primary' : ''}`}
                        onClick={() => setStudentViewMode('by_batch')}
                      >
                        Grouped by Batch
                      </button>
                      <button
                        type="button"
                        className={`btn ${studentViewMode === 'flat' ? 'btn-primary' : ''}`}
                        onClick={() => setStudentViewMode('flat')}
                      >
                        Classic Flat Table
                      </button>
                    </div>
                  )}
                  <span className="badge" style={{ fontSize: 12, padding: '4px 10px' }}>
                    Showing {filteredUsers.length} {directoryTab === 'students' ? 'student(s)' : 'faculty/staff member(s)'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={() => { setNewRole('student'); setShowAddModal(true); }}>+ Add Student</button>
                  <button type="button" className="btn" onClick={() => { setNewRole('faculty'); setShowAddModal(true); }}>+ Add Faculty / Staff</button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input style={{ width: 210 }} placeholder={directoryTab === 'students' ? 'Search student, email, roll...' : 'Search faculty / staff...'} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                <select style={{ width: 'auto' }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                  <option value="all">All Departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                </select>
                {directoryTab === 'students' ? (
                  <>
                    {collegeCodes.length > 0 && (
                      <select style={{ width: 'auto' }} value={collegeCodeIdFilter} onChange={(e) => { setCollegeCodeIdFilter(e.target.value); setClassFilter('all'); }}>
                        <option value="all">All College Codes</option>
                        {collegeCodes.map((cc) => <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''}</option>)}
                      </select>
                    )}
                    <select style={{ width: 'auto' }} value={programFilter} onChange={(e) => { setProgramFilter(e.target.value); setClassFilter('all'); }}>
                      <option value="all">All Programmes (MCA/MBA)</option>
                      {programs.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                    </select>
                    <select style={{ width: 'auto' }} value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
                      <option value="all">All Batches</option>
                      {activeBatches
                        .filter((b) => (programFilter === 'all' || b.program_id === programFilter))
                        .map((b) => {
                          const ccObj = collegeCodes.find((c) => c.id === b.college_code_id);
                          return <option key={b.id} value={b.id}>{ccObj ? `[${ccObj.code}] ` : ''}{b.label}</option>;
                        })}
                      <option value="unassigned">Unassigned Batch</option>
                    </select>
                    <select style={{ width: 'auto' }} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                      <option value="all">All Classes / Sections</option>
                      {sections
                        .filter((s) => (collegeCodeIdFilter === 'all' || s.collegeCodeId === collegeCodeIdFilter) && (programFilter === 'all' || s.programId === programFilter))
                        .map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      <option value="unassigned">Unassigned Class</option>
                    </select>
                    <select style={{ width: 'auto' }} value={assignmentFilter} onChange={(e) => setAssignmentFilter(e.target.value as any)}>
                      <option value="all">Assigned &amp; Unassigned</option>
                      <option value="assigned">Assigned Only</option>
                      <option value="unassigned">Unassigned Only</option>
                    </select>
                    <input style={{ width: 155 }} placeholder="College / Roll code..." value={collegeCodeFilter} onChange={(e) => setCollegeCodeFilter(e.target.value)} />
                  </>
                ) : (
                  <select style={{ width: 'auto' }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as any)}>
                    <option value="all">All Staff Roles</option>
                    <option value="faculty">Faculty</option>
                    <option value="hod">HOD</option>
                    <option value="exam_controller">Exam Controller</option>
                    <option value="onboarding_staff">Onboarding Staff</option><option value="technical_support">Technical Support</option>
                    <option value="admin">Admin</option>
                  </select>
                )}
                {directoryTab === 'students' && (
                  <select
                    style={{ width: 'auto' }}
                    value={academicStatusFilter}
                    onChange={(e) => setAcademicStatusFilter(e.target.value as any)}
                    title="Filter students by academic lifecycle status"
                  >
                    <option value="all">All Lifecycle Statuses</option>
                    <option value="active">Active</option>
                    <option value="detained">Detained</option>
                    <option value="completed_with_backlog">Completed (Backlog)</option>
                    <option value="passed_out">Passed Out (Alumni)</option>
                    <option value="discontinued">Discontinued / TC</option>
                  </select>
                )}
                <select style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
                  <option value="all">All Statuses</option><option value="approved">Approved</option><option value="disabled">Disabled</option><option value="rejected">Rejected</option>
                </select>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSearchQuery('');
                    setDeptFilter('all');
                    setClassFilter('all');
                    setAssignmentFilter('all');
                    setCollegeCodeFilter('');
                    setCollegeCodeIdFilter('all');
                    setProgramFilter('all');
                    setBatchFilter('all');
                    setRoleFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  Reset
                </button>
              </div>
              {directoryTab === 'students' && filteredUsers.length > 0 && (
                <div className="erp-v2-bulk-bar">
                  <select
                    style={{ width: 'auto', fontSize: 12, padding: '4px 8px' }}
                    value={studentDirSort}
                    onChange={(e) => setStudentDirSort(e.target.value as 'roll_no' | 'name')}
                    title="Sort students before bulk-selecting blocks"
                  >
                    <option value="roll_no">Sort: Roll / HTN</option>
                    <option value="name">Sort: Name (A–Z)</option>
                  </select>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={dirBulkPickCount}
                      onChange={(e) => setDirBulkPickCount(Math.max(1, Number(e.target.value) || 1))}
                      style={{ width: 62, fontSize: 12, padding: '4px 6px' }}
                      title="Pick first N sorted students for bulk section assignment"
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 9px', fontSize: 12 }}
                      onClick={() => setSelectedStudentDirIds(new Set(sortedFilteredUsers.slice(0, dirBulkPickCount).map((x) => x.id)))}
                    >
                      Select First {Math.min(dirBulkPickCount, sortedFilteredUsers.length)}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => setSelectedStudentDirIds(selectedStudentDirIds.size === sortedFilteredUsers.length ? new Set() : new Set(sortedFilteredUsers.map((x) => x.id)))}
                  >
                    {selectedStudentDirIds.size === sortedFilteredUsers.length ? 'Clear Selection' : `Select All Visible (${sortedFilteredUsers.length})`}
                  </button>
                  {selectedStudentDirIds.size > 0 && (
                    <>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>{selectedStudentDirIds.size} selected → Bulk Assign:</span>
                      {collegeCodes.length > 0 && (
                        <select style={{ width: 'auto', fontSize: 12 }} value={dirBulkCcId} onChange={(e) => { setDirBulkCcId(e.target.value); setDirBulkBatchId(''); setDirBulkSecId(''); }}>
                          <option value="">College Code…</option>
                          {collegeCodes.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.code}{c.numeric_code ? `-${c.numeric_code}` : ''}</option>)}
                        </select>
                      )}
                      <select style={{ width: 'auto', fontSize: 12 }} value={dirBulkProgId} onChange={(e) => { setDirBulkProgId(e.target.value); setDirBulkBatchId(''); setDirBulkSecId(''); }}>
                        <option value="">Programme…</option>
                        {programs.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
                      </select>
                      <select style={{ width: 'auto', fontSize: 12 }} value={dirBulkBatchId} onChange={(e) => { setDirBulkBatchId(e.target.value); setDirBulkSecId(''); }}>
                        <option value="">Active Batch…</option>
                        {activeBatches
                          .filter((b) => (!dirBulkProgId || b.program_id === dirBulkProgId) && true)
                          .map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                      </select>
                      <select style={{ width: 'auto', fontSize: 12 }} value={dirBulkSecId} onChange={(e) => setDirBulkSecId(e.target.value)}>
                        <option value="">Section…</option>
                        {sections
                          .filter((s) => (!dirBulkProgId || s.programId === dirBulkProgId) && (!dirBulkCcId || !s.collegeCodeId || s.collegeCodeId === dirBulkCcId) && (!dirBulkBatchId || !s.batchId || s.batchId === dirBulkBatchId))
                          .map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                      <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} disabled={dirBulkBusy} onClick={() => void handleBulkAssignDirectoryStudents()}>
                        {dirBulkBusy ? 'Applying…' : `Apply to ${selectedStudentDirIds.size}`}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            {directoryTab === 'students' && studentViewMode === 'by_batch' ? (() => {
              const visibleBatches = activeBatches.filter(
                (b) =>
                  (batchFilter === 'all' || batchFilter === b.id) &&
                  (programFilter === 'all' || b.program_id === programFilter)
              );
              const activeBatchIdSet = new Set(activeBatches.map((b) => b.id));
              const noBatchStudents = filteredUsers.filter((u) => !u.batch_id || !activeBatchIdSet.has(u.batch_id));
              const noBatchSecs = sections.filter((sc) => {
                const nb = activeBatches.find((b) => b.id === noBatchTargetBatchId);
                if (!nb) return true;
                return sc.programId === nb.program_id && (!sc.batchId || sc.batchId === nb.id);
              });

              return (
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {visibleBatches.length === 0 && noBatchStudents.length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 4px' }}>
                      No students match the current filters.
                    </div>
                  ) : (
                    <>
                      {visibleBatches.map((b) => {
                        const ccObj = collegeCodes.find((c) => c.id === b.college_code_id);
                        const progObj = programs.find((pr) => pr.id === b.program_id);
                        const bStudents = filteredUsers.filter((u) => u.batch_id === b.id);
                        const bUnassigned = bStudents.filter((u) => !u.class_section_id);
                        const bSecs = sections.filter(
                          (sc) =>
                            sc.programId === b.program_id &&
                            (!sc.batchId || sc.batchId === b.id)
                        );
                        const activeChip = batchSecFilter[b.id] || 'all';
                        const shownStudents = bStudents.filter((u) => {
                          if (activeChip === 'unassigned') return !u.class_section_id;
                          if (activeChip !== 'all') return u.class_section_id === activeChip;
                          return true;
                        });
                        const selectedInBatch = shownStudents.filter((u) => selectedStudentDirIds.has(u.id)).map((u) => u.id);
                        const bulkTargetSec = batchAssignTarget[b.id] || (bSecs[0]?.id || '');

                        return (
                          <div key={b.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--surface-2, rgba(148,163,184,0.05))', display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {ccObj && <span className="badge badge-primary" style={{ fontSize: 11 }}>{ccObj.code}{ccObj.numeric_code ? `-${ccObj.numeric_code}` : ''}</span>}
                                <strong style={{ fontSize: 15 }}>{progObj ? `${progObj.code} · ` : ''}{b.label}</strong>
                                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                                  {bStudents.length} student(s) · {bUnassigned.length} unassigned
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {bUnassigned.length > 0 && (
                                  <button
                                    type="button"
                                    className="btn"
                                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                                    onClick={() => setSelectedStudentDirIds((prev) => {
                                      const next = new Set(prev);
                                      bUnassigned.forEach((u) => next.add(u.id));
                                      return next;
                                    })}
                                  >
                                    Select Unassigned ({bUnassigned.length})
                                  </button>
                                )}
                                {bUnassigned.length > 0 && bSecs.length >= 2 && (
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                                    disabled={dirBulkBusy}
                                    onClick={() => void handleAutoSplitBatchUnassigned(b.id, bUnassigned.map((u) => u.id), bSecs)}
                                  >
                                    ⚡ Auto-Split ({bUnassigned.length})
                                  </button>
                                )}
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button type="button" className={`btn ${activeChip === 'all' ? 'btn-primary' : ''}`} style={{ padding: '3px 9px', fontSize: 11.5 }} onClick={() => setBatchSecFilter((p) => ({ ...p, [b.id]: 'all' }))}>
                                All ({bStudents.length})
                              </button>
                              <button type="button" className={`btn ${activeChip === 'unassigned' ? 'btn-primary' : ''}`} style={{ padding: '3px 9px', fontSize: 11.5 }} onClick={() => setBatchSecFilter((p) => ({ ...p, [b.id]: 'unassigned' }))}>
                                Unassigned ({bUnassigned.length})
                              </button>
                              {bSecs.map((sc) => {
                                const cnt = bStudents.filter((u) => u.class_section_id === sc.id).length;
                                return (
                                  <button key={sc.id} type="button" className={`btn ${activeChip === sc.id ? 'btn-primary' : ''}`} style={{ padding: '3px 9px', fontSize: 11.5 }} onClick={() => setBatchSecFilter((p) => ({ ...p, [b.id]: sc.id }))}>
                                    {sc.label} ({cnt})
                                  </button>
                                );
                              })}
                            </div>

                            {selectedInBatch.length > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 9, background: 'rgba(37, 99, 235, 0.1)', border: '1px solid rgba(37, 99, 235, 0.28)' }}>
                                <span style={{ fontSize: 12.5, fontWeight: 700 }}>{selectedInBatch.length} student(s) selected in {b.label}</span>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                  <select style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }} value={bulkTargetSec} onChange={(e) => setBatchAssignTarget((p) => ({ ...p, [b.id]: e.target.value }))}>
                                    <option value="">Pick Class / Section…</option>
                                    {bSecs.map((sc) => <option key={sc.id} value={sc.id}>{sc.label}</option>)}
                                  </select>
                                  <button type="button" className="btn btn-primary" style={{ padding: '5px 11px', fontSize: 12 }} disabled={dirBulkBusy || !bulkTargetSec} onClick={() => void assignStudentsToBatchSection(selectedInBatch, b.id, bulkTargetSec)}>
                                    {dirBulkBusy ? 'Assigning…' : `✓ Assign ${selectedInBatch.length}`}
                                  </button>
                                  <button type="button" className="btn" style={{ padding: '5px 9px', fontSize: 12 }} onClick={() => setSelectedStudentDirIds((prev) => { const next = new Set(prev); selectedInBatch.forEach((id) => next.delete(id)); return next; })}>
                                    Clear
                                  </button>
                                </div>
                              </div>
                            )}

                            {shownStudents.length === 0 ? (
                              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '6px 2px' }}>No students in this filter.</div>
                            ) : (
                              <div className="erp-table-wrap">
                                <table className="erp-table">
                                  <thead>
                                    <tr>
                                      <th style={{ width: 34 }}>
                                        <input
                                          type="checkbox"
                                          style={{ width: 'auto' }}
                                          checked={shownStudents.length > 0 && selectedInBatch.length === shownStudents.length}
                                          onChange={() => setSelectedStudentDirIds((prev) => {
                                            const next = new Set(prev);
                                            if (selectedInBatch.length === shownStudents.length) shownStudents.forEach((u) => next.delete(u.id));
                                            else shownStudents.forEach((u) => next.add(u.id));
                                            return next;
                                          })}
                                        />
                                      </th>
                                      <th>Student &amp; Roll No / HTN</th>
                                      <th>Current Class</th>
                                      <th>Quick Assign / Switch ({b.label})</th>
                                      <th>Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {shownStudents.map((u) => {
                                      const rowSec = rowQuickSecDraft[u.id] ?? (u.class_section_id || (bSecs[0]?.id || ''));
                                      return (
                                        <tr key={u.id}>
                                          <td>
                                            <input
                                              type="checkbox"
                                              style={{ width: 'auto' }}
                                              checked={selectedStudentDirIds.has(u.id)}
                                              onChange={() => setSelectedStudentDirIds((prev) => { const next = new Set(prev); if (next.has(u.id)) next.delete(u.id); else next.add(u.id); return next; })}
                                            />
                                          </td>
                                          <td>
                                            <Link to={`/students/${u.id}`} style={{ fontWeight: 600, color: 'var(--primary)', textDecoration: 'none' }}>{u.name}</Link>
                                            <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                              {rollMap[u.id] || 'No Roll/HTN'} · {u.email}
                                            </div>
                                          </td>
                                          <td>
                                            {u.class_section_label ? (
                                              <span className="badge badge-success" style={{ fontSize: 11 }}>{u.class_section_label}</span>
                                            ) : (
                                              <span className="badge badge-warn" style={{ fontSize: 11 }}>Not Assigned</span>
                                            )}
                                          </td>
                                          <td>
                                            <select
                                              style={{ width: 'auto', maxWidth: 260, padding: '4px 8px', fontSize: 12 }}
                                              value={rowSec}
                                              onChange={(e) => setRowQuickSecDraft((p) => ({ ...p, [u.id]: e.target.value }))}
                                            >
                                              <option value="">Select Section…</option>
                                              {bSecs.map((sc) => <option key={sc.id} value={sc.id}>{sc.label}</option>)}
                                            </select>
                                          </td>
                                          <td>
                                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                              <button
                                                type="button"
                                                className="btn btn-primary"
                                                style={{ padding: '4px 10px', fontSize: 12 }}
                                                disabled={dirBulkBusy || !rowSec || rowSec === u.class_section_id}
                                                onClick={() => void assignStudentsToBatchSection([u.id], b.id, rowSec)}
                                              >
                                                {u.class_section_id ? 'Switch' : 'Assign'}
                                              </button>
                                              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => openEditModal(u)} title="Edit full profile">
                                                <Edit3 size={13} /> Edit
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
                          </div>
                        );
                      })}

                      {noBatchStudents.length > 0 && (
                        <div style={{ border: '1px solid rgba(217, 119, 6, 0.45)', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <div>
                              <strong style={{ fontSize: 14.5 }}>Students Without a Batch ({noBatchStudents.length})</strong>
                              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Assign a Batch and Section in one click to move them into their batch group above.</div>
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                              <select style={{ width: 'auto', fontSize: 12 }} value={noBatchTargetBatchId} onChange={(e) => { setNoBatchTargetBatchId(e.target.value); setNoBatchTargetSecId(''); }}>
                                <option value="">Select Batch…</option>
                                {activeBatches.map((b) => {
                                  const cc = collegeCodes.find((c) => c.id === b.college_code_id);
                                  const pr = programs.find((x) => x.id === b.program_id);
                                  return <option key={b.id} value={b.id}>{cc ? `[${cc.code}] ` : ''}{pr ? `${pr.code} · ` : ''}{b.label}</option>;
                                })}
                              </select>
                              <select style={{ width: 'auto', fontSize: 12 }} value={noBatchTargetSecId} onChange={(e) => setNoBatchTargetSecId(e.target.value)}>
                                <option value="">Section (Optional)…</option>
                                {noBatchSecs.map((sc) => <option key={sc.id} value={sc.id}>{sc.label}</option>)}
                              </select>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '5px 10px', fontSize: 12 }}
                                disabled={dirBulkBusy || !noBatchTargetBatchId}
                                onClick={() => void assignStudentsToBatchSection(noBatchStudents.map((u) => u.id), noBatchTargetBatchId, noBatchTargetSecId || null)}
                              >
                                Move All ({noBatchStudents.length})
                              </button>
                            </div>
                          </div>
                          <div className="erp-table-wrap">
                            <table className="erp-table">
                              <thead><tr><th>Student</th><th>Email / Roll No</th><th>Current Class</th><th>Action</th></tr></thead>
                              <tbody>
                                {noBatchStudents.map((u) => (
                                  <tr key={u.id}>
                                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                                    <td className="mono" style={{ fontSize: 12 }}>{rollMap[u.id] || '—'} · {u.email}</td>
                                    <td>{u.class_section_label || <span className="badge badge-warn">Unassigned</span>}</td>
                                    <td>
                                      <div style={{ display: 'flex', gap: 6 }}>
                                        {noBatchTargetBatchId && (
                                          <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 12 }} disabled={dirBulkBusy} onClick={() => void assignStudentsToBatchSection([u.id], noBatchTargetBatchId, noBatchTargetSecId || null)}>
                                            Move
                                          </button>
                                        )}
                                        <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => openEditModal(u)}><Edit3 size={13} /> Edit</button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })() : (
            <div className="erp-table-wrap"><table className="erp-table">
              <thead><tr><th>Name</th><th>Email</th><th>Role / Status</th><th>Class / Section / Batch</th><th>Department</th><th>Roll No</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {directoryTab === 'students' && (
                          <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={selectedStudentDirIds.has(u.id)}
                            onChange={() => setSelectedStudentDirIds((prev) => { const next = new Set(prev); if (next.has(u.id)) next.delete(u.id); else next.add(u.id); return next; })}
                          />
                        )}
                        <span>{u.avatar_icon}</span>
                        {u.role === 'student' ? (
                          <Link to={`/students/${u.id}`} style={{ fontWeight: 600, color: 'var(--primary)', textDecoration: 'none' }}>{u.name}</Link>
                        ) : (
                          <span style={{ fontWeight: 600 }}>{u.name}</span>
                        )}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>{u.email}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <select
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                          disabled={u.id === profile?.id}
                          value={roleDraft[u.id] ?? u.role}
                          onChange={(e) => setRoleDraft((prev) => ({ ...prev, [u.id]: e.target.value as UserRole }))}
                        >
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                          <option value="hod">HOD</option>
                          <option value="exam_controller">Exam Controller</option>
                          <option value="onboarding_staff">Onboarding Staff</option><option value="technical_support">Technical Support</option>
                          <option value="admin">Admin</option>
                        </select>
                        {customRoles.length > 0 && (
                          <select
                            style={{ width: 'auto', padding: '3px 6px', fontSize: 11.5 }}
                            disabled={u.id === profile?.id}
                            value={customRoleDraft[u.id] ?? (u.custom_role_id || '')}
                            onChange={(e) => {
                              const cid = e.target.value;
                              setCustomRoleDraft((prev) => ({ ...prev, [u.id]: cid }));
                              const found = customRoles.find((c) => c.id === cid);
                              if (found) setRoleDraft((prev) => ({ ...prev, [u.id]: found.base_portal }));
                            }}
                          >
                            <option value="">No custom role</option>
                            {customRoles.map((cr) => <option key={cr.id} value={cr.id}>{cr.name}</option>)}
                          </select>
                        )}
                        {u.status !== 'approved' && <span className="badge badge-danger">{u.status.toUpperCase()}</span>}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      {u.role === 'student' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span>{u.enrolledClass || <span style={{ color: 'var(--text-muted)' }}>Not enrolled</span>}</span>
                          <select
                            style={{ width: 'auto', padding: '3px 6px', fontSize: 11.5 }}
                            value={semDraft[u.id] ?? (u.semester_number ? String(u.semester_number) : '')}
                            onChange={(e) => setSemDraft((prev) => ({ ...prev, [u.id]: e.target.value }))}
                            title="Change student semester (click Save to apply)"
                          >
                            <option value="">Set Sem...</option>
                            {semesters.map((s) => (
                              <option key={s.number} value={String(s.number)} disabled={!s.is_active && u.semester_number !== s.number}>
                                Sem {s.number}{s.is_active ? '' : ' (Archived)'}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <select
                          style={{ width: 'auto' }}
                          value={deptDraft[u.id] ?? (u.department_id || '')}
                          onChange={(e) => {
                            const nextDept = e.target.value;
                            setDeptDraft((prev) => ({ ...prev, [u.id]: nextDept }));
                            if ((roleDraft[u.id] ?? u.role) === 'student') {
                              const matchingProgs = programs.filter((pr) => pr.department_id === nextDept);
                              if (matchingProgs.length === 1) {
                                setProgDraft((prev) => ({ ...prev, [u.id]: matchingProgs[0].id }));
                              } else if (nextDept && progDraft[u.id] && !matchingProgs.some((pr) => pr.id === progDraft[u.id])) {
                                setProgDraft((prev) => ({ ...prev, [u.id]: '' }));
                              }
                            }
                          }}
                        >
                          <option value="">Unassigned</option>
                          {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                        </select>
                        {(roleDraft[u.id] ?? u.role) === 'student' && (() => {
                          const rowDeptId = deptDraft[u.id] ?? (u.department_id || '');
                          const rowProgs = rowDeptId ? programs.filter((pr) => pr.department_id === rowDeptId) : programs;
                          const effectiveVal = progDraft[u.id] ?? (u.program_id || (rowProgs.length === 1 ? rowProgs[0].id : ''));
                          return (
                            <select
                              style={{ width: 'auto', padding: '3px 6px', fontSize: 11.5 }}
                              value={effectiveVal}
                              onChange={(e) => {
                                const pid = e.target.value;
                                setProgDraft((prev) => ({ ...prev, [u.id]: pid }));
                                const foundProg = programs.find((pr) => pr.id === pid);
                                if (foundProg?.department_id && !rowDeptId) {
                                  setDeptDraft((prev) => ({ ...prev, [u.id]: foundProg.department_id }));
                                }
                              }}
                              title="Assign Programme (required for semester change)"
                            >
                              <option value="">Select Programme...</option>
                              {(rowProgs.length > 0 ? rowProgs : programs).map((pr) => (
                                <option key={pr.id} value={pr.id}>{pr.code} — {pr.name}</option>
                              ))}
                            </select>
                          );
                        })()}
                      </div>
                    </td>
                    <td>
                      {(roleDraft[u.id] ?? u.role) === 'student' && (
                        <input
                          value={rollDraft[u.id] ?? ''}
                          onChange={(e) => setRollDraft((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          placeholder="e.g. ROLL***"
                          style={{ width: 90 }}
                        />
                      )}
                    </td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {u.role === 'student' && (
                        <Link to={`/students/${u.id}`} className="btn" style={{ textDecoration: 'none', padding: '4px 9px' }} title="Open Student Dashboard">
                          <ExternalLink size={13} /> Dashboard
                        </Link>
                      )}
                      <button type="button"
                        className="btn btn-primary"
                        style={{ padding: '4px 10px' }}
                        onClick={async () => {
                          const nextRole = roleDraft[u.id] ?? u.role;
                          const nextCustomRoleId = (customRoleDraft[u.id] ?? u.custom_role_id ?? '') || null;
                          const deptId = (deptDraft[u.id] ?? u.department_id ?? '') || null;
                          const rollVal = (rollDraft[u.id] ?? '').trim() || null;
                          if (u.id !== profile?.id && (nextRole !== u.role || nextCustomRoleId !== (u.custom_role_id || null))) {
                            const { error: rErr } = await supabase.rpc('admin_change_user_role', {
                              p_user_id: u.id,
                              p_role: nextRole,
                              p_custom_role_id: nextCustomRoleId,
                            });
                            if (rErr) { setCsvNotice(`Error updating role: ${rErr.message}`); return; }
                          }
                          const rowDeptProgs = deptId ? programs.filter((pr) => pr.department_id === deptId) : [];
                          const resolvedProgId = nextRole === 'student'
                            ? ((progDraft[u.id] !== undefined ? progDraft[u.id] : (u.program_id || (rowDeptProgs.length === 1 ? rowDeptProgs[0].id : ''))) || null)
                            : null;
                          const effectiveDeptId = deptId || (resolvedProgId ? (programs.find((pr) => pr.id === resolvedProgId)?.department_id || null) : null);
                          const { error } = await supabase.rpc('admin_update_user_academic', {
                            p_user_id: u.id,
                            p_department_id: effectiveDeptId,
                            p_roll_no: nextRole === 'student' ? rollVal : null,
                          });
                          if (error) { setCsvNotice(`Error saving: ${error.message}`); return; }
                          if (nextRole === 'student' && resolvedProgId && resolvedProgId !== (u.program_id || null)) {
                            const { error: profErr } = await supabase.rpc('admin_save_student_full_profile_v59', {
                              p_user_id: u.id,
                              p_college_code_id: u.college_code_id || null,
                              p_department_id: effectiveDeptId,
                              p_program_id: resolvedProgId,
                              p_batch_id: u.batch_id || null,
                              p_class_section_id: null,
                              p_roll_no: rollVal,
                              p_admission_year: null,
                            });
                            if (profErr) {
                              const { error: fbErr } = await supabase.from('student_profiles').upsert(
                                {
                                  user_id: u.id,
                                  program_id: resolvedProgId,
                                  roll_no: rollVal || rollMap[u.id] || `TEMP-${u.id.replace(/-/g, '').slice(0, 8)}`,
                                  admission_year: admYearMap[u.id] || new Date().getFullYear(),
                                },
                                { onConflict: 'user_id' }
                              );
                              if (fbErr) {
                                setCsvNotice(`Saved academic info, but could not assign Programme: ${fbErr.message}`);
                                loadUsers();
                                return;
                              }
                            }
                            setProgDraft((prev) => { const c = { ...prev }; delete c[u.id]; return c; });
                          }
                          const nextSemStr = semDraft[u.id];
                          if (nextRole === 'student' && nextSemStr && Number(nextSemStr) !== (u.semester_number ?? null)) {
                            if (!resolvedProgId) {
                              setCsvNotice(`Please select a Programme (e.g. MBA / MCA) for ${u.name} before changing semester.`);
                              loadUsers();
                              return;
                            }
                            const { error: semErr } = await supabase.rpc('admin_change_student_semester', {
                              p_student_id: u.id,
                              p_semester_number: Number(nextSemStr),
                              p_section_code: u.section_code || null,
                              p_reason: 'Quick semester change from Admin Users table',
                            });
                            if (semErr) { setCsvNotice(`Saved academic info, but semester change failed: ${semErr.message}`); loadUsers(); return; }
                            setSemDraft((prev) => { const c = { ...prev }; delete c[u.id]; return c; });
                            setCsvNotice(`Updated ${u.name} to Semester ${nextSemStr} (historical attendance & marks preserved).`);
                            loadUsers();
                            return;
                          }
                          setCsvNotice(`Saved role (${nextRole.toUpperCase()}) & academic details for ${u.name}.`);
                          loadUsers();
                        }}
                      >
                        Save
                      </button>
                      <button type="button" className="btn" style={{ padding: '4px 9px' }} onClick={() => openEditModal(u)} title="Edit full user profile">
                        <Edit3 size={13} /> Edit
                      </button>
                      {u.role === 'student' && (u.academic_status || 'active') === 'detained' && (
                        <button type="button"
                          className="btn"
                          style={{ padding: '4px 9px', borderColor: 'var(--success)', color: 'var(--success)' }}
                          title="Re-admit detained student into an active section"
                          onClick={async () => {
                            const targetSec = sections.find((s) => s.programId === u.program_id) || sections[0];
                            if (!targetSec) { setCsvNotice('Create an active class section first before re-admitting.'); return; }
                            const reason = window.prompt(`Re-admit detained student ${u.name} into ${targetSec.label}? Enter reason:`, 'Re-admitted per OU condonation/academic committee approval');
                            if (reason === null) return;
                            const orderNo = window.prompt('University / College Re-Admission Order Number (optional):', '');
                            if (orderNo === null) return;
                            const { error } = await supabase.rpc('admin_readmit_detained_student', {
                              p_student_id: u.id,
                              p_target_class_section_id: targetSec.id,
                              p_reason: reason.trim() || 'Admin re-admission',
                              p_order_number: orderNo.trim() || null,
                            });
                            if (error) setCsvNotice(`Re-admission failed: ${error.message}`);
                            else { setCsvNotice(`Re-admitted ${u.name} to ${targetSec.label}.`); await loadUsers(); }
                          }}
                        >
                          Re-Admit
                        </button>
                      )}
                      {u.role === 'student' && u.academic_status === 'detained' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={async () => {
                            const reason = window.prompt(`Undo detention for ${u.name} and restore to Active? Enter reason:`, 'Correction / Condonation approved');
                            if (reason === null) return;
                            const { error } = await supabase.rpc('admin_undo_detention', { p_student_id: u.id, p_reason: reason.trim() || 'Admin correction' });
                            if (error) { setCsvNotice(`Error: ${error.message}`); return; }
                            setCsvNotice(`${u.name} restored to Active (detention undone).`);
                            loadUsers();
                          }}
                        >
                          Undo Detention
                        </button>
                      )}
                      {u.role === 'student' && !['discontinued', 'passed_out'].includes(u.academic_status || 'active') && (
                        <button type="button"
                          className="btn"
                          style={{ padding: '4px 9px', borderColor: 'var(--warn)', color: 'var(--warn)' }}
                          title="Issue Transfer Certificate (TC) / Discontinue student while preserving all historical records"
                          onClick={async () => {
                            const reason = window.prompt(`Issue TC / Discontinue ${u.name}? All historical attendance, marks & hall tickets are preserved. Enter TC number / reason:`, 'Transfer Certificate issued');
                            if (reason === null) return;
                            const { error } = await supabase.rpc('admin_mark_student_discontinued', {
                              p_student_id: u.id,
                              p_reason: reason.trim() || 'Transfer Certificate issued',
                            });
                            if (error) setCsvNotice(`TC / Discontinue failed: ${error.message}`);
                            else { setCsvNotice(`Marked ${u.name} as Discontinued / TC Issued (read-only archive preserved).`); await loadUsers(); }
                          }}
                        >
                          Issue TC
                        </button>
                      )}
                      {u.id !== profile?.id && u.status !== 'disabled' && (
                        <button type="button"
                          className="btn btn-danger"
                          style={{ padding: '4px 9px' }}
                          onClick={() => handleDeactivateUser(u)}
                          title="Deactivate account and preserve history"
                          aria-label={`Deactivate ${u.name}`}
                        >
                          <UserX size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

