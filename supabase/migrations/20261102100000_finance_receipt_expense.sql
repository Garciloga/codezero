-- Expense + private invoice attachment in a single database transaction.
-- The file bytes are staged and checksum-verified in the private Storage bucket before this RPC.
-- If the RPC fails, the route removes the staged object; no partial ledger record is committed.
create or replace function public.finance_create_receipt_expense_v1(
  p_actor uuid, p_request uuid, p_entry jsonb, p_document jsonb
) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  entry_id uuid;
  doc_id uuid;
  prior public.finance_documents;
  digest text;
  registered boolean := false;
begin
  if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN'; end if;
  if p_request is null or p_entry is null or p_document is null or
     p_entry->>'kind' <> 'expense' then raise exception 'INVALID_REQUEST'; end if;
  digest := p_document->>'sha256';
  doc_id := (p_document->>'id')::uuid;
  if digest is null or digest !~ '^[0-9a-f]{64}$' or doc_id is null or
     p_document->>'kind' not in ('pdf','image','cfdi_xml') or
     p_document->>'mime' not in ('application/pdf','application/xml','image/png','image/jpeg','image/webp') or
     (p_document->>'bytes')::integer not between 1 and 5242880 or
     length(p_document->>'original_name') not between 1 and 160 then
    raise exception 'INVALID_DOCUMENT';
  end if;
  -- Prevent a race between two submissions carrying the same invoice bytes.
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  perform pg_advisory_xact_lock(hashtextextended(digest,1));
  select d.* into prior from public.finance_documents d
    join public.finance_mutations_v2 m on m.result=d.target_id
   where m.request_key=p_request and m.actor=p_actor and m.kind='entry'
     and d.target_type='finance_entry' limit 1;
  if found and prior.sha256<>digest then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  if not found and exists(select 1 from public.finance_mutations_v2 m
      where m.request_key=p_request) then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  if not found and exists(
     select 1 from public.finance_documents d
     where d.sha256=digest and d.voided_at is null
       and d.target_type in ('finance_entry','finops_invoice')
  ) then raise exception 'DUPLICATE_DOCUMENT'; end if;
  -- Existing v2 mutation validation, idempotency, audit, and expense entry insert.
  entry_id := public.finance_create_entry_v2(p_actor,p_request,p_entry);
  if prior.id is not null then
    return jsonb_build_object('entry_id',entry_id,'attached',false);
  end if;
  insert into public.finance_documents(id,kind,mime,sha256,bytes,storage_path,original_name,
    target_type,target_id,uploaded_by)
  values(doc_id,p_document->>'kind',p_document->>'mime',digest,
    (p_document->>'bytes')::integer,doc_id::text||'/'||digest,
    p_document->>'original_name','finance_entry',entry_id,p_actor);
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
  values(p_actor,'finance_receipt_expense_recorded','finance_entry',entry_id::text,
    jsonb_build_object('request_key',p_request,'document_id',doc_id,'sha256',digest));
  registered := true;
  return jsonb_build_object('entry_id',entry_id,'attached',registered);
end $$;
revoke all on function public.finance_create_receipt_expense_v1(uuid,uuid,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.finance_create_receipt_expense_v1(uuid,uuid,jsonb,jsonb)
  to service_role;
