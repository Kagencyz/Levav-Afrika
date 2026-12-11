-- PDR-0026: AI usage log. A 'started' row per use (counted for limits, written under a
-- per-member lock before any work) and an outcome row with tokens and cost. No prompt or reply is stored.
CREATE TYPE "public"."ai_feature" AS ENUM('cv_import');--> statement-breakpoint
CREATE TYPE "public"."ai_outcome" AS ENUM('started', 'ok', 'invalid_output', 'provider_error', 'rejected_input');--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"feature" "ai_feature" NOT NULL,
	"outcome" "ai_outcome" NOT NULL,
	"model" varchar(80) NOT NULL,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"completion_tokens" integer DEFAULT 0 NOT NULL,
	"cost_micro_usd" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_non_negative" CHECK ("prompt_tokens" >= 0 AND "completion_tokens" >= 0 AND "cost_micro_usd" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_user_feature_idx" ON "ai_usage" USING btree ("user_id","feature","created_at");--> statement-breakpoint
CREATE POLICY "ai_usage_service_select" ON "ai_usage" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "ai_usage_service_insert" ON "ai_usage" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
-- Nobody but the app role touches this table; Supabase's default grants to
-- anon/authenticated would otherwise include DELETE and TRUNCATE (0007-0009 do the same).
REVOKE ALL ON public.ai_usage FROM public, anon, authenticated;--> statement-breakpoint
-- Append-only for the app role: read and insert, nothing else (0002 section 5).
GRANT SELECT, INSERT ON public.ai_usage TO levav_app;
