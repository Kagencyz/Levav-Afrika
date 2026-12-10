-- Levav WRI foundation: production deploy of migration 0009_evidence_graph_wri (PDR-0023, PDR-0024).
-- Additive only: five new tables, one trigger and seed vocabulary. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback: db/rollbacks/0009_evidence_graph_wri.sql (only before real evidence exists).

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.contact_requests') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0008 (be found) is not applied to this database. Stop.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'levav_app') THEN
    RAISE EXCEPTION 'Levav: role levav_app does not exist. Stop.';
  END IF;
  IF to_regclass('public.evidence_nodes') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0009 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."evidence_actor_relationship" AS ENUM('client', 'supervisor', 'employer', 'peer', 'system', 'self');
CREATE TYPE "public"."domain_event_status" AS ENUM('pending', 'processed', 'parked');
CREATE TYPE "public"."evidence_kind" AS ENUM('observation', 'evaluation');
CREATE TYPE "public"."evidence_level" AS ENUM('E0', 'E1', 'E2', 'E3', 'E4');
CREATE TYPE "public"."evidence_status" AS ENUM('pending', 'active', 'disputed', 'quarantined', 'withdrawn', 'superseded');
CREATE TYPE "public"."evidence_visibility" AS ENUM('private', 'members', 'public');
CREATE TABLE "domain_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" varchar(80) NOT NULL,
	"subject_user_id" uuid,
	"payload" jsonb NOT NULL,
	"idempotency_key" varchar(200) NOT NULL,
	"status" "domain_event_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);

ALTER TABLE "domain_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "evidence_nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_user_id" uuid NOT NULL,
	"level" "evidence_level" NOT NULL,
	"kind" "evidence_kind" NOT NULL,
	"evidence_type" varchar(80) NOT NULL,
	"source_system" varchar(60) NOT NULL,
	"source_ref" varchar(200) NOT NULL,
	"source_event_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"actor_model" varchar(120),
	"actor_relationship" "evidence_actor_relationship" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"work_context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"eligible_dimensions" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"payload" jsonb NOT NULL,
	"instrument_version" varchar(120),
	"visibility" "evidence_visibility" DEFAULT 'private' NOT NULL,
	"status" "evidence_status" DEFAULT 'active' NOT NULL,
	"status_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"supersedes_id" uuid,
	"idempotency_key" varchar(200) NOT NULL,
	CONSTRAINT "evidence_dimensions_valid" CHECK (eligible_dimensions <@ ARRAY['critical_thinking','problem_solving','initiative_ownership','reliability_execution','communication','collaboration_teamwork','adaptability_learning','professional_discipline','leadership_readiness','contribution_service']::text[]),
	CONSTRAINT "evidence_evaluation_instrument" CHECK ("evidence_nodes"."kind" <> 'evaluation' OR ("evidence_nodes"."instrument_version" IS NOT NULL AND ("evidence_nodes"."actor_user_id" IS NOT NULL OR "evidence_nodes"."actor_model" IS NOT NULL)))
);

ALTER TABLE "evidence_nodes" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "evidence_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"node_id" uuid NOT NULL,
	"from_status" "evidence_status",
	"to_status" "evidence_status" NOT NULL,
	"actor_user_id" uuid,
	"reason" varchar(80) NOT NULL,
	"note" varchar(1000),
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

ALTER TABLE "evidence_status_history" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "evidence_types" (
	"key" varchar(80) PRIMARY KEY NOT NULL,
	"level" "evidence_level" NOT NULL,
	"kind" "evidence_kind" NOT NULL,
	"description" varchar(300) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "evidence_types" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "wri_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_user_id" uuid NOT NULL,
	"model_version" varchar(40) NOT NULL,
	"coefficients_hash" varchar(64) NOT NULL,
	"trigger_event_id" uuid,
	"evidence_window_start" timestamp with time zone,
	"evidence_window_end" timestamp with time zone,
	"outputs" jsonb NOT NULL,
	"contributions" jsonb NOT NULL,
	"excluded" jsonb NOT NULL,
	"rubric_versions" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "wri_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_evidence_type_evidence_types_key_fk" FOREIGN KEY ("evidence_type") REFERENCES "public"."evidence_types"("key") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_source_event_id_domain_events_id_fk" FOREIGN KEY ("source_event_id") REFERENCES "public"."domain_events"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_nodes" ADD CONSTRAINT "evidence_nodes_supersedes_id_evidence_nodes_id_fk" FOREIGN KEY ("supersedes_id") REFERENCES "public"."evidence_nodes"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_status_history" ADD CONSTRAINT "evidence_status_history_node_id_evidence_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."evidence_nodes"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "evidence_status_history" ADD CONSTRAINT "evidence_status_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "wri_snapshots" ADD CONSTRAINT "wri_snapshots_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "wri_snapshots" ADD CONSTRAINT "wri_snapshots_trigger_event_id_domain_events_id_fk" FOREIGN KEY ("trigger_event_id") REFERENCES "public"."domain_events"("id") ON DELETE no action ON UPDATE no action;
CREATE UNIQUE INDEX "domain_events_idempotency_unique" ON "domain_events" USING btree ("idempotency_key");
CREATE INDEX "domain_events_pending_idx" ON "domain_events" USING btree ("status","created_at");
CREATE INDEX "domain_events_subject_idx" ON "domain_events" USING btree ("subject_user_id","event_type");
CREATE UNIQUE INDEX "evidence_nodes_idempotency_unique" ON "evidence_nodes" USING btree ("idempotency_key");
CREATE INDEX "evidence_nodes_subject_idx" ON "evidence_nodes" USING btree ("subject_user_id","status");
CREATE INDEX "evidence_nodes_source_idx" ON "evidence_nodes" USING btree ("source_system","source_ref");
CREATE INDEX "evidence_status_history_node_idx" ON "evidence_status_history" USING btree ("node_id","created_at");
CREATE INDEX "wri_snapshots_subject_idx" ON "wri_snapshots" USING btree ("subject_user_id","computed_at");
CREATE POLICY "domain_events_service_select" ON "domain_events" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "domain_events_service_insert" ON "domain_events" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "domain_events_service_update" ON "domain_events" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "evidence_nodes_service_select" ON "evidence_nodes" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "evidence_nodes_service_insert" ON "evidence_nodes" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "evidence_nodes_service_update" ON "evidence_nodes" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "evidence_status_history_service_select" ON "evidence_status_history" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "evidence_status_history_service_insert" ON "evidence_status_history" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "evidence_types_service_select" ON "evidence_types" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "wri_snapshots_service_select" ON "wri_snapshots" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "wri_snapshots_service_insert" ON "wri_snapshots" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
-- Grants (hand-written). The app role reads and inserts; on evidence nodes it
-- may change ONLY status, visibility and status_changed_at (append-only, contract §6).
GRANT SELECT ON public.evidence_types TO levav_app;
GRANT SELECT, INSERT ON public.domain_events, public.evidence_nodes, public.evidence_status_history, public.wri_snapshots TO levav_app;
GRANT UPDATE (status, attempts, last_error, processed_at) ON public.domain_events TO levav_app;
GRANT UPDATE (status, visibility, status_changed_at) ON public.evidence_nodes TO levav_app;
REVOKE ALL ON public.evidence_types, public.domain_events, public.evidence_nodes, public.evidence_status_history, public.wri_snapshots FROM public, anon, authenticated;
-- The evidence vocabulary in use at v1. New types arrive with their producers.
INSERT INTO public.evidence_types (key, level, kind, description) VALUES
  ('profile.experience_claim', 'E0', 'observation', 'A job the person listed on their own profile'),
  ('profile.education_claim', 'E0', 'observation', 'Education or training the person listed on their own profile'),
  ('levav28.scenario_attempt', 'E2', 'evaluation', 'A Levav 28 assignment rated against BARS v1'),
  ('recommendation.colleague', 'E0', 'evaluation', 'A rated recommendation from someone who worked with the person'),
  ('review.employer', 'E3', 'evaluation', 'A verified employer rating observed work against BARS v1');

-- Evidence lifecycle enforced in the database (WP-0201 AC5): only the contract §6
-- transitions are possible, and the recorded facts of a node can never change,
-- whoever runs the UPDATE.
CREATE OR REPLACE FUNCTION public.evidence_nodes_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.subject_user_id, NEW.level, NEW.kind, NEW.evidence_type, NEW.source_system, NEW.source_ref, NEW.source_event_id,
      NEW.actor_user_id, NEW.actor_model, NEW.actor_relationship, NEW.occurred_at, NEW.recorded_at, NEW.work_context,
      NEW.eligible_dimensions, NEW.payload, NEW.instrument_version, NEW.supersedes_id, NEW.idempotency_key)
     IS DISTINCT FROM
     (OLD.subject_user_id, OLD.level, OLD.kind, OLD.evidence_type, OLD.source_system, OLD.source_ref, OLD.source_event_id,
      OLD.actor_user_id, OLD.actor_model, OLD.actor_relationship, OLD.occurred_at, OLD.recorded_at, OLD.work_context,
      OLD.eligible_dimensions, OLD.payload, OLD.instrument_version, OLD.supersedes_id, OLD.idempotency_key) THEN
    RAISE EXCEPTION 'evidence is append-only: recorded fields cannot change' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pending'     AND NEW.status IN ('active', 'withdrawn'))
    OR (OLD.status = 'active'      AND NEW.status IN ('superseded', 'disputed', 'withdrawn'))
    OR (OLD.status = 'disputed'    AND NEW.status IN ('quarantined', 'active', 'withdrawn', 'superseded'))
    OR (OLD.status = 'quarantined' AND NEW.status IN ('active', 'withdrawn', 'superseded'))
  ) THEN
    RAISE EXCEPTION 'illegal evidence status transition % -> %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER evidence_nodes_guard BEFORE UPDATE ON public.evidence_nodes
  FOR EACH ROW EXECUTE FUNCTION public.evidence_nodes_guard();

-- Production default privileges grant anon/authenticated access to new tables; remove it explicitly.
REVOKE ALL ON public.evidence_types, public.domain_events, public.evidence_nodes, public.evidence_status_history, public.wri_snapshots FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.evidence_nodes_guard() FROM PUBLIC, anon, authenticated;

COMMIT;
