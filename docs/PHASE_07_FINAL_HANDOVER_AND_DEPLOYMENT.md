# College ERP v5.7.7 — Final Handover, Security Audit & Deployment Guide

**Release Version:** `5.7.7`  
**Baseline Preserved:** `College_ERP_Final_v5.6.1` (`supabase/migrations/001`–`048`)  
**Additive Migrations Added:** `049`, `050`, `051`, `052` (forward-only, zero destructive changes)

---

## 1. Local Build & Test Steps (Run on Your Machine)

```bash
# 1. Unzip College_ERP_v5.7.0_Upgraded_Source_and_Migrations.zip and enter the folder
npm install
npm run build

# 2. Run all Phase 1–7 automated tests (Node 18+ or Node 22+)
node --test tests/phase01-v561-calendar.test.mjs \
            tests/phase02-v561-branding.test.mjs \
            tests/phase03-v561-exams.test.mjs \
            tests/phase04-v561-attendance.test.mjs \
            tests/phase05-v561-assessment-matrix.test.mjs \
            tests/phase06-v561-setup-and-mail.test.mjs \
            tests/phase07-v570-security-and-release.test.mjs
```

> **Note:** `npm install` is required because `exceljs` (`^4.4.0`) was added in `v5.6.5` for native `.xlsx` Excel workbook exports (Attendance Reports and Assessment Marks Matrix).

---

## 2. Supabase Migration Run Order (Test DB First!)

Assuming your database is already at **V5.6.1** (migrations `001`–`048` applied), run these **3 additive SQL files in exact order** in the **Supabase SQL Editor** on your **test database first**:

1. `supabase/migrations/049_exam_policy_htn_internal_results_revaluation.sql`
   - Adds `student_profiles.permanent_htn` + Admin-only trigger & `admin_assign_permanent_htn` RPC.
   - Replaces `exam_results_read` RLS so students cannot read `exam_results`.
   - Adds `erp_settings.revaluation_enabled` (default `false`) + Admin-only toggle RPC + insert guard trigger.
   - Updates `publish_exam_results_and_auto_supp` to use `permanent_htn` and never announce in-ERP marks viewing.
2. `supabase/migrations/050_lock_student_attendance_corrections.sql`
   - Replaces `attendance_correction_requests` insert policy with `corrections_insert_staff_only` + trigger `trg_block_student_attendance_correction`.
3. `supabase/migrations/051_assignment_category_for_marks_matrix.sql`
   - Adds `assignments.category` (`default 'Assignment'`) + check constraint + index.
4. `supabase/migrations/052_v571_htn_login_and_faculty_assignment_edit.sql`
5. `supabase/migrations/053_onboarding_staff_role_and_student_create.sql`
6. `supabase/migrations/054_v573_v6_security_and_integrity_hardening.sql`
   - Extends `resolve_login_email` to accept Permanent HTN and adds `faculty_update_assignment_details` RPC.

### Read-Only Verification SQL (Run After Applying 049–051)
```sql
select 'permanent_htn_col' as check_name,
       case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='student_profiles' and column_name='permanent_htn') then 'PASS' else 'FAIL' end as status
union all
select 'revaluation_enabled_default_off',
       case when exists (select 1 from public.erp_settings where id=1 and revaluation_enabled = false) then 'PASS' else 'FAIL' end
union all
select 'student_correction_trigger',
       case when exists (select 1 from pg_trigger where tgname='trg_block_student_attendance_correction') then 'PASS' else 'FAIL' end
union all
select 'assignments_category_col',
       case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='assignments' and column_name='category') then 'PASS' else 'FAIL' end;
```

---

## 3. Role-by-Role UAT Checklist (After `npm run build` & Migrations 049–051)

- **Admin:**
  - Calendar: Create, edit, filter, and switch Month / Week / Day views.
  - College Branding: Upload PNG/JPG/WebP logo (verify SVG / >2 MB rejected), preview header, Save, confirm sidebar & login update live.
  - Academic Setup: Confirm Setup Progress banner and live tab counts work without losing any existing tabs.
  - Exams: Assign a Permanent HTN to a student; record internal PASS/FAIL; verify Re-evaluation shows `DISABLED (Default)` with Admin toggle.
  - Attendance Reports (`/attendance-reports`): Filter by Class/Student/Subject/Date and download `.xlsx` and CSV.
- **Exam Controller:**
  - Verify Permanent HTN shows read-only (`Admin-only`) and cannot be edited.
  - Verify Re-evaluation status shows read-only (`Only College Admin can enable or disable`).
  - Record internal PASS/FAIL and sync Supplementary Hall Tickets.
- **Faculty:**
  - Create assignments in multiple categories (e.g., `Pre-Learning`, `Written Test`, custom) and grade students.
  - Open **Category-Wise Assessment Marks Matrix** in Assignments & Tracker; test **Print / Save PDF** and **Export Excel (.xlsx)**.
  - Open **Attendance Reports** (`/attendance-reports`) and verify only assigned classes appear.
- **HOD:**
  - Open **Attendance Reports** (`/attendance-reports`) and verify department-scoped filtering and `.xlsx` export.
- **Student:**
  - Open **Exam Hall Tickets**: confirm Permanent HTN appears on approved A4 Hall Ticket, confirm NO internal results/marks/SGPA/CGPA or revaluation payment controls appear, and confirm external results notice is shown.
  - Open **My Attendance**: confirm read-only attendance only (NO `Request Attendance Correction` form).
  - Open **Assignments**: test submitting a Google Drive link or direct HTTPS `.pdf` / `.docx` link.

---

## 4. Verification Boundary (Honest Status)

| Check | Status | Notes |
|---|---|---|
| Offline Automated Regression Suite (`phase01`–`phase07`) | **VERIFIED (PASS)** | Executed via `node --test` in sandbox |
| Static Secret & Destructive SQL Audit (`src/`, `049`–`051`) | **VERIFIED (PASS)** | Zero hardcoded secrets; zero `DROP TABLE` / `TRUNCATE` |
| Original V5.6.1 & V6 Reference Archives Untouched | **VERIFIED (PASS)** | Both original uploads preserved unchanged |
| `npm install && npm run build` (`tsc && vite build`) | **NOT VERIFIED** | Run locally on your machine |
| Live Supabase SQL Execution (`049`–`051`) & Browser UAT | **NOT VERIFIED** | Run on your test Supabase project first |
