import React from 'react';
import { parseGoogleDriveLink } from '../lib/driveLink';
import { deriveYearAndSemester, formatCourseYearSem } from '../lib/hallTicketUtils';

export type HallTicketSectionKey =
  | 'header'
  | 'student_info'
  | 'regular_subjects'
  | 'supplementary_subjects'
  | 'signatures'
  | 'instructions'
  | 'coe_footer';

export interface HallTicketTemplateConfig {
  preset: 'official' | 'classic' | 'modern' | 'compact' | 'university_gold' | 'emerald_crest' | 'minimal_ink' | 'custom';
  accentColor: string;
  borderStyle: 'double' | 'solid' | 'minimal';
  fontSize: number;
  showWatermark: boolean;
  watermarkOpacity: number;
  sections: Array<{ key: HallTicketSectionKey; label: string; enabled: boolean }>;
}

export const DEFAULT_HALL_TICKET_TEMPLATE: HallTicketTemplateConfig = {
  preset: 'official',
  accentColor: '#3b2f8c',
  borderStyle: 'solid',
  fontSize: 12,
  showWatermark: true,
  watermarkOpacity: 0.07,
  sections: [
    { key: 'header', label: 'College Header & Top-Right Logo', enabled: true },
    { key: 'student_info', label: 'Student Identity Table & Uniform Photo', enabled: true },
    { key: 'regular_subjects', label: 'Courses Registered (Current Subjects)', enabled: true },
    { key: 'supplementary_subjects', label: 'Supplementary / Backlog Subjects', enabled: true },
    { key: 'signatures', label: 'Student & Principal Signatures with Seal', enabled: true },
    { key: 'instructions', label: 'Instructions for the Candidates', enabled: true },
    { key: 'coe_footer', label: 'Controller of Examinations Sign & Footer', enabled: true },
  ],
};

export interface CollegeBranding {
  college_name: string;
  college_subtitle: string;
  college_address: string;
  college_website?: string;
  college_tagline?: string;
  college_description?: string;
  college_logo_data: string;
  principal_sign_data: string;
  college_stamp_data: string;
  coe_sign_data?: string;
  default_exam_instructions: string;
  hall_ticket_template?: HallTicketTemplateConfig | null;
}

export interface HallTicketSubjectItem {
  code: string;
  name: string;
  type?: string;
  exam_date?: string;
}

export interface HallTicketPrintData {
  hall_ticket_no: string;
  exam_title: string;
  semester_number?: number | null;
  semester_label: string;
  exam_type: string;
  exam_time?: string;
  student_name: string;
  father_name?: string;
  mother_name?: string;
  roll_no: string;
  department: string;
  specialization: string;
  class_name: string;
  section_code: string;
  photo_drive_url: string;
  regular_subjects: HallTicketSubjectItem[];
  supplementary_subjects: HallTicketSubjectItem[];
  instructions: string;
}

export function getDrivePhotoCandidates(url: string): string[] {
  const trimmed = (url || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:image/')) return [trimmed];
  const parsed = parseGoogleDriveLink(trimmed);
  if (parsed.valid && parsed.fileId) {
    return [
      `https://lh3.googleusercontent.com/d/${parsed.fileId}=w400`,
      `https://drive.google.com/thumbnail?id=${parsed.fileId}&sz=w400`,
      `https://drive.google.com/uc?export=view&id=${parsed.fileId}`,
    ];
  }
  return [trimmed];
}

export function drivePhotoToImgSrc(url: string): string {
  return getDrivePhotoCandidates(url)[0] || '';
}

export const DrivePhotoImg: React.FC<{
  url?: string | null;
  alt: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}> = ({ url, alt, style, fallback = null }) => {
  const candidates = getDrivePhotoCandidates(url || '');
  const [idx, setIdx] = React.useState(0);
  React.useEffect(() => {
    setIdx(0);
  }, [url]);

  if (candidates.length === 0 || idx >= candidates.length) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={candidates[idx]}
      alt={alt}
      referrerPolicy="no-referrer"
      style={style}
      onError={() => setIdx((prev) => prev + 1)}
    />
  );
};

function formatDayAndDate(raw?: string): { day: string; date: string } {
  const val = (raw || '').trim();
  if (!val || val.toLowerCase() === 'as per schedule' || val.toLowerCase() === 'tba') {
    return { day: '', date: val || 'TBA' };
  }
  const iso = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    const day = dt.toLocaleDateString('en-US', { weekday: 'long' });
    return { day, date: `${iso[3]}-${iso[2]}-${iso[1]}` };
  }
  return { day: '', date: val };
}

export const HallTicketSheet: React.FC<{
  data: HallTicketPrintData;
  branding: CollegeBranding;
  template?: HallTicketTemplateConfig | null;
}> = ({ data, branding, template }) => {
  const incoming = template || branding.hall_ticket_template || DEFAULT_HALL_TICKET_TEMPLATE;
  const cfg: HallTicketTemplateConfig = {
    ...DEFAULT_HALL_TICKET_TEMPLATE,
    ...incoming,
    sections:
      Array.isArray(incoming.sections) && incoming.sections.length > 0
        ? incoming.sections
        : DEFAULT_HALL_TICKET_TEMPLATE.sections,
  };

  const accent = cfg.accentColor || '#3b2f8c';
  const isOfficial = cfg.preset === 'official';
  const borderCss = isOfficial
    ? '1.5px solid #1e293b'
    : cfg.borderStyle === 'double'
    ? `4px double ${accent}`
    : cfg.borderStyle === 'solid'
    ? `2px solid ${accent}`
    : '1px solid #cbd5e1';

  const instructionsList = (data.instructions || branding.default_exam_instructions || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const cellBorder = '1px solid #64748b';
  const totalSubjectCount =
    (Array.isArray(data.regular_subjects) ? data.regular_subjects.length : 0) +
    (Array.isArray(data.supplementary_subjects) ? data.supplementary_subjects.length : 0);
  const compactSubjects = totalSubjectCount >= 7;
  const subjectFontSize = compactSubjects ? Math.max(9.5, cfg.fontSize - 1.5) : cfg.fontSize - 0.5;
  const subjectCellPad = compactSubjects ? '3px 6px' : '4px 6px';
  const derivedYS = deriveYearAndSemester(data.semester_number, data.semester_label);
  const courseYearSemValue = formatCourseYearSem({
    department: data.department,
    semesterNumber: data.semester_number,
    semesterLabel: data.semester_label,
    sectionCode: data.section_code,
    specialization: data.specialization,
  });

  const renderSection = (key: HallTicketSectionKey) => {
    if (key === 'header') {
      if (isOfficial) {
        return (
          <div key={key} style={{ position: 'relative', textAlign: 'center', marginBottom: 12, paddingTop: 2 }}>
            {branding.college_logo_data && (
              <div style={{ position: 'absolute', top: 0, right: 0, width: 78, height: 68, display: 'grid', placeItems: 'center' }}>
                <img src={branding.college_logo_data} alt="College Logo" style={{ maxWidth: 76, maxHeight: 66, objectFit: 'contain' }} />
              </div>
            )}
            <div style={{ paddingRight: branding.college_logo_data ? 84 : 0, paddingLeft: branding.college_logo_data ? 84 : 0 }}>
              <div style={{ fontSize: 17.5, fontWeight: 800, letterSpacing: '0.02em', textTransform: 'uppercase', color: '#0f172a' }}>
                {branding.college_name || 'COLLEGE ERP'}
              </div>
              {branding.college_subtitle && (
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginTop: 1 }}>{branding.college_subtitle}</div>
              )}
              {branding.college_address && (
                <div style={{ fontSize: 11.5, color: '#1e293b', marginTop: 1 }}>{branding.college_address}</div>
              )}
              {branding.college_website && (
                <div style={{ fontSize: 11.5, textDecoration: 'underline', color: '#0f172a', marginTop: 1 }}>{branding.college_website}</div>
              )}
              <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: '0.04em', marginTop: 6, color: '#0f172a' }}>
                HALL TICKET
              </div>
            </div>
            <div style={{ fontSize: 11.8, fontWeight: 700, textTransform: 'uppercase', marginTop: 4, color: '#0f172a' }}>
              {data.exam_title}
            </div>
          </div>
        );
      }

      const modernHeader = cfg.preset === 'modern';
      return (
        <div
          key={key}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            padding: modernHeader ? '14px 18px' : '0 0 12px',
            marginBottom: 14,
            borderBottom: modernHeader ? 'none' : `2px solid ${accent}`,
            background: modernHeader ? accent : 'transparent',
            color: modernHeader ? '#ffffff' : '#0f172a',
            borderRadius: modernHeader ? 8 : 0,
          }}
        >
          <div style={{ width: 66, height: 66, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            {branding.college_logo_data ? (
              <img src={branding.college_logo_data} alt="College Logo" style={{ maxWidth: 64, maxHeight: 64, objectFit: 'contain' }} />
            ) : (
              <div style={{ width: 58, height: 58, borderRadius: '50%', border: `2px solid ${modernHeader ? '#fff' : accent}`, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 11 }}>
                LOGO
              </div>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.02em', textTransform: 'uppercase' }}>
              {branding.college_name || 'College ERP'}
            </div>
            {branding.college_subtitle && (
              <div style={{ fontSize: 11.5, opacity: modernHeader ? 0.9 : 0.78, marginTop: 2 }}>{branding.college_subtitle}</div>
            )}
            {branding.college_address && (
              <div style={{ fontSize: 11, opacity: modernHeader ? 0.85 : 0.7 }}>{branding.college_address}</div>
            )}
            {branding.college_website && (
              <div style={{ fontSize: 10.5, textDecoration: 'underline', opacity: modernHeader ? 0.9 : 0.8 }}>{branding.college_website}</div>
            )}
            <div
              style={{
                display: 'inline-block',
                marginTop: 6,
                padding: '3px 12px',
                borderRadius: 4,
                background: modernHeader ? 'rgba(255,255,255,0.2)' : accent,
                color: '#ffffff',
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
              }}
            >
              HALL TICKET — {data.exam_title} (SELF CENTER)
            </div>
          </div>
          <div
            className="hall-ticket-htno-box"
            style={{
              flexShrink: 0,
              textAlign: 'right',
              fontSize: 10.5,
              lineHeight: 1.35,
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              padding: modernHeader ? '5px 9px' : '2px 0',
              borderRadius: modernHeader ? 6 : 0,
              background: modernHeader ? 'rgba(255,255,255,0.14)' : 'transparent',
            }}
          >
            <div style={{ fontSize: 9.5, opacity: 0.85, letterSpacing: '0.04em' }}>HT NO:</div>
            <strong style={{ fontSize: 11 }}>{data.hall_ticket_no}</strong>
          </div>
        </div>
      );
    }

    if (key === 'student_info') {
      if (isOfficial) {
        const rows: Array<[string, string]> = [
          ['Hall Ticket Number', data.hall_ticket_no || data.roll_no],
          ['Name of the Student', data.student_name],
          ['Course / Year & Sem', courseYearSemValue],
          ["Father's Name", data.father_name || '—'],
          ["Mother's Name", data.mother_name || '—'],
          ['Examination Time', data.exam_time || '10.00 AM to 12.30 PM'],
        ];
        return (
          <div
            key={key}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 122px',
              gap: 12,
              marginBottom: 12,
              alignItems: 'stretch',
            }}
          >
            <table className="hall-ticket-info-table" style={{ width: '100%', maxWidth: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: cfg.fontSize }}>
              <tbody>
                {rows.map(([lbl, val]) => (
                  <tr key={lbl}>
                    <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: 700, width: '36%', background: 'rgba(255,255,255,0.85)' }}>
                      {lbl}
                    </td>
                    <td style={{ border: cellBorder, padding: '4px 8px', fontWeight: lbl === 'Hall Ticket Number' ? 700 : 500, background: 'rgba(255,255,255,0.85)' }}>
                      {val}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div
              style={{
                width: 122,
                minHeight: 132,
                border: cellBorder,
                overflow: 'hidden',
                display: 'grid',
                placeItems: 'center',
                background: '#ffffff',
                textAlign: 'center',
                fontSize: 10,
                color: '#64748b',
              }}
            >
              <DrivePhotoImg
                url={data.photo_drive_url}
                alt={data.student_name}
                style={{ width: '100%', height: '100%', maxHeight: 142, objectFit: 'cover' }}
                fallback={<div style={{ padding: 6 }}>Student Uniform Photo</div>}
              />
            </div>
          </div>
        );
      }

      return (
        <div
          key={key}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 118px',
            gap: 14,
            marginBottom: 14,
            padding: cfg.preset === 'compact' ? '8px 10px' : '10px 14px',
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            background: 'rgba(248, 250, 252, 0.75)',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '6px 14px', fontSize: cfg.fontSize, minWidth: 0 }}>
            <div><strong>Student Name:</strong> {data.student_name}</div>
            <div><strong>Roll / HT No:</strong> <span className="mono">{data.hall_ticket_no || data.roll_no}</span></div>
            <div><strong>Father&apos;s Name:</strong> {data.father_name || '—'}</div>
            <div><strong>Mother&apos;s Name:</strong> {data.mother_name || '—'}</div>
            <div><strong>Course / Dept:</strong> {data.department}{data.specialization && data.specialization !== '—' ? ` (${data.specialization})` : ''}</div>
            <div><strong>Year &amp; Sem / Sec:</strong> {derivedYS.yearAndSem}{data.section_code && data.section_code !== '—' ? ` · Sec ${data.section_code}` : ''}</div>
            <div><strong>Exam Time:</strong> {data.exam_time || '10.00 AM to 12.30 PM'}</div>
            <div><strong>Exam Center:</strong> Self Center (Home Campus)</div>
          </div>
          <div
            style={{
              width: 112,
              height: 132,
              border: `1.5px solid ${accent}`,
              borderRadius: 4,
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
              background: '#ffffff',
              textAlign: 'center',
              fontSize: 10,
              color: '#64748b',
            }}
          >
            <DrivePhotoImg
              url={data.photo_drive_url}
              alt={data.student_name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              fallback={<div style={{ padding: 6 }}>Student Uniform Photo</div>}
            />
          </div>
        </div>
      );
    }

    if (key === 'regular_subjects') {
      const hasRegular = Array.isArray(data.regular_subjects) && data.regular_subjects.length > 0;
      const hasSupp = Array.isArray(data.supplementary_subjects) && data.supplementary_subjects.length > 0;
      if (!hasRegular) {
        if (hasSupp && data.exam_type === 'supplementary') return null;
        return (
          <div
            key={key}
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              border: '1px dashed #d97706',
              background: '#fffbeb',
              color: '#92400e',
              borderRadius: 4,
              fontSize: cfg.fontSize - 0.5,
              textAlign: 'center',
              fontWeight: 600,
            }}
          >
            No subjects are currently registered on this Hall Ticket. Please contact the Examination Cell or click &ldquo;Sync Subjects &amp; Dates&rdquo; in the Exam Controller Portal.
          </div>
        );
      }
      return (
        <div key={key} style={{ marginBottom: 12 }}>
          {!isOfficial && (
            <div style={{ fontSize: 12, fontWeight: 700, color: accent, textTransform: 'uppercase', marginBottom: 5 }}>
              Courses Registered (Current Subjects)
            </div>
          )}
          <table className="hall-ticket-subjects-table" style={{ width: '100%', maxWidth: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: subjectFontSize }}>
            <colgroup>
              <col style={{ width: '42%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '20%' }} />
            </colgroup>
            <thead>
              <tr style={{ background: isOfficial ? '#d1d5db' : '#f1f5f9' }}>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Courses Registered</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Course Code</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Day and Date</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Signature of the Invigilator</th>
              </tr>
            </thead>
            <tbody>
              {data.regular_subjects.map((sub, i) => {
                const fd = formatDayAndDate(sub.exam_date);
                return (
                  <tr key={`${sub.code}-${i}`} style={{ background: 'rgba(255,255,255,0.82)' }}>
                    <td style={{ border: cellBorder, padding: subjectCellPad, fontWeight: 500, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{sub.name}</td>
                    <td style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', fontFamily: 'monospace', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{sub.code}</td>
                    <td style={{ border: cellBorder, padding: subjectCellPad, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {fd.day ? (
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                          <span>{fd.day}</span>
                          <span style={{ fontFamily: 'monospace' }}>{fd.date}</span>
                        </div>
                      ) : (
                        <span style={{ fontFamily: 'monospace' }}>{fd.date}</span>
                      )}
                    </td>
                    <td style={{ border: cellBorder, padding: subjectCellPad }} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (key === 'supplementary_subjects') {
      if (!data.supplementary_subjects || data.supplementary_subjects.length === 0) return null;
      return (
        <div key={key} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', marginBottom: 4 }}>
            Supplementary / Backlog Courses Registered
          </div>
          <table className="hall-ticket-subjects-table" style={{ width: '100%', maxWidth: '100%', minWidth: 0, tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: subjectFontSize }}>
            <colgroup>
              <col style={{ width: '42%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '20%' }} />
            </colgroup>
            <thead>
              <tr style={{ background: '#fee2e2' }}>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Supplementary Course</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Course Code</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Day and Date</th>
                <th style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>Signature of the Invigilator</th>
              </tr>
            </thead>
            <tbody>
              {data.supplementary_subjects.map((sub, i) => {
                const fd = formatDayAndDate(sub.exam_date);
                return (
                  <tr key={`supp-${sub.code}-${i}`} style={{ background: 'rgba(255,255,255,0.85)' }}>
                    <td style={{ border: cellBorder, padding: subjectCellPad, fontWeight: 500, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{sub.name}</td>
                    <td style={{ border: cellBorder, padding: subjectCellPad, textAlign: 'center', fontFamily: 'monospace', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{sub.code}</td>
                    <td style={{ border: cellBorder, padding: subjectCellPad, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {fd.day ? (
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                          <span>{fd.day}</span>
                          <span style={{ fontFamily: 'monospace' }}>{fd.date}</span>
                        </div>
                      ) : (
                        <span style={{ fontFamily: 'monospace' }}>{fd.date}</span>
                      )}
                    </td>
                    <td style={{ border: cellBorder, padding: subjectCellPad }} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (key === 'signatures') {
      return (
        <div
          key={key}
          className="hall-ticket-signatures"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 20,
            marginTop: 10,
            marginBottom: 12,
            padding: '0 10px',
            fontSize: 11.2,
          }}
        >
          <div style={{ textAlign: 'center', minWidth: 165 }}>
            <div style={{ height: 42 }} />
            <div style={{ fontWeight: 600 }}>Signature of the Student</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: 210, position: 'relative' }}>
            <div style={{ height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {branding.principal_sign_data && (
                <img
                  src={branding.principal_sign_data}
                  alt="Principal Signature"
                  style={{ maxHeight: 46, maxWidth: 120, objectFit: 'contain', mixBlendMode: 'multiply' }}
                />
              )}
              {branding.college_stamp_data && (
                <img
                  src={branding.college_stamp_data}
                  alt="College Stamp"
                  style={{ maxHeight: 48, maxWidth: 85, objectFit: 'contain', mixBlendMode: 'multiply' }}
                />
              )}
            </div>
            <div style={{ fontWeight: 600 }}>Signature of the Principal with Seal</div>
            <div style={{ fontWeight: 700, color: accent, fontSize: 11 }}>PRINCIPAL</div>
          </div>
        </div>
      );
    }

    if (key === 'instructions') {
      return (
        <div key={key} style={{ marginBottom: 10, padding: isOfficial ? '2px 4px' : '9px 12px', border: isOfficial ? 'none' : '1px solid #cbd5e1', borderRadius: 6 }}>
          <div style={{ fontSize: 11.2, fontWeight: 700, textAlign: 'center', marginBottom: 5, color: '#0f172a' }}>
            Instructions for the Candidates of {branding.college_name || 'the College'}
          </div>
          <div style={{ fontSize: 10.6, lineHeight: 1.48, color: '#0f172a' }}>
            {instructionsList.map((line, i) => (
              <div key={i} style={{ marginBottom: 2 }}>{line}</div>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'coe_footer') {
      return (
        <div key={key} className="hall-ticket-coe-footer" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6, paddingRight: 10 }}>
          <div style={{ textAlign: 'center', minWidth: 190, fontSize: 11 }}>
            <div style={{ height: 34, display: 'grid', placeItems: 'center' }}>
              {branding.coe_sign_data && (
                <img
                  src={branding.coe_sign_data}
                  alt="Controller of Examinations Signature"
                  style={{ maxHeight: 34, maxWidth: 120, objectFit: 'contain', mixBlendMode: 'multiply' }}
                />
              )}
            </div>
            <div style={{ fontWeight: 700, color: '#0f172a' }}>Controller of Examinations</div>
            <div style={{ fontWeight: 600, color: accent, fontSize: 10.5 }}>{branding.college_name || 'College ERP'}</div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      className="hall-ticket-a4"
      style={{
        position: 'relative',
        background: '#ffffff',
        color: '#0f172a',
        border: borderCss,
        borderRadius: isOfficial ? 0 : 6,
        padding: isOfficial ? '16px 20px' : '20px 24px',
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: 794,
        margin: '0 auto',
        overflow: 'hidden',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.12)',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* Faint Centered College Logo Watermark */}
      {cfg.showWatermark && branding.college_logo_data && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        >
          <img
            src={branding.college_logo_data}
            alt=""
            style={{ width: 320, maxWidth: '65%', opacity: cfg.watermarkOpacity ?? 0.07, objectFit: 'contain' }}
          />
        </div>
      )}

      <div style={{ position: 'relative', zIndex: 1 }}>
        {cfg.sections.filter((s) => s.enabled).length === 0 ? (
          <div style={{ minHeight: 420, display: 'grid', placeItems: 'center', border: '2px dashed #cbd5e1', borderRadius: 8, color: '#64748b', textAlign: 'center', padding: 24 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Blank Hall Ticket Page</div>
              <div style={{ fontSize: 13 }}>Select elements from the Requirements sidebar on the left to add them onto this A4 sheet, then reorder them in any layout you want.</div>
            </div>
          </div>
        ) : (
          cfg.sections.filter((s) => s.enabled).map((s) => renderSection(s.key))
        )}
      </div>
    </div>
  );
};
