import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const values = {};
  const source = readFileSync(filePath, 'utf8');

  for (const rawLine of source.split(/\\r?\\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\\s+)?([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*(.*)$/);
    if (!match) continue;

    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\\s+#.*$/, '').trim();
    }
    values[match[1]] = value;
  }

  return values;
}

const fileValues = Object.assign(
  {},
  parseEnvFile(resolve(process.cwd(), '.env')),
  parseEnvFile(resolve(process.cwd(), '.env.local')),
  parseEnvFile(resolve(process.cwd(), '.env.production')),
  parseEnvFile(resolve(process.cwd(), '.env.production.local')),
);

const urlValue = process.env.VITE_SUPABASE_URL || fileValues.VITE_SUPABASE_URL || '';
const keyValue = process.env.VITE_SUPABASE_ANON_KEY || fileValues.VITE_SUPABASE_ANON_KEY || '';

function fail(message) {
  process.stderr.write(`Cloudflare deploy preflight failed: ${message}\\n`);
  process.exit(1);
}

if (!urlValue || !keyValue) {
  fail('set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.production (or the shell environment).');
}

let apiUrl;
try {
  apiUrl = new URL(urlValue);
} catch {
  fail('VITE_SUPABASE_URL must be a valid HTTPS URL.');
}
if (apiUrl.protocol !== 'https:' || /placeholder|your-project|unconfigured/i.test(apiUrl.hostname)) {
  fail('VITE_SUPABASE_URL must point to the intended HTTPS Supabase project.');
}
if (/placeholder|your-supabase|unconfigured/i.test(keyValue) || keyValue.length < 20) {
  fail('VITE_SUPABASE_ANON_KEY must be the public anon/publishable key for the selected project.');
}
if (keyValue.startsWith('sb_secret_')) {
  fail('a Supabase secret key must never be included in a browser build.');
}
if (keyValue.split('.').length === 3) {
  try {
    const payload = JSON.parse(Buffer.from(keyValue.split('.')[1], 'base64url').toString('utf8'));
    if (payload.role === 'service_role') {
      fail('a service-role JWT must never be included in a browser build.');
    }
  } catch {
    // Modern publishable keys are not JWTs; malformed non-JWT public keys are
    // rejected by Supabase at runtime, so this branch deliberately does not log the key.
  }
}

process.stdout.write('Cloudflare deploy preflight passed: public Supabase configuration is present.\\n');
