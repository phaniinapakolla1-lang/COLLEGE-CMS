/**
 * Defensive input helpers for the Admin Assignment Analytics data loader.
 * Supabase/PostgREST embedded relations can be objects or arrays, and API
 * results are treated as unknown until their shape has been normalized.
 */

export function normalizeRows<T = Record<string, unknown>>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') return [value as T];
  return [];
}

export function uniqueNonEmptyStrings(values: unknown[]): string[] {
  const unique = new Set<string>();
  values.forEach((value) => {
    if (typeof value === 'string' && value.trim()) unique.add(value);
  });
  return Array.from(unique);
}

/** Chunk a possibly malformed collection without calling .slice() on it. */
export function chunkValues<T>(value: unknown, size = 150): T[][] {
  const values = normalizeRows<T>(value);
  const chunkSize = Number.isFinite(size) && size > 0 ? Math.floor(size) : 150;
  const result: T[][] = [];

  for (let start = 0; start < values.length; start += chunkSize) {
    const chunk: T[] = [];
    const end = Math.min(start + chunkSize, values.length);
    for (let index = start; index < end; index += 1) {
      chunk.push(values[index]);
    }
    result.push(chunk);
  }

  return result;
}
