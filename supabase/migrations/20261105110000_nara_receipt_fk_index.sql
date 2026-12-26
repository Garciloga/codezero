-- Index the nullable proof FK for referential checks and reconciliation.
-- Private schema; no changes to publication behavior or access grants.
create index if not exists nara_publication_jobs_proof_fk_idx
  on nara.publication_jobs (proof_id)
  where proof_id is not null;
