ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'levav28_coach';--> statement-breakpoint
CREATE TABLE "levav28_coach_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"day" integer NOT NULL,
	"step" integer NOT NULL,
	"said" varchar(1600),
	"reply" jsonb NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"consent_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_coach_turns_step_range" CHECK ("levav28_coach_turns"."step" between 1 and 3),
	CONSTRAINT "levav28_coach_turns_said" CHECK (("levav28_coach_turns"."said" is null) = ("levav28_coach_turns"."reply"->>'kind' = 'care'))
);
--> statement-breakpoint
ALTER TABLE "levav28_coach_turns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "levav28_coach_turns" ADD CONSTRAINT "levav28_coach_turns_answer_fk" FOREIGN KEY ("week_id","user_id","day") REFERENCES "public"."levav28_week_answers"("week_id","user_id","day") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "levav28_coach_turns_once" ON "levav28_coach_turns" USING btree ("week_id","user_id","day","step");--> statement-breakpoint
CREATE INDEX "levav28_coach_turns_user_idx" ON "levav28_coach_turns" USING btree ("user_id","consent_version");--> statement-breakpoint
CREATE POLICY "levav28_coach_turns_owner_select" ON "levav28_coach_turns" AS PERMISSIVE FOR SELECT TO "levav_app" USING ("levav28_coach_turns"."user_id" = app_current_user_id());--> statement-breakpoint
CREATE POLICY "levav28_coach_turns_owner_insert" ON "levav28_coach_turns" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK ("levav28_coach_turns"."user_id" = app_current_user_id());--> statement-breakpoint
-- Insert-only for the app role, like the week it belongs to. Removing an account still removes its rows.
REVOKE ALL ON public.levav28_coach_turns FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT ON public.levav28_coach_turns TO levav_app;--> statement-breakpoint
CREATE TRIGGER levav28_coach_turns_no_update BEFORE UPDATE ON public.levav28_coach_turns
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();--> statement-breakpoint
CREATE TRIGGER levav28_coach_turns_no_truncate BEFORE TRUNCATE ON public.levav28_coach_turns
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();
