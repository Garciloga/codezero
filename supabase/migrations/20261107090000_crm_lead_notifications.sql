-- CRM-03 · Prospect capture + owner notifications (additive).
-- Every public commercial request becomes (or updates) a CRM prospect and one
-- in-app notice per active owner/admin. Push reuses the user_inbox_notifications
-- trigger (payload = category + href only, never PII). Email reuses notify_email.
-- Retries are idempotent: one intake per dedupe key, and an identical request
-- (same channel + email + product) within 15 minutes is folded into the first one.
begin;

alter table public.crm_activities drop constraint if exists crm_activities_kind_check;
alter table public.crm_activities add constraint crm_activities_kind_check
 check(kind in ('created','note','stage_change','alert','inbound'));

create table public.crm_lead_intakes (
 id uuid primary key default gen_random_uuid(),
 dedupe_key text not null unique check(dedupe_key ~ '^[a-z0-9:_-]{8,160}$'),
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 channel text not null check(channel ~ '^[a-z][a-z0-9_]{2,40}$'),
 origin text check(origin is null or (origin ~ '^/[A-Za-z0-9/_?=&.%-]*$' and length(origin)<=200)),
 company text check(company is null or length(company) between 2 and 160),
 contact_name text check(contact_name is null or length(contact_name) between 1 and 120),
 contact_email text check(contact_email is null or (contact_email=lower(contact_email) and length(contact_email)<=200)),
 contact_phone text check(contact_phone is null or contact_phone ~ '^[+]?[0-9]{7,15}$'),
 product text check(product is null or length(product)<=80),
 detail jsonb not null default '{}'::jsonb check(pg_column_size(detail)<=4000),
 account_created boolean not null,
 repeat_count integer not null default 0 check(repeat_count between 0 and 10000),
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 check(coalesce(contact_email,contact_phone) is not null)
);
create index crm_lead_intakes_recent_idx on public.crm_lead_intakes(created_at desc);
create index crm_lead_intakes_account_idx on public.crm_lead_intakes(account_id);
create index crm_lead_intakes_match_idx on public.crm_lead_intakes(channel,contact_email,product,created_at desc);

create table public.crm_lead_intake_reads (
 intake_id uuid not null references public.crm_lead_intakes(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(intake_id,user_id)
);
create index crm_lead_intake_reads_user_idx on public.crm_lead_intake_reads(user_id);

alter table public.crm_lead_intakes enable row level security;
alter table public.crm_lead_intake_reads enable row level security;
-- Private prospect data: no client grants at all; staff pages read with service role
-- after a server-side owner/admin check.
revoke all on public.crm_lead_intakes,public.crm_lead_intake_reads from public,anon,authenticated;
grant all on public.crm_lead_intakes,public.crm_lead_intake_reads to service_role;

create function public.crm_capture_lead(p_actor uuid,p_dedupe text,p_channel text,p_origin text,p_company text,
 p_name text,p_email text,p_phone text,p_product text,p_detail jsonb)
returns table(intake_id uuid,account_id uuid,created boolean,account_created boolean)
language plpgsql security invoker set search_path='' as $$
declare v_email text=lower(nullif(trim(p_email),''));v_phone text=nullif(p_phone,'');v_company text=nullif(trim(p_company),'');
 v_name text=nullif(trim(p_name),'');v_product text=nullif(trim(p_product),'');existing public.crm_lead_intakes;
 v_account uuid;v_new_account boolean=false;v_intake uuid;staff record;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 if coalesce(v_email,v_phone) is null then raise exception 'NO_CONTACT';end if;
 -- Serialize concurrent retries of the same request (and of the same person).
 perform pg_advisory_xact_lock(hashtext('crm-lead:'||p_dedupe));
 perform pg_advisory_xact_lock(hashtext('crm-lead-contact:'||coalesce(v_email,v_phone)));
 select * into existing from public.crm_lead_intakes i where i.dedupe_key=p_dedupe;
 if not found then
  select * into existing from public.crm_lead_intakes i where i.channel=p_channel and i.contact_email is not distinct from v_email
   and i.contact_phone is not distinct from v_phone and i.product is not distinct from v_product and i.created_at>now()-interval '15 minutes'
   order by i.created_at desc limit 1;
 end if;
 if existing.id is not null then
  update public.crm_lead_intakes set repeat_count=repeat_count+1,last_seen_at=now() where id=existing.id;
  return query select existing.id,existing.account_id,false,false;return;
 end if;
 -- Same person with an open opportunity: update that file instead of a new prospect.
 select a.id into v_account from public.crm_accounts a join public.crm_contacts c on c.account_id=a.id
  where a.stage not in ('won','lost') and ((v_email is not null and c.email=v_email) or (v_phone is not null and c.phone=v_phone))
  order by a.updated_at desc limit 1;
 if v_account is null then
  v_account=public.crm_create_account(p_actor,coalesce(v_company,v_name,v_email,'Prospecto web'),'web',v_name,v_email,v_phone,null,null,
   left('Solicitud entrante: '||coalesce(v_product,p_channel),300),null);
  v_new_account=true;
 else
  update public.crm_accounts set updated_at=now() where id=v_account;
 end if;
 insert into public.crm_lead_intakes(dedupe_key,account_id,channel,origin,company,contact_name,contact_email,contact_phone,product,detail,account_created)
  values(p_dedupe,v_account,p_channel,nullif(p_origin,''),v_company,v_name,v_email,v_phone,v_product,coalesce(p_detail,'{}'::jsonb),v_new_account)
  returning id into v_intake;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
  values(v_account,p_actor,'inbound',left('Solicitud recibida por '||p_channel||coalesce(' · '||v_product,''),2000),
   jsonb_build_object('intake',v_intake,'channel',p_channel,'product',v_product));
 for staff in select p.id from public.profiles p where p.status='active' and p.role in ('owner','admin') loop
  perform public.notify_in_app(staff.id,'crm-lead:'||v_intake::text,'operations',
   left('Nuevo prospecto: '||coalesce(v_company,v_name,'solicitud web'),200),'/admin/crm/solicitudes?id='||v_intake::text);
 end loop;
 return query select v_intake,v_account,true,v_new_account;
end $$;

create function public.crm_lead_mark_read(p_actor uuid,p_intake uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.crm_lead_intakes where id=p_intake) then return false;end if;
 insert into public.crm_lead_intake_reads(intake_id,user_id) values(p_intake,p_actor) on conflict do nothing;
 -- Keep the global notification center in step with the prospect inbox.
 insert into public.notice_read_states(user_id,event_key,read_at)
  select p_actor,'inbox:'||n.id::text,now() from public.user_inbox_notifications n
  where n.user_id=p_actor and n.dedupe_key='crm-lead:'||p_intake::text
  on conflict(user_id,event_key) do nothing;
 return true;
end $$;

revoke all on function public.crm_capture_lead(uuid,text,text,text,text,text,text,text,text,jsonb),public.crm_lead_mark_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.crm_capture_lead(uuid,text,text,text,text,text,text,text,text,jsonb),public.crm_lead_mark_read(uuid,uuid) to service_role;
commit;
