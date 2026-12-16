import React from 'react';
import { CollegeBranding, DrivePhotoImg } from './HallTicketSheet';

export interface MarksMemoSubjectRow {
  subject_code: string;
  subject_name: string;
  credits: number;
  internal_marks: number | null;
  external_marks: number | null;
  marks_obtained: number | null;
  max_marks: number;
  grade_letter: string;
  grade_point: number;
  status: 'pass' | 'fail' | 'absent' | 'withheld';
}

export interface MarksMemoData {
  cycle_title: string;
  semester_label: string;
  student_name: string;
  father_name?: string;
  roll_no: string;
  department: string;
  class_name: string;
  section_code: string;
  photo_drive_url?: string;
  subjects: MarksMemoSubjectRow[];
  sgpa: number;
  cgpa: number;
}

export function computeGradeFromMarks(
  marks: number | null,
  maxMarks: number,
  passMarks: number,
  isAbsent: boolean,
  opts?: {
    internalMarks?: number | null;
    externalMarks?: number | null;
    minInternalPass?: number;
    minExternalPass?: number;
    isWithheld?: boolean;
  }
): { status: 'pass' | 'fail' | 'absent' | 'withheld'; grade_letter: string; grade_point: number } {
  if (opts?.isWithheld) {
    return { status: 'withheld', grade_letter: 'WH', grade_point: 0 };
  }
  if (isAbsent || marks === null) {
    return { status: 'absent', grade_letter: 'AB', grade_point: 0 };
  }
  const minInt = opts?.minInternalPass ?? 0;
  const minExt = opts?.minExternalPass ?? 0;
  const failedInternal = minInt > 0 && opts?.internalMarks !== null && opts?.internalMarks !== undefined && opts.internalMarks < minInt;
  const failedExternal = minExt > 0 && opts?.externalMarks !== null && opts?.externalMarks !== undefined && opts.externalMarks < minExt;
  if (marks < passMarks || failedInternal || failedExternal) {
    return { status: 'fail', grade_letter: 'F', grade_point: 0 };
  }
  const pct = maxMarks > 0 ? (marks / maxMarks) * 100 : 0;
  if (pct >= 90) return { status: 'pass', grade_letter: 'O', grade_point: 10 };
  if (pct >= 80) return { status: 'pass', grade_letter: 'A+', grade_point: 9 };
  if (pct >= 70) return { status: 'pass', grade_letter: 'A', grade_point: 8 };
  if (pct >= 60) return { status: 'pass', grade_letter: 'B+', grade_point: 7 };
  if (pct >= 50) return { status: 'pass', grade_letter: 'B', grade_point: 6 };
  return { status: 'pass', grade_letter: 'C', grade_point: 5 };
}

export const MarksMemoSheet: React.FC<{
  data: MarksMemoData;
  branding: CollegeBranding;
}> = ({ data, branding }) => {
  const cellBorder = '1px solid #64748b';
  const totalCredits = data.subjects.reduce((acc, s) => acc + (s.credits || 0), 0);
  const earnedCredits = data.subjects.filter((s) => s.status === 'pass').reduce((acc, s) => acc + (s.credits || 0), 0);
  const allPassed = data.subjects.length > 0 && data.subjects.every((s) => s.status === 'pass');

  return (
    <div
      className="hall-ticket-a4"
      style={{
        position: 'relative',
        background: '#ffffff',
        color: '#0f172a',
        border: '1.5px solid #1e293b',
        padding: '18px 22px',
        maxWidth: 794,
        margin: '0 auto',
        overflow: 'hidden',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.12)',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {branding.college_logo_data && (
        <div
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', zIndex: 0 }}
        >
          <img src={branding.college_logo_data} alt="" style={{ width: 300, maxWidth: '60%', opacity: 0.06, objectFit: 'contain' }} />
        </div>
      )}

      <div style={{ position: 'relative', zIndex: 1 }}>
        {/* Header */}
        <div style={{ position: 'relative', textAlign: 'center', marginBottom: 14, paddingBottom: 10, borderBottom: '2px solid #1e293b' }}>
          {branding.college_logo_data && (
            <div style={{ position: 'absolute', top: 0, right: 0, width: 72, height: 64, display: 'grid', placeItems: 'center' }}>
              <img src={branding.college_logo_data} alt="Logo" style={{ maxWidth: 70, maxHeight: 62, objectFit: 'contain' }} />
            </div>
          )}
          <div style={{ padding: branding.college_logo_data ? '0 78px' : 0 }}>
            <div style={{ fontSize: 17.5, fontWeight: 800, textTransform: 'uppercase' }}>{branding.college_name || 'COLLEGE ERP'}</div>
            {branding.college_subtitle && <div style={{ fontSize: 12.5, fontWeight: 700 }}>{branding.college_subtitle}</div>}
            {branding.college_address && <div style={{ fontSize: 11, color: '#334155' }}>{branding.college_address}</div>}
            {branding.college_website && <div style={{ fontSize: 11, textDecoration: 'underline' }}>{branding.college_website}</div>}
            <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: '0.04em', marginTop: 6 }}>
              MEMORANDUM OF MARKS / GRADE SHEET
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', marginTop: 2 }}>
              {data.cycle_title} ({data.semester_label})
            </div>
          </div>
        </div>

        {/* Student Info */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 98px', gap: 12, marginBottom: 14, alignItems: 'stretch' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.8 }}>
            <tbody>
              <tr>
                <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 700, width: '32%' }}>Roll / Hall Ticket No</td>
                <td style={{ border: cellBorder, padding: '4px 8px', fontFamily: 'monospace', fontWeight: 700 }}>{data.roll_no}</td>
              </tr>
              <tr>
                <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 700 }}>Name of the Student</td>
                <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 600 }}>{data.student_name}</td>
              </tr>
              <tr>
                <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 700 }}>Father&apos;s Name</td>
                <td style={{ border: cellBorder, padding: '4px 8px' }}>{data.father_name || '—'}</td>
              </tr>
              <tr>
                <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 700 }}>Department / Section</td>
                <td style={{ border: cellBorder, padding: '4px 8px' }}>{data.department} · {data.class_name} (Sec {data.section_code})</td>
              </tr>
            </tbody>
          </table>
          <div style={{ width: 98, minHeight: 108, border: cellBorder, overflow: 'hidden', display: 'grid', placeItems: 'center', background: '#fff', fontSize: 10, color: '#64748b' }}>
            <DrivePhotoImg url={data.photo_drive_url} alt={data.student_name} style={{ width: '100%', height: '100%', maxHeight: 114, objectFit: 'cover' }} fallback="Photo" />
          </div>
        </div>

        {/* Marks & Grades Table */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, marginBottom: 14 }}>
          <thead>
            <tr style={{ background: '#e2e8f0' }}>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '13%' }}>Code</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'left' }}>Course / Subject Title</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '8%' }}>Int</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '8%' }}>Ext</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '11%' }}>Total</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '8%' }}>Cr</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '8%' }}>Grade</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '7%' }}>GP</th>
              <th style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', width: '10%' }}>Result</th>
            </tr>
          </thead>
          <tbody>
            {data.subjects.map((s, idx) => (
              <tr key={`${s.subject_code}-${idx}`} style={{ background: 'rgba(255,255,255,0.86)' }}>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace' }}>{s.subject_code}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', fontWeight: 500 }}>{s.subject_name}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace' }}>{s.status === 'absent' ? '—' : (s.internal_marks ?? '—')}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace' }}>{s.status === 'absent' ? '—' : (s.external_marks ?? '—')}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 600 }}>
                  {s.status === 'absent' ? 'AB' : `${s.marks_obtained ?? 0}/${s.max_marks}`}
                </td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace' }}>{s.credits}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontWeight: 700 }}>{s.grade_letter}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontFamily: 'monospace' }}>{s.grade_point}</td>
                <td style={{ border: cellBorder, padding: '5px 6px', textAlign: 'center', fontWeight: 700, color: s.status === 'pass' ? '#15803d' : '#b91c1c' }}>
                  {s.status.toUpperCase()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* SGPA / CGPA Summary Bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', border: cellBorder, marginBottom: 22, background: '#f8fafc', fontSize: 12, textAlign: 'center' }}>
          <div style={{ padding: '7px 6px', borderRight: cellBorder }}>
            <div style={{ fontSize: 10.5, color: '#475569' }}>Credits Earned</div>
            <strong className="mono">{earnedCredits} / {totalCredits}</strong>
          </div>
          <div style={{ padding: '7px 6px', borderRight: cellBorder }}>
            <div style={{ fontSize: 10.5, color: '#475569' }}>Semester SGPA</div>
            <strong className="mono" style={{ fontSize: 14 }}>{data.sgpa.toFixed(2)}</strong>
          </div>
          <div style={{ padding: '7px 6px', borderRight: cellBorder }}>
            <div style={{ fontSize: 10.5, color: '#475569' }}>Cumulative CGPA</div>
            <strong className="mono" style={{ fontSize: 14 }}>{data.cgpa.toFixed(2)}</strong>
          </div>
          <div style={{ padding: '7px 6px' }}>
            <div style={{ fontSize: 10.5, color: '#475569' }}>Overall Status</div>
            <strong style={{ color: allPassed ? '#15803d' : '#b91c1c' }}>{allPassed ? 'PROMOTED / PASS' : 'BACKLOG'}</strong>
          </div>
        </div>

        {/* Signatures */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, padding: '0 10px', fontSize: 11.2 }}>
          <div style={{ textAlign: 'center', minWidth: 160 }}>
            <div style={{ height: 42, display: 'grid', placeItems: 'center' }}>
              {branding.coe_sign_data && (
                <img src={branding.coe_sign_data} alt="COE Sign" style={{ maxHeight: 40, maxWidth: 120, objectFit: 'contain', mixBlendMode: 'multiply' }} />
              )}
            </div>
            <div style={{ fontWeight: 700 }}>Controller of Examinations</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: 190 }}>
            <div style={{ height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {branding.principal_sign_data && (
                <img src={branding.principal_sign_data} alt="Principal Sign" style={{ maxHeight: 44, maxWidth: 115, objectFit: 'contain', mixBlendMode: 'multiply' }} />
              )}
              {branding.college_stamp_data && (
                <img src={branding.college_stamp_data} alt="Stamp" style={{ maxHeight: 46, maxWidth: 80, objectFit: 'contain', mixBlendMode: 'multiply' }} />
              )}
            </div>
            <div style={{ fontWeight: 700 }}>Principal with College Seal</div>
          </div>
        </div>
      </div>
    </div>
  );
};
