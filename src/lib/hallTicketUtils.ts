export interface HallTicketSubjectLike {
  code: string;
  name: string;
  type?: string;
  exam_date?: string;
}

export interface SubjectCatalogItem {
  code: string;
  name: string;
  subject_type?: string | null;
  department_id?: string | null;
  program_id?: string | null;
  semester_number?: number | null;
  specialization_id?: string | null;
}

export interface DerivedYearSemester {
  semesterNumber: number | null;
  yearNumber: number | null;
  yearLabel: string;
  semesterText: string;
  yearAndSem: string;
}

const ROMAN_TO_SEM: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
  xi: 11,
  xii: 12,
};

export function parseSemesterNumberFromLabel(label?: string | null): number | null {
  const raw = (label || '').trim();
  if (!raw) return null;

  const afterSem = raw.match(/(?:sem(?:ester)?\s*[-:.#]?\s*)(\d{1,2})\b/i);
  if (afterSem) {
    const n = Number(afterSem[1]);
    if (n >= 1 && n <= 12) return n;
  }

  const beforeSem = raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*sem(?:ester)?\b/i);
  if (beforeSem) {
    const n = Number(beforeSem[1]);
    if (n >= 1 && n <= 12) return n;
  }

  const romanAfter = raw.match(/(?:sem(?:ester)?\s*[-:.#]?\s*)(xii|xi|ix|viii|vii|vi|iv|v|iii|ii|i|x)\b/i);
  if (romanAfter) {
    const n = ROMAN_TO_SEM[romanAfter[1].toLowerCase()];
    if (n) return n;
  }

  const romanBefore = raw.match(/\b(xii|xi|ix|viii|vii|vi|iv|v|iii|ii|i|x)\s*sem(?:ester)?\b/i);
  if (romanBefore) {
    const n = ROMAN_TO_SEM[romanBefore[1].toLowerCase()];
    if (n) return n;
  }

  const bareNum = raw.match(/^(\d{1,2})$/);
  if (bareNum) {
    const n = Number(bareNum[1]);
    if (n >= 1 && n <= 12) return n;
  }

  return null;
}

export function deriveYearAndSemester(
  semesterNumber?: number | null,
  semesterLabel?: string | null
): DerivedYearSemester {
  const validNum =
    typeof semesterNumber === 'number' && Number.isFinite(semesterNumber) && semesterNumber >= 1
      ? Math.floor(semesterNumber)
      : parseSemesterNumberFromLabel(semesterLabel);

  const yearNumber = validNum ? Math.ceil(validNum / 2) : null;
  const yearLabel = yearNumber ? `Year ${yearNumber}` : '';
  const semesterText = validNum ? `Semester ${validNum}` : (semesterLabel || '').trim();
  const yearAndSem =
    yearLabel && semesterText
      ? `${yearLabel} · ${semesterText}`
      : semesterText || yearLabel || '—';

  return {
    semesterNumber: validNum,
    yearNumber,
    yearLabel,
    semesterText,
    yearAndSem,
  };
}

export function formatCourseYearSem(params: {
  department?: string | null;
  semesterNumber?: number | null;
  semesterLabel?: string | null;
  sectionCode?: string | null;
  specialization?: string | null;
}): string {
  const derived = deriveYearAndSemester(params.semesterNumber, params.semesterLabel);
  const parts: string[] = [];

  const dept = (params.department || '').trim();
  if (dept && dept !== '—') parts.push(dept);

  if (derived.yearLabel) parts.push(derived.yearLabel);
  if (derived.semesterText) parts.push(derived.semesterText);

  const sec = (params.sectionCode || '').trim();
  if (sec && sec !== '—') parts.push(`Sec ${sec}`);

  const spec = (params.specialization || '').trim();
  if (spec && spec !== '—') parts.push(spec);

  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function getDynamicSemesterNumbers(
  semesters: Array<{ number: number }>,
  extraNumbers: Array<number | null | undefined> = []
): number[] {
  const set = new Set<number>();
  for (const s of semesters || []) {
    const n = Number(s.number);
    if (Number.isInteger(n) && n >= 1 && n <= 12) set.add(n);
  }
  for (const raw of extraNumbers) {
    if (raw === null || raw === undefined) continue;
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1 && n <= 12) set.add(n);
  }
  if (set.size === 0) return [1, 2, 3, 4];
  return Array.from(set).sort((a, b) => a - b);
}

export function buildRegularSubjectsForStudent(params: {
  studentDeptId?: string | null;
  studentProgramId?: string | null;
  studentSpecId?: string | null;
  studentSpecIds?: string[] | null;
  studentSemesterNumber?: number | null;
  cycleDeptId?: string | null;
  cycleProgramId?: string | null;
  cycleSemesterNumber?: number | null;
  allSubjects: SubjectCatalogItem[];
  sectionTeachingSubjects?: SubjectCatalogItem[];
  subjectDates?: Record<string, string> | null;
}): HallTicketSubjectLike[] {
  const {
    studentDeptId,
    studentProgramId,
    studentSpecId,
    studentSpecIds,
    studentSemesterNumber,
    cycleDeptId,
    cycleProgramId,
    cycleSemesterNumber,
    allSubjects,
    sectionTeachingSubjects = [],
    subjectDates,
  } = params;

  const targetSem =
    cycleSemesterNumber !== null && cycleSemesterNumber !== undefined
      ? Number(cycleSemesterNumber)
      : studentSemesterNumber !== null && studentSemesterNumber !== undefined
      ? Number(studentSemesterNumber)
      : null;

  const targetDeptId = studentDeptId || cycleDeptId || null;
  const targetProgramId = cycleProgramId || studentProgramId || null;
  const datesMap = subjectDates && typeof subjectDates === 'object' ? subjectDates : {};

  const specSet = new Set<string>();
  if (studentSpecId) specSet.add(studentSpecId);
  for (const id of studentSpecIds || []) {
    if (id) specSet.add(id);
  }
  const matchesSpec = (specId?: string | null) => !specId || specSet.has(specId);

  const seen = new Set<string>();
  const result: HallTicketSubjectLike[] = [];

  const pushUnique = (sub: SubjectCatalogItem) => {
    const key = (sub.code || '').trim().toUpperCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push({
      code: sub.code,
      name: sub.name,
      type: sub.subject_type || 'theory',
      exam_date: datesMap[sub.code] || 'As per schedule',
    });
  };

  // 1. Primary source: subjects table matching (student.department_id, targetSem) + core/matching specialization
  if (targetDeptId && targetSem !== null) {
    for (const sub of allSubjects) {
      if (sub.department_id !== targetDeptId) continue;
      if (targetProgramId && sub.program_id && sub.program_id !== targetProgramId) continue;
      if (Number(sub.semester_number ?? 1) !== targetSem) continue;
      if (!matchesSpec(sub.specialization_id)) continue;
      pushUnique(sub);
    }
  }

  // 2. Merge same-semester teaching_assignments for the student's enrolled section
  for (const ta of sectionTeachingSubjects) {
    if (targetProgramId && ta.program_id && ta.program_id !== targetProgramId) continue;
    if (
      targetSem !== null &&
      ta.semester_number !== null &&
      ta.semester_number !== undefined &&
      Number(ta.semester_number) !== targetSem
    ) {
      continue;
    }
    if (!matchesSpec(ta.specialization_id)) continue;
    pushUnique(ta);
  }

  return result;
}
