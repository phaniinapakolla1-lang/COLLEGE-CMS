import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { isDevMode, isSupabaseConfigured, supabase } from '../lib/supabase';
import { applyAccentToDom, applyAccessibilityToDom, applyFontToDom, applyGlassVisibilityToDom, applyLiquidGlassToDom, applySidebarToDom, applyTextColorToDom, applyWallpaperToDom, getCookie, loadAccentPrefs, loadAccessibilityPrefs, loadFontPref, loadGlassVisibility, loadLiquidGlassPrefs, loadLocalWallpaper, loadSidebarPrefs, loadTextColorPrefs, setCookie, ThemeMode } from '../lib/localPrefs';
import { Profile, UserRole } from '../types/erp';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  theme: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  signIn: (email: string, password: string, expectedRole?: UserRole) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  recovering: boolean;
  requestPasswordReset: (email: string) => Promise<void>;
  verifyRecoveryOtpAndReset: (identifier: string, otpCode: string, newPassword: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
}

const DEMO_PROFILES: Record<UserRole, Profile> = {
  admin: { id: 'demo-admin', full_name: 'College Admin', email: 'admin@college.edu', mobile: null, role: 'admin', status: 'approved', department_id: null },
  hod: { id: 'demo-hod', full_name: 'Prof. Rajesh Verma (HOD - CS)', email: 'hod.cs@college.edu', mobile: null, role: 'hod', status: 'approved', department_id: 'dept-cs' },
  faculty: { id: 'demo-faculty', full_name: 'Dr. Ananya Rao (Faculty)', email: 'ananya.rao@college.edu', mobile: null, role: 'faculty', status: 'approved', department_id: 'dept-cs' },
  student: { id: 'demo-student', full_name: 'Aarav Sharma (Roll 101)', email: 'aarav.101@college.edu', mobile: null, role: 'student', status: 'approved', department_id: 'dept-cs' },
  exam_controller: { id: 'demo-exam', full_name: 'Dr. Vikram Nair (Controller of Examinations)', email: 'coe@college.edu', mobile: null, role: 'exam_controller', status: 'approved', department_id: null },
  onboarding_staff: { id: 'demo-onboarding', full_name: 'Kiran Desai (Onboarding Staff)', email: 'onboarding@college.edu', mobile: null, role: 'onboarding_staff', status: 'approved', department_id: null },
  technical_support: { id: 'demo-technical-support', full_name: 'Technical Support', email: 'support@college.edu', mobile: null, role: 'technical_support', status: 'approved', department_id: null },
};


async function invokeIdentifierAuth(body: Record<string, unknown>): Promise<any> {
  const { data, error } = await supabase.functions.invoke('auth-by-identifier', { body });
  if (error) {
    let message = 'Authentication service is temporarily unavailable. Please try again.';
    try {
      const response = (error as any).context;
      if (response instanceof Response) {
        const payload = await response.clone().json();
        if (typeof payload?.error === 'string' && payload.error.trim()) message = payload.error;
      }
    } catch {
      // Keep the generic message; do not expose provider internals.
    }
    throw new Error(message);
  }
  return data;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = (localStorage.getItem('erp-theme') || getCookie('erp_theme')) as ThemeMode;
    return ['light', 'dark', 'glass-dark', 'liquid-glass-dark'].includes(saved) ? saved : (saved === ('glass-light' as any) ? 'glass-dark' : 'light');
  });
  const checkingRoleRef = useRef(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('erp-theme', theme);
    setCookie('erp_theme', theme, 60);
  }, [theme]);

  useEffect(() => {
    applyWallpaperToDom(loadLocalWallpaper());
    applyGlassVisibilityToDom(loadGlassVisibility());
    applyAccessibilityToDom(loadAccessibilityPrefs());
    applyAccentToDom(loadAccentPrefs());
    applyFontToDom(loadFontPref());
    applyTextColorToDom(loadTextColorPrefs());
    applyLiquidGlassToDom(loadLiquidGlassPrefs());
    applySidebarToDom(loadSidebarPrefs());
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let alive = true;
    // Keep the same object identity when nothing changed, so pages that depend on `profile`
    // do not refetch (or reset forms) on every auth event such as a tab refocus.
    const applyProfile = (next: Profile | null) => {
      if (!alive) return;
      setProfile((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };

    const loadProfile = async (userId: string) => {
      if (checkingRoleRef.current) return;
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (error) {
        console.error('Failed to load profile', error);
        return; // keep the current profile on transient errors instead of logging the user out
      }
      if (alive && !checkingRoleRef.current) {
        applyProfile((data as Profile | null) || null);
      }
    };

    let settled = false;
    const finishLoading = () => {
      if (!settled) {
        settled = true;
        if (alive) setLoading(false);
      }
    };
    const safetyTimer = setTimeout(finishLoading, 27_000);

    supabase.auth.getSession()
      .then(async ({ data: { session }, error }) => {
        if (error || !session?.user) {
          applyProfile(null);
        } else {
          await loadProfile(session.user.id);
        }
      })
      .catch((err) => {
        console.error('Session bootstrap error', err);
        if (alive) applyProfile(null);
      })
      .finally(() => {
        clearTimeout(safetyTimer);
        finishLoading();
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      if (!session?.user) {
        applyProfile(null);
        return;
      }
      if (checkingRoleRef.current) return;
      // Do not await Supabase calls inside this callback (can deadlock the auth client).
      const uid = session.user.id;
      setTimeout(() => { void loadProfile(uid); }, 0);
    });

    return () => {
      alive = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string, expectedRole?: UserRole) => {
    if (!isSupabaseConfigured) {
      if (!isDevMode) throw new Error('Supabase is not configured. Contact your system administrator.');
      const matched = Object.values(DEMO_PROFILES).find((p) => p.email === email) || DEMO_PROFILES[expectedRole || 'faculty'];
      if (expectedRole && matched.role !== expectedRole) {
        throw new Error(`Access denied: This account is registered as ${matched.role.toUpperCase()}, not ${expectedRole.toUpperCase()}. Please use the ${matched.role.toUpperCase()} login portal.`);
      }
      setProfile(matched);
      return;
    }

    checkingRoleRef.current = true;
    try {
      const withTimeout = <T,>(promise: PromiseLike<T>, ms: number, msg: string): Promise<T> =>
        Promise.race([
          Promise.resolve(promise),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error(msg)), ms)),
        ]);

      let signedInUser: { id: string } | null = null;
      const identifier = email.trim();
      if (identifier.includes('@')) {
        const { data, error } = await withTimeout(
          supabase.auth.signInWithPassword({ email: identifier, password }),
          15000,
          'Sign-in timed out. Please check your internet connection and try again.'
        );
        if (error) throw error;
        signedInUser = data.user;
      } else {
        const authResult = await withTimeout(
          invokeIdentifierAuth({ action: 'login', identifier, password }),
          15000,
          'Sign-in timed out. Please check your internet connection and try again.'
        );
        if (!authResult?.access_token || !authResult?.refresh_token) {
          throw new Error('Invalid email, Roll Number or Hall Ticket Number, or password.');
        }
        const { data, error } = await withTimeout(
          supabase.auth.setSession({
            access_token: authResult.access_token,
            refresh_token: authResult.refresh_token,
          }),
          15000,
          'Could not establish your sign-in session. Please try again.'
        );
        if (error) throw error;
        signedInUser = data.user;
      }

      if (signedInUser) {
        const { data: prof, error: profErr } = await withTimeout(
          supabase.from('profiles').select('*').eq('id', signedInUser.id).maybeSingle(),
          12000,
          'Profile lookup timed out. Please refresh and try again.'
        );
        if (profErr) {
          await supabase.auth.signOut();
          throw new Error(`Profile load failed: ${profErr.message}`);
        }
        if (!prof) {
          await supabase.auth.signOut();
          throw new Error('Account exists in Auth, but no profile row was found in public.profiles.');
        }
        const loaded = prof as Profile;
        if (expectedRole && loaded.role !== expectedRole) {
          await supabase.auth.signOut();
          setProfile(null);
          throw new Error(
            `Access denied: This account is registered as ${loaded.role.toUpperCase()}, not ${expectedRole.toUpperCase()}. Please sign in through the ${loaded.role.toUpperCase()} login portal.`
          );
        }
        setProfile(loaded);
      }
    } finally {
      checkingRoleRef.current = false;
    }
  };

  const [recovering, setRecovering] = useState(false);

  const requestPasswordReset = async (identifier: string) => {
    if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
    const result = await invokeIdentifierAuth({
      action: 'password_reset',
      identifier: identifier.trim(),
      redirectTo: window.location.origin,
    });
    if (!result?.ok) throw new Error('Password reset is temporarily unavailable. Please try again.');
  };

  const verifyRecoveryOtpAndReset = async (identifier: string, otpCode: string, newPassword: string) => {
    if (!isSupabaseConfigured) throw new Error('System is not configured.');
    checkingRoleRef.current = true;
    try {
      await invokeIdentifierAuth({
        action: 'verify_reset_otp',
        identifier: identifier.trim(),
        token: otpCode.trim(),
        newPassword,
      });
      setProfile(null);
      setRecovering(false);
    } finally {
      checkingRoleRef.current = false;
    }
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    setRecovering(false);
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    if (!isSupabaseConfigured) {
      if (!isDevMode) throw new Error('Supabase is not configured. Contact your system administrator.');
      setProfile({ id: 'demo-pending', full_name: fullName, email, mobile: null, role: 'student', status: 'pending', department_id: null });
      return;
    }
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) throw error;
  };

  const signOut = async () => {
    if (isSupabaseConfigured) await supabase.auth.signOut();
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (!isSupabaseConfigured || !profile || profile.id.startsWith('demo-')) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', profile.id).maybeSingle();
    if (data) setProfile(data as Profile);
  };

  const switchDemoRole = (role: UserRole) => {
    if (!isDevMode) return;
    setProfile(DEMO_PROFILES[role]);
  };

  const setThemeMode = (mode: ThemeMode) => setTheme(mode);
  const toggleTheme = () => setTheme((prev) => {
    const order: ThemeMode[] = ['light', 'dark', 'glass-dark', 'liquid-glass-dark'];
    return order[(order.indexOf(prev) + 1) % order.length];
  });

  return (
    <AuthContext.Provider value={{ profile, loading, theme, setThemeMode, toggleTheme, signIn, signUp, signOut, refreshProfile, switchDemoRole, recovering, requestPasswordReset, verifyRecoveryOtpAndReset, updatePassword }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};