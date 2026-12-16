export type EffectiveDeviceView = 'mobile' | 'tablet' | 'desktop';
export type DeviceViewMode = 'auto' | EffectiveDeviceView;

const STORAGE_KEY = 'college-erp-view-mode';

export function detectDeviceView(input?: {
  width?: number;
  userAgent?: string;
  maxTouchPoints?: number;
  coarsePointer?: boolean;
}): EffectiveDeviceView {
  const width =
    typeof input?.width === 'number'
      ? input.width
      : typeof window !== 'undefined'
      ? window.innerWidth
      : 1280;
  const ua = (
    input?.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  const maxTouchPoints =
    typeof input?.maxTouchPoints === 'number'
      ? input.maxTouchPoints
      : typeof navigator !== 'undefined'
      ? navigator.maxTouchPoints || 0
      : 0;
  const coarsePointer =
    typeof input?.coarsePointer === 'boolean'
      ? input.coarsePointer
      : typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;

  const isPhoneUA = /iphone|ipod|android.*mobile|windows phone|blackberry|opera mini|mobile/i.test(ua) && !/ipad|tablet/i.test(ua);
  const isTabletUA =
    /ipad|tablet|playbook|silk/i.test(ua) ||
    (/android/i.test(ua) && !/mobile/i.test(ua)) ||
    (/macintosh/i.test(ua) && maxTouchPoints > 1);

  if (width <= 768 || (isPhoneUA && width <= 860)) {
    return 'mobile';
  }
  if ((width > 768 && width <= 1024) || (isTabletUA && width <= 1280) || (coarsePointer && width <= 1100)) {
    return 'tablet';
  }
  return 'desktop';
}

export function loadDeviceViewMode(): DeviceViewMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'auto' || raw === 'mobile' || raw === 'tablet' || raw === 'desktop') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function resolveEffectiveView(mode: DeviceViewMode, detected?: EffectiveDeviceView): EffectiveDeviceView {
  if (mode === 'auto') {
    return detected || detectDeviceView();
  }
  return mode;
}

export function applyDeviceViewMode(mode: DeviceViewMode): {
  mode: DeviceViewMode;
  detected: EffectiveDeviceView;
  effective: EffectiveDeviceView;
} {
  const detected = detectDeviceView();
  const effective = resolveEffectiveView(mode, detected);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-view-mode', mode);
    root.setAttribute('data-effective-view', effective);
    root.setAttribute('data-detected-device', detected);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('erp-view-mode-changed', { detail: { mode, detected, effective } }));
  }
  return { mode, detected, effective };
}

let initialized = false;

export function initDeviceView(): () => void {
  const sync = () => {
    const currentMode = loadDeviceViewMode();
    applyDeviceViewMode(currentMode);
  };
  sync();
  if (typeof window === 'undefined' || initialized) {
    return () => {};
  }
  initialized = true;
  const onResize = () => {
    const currentMode = loadDeviceViewMode();
    if (currentMode === 'auto') {
      applyDeviceViewMode('auto');
    }
  };
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });
  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    initialized = false;
  };
}
