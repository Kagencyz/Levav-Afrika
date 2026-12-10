-- Rollback for 0009_evidence_graph_wri. Destroys evidence and WRI snapshots: only
-- before real evidence exists, and only with owner approval.
DROP TRIGGER IF EXISTS evidence_nodes_guard ON public.evidence_nodes;
DROP FUNCTION IF EXISTS public.evidence_nodes_guard();
DROP TABLE IF EXISTS public.wri_snapshots;
DROP TABLE IF EXISTS public.evidence_status_history;
DROP TABLE IF EXISTS public.evidence_nodes;
DROP TABLE IF EXISTS public.domain_events;
DROP TABLE IF EXISTS public.evidence_types;
DROP TYPE IF EXISTS public.domain_event_status;
DROP TYPE IF EXISTS public.evidence_actor_relationship;
DROP TYPE IF EXISTS public.evidence_visibility;
DROP TYPE IF EXISTS public.evidence_status;
DROP TYPE IF EXISTS public.evidence_kind;
DROP TYPE IF EXISTS public.evidence_level;
