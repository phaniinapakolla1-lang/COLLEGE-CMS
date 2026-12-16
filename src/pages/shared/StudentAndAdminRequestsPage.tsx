import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Printer, Send, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSemester } from '../../contexts/SemesterContext';
import { fetchAllRows, isDemoProfile, supabase } from '../../lib/supabase';
import { getCanonicalHtn } from '../../lib/examPolicyUtils';
import { fetchCachedErpBranding } from '../../lib/dbCache';
import { CollegeBranding, DrivePhotoImg } from '../../components/HallTicketSheet';
import { ToastMessage, ToastPopup } from '../../components/ToastPopup';

interface StudentRequestRow {
  id: string;
  student_id: string;
  student_name: string;
  father_name: string;
  roll_no: string;
  department: string;
  class_label: string;
  photo_drive_url: string;
  request_type: 'medical_leave' | 'on_duty' | 'bonafide_certificate' | 'study_certificate';
  from_date: string | null;
  to_date: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  certificate_no: string | null;
  reviewer_remarks: string | null;
  reviewed_at: string | null;
  created_at: string;
}

const REQUEST_LABELS: Record<StudentRequestRow['request_type'], string> = {
  medical_leave: 'Medical Leave',
  on_duty: 'On-Duty (OD)',
  bonafide_certificate: 'Bonafide Certificate',
  study_certificate: 'Study Certificate',
};

export const StudentRequestsPage: React.FC = () => {
  const { profile } = useAuth();
  const { studentAcademicStatus } = useSemester();
  const isLeaveBlockedStatus = studentAcademicStatus === 'passed_out' || studentAcademicStatus === 'discontinued';
  const isDiscontinuedStatus = studentAcademicStatus === 'discontinued';
  const [odUsedMap, setOdUsedMap] = useState<Record<string, number>>({});
  const demo = isDemoProfile(profile);
  const isReviewer = profile?.role === 'admin' || profile?.role === 'hod';

  const [requests, setRequests] = useState<StudentRequestRow[]>([]);
  const [reqType, setReqType] = useState<StudentRequestRow['request_type']>('bonafide_certificate');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [printCert, setPrintCert] = useState<StudentRequestRow | null>(null);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [branding, setBranding] = useState<CollegeBranding>({
    college_name: 'College ERP',
    college_subtitle: '',
    college_address: '',
    college_website: '',
    college_logo_data: '',
    principal_sign_data: '',
    college_stamp_data: '',
    default_exam_instructions: '',
  });

  const loadData = async () => {
    if (demo || !profile) return;
    const [reqRes, bData, profRes, spRes, deptRes, enrRes] = await Promise.all([
      supabase.from('student_requests').select('*').order('created_at', { ascending: false }).limit(150),
      fetchCachedErpBranding(),
      fetchAllRows((from, to) => supabase.from('profiles').select('id, full_name, guardian_name, department_id, photo_drive_url').eq('role', 'student').range(from, to)),
      fetchAllRows((from, to) => supabase.from('student_profiles').select('user_id, roll_no, permanent_htn').range(from, to)),
      supabase.from('departments').select('id, name'),
      fetchAllRows((from, to) => supabase.from('enrollments').select('student_id, class_sections(name, section_code, semesters(label))').eq('is_active', true).range(from, to)),
    ]);
    if (bData) {
      setBranding((prev) => ({
        ...prev,
        college_name: bData.college_name || 'College ERP',
        college_subtitle: bData.college_subtitle || '',
        college_address: bData.college_address || '',
        college_website: bData.college_website || '',
        college_logo_data: bData.college_logo_data || '',
        principal_sign_data: bData.principal_sign_data || '',
        college_stamp_data: bData.college_stamp_data || '',
      }));
    }

    const profMap = Object.fromEntries((profRes.data || []).map((p: any) => [p.id, p]));
    const rollMap = Object.fromEntries((spRes.data || []).map((s: any) => [s.user_id, getCanonicalHtn(s) || '—']));
    const deptMap = Object.fromEntries((deptRes.data || []).map((d: any) => [d.id, d.name]));
    const enrMap: Record<string, string> = {};
    (enrRes.data || []).forEach((e: any) => {
      if (e.class_sections) {
        enrMap[e.student_id] = `${e.class_sections.name} · Sec ${e.class_sections.section_code}${e.class_sections.semesters?.label ? ` (${e.class_sections.semesters.label})` : ''}`;
      }
    });

    if (reqRes.data) {
      if (profile.role === 'hod' || profile.role === 'admin') {
        const pendingOdIds = Array.from(new Set((reqRes.data as any[]).filter((r) => r.request_type === 'on_duty' && r.status === 'pending').map((r) => r.student_id)));
        if (pendingOdIds.length > 0) {
          const odEntries = await Promise.all(pendingOdIds.map(async (sid) => {
            const { data: d } = await supabase.rpc('get_student_semester_od_days', { p_student_id: sid });
            const used = typeof d === 'object' && d !== null ? Number((d as any).approved_od_days ?? 0) : Number(d || 0);
            return [sid, Number.isFinite(used) ? used : 0] as [string, number];
          }));
          setOdUsedMap(Object.fromEntries(odEntries));
        }
      }
      setRequests(
        reqRes.data.map((r: any) => {
          const p = profMap[r.student_id] || {};
          return {
            id: r.id,
            student_id: r.student_id,
            student_name: p.full_name || 'Student',
            father_name: p.guardian_name || '—',
            roll_no: rollMap[r.student_id] || '—',
            department: deptMap[p.department_id] || 'Department',
            class_label: enrMap[r.student_id] || 'Enrolled Student',
            photo_drive_url: p.photo_drive_url || '',
            request_type: r.request_type,
            from_date: r.from_date,
            to_date: r.to_date,
            reason: r.reason,
            status: r.status,
            certificate_no: r.certificate_no,
            reviewer_remarks: r.reviewer_remarks,
            reviewed_at: r.reviewed_at,
            created_at: r.created_at,
          };
        })
      );
    }
  };

  useEffect(() => {
    loadData();
  }, [demo, profile?.id]);

  useEffect(() => {
    if (isLeaveBlockedStatus && !isDiscontinuedStatus && reqType !== 'study_certificate') {
      setReqType('study_certificate');
    }
  }, [isLeaveBlockedStatus, isDiscontinuedStatus, reqType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || demo || !profile) return;
    if (reqType === 'medical_leave' || reqType === 'on_duty') {
      if (!fromDate) {
        setToast({ type: 'error', text: 'From Date is required for Medical Leave and On-Duty (OD) requests.' });
        return;
      }
      if (toDate && toDate < fromDate) {
        setToast({ type: 'error', text: 'To Date cannot be earlier than From Date.' });
        return;
      }
    }
    setBusy(true);
    const { error } = await supabase.from('student_requests').insert({
      student_id: profile.id,
      request_type: reqType,
      from_date: fromDate || null,
      to_date: toDate || null,
      reason: reason.trim(),
    });
    setBusy(false);
    if (error) {
      setToast({ type: 'error', text: error.message });
    } else {
      setToast({ type: 'success', text: `${REQUEST_LABELS[reqType]} request submitted for HOD/Admin approval.` });
      setReason('');
      setFromDate('');
      setToDate('');
      await loadData();
    }
  };

  const handleDecision = async (req: StudentRequestRow, decision: 'approved' | 'rejected') => {
    const remarks = window.prompt(
      decision === 'approved' ? 'Optional approval remark:' : 'Enter reason for rejection:'
    );
    if (remarks === null) return;
    const { error } = await supabase.rpc('review_student_request', {
      p_request_id: req.id,
      p_decision: decision,
      p_remarks: remarks || null,
    });
    if (error) setToast({ type: 'error', text: error.message });
    else {
      setToast({ type: 'success', text: `Request ${decision}!` });
      await loadData();
    }
  };

  return (
    <div className="erp-content">
      <ToastPopup toast={toast} onClose={() => setToast(null)} />

      <div className="page-header no-print">
        <div>
          <h1 className="page-title">
            {isReviewer ? 'Student Leave, OD & Certificate Approvals' : 'Leave, On-Duty (OD) & Certificates'}
          </h1>
          <p className="page-sub">
            {isReviewer
              ? 'Approve or reject student Medical Leave, On-Duty (OD), and printable Bonafide / Study Certificate requests.'
              : 'Request Medical Leave, On-Duty (OD), or official printable Bonafide and Study Certificates.'}
          </p>
        </div>
      </div>

      {/* Printable Official A4 Bonafide / Study Certificate */}
      {printCert && (
        <div style={{ marginBottom: 22 }}>
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong>Official A4 Certificate Preview — {printCert.certificate_no}</strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print Official A4</button>
              <button className="btn" onClick={() => setPrintCert(null)}>Close Preview</button>
            </div>
          </div>

          <div
            className="hall-ticket-a4"
            style={{
              position: 'relative',
              background: '#ffffff',
              color: '#0f172a',
              border: '3px double #1e293b',
              padding: '28px 34px',
              maxWidth: 794,
              margin: '0 auto',
              overflow: 'hidden',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
            }}
          >
            {branding.college_logo_data && (
              <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', zIndex: 0 }}>
                <img src={branding.college_logo_data} alt="" style={{ width: 320, opacity: 0.06, objectFit: 'contain' }} />
              </div>
            )}
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ textAlign: 'center', borderBottom: '2px solid #1e293b', paddingBottom: 12, marginBottom: 20 }}>
                {branding.college_logo_data && (
                  <img src={branding.college_logo_data} alt="Logo" style={{ maxHeight: 68, objectFit: 'contain', marginBottom: 6 }} />
                )}
                <div style={{ fontSize: 20, fontWeight: 800, textTransform: 'uppercase' }}>{branding.college_name}</div>
                {branding.college_subtitle && <div style={{ fontSize: 13, fontWeight: 700 }}>{branding.college_subtitle}</div>}
                {branding.college_address && <div style={{ fontSize: 11.5, color: '#334155' }}>{branding.college_address}</div>}
                {branding.college_website && <div style={{ fontSize: 11.5, textDecoration: 'underline' }}>{branding.college_website}</div>}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 22 }}>
                <div><strong>Ref No:</strong> <span className="mono">{printCert.certificate_no || 'APPROVED'}</span></div>
                <div><strong>Date:</strong> <span className="mono">{new Date(printCert.reviewed_at || printCert.created_at).toLocaleDateString('en-IN')}</span></div>
              </div>

              <div style={{ textAlign: 'center', fontSize: 17, fontWeight: 800, textDecoration: 'underline', letterSpacing: '0.06em', marginBottom: 22 }}>
                {printCert.request_type === 'study_certificate' ? 'STUDY CERTIFICATE' : 'BONAFIDE CERTIFICATE'}
              </div>

              <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', marginBottom: 26 }}>
                <p style={{ flex: 1, fontSize: 14, lineHeight: 1.9, textAlign: 'justify', margin: 0 }}>
                  This is to certify that <strong>{printCert.student_name}</strong>, S/o / D/o <strong>{printCert.father_name}</strong>,
                  bearing Hall Ticket Number <strong className="mono">{printCert.roll_no}</strong>, is a bonafide student of this institution,
                  currently pursuing <strong>{printCert.department}</strong> ({printCert.class_label}).
                  <br /><br />
                  This certificate is issued on the student&apos;s request for the purpose of: <strong>{printCert.reason}</strong>.
                </p>
                {printCert.photo_drive_url && (
                  <div style={{ width: 100, height: 120, border: '1px solid #475569', flexShrink: 0, overflow: 'hidden', background: '#fff' }}>
                    <DrivePhotoImg url={printCert.photo_drive_url} alt={printCert.student_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 48 }}>
                <div style={{ textAlign: 'center', minWidth: 210 }}>
                  <div style={{ height: 54, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    {branding.principal_sign_data && (
                      <img src={branding.principal_sign_data} alt="Principal" style={{ maxHeight: 50, maxWidth: 120, objectFit: 'contain', mixBlendMode: 'multiply' }} />
                    )}
                    {branding.college_stamp_data && (
                      <img src={branding.college_stamp_data} alt="Stamp" style={{ maxHeight: 52, maxWidth: 85, objectFit: 'contain', mixBlendMode: 'multiply' }} />
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>PRINCIPAL</div>
                  <div style={{ fontSize: 11.5, color: '#334155' }}>{branding.college_name}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {!printCert && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {profile?.role === 'student' && isDiscontinuedStatus && (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              <strong>Requests Disabled (Discontinued / TC Issued):</strong> Leave, On-Duty, Bonafide, and Study Certificate requests are disabled for discontinued accounts. Please contact the College Admin office for Transfer Certificate or historical records.
            </div>
          )}
          {profile?.role === 'student' && !isDiscontinuedStatus && (
            <form onSubmit={handleSubmit} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Request Type *</label>
                <select value={reqType} onChange={(e) => setReqType(e.target.value as any)}>
                  {!isLeaveBlockedStatus && <option value="bonafide_certificate">Bonafide Certificate (Printable A4)</option>}
                  {!isDiscontinuedStatus && <option value="study_certificate">Study Certificate (Printable A4)</option>}
                  {!isLeaveBlockedStatus && <option value="medical_leave">Medical Leave</option>}
                  {!isLeaveBlockedStatus && <option value="on_duty">On-Duty (OD — Seminar / Hackathon / Event)</option>}
                </select>
              </div>
              {(reqType === 'medical_leave' || reqType === 'on_duty') && (
                <>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>From Date</label>
                    <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required />
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>To Date</label>
                    <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} required />
                  </div>
                </>
              )}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Purpose / Reason *</label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Scholarship application / Bank education loan / Medical rest / Inter-college hackathon..."
                  required
                />
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <Send size={14} /> {busy ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          )}

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={16} /> Requests ({requests.filter((r) => {
                  const q = filterSearch.trim().toLowerCase();
                  const dateRef = (r.from_date || r.created_at || '').slice(0, 10);
                  return (
                    (filterStatus === 'all' || r.status === filterStatus) &&
                    (!filterFrom || dateRef >= filterFrom) &&
                    (!filterTo || dateRef <= filterTo) &&
                    (!q || (r.student_name || '').toLowerCase().includes(q) || (r.roll_no || '').toLowerCase().includes(q) || r.reason.toLowerCase().includes(q))
                  );
                }).length})
              </div>
              {isReviewer && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    placeholder="Search HTN, name, reason…"
                    style={{ width: 195, padding: '5px 9px', fontSize: 12.5 }}
                  />
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as any)} style={{ width: 'auto', padding: '5px 8px', fontSize: 12.5 }}>
                    <option value="all">All Status</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <input type="date" aria-label="Filter from date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }} />
                  <input type="date" aria-label="Filter to date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }} />
                  {(filterSearch || filterStatus !== 'all' || filterFrom || filterTo) && (
                    <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => { setFilterSearch(''); setFilterStatus('all'); setFilterFrom(''); setFilterTo(''); }}>
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    {isReviewer && <th>Student</th>}
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Purpose / Reason</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const visibleReqs = requests.filter((r) => {
                      const q = filterSearch.trim().toLowerCase();
                      const dateRef = (r.from_date || r.created_at || '').slice(0, 10);
                      return (
                        (filterStatus === 'all' || r.status === filterStatus) &&
                        (!filterFrom || dateRef >= filterFrom) &&
                        (!filterTo || dateRef <= filterTo) &&
                        (!q || (r.student_name || '').toLowerCase().includes(q) || (r.roll_no || '').toLowerCase().includes(q) || r.reason.toLowerCase().includes(q))
                      );
                    });
                    if (visibleReqs.length === 0) {
                      return <tr><td colSpan={isReviewer ? 6 : 5} style={{ color: 'var(--text-muted)' }}>No matching leave, OD, or certificate requests found.</td></tr>;
                    }
                    return visibleReqs.map((r) => {
                      const isCert = r.request_type === 'bonafide_certificate' || r.request_type === 'study_certificate';
                      return (
                        <tr key={r.id}>
                          {isReviewer && (
                            <td>
                              <div style={{ fontWeight: 600 }}>{r.student_name}</div>
                              <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.roll_no} · {r.department}</div>
                            </td>
                          )}
                          <td>
                            <strong>{REQUEST_LABELS[r.request_type]}</strong>
                            {r.request_type === 'on_duty' && r.status === 'pending' && odUsedMap[r.student_id] !== undefined && (
                              <div className="mono" style={{ fontSize: 11, color: odUsedMap[r.student_id] >= 20 ? 'var(--danger)' : 'var(--warn)' }}>
                                OU OD Used: {odUsedMap[r.student_id]} / 20 days
                              </div>
                            )}
                            {r.certificate_no && <div className="mono" style={{ fontSize: 11, color: 'var(--primary)' }}>{r.certificate_no}</div>}
                          </td>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {r.from_date ? `${r.from_date}${r.to_date ? ` → ${r.to_date}` : ''}` : '—'}
                          </td>
                          <td>
                            <div>{r.reason}</div>
                            {r.reviewer_remarks && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Remark: {r.reviewer_remarks}</div>}
                          </td>
                          <td>
                            <span className={`badge ${r.status === 'approved' ? 'badge-success' : r.status === 'rejected' ? 'badge-danger' : 'badge-warn'}`}>
                              {r.status.toUpperCase()}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {isReviewer && r.status === 'pending' && (
                                <>
                                  <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => handleDecision(r, 'approved')}>
                                    <CheckCircle2 size={13} /> Approve
                                  </button>
                                  <button type="button" className="btn btn-danger" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => handleDecision(r, 'rejected')}>
                                    <XCircle size={13} /> Reject
                                  </button>
                                </>
                              )}
                              {r.status === 'approved' && isCert && (
                                <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setPrintCert(r)}>
                                  <Printer size={13} /> Print A4
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
