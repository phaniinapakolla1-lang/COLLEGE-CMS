import React, { useEffect, useState } from 'react';
import { Clock, Eye, EyeOff, GraduationCap, KeyRound, Lock, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { deleteCookie, getCookie, setCookie } from '../lib/localPrefs';
import { isDevMode, isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchCachedPublicBranding } from '../lib/dbCache';
import { UserRole } from '../types/erp';

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const LoginPage: React.FC = () => {
  const { profile, signIn, signUp, signOut, switchDemoRole, requestPasswordReset, verifyRecoveryOtpAndReset } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [identifier, setIdentifier] = useState(() => getCookie('erp_remember_email') || '');
  const [rememberMe, setRememberMe] = useState(() => Boolean(getCookie('erp_remember_email')));
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // OTP Password Reset states
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Dynamic College Branding on Login Page
  const [brandName, setBrandName] = useState('College ERP');
  const [brandSubtitle, setBrandSubtitle] = useState('College Academic Portal');
  const [brandAddress, setBrandAddress] = useState('');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [brandDescription, setBrandDescription] = useState('');

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    fetchCachedPublicBranding().then((data) => {
      if (data && typeof data === 'object') {
        const d = data as any;
        if (d.college_name) setBrandName(String(d.college_name));
        if (d.college_subtitle) setBrandSubtitle(String(d.college_subtitle));
        if (d.college_address) setBrandAddress(String(d.college_address));
        if (d.college_website) setBrandWebsite(String(d.college_website));
        if (d.college_logo_data) setBrandLogo(String(d.college_logo_data));
        const rawTag = String(d.college_tagline || '').trim();
        if (rawTag && !rawTag.startsWith('One unified portal for Students')) {
          setBrandTagline(rawTag);
        }
        const rawDesc = String(d.college_description || '').trim();
        if (rawDesc) setBrandDescription(rawDesc);
      }
    });
  }, []);

  // Hourly SMTP email limit state
  const [limitHit, setLimitHit] = useState<{ limit: number; retrySeconds: number } | null>(null);

  useEffect(() => {
    if (!limitHit || limitHit.retrySeconds <= 0) return;
    const timer = setInterval(() => {
      setLimitHit((prev) => {
        if (!prev || prev.retrySeconds <= 1) return null;
        return { ...prev, retrySeconds: prev.retrySeconds - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [Boolean(limitHit)]);

  if (profile && profile.status !== 'approved') {
    return (
      <div className="login-panel" style={{ minHeight: '100vh' }}>
        <div className="card" style={{ maxWidth: 440, width: '100%' }}>
          <span className="badge badge-warn" style={{ marginBottom: 10 }}>ACCOUNT {profile.status.toUpperCase()}</span>
          <h2 style={{ margin: '0 0 8px' }}>Awaiting Institutional Approval</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
            {profile.status === 'pending'
              ? 'Your application is queued for review by the College Administrator. You will gain portal access once approved.'
              : 'Your account is currently disabled or rejected. Please contact the College Administrator.'}
          </p>
          <button className="btn" onClick={signOut}>Back to Sign In</button>
        </div>
      </div>
    );
  }

  const checkHourlyLimit = async (eventType: 'signup' | 'password_reset', targetEmail: string): Promise<boolean> => {
    if (!isSupabaseConfigured) {
      setError('Email services are not configured. Registration and password-reset emails are temporarily unavailable.');
      return false;
    }
    const { data, error: rpcErr } = await supabase.rpc('check_and_log_smtp_limit', {
      p_event_type: eventType,
      p_email: targetEmail,
    });
    if (rpcErr || !data || typeof data.allowed !== 'boolean') {
      if (rpcErr?.code === '42501' || /permission denied/i.test(rpcErr?.message || '')) {
        setError('The secure email-limit service is not available to public signup/reset requests. No email was sent. Please contact the College Administrator.');
      } else {
        setError('We could not verify the email sending limit. For security, this request was not sent. Please try again shortly or contact the administrator.');
      }
      return false;
    }
    if (data.allowed === false) {
      setLimitHit({ limit: Number(data.limit || 150), retrySeconds: Number(data.retry_after_seconds || 3600) });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        if (rememberMe) setCookie('erp_remember_email', identifier.trim(), 30);
        else deleteCookie('erp_remember_email');
        await signIn(identifier, password);
      } else if (mode === 'register') {
        const ok = await checkHourlyLimit('signup', regEmail.trim());
        if (!ok) return;
        await signUp(regEmail.trim(), password, fullName.trim());
        setInfo('Application submitted! Check your email for verification, then wait for Administrator approval.');
        setFullName('');
        setRegEmail('');
        setPassword('');
      } else if (mode === 'reset') {
        if (!resetOtpSent) {
          if (!identifier.trim()) { setError('Enter your registered email or Hall Ticket Number first.'); return; }
          const ok = await checkHourlyLimit('password_reset', identifier.trim());
          if (!ok) return;
          await requestPasswordReset(identifier);
          setResetOtpSent(true);
          setInfo('A 6-digit OTP code has been sent to your email. Enter the code and your new password below.');
        } else {
          if (resetOtpCode.trim().length < 6) { setError('Enter the 6-digit OTP code from your email.'); return; }
          if (newPassword.length < 6) { setError('New password must be at least 6 characters.'); return; }
          if (newPassword !== confirmNewPassword) { setError('Passwords do not match.'); return; }
          await verifyRecoveryOtpAndReset(identifier, resetOtpCode, newPassword);
          setMode('login');
          setResetOtpSent(false);
          setResetOtpCode('');
          setNewPassword('');
          setConfirmNewPassword('');
          setPassword('');
          setInfo('Password reset successfully! You can now sign in with your new password.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-split">
      <section className="login-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="erp-logo-mark" style={{ background: brandLogo ? '#ffffff' : 'rgba(255,255,255,0.18)', overflow: 'hidden', padding: brandLogo ? 2 : 0 }}>
            {brandLogo ? <img src={brandLogo} alt={brandName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <GraduationCap size={21} />}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 18, lineHeight: 1.2 }}>{brandName}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>{brandSubtitle}</div>
          </div>
        </div>

        <div style={{ maxWidth: 480 }}>
          {brandLogo && (
            <div style={{ marginBottom: 18 }}>
              <img
                src={brandLogo}
                alt={brandName}
                style={{ maxHeight: 84, maxWidth: 220, objectFit: 'contain', background: 'rgba(255,255,255,0.94)', padding: '8px 14px', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.22)' }}
              />
            </div>
          )}
          <span style={{ display: 'inline-block', padding: '4px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.14)', fontSize: 12, fontWeight: 600, marginBottom: 14 }}>
            {brandSubtitle || 'Attendance · Assignments · Hall Tickets · Results'}
          </span>
          <h1 style={{ fontSize: 34, lineHeight: 1.18, margin: '0 0 14px', letterSpacing: '-0.025em' }}>
            {brandTagline || brandName}
          </h1>
          {brandDescription && (
            <p style={{ color: 'rgba(255,255,255,0.88)', fontSize: 15.5, lineHeight: 1.65, margin: '0 0 20px', whiteSpace: 'pre-line' }}>
              {brandDescription}
            </p>
          )}
          {(brandAddress || brandWebsite) && (
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>
              {brandAddress}{brandAddress && brandWebsite ? ' · ' : ''}{brandWebsite}
            </div>
          )}
        </div>

        <div />
      </section>

      <section className="login-panel">
        <div className="login-mobile-brand">
          {brandLogo ? (
            <img src={brandLogo} alt={brandName} style={{ maxHeight: 42, maxWidth: 140, objectFit: 'contain', borderRadius: 8 }} />
          ) : (
            <div className="erp-logo-mark" style={{ width: 34, height: 34 }}><GraduationCap size={18} /></div>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>{brandName}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{brandSubtitle || 'College ERP Portal'}</div>
          </div>
        </div>

        <div className="card login-card">
          <div className="login-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <div className="erp-logo-mark" style={{ width: 32, height: 32, flexShrink: 0 }}><GraduationCap size={17} /></div>
              <span style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' }}>College ERP</span>
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>
              <Lock size={12} /> SECURE PORTAL
            </span>
          </div>

          <div className="login-mode-tabs">
            <button
              type="button"
              className={`btn ${mode === 'login' ? 'btn-primary' : ''}`}
              onClick={() => { setMode('login'); setResetOtpSent(false); setError(''); setInfo(''); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn ${mode === 'register' ? 'btn-primary' : ''}`}
              onClick={() => { setMode('register'); setResetOtpSent(false); setError(''); setInfo(''); }}
            >
              <UserPlus size={14} /> Application Form
            </button>
          </div>

          <h2 style={{ fontSize: 21, margin: '0 0 4px' }}>
            {mode === 'login' ? 'Sign In to Your Account' : mode === 'register' ? 'New Registration Application' : 'Reset Password (OTP)'}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: '0 0 18px' }}>
            {mode === 'login'
              ? 'Use your registered email or Hall Ticket Number to sign in.'
              : mode === 'register'
              ? 'Submit your details to verify your email and request Admin approval.'
              : resetOtpSent
              ? 'Enter the 6-digit OTP sent to your email and choose a new password.'
              : 'Enter your email or Hall Ticket Number to receive a 6-digit OTP code.'}
          </p>

          {limitHit && (
            <div className="card" style={{ marginBottom: 14, padding: 14, borderColor: 'var(--warning)', background: 'var(--warning-soft)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--warning)', marginBottom: 6 }}>
                <Clock size={16} /> Hourly Email Limit Reached ({limitHit.limit}/hr)
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 13, lineHeight: 1.45 }}>
                Too many emails were sent in the last hour. Please <strong>sign in with an existing account</strong> or try again in{' '}
                <strong className="mono">{formatCountdown(limitHit.retrySeconds)}</strong>.
              </p>
              {mode !== 'login' && (
                <button type="button" className="btn btn-primary" style={{ padding: '5px 12px', fontSize: 12.5 }} onClick={() => setMode('login')}>
                  Switch to Sign In
                </button>
              )}
            </div>
          )}

          {info && <div className="badge badge-success" style={{ display: 'block', padding: 10, borderRadius: 8, marginBottom: 14, whiteSpace: 'normal', lineHeight: 1.4 }}>{info}</div>}
          {error && <div className="badge badge-danger" style={{ display: 'block', padding: 10, borderRadius: 8, marginBottom: 14, whiteSpace: 'normal', lineHeight: 1.4 }}>{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            {mode === 'register' && (
              <>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>Full Name *</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="e.g. Full Name" />
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>Registration Email *</label>
                  <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required placeholder="user1****@***.com" />
                </div>
              </>
            )}

            {(mode === 'login' || mode === 'reset') && (
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>Email or Hall Ticket Number</label>
                <input
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  disabled={mode === 'reset' && resetOtpSent}
                  required
                  placeholder="Email or Hall Ticket No."
                />
              </div>
            )}

            {mode === 'reset' && resetOtpSent && (
              <>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>6-Digit OTP Code *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={resetOtpCode}
                    onChange={(e) => setResetOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    required
                    placeholder="Enter 6-digit OTP"
                    style={{ letterSpacing: '0.2em', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>New Password *</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                  />
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>Confirm New Password *</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter new password"
                  />
                </div>
              </>
            )}

            {(mode === 'login' || mode === 'register') && (
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="••••••••"
                    style={{ paddingRight: 38 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me on this device</span>
              </label>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || ((mode === 'register' || (mode === 'reset' && !resetOtpSent)) && Boolean(limitHit))}
              style={{ padding: '10px 14px', marginTop: 4 }}
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Submit Application'
                : resetOtpSent
                ? 'Verify OTP & Reset Password'
                : 'Send 6-Digit OTP'}
            </button>
          </form>

          {mode === 'login' && (
            <div style={{ marginTop: 12, textAlign: 'center' }}>
              <button
                type="button"
                className="btn"
                style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 13 }}
                onClick={() => { setMode('reset'); setResetOtpSent(false); setError(''); setInfo(''); }}
              >
                <KeyRound size={14} /> Forgot password? (Reset via OTP)
              </button>
            </div>
          )}

          {mode === 'reset' && (
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center', gap: 12 }}>
              {resetOtpSent && (
                <button
                  type="button"
                  className="btn"
                  style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 13 }}
                  onClick={() => { setResetOtpSent(false); setResetOtpCode(''); setError(''); setInfo(''); }}
                >
                  Resend OTP
                </button>
              )}
              <button
                type="button"
                className="btn"
                style={{ border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: 13 }}
                onClick={() => { setMode('login'); setResetOtpSent(false); setError(''); setInfo(''); }}
              >
                Back to Sign In
              </button>
            </div>
          )}

          {isDevMode && (
            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em', marginBottom: 8 }}>
                QUICK PREVIEW (DEV ONLY)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {(['admin', 'hod', 'faculty', 'exam_controller', 'onboarding_staff', 'technical_support', 'student'] as UserRole[]).map((r) => (
                  <button key={r} type="button" className="btn" onClick={() => switchDemoRole(r)}>
                    Preview {r.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
