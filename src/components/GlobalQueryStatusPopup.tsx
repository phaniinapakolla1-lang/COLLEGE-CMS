import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Flag, X } from 'lucide-react';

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
    const onStatus = (e: Event) => {
      const detail = (e as CustomEvent<QueryStatusEventDetail>).detail;
      if (!detail?.message) return;
      setItem({ ...detail, id: Date.now() + Math.random() });
    };
    window.addEventListener(QUERY_STATUS_EVENT, onStatus);
    return () => window.removeEventListener(QUERY_STATUS_EVENT, onStatus);
  }, []);

  useEffect(() => {
    if (!item) return;
    const ms = item.status === 'success' ? 4500 : 9000;
    const timer = window.setTimeout(() => setItem(null), ms);
    return () => window.clearTimeout(timer);
  }, [item]);

  if (!item) return null;

  const isSuccess = item.status === 'success';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="global-query-status-popup"
      style={{
        position: 'fixed',
        top: 18,
        right: 20,
        zIndex: 10050,
        maxWidth: 420,
        minWidth: 280,
        padding: '13px 16px',
        borderRadius: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        background: isSuccess
          ? 'linear-gradient(135deg, #15803d 0%, #16a34a 100%)'
          : 'linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)',
        color: '#ffffff',
        boxShadow: '0 16px 36px rgba(15, 23, 42, 0.34)',
        border: isSuccess ? '1px solid rgba(187, 247, 208, 0.35)' : '1px solid rgba(254, 202, 202, 0.4)',
        fontSize: 13.5,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        {isSuccess ? (
          <CheckCircle2 size={19} style={{ flexShrink: 0, marginTop: 1 }} />
        ) : (
          <AlertCircle size={19} style={{ flexShrink: 0, marginTop: 1 }} />
        )}
        <div style={{ flex: 1, lineHeight: 1.4 }}>
          <div style={{ fontWeight: 700 }}>{item.message}</div>
          {!isSuccess && item.detail && (
            <div style={{ fontSize: 12, opacity: 0.92, marginTop: 3, wordBreak: 'break-word' }}>
              {item.detail}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setItem(null)}
          aria-label="Close query status popup"
          style={{
            background: 'none',
            border: 'none',
            color: '#ffffff',
            cursor: 'pointer',
            padding: 2,
            display: 'inline-flex',
            flexShrink: 0,
          }}
        >
          <X size={16} />
        </button>
      </div>

      {!isSuccess && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent(OPEN_REPORT_MODAL_EVENT, {
                  detail: {
                    category: 'bug',
                    subject: `Query Failed${item.target ? `: ${item.target}` : ''}`,
                    description: `Query failed on ${typeof window !== 'undefined' ? window.location.pathname : '/'}\nTarget: ${item.target || 'Database query'}\nError: ${item.detail || item.message}`,
                  },
                })
              );
              setItem(null);
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              color: '#ffffff',
              borderRadius: 8,
              padding: '5px 11px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Flag size={13} /> Report to Admin
          </button>
        </div>
      )}
    </div>
  );
};
