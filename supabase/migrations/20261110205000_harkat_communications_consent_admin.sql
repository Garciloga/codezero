-- Harkat · record owner-attested commercial consent with an immutable audit.
-- All writes are server-only, and never imply consent from CRM membership alone.
begin;

create table if not exists public.harkat_communication_preference_audit(
 id uuid primary key default gen_random_uuid(),
 email text not null check(email=lower(btrim(email)) and length(email) between 5 and 254),
 actor_user_id uuid not null references public.profiles(id),
 action text not null check(action in ('consent_recorded','marketing_opt_out','delivery_blocked')),
 evidence text check(evidence is null or length(evidence) between 10 and 250),
 created_at timestamptz not null default now(),
 constraint harkat_preference_consent_audit_evidence check(
  action<>'consent_recorded' or evidence is not null)
);
create index if not exists harkat_preference_audit_email_idx
 on public.harkat_communication_preference_audit(email,created_at desc);
alter table public.harkat_communication_preference_audit enable row level security;
revoke all on public.harkat_communication_preference_audit from public,anon,authenticated;
grant select,insert on public.harkat_communication_preference_audit to service_role;

create or replace function public.harkat_manage_communication_preference(
 p_actor uuid,p_email text,p_action text,p_evidence text default null
) returns text
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_email text;
 v_existing public.harkat_communication_preferences%rowtype;
 v_evidence text;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
 then raise exception 'OWNER_REQUIRED'; end if;
 v_email:=lower(btrim(p_email));
 if length(v_email) not between 5 and 254 or
  v_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 then raise exception 'INVALID_EMAIL'; end if;
 if p_action not in ('consent_recorded','marketing_opt_out','delivery_blocked')
 then raise exception 'INVALID_ACTION'; end if;
 -- Consent controls belong to known canonical Harkat contacts only.
 if not exists(select 1 from public.crm_contacts
    where lower(btrim(email))=v_email)
 then raise exception 'CONTACT_NOT_IN_CRM'; end if;

 select * into v_existing from public.harkat_communication_preferences
  where email=v_email for update;
 if p_action='consent_recorded' then
  v_evidence:=nullif(btrim(p_evidence),'');
  if v_evidence is null or length(v_evidence) not between 10 and 250
  then raise exception 'CONSENT_EVIDENCE_REQUIRED'; end if;
  -- Never resurrect complaints, bounced addresses or opt-outs through
  -- a routine owner form. Re-opt-in needs a distinct, evidence-reviewed flow.
  if v_existing.blocked_at is not null or v_existing.marketing_opt_out_at is not null
  then raise exception 'PREVIOUS_SUPPRESSION_REQUIRES_REVIEW'; end if;
  insert into public.harkat_communication_preferences(
    email,marketing_opt_in_at,marketing_consent_source,updated_at)
   values(v_email,now(),v_evidence,now())
   on conflict(email) do update set
     marketing_opt_in_at=excluded.marketing_opt_in_at,
     marketing_consent_source=excluded.marketing_consent_source,
     updated_at=now();
 elsif p_action='marketing_opt_out' then
  insert into public.harkat_communication_preferences(email,marketing_opt_out_at,updated_at)
   values(v_email,now(),now())
   on conflict(email) do update
    set marketing_opt_out_at=coalesce(public.harkat_communication_preferences.marketing_opt_out_at,now()),
        updated_at=now();
 else
  insert into public.harkat_communication_preferences(email,blocked_at,updated_at)
   values(v_email,now(),now())
   on conflict(email) do update
    set blocked_at=coalesce(public.harkat_communication_preferences.blocked_at,now()),
        updated_at=now();
 end if;

 insert into public.harkat_communication_preference_audit(email,actor_user_id,action,evidence)
 values(v_email,p_actor,p_action,case when p_action='consent_recorded' then v_evidence else null end);
 return p_action;
end;$$;

revoke all on function public.harkat_manage_communication_preference(uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function public.harkat_manage_communication_preference(uuid,text,text,text)
 to service_role;
comment on table public.harkat_communication_preference_audit is
 'Append-only record of owner-attested, individually documented commercial consent and exclusions. No automatic opt-in.';
commit;
