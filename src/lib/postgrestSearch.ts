/** Build a safe PostgREST OR filter for literal text searches.
 * Quotes protect commas/parentheses in user input from changing the filter grammar;
 * LIKE wildcards are escaped so searches behave as literal substring matches.
 */
export function buildStudentDirectorySearchFilter(value: string): string | null {
  const term = value.trim();
  if (!term) return null;
  const escaped = term
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
  const pattern = `"%${escaped}%"`;
  return `full_name.ilike.${pattern},email.ilike.${pattern},roll_no.ilike.${pattern}`;
}
