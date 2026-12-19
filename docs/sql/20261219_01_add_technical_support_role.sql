-- Run this statement by itself and commit it before the support-inbox policy script.
-- This is a reviewed deployment step; it is not auto-applied by GitHub or Cloudflare.
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'technical_support';
