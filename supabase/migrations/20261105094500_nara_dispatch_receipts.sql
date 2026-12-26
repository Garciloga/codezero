-- Confirmation is separate from scheduling. No provider HTTP requests are executed here.
-- The caller must verify a REAL published status with the chosen provider.
create or replace function nara.mark_publication_uncertain(
  p_job_id uuid, p_claim_token uuid, p_at timestamptz default now()
)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare v_revision integer;
begin
  update nara.publication_jobs j
  set status = 'reconcile', lease_until = null, updated_at = p_at
  where j.id = p_job_id and j.claim_token = p_claim_token
    and j.status = 'dispatching'
  returning revision into v_revision;
  if not found then return false; end if;
  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision)
  values (p_job_id, null, 'provider_response_uncertain', 'dispatching', 'reconcile', v_revision);
  return true;
end $$;

create or replace function nara.confirm_publication(
  p_job_id uuid,
  p_claim_token uuid,
  p_provider text,
  p_provider_post_id text,
  p_network_url text,
  p_provider_confirmed_at timestamptz,
  p_retrieved_at timestamptz
)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_receipt_id uuid;
begin
  if p_provider_post_id is null or length(trim(p_provider_post_id)) = 0
    or p_provider_confirmed_at is null or p_retrieved_at is null then
    raise exception 'invalid_publication_proof';
  end if;
  select * into v_job from nara.publication_jobs j where j.id = p_job_id for update;
  if not found then return false; end if;
  if v_job.status not in ('dispatching','reconcile')
     or v_job.claim_token is distinct from p_claim_token
     or p_claim_token is null
     or v_job.provider <> p_provider
     or v_job.proof_id is not null then
    return false;
  end if;

  insert into nara.publication_receipts
    (job_id, provider, provider_post_id, network_url, provider_confirmed_at, retrieved_at)
  values (p_job_id,p_provider,p_provider_post_id,p_network_url,p_provider_confirmed_at,p_retrieved_at)
  returning id into v_receipt_id;

  update nara.publication_jobs j
  set status = 'published', proof_id = v_receipt_id,
      lease_until = null, updated_at = p_retrieved_at
  where j.id = p_job_id;
  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision, metadata)
  values (p_job_id, null, 'publication_confirmed', v_job.status,
    'published', v_job.revision, pg_catalog.jsonb_build_object('receipt_id',v_receipt_id));
  return true;
end $$;

revoke all on function nara.mark_publication_uncertain(uuid,uuid,timestamptz)
  from public, anon, authenticated;
revoke all on function nara.confirm_publication(uuid,uuid,text,text,text,timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function nara.mark_publication_uncertain(uuid,uuid,timestamptz) to service_role;
grant execute on function nara.confirm_publication(uuid,uuid,text,text,text,timestamptz,timestamptz) to service_role;

-- Deliberately no automatic retry or publisher cron. Reconciliation must
-- confirm no prior provider-side reservation/publication before retrying.
