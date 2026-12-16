import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type AcademicStatus = 'active' | 'detained' | 'completed_with_backlog' | 'passed_out' | 'discontinued';

export interface EnrolledSemesterOption {
  enrollmentId: string;
  classSectionId: string;
  semesterId: string;
  semesterNumber: number;
  semesterLabel: string;
  sectionName: string;
  sectionCode: string;
  batchId: string | null;
  batchLabel: string | null;
  batchStatus: 'active' | 'passed_out' | null;
  isActive: boolean;
  enrollmentStatus: string;
}

interface SemesterContextValue {
  loading: boolean;
  enrolledSemesters: EnrolledSemesterOption[];
  selectedEnrollment: EnrolledSemesterOption | null;
  selectedClassSectionId: string | null;
  selectedSemesterId: string | null;
  isReadOnlyArchive: boolean;
  studentAcademicStatus: AcademicStatus;
  studentBatchLabel: string | null;
  selectEnrollment: (enrollmentId: string) => void;
  resetToActiveSemester: () => void;
  refreshSemesters: () => Promise<void>;
}

const DEMO_ENROLLED_SEMESTERS: EnrolledSemesterOption[] = [
  {
    enrollmentId: 'demo-enr-sem2',
    classSectionId: 'demo-sec-sem2',
    semesterId: 'demo-sem-2',
    semesterNumber: 2,
    semesterLabel: 'Semester 2',
    sectionName: 'MCA Year 1',
    sectionCode: 'A',
    batchId: 'demo-batch-2026-2028',
    batchLabel: '2026-2028',
    batchStatus: 'active',
    isActive: true,
    enrollmentStatus: 'active',
  },
  {
    enrollmentId: 'demo-enr-sem1',
    classSectionId: 'demo-sec-sem1',
    semesterId: 'demo-sem-1',
    semesterNumber: 1,
    semesterLabel: 'Semester 1',
    sectionName: 'MCA Year 1',
    sectionCode: 'A',
    batchId: 'demo-batch-2026-2028',
    batchLabel: '2026-2028',
    batchStatus: 'active',
    isActive: false,
    enrollmentStatus: 'promoted',
  },
];

const SemesterContext = createContext<SemesterContextValue>({
  loading: false,
  enrolledSemesters: [],
  selectedEnrollment: null,
  selectedClassSectionId: null,
  selectedSemesterId: null,
  isReadOnlyArchive: false,
  studentAcademicStatus: 'active',
  studentBatchLabel: null,
  selectEnrollment: () => {},
  resetToActiveSemester: () => {},
  refreshSemesters: async () => {},
});

export const SemesterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile } = useAuth();
  const demo = !isSupabaseConfigured;
  const [loading, setLoading] = useState(false);
  const [enrolledSemesters, setEnrolledSemesters] = useState<EnrolledSemesterOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [studentAcademicStatus, setStudentAcademicStatus] = useState<AcademicStatus>('active');
  const [studentBatchLabel, setStudentBatchLabel] = useState<string | null>(null);

  const loadStudentSemesters = useCallback(async () => {
    if (!profile || profile.role !== 'student') {
      setEnrolledSemesters([]);
      setSelectedId(null);
      setStudentAcademicStatus('active');
      setStudentBatchLabel(null);
      return;
    }

    if (demo) {
      setEnrolledSemesters(DEMO_ENROLLED_SEMESTERS);
      setSelectedId((prev) => prev || DEMO_ENROLLED_SEMESTERS[0].enrollmentId);
      setStudentAcademicStatus('active');
      setStudentBatchLabel('2026-2028');
      return;
    }

    setLoading(true);
    try {
      const [enrRes, spRes] = await Promise.all([
        supabase
          .from('enrollments')
          .select('id, class_section_id, is_active, enrollment_status, enrolled_at, class_sections(id, name, section_code, semester_id, batch_id, batches(label, status), semesters(id, number, label, is_active))')
          .eq('student_id', profile.id)
          .order('enrolled_at', { ascending: false }),
        supabase
          .from('student_profiles')
          .select('academic_status, batch_id, batches(label)')
          .eq('user_id', profile.id)
          .maybeSingle(),
      ]);

      const spData = spRes.data as any;
      const status = (spData?.academic_status || 'active') as AcademicStatus;
      setStudentAcademicStatus(status);
      setStudentBatchLabel(spData?.batches?.label || null);

      const rows: EnrolledSemesterOption[] = ((enrRes.data || []) as any[])
        .filter((r) => r.class_sections && r.class_sections.semesters)
        .map((r) => {
          const cs = r.class_sections;
          const sem = cs.semesters;
          const batch = cs.batches;
          return {
            enrollmentId: r.id,
            classSectionId: r.class_section_id,
            semesterId: sem.id,
            semesterNumber: Number(sem.number || 0),
            semesterLabel: sem.label || `Semester ${sem.number || ''}`,
            sectionName: cs.name || '',
            sectionCode: cs.section_code || '',
            batchId: cs.batch_id || null,
            batchLabel: batch?.label || spData?.batches?.label || null,
            batchStatus: batch?.status || null,
            isActive: Boolean(r.is_active) && status !== 'passed_out' && status !== 'discontinued' && batch?.status !== 'passed_out',
            enrollmentStatus: r.enrollment_status || (r.is_active ? 'active' : 'completed'),
          };
        })
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return b.semesterNumber - a.semesterNumber;
        });

      setEnrolledSemesters(rows);
      setSelectedId((prev) => {
        if (prev && rows.some((x) => x.enrollmentId === prev)) return prev;
        const activeRow = rows.find((x) => x.isActive);
        return activeRow ? activeRow.enrollmentId : rows[0]?.enrollmentId || null;
      });
    } catch {
      // Fallback safely if migration 060 has not been executed yet
      setEnrolledSemesters([]);
    } finally {
      setLoading(false);
    }
  }, [demo, profile]);

  useEffect(() => {
    void loadStudentSemesters();
  }, [loadStudentSemesters]);

  const selectedEnrollment = useMemo(() => {
    if (!enrolledSemesters.length) return null;
    return enrolledSemesters.find((e) => e.enrollmentId === selectedId) || enrolledSemesters[0];
  }, [enrolledSemesters, selectedId]);

  const isReadOnlyArchive = useMemo(() => {
    if (profile?.role !== 'student') return false;
    if (studentAcademicStatus === 'passed_out' || studentAcademicStatus === 'completed_with_backlog' || studentAcademicStatus === 'discontinued') return true;
    if (!selectedEnrollment) return false;
    return !selectedEnrollment.isActive;
  }, [profile?.role, selectedEnrollment, studentAcademicStatus]);

  const resetToActiveSemester = useCallback(() => {
    const activeRow = enrolledSemesters.find((e) => e.isActive);
    if (activeRow) setSelectedId(activeRow.enrollmentId);
  }, [enrolledSemesters]);

  const value: SemesterContextValue = {
    loading,
    enrolledSemesters,
    selectedEnrollment,
    selectedClassSectionId: selectedEnrollment?.classSectionId || null,
    selectedSemesterId: selectedEnrollment?.semesterId || null,
    isReadOnlyArchive,
    studentAcademicStatus,
    studentBatchLabel,
    selectEnrollment: setSelectedId,
    resetToActiveSemester,
    refreshSemesters: loadStudentSemesters,
  };

  return <SemesterContext.Provider value={value}>{children}</SemesterContext.Provider>;
};

export const useSemester = () => useContext(SemesterContext);
