-- Harkat Customer Success support links.
-- Existing general support tickets have no organization_id. Never infer tenant identity from a shared user.
-- A platform owner explicitly links only unambiguous, non-sensitive tickets; Customer 360 sees metadata, no body.
begin;

create table if not exists public.crm_customer_support_links (
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 ticket_id bigint not null unique references public.support_tickets(id) on delete cascade,
 linked_by uuid not null references public.profiles(id),
 linked_at timestamptz not null default now(),
 primary key(account_id,ticket_id)
);
create index if not exists crm_customer_support_links_account_idx
 on public.crm_customer_support_links(account_id,linked_at desc);
alter table public.crm_customer_support_links enable row level security;
revoke all on public.crm_customer_support_links from public,anon,authenticated;
grant select,insert on public.crm_customer_support_links to service_role;
comment on table public.crm_customer_support_links is 'Explicit owner-reviewed account/ticket association; no support content stored or copied.';

create or replace function public.crm_link_customer_support_ticket(
 p_account uuid, p_ticket bigint, p_actor uuid
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_org uuid;
 v_user uuid;
 v_category text;
 v_other uuid;
 v_memberships integer;
 v_inserted integer;
begin
 if not codezero_private.is_platform_staff(p_actor)
 or not exists(select 1 from public.profiles p where p.id=p_actor and p.role='owner')
 then raise exception 'FORBIDDEN'; end if;
 if p_ticket is null or p_ticket<=0 then raise exception 'INVALID_TICKET'; end if;
 select a.organization_id into v_org from public.crm_accounts a
  where a.id=p_account and a.stage='won' and a.organization_id is not null;
 if v_org is null then raise exception 'ACCOUNT_NOT_LINKED'; end if;
 select t.user_id,t.category into v_user,v_category from public.support_tickets t where t.id=p_ticket;
 if not found then raise exception 'TICKET_NOT_FOUND'; end if;
 -- Confidential privacy and other sensitive cases remain exclusively inside Support.
 if lower(coalesce(v_category,'')) ~ '(privacy|arco|personal.?data|data.?subject|medical|health|legal)'
 then raise exception 'SENSITIVE_TICKET_RESTRICTED'; end if;
 select count(*) into v_memberships from public.organization_memberships m
 where m.user_id=v_user and m.active=true;
 if v_memberships<>1 or not exists(
 select 1 from public.organization_memberships m
 where m.user_id=v_user and m.organization_id=v_org and m.active=true
 ) then raise exception 'TICKET_TENANT_NOT_PROVEN'; end if;
 select l.account_id into v_other from public.crm_customer_support_links l where l.ticket_id=p_ticket;
 if v_other is not null and v_other<>p_account then raise exception 'TICKET_ALREADY_LINKED_TO_OTHER_ACCOUNT'; end if;
 insert into public.crm_customer_support_links(account_id,ticket_id,linked_by)
 values(p_account,p_ticket,p_actor)
 on conflict (ticket_id) do nothing;
 get diagnostics v_inserted = row_count;
 if v_inserted=1 then
  insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
  values (p_account,p_actor,'note','Ticket de soporte vinculado para seguimiento Customer Success',
   jsonb_build_object('source','customer360','action','support_linked','ticket_id',p_ticket));
 end if;
 return jsonb_build_object('linked',true,'created',v_inserted=1,'ticket_id',p_ticket);
end $$;
revoke all on function public.crm_link_customer_support_ticket(uuid,bigint,uuid) from public,anon,authenticated;
grant execute on function public.crm_link_customer_support_ticket(uuid,bigint,uuid) to service_role;

create or replace function public.crm_customer_support_summary(p_account uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with account as (
  select id from public.crm_accounts where id=p_account and stage='won'
 ),
 tickets as (
  select t.id,t.status,t.priority,t.created_at,t.updated_at,t.first_response_at,
    t.resolved_at,t.closed_at,t.reopened_count
  from public.crm_customer_support_links l
  join account a on a.id=l.account_id
  join public.support_tickets t on t.id=l.ticket_id
 ),
 recent as (
  select id,status,priority,created_at,updated_at from tickets
  order by updated_at desc,id desc limit 12
 )
 select jsonb_build_object(
  'total',(select count(*)::integer from tickets),
  'open',(select count(*)::integer from tickets where status in ('open','in_progress','waiting_user')),
  'waiting_user',(select count(*)::integer from tickets where status='waiting_user'),
  'resolved',(select count(*)::integer from tickets where status in ('resolved','closed')),
  'urgent_open',(select count(*)::integer from tickets where priority='urgent' and status in ('open','in_progress','waiting_user')),
  'high_open',(select count(*)::integer from tickets where priority='high' and status in ('open','in_progress','waiting_user')),
  'reopened',(select coalesce(sum(reopened_count),0)::integer from tickets),
  'first_response_pending',(select count(*)::integer from tickets where first_response_at is null and status in ('open','in_progress','waiting_user')),
  'recent',coalesce((select jsonb_agg(jsonb_build_object('id',id,'status',status,'priority',priority,'created_at',created_at,'updated_at',updated_at)
    order by updated_at desc,id desc) from recent),'[]'::jsonb)
 )
$$;
revoke all on function public.crm_customer_support_summary(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_support_summary(uuid) to service_role;

commit;
