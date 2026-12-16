import React, { useEffect, useRef, useState } from 'react';
import { MousePointerClick } from 'lucide-react';
import {
  BEGINNER_MODE_EVENT,
  isMouseOnlyDevice,
  loadHoverGuideEnabled,
  resolveElementExplanation,
} from '../lib/beginnerMode';

interface HoverTipState {
  title: string;
  description: string;
  kind: 'Tab' | 'Navigation' | 'Button' | 'Control';
  x: number;
  y: number;
}

export const BeginnerModeOverlay: React.FC<{ role?: string }> = () => {
  const [hoverGuideEnabled, setHoverGuideEnabled] = useState<boolean>(() => loadHoverGuideEnabled());
  const [hoverTip, setHoverTip] = useState<HoverTipState | null>(null);
  const lastTouchRef = useRef<number>(0);
  const activeTargetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onModeChange = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail?.hoverGuide === 'boolean') {
        setHoverGuideEnabled(detail.hoverGuide);
        if (!detail.hoverGuide) setHoverTip(null);
      } else {
        setHoverGuideEnabled(loadHoverGuideEnabled());
      }
    };
    window.addEventListener(BEGINNER_MODE_EVENT, onModeChange);
    return () => {
      window.removeEventListener(BEGINNER_MODE_EVENT, onModeChange);
    };
  }, []);

  // Pure mouse-only hover listener (never triggers on touch events)
  useEffect(() => {
    if (!hoverGuideEnabled) {
      setHoverTip(null);
      return;
    }

    const onTouchStart = () => {
      lastTouchRef.current = Date.now();
      setHoverTip(null);
    };

    const onMouseOver = (e: MouseEvent) => {
      if (!isMouseOnlyDevice({ lastTouchAt: lastTouchRef.current, now: Date.now() })) {
        return;
      }
      const rawTarget = e.target as HTMLElement | null;
      if (!rawTarget || typeof rawTarget.closest !== 'function') return;
      const el = rawTarget.closest('button, [role="tab"], .tab-btn, a.nav-link, a[href], select, [data-guide]') as HTMLElement | null;
      if (!el || el.closest('.beginner-hover-tooltip')) {
        activeTargetRef.current = null;
        setHoverTip(null);
        return;
      }

      const info = resolveElementExplanation({
        tag: el.tagName,
        role: el.getAttribute('role'),
        text: el.textContent,
        ariaLabel: el.getAttribute('aria-label'),
        title: el.getAttribute('title'),
        dataGuide: el.getAttribute('data-guide'),
        href: el.getAttribute('href'),
        className: el.className && typeof el.className === 'string' ? el.className : '',
      });
      if (!info) {
        activeTargetRef.current = null;
        setHoverTip(null);
        return;
      }
      activeTargetRef.current = el;
      const rect = el.getBoundingClientRect();
      const x = Math.min(Math.max(16, rect.left), Math.max(16, window.innerWidth - 336));
      const preferAbove = rect.bottom + 120 > window.innerHeight;
      const y = preferAbove ? Math.max(12, rect.top - 10) : Math.min(window.innerHeight - 120, rect.bottom + 8);
      setHoverTip({ ...info, x, y });
    };

    const onMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (activeTargetRef.current && related && activeTargetRef.current.contains(related)) return;
      activeTargetRef.current = null;
      setHoverTip(null);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
    };
  }, [hoverGuideEnabled]);

  if (!hoverTip) return null;

  return (
    <div
      className="beginner-hover-tooltip"
      role="tooltip"
      style={{
        position: 'fixed',
        left: hoverTip.x,
        top: hoverTip.y,
        zIndex: 10060,
        pointerEvents: 'none',
        maxWidth: 320,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <MousePointerClick size={13} color="#38bdf8" />
        <span className="beginner-hover-kind">{hoverTip.kind}</span>
        <strong style={{ fontSize: 12.5 }}>{hoverTip.title}</strong>
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.4, opacity: 0.94 }}>{hoverTip.description}</div>
    </div>
  );
};
