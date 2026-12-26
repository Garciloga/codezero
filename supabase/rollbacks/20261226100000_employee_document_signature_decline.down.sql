-- Reversa de 20261226100000. Primero revertir la app: las pantallas leen declined_at y decline_reason.
-- Se detiene si ya hay rechazos registrados: son evidencia y no se borran ni se convierten en otro estado.
do $$ begin
  if exists (select 1 from public.emp_doc_signature_requests where status = 'DECLINED')
     or exists (select 1 from public.emp_doc_activity where action = 'SIGNATURE_DECLINED') then
    raise exception 'EMP_DOC_DECLINED_EVIDENCE_EXISTS';
  end if;
end $$;
drop function if exists public.emp_doc_decline_signature(uuid, uuid, uuid, text, text);
drop trigger if exists emp_doc_signatures_pending_only_trg on public.emp_doc_signatures;
drop function if exists public.emp_doc_signatures_pending_only();
alter table public.emp_doc_activity drop constraint if exists emp_doc_activity_action_check;
alter table public.emp_doc_activity add constraint emp_doc_activity_action_check check (action in (
  'UPLOADED', 'DOWNLOADED', 'VISIBILITY_CHANGED', 'LOCKED', 'UNLOCKED', 'MOVED', 'RENAMED', 'DELETED',
  'FOLDER_CREATED', 'FOLDER_RENAMED', 'FOLDER_ARCHIVED',
  'SIGNATURE_REQUESTED', 'SIGNATURE_CANCELLED', 'SIGNED', 'ACKNOWLEDGED'));
create or replace function public.emp_doc_sigreq_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.signer_user_id <> old.signer_user_id
     or new.file_id <> old.file_id or new.kind <> old.kind or new.file_sha256 <> old.file_sha256
     or new.file_name <> old.file_name or new.requested_by <> old.requested_by or new.requested_at <> old.requested_at then
    raise exception 'EMP_DOC_SIGREQ_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;
  if old.status <> 'PENDING' and (new.status <> old.status or new.completed_at is distinct from old.completed_at
     or new.cancelled_at is distinct from old.cancelled_at) then
    raise exception 'EMP_DOC_SIGREQ_FINAL' using errcode = '23514';
  end if;
  return new;
end;
$$;
alter table public.emp_doc_signature_requests drop constraint if exists emp_doc_sigreq_declined_facts;
alter table public.emp_doc_signature_requests drop constraint if exists emp_doc_signature_requests_status_check;
alter table public.emp_doc_signature_requests add constraint emp_doc_signature_requests_status_check check (status in ('PENDING', 'COMPLETED', 'CANCELLED'));
alter table public.emp_doc_signature_requests drop column if exists decline_reason;
alter table public.emp_doc_signature_requests drop column if exists declined_at;
