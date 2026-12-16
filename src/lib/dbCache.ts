import { supabase } from './supabase';

const CACHE_PREFIX = 'erp_db_cache_v1_';
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CacheEntry<T> {
  ts: number;
  data: T;
}

export function getCachedItem<T>(key: string, ttlMs = DEFAULT_TTL_MS): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > ttlMs) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedItem<T>(key: string, data: T): void {
  try {
    const entry: CacheEntry<T> = { ts: Date.now(), data };
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors (e.g. private browsing)
  }
}

export function invalidateDbCache(keys?: string[]): void {
  try {
    if (!keys || keys.length === 0) {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(CACHE_PREFIX))
        .forEach((k) => localStorage.removeItem(k));
      return;
    }
    keys.forEach((k) => localStorage.removeItem(CACHE_PREFIX + k));
  } catch {
    // ignore
  }
}

export interface CachedErpBranding {
  college_name: string;
  college_subtitle: string;
  college_address: string;
  college_website: string;
  college_tagline: string;
  college_description: string;
  college_logo_data: string;
  principal_sign_data: string;
  college_stamp_data: string;
  coe_sign_data: string;
  default_exam_instructions: string;
  hall_ticket_template: any;
  fee_portal_url: string;
}

/**
 * Fetches erp_settings branding once per 30 minutes per browser to cut
 * Supabase Free Tier egress by >80% (avoids re-downloading base64 logos/stamps).
 */
export async function fetchCachedErpBranding(forceRefresh = false): Promise<CachedErpBranding | null> {
  if (!forceRefresh) {
    const cached = getCachedItem<CachedErpBranding>('erp_branding');
    if (cached) return cached;
  }
  const { data } = await supabase
    .from('erp_settings')
    .select(
      'college_name, college_subtitle, college_address, college_website, college_tagline, college_description, college_logo_data, principal_sign_data, college_stamp_data, coe_sign_data, default_exam_instructions, hall_ticket_template, fee_portal_url'
    )
    .eq('id', 1)
    .maybeSingle();

  if (!data) return null;
  const normalized: CachedErpBranding = {
    college_name: data.college_name || 'College ERP',
    college_subtitle: data.college_subtitle || '',
    college_address: data.college_address || '',
    college_website: data.college_website || '',
    college_tagline: data.college_tagline || '',
    college_description: data.college_description || '',
    college_logo_data: data.college_logo_data || '',
    principal_sign_data: data.principal_sign_data || '',
    college_stamp_data: data.college_stamp_data || '',
    coe_sign_data: data.coe_sign_data || '',
    default_exam_instructions: data.default_exam_instructions || '',
    hall_ticket_template: data.hall_ticket_template || null,
    fee_portal_url: data.fee_portal_url || '',
  };
  setCachedItem('erp_branding', normalized);
  return normalized;
}

export async function fetchCachedPublicBranding(): Promise<Record<string, string> | null> {
  const cached = getCachedItem<Record<string, string>>('public_branding');
  if (cached) return cached;
  const { data } = await supabase.rpc('get_public_college_branding');
  if (data && typeof data === 'object') {
    setCachedItem('public_branding', data as Record<string, string>);
    return data as Record<string, string>;
  }
  return null;
}
