import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const role = read('../src/types/erp.ts');
const routes = read('../src/App.tsx');
const shell = read('../src/components/AppShell.tsx');
const reports = read('../src/pages/admin/AdminReportsPage.tsx');
const errors = read('../src/lib/errorReporting.ts');
const inboxSql = read('../docs/sql/20261219_02_support_inbox_rls_and_notifications.sql');

test('Technical Support is a distinct, restricted application role', () => {
  assert.ok(role.includes("'technical_support'"));
  assert.ok(routes.includes('path="/technical_support"'));
  assert.ok(routes.includes("allowed={['technical_support']}"));
  assert.ok(shell.includes("technical_support: ["));
  assert.ok(shell.includes("label: 'Support Inbox'"));
});

test('only completed tickets expose the manual delete action', () => {
  assert.ok(reports.includes("report.status !== 'resolved'"));
  assert.ok(reports.includes(".eq('status', 'resolved')"));
  assert.ok(inboxSql.includes('FOR DELETE'));
  assert.ok(inboxSql.includes("status = 'resolved'"));
});

test('manual and automatic reports use the shared notification-producing RPC', () => {
  assert.ok(errors.includes("supabase.rpc('submit_problem_report'"));
  assert.ok(inboxSql.includes("'technical_support'::public.user_role"));
  assert.ok(inboxSql.includes("'admin'::public.user_role"));
});

test('developer credits remain disabled and limited to Students and Faculty', () => {
  assert.ok(shell.includes('const SITE_CREDITS_ENABLED = false'));
  assert.ok(shell.includes("profile.role === 'student' || profile.role === 'faculty'"));
});
