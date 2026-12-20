import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const root = resolve(new URL('..', import.meta.url).pathname);
const checkScript = resolve(root, 'scripts/check-cloudflare-env.mjs');

function runPreflight(env, envFile = '') {
  const cwd = mkdtempSync(join(tmpdir(), 'college-cms-cf-'));
  try {
    if (envFile) writeFileSync(join(cwd, '.env.production'), envFile);
    return spawnSync(process.execPath, [checkScript], {
      cwd,
      env: { ...process.env, ...env },
      encoding: 'utf8',
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('Cloudflare preflight accepts the selected public Supabase URL and publishable key', () => {
  const result = runPreflight({}, [
    'VITE_SUPABASE_URL=https://rtfocxezjevrmopsddif.supabase.co',
    'VITE_SUPABASE_ANON_KEY=sb_publishable_test_public_key_1234567890',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
});

test('Cloudflare preflight fails when the Supabase configuration is missing', () => {
  const result = runPreflight({});
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /VITE_SUPABASE_URL/);
});

test('Cloudflare preflight rejects a service-role JWT', () => {
  const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  const serviceRoleJwt = 'header.' + payload + '.signature-padding-that-makes-it-long-enough';
  const result = runPreflight({
    VITE_SUPABASE_URL: 'https://rtfocxezjevrmopsddif.supabase.co',
    VITE_SUPABASE_ANON_KEY: serviceRoleJwt,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /service-role/);
});
