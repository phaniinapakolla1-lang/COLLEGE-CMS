export type FaqModule =
  | 'student'
  | 'faculty'
  | 'hod'
  | 'admin'
  | 'exam_controller'
  | 'troubleshooting';

export type FaqCategory = 'all' | FaqModule;

export interface FaqLink {
  label: string;
  url: string;
}

export interface FaqItem {
  id: string;
  module: FaqModule;
  topic: string;
  title: string;
  steps: string[];
  tip?: string;
  links?: FaqLink[];
}

export const FAQ_BOOKMARKS_KEY = 'college-erp-faq-bookmarks-v1';

export const FAQ_ITEMS: FaqItem[] = [
  // ==================== STUDENT MODULE ====================
  {
    id: 'stu-upload-pdf-drive',
    module: 'student',
    topic: 'Google Drive & PDF',
    title: 'How do I upload my Assignment PDF to Google Drive and copy the link?',
    steps: [
      '1. Open Google Drive (drive.google.com on laptop or the Google Drive app on mobile) and sign in.',
      '2. Click "+ New" → "File upload" (or tap "+" → "Upload" on mobile) and pick your PDF.',
      '3. Wait until the upload finishes and your PDF appears in My Drive.',
      '4. Click the three dots (⋮) next to your PDF → choose "Share" → "Share".',
      '5. Under "General access", change "Restricted" to "Anyone with the link".',
      '6. Set the role dropdown to "Viewer" (or "Commenter" if your faculty asked to leave inline comments).',
      '7. Click "Copy link", paste that HTTPS link into the ERP Assignment submission box, and click Submit.',
    ],
    tip: 'Always keep "Anyone with the link" enabled; if it stays "Restricted", faculty will see Access Denied.',
    links: [
      { label: 'Google Official Guide: Upload Files & PDFs to Drive', url: 'https://support.google.com/drive/answer/2424368?hl=en' },
      { label: 'Google Official Guide: Share Link & Set Viewer/Commenter Mode', url: 'https://support.google.com/drive/answer/7166529?hl=en' },
      { label: 'YouTube Video Tutorials: Upload PDF & Copy Google Drive Link', url: 'https://www.youtube.com/results?search_query=how+to+upload+pdf+to+google+drive+and+copy+share+link' },
    ],
  },
  {
    id: 'stu-viewer-vs-commenter',
    module: 'student',
    topic: 'Sharing Permissions',
    title: 'Which sharing mode should I choose in Google Drive (Viewer vs Commenter vs Editor)?',
    steps: [
      '1. Viewer (Recommended for PDFs & final assignments): Faculty can open, read, and download your file, but cannot edit it.',
      '2. Commenter (Use for Google Docs/Drafts): Faculty can view and add feedback comments without changing your original text.',
      '3. Editor: Avoid choosing Editor for submissions unless requested, as anyone with the link could modify the file.',
      '4. Never leave it on "Restricted" — otherwise faculty cannot open your link in the Evaluation Workspace.',
    ],
    tip: 'Direct HTTPS links ending in .pdf, .doc, .docx, or drive.google.com / docs.google.com are supported.',
    links: [
      { label: 'Google Help: Viewer, Commenter & Editor Roles Explained', url: 'https://support.google.com/drive/answer/7166529?hl=en' },
    ],
  },
  {
    id: 'stu-assignment-upload-fails',
    module: 'student',
    topic: 'Assignments',
    title: 'What should I do if my Assignment upload / submission fails?',
    steps: [
      '1. Check link format: Make sure it starts with "https://" (not "http://") and is a file link — not a folder link ("folderview").',
      '2. Check the Semester Switcher in the top bar: Past semesters are Read-Only Archive. Switch back to your Active semester.',
      '3. Check the red floating pop-up: If a timeout or network error appears, wait 5 seconds and click Submit again.',
      '4. If it still fails, click "Report to Admin" inside the red pop-up (or topbar → Report Problem).',
    ],
    tip: 'Test your copied link in an Incognito/Private browser tab before submitting—if it opens there, your sharing mode is right.',
  },
  {
    id: 'stu-attendance-hallticket',
    module: 'student',
    topic: 'Attendance & OD',
    title: 'How do Attendance %, Condonation, and On-Duty (OD) requests work?',
    steps: [
      '1. Regular exam eligibility requires at least 75% attendance.',
      '2. 65%–74.9% falls in the Condonation band (subject to college/OU approval).',
      '3. Below 65% is marked Detained / Not Eligible unless cleared by Admin/Exam Controller.',
      '4. Submit Medical Leave or On-Duty (OD) under Requests — approved OD automatically counts toward attendance.',
    ],
  },
  {
    id: 'stu-hall-ticket-download',
    module: 'student',
    topic: 'Exams',
    title: 'How do I download or print my Semester Hall Ticket?',
    steps: [
      '1. Open Student Exams from the left sidebar.',
      '2. Select the active Exam Cycle once the Exam Controller approves your Hall Ticket.',
      '3. Click Print / Download PDF — the sheet is formatted for clean A4 printing.',
    ],
  },

  // ==================== FACULTY MODULE ====================
  {
    id: 'fac-upload-resources',
    module: 'faculty',
    topic: 'Study Materials',
    title: 'How do Faculty upload notes, syllabus, or study PDFs and share them in ERP?',
    steps: [
      '1. Upload your PDF/slides/notes to Google Drive (drive.google.com → + New → File upload).',
      '2. Click Share (⋮ → Share) and set General Access to "Anyone with the link" → "Viewer".',
      '3. Click "Copy link".',
      '4. Open "Learning Resources" or "Syllabus" in the ERP, select Programme/Semester/Subject, paste the link, and Save.',
    ],
    tip: 'Viewer mode lets students read and download notes cleanly without modifying your master copy.',
    links: [
      { label: 'Google Help: Upload & Share Teaching Material', url: 'https://support.google.com/drive/answer/2424368?hl=en' },
      { label: 'YouTube Video Tutorials: Share Google Drive PDF Link', url: 'https://www.youtube.com/results?search_query=how+to+share+google+drive+link+anyone+with+link+viewer' },
    ],
  },
  {
    id: 'fac-eval-student-link',
    module: 'faculty',
    topic: 'Evaluation',
    title: 'What if a student submitted a restricted or broken Drive link in Evaluation Workspace?',
    steps: [
      '1. If the preview shows "You need access" or fails to load, do not enter marks yet.',
      '2. Click "Request Resubmission" and add a note (e.g., "Set Google Drive access to Anyone with the link → Viewer").',
      '3. Once the student updates permissions or resubmits, refresh Evaluation Workspace to grade it.',
    ],
  },
  {
    id: 'fac-attendance-proxy',
    module: 'faculty',
    topic: 'Attendance & Proxy',
    title: 'How do I mark Attendance or handle Proxy / Substitute classes?',
    steps: [
      '1. Open Faculty Dashboard → Mark Attendance, pick your active Class Section & Slot, mark Present/Absent/OD, and Save.',
      '2. Wait for the green floating pop-up ("Your action has been saved") before switching tabs.',
      '3. To cover another faculty member’s class, open "Proxy & Substitutions", accept the request, and mark attendance there.',
    ],
  },
  {
    id: 'fac-assignments-marks',
    module: 'faculty',
    topic: 'Assignments & Marks',
    title: 'How do I create an Assignment and export the Assessment Marks Matrix?',
    steps: [
      '1. Open Faculty Assignments, choose your active Class Section, Category, Due Date, and Max Marks, then Publish.',
      '2. Grade submissions in Evaluation Workspace and click Publish Marks when ready.',
      '3. Use the Assessment Marks Matrix in Faculty Dashboard to Print or Export Excel (.xlsx).',
    ],
  },

  // ==================== HOD MODULE ====================
  {
    id: 'hod-approve-requests',
    module: 'hod',
    topic: 'Leave & OD Approvals',
    title: 'How do HODs review and approve Student Medical Leave or On-Duty (OD) requests?',
    steps: [
      '1. Open "Requests" from the left sidebar.',
      '2. Filter by Pending requests and verify the student’s attached Drive document or dates.',
      '3. Click Approve or Reject — approved OD requests update attendance eligibility automatically.',
    ],
  },
  {
    id: 'hod-dept-oversight',
    module: 'hod',
    topic: 'Department Oversight',
    title: 'How do HODs track department attendance and substitution requests?',
    steps: [
      '1. Open HOD Oversight or Attendance Reports to view subject-wise and section-wise percentages.',
      '2. Use the OU 3-Band Eligibility Strip (≥75%, 65%–74.9%, <65%) to spot at-risk students early.',
      '3. Export Excel or CSV reports for department review meetings.',
    ],
  },

  // ==================== ADMIN & ONBOARDING MODULE ====================
  {
    id: 'adm-batches-sections',
    module: 'admin',
    topic: 'Academic Setup',
    title: 'What is the recommended order for Academic Setup & Batch creation?',
    steps: [
      '1. Create College Codes, Departments, and Programmes first.',
      '2. Create a Batch (e.g., 2026–2028) — Semesters 1–4 are auto-created for that batch.',
      '3. Create Class Sections (e.g., Sec A, Sec B) and map Subjects & Faculty.',
      '4. Use Edit or Remove on any section directly in Academic Setup if corrections are needed.',
    ],
  },
  {
    id: 'adm-batch-student-split',
    module: 'admin',
    topic: 'User Management',
    title: 'How do I assign unassigned students to sections using Batch Grouping?',
    steps: [
      '1. Open User Management → Students View (Grouped by Batch).',
      '2. Pick a batch card and click "Select Unassigned" (or filter by Unassigned Only).',
      '3. Click "Auto-Split" to distribute unassigned students evenly across Sec A & Sec B, or assign to a single section.',
    ],
  },
  {
    id: 'adm-merged-timetable',
    module: 'admin',
    topic: 'Timetable',
    title: 'How do Merged Specialization / Elective timetables work across sections?',
    steps: [
      '1. Tag elective/specialization subjects with their Specialization or Elective category.',
      '2. In Academic Setup → Timetable, you can schedule the same faculty & room for Sec A and Sec B at the same slot for that shared specialization.',
      '3. Core subject clashes for the same faculty, room, or section remain strictly blocked.',
    ],
  },
  {
    id: 'adm-onboarding-staff',
    module: 'admin',
    topic: 'Onboarding Staff',
    title: 'How does Onboarding Staff register new students into an Active Batch?',
    steps: [
      '1. Open Onboarding Staff Portal (create-only student registration).',
      '2. Select the College Code, Programme, Active Batch, and Section (if ready), then enter student details and Hall Ticket Number.',
      '3. Submit — wait for the green confirmation pop-up before registering the next student.',
    ],
  },

  // ==================== EXAM CONTROLLER MODULE ====================
  {
    id: 'exam-hallticket-cycle',
    module: 'exam_controller',
    topic: 'Hall Tickets',
    title: 'How do Exam Cycles and 5-Item Hall Ticket Approvals work?',
    steps: [
      '1. Create an Exam Cycle in Exam Controller Portal and set subject exam dates.',
      '2. Verify the 5-item Hall Ticket checklist (Attendance, Fee Paid, Subjects, HTN, Photo).',
      '3. Click Approve (or Bulk Approve) — approved Hall Tickets appear immediately in Student Exams.',
    ],
  },
  {
    id: 'exam-seating-results',
    module: 'exam_controller',
    topic: 'Seating & Results',
    title: 'How do I allocate Exam Rooms and record internal PASS/FAIL results?',
    steps: [
      '1. Add Exam Rooms with seat capacities and click Auto-Allocate Seating for the selected cycle.',
      '2. Print the room seating chart from the Seating tab.',
      '3. Enter internal PASS/FAIL/ABSENT records in batches — internal outcomes remain hidden from students.',
    ],
  },

  // ==================== PHASE 3: DIFFICULT WORKFLOWS & REDESIGNED SETUP ====================
  {
    id: 'adm-4stage-setup',
    module: 'admin',
    topic: 'Academic Setup',
    title: 'How does the 4-Stage Academic Setup work (Static vs. Dynamic)?',
    steps: [
      '1. Stage 1 · College Structure (Static): Create College Codes (AURI, AURR), Departments, and Programmes (with total semesters). Never enter batches here.',
      '2. Stage 2 · Shared Curriculum (Static): Add Specializations and Subject Master once per Programme & Semester — shared automatically across AURI and AURR.',
      '3. Stage 3 · Batches & Sections (Dynamic): Create Active Batches, create Sem 1 Sections, pick section subjects manually, assign faculty in the inline matrix, enroll students, and promote.',
      '4. Stage 4 · Timetable & Archives: Configure Weekly Timetable for active sections, track N+2 Backlogs, and view Pass-Out Archives.',
    ],
    tip: 'Complete Stage 1 and Stage 2 once; your daily work happens in Stage 3.',
  },
  {
    id: 'adm-bulk-section-assign',
    module: 'admin',
    topic: 'Bulk Allocation',
    title: 'How do I bulk-assign admitted students to sections (e.g., first 60 to Sec A, next 60 to Sec B)?',
    steps: [
      '1. Onboard students with College Code, Programme, and Active Batch — leave Section blank at admission.',
      '2. Open Users & Approvals → Students View (or Academic Setup → Sections → Students).',
      '3. Filter by College Code, Programme, Batch, and "Unassigned Only".',
      '4. Choose Sort: Roll / HTN (or Name A–Z), enter 60 in the count box, and click "Select First 60".',
      '5. Pick the target section (e.g., Sec A) and click Apply / Enroll Selected in one click.',
    ],
    tip: 'You never need to edit students one by one to allocate sections.',
  },
  {
    id: 'adm-year-upgrade-promote',
    module: 'admin',
    topic: 'Promotion & Year Upgrade',
    title: 'How do I promote a section (Sem 1 → Sem 2, or Year 1 → Year 2 upgrade like A → 2A / A1 → B1)?',
    steps: [
      '1. Open Academic Setup → Stage 3 → Sections, select the active section, and open its "Promote" tab.',
      '2. Same-Year (Sem 1 → Sem 2): Keep the existing section code (A → A or A1 → A1).',
      '3. Year Upgrade (Sem 2 → Sem 3): Confirm or edit the upgraded Year-2 section code (e.g., A → 2A, B → 2B, or A1 → B1).',
      '4. Check any Detained students you want to hold back, then click Promote.',
      '5. The ERP activates the next semester, creates/targets the destination section automatically, and locks the previous semester read-only.',
    ],
    tip: 'Never pre-create empty Sem 2, 3, or 4 sections manually — Promotion handles them cleanly.',
  },
  {
    id: 'adm-faculty-safeguard',
    module: 'admin',
    topic: 'Faculty Safeguard',
    title: 'Why did I see a "Faculty Safeguard Warning" when assigning a faculty member?',
    steps: [
      '1. The ERP checks if the chosen faculty is already assigned to the same subject in another section or across a different College Code (e.g., AURI and AURR).',
      '2. This is a safeguard warning — not a hard block — so combined classes or cross-campus teaching remain allowed when student counts are low.',
      '3. Review the existing assignment shown in the pop-up and click OK to confirm, or Cancel to choose another faculty.',
    ],
  },
  {
    id: 'adm-onboarding-rules',
    module: 'admin',
    topic: 'Student Onboarding',
    title: 'What details are mandatory during Student Onboarding (and why can only Admin create Batches)?',
    steps: [
      '1. Required at onboarding: Full Name, Email, Initial Password, Roll / HTN, College Code (AURI/AURR), Programme (MBA/MCA), and an existing Active Batch.',
      '2. Only Admin can create Active Batches in Academic Setup → Stage 3 → Batches so batch naming and durations stay consistent.',
      '3. Initial Class Section is optional during onboarding — Admin assigns sections in bulk once intake sorting is complete.',
    ],
  },
  {
    id: 'fac-empty-syllabus',
    module: 'faculty',
    topic: 'Syllabus Tracker',
    title: 'Why does Syllabus & Coverage Tracker show "No assigned classes"?',
    steps: [
      '1. Syllabus Tracker loads only the Class + Subject pairs officially mapped to your Faculty account.',
      '2. Ask the Admin to open Academic Setup → Stage 3 → Sections → select your section → Faculties tab and assign you to your subject.',
      '3. Refresh the Syllabus page — your class and subject will appear immediately.',
    ],
  },

  // ==================== TROUBLESHOOTING & CRASHES ====================
  {
    id: 'trb-ui-crash',
    module: 'troubleshooting',
    topic: 'Crash Recovery',
    title: 'What should I do if the UI crashes, freezes, or shows a blank screen?',
    steps: [
      '1. If you see the "Something went wrong" screen, click "Reload Portal" first.',
      '2. If reloading still fails, click "Reset Session" to clear stale login tokens and sign in again.',
      '3. On mobile/tablet, check the topbar View Mode button (Auto / Mobile / Tablet / Desktop).',
      '4. If a page keeps crashing, click "Report Problem" in the topbar and mention the page name.',
    ],
    tip: 'Refreshing does NOT delete confirmed database records.',
  },
  {
    id: 'trb-query-failed',
    module: 'troubleshooting',
    topic: 'Query Errors',
    title: 'What does the Red "Your query has failed" pop-up mean?',
    steps: [
      '1. The red floating pop-up means the last database query or save did not complete.',
      '2. Stay on the page briefly and read the error message inside the red pop-up.',
      '3. Retry your action once your internet connection is stable.',
      '4. If it repeats, click "Report to Admin" inside the red pop-up — it attaches the exact target and error automatically.',
    ],
  },
  {
    id: 'trb-slow-save-navigation',
    module: 'troubleshooting',
    topic: 'Save Timing',
    title: 'Why should I wait before switching pages after clicking Save?',
    steps: [
      '1. Every database save shows a green floating pop-up ("Your action has been saved. Your data has been saved.") once committed.',
      '2. Navigating away before the green pop-up appears can cancel follow-up UI updates on the previous page.',
      '3. Wait for the green confirmation, then switch modules freely.',
    ],
  },
];


export function getAllowedFaqCategoriesForRole(role?: string): FaqCategory[] {
  const r = (role || '').toLowerCase();
  if (r === 'admin') {
    return ['all', 'student', 'faculty', 'hod', 'admin', 'exam_controller', 'troubleshooting'];
  }
  if (r === 'student') return ['student', 'troubleshooting'];
  if (r === 'faculty') return ['faculty', 'troubleshooting'];
  if (r === 'hod') return ['hod', 'troubleshooting'];
  if (r === 'exam_controller') return ['exam_controller', 'troubleshooting'];
  if (r === 'onboarding_staff') return ['admin', 'troubleshooting'];
  return ['student', 'troubleshooting'];
}

export function getDefaultFaqModuleForRole(role?: string): FaqCategory {
  const r = (role || '').toLowerCase();
  if (r === 'student') return 'student';
  if (r === 'faculty') return 'faculty';
  if (r === 'hod') return 'hod';
  if (r === 'exam_controller') return 'exam_controller';
  if (r === 'admin' || r === 'onboarding_staff') return 'admin';
  return 'all';
}

export function filterFaqs(items: FaqItem[], moduleFilter: FaqCategory, query: string): FaqItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (moduleFilter !== 'all' && item.module !== moduleFilter) return false;
    if (!q) return true;
    const hay = `${item.topic} ${item.title} ${item.steps.join(' ')} ${item.tip || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function loadBookmarkedFaqIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAQ_BOOKMARKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleBookmarkedFaqId(id: string): string[] {
  const current = loadBookmarkedFaqIds();
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FAQ_BOOKMARKS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}
