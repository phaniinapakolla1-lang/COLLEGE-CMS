# Phase 2 — Shared-batch workflow alignment

This source patch continues Phase 1 A+B. It removes campus ownership assumptions from batch selection and batch identity validation while retaining campus checks on student profiles and class sections.

## Included
- Migration 083 onboarding and Admin finalization now validate batch programme/status, not batch College Code.
- Onboarding Staff batch selection is programme-scoped and campus-independent.
- Admin single/bulk student batch selection and validation no longer require a batch College Code.
- Student-to-section campus matching remains mandatory.
- Batch and section IDs remain required and are not auto-created.

## Not changed
- Existing data is not merged or rewritten.
- Migration 084 remains a separate, fail-closed duplicate preflight and unique-index change.
- No Supabase SQL, Git push, or deployment was executed.

## Verification limits
Static source checks and focused tests must pass before handoff. Production build, staging SQL, live RLS, browser/E2E, and concurrency tests remain release gates.
