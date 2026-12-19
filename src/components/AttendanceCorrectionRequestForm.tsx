import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

type AttendanceMark = 'present' | 'absent' | 'late';

interface AttendanceCorrectionRequestFormProps {
  sessionId: string;
  studentId: string;
  currentStatus?: string | null;
  compact?: boolean;
}

export const AttendanceCorrectionRequestForm: React.FC<AttendanceCorrectionRequestFormProps> = ({
  sessionId,
  studentId,
  currentStatus,
  compact = false,
}) => {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [requestedStatus, setRequestedStatus] = useState<AttendanceMark | ''>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');

    if (!profile?.id || profile.id.startsWith('demo-')) {
      setMessage('Sign in with a college account to submit a request.');
      return;
    }
    if (!requestedStatus || requestedStatus === currentStatus) {
      setMessage('Select a different attendance status.');
      return;
    }
    if (reason.trim().length < 8) {
      setMessage('Please explain the correction (at least 8 characters).');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.from('attendance_correction_requests').insert({
        session_id: sessionId,
        student_id: studentId,
        requested_by: profile.id,
        requested_status: requestedStatus,
        reason: reason.trim(),
        status: 'pending',
      });
      if (error) throw error;
      setMessage('Request submitted. Your HOD/Admin will review it.');
      setReason('');
      setRequestedStatus('');
      setOpen(false);
    } catch (error: any) {
      const duplicate = /duplicate|unique/i.test(error?.message || '');
      setMessage(duplicate
        ? 'A correction request is already pending for this session.'
        : error?.message || 'Could not submit the correction request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="attendance-correction-request" style={{ minWidth: compact ? 150 : 220 }}>
      <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setOpen((value) => !value)}>
        {open ? 'Cancel request' : 'Request correction'}
      </button>
      {open && (
        <form onSubmit={submit} style={{ display: 'grid', gap: 7, marginTop: 8, minWidth: compact ? 190 : 250 }}>
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Correct attendance status
            <select required value={requestedStatus} onChange={(event) => setRequestedStatus(event.target.value as AttendanceMark | '')}>
              <option value="">Select status</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
            </select>
          </label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Reason
            <textarea required rows={2} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this mark should be corrected." />
          </label>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            On Duty status must be requested through the college OD process.
            {currentStatus ? ` Current mark: ${currentStatus.toUpperCase()}.` : ' No attendance mark is currently recorded.'}
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy || !requestedStatus || requestedStatus === currentStatus}>
            {busy ? 'Submitting…' : 'Submit for review'}
          </button>
        </form>
      )}
      {message && <div role="status" style={{ marginTop: 6, fontSize: 11.5, color: message.startsWith('Request submitted') ? 'var(--success)' : 'var(--text-muted)' }}>{message}</div>}
    </div>
  );
};
