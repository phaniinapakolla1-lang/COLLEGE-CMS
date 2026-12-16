import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, ChevronDown, ChevronRight, ExternalLink, HelpCircle, Search, X } from 'lucide-react';
import {
  FAQ_ITEMS,
  FaqCategory,
  filterFaqs,
  getAllowedFaqCategoriesForRole,
  getDefaultFaqModuleForRole,
  loadBookmarkedFaqIds,
  toggleBookmarkedFaqId,
} from '../lib/faqData';

const MODULE_TABS: Array<{ id: FaqCategory; label: string }> = [
  { id: 'all', label: 'All FAQs' },
  { id: 'student', label: 'Student' },
  { id: 'faculty', label: 'Faculty' },
  { id: 'hod', label: 'HOD' },
  { id: 'admin', label: 'Admin & Onboarding' },
  { id: 'exam_controller', label: 'Exam Controller' },
  { id: 'troubleshooting', label: 'Crashes & Errors' },
];

export const FaqModal: React.FC<{ open: boolean; onClose: () => void; role?: string }> = ({
  open,
  onClose,
  role,
}) => {
  const [moduleFilter, setModuleFilter] = useState<FaqCategory>(() => getDefaultFaqModuleForRole(role));
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadBookmarkedFaqIds());

  useEffect(() => {
    if (open) {
      setModuleFilter(getDefaultFaqModuleForRole(role));
    }
  }, [open, role]);

  const allowedCategories = useMemo(() => getAllowedFaqCategoriesForRole(role), [role]);
  const visibleTabs = useMemo(
    () => MODULE_TABS.filter((t) => allowedCategories.includes(t.id)),
    [allowedCategories]
  );
  const roleScopedItems = useMemo(
    () => FAQ_ITEMS.filter((item) => allowedCategories.includes('all') || allowedCategories.includes(item.module)),
    [allowedCategories]
  );

  const moduleCounts = useMemo(() => {
    const counts: Record<string, number> = { all: roleScopedItems.length };
    for (const item of roleScopedItems) {
      counts[item.module] = (counts[item.module] || 0) + 1;
    }
    return counts;
  }, [roleScopedItems]);

  const visibleFaqs = useMemo(() => {
    const effectiveFilter = allowedCategories.includes(moduleFilter) ? moduleFilter : getDefaultFaqModuleForRole(role);
    const filtered = filterFaqs(roleScopedItems, effectiveFilter, query);
    return [...filtered].sort((a, b) => Number(bookmarks.includes(b.id)) - Number(bookmarks.includes(a.id)));
  }, [allowedCategories, roleScopedItems, moduleFilter, query, bookmarks, role]);

  const allExpanded = visibleFaqs.length > 0 && visibleFaqs.every((f) => Boolean(expandedIds[f.id]));

  const toggleOne = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      visibleFaqs.forEach((f) => {
        next[f.id] = true;
      });
      setExpandedIds(next);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Help and Module FAQs"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(5px)',
        zIndex: 10030,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 780,
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
          boxShadow: '0 24px 54px rgba(15, 23, 42, 0.35)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={19} color="var(--primary)" /> Help &amp; Step-by-Step FAQs
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Stored locally on your device · Zero server load · Divided by module ({roleScopedItems.length} guides)
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: '5px 8px' }} onClick={onClose} aria-label="Close FAQs">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search FAQs (Google Drive, PDF, Viewer, Crash, Batch, Hall Ticket)..."
              style={{ paddingLeft: 30, width: '100%' }}
            />
          </div>
          {bookmarks.length > 0 && (
            <span className="badge badge-info" style={{ fontSize: 11.5 }}>
              {bookmarks.length} Bookmarked
            </span>
          )}
          {visibleFaqs.length > 1 && (
            <button type="button" className="btn" style={{ fontSize: 12, padding: '6px 10px' }} onClick={toggleAll}>
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={moduleFilter === t.id}
              className={`btn ${moduleFilter === t.id ? 'btn-primary' : ''}`}
              style={{ padding: '5px 10px', fontSize: 12 }}
              onClick={() => setModuleFilter(t.id)}
            >
              {t.label} ({moduleCounts[t.id] || 0})
            </button>
          ))}
        </div>

        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingRight: 4 }}>
          {visibleFaqs.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
              No FAQs matched "{query}". Try switching to "All FAQs" or clearing your search.
            </div>
          ) : (
            visibleFaqs.map((faq) => {
              const expanded = Boolean(expandedIds[faq.id]) || visibleFaqs.length === 1;
              const bookmarked = bookmarks.includes(faq.id);
              return (
                <div
                  key={faq.id}
                  style={{
                    border: expanded ? '1px solid var(--primary)' : '1px solid var(--border)',
                    borderRadius: 12,
                    background: 'var(--surface-alt)',
                    padding: '11px 14px',
                    transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                    boxShadow: expanded ? '0 8px 20px rgba(37, 99, 235, 0.08)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => toggleOne(faq.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        textAlign: 'left',
                        fontWeight: 700,
                        fontSize: 13.5,
                        padding: 0,
                        flex: 1,
                        flexWrap: 'wrap',
                      }}
                    >
                      {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <span className="badge badge-info" style={{ fontSize: 10.5, padding: '2px 7px' }}>
                        {faq.topic}
                      </span>
                      <span style={{ flex: '1 1 200px' }}>{faq.title}</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 7px' }}
                      onClick={() => setBookmarks(toggleBookmarkedFaqId(faq.id))}
                      title={bookmarked ? 'Remove local bookmark' : 'Bookmark this FAQ on this device'}
                      aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark FAQ'}
                    >
                      <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {expanded && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 13 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {faq.steps.map((st, idx) => (
                          <div key={idx} style={{ lineHeight: 1.5 }}>
                            {st}
                          </div>
                        ))}
                      </div>
                      {faq.tip && (
                        <div className="badge badge-info" style={{ marginTop: 10, display: 'block', whiteSpace: 'normal', lineHeight: 1.4, padding: '6px 10px' }}>
                          Tip: {faq.tip}
                        </div>
                      )}
                      {faq.links && faq.links.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                          {faq.links.map((lnk) => (
                            <a
                              key={lnk.url}
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn"
                              style={{ padding: '5px 10px', fontSize: 12, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                            >
                              <ExternalLink size={12} /> {lnk.label}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
