-- DRAFT ONLY. Run after garciloga-support-evidence-journal.DRAFT.sql
-- in a DISPOSABLE database with platform-owner approval. Do not migrate shared
-- QA or production from this workstream.
--
-- Adding an IDENTITY column directly to a populated table can fail; a sequence
-- plus a transactional backfill supports journals created before this extension.
-- This transaction must acquire an exclusive table lock. Coordinate any eventual
-- migration with the owning release gate; never execute from this workstream.
-- Sequence allocation is NOT transaction commit order. Concurrent, late
-- commits can still appear behind a cursor; regularly restart scans from
-- the beginning and NEVER use a completed scan to authorize deletion.
begin;
alter table public.support_evidence_upload_journal
  add column if not exists scan_id bigint;
create sequence if not exists public.support_evidence_upload_journal_scan_seq;
alter sequence public.support_evidence_upload_journal_scan_seq
  owned by public.support_evidence_upload_journal.scan_id;
alter table public.support_evidence_upload_journal
  alter column scan_id set default
    nextval('public.support_evidence_upload_journal_scan_seq'::regclass);
-- Under the exclusive ALTER TABLE lock, align the sequence with existing keys,
-- then fill older rows without changing their owner, image path or digest.
select pg_catalog.setval('public.support_evidence_upload_journal_scan_seq'::regclass,
  greatest(coalesce((select max(scan_id) from public.support_evidence_upload_journal),0)+1,1),
  false);
update public.support_evidence_upload_journal
  set scan_id=nextval('public.support_evidence_upload_journal_scan_seq'::regclass)
  where scan_id is null;
alter table public.support_evidence_upload_journal
  alter column scan_id set not null;
create unique index if not exists support_evidence_upload_journal_scan_idx
  on public.support_evidence_upload_journal(scan_id);
-- Registration is a service_role-only RPC with SECURITY INVOKER; its sequence
-- default requires USAGE but never direct access by anon/authenticated.
revoke all on sequence public.support_evidence_upload_journal_scan_seq
  from public,anon,authenticated;
grant usage on sequence public.support_evidence_upload_journal_scan_seq
  to service_role;
commit;
