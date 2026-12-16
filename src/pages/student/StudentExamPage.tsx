import React, { useEffect, useState } from 'react';
import { ExternalLink, Info, Printer, Ticket } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSemester } from '../../contexts/SemesterContext';
import { isDemoProfile, supabase } from '../../lib/supabase';
import { fetchCachedErpBranding } from '../../lib/dbCache';
import { CollegeBranding, HallTicketPrintData, HallTicketSheet } from '../../components/HallTicketSheet';
import { deriveYearAndSemester } from '../../lib/hallTicketUtils';
import { getCanonicalHtn, resolveStudentHallTicketNo } from '../../lib/examPolicyUtils';

export const StudentExamPage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedEnrollment } = useSemester();
  const demo = isDemoProfile(profile);
  const [branding, setBranding] = useState<CollegeBranding>({
    college_name: 'College ERP',
    college_subtitle: 'Autonomous College · Self-Center Examinations',
    college_address: '',
    college_website: '',
    college_logo_data: '',
    principal_sign_data: '',
    college_stamp_data: '',
    coe_sign_data: '',
    default_exam_instructions: '',
    hall_ticket_template: null,
  });
  const [tickets, setTickets] = useState<HallTicketPrintData[]>([]);
  const [selectedTicketIdx, setSelectedTicketIdx] = useState(0);
  const [externalResultLinks, setExternalResultLinks] = useState<Array<{ title: string; url: string }>>([]);
  const [studentMeta, setStudentMeta] = useState({
    roll_no: '—',
    permanent_htn: '',
    department: 'Department',
    class_name: 'Class',
    section_code: 'A',
  });

  useEffect(() => {
    if (demo) {
      setStudentMeta({
        roll_no: '2026-001',
        permanent_htn: '26MCA001',
        department: 'Computer Science',
        class_name: 'Programme A · Year 1',
        section_code: 'A',
      });
      setTickets([
        {
          hall_ticket_no: '26MCA001',
          exam_title: 'Semester 1 End-Semester Examinations',
          semester_number: 1,
          semester_label: 'Semester 1',
          exam_type: 'regular',
          student_name: profile?.full_name || 'Aarav Sharma',
          roll_no: '2026-001',
          department: 'Computer Science',
          specialization: 'AI & ML',
          class_name: 'Programme A · Year 1',
          section_code: 'A',
          photo_drive_url: profile?.photo_drive_url || '',
          regular_subjects: [
            { code: 'CS501', name: 'Database Management Systems', type: 'theory', exam_date: '2026-12-05' },
            { code: 'CS503L', name: 'DBMS & SQL Lab', type: 'practical', exam_date: '2026-12-08' },
          ],
          supplementary_subjects: [],
          instructions: '1. Carry Hall Ticket and College ID card.\n2. Report 15 minutes before exam start time.',
        },
      ]);
      return;
    }

    (async () => {
      const [cachedBrand, spRes, enrRes, deptRes, specRes, multiSpecRes, htRes] = await Promise.all([
        fetchCachedErpBranding(),
        supabase.from('student_profiles').select('roll_no, permanent_htn').eq('user_id', profile!.id).maybeSingle(),
        supabase.from('enrollments').select('class_sections(name, section_code, semesters(number, label))').eq('student_id', profile!.id).order('is_active', { ascending: false }).order('enrolled_at', { ascending: false }),
        profile?.department_id ? supabase.from('departments').select('name').eq('id', profile.department_id).maybeSingle() : Promise.resolve({ data: null }),
        profile?.specialization_id ? supabase.from('specializations').select('name').eq('id', profile.specialization_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('student_specializations').select('specializations(name)').eq('student_id', profile!.id),
        supabase
          .from('exam_hall_tickets')
          .select('id, hall_ticket_no, regular_subjects, supplementary_subjects, exam_cycles(title, semester_number, semester_label, exam_type, exam_time, instructions, results_external_url)')
          .eq('student_id', profile!.id)
          .eq('is_approved', true)
          .order('created_at', { ascending: false }),
      ]);

      if (cachedBrand) {
        setBranding({
          college_name: cachedBrand.college_name || 'College ERP',
          college_subtitle: cachedBrand.college_subtitle || '',
          college_address: cachedBrand.college_address || '',
          college_website: cachedBrand.college_website || '',
          college_logo_data: cachedBrand.college_logo_data || '',
          principal_sign_data: cachedBrand.principal_sign_data || '',
          college_stamp_data: cachedBrand.college_stamp_data || '',
          coe_sign_data: cachedBrand.coe_sign_data || '',
          default_exam_instructions: cachedBrand.default_exam_instructions || '',
          hall_ticket_template: cachedBrand.hall_ticket_template || null,
        });
      }

      const allEnrSections: any[] = (enrRes.data || []).map((e: any) => e.class_sections).filter(Boolean);
      const cs: any = allEnrSections[0];
      const canonicalHtn = getCanonicalHtn(spRes.data);
      const rollNo = canonicalHtn || '—';
      const permanentHtn = canonicalHtn;
      const deptName = (deptRes as any)?.data?.name || 'Department';
      const multiSpecNames =
        !(multiSpecRes as any)?.error && Array.isArray((multiSpecRes as any)?.data)
          ? (multiSpecRes as any).data.map((r: any) => r.specializations?.name).filter(Boolean)
          : [];
      const specName =
        multiSpecNames.length > 0
          ? Array.from(new Set(multiSpecNames)).join(' & ')
          : (specRes as any)?.data?.name || 'General';
      setStudentMeta({
        roll_no: rollNo,
        permanent_htn: permanentHtn,
        department: deptName,
        class_name: cs?.name || 'Class',
        section_code: cs?.section_code || 'A',
      });

      if (htRes.data) {
        const extMap = new Map<string, string>();
        setTickets(
          htRes.data.map((t: any) => {
            if (t.exam_cycles?.results_external_url && t.exam_cycles?.title) {
              extMap.set(t.exam_cycles.title, t.exam_cycles.results_external_url);
            }
            const cycleSemNum =
              t.exam_cycles?.semester_number !== null && t.exam_cycles?.semester_number !== undefined
                ? Number(t.exam_cycles.semester_number)
                : null;
            const cycleSemLabel =
              t.exam_cycles?.semester_label ||
              (cycleSemNum ? `Semester ${cycleSemNum}` : cs?.semesters?.label || 'Semester');
            const derived = deriveYearAndSemester(cycleSemNum, cycleSemLabel);
            const resolvedSemNum =
              derived.semesterNumber ??
              (cs?.semesters?.number !== null && cs?.semesters?.number !== undefined
                ? Number(cs.semesters.number)
                : null);
            const resolvedDerived = deriveYearAndSemester(resolvedSemNum, cycleSemLabel);
            const matchedSec = resolvedSemNum
              ? allEnrSections.find((sec: any) => Number(sec?.semesters?.number) === resolvedSemNum) || cs
              : cs;
            const historicalClassName = matchedSec?.name || (resolvedDerived.yearLabel ? `${deptName} ${resolvedDerived.yearLabel}` : cs?.name || 'Class');
            return {
              hall_ticket_no: resolveStudentHallTicketNo({
                permanentHtn,
                existingTicketNo: t.hall_ticket_no,
                rollNo,
                fallbackId: profile?.id,
              }),
              exam_title: t.exam_cycles?.title || 'Examination',
              semester_number: resolvedSemNum,
              semester_label: resolvedDerived.semesterText || cycleSemLabel,
              exam_type: t.exam_cycles?.exam_type || 'regular',
              exam_time: t.exam_cycles?.exam_time || '10.00 AM to 12.30 PM',
              student_name: profile!.full_name,
              father_name: profile?.guardian_name || '',
              mother_name: profile?.mother_name || '',
              roll_no: rollNo,
              department: deptName,
              specialization: specName,
              class_name: historicalClassName,
              section_code: matchedSec?.section_code || cs?.section_code || 'A',
              photo_drive_url: profile?.photo_drive_url || '',
              regular_subjects: Array.isArray(t.regular_subjects) ? t.regular_subjects : [],
              supplementary_subjects: Array.isArray(t.supplementary_subjects) ? t.supplementary_subjects : [],
              instructions: t.exam_cycles?.instructions || cachedBrand?.default_exam_instructions || '',
            };
          })
        );
        setExternalResultLinks(Array.from(extMap.entries()).map(([title, url]) => ({ title, url })));
      }
    })();
  }, [demo, profile?.id, profile?.photo_drive_url]);

  useEffect(() => {
    if (!tickets.length) { setSelectedTicketIdx(0); return; }
    const targetSem = selectedEnrollment?.semesterNumber;
    if (targetSem) {
      const idx = tickets.findIndex((tk) => Number(tk.semester_number) === Number(targetSem));
      if (idx >= 0) { setSelectedTicketIdx(idx); return; }
    }
    setSelectedTicketIdx((prev) => (prev < tickets.length ? prev : 0));
  }, [tickets, selectedEnrollment?.semesterNumber]);

  const activeTicket = tickets[selectedTicketIdx] || tickets[0];
  const suppTicketCount = tickets.filter((t) => t.exam_type === 'supplementary' || t.supplementary_subjects.length > 0).length;

  return (
    <div className="erp-content">
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Exam Hall Tickets</h1>
          <p className="page-sub">View and print your approved Self-Center Regular and Supplementary Hall Tickets.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px' }}>
            <Ticket size={14} /> Approved Hall Tickets ({tickets.length})
          </span>
        </div>
      </div>

      <div className="kpi-grid no-print" style={{ marginBottom: 18 }}>
        <div className="kpi-card">
          <div className="kpi-label">Hall Ticket No.</div>
          <div className="kpi-value mono" style={{ color: 'var(--primary)', fontSize: 20 }}>
            {studentMeta.permanent_htn || 'Not Assigned'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Assigned by College Admin</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Approved Hall Tickets</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>{tickets.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ready for A4 printing</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Supplementary Tickets</div>
          <div className="kpi-value" style={{ color: suppTicketCount > 0 ? 'var(--warn)' : 'var(--text)' }}>{suppTicketCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{suppTicketCount > 0 ? 'Select ticket below to print' : 'None active'}</div>
        </div>
      </div>

      <div
        className="card no-print"
        style={{
          marginBottom: 18,
          borderColor: 'var(--primary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <Info size={18} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Official Examination Results</strong>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
              Official semester marks and results are published on the college&apos;s separate external results website and are not displayed inside the ERP portal.
            </div>
          </div>
        </div>
        {externalResultLinks.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {externalResultLinks.map((lnk) => (
              <a
                key={lnk.title}
                href={lnk.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} /> {lnk.title}
              </a>
            ))}
          </div>
        )}
      </div>

      <div>
        {tickets.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>
            No Hall Ticket has been approved for you yet. Once the Controller of Examinations or Admin verifies your checklist and approves your Hall Ticket, it will appear here ready to print.
          </div>
        ) : (
          <>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {tickets.map((tk, idx) => (
                  <button
                    key={`${tk.hall_ticket_no}-${idx}`}
                    className={`btn ${selectedTicketIdx === idx ? 'btn-primary' : ''}`}
                    onClick={() => setSelectedTicketIdx(idx)}
                  >
                    {tk.exam_title} ({tk.exam_type.toUpperCase()})
                  </button>
                ))}
              </div>
              <button className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> Print Official A4 Hall Ticket
              </button>
            </div>
            {activeTicket && <HallTicketSheet data={activeTicket} branding={branding} />}
          </>
        )}
      </div>
    </div>
  );
};
