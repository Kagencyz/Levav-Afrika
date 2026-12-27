-- CV improvement: production deploy of migration 0027 (PDR-0053).
-- Adds one value to the list of AI features that are counted. No table and no row changes. Safe to run twice.
-- Run only with owner approval, and BEFORE the server release that uses it.
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'cv_improve';
