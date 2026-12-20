import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const read = (relativePath) =>
  readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

const authContext = read('../src/contexts/AuthContext.tsx');
const loginPage = read('../src/pages/LoginPage.tsx');
const edgeFunction = read('../supabase/functions/auth-by-identifier/index.ts');
const sqlDraft = read('../docs/sql/20261219_03_critical_controls.sql');

test('browser authentication never calls the private identifier-to-email RPC', () => {
  assert.doesNotMatch(authContext, /resolve_login_email/);
  assert.match(authContext, /functions\.invoke\(['"]auth-by-identifier['"]/);
  assert.match(authContext, /action:\s*['"]login['"]/);
});

test('login edge function returns a session but never the resolved student email', () => {
  const loginBranch = edgeFunction.split('if (action === "login") {')[1]?.split('if (action === "password_reset") {')[0];
  assert.ok(loginBranch, 'login action branch should exist');
  assert.match(loginBranch, /access_token:\s*session\.access_token/);
  assert.match(loginBranch, /refresh_token:\s*session\.refresh_token/);
  assert.doesNotMatch(loginBranch, /email\s*:/);
  assert.match(edgeFunction, /headers:\s*gatewayHeaders\(serviceRoleKey\)/);
});

test('password reset hides whether an identifier belongs to an account', () => {
  const resetBranch = edgeFunction.split('if (action === "password_reset") {')[1]?.split('const token =')[0];
  assert.ok(resetBranch, 'password-reset action branch should exist');
  assert.match(resetBranch, /if \(!email\) return json\(\{ ok: true \}\)/);
  assert.match(resetBranch, /if \(limitResult\?\.allowed !== true\) return json\(\{ ok: true \}\)/);
  assert.match(authContext, /action:\s*['"]password_reset['"]/);
});

test('signup SMTP rate checks run through the private Edge Function, not a public database RPC', () => {
  assert.match(edgeFunction, /action === "signup_preflight"/);
  assert.match(edgeFunction, /checkEmailLimit\(identifier, "signup"\)/);
  assert.match(loginPage, /action:\s*['"]signup_preflight['"]/);
  assert.doesNotMatch(loginPage, /supabase\.rpc\(['"]check_and_log_smtp_limit/);
});

test('reviewed SQL draft restricts internal auth RPCs to service_role and adds the app support role', () => {
  assert.match(sqlDraft, /ALTER TYPE public\.user_role ADD VALUE IF NOT EXISTS 'technical_support'/);
  assert.match(sqlDraft, /REVOKE EXECUTE ON FUNCTION public\.resolve_login_email\(text\)[\s\S]*?FROM PUBLIC, anon, authenticated/);
  assert.match(sqlDraft, /GRANT EXECUTE ON FUNCTION public\.resolve_login_email\(text\) TO service_role/);
  assert.match(sqlDraft, /REVOKE EXECUTE ON FUNCTION public\.check_and_log_smtp_limit\(text, text\)[\s\S]*?FROM PUBLIC, anon, authenticated/);
  assert.match(sqlDraft, /GRANT EXECUTE ON FUNCTION public\.check_and_log_smtp_limit\(text, text\) TO service_role/);
});
