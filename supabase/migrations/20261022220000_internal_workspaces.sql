begin;
-- Dedicated permissions: never broaden the legacy admin/platform-staff predicate.
create function codezero_private.internal_workspace_allowed(p_actor uuid,p_permission text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null and
 (p.role='owner' or exists(select 1 from public.platform_staff s where s.user_id=p.id and s.active and
 s.role_key in('general_admin','finance','support','customer_success','sales','marketing','academic','engineering','security') and
 not exists(select 1 from public.platform_permission_overrides o where o.user_id=p.id and o.permission_key=p_permission and o.effect='deny') and
 (exists(select 1 from public.platform_permission_overrides o where o.user_id=p.id and o.permission_key=p_permission and o.effect='allow') or
 exists(select 1 from (select s.role_key union select g.role_key from public.platform_staff_role_grants g where g.user_id=s.user_id) r where
 case p_permission when 'support.view' then r.role_key in('general_admin','support','customer_success')
 when 'support.reply' then r.role_key in('general_admin','support') when 'cs.view' then r.role_key in('general_admin','customer_success')
 when 'sales.view' then r.role_key in('general_admin','sales') when 'marketing.view' then r.role_key in('general_admin','marketing')
 when 'security.audit' then r.role_key in('general_admin','security') else false end)))))
$$;
revoke all on function codezero_private.internal_workspace_allowed(uuid,text) from public,anon,authenticated;
grant execute on function codezero_private.internal_workspace_allowed(uuid,text) to service_role;

create table public.internal_work_items(
 id uuid primary key default gen_random_uuid(),
 module text not null check(module in('cs','marketing')),
 title text not null check(length(trim(title)) between 3 and 180),
 body text not null default '' check(length(body)<=4000),
 contact text not null default '' check(length(contact)<=200),
 channel text not null default '' check(length(channel)<=80),
 organization_id uuid references public.organizations(id),
 status text not null default 'pending' check(status in('pending','in_progress','done','cancelled')),
 due_date date, outcome text not null default '' check(length(outcome)<=2000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index internal_work_items_queue on public.internal_work_items(module,updated_at desc);
alter table public.internal_work_items enable row level security;
revoke all on public.internal_work_items from public,anon,authenticated;
grant select,insert,update on public.internal_work_items to service_role;

create function public.internal_workspace_mutate(p_actor uuid,p_module text,p_action text,p_payload jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare perm text; result text; old jsonb; after_row jsonb; ticket public.support_tickets%rowtype;
 deal public.crm_accounts%rowtype; item public.internal_work_items%rowtype; v_body text; state text; target text;
begin
 perm:=case p_module when 'support' then 'support.reply' when 'cs' then 'cs.view' when 'sales' then 'sales.view' when 'marketing' then 'marketing.view' end;
 if perm is null or not codezero_private.internal_workspace_allowed(p_actor,perm) then raise exception 'FORBIDDEN';end if;
 if octet_length(p_payload::text)>24000 then raise exception 'INVALID_PAYLOAD';end if;
 v_body:=trim(coalesce(p_payload->>'body',''));state:=p_payload->>'status';
 if p_module='support' and p_action='update' then
  select * into ticket from public.support_tickets where id=(p_payload->>'id')::bigint for update;
  if ticket.id is null then raise exception 'NOT_FOUND';end if;
  if p_payload->>'version' is null or ticket.updated_at<>(p_payload->>'version')::timestamptz then raise exception 'CONFLICT';end if;
  if state is null or state not in('open','in_progress','waiting_user','resolved','closed') or coalesce(p_payload->>'priority','') not in('low','normal','high','urgent') or length(v_body)>8000 then raise exception 'INVALID_TICKET';end if;
  old:=jsonb_build_object('status',ticket.status,'priority',ticket.priority);target:='support_ticket';result:=ticket.id::text;
  update public.support_tickets set status=state,priority=p_payload->>'priority',assigned_to=p_actor,updated_at=clock_timestamp(),
   resolved_at=case when state='resolved' then coalesce(ticket.resolved_at,now()) when state='closed' then ticket.resolved_at end,
   closed_at=case when state='closed' then coalesce(ticket.closed_at,now()) end where id=ticket.id;
  if v_body<>'' then insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body) values(ticket.id,p_actor,'admin',v_body);end if;
  after_row:=jsonb_build_object('status',state,'priority',p_payload->>'priority','replied',v_body<>'');
 elsif p_module='sales' and p_action='create' then
  if length(trim(coalesce(p_payload->>'title',''))) not between 3 and 160 or length(coalesce(p_payload->>'contact',''))>200 or length(v_body)>300 then raise exception 'INVALID_DEAL';end if;
  insert into public.crm_accounts(name,source,owner_id,next_step,next_step_at,expected_mxn_cents)
  values(trim(p_payload->>'title'),'web',p_actor,nullif(v_body,''),nullif(p_payload->>'due_date','')::date,
   case when coalesce(p_payload->>'amount','')='' then null else round((p_payload->>'amount')::numeric*100)::bigint end) returning id::text into result;
  if coalesce(p_payload->>'contact','')<>'' then insert into public.crm_contacts(account_id,full_name) values(result::uuid,p_payload->>'contact');end if;
  insert into public.crm_activities(account_id,actor_id,kind) values(result::uuid,p_actor,'created');
  target:='crm_account';after_row:=jsonb_build_object('stage','lead');
 elsif p_module='sales' and p_action='update' then
  select * into deal from public.crm_accounts where id=(p_payload->>'id')::uuid for update;
  if deal.id is null then raise exception 'NOT_FOUND';end if;
  if p_payload->>'version' is null or deal.updated_at<>(p_payload->>'version')::timestamptz then raise exception 'CONFLICT';end if;
  if length(v_body)>2000 or length(coalesce(p_payload->>'next_step',''))>300 then raise exception 'INVALID_DEAL';end if;
  if state is null or not(case deal.stage when 'lead' then state in('lead','contacted','lost') when 'contacted' then state in('contacted','demo','proposal','lost')
   when 'demo' then state in('demo','proposal','lost') when 'proposal' then state in('proposal','demo','won','lost') when 'won' then state='won' when 'lost' then state in('lost','lead') else false end) then raise exception 'INVALID_TRANSITION';end if;
  if state='lost' and coalesce(p_payload->>'lost_reason','') not in('price','timing','no_budget','competitor','no_response','not_fit','other') then raise exception 'INVALID_REASON';end if;
  old:=jsonb_build_object('stage',deal.stage);result:=deal.id::text;target:='crm_account';
  update public.crm_accounts set stage=state,next_step=nullif(p_payload->>'next_step',''),next_step_at=nullif(p_payload->>'due_date','')::date,
   closed_at=case when state in('won','lost') then coalesce(deal.closed_at,now()) end,
   lost_reason=case when state='lost' then p_payload->>'lost_reason' end,updated_at=clock_timestamp() where id=deal.id;
  insert into public.crm_activities(account_id,actor_id,kind,body,metadata) values(deal.id,p_actor,case when state=deal.stage then 'note' else 'stage_change' end,nullif(v_body,''),jsonb_build_object('from',deal.stage,'to',state));
  after_row:=jsonb_build_object('stage',state);
 elsif p_module='cs' and p_action='resolve_alert' then
  update public.retention_alerts set resolved_at=now(),resolved_by=p_actor where id=(p_payload->>'id')::uuid and resolved_at is null returning id::text into result;
  if result is null then raise exception 'CONFLICT';end if;
  target:='retention_alert';after_row:=jsonb_build_object('resolved',true);
 elsif p_module in('cs','marketing') and p_action in('create','update') then
  if p_action='create' then
   insert into public.internal_work_items(module,title,body,contact,channel,organization_id,due_date,created_by)
   values(p_module,trim(p_payload->>'title'),v_body,coalesce(p_payload->>'contact',''),coalesce(p_payload->>'channel',''),nullif(p_payload->>'organization_id','')::uuid,nullif(p_payload->>'due_date','')::date,p_actor) returning * into item;
  else
   select * into item from public.internal_work_items where id=(p_payload->>'id')::uuid and module=p_module for update;
   if item.id is null then raise exception 'NOT_FOUND';end if;
   if p_payload->>'version' is null or item.updated_at<>(p_payload->>'version')::timestamptz then raise exception 'CONFLICT';end if;
   old:=jsonb_build_object('status',item.status);
   update public.internal_work_items set status=state,body=v_body,outcome=coalesce(p_payload->>'outcome',''),due_date=nullif(p_payload->>'due_date','')::date,updated_at=clock_timestamp() where id=item.id returning * into item;
  end if;
  result:=item.id::text;target:='internal_work_item';after_row:=jsonb_build_object('module',p_module,'status',item.status);
 else raise exception 'INVALID_ACTION';end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 values(p_actor,'internal_'||p_module||'_'||p_action,target,result,jsonb_build_object('before',old,'after',after_row));
 return result;
end $$;
revoke all on function public.internal_workspace_mutate(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.internal_workspace_mutate(uuid,text,text,jsonb) to service_role;
commit;

