-- Reverses 0028. Every record of a certificate that Levav has seen is lost, so export the table first if any row has status 'seen'.
BEGIN;
DROP TABLE IF EXISTS public.education_proofs;
DROP TYPE IF EXISTS public.education_proof_status;
COMMIT;
