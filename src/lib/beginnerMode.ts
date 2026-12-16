export const HOVER_GUIDE_KEY = 'college-erp-beginner-hover-guide';
export const FIRST_TOUR_DONE_KEY = 'college-erp-first-tour-done';
export const BEGINNER_MODE_EVENT = 'erp-beginner-mode-changed';
export const LAUNCH_3D_TOUR_EVENT = 'erp-launch-3d-tour';

export interface TourStep {
  moduleIndex: number;
  moduleName: string;
  title: string;
  summary: string;
  tip: string;
}

export function loadHoverGuideEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HOVER_GUIDE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveHoverGuideEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HOVER_GUIDE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(BEGINNER_MODE_EVENT, { detail: { hoverGuide: enabled } }));
}

export function hasCompletedFirstTour(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(FIRST_TOUR_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markFirstTourDone(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FIRST_TOUR_DONE_KEY, '1');
  } catch {
    // ignore
  }
}

export function resetFirstTour(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FIRST_TOUR_DONE_KEY);
  } catch {
    // ignore
  }
}

export function isMouseOnlyDevice(input?: {
  hoverMatches?: boolean;
  finePointer?: boolean;
  lastTouchAt?: number;
  now?: number;
}): boolean {
  const now = input?.now ?? Date.now();
  const lastTouchAt = input?.lastTouchAt ?? 0;
  if (lastTouchAt > 0 && now - lastTouchAt < 1200) return false;

  const hoverMatches =
    typeof input?.hoverMatches === 'boolean'
      ? input.hoverMatches
      : typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover)').matches
      : false;
  const finePointer =
    typeof input?.finePointer === 'boolean'
      ? input.finePointer
      : typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: fine)').matches
      : false;

  return hoverMatches && finePointer;
}

const ROUTE_EXPLANATIONS: Array<[string, string, string]> = [
  ['/admin/users', 'User & Student Directory', 'Create accounts, approve registrations, group students by batch, and assign roll numbers or sections.'],
  ['/admin/academic', 'Academic Setup', 'Configure departments, programmes, subjects, batches, semesters, class sections, and weekly timetables.'],
  ['/admin/exams', 'Exam Controller', 'Manage exam cycles, Hall Ticket approvals, seating plans, and internal marks/results.'],
  ['/admin/reports', 'Problem Reports', 'View and resolve technical or academic issues reported by users.'],
  ['/admin/branding', 'College Branding', 'Update college logo, principal signature, stamp, and header details for printouts.'],
  ['/admin/oversight', 'Oversight & Backup', 'Audit logs, data backups, and system-wide oversight tools.'],
  ['/admin/fees', 'Fee Portal Link', 'Configure or clear the external fee payment link shown to students.'],
  ['/attendance-reports', 'Attendance Reports', 'View class-wise and student-wise attendance percentages, OU eligibility bands, and export Excel/CSV.'],
  ['/substitutions', 'Proxy & Substitutions', 'Request or accept substitute classes when faculty are unavailable.'],
  ['/requests', 'Student Requests', 'Submit or approve Medical Leave, On-Duty (OD), and general requests.'],
  ['/calendar', 'Academic Calendar', 'View holidays, exams, events, and class schedules by day or month.'],
  ['/notifications', 'Notifications', 'Check unread academic alerts and mark them as read.'],
  ['/settings', 'Settings & Beginner Mode', 'Customize theme, wallpaper, sidebar layout, and turn on Beginner Mode (3D Tour & Hover Guide).'],
  ['/mail', 'College Mail', 'Send and read internal college messages without external email dependencies.'],
  ['/announcements', 'Announcements', 'Read or publish official college notices and circulars.'],
  ['/resources', 'Learning Resources', 'Access shared study materials, Drive notes, and reference links.'],
  ['/syllabus', 'Syllabus', 'Browse programme and semester syllabus documents.'],
];

const ACTION_EXPLANATIONS: Array<[RegExp, string, string]> = [
  [/\b(save|update|apply|submit)\b/i, 'Save Changes', 'Saves your entered details to the database and shows a green confirmation pop-up.'],
  [/\b(edit|modify|rename)\b/i, 'Edit Item', 'Opens inline editing so you can update this record without deleting it.'],
  [/\b(remove|delete|clear|revoke)\b/i, 'Remove / Delete', 'Deletes or unlinks the selected item after confirmation.'],
  [/\b(add|create|new|enroll)\b/i, 'Create / Add', 'Adds a new entry or enrolls the selected student/item into the module.'],
  [/\b(approve|verify|accept)\b/i, 'Approve Action', 'Approves the pending request, account, or hall ticket so the user can proceed.'],
  [/\b(reject|decline|block)\b/i, 'Decline / Block', 'Rejects the pending request or blocks access for this item.'],
  [/\b(export|csv|excel|xlsx|download)\b/i, 'Export Data', 'Downloads the current table or report as an Excel (.xlsx) or CSV spreadsheet.'],
  [/\b(print|hall ticket|slip|pdf)\b/i, 'Print / PDF', 'Opens a clean A4 print-ready view for official hardcopies or PDF saving.'],
  [/\b(auto-split|auto assign|auto-assign|allocate)\b/i, 'Smart Auto-Assign', 'Automatically distributes students, slots, or seats evenly using conflict-free rules.'],
  [/\b(sync|refresh|reload)\b/i, 'Refresh / Sync', 'Reloads the latest live data from the database.'],
  [/\b(filter|search|reset)\b/i, 'Filter & Search', 'Narrows down the visible list or resets active filters.'],
  [/\b(report.*problem|flag|report to admin)\b/i, 'Report to Admin', 'Opens a form to send a bug or issue report directly to the Admin.'],
  [/\b(sign out|logout)\b/i, 'Sign Out', 'Safely logs you out of your ERP session on this device.'],
];

export function resolveElementExplanation(info: {
  tag: string;
  role?: string | null;
  text?: string | null;
  ariaLabel?: string | null;
  title?: string | null;
  dataGuide?: string | null;
  href?: string | null;
  className?: string | null;
}): { title: string; description: string; kind: 'Tab' | 'Navigation' | 'Button' | 'Control' } | null {
  const dataGuide = (info.dataGuide || '').trim();
  const label = (info.ariaLabel || info.title || info.text || '').replace(/\s+/g, ' ').trim();
  const href = (info.href || '').trim();
  const cls = info.className || '';
  const isTab = info.role === 'tab' || /\btab\b/i.test(cls);
  const isNav = info.tag === 'A' || /\bnav-link\b/i.test(cls);
  const kind: 'Tab' | 'Navigation' | 'Button' | 'Control' = isTab
    ? 'Tab'
    : isNav
    ? 'Navigation'
    : info.tag === 'SELECT'
    ? 'Control'
    : 'Button';

  if (dataGuide) {
    return {
      title: label || 'Guide Tip',
      description: dataGuide,
      kind,
    };
  }

  if (href) {
    for (const [prefix, title, desc] of ROUTE_EXPLANATIONS) {
      if (href.includes(prefix)) {
        return { title: label || title, description: desc, kind: 'Navigation' };
      }
    }
  }

  if (!label || label.length < 2) return null;

  if (isTab) {
    return {
      title: `${label} Tab`,
      description: `Switches the workspace view to "${label}" so you can manage its settings and records.`,
      kind: 'Tab',
    };
  }

  for (const [re, _title, desc] of ACTION_EXPLANATIONS) {
    if (re.test(label)) {
      return { title: label, description: desc, kind };
    }
  }

  return {
    title: label,
    description:
      kind === 'Navigation'
        ? `Opens the "${label}" module.`
        : kind === 'Control'
        ? `Choose an option for "${label}" to filter or configure this view.`
        : `Runs the "${label}" action in the current module.`,
    kind,
  };
}

export function getTourModulesForRole(role?: string): TourStep[] {
  const r = (role || 'student').toLowerCase();
  const commonNav: TourStep[] = [
    {
      moduleIndex: 0,
      moduleName: 'Module 1 · Navigation & Workspace',
      title: 'Sidebar & Portal Modules',
      summary: 'Use the left sidebar to switch between your dashboard, reports, calendar, and college mail.',
      tip: 'Use the quick filter box at the top of the sidebar to jump to any page fast.',
    },
    {
      moduleIndex: 0,
      moduleName: 'Module 1 · Navigation & Workspace',
      title: 'Live Query Status Pop-Ups',
      summary: 'A green floating pop-up confirms when your action is saved; a red pop-up alerts you if a query fails with a 1-click Report to Admin button.',
      tip: 'Wait for the green confirmation before switching to another section.',
    },
  ];

  const roleModule: TourStep[] =
    r === 'admin'
      ? [
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Admin Controls',
            title: 'User & Batch Management',
            summary: 'Approve new accounts, group students by Batch, and auto-split unassigned students evenly across sections.',
            tip: 'Open User Management → Students View to filter by Batch, Programme, or Assignment status.',
          },
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Admin Controls',
            title: 'Academic Setup & Timetables',
            summary: 'Set up Departments, Programmes, Batches (auto-creating Semesters 1–4), Class Sections, and clash-free weekly timetables.',
            tip: 'Use the numbered tabs 1–10 in Academic Setup to follow the recommended setup order.',
          },
        ]
      : r === 'faculty' || r === 'hod'
      ? [
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Teaching & Attendance',
            title: 'Mark Attendance & Assignments',
            summary: 'Select your active class section and slot to mark daily attendance or grade student Drive submissions.',
            tip: 'Use Attendance Reports to view OU eligibility bands and export Excel sheets.',
          },
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Teaching & Attendance',
            title: 'Proxy & Student Requests',
            summary: 'Request or accept substitute classes and review student Medical Leave / On-Duty (OD) requests.',
            tip: 'All approved OD requests sync automatically with attendance reports.',
          },
        ]
      : [
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Student Essentials',
            title: 'Semester Switcher & Subjects',
            summary: 'Use the Semester Switcher in the top bar to view your active classes or revisit past semester archives.',
            tip: 'Past semesters open in Read-Only Archive mode so your history stays safe.',
          },
          {
            moduleIndex: 1,
            moduleName: 'Module 2 · Student Essentials',
            title: 'Attendance, Assignments & Hall Tickets',
            summary: 'Track your subject-wise attendance %, submit Google Drive assignment links, and download your Hall Ticket.',
            tip: 'Keep attendance ≥ 75% to stay eligible for semester examinations.',
          },
        ];

  const helpModule: TourStep[] = [
    {
      moduleIndex: 2,
      moduleName: 'Module 3 · Beginner Mode & Help',
      title: 'Hover Function Guide (Mouse-Only)',
      summary: 'Need a reminder of what any button or tab does? Turn on "Hover Function Guide" in Settings → Beginner Mode.',
      tip: 'On laptops/desktops, pointing your mouse over any button or tab shows an instant explanation.',
    },
    {
      moduleIndex: 2,
      moduleName: 'Module 3 · Beginner Mode & Help',
      title: 'Replay Anytime in Settings',
      summary: 'You can replay this 3D Guided Tour anytime from Settings → Beginner Mode.',
      tip: 'Click "Okay, Understand" below to start using the ERP!',
    },
  ];

  return [...commonNav, ...roleModule, ...helpModule];
}
