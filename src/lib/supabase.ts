import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { emitQueryStatus } from '../components/GlobalQueryStatusPopup';

const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isDevMode = import.meta.env.DEV;

// Bound every Supabase network request so a stalled connection cannot leave a page
// or Admin workspace waiting forever. Caller cancellation is preserved.
const SUPABASE_REQUEST_TIMEOUT_MS = 25_000;
const READ_ONLY_RPC_RE = /^(get_|admin_get_|admin_preview_|student_get_|faculty_get_|hod_get_|lookup_|check_|search_|list_|verify_|v_)/i;

export function classifyRestRequest(urlStr: string, method = 'GET'): {
  trackSuccess: boolean;
  trackError: boolean;
  target: string;
} {
  const idx = urlStr.indexOf('/rest/v1/');
  if (idx === -1) return { trackSuccess: false, trackError: false, target: '' };
  const restPath = urlStr.slice(idx + '/rest/v1/'.length).split('?')[0];
  const m = method.toUpperCase();
  if (restPath === 'rpc/submit_problem_report' || restPath === 'problem_reports') {
    return { trackSuccess: false, trackError: false, target: restPath };
  }
  if (restPath.startsWith('rpc/')) {
    const fnName = restPath.slice(4);
    const isReadOnly = m === 'GET' || READ_ONLY_RPC_RE.test(fnName);
    return { trackSuccess: !isReadOnly, trackError: true, target: fnName };
  }
  const isMutation = m === 'POST' || m === 'PATCH' || m === 'PUT' || m === 'DELETE';
  return { trackSuccess: isMutation, trackError: true, target: restPath };
}

const fetchWithTimeout: typeof fetch = async (input, init = {}) => {
  const controller = new AbortController();
  const callerSignal = init.signal;
  let timedOut = false;
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) onCallerAbort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Supabase request timed out', 'TimeoutError'));
  }, SUPABASE_REQUEST_TIMEOUT_MS);
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init.method || (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') || 'GET').toUpperCase();
  const meta = classifyRestRequest(urlStr, method);
  try {
    const res = await fetch(input, { ...init, signal: controller.signal });
    if (res.ok) {
      if (meta.trackSuccess) {
        emitQueryStatus({
          status: 'success',
          message: 'Your action has been saved. Your data has been saved.',
          target: meta.target,
        });
      }
    } else if (meta.trackError) {
      let errDetail = `HTTP ${res.status}`;
      try {
        const body = await res.clone().json();
        if (body?.message) errDetail = String(body.message);
        else if (body?.error_description) errDetail = String(body.error_description);
        else if (body?.hint) errDetail = String(body.hint);
      } catch { /* ignore parse errors */ }
      emitQueryStatus({
        status: 'error',
        message: 'Your query has failed. Report to Admin.',
        detail: errDetail,
        target: meta.target,
      });
    }
    return res;
  } catch (error: any) {
    if (timedOut) {
      const msg = 'The server took too long to respond (25 seconds). Check your internet connection and try again. If this keeps happening, check the Supabase project status.';
      if (meta.trackError) {
        emitQueryStatus({
          status: 'error',
          message: 'Your query has failed. Report to Admin.',
          detail: msg,
          target: meta.target,
        });
      }
      throw new Error(msg);
    }
    if (meta.trackError && !callerSignal?.aborted) {
      emitQueryStatus({
        status: 'error',
        message: 'Your query has failed. Report to Admin.',
        detail: error?.message || 'Network or database error',
        target: meta.target,
      });
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
};

export const isSupabaseConfigured = Boolean(
  envUrl &&
  envKey &&
  !envUrl.includes('your-project-id') &&
  !envKey.includes('your-supabase-anon-key')
);

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(envUrl, envKey, {
      global: { fetch: fetchWithTimeout },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'college-erp-auth-v3',
        // Bypass browser navigator.locks contention that can stall sign-in/getSession across tabs
        lock: async (_name: string, _acquireTimeout: number, fn: () => Promise<any>) => await fn(),
      },
    })
  : createClient('https://unconfigured.invalid', 'unconfigured-key');

/** Non-persisting client used by Admin when creating a new Auth user so the Admin's own session is never overwritten. */
export const supabaseSignUpOnly: SupabaseClient = isSupabaseConfigured
  ? createClient(envUrl, envKey, {
      global: { fetch: fetchWithTimeout },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'college-erp-signup-only',
        lock: async (_name: string, _acquireTimeout: number, fn: () => Promise<any>) => await fn(),
      },
    })
  : createClient('https://unconfigured.invalid', 'unconfigured-key');

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  // Neutralise spreadsheet formula injection (=, +, -, @, tab, CR) and escape quotes.
  const escape = (v: string | number) => {
    let str = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(str) && typeof v !== 'number') str = `'${str}`;
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  // BOM so Excel reads UTF-8 correctly.
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Returns YYYY-MM-DD in the browser's local timezone (avoids UTC yesterday bug between 00:00–05:30 IST). */
export function localISODate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Paginates a Supabase PostgREST query past the default 1,000-row cap.
 * Usage: const { data, error } = await fetchAllRows((from, to) => supabase.from('tbl').select('*').range(from, to));
 */
export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000,
  maxPages = 50
): Promise<{ data: T[]; error: any }> {
  const all: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) return { data: all, error };
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return { data: all, error: null };
}

export const isDemoProfile = (profile: { id: string } | null | undefined): boolean =>
  isDevMode && (!isSupabaseConfigured || !profile || profile.id.startsWith('demo-'));
