import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Eye, EyeOff, KeyRound, ShieldAlert, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchAllRows, isDemoProfile, localISODate, supabase, supabaseSignUpOnly } from '../../lib/supabase';
import { generateTemporaryPassword, validateOnboardingStudentInput } from '../../lib/onboardingUtils';

interface OnboardedStudentRow {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  roll_no: string;
  program_name: string;
  section_label: string;
  status: string;
  created_at: string;
}

interface CreatedCredentialsReceipt {
  fullName: string;
  email: string;
  password: string;
  rollNo: string;
}

export const OnboardingStaffPortal: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);

  const [collegeCodes, setCollegeCodes] = useState<Array<{ id: string; code: string; numeric_code: string | null; name: string; is_active: boolean }>>([]);
  const [collegeCodeId, setCollegeCodeId] = useState('');
  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [programs, setPrograms] = useState<Array<{ id: string; department_id: string; code: string; name: string; is_active: boolean }>>([]);
  const [sections, setSections] = useState<Array<{ id: string; label: string; programId: string; departmentId: string; collegeCodeId: string | null; batchId?: string | null }>>([]);
  const [students, setStudents] = useState<OnboardedStudentRow[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [search, setSearch] = useState('');

  // Create-only student form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rollNo, setRollNo] = useState('');
  const [admissionType, setAdmissionType] = useState<'direct' | 'tg_icet'>('direct');
  const [icetHallTicketNumber, setIcetHallTicketNumber] = useState('');
  const [icetRank, setIcetRank] = useState('');
  const [admissionYear, setAdmissionYear] = useState(String(new Date().getFullYear()));
  const [activeBatches, setActiveBatches] = useState<Array<{ id: string; program_id: string; college_code_id?: string | null; label: string; start_year: number; end_year: number }>>([]);
  const [deptCollegeMap, setDeptCollegeMap] = useState<Record<string, string[]>>({});
  const [batchId, setBatchId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [mobile, setMobile] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [address, setAddress] = useState('');

  const [pendingFinalizeUserId, setPendingFinalizeUserId] = useState('');
  const [pendingFinalizeEmail, setPendingFinalizeEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<CreatedCredentialsReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = async () => {
    if (demo) {
      setStudents([
        {
          id: 'demo-stu-1',
          full_name: 'Aarav Sharma',
          email: 'aarav.101@college.edu',
          mobile: '9876543210',
          roll_no: 'MCA24001',
          program_name: 'MCA',
          section_label: 'MCA Sem 1 · Sec A',
          status: 'approved',
          created_at: new Date().toISOString(),
        },
      ]);
      return;
    }
    setLoading(true);
    try {
      const results = await Promise.all([
        supabase.from('departments').select('id, code, name').order('code'),
        supabase.from('programs').select('id, department_id, code, name, is_active').eq('is_active', true).order('name'),
        supabase.from('class_sections').select('id, name, section_code, program_id, college_code_id, batch_id, college_codes(code, numeric_code), programs(department_id, code, name), semesters(label, is_active), batches(status)').order('name'),
        fetchAllRows((from, to) => supabase.from('profiles').select('id, full_name, email, mobile, status, created_at').eq('role', 'student').order('created_at', { ascending: false }).range(from, to)),
        fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, program_id, batch_id').range(from, to)),
        fetchAllRows((from, to) => supabase.from('enrollments').select('student_id, class_sections(name, section_code, semesters(label))').eq('is_active', true).range(from, to)),
      ]);
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;

      const [deptRes, progRes, secRes, profRes, spRes, enrRes] = results;
      const depts = (deptRes.data || []) as Array<{ id: string; code: string; name: string }>;
      const progs = (progRes.data || []).map((p: any) => ({ ...p, is_active: p.is_active !== false }));
      const { data: ccRows } = await supabase.from('college_codes').select('id, code, numeric_code, name, is_active').eq('is_active', true).order('code');
      if (ccRows) setCollegeCodes(ccRows as any[]);
      let batchRes = await supabase.from('batches').select('id, program_id, college_code_id, label, start_year, end_year').eq('status', 'active').order('start_year', { ascending: false });
      if (batchRes.error) {
        batchRes = await supabase.from('batches').select('id, program_id, label, start_year, end_year').eq('status', 'active').order('start_year', { ascending: false }) as any;
      }
      if (batchRes.data) setActiveBatches(batchRes.data as any[]);
      const dccRes = await supabase.from('department_college_codes').select('department_id, college_code_id');
      if (!dccRes.error && Array.isArray(dccRes.data)) {
        const dcm: Record<string, string[]> = {};
        for (const row of dccRes.data as any[]) {
          if (!row.department_id || !row.college_code_id) continue;
          dcm[row.department_id] = [...(dcm[row.department_id] || []), row.college_code_id];
        }
        setDeptCollegeMap(dcm);
      }
      const secs = (secRes.data || []).filter((s: any) => s.semesters?.is_active !== false && s.batches?.status !== 'passed_out').map((s: any) => {
        const ccLabel = s.college_codes?.code ? `[${s.college_codes.code}${s.college_codes.numeric_code ? `-${s.college_codes.numeric_code}` : ''}] ` : '';
        return {
          id: s.id,
          programId: s.program_id,
          departmentId: s.programs?.department_id || '',
          collegeCodeId: s.college_code_id || null,
          batchId: s.batch_id || null,
          label: `${ccLabel}${s.programs?.code ? `${s.programs.code} · ` : ''}${s.name} · Sec ${s.section_code}${s.semesters?.label ? ` (${s.semesters.label})` : ''}`,
        };
      });

      setDepartments(depts);
      setPrograms(progs);
      setSections(secs);

      const progNameById = Object.fromEntries(progs.map((p: any) => [p.id, p.code || p.name]));
      const spByUser = Object.fromEntries((spRes.data || []).map((r: any) => [r.user_id, r]));
      const enrByUser: Record<string, string> = {};
      (enrRes.data || []).forEach((e: any) => {
        if (e.class_sections) {
          enrByUser[e.student_id] = `${e.class_sections.name} · Sec ${e.class_sections.section_code}${e.class_sections.semesters?.label ? ` (${e.class_sections.semesters.label})` : ''}`;
        }
      });

      const rows: OnboardedStudentRow[] = (profRes.data || []).map((p: any) => {
        const sp = spByUser[p.id];
        return {
          id: p.id,
          full_name: p.full_name,
          email: p.email,
          mobile: p.mobile || '',
          roll_no: sp?.roll_no || '—',
          program_name: sp?.program_id ? progNameById[sp.program_id] || '—' : '—',
          section_label: enrByUser[p.id] || 'Not assigned',
          status: p.status,
          created_at: p.created_at,
        };
      });
      setStudents(rows);
    } catch (err: any) {
      setErrorMsg(`Could not load onboarding data: ${err?.message || 'Please retry.'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [demo]);

  const filteredPrograms = useMemo(
    () => (departmentId ? programs.filter((p) => p.department_id === departmentId) : programs),
    [programs, departmentId]
  );

  const filteredDepartments = useMemo(
    () =>
      !collegeCodeId
        ? departments
        : departments.filter((d) => !deptCollegeMap[d.id]?.length || deptCollegeMap[d.id].includes(collegeCodeId)),
    [departments, collegeCodeId, deptCollegeMap]
  );

  const filteredSections = useMemo(
    () =>
      sections.filter((s) => {
        if (collegeCodeId && s.collegeCodeId !== collegeCodeId) return false;
        if (programId && s.programId !== programId) return false;
        if (!programId && departmentId && s.departmentId !== departmentId) return false;
        if (batchId && s.batchId !== batchId) return false;
        return true;
      }),
    [sections, collegeCodeId, programId, departmentId, batchId]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        (s.full_name || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.roll_no || '').toLowerCase().includes(q)
    );
  }, [students, search]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    setCopied(false);

    const check = validateOnboardingStudentInput({
      fullName,
      email,
      password,
      rollNo,
      mobile,
      admissionYear,
    });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please check the required fields.');
      return;
    }
    const normalizedIcetRank = Number(icetRank);
    if (admissionType === 'tg_icet' && (!icetHallTicketNumber.trim() || !icetRank.trim() || !Number.isSafeInteger(normalizedIcetRank) || normalizedIcetRank < 1)) {
      setErrorMsg('TG ICET admission requires a hall ticket number and a positive whole-number rank.');
      return;
    }
    if (!demo) {
      if (collegeCodes.length > 0 && !collegeCodeId) {
        setErrorMsg('Select the student College Code (e.g., AURI or AURR) — fixed at admission.');
        return;
      }
      if (programs.length > 0 && !programId) {
        setErrorMsg('Select the student Programme (e.g., MBA or MCA) before onboarding.');
        return;
      }
      const matchingBatches = activeBatches.filter(
        (b) => b.program_id === programId
      );
      if (!programId || !collegeCodeId) {
        setErrorMsg('Select College Code and Programme before onboarding.');
        return;
      }
      if (!batchId || !matchingBatches.some((b) => b.id === batchId)) {
        setErrorMsg('Select an existing Active Batch for this Programme. The same batch is shared across campuses.');
        return;
      }
      if (sectionId) {
        const selectedSection = sections.find((section) => section.id === sectionId);
        if (!selectedSection || selectedSection.programId !== programId || selectedSection.collegeCodeId !== collegeCodeId || selectedSection.batchId !== batchId) {
          setErrorMsg('The selected section must match the selected College Code, Programme and Batch.');
          return;
        }
      }
    }

    if (demo) {
      setPendingFinalizeUserId('');
      setPendingFinalizeEmail('');
      setReceipt({
        fullName: fullName.trim(),
        email: check.normalizedEmail!,
        password,
        rollNo: check.normalizedRollNo!,
      });
      setNotice('Demo preview: student onboarding is active in live mode.');
      return;
    }

    if (rollNo.trim() && students.some((s) => (s.roll_no || '').toLowerCase() === rollNo.trim().toLowerCase())) {
      setErrorMsg(`Roll number "${rollNo.trim()}" is already assigned to another student.`);
      return;
    }
    if (students.some((s) => (s.email || '').toLowerCase() === check.normalizedEmail!.toLowerCase())) {
      setErrorMsg(`Email "${check.normalizedEmail}" already exists in the student directory.`);
      return;
    }
    setSubmitting(true);
    try {
      let newUserId = pendingFinalizeUserId;
      if (newUserId) {
        if (pendingFinalizeEmail.toLowerCase() !== check.normalizedEmail!.toLowerCase()) {
          throw new Error(`A newly created Auth account (${pendingFinalizeEmail}) is awaiting database finalization. Retry that same email first; do not create another account.`);
        }
      } else {
        const { data: signUpData, error: signUpErr } = await supabaseSignUpOnly.auth.signUp({
          email: check.normalizedEmail!,
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (signUpErr) throw signUpErr;
        newUserId = signUpData.user?.id || '';
        if (!newUserId) throw new Error('Could not create Auth user. Verify whether this email already exists.');
        setPendingFinalizeUserId(newUserId);
        setPendingFinalizeEmail(check.normalizedEmail!);
      }

      // One database transaction finalizes profile, campus, programme, existing batch,
      // optional section enrollment and admission metadata. Auth creation remains separate.
      const { error: finalizeErr } = await supabase.rpc('onboarding_finalize_student_v1', {
        p_user_id: newUserId,
        p_full_name: fullName.trim(),
        p_roll_no: check.normalizedRollNo!,
        p_mobile: mobile.trim() || null,
        p_department_id: departmentId || null,
        p_program_id: programId,
        p_college_code_id: collegeCodeId,
        p_batch_id: batchId,
        p_class_section_id: sectionId || null,
        p_gender: gender || null,
        p_dob: dob || null,
        p_address: address.trim() || null,
        p_guardian_name: guardianName.trim() || null,
        p_mother_name: motherName.trim() || null,
        p_guardian_phone: guardianPhone.trim() || null,
        p_blood_group: bloodGroup || null,
        p_admission_year: check.admissionYearNum || new Date().getFullYear(),
        p_admission_type: admissionType,
        p_icet_hall_ticket_number: admissionType === 'tg_icet' ? icetHallTicketNumber.trim().toUpperCase() : null,
        p_icet_rank: admissionType === 'tg_icet' ? normalizedIcetRank : null,
      });
      if (finalizeErr) throw finalizeErr;

      setReceipt({
        fullName: fullName.trim(),
        email: check.normalizedEmail!,
        password,
        rollNo: check.normalizedRollNo!,
      });
      setNotice(`Student account created for ${fullName.trim()} (${check.normalizedRollNo}).`);

      setFullName('');
      setEmail('');
      setPassword('');
      setRollNo('');
      setAdmissionType('direct');
      setIcetHallTicketNumber('');
      setIcetRank('');
      setMobile('');
      setGender('');
      setDob('');
      setBloodGroup('');
      setGuardianName('');
      setMotherName('');
      setGuardianPhone('');
      setAddress('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(`Student finalization failed: ${err?.message || 'Please check details and retry.'}${pendingFinalizeUserId ? ' The Auth account is retained safely; retry with the same email to resume finalization.' : ''}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!receipt) return;
    const text = `Student Portal Login\nName: ${receipt.fullName}\nRoll No: ${receipt.rollNo}\nEmail: ${receipt.email}\nPassword: ${receipt.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="erp-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Student Onboarding Portal</h1>
          <p className="page-sub">
            Create new student login credentials (Email &amp; Password) and basic bio details. Both Admin and Onboarding Staff can add students simultaneously.
          </p>
        </div>
        <span className="badge badge-blue" style={{ alignSelf: 'center', fontSize: 12 }}>
          Create-Only Access
        </span>
      </div>

      <div
        className="card"
        style={{
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'rgba(37,99,235,0.06)',
          borderColor: 'rgba(37,99,235,0.22)',
          fontSize: 13,
        }}
      >
        <ShieldAlert size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <div>
          <strong>Scope:</strong> Onboarding Staff can create new student accounts with basic bio information. Editing, deleting, deactivating accounts, changing roles, or assigning Permanent Hall Ticket Numbers is restricted to <strong>Admin</strong>.
        </div>
      </div>

      {pendingFinalizeUserId && (
        <div className="card" style={{ marginBottom: 14, borderColor: 'var(--warning, #b7791f)', fontSize: 13 }}>
          An Auth account for <strong>{pendingFinalizeEmail}</strong> is waiting for database finalization. Retry with the same email to resume; do not create another account.
        </div>
      )}

      {errorMsg && (
        <div className="card" style={{ marginBottom: 14, borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 13 }}>
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="card" style={{ marginBottom: 14, borderColor: 'var(--success)', color: 'var(--success)', fontSize: 13 }}>
          {notice}
        </div>
      )}

      {receipt && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: 'rgba(16,185,129,0.45)',
            background: 'rgba(16,185,129,0.06)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--success)' }}>
              <CheckCircle2 size={18} />
              <span>New Student Credentials Ready</span>
            </div>
            <button type="button" className="btn" onClick={handleCopyCredentials} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Copy size={14} /> {copied ? 'Copied!' : 'Copy Credentials'}
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, fontSize: 13 }}>
            <div><strong>Name:</strong> {receipt.fullName}</div>
            <div><strong>Roll No:</strong> <span className="mono">{receipt.rollNo}</span></div>
            <div><strong>Email ID:</strong> <span className="mono">{receipt.email}</span></div>
            <div><strong>Password:</strong> <span className="mono">{receipt.password}</span></div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <UserPlus size={18} style={{ color: 'var(--primary)' }} />
          <h3 style={{ margin: 0, fontSize: 16 }}>Add New Student (Credentials &amp; Basic Bio Form)</h3>
        </div>

        <form onSubmit={handleCreateStudent}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
            1. Login Credentials (Required)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div>
              <label className="form-label">Full Name *</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Priya Reddy" required />
            </div>
            <div>
              <label className="form-label">Student Email ID *</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. priya.24@college.edu" required />
            </div>
            <div>
              <label className="form-label">Password (min 6 chars) *</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Initial password"
                  minLength={6}
                  required
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="btn"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  style={{ padding: '0 10px' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
                <button
                  type="button"
                  className="btn"
                  title="Generate temporary password"
                  onClick={() => {
                    setPassword(generateTemporaryPassword(10));
                    setShowPassword(true);
                  }}
                  style={{ padding: '0 10px' }}
                >
                  <KeyRound size={15} />
                </button>
              </div>
            </div>
            <div>
              <label className="form-label">Roll Number *</label>
              <input value={rollNo} onChange={(e) => setRollNo(e.target.value)} placeholder="e.g. MCA26001" required />
            </div>
            <div>
              <label className="form-label">Admission Type *</label>
              <select value={admissionType} onChange={(e) => setAdmissionType(e.target.value as 'direct' | 'tg_icet')} required>
                <option value="direct">Direct Admission</option>
                <option value="tg_icet">TG ICET Admission</option>
              </select>
              <small style={{ color: 'var(--text-muted)' }}>Choose the admission route. ICET details are requested only for TG ICET.</small>
            </div>
            {admissionType === 'tg_icet' && <>
              <div>
                <label className="form-label">TG ICET Hall Ticket Number *</label>
                <input value={icetHallTicketNumber} onChange={(e) => setIcetHallTicketNumber(e.target.value.toUpperCase())} placeholder="Enter TG ICET hall ticket number" required maxLength={40} />
              </div>
              <div>
                <label className="form-label">TG ICET Rank *</label>
                <input type="number" inputMode="numeric" min="1" step="1" value={icetRank} onChange={(e) => setIcetRank(e.target.value)} placeholder="Enter ICET rank" required />
                <small style={{ color: 'var(--text-muted)' }}>A positive whole-number rank is required for TG ICET admission.</small>
              </div>
            </>}
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
            2. Fixed Admission Placement (College Code · Programme · Batch)
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
            Assign the student&apos;s College Code, Programme, and existing Active Batch (created by Admin only). Section stays optional so Admin can bulk-assign sections after intake sorting.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div>
              {collegeCodes.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <label className="form-label">College Code *</label>
                <select value={collegeCodeId} onChange={(e) => { setCollegeCodeId(e.target.value); setSectionId(''); }}>
                  <option value="">All / Shared College Codes</option>
                  {collegeCodes.map((cc) => (
                    <option key={cc.id} value={cc.id}>{cc.code}{cc.numeric_code ? ` (${cc.numeric_code})` : ''} — {cc.name}</option>
                  ))}
                </select>
              </div>
            )}
            <label className="form-label">Department</label>
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setProgramId('');
                  setSectionId('');
                  setBatchId('');
                }}
              >
                <option value="">Select department (optional)</option>
                {filteredDepartments.map((d) => (
                  <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Programme *</label>
              <select
                value={programId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setProgramId(pid);
                  const pObj = programs.find((x) => x.id === pid);
                  if (pObj?.department_id) setDepartmentId(pObj.department_id);
                  setSectionId('');
                  setBatchId('');
                }}
                required
              >
                <option value="">Select programme (MBA / MCA)…</option>
                {filteredPrograms.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Initial Class Section (Optional — Bulk Assigned Later)</label>
              <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                <option value="">Assign later</option>
                {filteredSections.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Admission Year</label>
              <input type="number" value={admissionYear} onChange={(e) => setAdmissionYear(e.target.value)} min={2000} max={2035} />
            </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Active Batch * (Admin-Created Only)</label>
            <select
              value={batchId}
              onChange={(e) => {
                const nextId = e.target.value;
                setBatchId(nextId);
                const b = activeBatches.find((x) => x.id === nextId);
                if (b) setAdmissionYear(String(b.start_year));
              }}
            >
              <option value="">Auto / None</option>
              {activeBatches
                .filter((b) => b.program_id === programId)
                .map((b) => {
                  return (
                    <option key={b.id} value={b.id}>
                      {b.label} ({b.start_year}–{b.end_year})
                    </option>
                  );
                })}
            </select>
          </div>
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
            3. Basic Bio Form
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 12 }}>
            <div>
              <label className="form-label">Mobile Number</label>
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="10-digit mobile" />
            </div>
            <div>
              <label className="form-label">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Select gender</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="form-label">Date of Birth</label>
              <input type="date" value={dob} max={localISODate()} onChange={(e) => setDob(e.target.value)} />
            </div>
            <div>
              <label className="form-label">Blood Group</label>
              <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
                <option value="">Select blood group</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Father&apos;s / Guardian&apos;s Name</label>
              <input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="Guardian full name" />
            </div>
            <div>
              <label className="form-label">Mother&apos;s Name</label>
              <input value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="Mother full name" />
            </div>
            <div>
              <label className="form-label">Guardian Phone</label>
              <input value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} placeholder="Parent / guardian phone" />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="form-label">Residential Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, city, state, PIN code" />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <UserPlus size={15} />
              {submitting ? 'Creating Student...' : 'Create Student Account'}
            </button>
          </div>
        </form>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong>Student Directory (Read-Only · {filteredStudents.length})</strong>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Verify newly added students here. Contact Admin for edits or Permanent HTN assignment.</div>
          </div>
          <input
            style={{ width: 240 }}
            placeholder="Search name, email, roll no..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Roll No</th>
                <th>Email ID</th>
                <th>Programme</th>
                <th>Class / Section</th>
                <th>Mobile</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>Loading student directory...</td></tr>
              ) : filteredStudents.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>No students found.</td></tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.full_name}</td>
                    <td className="mono">{s.roll_no}</td>
                    <td className="mono" style={{ fontSize: 12.5 }}>{s.email}</td>
                    <td>{s.program_name}</td>
                    <td>{s.section_label}</td>
                    <td>{s.mobile || '—'}</td>
                    <td><span className="badge badge-green">{s.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
