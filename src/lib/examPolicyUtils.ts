/**
 * Pure policy and formatting helpers for Phase 3 Examination rules (V5.6.1 Baseline):
 * 1. Permanent Hall Ticket Number (Admin-only assignment, Exam Controller read-only).
 * 2. Internal PASS/FAIL/ABSENT tracking only (hidden from students; official results live externally).
 * 3. Re-evaluation OFF by default (Admin-only toggle, no payment workflow).
 */

export type InternalExamOutcome = 'pass' | 'fail' | 'absent';

export function normalizePermanentHtn(raw: string | null | undefined): string {
  return String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

export function validatePermanentHtn(raw: string | null | undefined): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizePermanentHtn(raw);
  if (!normalized) {
    return { valid: true, normalized: '' };
  }
  if (normalized.length < 3 || normalized.length > 32) {
    return { valid: false, normalized, error: 'Hall Ticket Number must be between 3 and 32 characters.' };
  }
  if (!/^[A-Z0-9\-_/]+$/.test(normalized)) {
    return { valid: false, normalized, error: 'Hall Ticket Number may only contain letters, digits, hyphens (-), underscores (_), or slashes (/).' };
  }
  return { valid: true, normalized };
}

export function getCanonicalHtn(sp?: { permanent_htn?: string | null; roll_no?: string | null } | null): string {
  const perm = normalizePermanentHtn(sp?.permanent_htn);
  if (perm && perm !== '—' && perm !== '-') return perm;
  const roll = normalizePermanentHtn(sp?.roll_no);
  if (roll && roll !== '—' && roll !== '-') return roll;
  return '';
}

export function resolveStudentHallTicketNo(params: {
  permanentHtn?: string | null;
  existingTicketNo?: string | null;
  rollNo?: string | null;
  fallbackId?: string;
}): string {
  const perm = normalizePermanentHtn(params.permanentHtn);
  if (perm && perm !== '—' && perm !== '-') return perm;

  const cleanRoll = normalizePermanentHtn(params.rollNo);
  if (cleanRoll && cleanRoll !== '—' && cleanRoll !== '-') return cleanRoll;

  const existing = normalizePermanentHtn(params.existingTicketNo);
  if (existing && existing !== '—' && existing !== '-' && !existing.startsWith('HT-')) return existing;

  return '';
}

export function canAssignPermanentHtn(role?: string | null): boolean {
  return role === 'admin';
}

export function canToggleRevaluation(role?: string | null): boolean {
  return role === 'admin';
}

export function buildInternalPassFailPayload(params: {
  status: InternalExamOutcome;
  maxMarks?: number;
  passMarks?: number;
}): {
  status: InternalExamOutcome;
  internal_marks: null;
  external_marks: null;
  marks_obtained: null;
  max_marks: number;
  pass_marks: number;
  grade_letter: 'PASS' | 'FAIL' | 'AB';
  grade_point: number;
} {
  const gradeMap: Record<InternalExamOutcome, 'PASS' | 'FAIL' | 'AB'> = {
    pass: 'PASS',
    fail: 'FAIL',
    absent: 'AB',
  };
  return {
    status: params.status,
    internal_marks: null,
    external_marks: null,
    marks_obtained: null,
    max_marks: Number(params.maxMarks ?? 100),
    pass_marks: Number(params.passMarks ?? 40),
    grade_letter: gradeMap[params.status],
    grade_point: 0,
  };
}
