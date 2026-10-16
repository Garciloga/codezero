-- DRAFT ONLY. Run after garciloga-support-evidence-journal.DRAFT.sql
-- in a DISPOSABLE database with platform-owner approval. Do not migrate shared
-- QA or production from this workstream.
--
-- A monotonically increasing database key prevents ambiguous ordering when
-- multiple uploads share the same created_at timestamp. Existing rows gain
-- keys when adding an identity column; this statement takes a table lock.
-- Identity allocation is NOT transaction commit order. Concurrent, late
-- commits can still appear behind a scanned cursor; regularly restart scans
-- from the beginning and NEVER use a completed scan to authorize deletion.
begin;
alter table public.support_evidence_upload_journal
  add column if not exists scan_id bigint generated always as identity;
create unique index if not exists support_evidence_upload_journal_scan_idx
  on public.support_evidence_upload_journal(scan_id);
-- Existing RLS, grants, upload RPC and private bucket are unchanged.
-- No user/role is granted additional access; no DELETE operation is created.
commit;
