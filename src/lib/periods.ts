import { supabase } from './supabase';
import { getCachedItem, invalidateDbCache, setCachedItem } from './dbCache';

export interface Period { id: string; label: string; start: string; end: string }

// No institution-specific period times are assumed. Admin must configure these.
export const DEFAULT_PERIODS: Period[] = [];

/** Periods are stored in erp_settings.class_periods; period id == attendance slot_number. */
export async function fetchPeriods(): Promise<Period[]> {
  const cached = getCachedItem<Period[]>('class_periods');
  if (cached && cached.length > 0) return cached;
  const { data, error } = await supabase.from('erp_settings').select('class_periods').eq('id', 1).maybeSingle();
  if (error || !Array.isArray(data?.class_periods)) return DEFAULT_PERIODS;
  const list = (data!.class_periods as Period[]).map((p, i) => ({ ...p, id: String(i + 1) }));
  setCachedItem('class_periods', list);
  return list;
}

export async function savePeriods(periods: Period[]): Promise<string | null> {
  const renumbered = periods.map((p, i) => ({ ...p, id: String(i + 1) }));
  const { error: rpcErr } = await supabase.rpc('admin_save_periods', { p_periods: renumbered });
  if (!rpcErr) {
    invalidateDbCache(['class_periods']);
    return null;
  }
  // Fallback if migration 026 is not yet applied
  const { error } = await supabase.from('erp_settings').update({ class_periods: renumbered }).eq('id', 1);
  if (!error) invalidateDbCache(['class_periods']);
  return error ? error.message : null;
}
