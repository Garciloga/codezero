-- Harkat / Nara / Apollo: one CRM account identity, reversible owner archive.
-- The existing crm_outbound_account_archives table remains the shared archive ledger
-- so PR #647 Nara Sales views and exports stay compatible.
begin;

create table if not exists public.crm_account_identity_keys (
  identity_kind text not null check (identity_kind in ('name','email','phone','external')),
  identity_value text not null check (length(identity_value) between 1 and 300),
  account_id uuid not null references public.crm_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (identity_kind, identity_value)
);
create index if not exists crm_account_identity_account_idx
  on public.crm_account_identity_keys(account_id);
alter table public.crm_account_identity_keys enable row level security;
revoke all on public.crm_account_identity_keys from public, anon, authenticated;
grant select, insert, update, delete on public.crm_account_identity_keys to service_role;

-- Backfill only existing identities; never change or merge historical CRM records.
insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
 select 'name',lower(regexp_replace(btrim(name),'[[:space:]]+',' ','g')),id
 from public.crm_accounts
 where length(btrim(name))>=2
 on conflict (identity_kind,identity_value) do nothing;
insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
 select distinct on (lower(btrim(c.email))) 'email',lower(btrim(c.email)),c.account_id
 from public.crm_contacts c
 where c.email is not null and btrim(c.email)<>''
 order by lower(btrim(c.email)),c.created_at,c.account_id
 on conflict (identity_kind,identity_value) do nothing;
insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
 select distinct on (regexp_replace(c.phone,'[^0-9]','','g'))
  'phone',regexp_replace(c.phone,'[^0-9]','','g'),c.account_id
 from public.crm_contacts c
 where c.phone is not null and length(regexp_replace(c.phone,'[^0-9]','','g'))>=7
 order by regexp_replace(c.phone,'[^0-9]','','g'),c.created_at,c.account_id
 on conflict (identity_kind,identity_value) do nothing;

-- Prevent direct writers, not only API routes, from creating the same normalized name.
-- Different real companies with precisely the same normalized name require manual review.
create unique index if not exists crm_accounts_normalized_name_uq
 on public.crm_accounts(lower(regexp_replace(btrim(name),'[[:space:]]+',' ','g')));

create or replace function public.crm_register_prospect(
 p_actor uuid,p_name text,p_source text,p_contact_name text,p_contact_email text,
 p_contact_phone text,p_seats integer,p_cents bigint,p_next_step text,
 p_next_at timestamptz,p_identity_source text default null,p_external_ref text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_name text:=btrim(coalesce(p_name,''));
 v_name_key text:=lower(regexp_replace(btrim(coalesce(p_name,'')),'[[:space:]]+',' ','g'));
 v_email text:=lower(nullif(btrim(p_contact_email),''));
 v_phone text:=nullif(regexp_replace(coalesce(p_contact_phone,''),'[^0-9]','','g'),'');
 v_provider text:=lower(nullif(btrim(p_identity_source),''));
 v_ref text:=lower(nullif(btrim(p_external_ref),''));
 v_key text;
 v_id uuid;
 v_count integer;
 v_created boolean:=false;
 v_archived boolean:=false;
 v_match text:='new';
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN'; end if;
 if length(v_name) not between 2 and 160 or
    p_source not in ('web','referral','event','outbound','linkedin','other') or
    length(coalesce(p_contact_name,''))>120 or length(coalesce(p_next_step,''))>300 or
    (v_email is not null and length(v_email)>200) or
    (v_phone is not null and length(v_phone) not between 7 and 15) or
    (p_seats is not null and p_seats not between 1 and 100000) or
    (p_cents is not null and p_cents not between 0 and 100000000000)
 then raise exception 'INVALID_PROSPECT'; end if;
 if (v_provider is null) <> (v_ref is null) or
    (v_provider is not null and (v_provider not in ('apollo','nara','garciloga_web') or length(v_ref)>200))
 then raise exception 'INVALID_EXTERNAL_IDENTITY'; end if;
 v_key:=case when v_provider is not null then v_provider||':'||v_ref else null end;
 -- Serialize identity assignment (not reads) to avoid concurrent duplicate inserts.
 perform pg_advisory_xact_lock(hashtextextended('garciloga:crm-identity-v1',0));
 select count(distinct k.account_id),min(k.account_id::text)::uuid into v_count,v_id
 from public.crm_account_identity_keys k
 where (k.identity_kind='name' and k.identity_value=v_name_key)
    or (v_email is not null and k.identity_kind='email' and k.identity_value=v_email)
    or (v_phone is not null and k.identity_kind='phone' and k.identity_value=v_phone)
    or (v_key is not null and k.identity_kind='external' and k.identity_value=v_key);
 if v_count>1 then raise exception 'CRM_IDENTITY_CONFLICT_REVIEW_REQUIRED'; end if;
 if v_id is not null then v_match:='existing_identity'; end if;
 if v_id is null then
  select a.id into v_id from public.crm_accounts a
   where lower(regexp_replace(btrim(a.name),'[[:space:]]+',' ','g'))=v_name_key
   limit 1;
  if v_id is not null then v_match:='existing_name'; end if;
 end if;
 -- A shared switchboard/email is not sufficient to merge two differently named firms.
 -- The matching external provider ID is the only exception for renamed firms.
 if v_id is not null and not exists(
   select 1 from public.crm_accounts a where a.id=v_id and
   lower(regexp_replace(btrim(a.name),'[[:space:]]+',' ','g'))=v_name_key
 ) and not exists(
   select 1 from public.crm_account_identity_keys k
   where k.identity_kind='external' and k.identity_value=v_key and k.account_id=v_id
 ) then raise exception 'CRM_IDENTITY_CONFLICT_REVIEW_REQUIRED'; end if;
 if v_id is null then
  insert into public.crm_accounts(name,source,expected_seats,expected_mxn_cents,next_step,next_step_at,owner_id)
   values(v_name,p_source,p_seats,p_cents,nullif(btrim(p_next_step),''),p_next_at,p_actor)
   returning id into v_id;
  v_created:=true;
  insert into public.crm_activities(account_id,actor_id,kind) values(v_id,p_actor,'created');
 end if;
 select exists(select 1 from public.crm_outbound_account_archives a where a.account_id=v_id) into v_archived;
 -- A repeated import never resurrects an archived prospect or changes their stage.
 if not v_archived and (nullif(btrim(p_contact_name),'') is not null or v_email is not null or v_phone is not null) and
    not exists(select 1 from public.crm_contacts c where c.account_id=v_id and
      ((v_email is not null and c.email=v_email) or
       (v_phone is not null and regexp_replace(coalesce(c.phone,''),'[^0-9]','','g')=v_phone) or
       (v_email is null and v_phone is null and c.full_name=btrim(p_contact_name))))
 then
  insert into public.crm_contacts(account_id,full_name,email,phone)
   values(v_id,nullif(btrim(p_contact_name),''),v_email,
    case when p_contact_phone is null then null else nullif(regexp_replace(p_contact_phone,'[^+0-9]','','g'),'') end);
 end if;
 insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
  values('name',v_name_key,v_id) on conflict (identity_kind,identity_value) do nothing;
 if v_email is not null then
  insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
   values('email',v_email,v_id) on conflict (identity_kind,identity_value) do nothing;
 end if;
 if v_phone is not null then
  insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
   values('phone',v_phone,v_id) on conflict (identity_kind,identity_value) do nothing;
 end if;
 if v_key is not null then
  insert into public.crm_account_identity_keys(identity_kind,identity_value,account_id)
   values('external',v_key,v_id) on conflict (identity_kind,identity_value) do nothing;
 end if;
 return jsonb_build_object('account_id',v_id,'created',v_created,
   'archived',v_archived,'matched_by',v_match);
end $$;
revoke all on function public.crm_register_prospect(uuid,text,text,text,text,text,integer,bigint,text,timestamptz,text,text)
 from public, anon, authenticated;
grant execute on function public.crm_register_prospect(uuid,text,text,text,text,text,integer,bigint,text,timestamptz,text,text)
 to service_role;

-- Preserve legacy callers while routing them through the same resolver.
create or replace function public.crm_create_account(
 p_actor uuid,p_name text,p_source text,p_contact_name text,p_contact_email text,
 p_contact_phone text,p_seats integer,p_cents bigint,p_next_step text,p_next_at timestamptz
) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_result jsonb;
begin
 v_result:=public.crm_register_prospect(p_actor,p_name,p_source,p_contact_name,
   p_contact_email,p_contact_phone,p_seats,p_cents,p_next_step,p_next_at,null,null);
 return (v_result->>'account_id')::uuid;
end $$;

-- Preserve accurate account_created in inbound capture; old callers may re-use an archived account.
create or replace function public.crm_capture_lead(
 p_actor uuid,p_dedupe text,p_channel text,p_origin text,p_company text,
 p_name text,p_email text,p_phone text,p_product text,p_detail jsonb
) returns table(intake_id uuid,account_id uuid,created boolean,account_created boolean)
 language plpgsql security invoker set search_path='' as $$
declare
 v_email text:=lower(nullif(btrim(p_email),''));
 v_phone text:=nullif(p_phone,'');
 v_company text:=nullif(btrim(p_company),'');
 v_name text:=nullif(btrim(p_name),'');
 v_product text:=nullif(btrim(p_product),'');
 existing public.crm_lead_intakes;
 v_id uuid;
 v_intake uuid;
 v_registration jsonb;
 v_new boolean:=false;
 staff record;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN'; end if;
 if coalesce(v_email,v_phone) is null then raise exception 'NO_CONTACT'; end if;
 perform pg_advisory_xact_lock(hashtext('crm-lead:'||p_dedupe));
 perform pg_advisory_xact_lock(hashtext('crm-lead-contact:'||coalesce(v_email,v_phone)));
 select * into existing from public.crm_lead_intakes i where i.dedupe_key=p_dedupe;
 if not found then
  select * into existing from public.crm_lead_intakes i where i.channel=p_channel
   and i.contact_email is not distinct from v_email
   and i.contact_phone is not distinct from v_phone
   and i.product is not distinct from v_product
   and i.created_at>now()-interval '15 minutes'
   order by i.created_at desc limit 1;
 end if;
 if existing.id is not null then
  update public.crm_lead_intakes set repeat_count=repeat_count+1,last_seen_at=now() where id=existing.id;
  return query select existing.id,existing.account_id,false,false; return;
 end if;
 v_registration:=public.crm_register_prospect(p_actor,coalesce(v_company,v_email,v_name,'Prospecto web'),
  'web',v_name,v_email,v_phone,null,null,left('Solicitud entrante: '||coalesce(v_product,p_channel),300),null,null,null);
 v_id:=(v_registration->>'account_id')::uuid;
 v_new:=(v_registration->>'created')::boolean;
 insert into public.crm_lead_intakes(dedupe_key,account_id,channel,origin,company,contact_name,contact_email,contact_phone,product,detail,account_created)
 values(p_dedupe,v_id,p_channel,nullif(p_origin,''),v_company,v_name,v_email,v_phone,v_product,coalesce(p_detail,'{}'::jsonb),v_new)
 returning id into v_intake;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
 values(v_id,p_actor,'inbound',left('Solicitud recibida por '||p_channel||coalesce(' · '||v_product,''),2000),
 jsonb_build_object('intake',v_intake,'channel',p_channel,'product',v_product));
 for staff in select p.id from public.profiles p where p.status='active' and p.role in ('owner','admin') loop
  perform public.notify_in_app(staff.id,'crm-lead:'||v_intake::text,'operations',
   left('Nuevo prospecto: '||coalesce(v_company,v_name,'solicitud web'),200),
   '/admin/crm/solicitudes?id='||v_intake::text);
 end loop;
 return query select v_intake,v_id,true,v_new;
end $$;

create or replace function public.crm_account_set_archived(p_actor uuid,p_account uuid,p_archived boolean)
 returns boolean language plpgsql security invoker set search_path='' as $$
declare v_stage text;
begin
 if not codezero_private.is_platform_staff(p_actor) or not exists(
  select 1 from public.profiles p where p.id=p_actor and p.role='owner' and p.status='active'
 ) then raise exception 'FORBIDDEN'; end if;
 if p_archived is null then raise exception 'INVALID_ARCHIVE_ACTION'; end if;
 select a.stage into v_stage from public.crm_accounts a where a.id=p_account;
 if v_stage is null then return false; end if;
 if p_archived and v_stage='won' then raise exception 'CANNOT_ARCHIVE_CUSTOMER'; end if;
 if p_archived then
  insert into public.crm_outbound_account_archives(account_id,archived_by,archived_at)
   values(p_account,p_actor,now())
   on conflict(account_id) do nothing;
 else
  delete from public.crm_outbound_account_archives where account_id=p_account;
 end if;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
 values(p_account,p_actor,'note',
  case when p_archived then 'Prospecto archivado en Harkat; identidad conservada para evitar duplicados'
   else 'Prospecto restaurado en Harkat' end,
  jsonb_build_object('source','harkat','action',case when p_archived then 'archive' else 'restore' end));
 return true;
end $$;
revoke all on function public.crm_account_set_archived(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.crm_account_set_archived(uuid,uuid,boolean) to service_role;
comment on table public.crm_outbound_account_archives is
 'Archivo unificado de cuentas CRM (inbound, Apollo, Nara y manual); se mantiene el nombre histórico para compatibilidad.';
commit;