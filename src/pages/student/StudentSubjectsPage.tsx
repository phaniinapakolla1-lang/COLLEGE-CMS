import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Mail, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSemester } from '../../contexts/SemesterContext';
import { isDemoProfile, supabase } from '../../lib/supabase';

interface StudentSubjectItem {
  id: string;
  code: string;
  name: string;
  subject_type: string;
  subject_category?: string;
  credits: number;
  semester_number: number | null;
  class_label: string;
  faculty_name: string;
  faculty_email: string;
}

export const StudentSubjectsPage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId } = useSemester();
  const demo = isDemoProfile(profile);
  const [subjects, setSubjects] = useState<StudentSubjectItem[]>(
    demo
      ? [
          {
            id: 'ta-1',
            code: 'CS501',
            name: 'Database Management Systems',
            subject_type: 'theory',
            credits: 4,
            semester_number: 1,
            class_label: 'Programme A · Year 1 · Sec A',
            faculty_name: 'Dr. Ananya Rao',
            faculty_email: 'faculty1****@***.com',
          },
          {
            id: 'ta-2',
            code: 'CS503L',
            name: 'DBMS & SQL Lab',
            subject_type: 'practical',
            credits: 2,
            semester_number: 1,
            class_label: 'Programme A · Year 1 · Sec A',
            faculty_name: 'Dr. Ananya Rao',
            faculty_email: 'faculty1****@***.com',
          },
        ]
      : []
  );
  const [loading, setLoading] = useState(!demo);

  useEffect(() => {
    if (demo || !profile?.id) return;
    setLoading(true);
    (async () => {
      const [enrRes, taRes, subRes, multiSpecRes, studentProfileRes, cssRes] = await Promise.all([
        (selectedClassSectionId
          ? supabase
              .from('enrollments')
              .select('class_section_id, class_sections(name, section_code, program_id, semesters(number, label))')
              .eq('student_id', profile.id)
              .eq('class_section_id', selectedClassSectionId)
              .limit(1)
          : supabase
              .from('enrollments')
              .select('class_section_id, class_sections(name, section_code, program_id, semesters(number, label))')
              .eq('student_id', profile.id)
              .eq('is_active', true)
              .limit(1)),
        supabase
          .from('teaching_assignments')
          .select('id, class_section_id, subjects(code, name, credits, subject_type, subject_category, program_id, semester_number, specialization_id), class_sections(name, section_code, program_id), profiles:faculty_id(full_name, email)'),
        profile.department_id
          ? supabase
              .from('subjects')
              .select('id, code, name, credits, subject_type, subject_category, program_id, semester_number, specialization_id')
              .eq('department_id', profile.department_id)
              .order('semester_number')
              .order('code')
          : Promise.resolve({ data: [] as any[] }),
        supabase.from('student_specializations').select('specialization_id').eq('student_id', profile.id),
        supabase.from('student_profiles').select('program_id').eq('user_id', profile.id).maybeSingle(),
        supabase
          .from('class_section_subjects')
          .select('class_section_id, subjects(id, code, name, credits, subject_type, subject_category, program_id, semester_number, specialization_id)'),
      ]);

      const activeEnr: any = enrRes.data?.[0];
      const activeSecId: string | null = activeEnr?.class_section_id || null;
      const activeCs: any = activeEnr?.class_sections || null;
      const activeProgramId: string | null = studentProfileRes?.data?.program_id || activeCs?.program_id || null;
      const enrolledSemNum: number | null =
        activeCs?.semesters?.number !== null && activeCs?.semesters?.number !== undefined
          ? Number(activeCs.semesters.number)
          : null;
      const defaultClassLabel = activeCs
        ? `${activeCs.name} · Sec ${activeCs.section_code}${enrolledSemNum ? ` · Sem ${enrolledSemNum}` : ''}`
        : 'Current Semester';

      const studentSpecSet = new Set<string>();
      if (profile.specialization_id) studentSpecSet.add(profile.specialization_id);
      if (!(multiSpecRes as any)?.error && Array.isArray((multiSpecRes as any)?.data)) {
        for (const r of (multiSpecRes as any).data) {
          if (r.specialization_id) studentSpecSet.add(r.specialization_id);
        }
      }
      const matchesSpec = (specId?: string | null) => !specId || studentSpecSet.has(specId);

      const mergedByCode = new Map<string, StudentSubjectItem>();

      for (const d of (taRes.data || []) as any[]) {
        if (!d.subjects) continue;
        if (activeSecId && d.class_section_id && d.class_section_id !== activeSecId) continue;
        if (activeProgramId && d.class_sections?.program_id && d.class_sections.program_id !== activeProgramId) continue;
        if (activeProgramId && d.subjects.program_id && d.subjects.program_id !== activeProgramId) continue;
        const subSem =
          d.subjects.semester_number !== null && d.subjects.semester_number !== undefined
            ? Number(d.subjects.semester_number)
            : null;
        if (enrolledSemNum !== null && subSem !== null && subSem !== enrolledSemNum) continue;
        if (!matchesSpec(d.subjects.specialization_id)) continue;

        const code = d.subjects.code || 'SUB';
        const key = code.trim().toUpperCase();
        if (!mergedByCode.has(key)) {
          mergedByCode.set(key, {
            id: d.id,
            code,
            name: d.subjects.name || 'Subject',
            subject_type: d.subjects.subject_type || 'theory',
            subject_category: d.subjects.subject_category || 'core',
            credits: Number(d.subjects.credits ?? 0),
            semester_number: subSem ?? enrolledSemNum,
            class_label: d.class_sections
              ? `${d.class_sections.name} · Sec ${d.class_sections.section_code}${subSem ? ` · Sem ${subSem}` : ''}`
              : defaultClassLabel,
            faculty_name: d.profiles?.full_name || 'Faculty',
            faculty_email: d.profiles?.email || '',
          });
        }
      }

      const sectionAssignedSubs = (!cssRes?.error && Array.isArray(cssRes?.data) && activeSecId)
        ? (cssRes.data as any[]).filter((r) => r.class_section_id === activeSecId && r.subjects).map((r) => r.subjects)
        : [];
      for (const sub of sectionAssignedSubs) {
        if (!matchesSpec(sub.specialization_id)) continue;
        const key = (sub.code || '').trim().toUpperCase();
        if (!key || mergedByCode.has(key)) continue;
        mergedByCode.set(key, {
          id: `css-${sub.id}`,
          code: sub.code,
          name: sub.name,
          subject_type: sub.subject_type || 'theory',
          subject_category: sub.subject_category || 'core',
          credits: Number(sub.credits ?? 0),
          semester_number: sub.semester_number ?? enrolledSemNum,
          class_label: defaultClassLabel,
          faculty_name: 'Faculty TBA',
          faculty_email: '',
        });
      }

      if (sectionAssignedSubs.length === 0 && enrolledSemNum !== null) {
        for (const sub of ((subRes as any).data || []) as any[]) {
          if (Number(sub.semester_number ?? 1) !== enrolledSemNum) continue;
          if (activeProgramId && sub.program_id && sub.program_id !== activeProgramId) continue;
          if (!matchesSpec(sub.specialization_id)) continue;
          const key = (sub.code || '').trim().toUpperCase();
          if (!key || mergedByCode.has(key)) continue;
          mergedByCode.set(key, {
            id: `sub-${sub.id}`,
            code: sub.code,
            name: sub.name,
            subject_type: sub.subject_type || 'theory',
            subject_category: sub.subject_category || 'core',
            credits: Number(sub.credits ?? 0),
            semester_number: enrolledSemNum,
            class_label: defaultClassLabel,
            faculty_name: 'Faculty TBA',
            faculty_email: '',
          });
        }
      }

      setSubjects(Array.from(mergedByCode.values()));
      setLoading(false);
    })();
  }, [demo, profile?.id, profile?.department_id, profile?.specialization_id, selectedClassSectionId]);

  return (
    <div className="erp-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Subjects &amp; Faculty</h1>
          <p className="page-sub">Your enrolled subjects, assigned faculty members, and their internal College Mail IDs.</p>
        </div>
        <Link to="/syllabus" className="btn" style={{ textDecoration: 'none' }}>
          <BookOpen size={15} /> View Syllabus
        </Link>
      </div>

      {loading ? (
        <div className="card">Loading your subjects...</div>
      ) : subjects.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          No subjects found for your current semester yet. Ask your Administrator to verify your class enrollment and department subjects.
        </div>
      ) : (
        <div className="grid-2">
          {subjects.map((s) => (
            <div key={s.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge badge-primary mono">{s.code}</span>
                    {s.semester_number !== null && <span className="badge">Sem {s.semester_number}</span>}
                    <span className="badge">{(s.subject_category || 'core').toUpperCase()}</span>
                    <span className="badge">{s.subject_type.toUpperCase()}</span>
                    <span className="badge">{s.credits} Credits</span>
                  </div>
                  <h2 style={{ fontSize: 16.5, margin: '8px 0 2px' }}>{s.name}</h2>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{s.class_label}</div>
                </div>
              </div>

              <div style={{ padding: 12, borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
                  <User size={14} color="var(--primary)" /> {s.faculty_name}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {s.faculty_email || 'No internal mail ID'}
                  </span>
                  {s.faculty_email && (
                    <Link
                      to={`/mail?to=${encodeURIComponent(s.faculty_email)}`}
                      className="btn btn-primary"
                      style={{ textDecoration: 'none', padding: '4px 10px', fontSize: 12.5 }}
                    >
                      <Mail size={13} /> Send Mail
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
