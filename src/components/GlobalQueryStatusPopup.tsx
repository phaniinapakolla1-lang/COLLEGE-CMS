import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

export interface QueryStatusEventDetail {
  status: 'success' | 'error';
  message: string;
  detail?: string;
  target?: string;
}

export const QUERY_STATUS_EVENT = 'erp-query-status';
export const OPEN_REPORT_MODAL_EVENT = 'erp-open-report-modal';

export function emitQueryStatus(detail: QueryStatusEventDetail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<QueryStatusEventDetail>(QUERY_STATUS_EVENT, { detail }));
}

export const GlobalQueryStatusPopup: React.FC = () => {
  const [item, setItem] = useState<(QueryStatusEventDetail & { id: number }) | null>(null);

  useEffect(() => {
    const onStatus = (event: Event) => {
      const detail = (event as CustomEvent<QueryStatusEventDetail>).detail;
      // Successful writes are shown by their page; only actionable failures use this notice.
      if (detail?.status !== 'error' || !detail.message) return;
      setItem({ ...detail, id: Date.now() + Math.random() });
    };
    window.addEventListener(QUERY_STATUS_EVENT, onStatus);
    return () => window.removeEventListener(QUERY_STATUS_EVENT, onStatus);
  }, []);

  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(() => setItem(null), 7000);
    return () => window.clearTimeout(timer);
  }, [item]);

  if (!item) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="global-query-status-popup"
      style={{
        position: 'fixed',
        right: 18,
        bottom: 88,
        zIndex: 10050,
        width: 'min(390px, calc(100vw - 36px))',
        padding: '11px 13px',
        borderRadius: 11,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 9,
        background: 'var(--surface)',
        color: 'var(--text)',
        boxShadow: 'var(--shadow-md)',
        border: '1px solid var(--danger)',
        fontSize: 13,
      }}
    >
      <AlertCircle size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: 1 }} />
      <div style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
        <div style={{ fontWeight: 700 }}>{item.message}</div>
        {item.target && (
          <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
            Area: {item.target}
          </div>
        )}
        {item.detail && (
          <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 3, overflowWrap: 'anywhere' }}>
            {item.detail.slice(0, 260)}
          </div>
        )}
        <div style={{ color: 'var(--text-muted)', fontSize: 10.5, marginTop: 4 }}>
          This error will be sent automatically once support reporting is enabled.
        </div>
      </div>
      <button
        type="button"
        onClick={() => setItem(null)}
        aria-label="Dismiss error notice"
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: 2,
          display: 'inline-flex',
          flexShrink: 0,
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
};
