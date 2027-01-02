-- PDR-0072: cost records may name the reading of an employer's description. Run before the release that uses it.
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'talent_brief';
