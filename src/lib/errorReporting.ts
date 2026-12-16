import { supabase, isSupabaseConfigured } from './supabase';

interface DiagnosticContext {
  target?: string;
  componentStack?: string | null;
}

interface Diagnostic {
  subject: string;
  description: string;
  pagePath: string;
  fingerprint: string;
}

const QUERY_STATUS_EVENT = 'erp-query-status';
const recentFingerprints = new Map<string, number>();
const pendingReports: Diagnostic[] = [];
let initialized = false;
let sending = false;

function safeText(value: unknown, maxLength = 2400): string {
  let text = value instanceof Error
    ? value.stack || value.message
    : typeof value === 'string'
      ? value
      : (() => {
          try { return JSON.stringify(value); } catch { return String(value); }
        })();

  text = String(text || 'Unknown technical error')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted token]')
    .replace(/(password|access_token|refresh_token|authorization|secret)\s*[:=]\s*([^\s,;]+)/gi, '$1=[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]');

  return text.slice(0, maxLength);
}

function isExpectedCancellation(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error || '');
  return name === 'AbortError' || /request was aborted|signal is aborted/i.test(message);
}

export function reportTechnicalError(
  source: string,
  reason: unknown,
  context: DiagnosticContext = {},
): void {
  if (typeof window === 'undefined' || !isSupabaseConfigured || sending || isExpectedCancellation(reason)) return;

  const error = reason instanceof Error ? reason : new Error(safeText(reason, 900));
  const message = safeText(error.message || error.name || 'Unexpected error', 900);
  const pagePath = window.location.pathname.split('?')[0].slice(0, 240) || '/';
  const fingerprint = (pagePath + '|' + message).toLowerCase();
  const now = Date.now();
  const lastSeen = recentFingerprints.get(fingerprint);
  if (lastSeen && now - lastSeen < 120_000) return;

  recentFingerprints.set(fingerprint, now);
  if (recentFingerprints.size > 120) {
    const oldestKey = recentFingerprints.keys().next().value;
    if (oldestKey) recentFingerprints.delete(oldestKey);
  }

  const stack = safeText(error.stack || context.componentStack || '', 2600);
  const details = [
    'Automatic College ERP technical error report.',
    'No form fields, passwords, cookies, access tokens, or request bodies are collected.',
    'Type: ' + safeText(source, 100),
    'Page: ' + pagePath,
    context.target ? 'Target: ' + safeText(context.target, 160) : '',
    'Error: ' + message,
    'Time: ' + new Date(now).toISOString(),
    'Browser: ' + safeText(navigator.userAgent, 260),
    'Viewport: ' + window.innerWidth + 'x' + window.innerHeight,
    stack ? 'Stack / component trace:\n' + stack : '',
  ].filter(Boolean);

  pendingReports.push({
    subject: 'Automatic technical error: ' + safeText(source, 70),
    description: details.join('\n'),
    pagePath,
    fingerprint,
  });
  if (pendingReports.length > 8) pendingReports.shift();

  void flushReports();
}

async function flushReports(): Promise<void> {
  if (sending || pendingReports.length === 0 || !isSupabaseConfigured) return;
  sending = true;

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (sessionError || !user) {
      pendingReports.length = 0;
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('email,role,status')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError || !profile || profile.status !== 'approved') {
      pendingReports.length = 0;
      return;
    }

    const reporterEmail = profile.email || user.email;
    if (!reporterEmail) {
      pendingReports.length = 0;
      return;
    }

    while (pendingReports.length > 0) {
      const report = pendingReports.shift()!;
      const { error } = await supabase.from('problem_reports').insert({
        reporter_id: user.id,
        reporter_email: reporterEmail,
        reporter_role: profile.role,
        category: 'bug',
        page_path: report.pagePath,
        subject: report.subject,
        description: report.description,
      });
      if (error) break;
    }
  } catch {
    // Reporting must never interrupt the user's work or create another popup.
    pendingReports.length = 0;
  } finally {
    sending = false;
  }
}

export function initGlobalErrorReporting(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    if (event.error || event.message) {
      reportTechnicalError('browser_runtime_error', event.error || event.message);
    } else {
      const target = event.target;
      if (target instanceof HTMLScriptElement || target instanceof HTMLLinkElement) {
        reportTechnicalError('resource_load_error', target instanceof HTMLScriptElement ? 'A JavaScript resource failed to load.' : 'A stylesheet failed to load.');
      }
    }
  }, true);

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    reportTechnicalError('unhandled_promise_rejection', event.reason);
  });

  window.addEventListener(QUERY_STATUS_EVENT, (event: Event) => {
    const detail = (event as CustomEvent<{ status?: string; message?: string; detail?: string; target?: string }>).detail;
    if (detail?.status !== 'error') return;
    reportTechnicalError(
      'database_or_api_request',
      new Error(detail.detail || detail.message || 'Request failed'),
      { target: detail.target },
    );
  });
}
