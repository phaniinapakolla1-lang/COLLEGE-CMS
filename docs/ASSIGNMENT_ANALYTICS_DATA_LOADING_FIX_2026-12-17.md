# Assignment Analytics Data-Loading Fix — 17 December 2026

## Reported symptom

The Admin Assignment Analytics page displayed an error during its initial load:

```text
((intermediate value)(intermediate value)(intermediate value) || []).slice is not a function
```

The failure occurred before assignment rows were mapped, leaving KPI totals at zero and disabling exports.

## Cause addressed

The page performed several chained collection operations while gathering IDs and paging related records. It assumed every API-derived value was already an array. That assumption was not enforced at the boundary, and the assignment relationship was read directly when preparing section and faculty ID lists even though PostgREST embeds may be represented as either an object or an array depending on the relationship shape.

The loader has been changed to normalize inputs before array operations:

- Array responses remain arrays.
- A single object response is normalized to a one-row array.
- Null, undefined and malformed non-object values normalize to an empty array.
- Section and faculty IDs are extracted from the normalized teaching-assignment relation.
- Chunking uses indexed reads and does not call `slice()` on an API-derived value.
- Errors now record the loader phase in the browser console and display the phase in the Admin error banner.

## Regression coverage

`tests/assignment-analytics-utils.test.mjs` covers array/object/null/malformed responses, chunk boundaries, invalid chunk sizes and unique ID filtering.

## Files changed

- `src/lib/assignmentAnalyticsUtils.ts`
- `src/pages/admin/AdminAssignmentAnalyticsPage.tsx`
- `tests/assignment-analytics-utils.test.mjs`

## Data and deployment safety

The fix only changes frontend data normalization and diagnostics. It does not write assignment, submission, evaluation, enrollment or student records. No Supabase schema, RLS policy or database function is changed.
