import React, { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Filter, Printer, RefreshCw, Search, Users, ClipboardList, CheckCircle2, Award, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCsv, fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { normalizeRows as toRows, uniqueNonEmptyStrings as uniqueIds, chunkValues as chunk } from '../../lib/assignmentAnalyticsUtils';
import { fetchCachedErpBranding } from '../../lib/dbCache';
import { buildAssessmentMatrixCollectionPrintHtml, buildAssessmentMatrixModel, type AssessmentMatrixPrintSection } from '../../lib/assessmentMatrixUtils';

type AnyRow = Record<string, any>;
type StudentRecord = {
  studentId: string; rollNo: string; name: string; email: string; submitted: boolean;
  submittedAt: string; isLate: boolean; versionNo: number | null; submissionStatus: string;
  evaluationStatus: string; marks: number | null; maxMarks: number; scorePct: number | null;
  feedback: string; enrollmentMatched: boolean; driveUrl: string;
};
type AssignmentReport = {
  id: string; title: string; category: string; assignedDate: string; dueAt: string; maxMarks: number;
  state: string; allowLate: boolean; allowResubmission: boolean; instructions: string; description: string; referenceUrl: string;
  subjectId: string; subjectCode: string; subjectName: string; subjectType: string;
  semesterNumber: number | null; semesterId: string; semesterLabel: string; academicYear: string;
  departmentId: string; departmentCode: string; departmentName: string;
  programmeId: string; programmeCode: string; programmeName: string;
  batchId: string; batchLabel: string; collegeCode: string;
  classSectionId: string; className: string; sectionCode: string;
  facultyId: string; facultyName: string; creatorName: string;
  studentRows: StudentRecord[]; enrolledCount: number; submittedCount: number;
  gradedCount: number; publishedCount: number; submissionPct: number | null;
  gradingPct: number | null; publishedPct: number | null; averageMarksPct: number | null;
  averageMarks: number | null;
};
type Filters = { department: string; programme: string; batch: string; semester: string; subject: string; faculty: string; state: string; collegeCode: string; classSection: string; category: string; fromDate: string; toDate: string };
const EMPTY_FILTERS: Filters = { department: 'all', programme: 'all', batch: 'all', semester: 'all', subject: 'all', faculty: 'all', state: 'all', collegeCode: 'all', classSection: 'all', category: 'all', fromDate: '', toDate: '' };
type CategoryStudentStat = { category: string; students: number; submittedStudents: number; assignments: number };
type AssignmentSubjectGroup = { key: string; subjectLabel: string; classLabel: string; departmentName: string; programmeName: string; semesterLabel: string; batchLabel: string; assignments: AssignmentReport[]; categoryStats: CategoryStudentStat[] };

function firstRelation(value: any): any {
  if (!value) return null;
  return Array.isArray(value) ? value[0] || null : value;
}

/** PostgREST embeds can be arrays or a single object depending on relationship cardinality. */
function relationRows(value: any): AnyRow[] {
  if (Array.isArray(value)) return [...value];
  return value && typeof value === 'object' ? [value] : [];
}
function dateOnly(value: any): string {
  return value ? String(value).substring(0, 10) : '';
}
function pct(n: number, d: number): number | null {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : null;
}
function pctLabel(value: number | null): string {
  return value === null ? '—' : value.toFixed(1) + '%';
}
function displayDate(value: string): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? value + 'T00:00:00' : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}
function displayDateTime(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
function labelCase(value: string): string {
  return (value || 'Unknown').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function makeReports(assignments: AnyRow[], profiles: AnyRow[], enrollments: AnyRow[], submissions: AnyRow[]): AssignmentReport[] {
  const profileMap = new Map<string, AnyRow>();
  profiles.forEach((profile) => profileMap.set(profile.id, profile));
  const enrollmentMap = new Map<string, AnyRow[]>();
  const submissionMap = new Map<string, AnyRow[]>();

  enrollments.forEach((row) => {
    const group = enrollmentMap.get(row.class_section_id) || [];
    group.push(row);
    enrollmentMap.set(row.class_section_id, group);
  });
  submissions.forEach((row) => {
    const group = submissionMap.get(row.assignment_id) || [];
    group.push(row);
    submissionMap.set(row.assignment_id, group);
  });

  return assignments.map((assignment) => {
    const ta = firstRelation(assignment.teaching_assignments);
    const section = firstRelation(ta?.class_sections);
    const subject = firstRelation(ta?.subjects);
    const programme = firstRelation(section?.programs);
    const department = firstRelation(programme?.departments);
    const semester = firstRelation(ta?.semesters);
    const faculty = profileMap.get(ta?.faculty_id);
    const creator = profileMap.get(assignment.created_by);
    const assignedDay = dateOnly(assignment.assigned_date || assignment.created_at);
    const sectionEnrollments = enrollmentMap.get(section?.id || '') || [];
    const eligible = new Map<string, AnyRow>();

    // Include the section roster that overlapped the assignment date, including historic enrolments.
    for (const enrollment of sectionEnrollments) {
      const studentProfile = firstRelation(enrollment.profiles?.student_profiles);
      const enrolledDay = dateOnly(enrollment.enrolled_at);
      const promotedDay = dateOnly(enrollment.promoted_at);
      const discontinuedDay = dateOnly(studentProfile?.discontinued_at);
      const graduatedDay = dateOnly(studentProfile?.graduated_at);
      const started = !enrolledDay || enrolledDay <= assignedDay;
      const enrollmentIsClosedByPromotion = enrollment.enrollment_status === 'promoted' || enrollment.enrollment_status === 'detained';
      const notPromotedYet = !enrollmentIsClosedByPromotion || !promotedDay || promotedDay >= assignedDay;
      const notDiscontinuedYet = !discontinuedDay || discontinuedDay >= assignedDay;
      const notGraduatedYet = !graduatedDay || graduatedDay >= assignedDay;
      if (started && notPromotedYet && notDiscontinuedYet && notGraduatedYet) {
        eligible.set(enrollment.student_id, enrollment);
      }
    }

    const assignmentSubmissions = submissionMap.get(assignment.id) || [];
    const submissionByStudent = new Map<string, AnyRow>();
    assignmentSubmissions.forEach((submission) => submissionByStudent.set(submission.student_id, submission));
    const participantIds = new Set<string>(Array.from(eligible.keys()).concat(assignmentSubmissions.map((s) => s.student_id)));
    const maxMarks = Math.max(0, Number(assignment.max_marks) || 0);

    const studentRows: StudentRecord[] = Array.from(participantIds).map((studentId) => {
      const enrollment = eligible.get(studentId);
      const submission = submissionByStudent.get(studentId);
      const studentProfile = firstRelation((submission?.profiles || enrollment?.profiles)?.student_profiles);
      const person = submission?.profiles || enrollment?.profiles || {};
      const versions = relationRows(submission?.submission_versions).sort((a: AnyRow, b: AnyRow) => b.version_no - a.version_no);
      const latest = versions[0] || null;
      const evaluations = relationRows(submission?.evaluations).sort((a: AnyRow, b: AnyRow) =>
        new Date(b.evaluated_at || b.published_at || 0).getTime() - new Date(a.evaluated_at || a.published_at || 0).getTime()
      );
      const evaluation = latest ? evaluations.find((item: AnyRow) => item.graded_version_id === latest.id) || null : null;
      const staleEvaluation = Boolean(latest && evaluations.length > 0 && !evaluation);
      const marks = evaluation && evaluation.marks_obtained !== null && evaluation.marks_obtained !== undefined
        ? Number(evaluation.marks_obtained)
        : null;
      const hasMarks = marks !== null;
      const submitted = Boolean(latest);
      let evaluationStatus = 'Not submitted';
      if (submitted && staleEvaluation) evaluationStatus = 'New version — re-evaluation needed';
      else if (submitted && evaluation?.status === 'published') evaluationStatus = 'Published';
      else if (submitted && hasMarks) evaluationStatus = 'Evaluated — not published';
      else if (submitted && submission?.status === 'resubmission_requested') evaluationStatus = 'Resubmission requested';
      else if (submitted) evaluationStatus = 'Pending evaluation';

      return {
        studentId: studentId,
        rollNo: studentProfile?.roll_no || '—',
        name: person.full_name || 'Student',
        email: person.email || '',
        submitted: submitted,
        submittedAt: latest?.submitted_at || '',
        isLate: Boolean(latest?.is_late),
        versionNo: latest?.version_no ?? null,
        submissionStatus: !submitted ? 'Not submitted' : (latest?.is_late ? 'Late submission' : labelCase(submission?.status || 'submitted')),
        evaluationStatus: evaluationStatus,
        marks: marks,
        maxMarks: maxMarks,
        scorePct: marks === null || maxMarks <= 0 ? null : pct(marks, maxMarks),
        feedback: evaluation?.feedback || '',
        enrollmentMatched: Boolean(enrollment),
        driveUrl: latest?.drive_url || (latest?.drive_file_id ? 'https://drive.google.com/open?id=' + encodeURIComponent(latest.drive_file_id) : ''),
      };
    }).sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }) || a.name.localeCompare(b.name));

    const submittedRows = studentRows.filter((row) => row.submitted);
    const gradedRows = submittedRows.filter((row) => row.marks !== null);
    const publishedRows = submittedRows.filter((row) => row.evaluationStatus === 'Published');
    const averageMarks = gradedRows.length ? gradedRows.reduce((sum, row) => sum + (row.marks || 0), 0) / gradedRows.length : null;
    const averageMarksPct = gradedRows.length ? gradedRows.reduce((sum, row) => sum + (row.scorePct || 0), 0) / gradedRows.length : null;

    return {
      id: assignment.id, title: assignment.title, category: assignment.category || 'Assignment',
      instructions: assignment.instructions || '', description: assignment.description || '', referenceUrl: assignment.reference_url || '',
      assignedDate: assignment.assigned_date || dateOnly(assignment.created_at), dueAt: assignment.due_at,
      maxMarks: maxMarks, state: assignment.state, allowLate: Boolean(assignment.allow_late_submission),
      allowResubmission: Boolean(assignment.allow_resubmission),
      subjectId: subject?.id || '', subjectCode: subject?.code || '', subjectName: subject?.name || 'Subject unavailable',
      subjectType: subject?.subject_type || '', semesterNumber: subject?.semester_number || semester?.number || null,
      semesterId: semester?.id || '', semesterLabel: semester?.label || 'Semester unavailable',
      academicYear: firstRelation(semester?.academic_years)?.label || '',
      departmentId: department?.id || '', departmentCode: department?.code || '',
      departmentName: department?.name || 'Department unavailable',
      programmeId: programme?.id || '', programmeCode: programme?.code || '',
      programmeName: programme?.name || 'Programme unavailable',
      batchId: section?.batch_id || '', batchLabel: firstRelation(section?.batches)?.label || 'Batch unavailable',
      collegeCode: firstRelation(section?.college_codes)?.code || '',
      classSectionId: section?.id || '', className: section?.name || 'Class unavailable',
      sectionCode: section?.section_code || '', facultyId: ta?.faculty_id || '',
      facultyName: faculty?.full_name || 'Faculty unavailable',
      creatorName: creator?.full_name || faculty?.full_name || 'Unknown',
      studentRows: studentRows, enrolledCount: studentRows.length, submittedCount: submittedRows.length,
      gradedCount: gradedRows.length, publishedCount: publishedRows.length,
      submissionPct: pct(submittedRows.length, studentRows.length),
      gradingPct: pct(gradedRows.length, submittedRows.length),
      publishedPct: pct(publishedRows.length, submittedRows.length),
      averageMarksPct: averageMarksPct, averageMarks: averageMarks,
    };
  });
}

const AssignmentCategoryChart: React.FC<{ stats: CategoryStudentStat[] }> = ({ stats }) => {
  if (!stats.length) return <div className="assignment-analytics-empty">No assessment categories are available for this group.</div>;
  const maxStudents = Math.max(1, ...stats.map((item) => item.students));
  const tickMax = Math.max(4, Math.ceil(maxStudents / 4) * 4);
  const chartWidth = Math.max(720, stats.length * 132);
  const chartHeight = 270;
  const left = 48;
  const right = 18;
  const top = 18;
  const bottom = 82;
  const plotHeight = chartHeight - top - bottom;
  const plotWidth = chartWidth - left - right;
  const step = plotWidth / stats.length;
  const barWidth = Math.min(27, step * 0.25);
  const y = (value: number) => top + plotHeight - (value / tickMax) * plotHeight;
  const labelLines = (label: string) => {
    const words = label.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    words.forEach((word) => {
      const next = current ? current + ' ' + word : word;
      if (next.length > 15 && current) {
        lines.push(current);
        current = word;
      } else current = next;
    });
    if (current) lines.push(current);
    return lines.slice(0, 3);
  };
  return (
    <div className="assignment-analytics-chart-card">
      <div className="assignment-analytics-chart-heading">
        <div><strong>Students by assessment category</strong><span>Y-axis: Number of students · X-axis: Assessment category</span></div>
        <div className="assignment-analytics-chart-legend"><span><i className="is-tracked" /> Students tracked</span><span><i className="is-submitted" /> Students submitted</span></div>
      </div>
      <div className="assignment-analytics-chart-scroll">
        <svg className="assignment-analytics-chart" width={chartWidth} height={chartHeight} viewBox={'0 0 ' + chartWidth + ' ' + chartHeight} role="img" aria-label="Number of students tracked and submitted by assessment category">
          {Array.from({ length: 5 }, (_, index) => {
            const value = (tickMax / 4) * index;
            const yy = y(value);
            return <g key={'grid-' + index}>
              <line x1={left} y1={yy} x2={chartWidth - right} y2={yy} className="assignment-analytics-chart-gridline" />
              <text x={left - 9} y={yy + 4} textAnchor="end" className="assignment-analytics-chart-axis-label">{Math.round(value)}</text>
            </g>;
          })}
          <line x1={left} y1={top} x2={left} y2={top + plotHeight} className="assignment-analytics-chart-axis" />
          <line x1={left} y1={top + plotHeight} x2={chartWidth - right} y2={top + plotHeight} className="assignment-analytics-chart-axis" />
          {stats.map((item, index) => {
            const center = left + step * (index + 0.5);
            const trackedHeight = (item.students / tickMax) * plotHeight;
            const submittedHeight = (item.submittedStudents / tickMax) * plotHeight;
            const labels = labelLines(item.category);
            return <g key={item.category}>
              <rect x={center - barWidth - 3} y={y(item.students)} width={barWidth} height={Math.max(0, trackedHeight)} rx="3" className="assignment-analytics-chart-bar is-tracked">
                <title>{item.category}: {item.students} students tracked</title>
              </rect>
              <rect x={center + 3} y={y(item.submittedStudents)} width={barWidth} height={Math.max(0, submittedHeight)} rx="3" className="assignment-analytics-chart-bar is-submitted">
                <title>{item.category}: {item.submittedStudents} students submitted</title>
              </rect>
              <text x={center} y={top + plotHeight + 18} textAnchor="middle" className="assignment-analytics-chart-category">
                {labels.map((line, lineIndex) => <tspan key={lineIndex} x={center} dy={lineIndex === 0 ? 0 : 12}>{line}</tspan>)}
              </text>
              <text x={center} y={top + plotHeight + 58} textAnchor="middle" className="assignment-analytics-chart-count">{item.assignments} task(s)</text>
            </g>;
          })}
          <text transform={'translate(13 ' + (top + plotHeight / 2) + ') rotate(-90)'} textAnchor="middle" className="assignment-analytics-chart-axis-title">Number of students</text>
        </svg>
      </div>
    </div>
  );
};

export const AdminAssignmentAnalyticsPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [reports, setReports] = useState<AssignmentReport[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [search, setSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentStatus, setStudentStatus] = useState('all');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportMessage, setExportMessage] = useState('');

  useEffect(() => {
    if (demo) {
      setReports([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      let loadStage = 'assignment query';
      try {
        const assignmentsResult = await fetchAllRows<AnyRow>((from, to) =>
          supabase.from('assignments').select(
            'id,title,category,instructions,description,reference_url,assigned_date,due_at,max_marks,state,created_by,created_at,allow_late_submission,allow_resubmission,teaching_assignment_id,teaching_assignments!inner(id,faculty_id,class_section_id,subject_id,semester_id,teaching_role,subjects(id,code,name,subject_type,subject_category,semester_number),semesters(id,number,label,academic_years(label)),class_sections(id,name,section_code,program_id,semester_id,batch_id,college_code_id,programs(id,code,name,departments(id,code,name)),batches(id,label,start_year,end_year),college_codes(code,name)))'
          ).order('created_at', { ascending: false }).range(from, to), 1000, 100
        );
        if (assignmentsResult.error) throw assignmentsResult.error;
        const assignments = toRows<AnyRow>(assignmentsResult.data);
        if (!assignments.length) {
          if (!cancelled) setReports([]);
          return;
        }

        loadStage = 'collect assignment, faculty and section IDs';
        const sectionIds = uniqueIds(assignments.map((a) => firstRelation(a.teaching_assignments)?.class_section_id));
        const profileIds = uniqueIds(assignments.flatMap((a) => [a.created_by, firstRelation(a.teaching_assignments)?.faculty_id]));
        const assignmentIds = uniqueIds(assignments.map((a) => a.id));

        loadStage = 'load faculty profiles, historical enrollments and submissions';
        const [profileGroups, enrollmentGroups, submissionGroups] = await Promise.all([
          Promise.all(chunk(profileIds, 150).map((ids) => fetchAllRows<AnyRow>((from, to) =>
            supabase.from('profiles').select('id,full_name,email').in('id', ids).order('full_name').range(from, to), 1000, 20
          ))),
          Promise.all(chunk(sectionIds, 150).map((ids) => fetchAllRows<AnyRow>((from, to) =>
            supabase.from('enrollments').select('student_id,class_section_id,enrolled_at,promoted_at,is_active,enrollment_status,profiles:student_id(full_name,email,student_profiles(roll_no,academic_status,discontinued_at,graduated_at))')
              .in('class_section_id', ids).order('enrolled_at', { ascending: true }).range(from, to), 1000, 100
          ))),
          Promise.all(chunk(assignmentIds, 150).map((ids) => fetchAllRows<AnyRow>((from, to) =>
            supabase.from('submissions').select('id,assignment_id,student_id,status,updated_at,profiles:student_id(full_name,email,student_profiles(roll_no,academic_status,discontinued_at,graduated_at)),submission_versions(id,version_no,submitted_at,is_late,drive_url,drive_file_id),evaluations(id,graded_version_id,marks_obtained,feedback,status,evaluated_at,published_at)')
              .in('assignment_id', ids).order('updated_at', { ascending: false }).range(from, to), 1000, 100
          ))),
        ]);
        if (cancelled) return;
        const failed = profileGroups.concat(enrollmentGroups, submissionGroups).find((result) => result.error);
        if (failed) throw failed.error;

        loadStage = 'normalize supporting records';
        const profiles = profileGroups.flatMap((result) => toRows<AnyRow>(result.data));
        const enrollments = enrollmentGroups.flatMap((result) => toRows<AnyRow>(result.data));
        const submissions = submissionGroups.flatMap((result) => toRows<AnyRow>(result.data));
        loadStage = 'map assignment and student records';
        const mapped = makeReports(assignments, profiles, enrollments, submissions);
        if (!cancelled) {
          setReports(mapped);
          setSelectedAssignmentId((current) => mapped.some((item) => item.id === current) ? current : '');
        }
      } catch (err: any) {
        const message = err?.message || String(err) || 'Could not load institution-wide assignment records.';
        console.error('[Assignment Analytics] Load failed during: ' + loadStage, err);
        if (!cancelled) setError(loadStage + ': ' + message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [demo, profile?.id, refreshKey]);

  const options = useMemo(() => {
    const unique = (items: Array<{ value: string; label: string }>) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        if (!item.value || seen.has(item.value)) return false;
        seen.add(item.value);
        return true;
      }).sort((a, b) => a.label.localeCompare(b.label));
    };
    return {
      departments: unique(reports.map((r) => ({ value: r.departmentId, label: (r.departmentCode ? r.departmentCode + ' — ' : '') + r.departmentName }))),
      programmes: unique(reports.map((r) => ({ value: r.programmeId, label: (r.programmeCode ? r.programmeCode + ' — ' : '') + r.programmeName }))),
      batches: unique(reports.map((r) => ({ value: r.batchId, label: r.batchLabel }))),
      semesters: unique(reports.map((r) => ({ value: r.semesterId, label: r.semesterLabel }))),
      subjects: unique(reports.map((r) => ({ value: r.subjectId, label: (r.subjectCode ? r.subjectCode + ' — ' : '') + r.subjectName }))),
      faculties: unique(reports.map((r) => ({ value: r.facultyId, label: r.facultyName }))),
      collegeCodes: unique(reports.map((r) => ({ value: r.collegeCode, label: r.collegeCode }))),
      classSections: unique(reports.map((r) => ({ value: r.classSectionId, label: [r.programmeName, r.className, r.sectionCode ? 'Section ' + r.sectionCode : ''].filter(Boolean).join(' · ') }))),
      categories: unique(reports.map((r) => ({ value: r.category, label: r.category }))),
    };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (filters.department !== 'all' && r.departmentId !== filters.department) return false;
      if (filters.programme !== 'all' && r.programmeId !== filters.programme) return false;
      if (filters.batch !== 'all' && r.batchId !== filters.batch) return false;
      if (filters.semester !== 'all' && r.semesterId !== filters.semester) return false;
      if (filters.subject !== 'all' && r.subjectId !== filters.subject) return false;
      if (filters.faculty !== 'all' && r.facultyId !== filters.faculty) return false;
      if (filters.state !== 'all' && r.state !== filters.state) return false;
      if (filters.collegeCode !== 'all' && r.collegeCode !== filters.collegeCode) return false;
      if (filters.classSection !== 'all' && r.classSectionId !== filters.classSection) return false;
      if (filters.category !== 'all' && r.category !== filters.category) return false;
      const assignedDay = dateOnly(r.assignedDate);
      if (filters.fromDate && (!assignedDay || assignedDay < filters.fromDate)) return false;
      if (filters.toDate && (!assignedDay || assignedDay > filters.toDate)) return false;
      if (!q) return true;
      return [r.title, r.category, r.subjectCode, r.subjectName, r.facultyName, r.creatorName, r.departmentName, r.programmeName, r.batchLabel, r.className, r.sectionCode, r.semesterLabel, r.collegeCode].join(' ').toLowerCase().includes(q);
    });
  }, [reports, filters, search]);

  const subjectGroups = useMemo<AssignmentSubjectGroup[]>(() => {
    const groupMap = new Map<string, { key: string; reports: AssignmentReport[] }>();
    filteredReports.forEach((report) => {
      const subjectKey = report.subjectId || report.subjectCode || report.subjectName;
      const sectionKey = report.classSectionId || report.className + ':' + report.sectionCode;
      const semesterKey = report.semesterId || report.semesterLabel;
      const key = subjectKey + '::' + sectionKey + '::' + semesterKey;
      const group = groupMap.get(key) || { key, reports: [] };
      group.reports.push(report);
      groupMap.set(key, group);
    });
    return Array.from(groupMap.values()).map((group) => {
      const first = group.reports[0];
      const categoryMap = new Map<string, { students: Set<string>; submitted: Set<string>; assignmentIds: Set<string> }>();
      group.reports.forEach((report) => {
        const category = report.category || 'Assignment';
        const entry = categoryMap.get(category) || { students: new Set<string>(), submitted: new Set<string>(), assignmentIds: new Set<string>() };
        entry.assignmentIds.add(report.id);
        report.studentRows.forEach((student) => {
          entry.students.add(student.studentId);
          if (student.submitted) entry.submitted.add(student.studentId);
        });
        categoryMap.set(category, entry);
      });
      const categoryStats = Array.from(categoryMap.entries())
        .map(([category, value]) => ({
          category,
          students: value.students.size,
          submittedStudents: value.submitted.size,
          assignments: value.assignmentIds.size,
        }))
        .sort((a, b) => a.category.localeCompare(b.category));
      return {
        key: group.key,
        subjectLabel: (first.subjectCode ? first.subjectCode + ' — ' : '') + first.subjectName,
        classLabel: [first.programmeName, first.className, first.sectionCode ? 'Section ' + first.sectionCode : ''].filter(Boolean).join(' · '),
        departmentName: first.departmentName,
        programmeName: first.programmeName,
        semesterLabel: first.semesterLabel,
        batchLabel: first.batchLabel,
        assignments: [...group.reports].sort((a, b) => a.assignedDate.localeCompare(b.assignedDate) || a.title.localeCompare(b.title)),
        categoryStats,
      };
    }).sort((a, b) => a.subjectLabel.localeCompare(b.subjectLabel) || a.classLabel.localeCompare(b.classLabel));
  }, [filteredReports]);

  const selectedAssignment = selectedAssignmentId === '__closed__' ? null : (filteredReports.find((r) => r.id === selectedAssignmentId) || null);
  const studentRows = useMemo(() => {
    if (!selectedAssignment) return [];
    const q = studentSearch.trim().toLowerCase();
    return selectedAssignment.studentRows.filter((row) => {
      if (studentStatus === 'submitted' && !row.submitted) return false;
      if (studentStatus === 'not_submitted' && row.submitted) return false;
      if (studentStatus === 'graded' && row.marks === null) return false;
      if (studentStatus === 'not_graded' && (!row.submitted || row.marks !== null)) return false;
      return !q || (row.rollNo + ' ' + row.name + ' ' + row.email).toLowerCase().includes(q);
    });
  }, [selectedAssignment, studentSearch, studentStatus]);

  const totals = useMemo(() => {
    const expected = filteredReports.reduce((sum, row) => sum + row.enrolledCount, 0);
    const submitted = filteredReports.reduce((sum, row) => sum + row.submittedCount, 0);
    const published = filteredReports.reduce((sum, row) => sum + row.publishedCount, 0);
    const scores = filteredReports.flatMap((row) => row.studentRows.filter((s) => s.scorePct !== null).map((s) => s.scorePct as number));
    const average = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
    return { expected, submitted, published, average };
  }, [filteredReports]);

  const exportSummary = () => {
    exportToCsv('college-assignment-summary.csv',
      ['College Code', 'Department', 'Programme', 'Batch', 'Semester', 'Subject Code', 'Subject', 'Class', 'Section', 'Assignment', 'Category', 'Created By', 'Assigned Faculty', 'State', 'Assigned Date', 'Due At', 'Max Marks', 'Students', 'Submitted', 'Submission %', 'Graded', 'Grading %', 'Published', 'Published %', 'Average Marks', 'Average Marks %'],
      filteredReports.map((r) => [r.collegeCode, r.departmentName, r.programmeName, r.batchLabel, r.semesterLabel, r.subjectCode, r.subjectName, r.className, r.sectionCode, r.title, r.category, r.creatorName, r.facultyName, r.state, r.assignedDate, r.dueAt, r.maxMarks, r.enrolledCount, r.submittedCount, pctLabel(r.submissionPct), r.gradedCount, pctLabel(r.gradingPct), r.publishedCount, pctLabel(r.publishedPct), r.averageMarks === null ? '' : r.averageMarks, pctLabel(r.averageMarksPct)])
    );
  };

  const exportStudentRecords = () => {
    if (!selectedAssignment) return;
    exportToCsv('assignment-student-records.csv',
      ['College Code', 'Department', 'Programme', 'Batch', 'Semester', 'Subject Code', 'Subject', 'Class', 'Section', 'Assignment', 'Faculty', 'Roll No', 'Student', 'Email', 'Submission Status', 'Submitted At', 'Late', 'Version', 'Evaluation Status', 'Marks', 'Max Marks', 'Score %', 'Feedback', 'Submission URL', 'Enrollment Matched'],
      studentRows.map((s) => [selectedAssignment.collegeCode, selectedAssignment.departmentName, selectedAssignment.programmeName, selectedAssignment.batchLabel, selectedAssignment.semesterLabel, selectedAssignment.subjectCode, selectedAssignment.subjectName, selectedAssignment.className, selectedAssignment.sectionCode, selectedAssignment.title, selectedAssignment.facultyName, s.rollNo, s.name, s.email, s.submissionStatus, s.submittedAt, s.isLate ? 'Yes' : 'No', s.versionNo ?? '', s.evaluationStatus, s.marks ?? '', s.maxMarks, pctLabel(s.scorePct), s.feedback, s.driveUrl, s.enrollmentMatched ? 'Yes' : 'No'])
    );
  };


  const exportAllStudentRecords = () => {
    const rows = filteredReports.flatMap((assignment) => assignment.studentRows.map((student) => [
      assignment.collegeCode, assignment.departmentName, assignment.programmeName, assignment.batchLabel,
      assignment.semesterLabel, assignment.subjectCode, assignment.subjectName, assignment.className,
      assignment.sectionCode, assignment.title, assignment.category, assignment.facultyName,
      student.rollNo, student.name, student.email, student.submissionStatus, student.submittedAt,
      student.isLate ? 'Yes' : 'No', student.versionNo ?? '', student.evaluationStatus,
      student.marks ?? '', student.maxMarks, pctLabel(student.scorePct), student.feedback,
      student.driveUrl, student.enrollmentMatched ? 'Yes' : 'No',
    ]));
    exportToCsv('college-assignment-student-records.csv', [
      'College Code', 'Department', 'Programme', 'Batch', 'Semester', 'Subject Code', 'Subject',
      'Class', 'Section', 'Assignment', 'Category', 'Faculty', 'Roll No', 'Student', 'Email',
      'Submission Status', 'Submitted At', 'Late', 'Version', 'Evaluation Status', 'Marks',
      'Max Marks', 'Score %', 'Faculty Feedback', 'Submission File URL', 'Enrollment Matched',
    ], rows);
  };

  const updateFilter = (key: keyof Filters, value: string) => setFilters((previous) => ({ ...previous, [key]: value }));

  const exportFilteredPdf = async () => {
    if (!subjectGroups.length || exportingPdf) return;
    const popup = window.open('', '_blank', 'width=1200,height=850');
    if (!popup) {
      setExportMessage('Allow pop-ups in your browser to open the PDF-ready report.');
      return;
    }
    setExportingPdf(true);
    setExportMessage('');
    try {
      const sections: AssessmentMatrixPrintSection[] = subjectGroups.map((group) => {
        const studentMap = new Map<string, { studentId: string; roll: string; name: string }>();
        const marksLookup: Record<string, Record<string, number | null>> = {};
        const assignments = group.assignments.map((report) => {
          marksLookup[report.id] = {};
          report.studentRows.forEach((student) => {
            if (!studentMap.has(student.studentId)) {
              studentMap.set(student.studentId, { studentId: student.studentId, roll: student.rollNo, name: student.name });
            }
            marksLookup[report.id][student.studentId] = student.marks;
          });
          return { id: report.id, title: report.title, category: report.category || 'Assignment', due: displayDate(report.dueAt), maxMarks: report.maxMarks };
        });
        const model = buildAssessmentMatrixModel(assignments, Array.from(studentMap.values()), marksLookup);
        const first = group.assignments[0];
        const classLabel = [
          group.classLabel,
          group.semesterLabel,
          group.batchLabel,
          first?.academicYear,
          first?.collegeCode ? 'College Code ' + first.collegeCode : '',
        ].filter(Boolean).join(' · ');
        return { subjectLabel: group.subjectLabel, classLabel, model };
      });
      const filterSummary = [
        filters.department !== 'all' ? 'Department: ' + (options.departments.find((item) => item.value === filters.department)?.label || '') : '',
        filters.programme !== 'all' ? 'Programme: ' + (options.programmes.find((item) => item.value === filters.programme)?.label || '') : '',
        filters.batch !== 'all' ? 'Batch: ' + (options.batches.find((item) => item.value === filters.batch)?.label || '') : '',
        filters.semester !== 'all' ? 'Semester: ' + (options.semesters.find((item) => item.value === filters.semester)?.label || '') : '',
        filters.subject !== 'all' ? 'Subject: ' + (options.subjects.find((item) => item.value === filters.subject)?.label || '') : '',
        filters.classSection !== 'all' ? 'Class/Section: ' + (options.classSections.find((item) => item.value === filters.classSection)?.label || '') : '',
        filters.collegeCode !== 'all' ? 'College Code: ' + filters.collegeCode : '',
        filters.faculty !== 'all' ? 'Faculty: ' + (options.faculties.find((item) => item.value === filters.faculty)?.label || '') : '',
        filters.category !== 'all' ? 'Category: ' + filters.category : '',
        filters.state !== 'all' ? 'State: ' + labelCase(filters.state) : '',
        filters.fromDate || filters.toDate ? 'Assigned date: ' + (filters.fromDate || 'Any') + ' to ' + (filters.toDate || 'Any') : '',
        search.trim() ? 'Search: ' + search.trim() : '',
      ].filter(Boolean).join(' · ');
      const brand = await fetchCachedErpBranding();
      const html = buildAssessmentMatrixCollectionPrintHtml(sections, {
        collegeName: brand?.college_name || 'College ERP',
        collegeLogoData: brand?.college_logo_data || '',
        collegeSubtitle: brand?.college_subtitle || '',
        reportTitle: 'Assignment Analytics — Assessment Marks',
        filterSummary,
      });
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      setExportMessage('PDF-ready report opened with ' + sections.length + ' separate subject/class-section table(s). Choose Save as PDF in the print dialog.');
    } catch (err: any) {
      popup.close();
      setExportMessage('PDF export failed: ' + (err?.message || 'Unknown error'));
    } finally {
      setExportingPdf(false);
    }
  };

  if (demo) return (
    <div className="erp-content assignment-analytics-page">
      <div className="page-header"><div><h1 className="page-title">Assignment Analytics</h1><p className="page-sub">Institution-wide assignment, submission, evaluation and marks records across every subject.</p></div></div>
      <div className="card">Sign in with an approved Admin account to view the institution's live assignment records.</div>
    </div>
  );

  return (
    <div className="erp-content assignment-analytics-page">
      <div className="page-header">
        <div><h1 className="page-title">Assignment Analytics</h1><p className="page-sub">Institution-wide assignment, submission, evaluation and marks records across all departments, programmes, sections and subjects.</p></div>
        <div className="assignment-analytics-actions">
          <button type="button" className="btn" onClick={() => setRefreshKey((v) => v + 1)} disabled={loading}><RefreshCw size={15} /> Refresh</button>
          <button type="button" className="btn" onClick={exportSummary} disabled={loading || filteredReports.length === 0}><Download size={15} /> Export Summary CSV</button>
          <button type="button" className="btn" onClick={exportAllStudentRecords} disabled={loading || filteredReports.length === 0}><Download size={15} /> Export All Student Records</button>
          <button type="button" className="btn btn-primary" onClick={exportFilteredPdf} disabled={loading || subjectGroups.length === 0 || exportingPdf}><Printer size={15} /> {exportingPdf ? "Preparing PDF…" : "Export PDF"}</button>
        </div>
      </div>

      {error && <div className="erp-alert erp-alert-error" role="alert"><strong>Assignment data could not be loaded:</strong> {error}<button type="button" className="btn" onClick={() => setRefreshKey((v) => v + 1)}>Retry</button></div>}
      {exportMessage && <div className="assignment-analytics-export-message" role="status">{exportMessage}</div>}

      <div className="assignment-analytics-kpis">
        <div className="kpi-card"><div className="kpi-label">Assignments</div><div className="kpi-value">{loading ? '—' : filteredReports.length}</div><div className="kpi-sub">Across selected subjects</div><div className="kpi-icon"><ClipboardList size={20} /></div></div>
        <div className="kpi-card"><div className="kpi-label">Student Submissions</div><div className="kpi-value">{loading ? '—' : totals.submitted + ' / ' + totals.expected}</div><div className="kpi-sub">{pctLabel(pct(totals.submitted, totals.expected))} submission rate</div><div className="kpi-icon"><Users size={20} /></div></div>
        <div className="kpi-card"><div className="kpi-label">Marks Published</div><div className="kpi-value">{loading ? '—' : totals.published + ' / ' + totals.submitted}</div><div className="kpi-sub">{pctLabel(pct(totals.published, totals.submitted))} of submitted work</div><div className="kpi-icon"><CheckCircle2 size={20} /></div></div>
        <div className="kpi-card"><div className="kpi-label">Average Marks</div><div className="kpi-value">{loading ? '—' : pctLabel(totals.average)}</div><div className="kpi-sub">Latest scored versions only</div><div className="kpi-icon"><Award size={20} /></div></div>
      </div>

      <section className="card assignment-analytics-filter-card no-print">
        <div className="assignment-analytics-section-heading"><div><Filter size={16} /><strong>Institution-wide filters</strong></div><button type="button" className="btn" onClick={() => { setFilters(EMPTY_FILTERS); setSearch(''); }}>Clear Filters</button></div>
        <div className="assignment-analytics-filter-grid">
          <label><span>Search assignments</span><div className="assignment-analytics-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Assignment, faculty, subject, class..." /></div></label>
          <label><span>Department</span><select value={filters.department} onChange={(e) => updateFilter('department', e.target.value)}><option value="all">All Departments</option>{options.departments.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Programme</span><select value={filters.programme} onChange={(e) => updateFilter('programme', e.target.value)}><option value="all">All Programmes</option>{options.programmes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Batch</span><select value={filters.batch} onChange={(e) => updateFilter('batch', e.target.value)}><option value="all">All Batches</option>{options.batches.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Semester</span><select value={filters.semester} onChange={(e) => updateFilter('semester', e.target.value)}><option value="all">All Semesters</option>{options.semesters.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Subject</span><select value={filters.subject} onChange={(e) => updateFilter('subject', e.target.value)}><option value="all">All Subjects</option>{options.subjects.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Assigned Faculty</span><select value={filters.faculty} onChange={(e) => updateFilter('faculty', e.target.value)}><option value="all">All Faculty</option>{options.faculties.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Assignment State</span><select value={filters.state} onChange={(e) => updateFilter('state', e.target.value)}><option value="all">All States</option><option value="draft">Draft</option><option value="published">Published</option><option value="closed">Closed</option><option value="archived">Archived</option></select></label>
          <label><span>College Code</span><select value={filters.collegeCode} onChange={(e) => updateFilter('collegeCode', e.target.value)}><option value="all">All College Codes</option>{options.collegeCodes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Class / Section</span><select value={filters.classSection} onChange={(e) => updateFilter('classSection', e.target.value)}><option value="all">All Classes / Sections</option>{options.classSections.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Assessment Category</span><select value={filters.category} onChange={(e) => updateFilter('category', e.target.value)}><option value="all">All Categories</option>{options.categories.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label><span>Assigned From</span><input type="date" value={filters.fromDate} onChange={(e) => updateFilter('fromDate', e.target.value)} /></label>
          <label><span>Assigned To</span><input type="date" value={filters.toDate} min={filters.fromDate || undefined} onChange={(e) => updateFilter('toDate', e.target.value)} /></label>
        </div>
        <div className="assignment-analytics-filter-summary">Showing <strong>{filteredReports.length}</strong> assignment records across <strong>{subjectGroups.length}</strong> subject/class-section group(s). In All Subjects mode, each group is displayed in its own chart and table.</div>
      </section>

      <section className="assignment-analytics-groups" aria-label="Subject and class assignment reports">
        <div className="assignment-analytics-groups-heading">
          <div><h2>Subject-wise Assignment Reports</h2><p>Each subject and class/section has its own category chart and marks table.</p></div>
          <span className="badge">{subjectGroups.length} group(s)</span>
        </div>
        {loading ? <div className="card assignment-analytics-empty"><span className="loading-spinner" /> Loading faculty assignments and student records…</div>
        : subjectGroups.length === 0 ? <div className="card assignment-analytics-empty">No assignment records match the selected filters.</div>
        : subjectGroups.map((group) => (
          <section className="card assignment-analytics-subject-card" key={group.key}>
            <div className="assignment-analytics-subject-heading">
              <div>
                <span className="assignment-analytics-subject-kicker">{group.departmentName} · {group.programmeName}</span>
                <h3>{group.subjectLabel}</h3>
                <p>{group.classLabel} · {group.semesterLabel} · {group.batchLabel}</p>
              </div>
              <div className="assignment-analytics-subject-stats">
                <strong>{group.assignments.length}</strong><span>assessment(s)</span>
                <strong>{group.categoryStats.length}</strong><span>category(ies)</span>
              </div>
            </div>
            <AssignmentCategoryChart stats={group.categoryStats} />
            <div className="assignment-analytics-table-heading"><strong>Assessment records and marks summary</strong><span>{group.assignments.length} record(s)</span></div>
            <div className="erp-table-wrap">
              <table className="erp-table assignment-analytics-table assignment-analytics-group-table">
                <thead><tr><th>Assessment</th><th>Category</th><th>Faculty</th><th>Assigned / Due</th><th>Students</th><th>Submitted</th><th>Submission %</th><th>Grading %</th><th>Published %</th><th>Average Marks</th><th>Student Records</th></tr></thead>
                <tbody>{group.assignments.map((r) => (
                  <tr key={r.id} className={selectedAssignment?.id === r.id ? 'is-selected' : ''}>
                    <td><strong>{r.title}</strong><div className="assignment-analytics-muted">{labelCase(r.state)} · Max {r.maxMarks}</div></td>
                    <td>{r.category}</td>
                    <td>{r.facultyName}</td>
                    <td>{displayDate(r.assignedDate)}<div className="assignment-analytics-muted">Due {displayDate(r.dueAt)}</div></td>
                    <td>{r.enrolledCount}</td>
                    <td>{r.submittedCount}</td>
                    <td><div className="assignment-analytics-percent">{pctLabel(r.submissionPct)}</div><div className="assignment-analytics-progress"><span style={{ width: (r.submissionPct || 0) + '%' }} /></div></td>
                    <td><div className="assignment-analytics-percent">{pctLabel(r.gradingPct)}</div><div className="assignment-analytics-progress is-warning"><span style={{ width: (r.gradingPct || 0) + '%' }} /></div></td>
                    <td><div className="assignment-analytics-percent">{pctLabel(r.publishedPct)}</div><div className="assignment-analytics-progress is-info"><span style={{ width: (r.publishedPct || 0) + '%' }} /></div></td>
                    <td>{r.averageMarks === null ? '—' : r.averageMarks.toFixed(2) + ' / ' + r.maxMarks}<div className="assignment-analytics-muted">{pctLabel(r.averageMarksPct)}</div></td>
                    <td><button type="button" className={'btn ' + (selectedAssignment?.id === r.id ? 'btn-primary' : '')} onClick={() => { setSelectedAssignmentId(r.id); setStudentSearch(''); setStudentStatus('all'); }}><Eye size={14} /> View</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        ))}
      </section>

      {selectedAssignment && <section className="card assignment-analytics-detail-card">
        <div className="assignment-analytics-detail-header">
          <div><span className="badge badge-blue">Student-level record</span><h2>{selectedAssignment.title}</h2>
            <p>{selectedAssignment.subjectCode} · {selectedAssignment.subjectName} · {selectedAssignment.facultyName}</p>
            <p>{selectedAssignment.programmeName} · {selectedAssignment.className} · Section {selectedAssignment.sectionCode} · {selectedAssignment.semesterLabel} · {selectedAssignment.academicYear}</p>
            <p>Assigned {displayDate(selectedAssignment.assignedDate)} · Due {displayDateTime(selectedAssignment.dueAt)} · Maximum {selectedAssignment.maxMarks} marks · {labelCase(selectedAssignment.state)}</p>
            {selectedAssignment.description && <p>{selectedAssignment.description}</p>}
            {selectedAssignment.instructions && <p><strong>Instructions:</strong> {selectedAssignment.instructions}</p>}
            {selectedAssignment.referenceUrl && <p><a href={selectedAssignment.referenceUrl} target="_blank" rel="noreferrer">Open assignment reference</a></p>}
            <p>Late submission: {selectedAssignment.allowLate ? 'Allowed' : 'Not allowed'} · Resubmission: {selectedAssignment.allowResubmission ? 'Allowed' : 'Not allowed'}</p>
          </div>
          <div className="assignment-analytics-actions no-print">
            <button type="button" className="btn" onClick={exportStudentRecords}><Download size={14} /> Export Student Records</button>
            
            <button type="button" className="btn" aria-label="Close student record detail" onClick={() => setSelectedAssignmentId('__closed__')}><X size={15} /></button>
          </div>
        </div>
        <div className="assignment-analytics-detail-kpis">
          <div><strong>{selectedAssignment.enrolledCount}</strong><span>Students tracked</span></div>
          <div><strong>{selectedAssignment.submittedCount}</strong><span>Submitted</span></div>
          <div><strong>{selectedAssignment.gradedCount}</strong><span>Graded</span></div>
          <div><strong>{selectedAssignment.publishedCount}</strong><span>Marks published</span></div>
        </div>
        <div className="assignment-analytics-student-toolbar no-print">
          <div className="assignment-analytics-search"><Search size={15} /><input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Search roll number or student name..." /></div>
          <select value={studentStatus} onChange={(e) => setStudentStatus(e.target.value)}><option value="all">All Students</option><option value="submitted">Submitted</option><option value="not_submitted">Not Submitted</option><option value="graded">Graded</option><option value="not_graded">Awaiting Marks</option></select>
        </div>
        <div className="erp-table-wrap"><table className="erp-table assignment-analytics-student-table">
          <thead><tr><th>Roll No.</th><th>Student</th><th>Submission</th><th>Submitted At</th><th>Late</th><th>Version</th><th>Evaluation</th><th>Marks</th><th>Score %</th><th>Feedback</th><th>Submission File</th><th>Enrollment</th></tr></thead>
          <tbody>{studentRows.map((s) => <tr key={s.studentId}>
            <td className="mono">{s.rollNo}</td><td><strong>{s.name}</strong><div className="assignment-analytics-muted">{s.email}</div></td>
            <td><span className={'badge ' + (s.submitted ? 'badge-success' : 'badge-warn')}>{s.submissionStatus}</span></td>
            <td>{displayDateTime(s.submittedAt)}</td><td>{s.isLate ? <span className="badge badge-warn">Yes</span> : s.submitted ? 'No' : '—'}</td>
            <td>{s.versionNo ?? '—'}</td><td>{s.evaluationStatus}</td><td>{s.marks === null ? '—' : s.marks + ' / ' + s.maxMarks}</td><td>{pctLabel(s.scorePct)}</td>
            <td>{s.feedback || '—'}</td>
            <td>{s.driveUrl ? <a href={s.driveUrl} target="_blank" rel="noreferrer">Open file</a> : '—'}</td>
            <td>{s.enrollmentMatched ? <span className="badge badge-success">Enrolled</span> : <span className="badge badge-warn">Submission without matched enrollment</span>}</td>
          </tr>)}{studentRows.length === 0 && <tr><td colSpan={12}>No student records match this filter.</td></tr>}</tbody>
        </table></div>
        <div className="assignment-analytics-footnote">Submission % = students with a latest submitted version ÷ unique student records tracked for this assignment. The denominator includes students in the section's enrollment period on the assignment date plus any student who has a submission record but no matching historical enrollment; those unmatched records are flagged. Grading % and Published % use submitted work as their denominator. Average Marks % includes only latest submission versions with marks for that same version.</div>
      </section>}

      <div className="assignment-analytics-footnote no-print">Admin read-only report. It does not edit faculty assignments, submissions or marks. Historic students are included when their enrollment overlapped the assignment date. Submission records with no matching historical enrollment are still shown and flagged for Admin review.</div>
    </div>
  );
};
