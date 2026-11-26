-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp). Shadow assignments, never effective permissions.
begin;
alter table public.commercial_pricing_v21_qa_orders add constraint commercial_pricing_v21_qa_order_capacity_key unique(id,organization_id,seats);
create table public.commercial_pricing_v21_qa_seat_candidates (
 order_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null,
 assigned_by uuid not null,
 seat_limit integer not null check(seat_limit between 5 and 999),
 slot_no integer not null check(slot_no between 1 and seat_limit),
 assigned_at timestamptz not null default now(),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 primary key(order_id,user_id),
 unique(order_id,slot_no),
 foreign key(order_id,organization_id,seat_limit) references public.commercial_pricing_v21_qa_orders(id,organization_id,seats),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,assigned_by) references public.organization_memberships(organization_id,user_id)
);
create index commercial_pricing_v21_qa_candidate_member on public.commercial_pricing_v21_qa_seat_candidates(organization_id,user_id);
create index commercial_pricing_v21_qa_candidate_actor on public.commercial_pricing_v21_qa_seat_candidates(organization_id,assigned_by);
alter table public.commercial_pricing_v21_qa_seat_candidates enable row level security;
revoke all on public.commercial_pricing_v21_qa_seat_candidates from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_seat_candidates to service_role;
create function codezero_private.pricing_v21_qa_seat_candidate(p_order uuid,p_org uuid,p_actor uuid,p_user uuid,p_action text)
returns text language plpgsql security invoker set search_path='' as $$
declare o public.commercial_pricing_v21_qa_orders%rowtype; slot int;
begin
 if p_order is null or p_org is null or p_actor is null or p_user is null or p_action is null or p_action not in ('assign','release') then raise exception 'QA_INVALID_SEAT_REQUEST' using errcode='22023'; end if;
 select * into o from public.commercial_pricing_v21_qa_orders where id=p_order for update;
 if not found or o.organization_id<>p_org then raise exception 'QA_ORDER_MISMATCH' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'QA_SEAT_FORBIDDEN' using errcode='42501'; end if;
 if exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) then raise exception 'QA_INTERNAL_POLICY_PRESERVED' using errcode='22023'; end if;
 if p_action='release' then
  delete from public.commercial_pricing_v21_qa_seat_candidates where order_id=p_order and user_id=p_user;
  if found then return 'released_candidate'; end if;
  return 'already_released';
 end if;
 if o.status<>'paid_pending_entitlements' or o.paid_through is null or o.paid_through<=now() or o.livemode or o.grants_entitlements
 or not exists(select 1 from public.commercial_pricing_v21_qa_receipts r where r.order_id=o.id and r.period_end=o.paid_through and r.period_start<=now() and not r.livemode and not r.grants_entitlements)
 then raise exception 'QA_PAID_RECEIPT_REQUIRED' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active and m.member_kind='employee' and m.role in ('owner','admin','manager','supervisor','learner')) then raise exception 'QA_SEAT_MEMBER_REQUIRED' using errcode='22023'; end if;
 if exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates where order_id=p_order and user_id=p_user) then return 'already_assigned_candidate'; end if;
 select g.n into slot from generate_series(1,o.seats) as g(n) where not exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates c where c.order_id=p_order and c.slot_no=g.n) order by g.n limit 1;
 if slot is null then raise exception 'QA_SEAT_CAPACITY_REACHED' using errcode='22023'; end if;
 insert into public.commercial_pricing_v21_qa_seat_candidates(order_id,organization_id,user_id,assigned_by,seat_limit,slot_no) values(p_order,p_org,p_user,p_actor,o.seats,slot);
 return 'assigned_candidate';
end $$;
revoke all on function codezero_private.pricing_v21_qa_seat_candidate(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
commit;
