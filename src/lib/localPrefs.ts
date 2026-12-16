export type ThemeMode = 'light' | 'dark' | 'glass-dark' | 'liquid-glass-dark';
export type WallpaperToneMode = 'auto' | 'light' | 'dark';

export interface AccessibilityPrefs {
  fontScale: number; // 90, 100, 115, 130
  readerMode: boolean;
  highContrast: boolean;
}

export function setCookie(name: string, value: string, days = 30) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const sec = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${sec}`;
}

export function getCookie(name: string): string {
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return '';
}

export function deleteCookie(name: string) {
  document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

const WALLPAPER_KEY = 'erp-custom-wallpaper';
const WALLPAPER_COOKIE = 'erp_wallpaper_url';
const WALLPAPER_BLUR_KEY = 'erp-wallpaper-blur';
const WALLPAPER_TONE_KEY = 'erp-wallpaper-tone';
const WALLPAPER_DETECTED_KEY = 'erp-wallpaper-detected-tone';
const GLASS_VIS_KEY = 'erp-glass-visibility';
const GLASS_VIS_COOKIE = 'erp_glass_vis';
const A11Y_KEY = 'erp-a11y-prefs';

export function loadLocalWallpaper(): string {
  return localStorage.getItem(WALLPAPER_KEY) || getCookie(WALLPAPER_COOKIE) || '';
}

export function loadWallpaperBlur(): number {
  const raw = localStorage.getItem(WALLPAPER_BLUR_KEY);
  const n = Number(raw);
  return raw !== null && Number.isFinite(n) && n >= 0 && n <= 16 ? Math.round(n) : 2;
}

export function saveWallpaperBlur(px: number) {
  const clamped = Math.max(0, Math.min(16, Math.round(px)));
  localStorage.setItem(WALLPAPER_BLUR_KEY, String(clamped));
  document.documentElement.style.setProperty('--wallpaper-blur', `${clamped}px`);
}

export function loadWallpaperToneMode(): WallpaperToneMode {
  const v = localStorage.getItem(WALLPAPER_TONE_KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export function saveWallpaperToneMode(mode: WallpaperToneMode) {
  localStorage.setItem(WALLPAPER_TONE_KEY, mode);
  applyWallpaperToneToDom();
}

export function applyWallpaperToneToDom() {
  const hasWp = Boolean(loadLocalWallpaper());
  if (!hasWp) {
    document.documentElement.removeAttribute('data-wallpaper-tone');
    return;
  }
  const pref = loadWallpaperToneMode();
  const detected = localStorage.getItem(WALLPAPER_DETECTED_KEY) === 'light' ? 'light' : 'dark';
  const effective = pref === 'auto' ? detected : pref;
  document.documentElement.setAttribute('data-wallpaper-tone', effective);
}

/** Sample average brightness of an image on an offscreen canvas to determine whether text should be dark (light wallpaper) or light (dark wallpaper). */
export function detectWallpaperTone(urlOrDataUrl: string): Promise<'light' | 'dark'> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve('dark');
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve('dark'); return; }
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        let sum = 0;
        const pxCount = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
        const avg = sum / pxCount;
        resolve(avg >= 145 ? 'light' : 'dark');
      } catch {
        resolve('dark');
      }
    };
    img.src = urlOrDataUrl;
  });
}

export function saveLocalWallpaper(urlOrDataUrl: string) {
  const val = urlOrDataUrl.trim();
  if (!val) {
    localStorage.removeItem(WALLPAPER_KEY);
    localStorage.removeItem(WALLPAPER_DETECTED_KEY);
    deleteCookie(WALLPAPER_COOKIE);
    applyWallpaperToDom('');
    return;
  }
  localStorage.setItem(WALLPAPER_KEY, val);
  if (val.length < 2000 && !val.startsWith('data:')) {
    setCookie(WALLPAPER_COOKIE, val, 60);
  } else {
    deleteCookie(WALLPAPER_COOKIE);
  }
  applyWallpaperToDom(val);
  void detectWallpaperTone(val).then((tone) => {
    localStorage.setItem(WALLPAPER_DETECTED_KEY, tone);
    applyWallpaperToneToDom();
  });
}

export function applyWallpaperToDom(val: string) {
  document.documentElement.style.setProperty('--wallpaper-blur', `${loadWallpaperBlur()}px`);
  document.documentElement.removeAttribute('data-wallpaper-kind');
  if (val) {
    document.documentElement.style.setProperty('--erp-wallpaper', `url("${val.replace(/"/g, '\\"')}")`);
    document.documentElement.setAttribute('data-has-wallpaper', 'true');
    applyWallpaperToneToDom();
  } else {
    document.documentElement.style.removeProperty('--erp-wallpaper');
    document.documentElement.removeAttribute('data-has-wallpaper');
    document.documentElement.removeAttribute('data-wallpaper-tone');
  }
}

/** Glass visibility control from -150% (ultra transparent) to +150% (heavily frosted/opaque). */
export function loadGlassVisibility(): number {
  const raw = localStorage.getItem(GLASS_VIS_KEY) ?? getCookie(GLASS_VIS_COOKIE);
  const n = Number(raw);
  if (Number.isFinite(n) && n >= -150 && n <= 150) return Math.round(n);
  return 0;
}

export function saveGlassVisibility(val: number) {
  const clamped = Math.max(-150, Math.min(150, Math.round(val)));
  localStorage.setItem(GLASS_VIS_KEY, String(clamped));
  setCookie(GLASS_VIS_COOKIE, String(clamped), 60);
  applyGlassVisibilityToDom(clamped);
}

export function applyGlassVisibilityToDom(val: number) {
  const clamped = Math.max(-150, Math.min(150, Math.round(val)));
  const t = (clamped + 150) / 300;
  // Keeps wallpaper clarity crisp at lower values while letting users frost more up to +150%
  const surfaceAlpha = (0.12 + t * 0.78).toFixed(3);
  const altAlpha = (0.08 + t * 0.68).toFixed(3);
  const blurPx = `${Math.round(1 + t * 14)}px`;
  document.documentElement.style.setProperty('--glass-surface-alpha', surfaceAlpha);
  document.documentElement.style.setProperty('--glass-alt-alpha', altAlpha);
  document.documentElement.style.setProperty('--glass-blur', blurPx);
}

/** Reader & Viewer Accessibility preferences (saved on device). */
export function loadAccessibilityPrefs(): AccessibilityPrefs {
  try {
    const raw = localStorage.getItem(A11Y_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        fontScale: [90, 100, 115, 130].includes(Number(parsed.fontScale)) ? Number(parsed.fontScale) : 100,
        readerMode: Boolean(parsed.readerMode),
        highContrast: Boolean(parsed.highContrast),
      };
    }
  } catch { /* ignore */ }
  return { fontScale: 100, readerMode: false, highContrast: false };
}

export function saveAccessibilityPrefs(prefs: AccessibilityPrefs) {
  localStorage.setItem(A11Y_KEY, JSON.stringify(prefs));
  applyAccessibilityToDom(prefs);
}

export function applyAccessibilityToDom(prefs: AccessibilityPrefs) {
  document.documentElement.style.fontSize = `${prefs.fontScale}%`;
  if (prefs.readerMode) document.documentElement.setAttribute('data-reader-mode', 'true');
  else document.documentElement.removeAttribute('data-reader-mode');
  if (prefs.highContrast) document.documentElement.setAttribute('data-high-contrast', 'true');
  else document.documentElement.removeAttribute('data-high-contrast');
}

/** Resize & compress a user-selected local image file so it fits comfortably in browser localStorage (never uploaded to server). */
export function compressImageFileToDataUrl(file: File, maxWidth = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const nameLower = (file.name || '').toLowerCase();
    const typeLower = (file.type || '').toLowerCase();
    const isDirectFormat =
      typeLower === 'image/svg+xml' ||
      typeLower === 'image/gif' ||
      typeLower === 'image/x-icon' ||
      typeLower === 'image/vnd.microsoft.icon' ||
      /\.(svg|gif|ico)$/.test(nameLower);

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl) {
        reject(new Error('Empty image file.'));
        return;
      }
      // Keep SVG, animated GIF, and ICO directly so vector quality and animations are never lost
      if (isDirectFormat) {
        if (file.size > 3 * 1024 * 1024) {
          reject(new Error('SVG/GIF/ICO file is too large (max 3 MB).'));
          return;
        }
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => {
        // Fallback for formats the browser canvas cannot decode directly (e.g. HEIC/TIFF/AVIF on older browsers)
        if (file.size <= 3 * 1024 * 1024) {
          resolve(rawDataUrl);
        } else {
          reject(new Error('This image format is not supported by your browser above 3 MB. Try PNG, JPG, or WebP.'));
        }
      };
      img.onload = () => {
        const natW = img.naturalWidth || img.width || maxWidth;
        const natH = img.naturalHeight || img.height || maxWidth;
        const scale = natW > 0 ? Math.min(1, maxWidth / natW) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(natW * scale));
        canvas.height = Math.max(1, Math.round(natH * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        const keepPng =
          typeLower === 'image/png' ||
          typeLower === 'image/webp' ||
          typeLower === 'image/avif' ||
          typeLower === 'image/bmp' ||
          /\.(png|webp|avif|bmp)$/.test(nameLower) ||
          maxWidth <= 600;
        if (!keepPng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          resolve(keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}


export interface ThemeAccentPrefs {
  color1: string;
  color2: string;
  isMix: boolean;
  label: string;
}

export const ACCENT_SOLID_PRESETS: Array<{ label: string; color1: string }> = [
  { label: 'Royal Blue', color1: '#2563eb' },
  { label: 'Violet', color1: '#7c3aed' },
  { label: 'Emerald', color1: '#059669' },
  { label: 'Crimson', color1: '#e11d48' },
  { label: 'Sunset', color1: '#ea580c' },
  { label: 'Amber Gold', color1: '#d97706' },
  { label: 'Ocean Teal', color1: '#0d9488' },
  { label: 'Indigo', color1: '#4f46e5' },
  { label: 'Sky Blue', color1: '#0284c7' },
  { label: 'Rose Pink', color1: '#f43f5e' },
  { label: 'Cyan', color1: '#0891b2' },
  { label: 'Fuchsia', color1: '#c026d3' },
  { label: 'Lime', color1: '#65a30d' },
  { label: 'Pure Black', color1: '#0f172a' },
];

export const ACCENT_MIX_PRESETS: Array<{ label: string; color1: string; color2: string }> = [
  { label: 'Aurora', color1: '#2563eb', color2: '#7c3aed' },
  { label: 'Sunset Glow', color1: '#ec4899', color2: '#f97316' },
  { label: 'Ocean Breeze', color1: '#0284c7', color2: '#10b981' },
  { label: 'Royal Berry', color1: '#7c3aed', color2: '#e11d48' },
  { label: 'Cyber Mint', color1: '#06b6d4', color2: '#6366f1' },
  { label: 'Golden Flame', color1: '#f59e0b', color2: '#ef4444' },
  { label: 'Neon Violet', color1: '#a855f7', color2: '#ec4899' },
  { label: 'Forest Mint', color1: '#059669', color2: '#84cc16' },
  { label: 'Midnight Sky', color1: '#1e3a8a', color2: '#0284c7' },
  { label: 'Obsidian Gold', color1: '#111827', color2: '#d97706' },
];

export const FONT_OPTIONS: Array<{ id: string; label: string; family: string }> = [
  { id: 'jakarta', label: 'Plus Jakarta Sans (Default)', family: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" },
  { id: 'inter', label: 'Inter (Modern UI)', family: "'Inter', system-ui, sans-serif" },
  { id: 'poppins', label: 'Poppins (Geometric)', family: "'Poppins', system-ui, sans-serif" },
  { id: 'roboto', label: 'Roboto (Classic)', family: "'Roboto', system-ui, sans-serif" },
  { id: 'nunito', label: 'Nunito (Soft Rounded)', family: "'Nunito', system-ui, sans-serif" },
  { id: 'space', label: 'Space Grotesk (Tech)', family: "'Space Grotesk', system-ui, sans-serif" },
  { id: 'merriweather', label: 'Merriweather (Serif)', family: "'Merriweather', Georgia, serif" },
  { id: 'mono', label: 'JetBrains Mono (Code)', family: "'JetBrains Mono', ui-monospace, monospace" },
];

const ACCENT_KEY = 'erp_accent_prefs_v1';
const FONT_KEY = 'erp_font_pref_v1';

export const DEFAULT_ACCENT_PREFS: ThemeAccentPrefs = {
  color1: '#2563eb',
  color2: '#7c3aed',
  isMix: false,
  label: 'Royal Blue',
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return `rgba(37, 99, 235, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isHexLight(hex: string): boolean {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum >= 150;
}

export function loadAccentPrefs(): ThemeAccentPrefs {
  try {
    const raw = localStorage.getItem(ACCENT_KEY);
    if (!raw) return DEFAULT_ACCENT_PREFS;
    return { ...DEFAULT_ACCENT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ACCENT_PREFS;
  }
}

export function applyAccentToDom(prefs: ThemeAccentPrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const c1 = prefs.color1 || '#2563eb';
  const c2 = prefs.isMix ? (prefs.color2 || '#7c3aed') : c1;
  root.style.setProperty('--primary', c1);
  root.style.setProperty('--primary-hover', c2);
  root.style.setProperty('--primary-soft', hexToRgba(c1, 0.14));
  root.style.setProperty(
    '--primary-gradient',
    prefs.isMix ? `linear-gradient(135deg, ${c1}, ${c2})` : c1
  );
  root.setAttribute('data-accent-mix', prefs.isMix ? 'true' : 'false');
}

export function saveAccentPrefs(prefs: ThemeAccentPrefs): void {
  try {
    localStorage.setItem(ACCENT_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  applyAccentToDom(prefs);
}

export function loadFontPref(): string {
  try {
    return localStorage.getItem(FONT_KEY) || 'jakarta';
  } catch {
    return 'jakarta';
  }
}

export function applyFontToDom(fontId: string): void {
  if (typeof document === 'undefined') return;
  const found = FONT_OPTIONS.find((f) => f.id === fontId) || FONT_OPTIONS[0];
  document.documentElement.style.setProperty('--font-sans', found.family);
  document.body.style.fontFamily = found.family;
}

export function saveFontPref(fontId: string): void {
  try {
    localStorage.setItem(FONT_KEY, fontId);
  } catch {
    // ignore
  }
  applyFontToDom(fontId);
}

/* === Side Panel (Sidebar) Separate Color & Glass Preferences (Never shows wallpaper behind it) === */
export interface SidebarPrefs {
  bgColor: string;
  textColor: string; // '' means auto high-contrast from bgColor
  glassEnabled: boolean;
  label: string;
}

export const SIDEBAR_COLOR_PRESETS: Array<{ label: string; bgColor: string }> = [
  { label: 'Midnight Navy', bgColor: '#0f172a' },
  { label: 'Pure Black', bgColor: '#000000' },
  { label: 'Obsidian', bgColor: '#111827' },
  { label: 'Royal Indigo', bgColor: '#1e1b4b' },
  { label: 'Deep Emerald', bgColor: '#052e16' },
  { label: 'Burgundy', bgColor: '#2b0c16' },
  { label: 'Ocean Deep', bgColor: '#082f49' },
  { label: 'Slate Steel', bgColor: '#1e293b' },
  { label: 'Crisp White', bgColor: '#ffffff' },
  { label: 'Soft Ice', bgColor: '#f1f5f9' },
];

export const DEFAULT_SIDEBAR_PREFS: SidebarPrefs = {
  bgColor: '#0f172a',
  textColor: '',
  glassEnabled: true,
  label: 'Midnight Navy',
};

const SIDEBAR_PREFS_KEY = 'erp_sidebar_prefs_v1';

export function loadSidebarPrefs(): SidebarPrefs {
  try {
    const raw = localStorage.getItem(SIDEBAR_PREFS_KEY);
    if (!raw) return DEFAULT_SIDEBAR_PREFS;
    return { ...DEFAULT_SIDEBAR_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SIDEBAR_PREFS;
  }
}

export function applySidebarToDom(prefs: SidebarPrefs): void {
  if (typeof document === 'undefined') return;
  const rootEl = document.documentElement;
  const bg = prefs.bgColor || '#0f172a';
  const lightBg = isHexLight(bg);
  const autoText = lightBg ? '#0f172a' : '#f8fafc';
  const autoMuted = lightBg ? '#475569' : '#cbd5e1';
  const effText = prefs.textColor?.trim() || autoText;
  const effMuted = prefs.textColor?.trim() ? hexToRgba(prefs.textColor.trim(), 0.75) : autoMuted;

  rootEl.setAttribute('data-sidebar-custom', 'true');
  rootEl.setAttribute('data-sidebar-tone', lightBg ? 'light' : 'dark');
  rootEl.setAttribute('data-sidebar-glass', prefs.glassEnabled ? 'true' : 'false');
  rootEl.style.setProperty('--sidebar-bg-solid', bg);
  rootEl.style.setProperty(
    '--sidebar-bg',
    prefs.glassEnabled
      ? `linear-gradient(170deg, ${hexToRgba(lightBg ? '#ffffff' : '#ffffff', lightBg ? 0.55 : 0.10)} 0%, ${bg} 36%, ${bg} 100%)`
      : bg
  );
  rootEl.style.setProperty('--sidebar-text', effText);
  rootEl.style.setProperty('--sidebar-text-muted', effMuted);
  rootEl.style.setProperty('--sidebar-border', lightBg ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.16)');
}

export function saveSidebarPrefs(prefs: SidebarPrefs): void {
  try {
    localStorage.setItem(SIDEBAR_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  applySidebarToDom(prefs);
}

/* === Custom Text Color & Card Surface Preferences === */
export type CardSurfaceMode = 'auto' | 'light-glass' | 'dark-glass' | 'pure-white' | 'pure-black' | 'custom';

export interface CustomTextColorPrefs {
  enabled: boolean;
  primary: string;
  muted: string;
  textShadow: boolean;
  surfaceMode: CardSurfaceMode;
  surfaceColor: string;
  label: string;
}

export const TEXT_COLOR_PRESETS: Array<{ label: string; enabled: boolean; primary: string; muted: string; textShadow: boolean }> = [
  { label: 'Auto (Theme)', enabled: false, primary: '#f8fafc', muted: '#cbd5e1', textShadow: false },
  { label: 'Pure White', enabled: true, primary: '#ffffff', muted: '#e2e8f0', textShadow: true },
  { label: 'Soft Snow', enabled: true, primary: '#f1f5f9', muted: '#cbd5e1', textShadow: true },
  { label: 'Warm Ivory', enabled: true, primary: '#fef9c3', muted: '#fde68a', textShadow: true },
  { label: 'Bright Gold', enabled: true, primary: '#fde047', muted: '#fef08a', textShadow: true },
  { label: 'Ice Cyan', enabled: true, primary: '#bae6fd', muted: '#e0f2fe', textShadow: true },
  { label: 'Mint Glow', enabled: true, primary: '#a7f3d0', muted: '#d1fae5', textShadow: true },
  { label: 'Soft Rose', enabled: true, primary: '#fecdd3', muted: '#ffe4e6', textShadow: true },
  { label: 'Pure Black', enabled: true, primary: '#000000', muted: '#262626', textShadow: false },
  { label: 'Deep Ink', enabled: true, primary: '#0f172a', muted: '#334155', textShadow: false },
  { label: 'Charcoal', enabled: true, primary: '#1e293b', muted: '#475569', textShadow: false },
  { label: 'Deep Navy', enabled: true, primary: '#0c1f4a', muted: '#1e3a8a', textShadow: false },
];

export const DEFAULT_TEXT_COLOR_PREFS: CustomTextColorPrefs = {
  enabled: false,
  primary: '#ffffff',
  muted: '#e2e8f0',
  textShadow: true,
  surfaceMode: 'auto',
  surfaceColor: '#ffffff',
  label: 'Auto (Theme)',
};

const TEXT_COLOR_KEY = 'erp_custom_text_color_v1';

export function loadTextColorPrefs(): CustomTextColorPrefs {
  try {
    const raw = localStorage.getItem(TEXT_COLOR_KEY);
    if (!raw) return DEFAULT_TEXT_COLOR_PREFS;
    return { ...DEFAULT_TEXT_COLOR_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_TEXT_COLOR_PREFS;
  }
}

export function applyTextColorToDom(prefs: CustomTextColorPrefs): void {
  if (typeof document === 'undefined') return;
  const rootEl = document.documentElement;
  if (prefs.enabled && prefs.primary) {
    rootEl.setAttribute('data-custom-text', 'true');
    rootEl.style.setProperty('--custom-text', prefs.primary);
    rootEl.style.setProperty('--custom-text-muted', prefs.muted || prefs.primary);
    const darkText = !isHexLight(prefs.primary);
    rootEl.setAttribute('data-custom-text-tone', darkText ? 'dark' : 'light');
    if (prefs.textShadow) {
      rootEl.setAttribute('data-text-shadow', 'true');
    } else {
      rootEl.removeAttribute('data-text-shadow');
    }
  } else {
    rootEl.removeAttribute('data-custom-text');
    rootEl.removeAttribute('data-custom-text-tone');
    rootEl.removeAttribute('data-text-shadow');
    rootEl.style.removeProperty('--custom-text');
    rootEl.style.removeProperty('--custom-text-muted');
  }

  const sMode = prefs.surfaceMode || 'auto';
  if (sMode !== 'auto') {
    rootEl.setAttribute('data-surface-mode', sMode);
    if (sMode === 'custom' && prefs.surfaceColor) {
      rootEl.style.setProperty('--custom-surface-bg', hexToRgba(prefs.surfaceColor, 0.84));
      rootEl.style.setProperty('--custom-surface-solid', prefs.surfaceColor);
    } else {
      rootEl.style.removeProperty('--custom-surface-bg');
      rootEl.style.removeProperty('--custom-surface-solid');
    }
  } else {
    rootEl.removeAttribute('data-surface-mode');
    rootEl.style.removeProperty('--custom-surface-bg');
    rootEl.style.removeProperty('--custom-surface-solid');
  }
}

export function saveTextColorPrefs(prefs: CustomTextColorPrefs): void {
  try {
    localStorage.setItem(TEXT_COLOR_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  applyTextColorToDom(prefs);
}

export interface LiquidGlassPrefs {
  specularShimmer: boolean;
  fluidHover: boolean;
  auroraGlow: boolean;
  refractionBlur: number; // 6 to 34 px
  saturation: number;     // 120 to 240 %
}

export const DEFAULT_LIQUID_GLASS_PREFS: LiquidGlassPrefs = {
  specularShimmer: true,
  fluidHover: true,
  auroraGlow: true,
  refractionBlur: 20,
  saturation: 195,
};

const LIQUID_GLASS_KEY = 'erp_liquid_glass_prefs_v1';

export function loadLiquidGlassPrefs(): LiquidGlassPrefs {
  try {
    const raw = localStorage.getItem(LIQUID_GLASS_KEY);
    if (!raw) return DEFAULT_LIQUID_GLASS_PREFS;
    const parsed = JSON.parse(raw);
    return {
      specularShimmer: typeof parsed.specularShimmer === 'boolean' ? parsed.specularShimmer : true,
      fluidHover: typeof parsed.fluidHover === 'boolean' ? parsed.fluidHover : true,
      auroraGlow: typeof parsed.auroraGlow === 'boolean' ? parsed.auroraGlow : true,
      refractionBlur: Number.isFinite(Number(parsed.refractionBlur))
        ? Math.max(6, Math.min(34, Math.round(Number(parsed.refractionBlur))))
        : 20,
      saturation: Number.isFinite(Number(parsed.saturation))
        ? Math.max(120, Math.min(240, Math.round(Number(parsed.saturation))))
        : 195,
    };
  } catch {
    return DEFAULT_LIQUID_GLASS_PREFS;
  }
}

export function applyLiquidGlassToDom(prefs: LiquidGlassPrefs): void {
  if (typeof document === 'undefined') return;
  const rootEl = document.documentElement;
  rootEl.setAttribute('data-liquid-shimmer', prefs.specularShimmer ? 'true' : 'false');
  rootEl.setAttribute('data-liquid-hover', prefs.fluidHover ? 'true' : 'false');
  rootEl.setAttribute('data-liquid-aurora', prefs.auroraGlow ? 'true' : 'false');
  rootEl.style.setProperty('--liquid-blur', `${Math.max(6, Math.min(34, Math.round(prefs.refractionBlur)))}px`);
  rootEl.style.setProperty('--liquid-saturation', `${Math.max(120, Math.min(240, Math.round(prefs.saturation)))}%`);
}

export function saveLiquidGlassPrefs(prefs: LiquidGlassPrefs): void {
  try {
    localStorage.setItem(LIQUID_GLASS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  applyLiquidGlassToDom(prefs);
}
