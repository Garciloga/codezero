-- Rechazar una solicitud de acuse o firma (Garciloga). Aditiva sobre 20261113200000_employee_document_signatures.
--
--   * Estado nuevo DECLINED, final, con fecha y motivo obligatorio (5 a 500 caracteres) que ya no se modifican.
--   * Solo la persona a la que se le pidió puede rechazar, y solo mientras esté PENDING.
--   * Rechazar NUNCA crea evidencia en emp_doc_signatures: un disparador lo impide aunque falle la aplicación.
--   * Firmar y rechazar a la vez: ambas funciones bloquean la misma fila, así que solo una gana.
--   * El documento queda bloqueado, igual que al cancelar: gestión decide si lo desbloquea o pide una firma nueva.

alter table public.emp_doc_signature_requests add column if not exists declined_at timestamptz;
alter table public.emp_doc_signature_requests add column if not exists decline_reason text;

alter table public.emp_doc_signature_requests drop constraint if exists emp_doc_signature_requests_status_check;
alter table public.emp_doc_signature_requests add constraint emp_doc_signature_requests_status_check
  check (status in ('PENDING', 'COMPLETED', 'CANCELLED', 'DECLINED'));
alter table public.emp_doc_signature_requests drop constraint if exists emp_doc_sigreq_declined_facts;
alter table public.emp_doc_signature_requests add constraint emp_doc_sigreq_declined_facts check (
  (status = 'DECLINED') = (declined_at is not null)
  and (status = 'DECLINED') = (decline_reason is not null)
  and (decline_reason is null or (char_length(btrim(decline_reason)) >= 5 and char_length(decline_reason) <= 500)));

-- Un estado final no se reabre, y la fecha y el motivo del rechazo tampoco cambian.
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
     or new.cancelled_at is distinct from old.cancelled_at or new.declined_at is distinct from old.declined_at
     or new.decline_reason is distinct from old.decline_reason) then
    raise exception 'EMP_DOC_SIGREQ_FINAL' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.emp_doc_sigreq_guard() from public, anon, authenticated;

-- Defensa en profundidad: la evidencia solo nace de una solicitud pendiente.
create or replace function public.emp_doc_signatures_pending_only()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if not exists (select 1 from public.emp_doc_signature_requests r where r.id = new.request_id and r.status = 'PENDING') then
    raise exception 'EMP_DOC_SIGNATURE_NOT_PENDING' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists emp_doc_signatures_pending_only_trg on public.emp_doc_signatures;
create trigger emp_doc_signatures_pending_only_trg before insert on public.emp_doc_signatures
for each row execute function public.emp_doc_signatures_pending_only();
revoke all on function public.emp_doc_signatures_pending_only() from public, anon, authenticated;

alter table public.emp_doc_activity drop constraint if exists emp_doc_activity_action_check;
alter table public.emp_doc_activity add constraint emp_doc_activity_action_check check (action in (
  'UPLOADED', 'DOWNLOADED', 'VISIBILITY_CHANGED', 'LOCKED', 'UNLOCKED', 'MOVED', 'RENAMED', 'DELETED',
  'FOLDER_CREATED', 'FOLDER_RENAMED', 'FOLDER_ARCHIVED',
  'SIGNATURE_REQUESTED', 'SIGNATURE_CANCELLED', 'SIGNATURE_DECLINED', 'SIGNED', 'ACKNOWLEDGED'));

-- Equivalente a emp_doc_complete_signature: bloquea la solicitud, la cierra y deja rastro en una sola operación.
create or replace function public.emp_doc_decline_signature(
  p_org uuid, p_request uuid, p_signer uuid, p_reason text, p_actor_role text)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  r public.emp_doc_signature_requests;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'EMP_DOC_SIGNATURE_REASON_REQUIRED' using errcode = '23514';
  end if;
  select * into r from public.emp_doc_signature_requests
    where id = p_request and organization_id = p_org and signer_user_id = p_signer for update;
  if not found then
    raise exception 'EMP_DOC_SIGNATURE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if r.status <> 'PENDING' then
    raise exception 'EMP_DOC_SIGNATURE_NOT_PENDING' using errcode = '23514';
  end if;
  update public.emp_doc_signature_requests
    set status = 'DECLINED', declined_at = now(), decline_reason = v_reason where id = r.id;
  insert into public.emp_doc_activity (organization_id, owner_user_id, actor_id, actor_role, action, file_id, detail)
  values (p_org, p_signer, p_signer, coalesce(nullif(p_actor_role, ''), 'learner'), 'SIGNATURE_DECLINED', r.file_id,
    jsonb_build_object('requestId', r.id, 'kind', r.kind, 'sha256', r.file_sha256, 'filename', r.file_name, 'reason', v_reason));
  return r.id;
end;
$$;
revoke all on function public.emp_doc_decline_signature(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.emp_doc_decline_signature(uuid, uuid, uuid, text, text) to service_role;
