import React, { useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isDemoProfile, supabase } from '../../lib/supabase';

type AuditRow = {
  id: string;
  action: string;
  table_name: string | null;
  record_id: string | null;
  actor_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  reason: string | null;
  created_at: string;
  changed_by_snapshot: Record<string, any> | null;
  details: Record<string, any> | null;
};

type TimetableHistoryRow = {
  id: string;
  slot_id: string | null;
  teaching_assignment_id: string;
  action: string;
  actor_id: string | null;
  actor_snapshot: Record<string, any> | null;
  old_data: Record<string, any> | null;
  new_data: Record<string, any> | null;
  created_at: string;
};

const formatTime = (value: string) => new Date(value).toLocaleString();
const pretty = (value: unknown) => value == null ? '—' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);

export const ActivityHistoryPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [tab, setTab] = useState<'activity' | 'timetable'>('activity');
  const [query, setQuery] = useState('');
  const [activityRows, setActivityRows] = useState<AuditRow[]>([]);
  const [timetableRows, setTimetableRows] = useState<TimetableHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [timetableError, setTimetableError] = useState('');

  const load = async () => {
    if (demo) return;
    setLoading(true);
    setActivityError('');
    setTimetableError('');
    const [activity, timetable] = await Promise.all([
      supabase
        .from('audit_logs')
        .select('id, action, table_name, record_id, actor_id, entity_type, entity_id, reason, created_at, changed_by_snapshot, details')
        .order('created_at', { ascending: false })
        .limit(250),
      supabase
        .from('weekly_schedule_slot_history')
        .select('id, slot_id, teaching_assignment_id, action, actor_id, actor_snapshot, old_data, new_data, created_at')
        .order('created_at', { ascending: false })
        .limit(250),
    ]);
    if (activity.error) setActivityError(activity.error.message);
    else setActivityRows((activity.data || []) as AuditRow[]);
    if (timetable.error) {
      setTimetableError(/does not exist|schema cache/i.test(timetable.error.message)
        ? 'Timetable history becomes available after the reviewed database script is applied.'
        : timetable.error.message);
    } else {
      setTimetableRows((timetable.data || []) as TimetableHistoryRow[]);
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [demo]);

  const filteredActivity = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return activityRows;
    return activityRows.filter((row) => [
      row.action, row.table_name, row.record_id, row.actor_id, row.entity_type,
      row.entity_id, row.reason, row.changed_by_snapshot, row.details,
    ].some((value) => String(value ?? '').toLowerCase().includes(needle)));
  }, [activityRows, query]);

  const filteredTimetable = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return timetableRows;
    return timetableRows.filter((row) => [
      row.action, row.slot_id, row.teaching_assignment_id, row.actor_id,
      row.actor_snapshot, row.old_data, row.new_data,
    ].some((value) => String(value ?? '').toLowerCase().includes(needle)));
  }, [timetableRows, query]);

  const actorName = (snapshot: Record<string, any> | null, fallback: string | null) =>
    snapshot?.full_name || snapshot?.name || fallback || 'System';

  return (
    <div className="erp-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity &amp; Timetable History</h1>
          <p className="page-sub">A searchable record of academic and administrative changes. HOD visibility follows the existing audit-log policy; timetable history is filtered by the teaching assignment&apos;s department.</p>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {demo && <div className="erp-alert">History is available only with a connected college account.</div>}
      <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <button type="button" className={`btn ${tab === 'activity' ? 'btn-primary' : ''}`} onClick={() => setTab('activity')}><History size={14} /> Academic &amp; Admin Activity</button>
        <button type="button" className={`btn ${tab === 'timetable' ? 'btn-primary' : ''}`} onClick={() => setTab('timetable')}>Timetable Changes</button>
        <div style={{ flex: 1, minWidth: 220, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={15} color="var(--text-muted)" />
          <input aria-label="Search history" placeholder="Search action, record, actor or details…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>

      {tab === 'activity' ? (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {activityError && <div className="erp-alert erp-alert-error" role="alert">{activityError}</div>}
          <div className="erp-table-wrap"><table className="erp-table">
            <thead><tr><th>Date &amp; Time</th><th>Action</th><th>Entity</th><th>Actor</th><th>Reason / Details</th></tr></thead>
            <tbody>
              {filteredActivity.length === 0 ? (
                <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>{loading ? 'Loading activity…' : 'No matching activity records.'}</td></tr>
              ) : filteredActivity.map((row) => (
                <tr key={row.id}>
                  <td className="mono">{formatTime(row.created_at)}</td>
                  <td><strong>{row.action}</strong></td>
                  <td>{row.entity_type || row.table_name || '—'}{row.entity_id || row.record_id ? <small style={{ display: 'block', color: 'var(--text-muted)' }}>{row.entity_id || row.record_id}</small> : null}</td>
                  <td>{actorName(row.changed_by_snapshot, row.actor_id)}</td>
                  <td style={{ minWidth: 220 }}>
                    {row.reason && <div>{row.reason}</div>}
                    {row.details && <details><summary>View details</summary><pre style={{ whiteSpace: 'pre-wrap', maxWidth: 460, fontSize: 11 }}>{pretty(row.details)}</pre></details>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {timetableError && <div className="badge badge-warn" role="status" style={{ display: 'block', margin: 12, padding: '8px 12px' }}>{timetableError}</div>}
          <div className="erp-table-wrap"><table className="erp-table">
            <thead><tr><th>Date &amp; Time</th><th>Change</th><th>Teaching Assignment</th><th>Actor</th><th>Before</th><th>After</th></tr></thead>
            <tbody>
              {filteredTimetable.length === 0 ? (
                <tr><td colSpan={6} style={{ color: 'var(--text-muted)' }}>{loading ? 'Loading timetable history…' : 'No matching timetable changes.'}</td></tr>
              ) : filteredTimetable.map((row) => (
                <tr key={row.id}>
                  <td className="mono">{formatTime(row.created_at)}</td>
                  <td><strong>{row.action}</strong></td>
                  <td><small>{row.teaching_assignment_id}</small></td>
                  <td>{actorName(row.actor_snapshot, row.actor_id)}</td>
                  <td><details><summary>View</summary><pre style={{ whiteSpace: 'pre-wrap', maxWidth: 300, fontSize: 11 }}>{pretty(row.old_data)}</pre></details></td>
                  <td><details><summary>View</summary><pre style={{ whiteSpace: 'pre-wrap', maxWidth: 300, fontSize: 11 }}>{pretty(row.new_data)}</pre></details></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 10 }}>Displayed history is limited to the latest 250 accessible records per tab. Timetable history starts when the history trigger is installed; earlier timetable changes cannot be reconstructed by this feature. This screen does not allow editing or deleting audit history.</div>
    </div>
  );
};
