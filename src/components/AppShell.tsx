import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive, Award, Bell, BookOpen, Building2, Droplets, Lock, FileText, Calendar, CheckSquare, ChevronDown, ChevronRight, ClipboardList, CreditCard, ExternalLink, FileCheck, FolderOpen, Mail,
  Accessibility, BookMarked, Flag, GraduationCap, HelpCircle, History, LayoutDashboard, ListChecks, LogOut, Megaphone, Menu, Monitor, Moon, Search, Settings, ShieldCheck, Smartphone, Sparkles, Sun, Tablet, Users, Volume2, VolumeX, X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSemester } from '../contexts/SemesterContext';
import { isSupabaseConfigured, localISODate, supabase } from '../lib/supabase';
import { fetchCachedErpBranding, invalidateDbCache } from '../lib/dbCache';
import { UserRole } from '../types/erp';
import { ToastMessage, ToastPopup } from './ToastPopup';
import { OPEN_REPORT_MODAL_EVENT } from './GlobalQueryStatusPopup';
import { BeginnerModeOverlay } from './BeginnerModeOverlay';
import { FaqModal } from './FaqModal';
import { DrivePhotoImg } from './HallTicketSheet';
import { AccessibilityPrefs, loadAccessibilityPrefs, saveAccessibilityPrefs } from '../lib/localPrefs';
import { applyDeviceViewMode, detectDeviceView, DeviceViewMode, EffectiveDeviceView, loadDeviceViewMode } from '../lib/deviceView';
import { buildStudentDirectorySearchFilter } from '../lib/postgrestSearch';

interface NavGroup {
  group: string;
  items: Array<{ to: string; label: string; icon: React.ReactNode }>;
}

// Keep the future developer-credit line disabled until the final credit wording is approved.
const SITE_CREDITS_ENABLED = false;
const SITE_CREDITS_TEXT = 'Designed and developed by [approved developer credit]';

const ROLE_GROUPS: Record<UserRole, NavGroup[]> = {
  admin: [
    {
      group: 'Overview',
      items: [{ to: '/admin', label: 'Dashboard', icon: <LayoutDashboard size={17} /> }],
    },
    {
      group: 'People & Academic',
      items: [
        { to: '/admin/users', label: 'Users & Approvals', icon: <Users size={17} /> },
        { to: '/admin/academic', label: 'Academic Setup', icon: <BookOpen size={17} /> },
        { to: '/admin/exams', label: 'Exams & Hall Tickets', icon: <Award size={17} /> },
        { to: '/attendance-reports', label: 'Attendance Reports', icon: <CheckSquare size={17} /> },
        { to: '/admin/assignments', label: 'Assignment Analytics', icon: <ClipboardList size={17} /> },
        { to: '/requests', label: 'Leave, OD & Certificates', icon: <FileText size={17} /> },
        { to: '/substitutions', label: 'Proxy & Substitutions', icon: <Users size={17} /> },
        { to: '/syllabus', label: 'Syllabus Coverage', icon: <ListChecks size={17} /> },
      ],
    },
    {
      group: 'Communication',
      items: [
        { to: '/resources', label: 'Learning Resources', icon: <FolderOpen size={17} /> },
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/announcements', label: 'Announcements', icon: <Megaphone size={17} /> },
        { to: '/calendar', label: 'Academic Calendar', icon: <Calendar size={17} /> },
      ],
    },
    {
      group: 'Governance & System',
      items: [
        { to: '/admin/branding', label: 'College Branding', icon: <Building2 size={17} /> },
        { to: '/admin/fees', label: 'Fees Link', icon: <CreditCard size={17} /> },
        { to: '/admin/reports', label: 'Problem Reports', icon: <Flag size={17} /> },
        { to: '/admin/oversight', label: 'Oversight & Integrity', icon: <ShieldCheck size={17} /> },
        { to: '/activity-history', label: 'Activity History', icon: <History size={17} /> },
        { to: '/settings', label: 'Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  faculty: [
    {
      group: 'Overview',
      items: [{ to: '/faculty', label: 'Dashboard', icon: <LayoutDashboard size={17} /> }],
    },
    {
      group: 'Teaching & Attendance',
      items: [
        { to: '/faculty/classes', label: 'My Classes', icon: <BookOpen size={17} /> },
        { to: '/faculty/attendance', label: 'Take Attendance', icon: <CheckSquare size={17} /> },
        { to: '/attendance-reports', label: 'Attendance Reports', icon: <FileText size={17} /> },
        { to: '/substitutions', label: 'Proxy & Substitutions', icon: <Users size={17} /> },
        { to: '/syllabus', label: 'Syllabus Tracker', icon: <ListChecks size={17} /> },
      ],
    },
    {
      group: 'Assignments & Grading',
      items: [
        { to: '/faculty/assignments', label: 'Assignments & Tracker', icon: <ClipboardList size={17} /> },
        { to: '/faculty/evaluate', label: 'Evaluate Submissions', icon: <FileCheck size={17} /> },
      ],
    },
    {
      group: 'Communication & Settings',
      items: [
        { to: '/resources', label: 'Resources', icon: <FolderOpen size={17} /> },
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/announcements', label: 'Announcements', icon: <Megaphone size={17} /> },
        { to: '/calendar', label: 'Calendar', icon: <Calendar size={17} /> },
        { to: '/settings', label: 'Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  student: [
    {
      group: 'Overview',
      items: [{ to: '/student', label: 'Dashboard', icon: <LayoutDashboard size={17} /> }],
    },
    {
      group: 'Academics',
      items: [
        { to: '/student/subjects', label: 'My Subjects', icon: <BookMarked size={17} /> },
        { to: '/student/attendance', label: 'My Attendance', icon: <CheckSquare size={17} /> },
        { to: '/student/assignments', label: 'Assignments', icon: <ClipboardList size={17} /> },
        { to: '/student/marks', label: 'Marks & Feedback', icon: <FileCheck size={17} /> },
        { to: '/student/exams', label: 'Exam Hall Tickets', icon: <Award size={17} /> },
        { to: '/requests', label: 'Leave, OD & Certificates', icon: <FileText size={17} /> },
        { to: '/syllabus', label: 'Syllabus', icon: <ListChecks size={17} /> },
      ],
    },
    {
      group: 'Resources & Schedule',
      items: [
        { to: '/resources', label: 'Resources', icon: <FolderOpen size={17} /> },
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/announcements', label: 'Announcements', icon: <Megaphone size={17} /> },
        { to: '/calendar', label: 'Calendar', icon: <Calendar size={17} /> },
        { to: '/settings', label: 'Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  hod: [
    {
      group: 'Overview',
      items: [{ to: '/hod', label: 'Dept Dashboard', icon: <LayoutDashboard size={17} /> }],
    },
    {
      group: 'Department Oversight',
      items: [
        { to: '/hod/oversight', label: 'Dept Oversight', icon: <ShieldCheck size={17} /> },
        { to: '/activity-history', label: 'Activity History', icon: <History size={17} /> },
        { to: '/attendance-reports', label: 'Attendance Reports', icon: <CheckSquare size={17} /> },
        { to: '/substitutions', label: 'Proxy & Substitutions', icon: <Users size={17} /> },
        { to: '/requests', label: 'Leave, OD & Certificates', icon: <FileText size={17} /> },
        { to: '/syllabus', label: 'Syllabus Coverage', icon: <ListChecks size={17} /> },
      ],
    },
    {
      group: 'Communication & Settings',
      items: [
        { to: '/resources', label: 'Resources', icon: <FolderOpen size={17} /> },
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/announcements', label: 'Announcements', icon: <Megaphone size={17} /> },
        { to: '/calendar', label: 'Dept Calendar', icon: <Calendar size={17} /> },
        { to: '/settings', label: 'Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  exam_controller: [
    {
      group: 'Examination Cell',
      items: [{ to: '/exam_controller', label: 'Exams, Hall Tickets & Results', icon: <Award size={17} /> }],
    },
    {
      group: 'Communication & Settings',
      items: [
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/announcements', label: 'Notices & Results', icon: <Megaphone size={17} /> },
        { to: '/calendar', label: 'Academic Calendar', icon: <Calendar size={17} /> },
        { to: '/settings', label: 'Profile & Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  onboarding_staff: [
    {
      group: 'Admissions & Onboarding',
      items: [{ to: '/onboarding_staff', label: 'Student Onboarding', icon: <Users size={17} /> }],
    },
    {
      group: 'Communication & Settings',
      items: [
        { to: '/mail', label: 'College Mail', icon: <Mail size={17} /> },
        { to: '/calendar', label: 'Academic Calendar', icon: <Calendar size={17} /> },
        { to: '/settings', label: 'Profile & Settings', icon: <Settings size={17} /> },
      ],
    },
  ],
  technical_support: [
    {
      group: 'Technical Support',
      items: [{ to: '/technical_support', label: 'Support Inbox', icon: <Flag size={17} /> }],
    },
  ],
};

function getInitials(name: string) {
  return name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('');
}

export const AppShell: React.FC = () => {
  const { profile, theme, toggleTheme, signOut } = useAuth();
  const { enrolledSemesters, selectedEnrollment, isReadOnlyArchive, studentAcademicStatus, studentBatchLabel, selectEnrollment, resetToActiveSemester } = useSemester();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [collegeName, setCollegeName] = useState('College ERP');
  const [collegeLogo, setCollegeLogo] = useState('');
  const [feePortalUrl, setFeePortalUrl] = useState('');

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNowClock(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const currentHour = nowClock.getHours();
  const greeting =
    currentHour >= 5 && currentHour < 12
      ? { emoji: '☀️', text: 'Good Morning' }
      : currentHour >= 12 && currentHour < 17
      ? { emoji: '🌤️', text: 'Good Afternoon' }
      : currentHour >= 17 && currentHour < 21
      ? { emoji: '🌆', text: 'Good Evening' }
      : { emoji: '🌙', text: 'Good Night' };

  const clock12h = nowClock.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const location = useLocation();
  const navigate = useNavigate();
  const canQuickSearchStudents = profile?.role === 'admin' || profile?.role === 'hod' || profile?.role === 'exam_controller';
  const [quickHtnInput, setQuickHtnInput] = useState('');
  const [quickHtnResults, setQuickHtnResults] = useState<Array<{ id: string; name: string; htn: string; cls: string }>>([]);
  const [quickHtnOpen, setQuickHtnOpen] = useState(false);

  useEffect(() => {
    if (!canQuickSearchStudents || !isSupabaseConfigured) return;
    const q = quickHtnInput.trim();
    if (q.length < 2) {
      setQuickHtnResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const filter = buildStudentDirectorySearchFilter(q);
      if (!filter) return;
      const { data } = await supabase
        .from('v_student_directory')
        .select('student_id, full_name, roll_no, class_name, section_code')
        .or(filter)
        .limit(6);
      setQuickHtnResults(
        (data || []).map((r: any) => ({
          id: r.student_id,
          name: r.full_name || 'Student',
          htn: r.roll_no || '—',
          cls: r.class_name ? `${r.class_name} · ${r.section_code}` : 'Unassigned',
        }))
      );
    }, 240);
    return () => window.clearTimeout(timer);
  }, [quickHtnInput, canQuickSearchStudents]);
  const [showReportModal, setShowReportModal] = useState(false);
  const [repCategory, setRepCategory] = useState<'bug' | 'ui' | 'access' | 'academic' | 'other'>('bug');
  const [repSubject, setRepSubject] = useState('');
  const [repDesc, setRepDesc] = useState('');
  const [repBusy, setRepBusy] = useState(false);
  const [shellToast, setShellToast] = useState<ToastMessage | null>(null);
  const [showA11y, setShowA11y] = useState(false);
  const [showViewMenu, setShowViewMenu] = useState(false);
  const [showFaqModal, setShowFaqModal] = useState(false);
  const [viewMode, setViewMode] = useState<DeviceViewMode>(() => loadDeviceViewMode());
  const [detectedDevice, setDetectedDevice] = useState<EffectiveDeviceView>(() => detectDeviceView());
  const effectiveView: EffectiveDeviceView = viewMode === 'auto' ? detectedDevice : viewMode;
  const selectViewMode = (nextMode: DeviceViewMode) => {
    const res = applyDeviceViewMode(nextMode);
    setViewMode(res.mode);
    setDetectedDevice(res.detected);
    setShowViewMenu(false);
  };
  useEffect(() => {
    const onChanged = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.mode) setViewMode(detail.mode);
      if (detail?.detected) setDetectedDevice(detail.detected);
    };
    window.addEventListener('erp-view-mode-changed', onChanged);
    return () => window.removeEventListener('erp-view-mode-changed', onChanged);
  }, []);
  useEffect(() => {
    const onOpenReport = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.category) setRepCategory(detail.category);
      if (detail.subject) setRepSubject(detail.subject);
      if (detail.description) setRepDesc(detail.description);
      setShowReportModal(true);
    };
    window.addEventListener(OPEN_REPORT_MODAL_EVENT, onOpenReport);
    return () => window.removeEventListener(OPEN_REPORT_MODAL_EVENT, onOpenReport);
  }, []);
  const [a11y, setA11y] = useState<AccessibilityPrefs>(() => loadAccessibilityPrefs());
  const [speaking, setSpeaking] = useState(false);
  const updateA11y = (patch: Partial<AccessibilityPrefs>) => {
    const next = { ...a11y, ...patch };
    setA11y(next);
    saveAccessibilityPrefs(next);
  };
  const toggleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setShellToast({ type: 'error', text: 'Screen reader speech is not supported in this browser.' });
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const mainEl = document.querySelector('.erp-content');
    const text = (mainEl?.textContent || document.body.innerText || '').trim().slice(0, 4000);
    if (!text) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utt);
  };

  useEffect(() => {
    if (!profile || !isSupabaseConfigured || profile.id.startsWith('demo-')) return;
    const refreshUnread = () => {
      supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false)
        .then(({ count }) => {
          if (typeof count === 'number') setUnreadCount(count);
        });
    };
    refreshUnread();
    try {
      const todayKey = localISODate();
      if (localStorage.getItem('erp-bday-check-date') !== todayKey) {
        localStorage.setItem('erp-bday-check-date', todayKey);
        void supabase.rpc('send_daily_birthday_wishes').then(() => refreshUnread());
      }
    } catch {}
    window.addEventListener('erp-notifications-updated', refreshUnread);
    const loadErpSettings = (force = false) => {
      fetchCachedErpBranding(force).then((data) => {
        if (!data) return;
        if (data.college_name) setCollegeName(data.college_name);
        setCollegeLogo(data.college_logo_data || '');
        setFeePortalUrl(data.fee_portal_url || '');
      });
    };
    const refreshErpSettings = () => {
      invalidateDbCache(['erp_branding', 'public_branding']);
      loadErpSettings(true);
    };
    loadErpSettings(false);
    window.addEventListener('erp-fee-link-updated', refreshErpSettings);
    window.addEventListener('erp-branding-updated', refreshErpSettings);

    return () => {
      window.removeEventListener('erp-notifications-updated', refreshUnread);
      window.removeEventListener('erp-fee-link-updated', refreshErpSettings);
      window.removeEventListener('erp-branding-updated', refreshErpSettings);
    };
  }, [profile?.id]);

  useEffect(() => {
    setMobileNavOpen(false);
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const isDemoUser = !!profile?.id.startsWith('demo-');

  if (!profile) return null;
  const groups = ROLE_GROUPS[profile.role] || ROLE_GROUPS.student;
  const currentNavItem = groups
    .flatMap((group) => group.items)
    .filter((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const currentPageLabel = currentNavItem?.label || (location.pathname.startsWith('/students/') ? 'Student Profile' : 'Workspace');

  const toggleGroup = (name: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [name]: !prev[name] }));

  return (
    <div className="erp-shell">
      {mobileNavOpen && <div className="erp-mobile-backdrop" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`erp-sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div className="erp-brand">
          <div className="erp-logo-mark" style={{ overflow: 'hidden' }}>{collegeLogo ? <img src={collegeLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#fff', padding: 2, borderRadius: 6 }} /> : <GraduationCap size={19} />}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>{isDemoUser ? 'St. Xavier ERP' : collegeName}</div>
            <div className="erp-brand-sub">Academic Portal · v5.8.58</div>
          </div>
          <button type="button" className="btn erp-mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={16} /></button>
        </div>

        <div className="nav-section-label">{profile.role.replace('_', ' ').toUpperCase()} WORKSPACE</div>
        <nav className="erp-sidebar-nav" aria-label="Primary navigation">
          {groups.map((grp) => {
            const isCollapsed = Boolean(collapsedGroups[grp.group]);
            return (
              <div key={grp.group} className="erp-nav-group">
                <button
                  type="button"
                  className="erp-nav-group-toggle"
                  onClick={() => toggleGroup(grp.group)}
                  aria-expanded={!isCollapsed}
                >
                  <span>{grp.group}</span>
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
                {!isCollapsed && grp.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to.split('/').length === 2}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) => `erp-nav-link ${isActive ? 'active' : ''}`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
          {profile.role === 'student' && feePortalUrl && (
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <a
                href={feePortalUrl}
                target="_blank"
                rel="noreferrer"
                className="erp-nav-link"
                style={{ color: 'var(--primary)', fontWeight: 600 }}
              >
                <CreditCard size={17} />
                <span style={{ flex: 1 }}>Fees</span>
                <ExternalLink size={13} />
              </a>
            </div>
          )}
        </nav>

        <div className="erp-user-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 4px' }}>
            <div className="avatar" style={{ fontSize: profile.avatar_icon ? 18 : undefined, overflow: 'hidden', padding: 0 }}><DrivePhotoImg url={profile.photo_drive_url} alt={profile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} fallback={profile.avatar_icon || getInitials(profile.full_name)} /></div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {profile.full_name}
              </div>
              <span className="badge badge-primary" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                {profile.role.replace('_', ' ').toUpperCase()}
              </span>
            </div>
          </div>
          <button className="btn" onClick={signOut} style={{ width: '100%' }}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="erp-main">
        <header className="erp-topbar">
          <div className="erp-topbar-left">
            <button type="button" className="btn erp-mobile-toggle" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={18} /></button>
            <div className="erp-topbar-context">
              <span className="erp-topbar-overline">{profile.role.replace('_', ' ')} workspace</span>
              <strong>{currentPageLabel}</strong>
              <span className="erp-topbar-greeting">{greeting.emoji} {greeting.text}, {profile.full_name} <span className="erp-topbar-clock">· {clock12h}</span></span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {canQuickSearchStudents && (
              <div className="no-print" style={{ position: 'relative' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-muted)' }}>
                  <Search size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    aria-label="Quick search student by Hall Ticket Number or Name"
                    placeholder="Quick HTN / Student…"
                    value={quickHtnInput}
                    onFocus={() => setQuickHtnOpen(true)}
                    onBlur={() => window.setTimeout(() => setQuickHtnOpen(false), 180)}
                    onChange={(e) => { setQuickHtnInput(e.target.value); setQuickHtnOpen(true); }}
                    style={{ width: 165, border: 'none', background: 'transparent', padding: '2px 0', fontSize: 12.5, outline: 'none' }}
                  />
                </div>
                {quickHtnOpen && quickHtnInput.trim().length >= 2 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      width: 280,
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      boxShadow: '0 10px 28px rgba(15, 23, 42, 0.22)',
                      zIndex: 60,
                      overflow: 'hidden',
                    }}
                  >
                    {quickHtnResults.length === 0 ? (
                      <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)' }}>No matching student found.</div>
                    ) : (
                      quickHtnResults.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setQuickHtnInput('');
                            setQuickHtnResults([]);
                            setQuickHtnOpen(false);
                            navigate(`/students/${st.id}`);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '8px 12px',
                            border: 0,
                            borderBottom: '1px solid var(--border)',
                            background: 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                          }}
                        >
                          <strong style={{ fontSize: 12.5 }}>{st.name}</strong>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{st.htn} · {st.cls}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
            {profile.role === 'student' && enrolledSemesters.length > 0 && (
              <div
                className="no-print"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 8px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: isReadOnlyArchive ? 'rgba(245, 158, 11, 0.14)' : 'var(--bg-muted)',
                }}
                title="Switch between your active semester and past read-only semesters (future semesters are locked)"
              >
                {studentBatchLabel && (
                  <span className="badge badge-info" style={{ fontSize: 11, padding: '2px 7px' }}>
                    Batch {studentBatchLabel}
                  </span>
                )}
                {isReadOnlyArchive ? <Lock size={14} color="var(--warning, #d97706)" /> : <GraduationCap size={14} color="var(--primary)" />}
                <select
                  aria-label="Select enrolled semester"
                  value={selectedEnrollment?.enrollmentId || ''}
                  onChange={(e) => selectEnrollment(e.target.value)}
                  style={{
                    width: 'auto',
                    minWidth: 165,
                    padding: '4px 8px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  {enrolledSemesters.map((opt) => (
                    <option key={opt.enrollmentId} value={opt.enrollmentId}>
                      {opt.semesterLabel} — Sec {opt.sectionCode} ({opt.isActive ? 'Active' : 'Read-Only'})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              className={`btn ${viewMode !== 'auto' ? 'btn-primary' : ''}`}
              onClick={() => { setShowViewMenu((v) => !v); setShowA11y(false); }}
              title={`Rendering Mode: ${viewMode === 'auto' ? `Auto (${detectedDevice})` : viewMode}`}
            >
              {effectiveView === 'mobile' ? <Smartphone size={16} /> : effectiveView === 'tablet' ? <Tablet size={16} /> : <Monitor size={16} />}
              <span>{viewMode === 'auto' ? `Auto · ${detectedDevice.charAt(0).toUpperCase() + detectedDevice.slice(1)}` : `${viewMode.charAt(0).toUpperCase() + viewMode.slice(1)} View`}</span>
            </button>
            <button className={`btn ${a11y.readerMode || a11y.highContrast ? 'btn-primary' : ''}`} onClick={() => { setShowA11y((v) => !v); setShowViewMenu(false); }} title="Reader & Viewer Accessibility">
              <Accessibility size={16} /> <span>Reader</span>
            </button>
            <button type="button" className="btn" onClick={() => setShowFaqModal(true)} title="Open Step-by-Step Module FAQs & Google Drive Video Guides" data-guide="Opens step-by-step FAQs for uploading PDFs to Google Drive, sharing links, and fixing crashes.">
              <HelpCircle size={16} /> <span>FAQs</span>
            </button>
            <button type="button" className="btn" onClick={() => setShowReportModal(true)} title="Report a problem to Admin and Technical Support">
              <Flag size={15} /> <span>Report Problem</span>
            </button>
            <button className="btn" onClick={toggleTheme} title={`Theme: ${theme === 'liquid-glass-dark' ? 'Liquid Glass Dark' : theme} (click to cycle)`}>
              {theme === 'light' ? <Sun size={16} /> : theme === 'dark' ? <Moon size={16} /> : theme === 'liquid-glass-dark' ? <Droplets size={16} /> : <Sparkles size={16} />}
            </button>
            <NavLink to="/notifications" className="btn" style={{ textDecoration: 'none' }}>
              <Bell size={16} />
              <span>Alerts</span>
              {unreadCount > 0 && <span className="badge badge-warn" style={{ padding: '1px 6px' }}>{unreadCount}</span>}
            </NavLink>
          </div>
        </header>
        <div ref={mainScrollRef} className="erp-main-scroll">
          {profile.role === 'student' && isReadOnlyArchive && (
            <div
              className="no-print"
              style={{
                margin: '12px 24px 0',
                padding: '10px 14px',
                borderRadius: 12,
                border: '1px solid rgba(245, 158, 11, 0.45)',
                background: 'rgba(245, 158, 11, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <Archive size={16} color="#d97706" />
                <span>
                  <strong>Read-Only Archive ({selectedEnrollment?.semesterLabel || 'Past Semester'})</strong>
                  {studentAcademicStatus === 'passed_out'
                    ? ' — You have graduated (Passed Out). Your academic records remain permanently viewable in read-only mode.'
                    : studentAcademicStatus === 'completed_with_backlog'
                    ? ' — Coursework completed with pending backlog(s). Regular classes are archived; Supplementary Hall Tickets remain available under Exam Hall Tickets.'
                    : ' — Viewing historical semester records. New submissions and edits are disabled for past semesters.'}
                </span>
              </div>
              {enrolledSemesters.some((e) => e.isActive) && (
                <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={resetToActiveSemester}>
                  Return to Active Semester
                </button>
              )}
            </div>
          )}
          <Outlet />
          {SITE_CREDITS_ENABLED && (profile.role === 'student' || profile.role === 'faculty') && (
            <div className="no-print" style={{ padding: '8px 24px 14px', textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
              {SITE_CREDITS_TEXT}
            </div>
          )}
        </div>
        <nav className="erp-mobile-bottom-nav no-print" aria-label="Mobile quick navigation">
          {groups
            .flatMap((g) => g.items)
            .slice(0, 3)
            .map((item) => (
              <NavLink
                key={`mob-${item.to}`}
                to={item.to}
                end={item.to.split('/').length === 2}
                className={({ isActive }) => `erp-mobile-bottom-link ${isActive ? 'active' : ''}`}
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          <button
            type="button"
            className="erp-mobile-bottom-link"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open full menu"
          >
            <Menu size={17} />
            <span>Menu</span>
          </button>
        </nav>
      </div>

      <ToastPopup toast={shellToast} onClose={() => setShellToast(null)} />
      <BeginnerModeOverlay role={profile?.role} />
      <FaqModal open={showFaqModal} onClose={() => setShowFaqModal(false)} role={profile?.role} />

      {showViewMenu && (
        <div
          className="card no-print"
          style={{ position: 'fixed', top: 70, right: 20, zIndex: 96, width: 290, boxShadow: 'var(--shadow-md)', display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Monitor size={15} /> Rendering Mode
            </strong>
            <button type="button" className="btn" style={{ padding: '2px 6px' }} onClick={() => setShowViewMenu(false)}><X size={14} /></button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Auto-detected device: <strong style={{ textTransform: 'capitalize' }}>{detectedDevice}</strong>. Switch manually if a browser glitches.
          </div>
          <button type="button" className={`btn ${viewMode === 'auto' ? 'btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }} onClick={() => selectViewMode('auto')}>
            <Sparkles size={15} /> Auto Detect ({detectedDevice.charAt(0).toUpperCase() + detectedDevice.slice(1)})
          </button>
          <button type="button" className={`btn ${viewMode === 'mobile' ? 'btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }} onClick={() => selectViewMode('mobile')}>
            <Smartphone size={15} /> Mobile View
          </button>
          <button type="button" className={`btn ${viewMode === 'tablet' ? 'btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }} onClick={() => selectViewMode('tablet')}>
            <Tablet size={15} /> Tablet View
          </button>
          <button type="button" className={`btn ${viewMode === 'desktop' ? 'btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }} onClick={() => selectViewMode('desktop')}>
            <Monitor size={15} /> Desktop View
          </button>
        </div>
      )}

      {showA11y && (
        <div
          className="card"
          style={{ position: 'fixed', top: 70, right: 20, zIndex: 95, width: 310, boxShadow: 'var(--shadow-md)', display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}><Accessibility size={16} /> Reader &amp; Viewer Accessibility</strong>
            <button type="button" className="btn" style={{ padding: '2px 6px' }} onClick={() => setShowA11y(false)}><X size={14} /></button>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Text Size ({a11y.fontScale}%)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {[90, 100, 115, 130].map((sz) => (
                <button key={sz} type="button" className={`btn ${a11y.fontScale === sz ? 'btn-primary' : ''}`} style={{ padding: '4px 6px', fontSize: 12 }} onClick={() => updateA11y({ fontScale: sz })}>
                  {sz}%
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className={`btn ${a11y.readerMode ? 'btn-primary' : ''}`} onClick={() => updateA11y({ readerMode: !a11y.readerMode })}>
              Reader Mode: {a11y.readerMode ? 'ON' : 'OFF'}
            </button>
            <button type="button" className={`btn ${a11y.highContrast ? 'btn-primary' : ''}`} onClick={() => updateA11y({ highContrast: !a11y.highContrast })}>
              High Contrast Viewer: {a11y.highContrast ? 'ON' : 'OFF'}
            </button>
            <button type="button" className={`btn ${speaking ? 'btn-danger' : ''}`} onClick={toggleReadAloud}>
              {speaking ? <><VolumeX size={15} /> Stop Reading Aloud</> : <><Volume2 size={15} /> Read Page Aloud</>}
            </button>
          </div>
        </div>
      )}

      {showReportModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 90, display: 'grid', placeItems: 'center', padding: 16 }}
          onClick={() => setShowReportModal(false)}
        >
          <div className="card" style={{ maxWidth: 460, width: '100%', boxShadow: 'var(--shadow-md)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 17, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Flag size={17} color="var(--danger)" /> Report a Problem to Admin &amp; Technical Support</h2>
              <button type="button" className="btn" style={{ padding: '4px 7px' }} onClick={() => setShowReportModal(false)}><X size={15} /></button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!repSubject.trim() || !repDesc.trim()) return;
                if (isDemoUser) {
                  setShellToast({ type: 'success', text: 'Problem report submitted to Admin and Technical Support (Demo).' });
                  setShowReportModal(false);
                  setRepSubject(''); setRepDesc('');
                  return;
                }
                setRepBusy(true);
                try {
                  const { error } = await supabase.rpc('submit_problem_report', {
                    p_category: repCategory,
                    p_page_path: location.pathname,
                    p_subject: repSubject.trim(),
                    p_description: repDesc.trim(),
                  });
                  if (error) throw error;
                  setShellToast({ type: 'success', text: 'Report sent to Admin and Technical Support!' });
                  setShowReportModal(false);
                  setRepSubject('');
                  setRepDesc('');
                } catch (err: any) {
                  setShellToast({ type: 'error', text: `Could not send report: ${err.message}` });
                } finally {
                  setRepBusy(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Category</label>
                <select value={repCategory} onChange={(e) => setRepCategory(e.target.value as any)}>
                  <option value="bug">Bug / Technical Error</option>
                  <option value="ui">UI / Layout Issue</option>
                  <option value="access">Login / Access Issue</option>
                  <option value="academic">Attendance / Assignment / Marks</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Subject *</label>
                <input value={repSubject} onChange={(e) => setRepSubject(e.target.value)} placeholder="Short summary of the problem..." required />
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Details *</label>
                <textarea rows={4} value={repDesc} onChange={(e) => setRepDesc(e.target.value)} placeholder="Describe what happened..." required />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setShowReportModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={repBusy}>{repBusy ? 'Sending...' : 'Send to Admin & Technical Support'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
