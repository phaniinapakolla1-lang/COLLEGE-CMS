export interface OnboardingStudentDraft {
  fullName: string;
  email: string;
  password: string;
  rollNo: string;
  mobile?: string;
  admissionYear?: string;
}

export interface OnboardingValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail?: string;
  normalizedRollNo?: string;
  admissionYearNum?: number;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateOnboardingStudentInput(draft: OnboardingStudentDraft): OnboardingValidationResult {
  const fullName = draft.fullName.trim();
  const email = draft.email.trim().toLowerCase();
  const password = draft.password || '';
  const rollNo = draft.rollNo.trim();

  if (fullName.length < 2) {
    return { valid: false, error: 'Student Full Name is required (at least 2 characters).' };
  }
  if (!EMAIL_RE.test(email)) {
    return { valid: false, error: 'Enter a valid student Email ID.' };
  }
  if (password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  if (!rollNo) {
    return { valid: false, error: 'Roll Number is required for student accounts.' };
  }

  const currentYear = new Date().getFullYear();
  let admissionYearNum = currentYear;
  if (draft.admissionYear && draft.admissionYear.trim()) {
    const parsed = Number(draft.admissionYear.trim());
    if (!Number.isInteger(parsed) || parsed < 2000 || parsed > currentYear + 2) {
      return { valid: false, error: `Admission Year must be between 2000 and ${currentYear + 2}.` };
    }
    admissionYearNum = parsed;
  }

  return {
    valid: true,
    normalizedEmail: email,
    normalizedRollNo: rollNo,
    admissionYearNum,
  };
}

export function generateTemporaryPassword(length = 10): string {
  const safeLen = Math.max(8, Math.min(20, length));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    symbols[Math.floor(Math.random() * symbols.length)],
  ];
  while (chars.length < safeLen) {
    chars.push(all[Math.floor(Math.random() * all.length)]);
  }
  return chars.sort(() => Math.random() - 0.5).join('');
}
