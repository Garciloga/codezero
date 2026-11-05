-- Concept labels classify approved leave; they are NOT wage codes or payable amounts.
create table public.leave_payroll_concepts(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,
 code text not null check(code~'^[A-Z][A-Z0-9_]{1,31}$'),
 label text not null check(length(btrim(label)) between 3 and 120),
 category public.leave_category not null,
 jurisdiction text not null check(jurisdiction~'^[A-Z0-9_]{2,30}$'),
 created_by uuid not null,created_at timestamptz not null default now(),
 unique(tenant_id,id),unique(tenant_id,code),
 foreign key(tenant_id,created_by) references public.organization_memberships(organization_id,user_id)
);
create index leave_payroll_concepts_creator_idx on public.leave_payroll_concepts(tenant_id,created_by);
create index leave_payroll_concepts_class_idx on public.leave_payroll_concepts(tenant_id,category,jurisdiction);
alter table public.leave_payroll_concepts enable row level security;
revoke all on public.leave_payroll_concepts from public,anon,authenticated,service_role;
grant select on public.leave_payroll_concepts to service_role;
create trigger leave_concepts_immutable before update or delete on public.leave_payroll_concepts
 for each row execute function codezero_private.leave_immutable();
create trigger leave_concepts_no_truncate before truncate on public.leave_payroll_concepts
 for each statement execute function codezero_private.leave_immutable();

create table public.leave_payroll_concept_assignments(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,
 packet_id uuid not null,draft_id uuid not null,concept_id uuid not null,
 actor_id uuid not null,idempotency_key uuid not null,created_at timestamptz not null default now(),
 unique(tenant_id,packet_id,draft_id),unique(tenant_id,idempotency_key),
 foreign key(tenant_id,packet_id) references public.leave_payroll_packets(tenant_id,id),
 foreign key(tenant_id,draft_id) references public.leave_payroll_handoff_drafts(tenant_id,id),
 foreign key(tenant_id,concept_id) references public.leave_payroll_concepts(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_payroll_concept_assn_concept_idx on public.leave_payroll_concept_assignments(tenant_id,concept_id);
create index leave_payroll_concept_assn_actor_idx on public.leave_payroll_concept_assignments(tenant_id,actor_id);
alter table public.leave_payroll_concept_assignments enable row level security;
revoke all on public.leave_payroll_concept_assignments from public,anon,authenticated,service_role;
grant select on public.leave_payroll_concept_assignments to service_role;
create trigger leave_concept_assignment_immutable before update or delete on public.leave_payroll_concept_assignments
 for each row execute function codezero_private.leave_immutable();
create trigger leave_concept_assignment_no_truncate before truncate on public.leave_payroll_concept_assignments
 for each statement execute function codezero_private.leave_immutable();

-- A single draft is not classifiable when it contains different legal categories.
create function codezero_private.leave_draft_payroll_class(t uuid,d uuid)
returns text[] language sql stable set search_path='' as $$
 select case when count(distinct row(p.category,p.jurisdiction_code))=1
  then array[min(p.category::text),min(p.jurisdiction_code)] else null end
 from public.leave_payroll_handoff_drafts h
 join public.leave_request_intervals i on i.tenant_id=h.tenant_id and i.shift_id=h.shift_id
  and i.employee_id=h.employee_id
 join public.leave_requests r on r.tenant_id=i.tenant_id and r.id=i.request_id and r.status='APPROVED'
 join public.time_off_policies p on p.tenant_id=r.tenant_id and p.id=r.policy_id
 where h.tenant_id=t and h.id=d
$$;
revoke all on function codezero_private.leave_draft_payroll_class(uuid,uuid) from public,anon,authenticated,service_role;

create function public.leave_create_payroll_concept(
 t uuid,a uuid,c text,l text,k public.leave_category,j text
) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=a and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_CONCEPT_FORBIDDEN' using errcode='42501';end if;
 if c is null or c !~ '^[A-Z][A-Z0-9_]{1,31}$' or
  l is null or length(btrim(l)) not between 3 and 120 or
  k is null or j is null or j !~ '^[A-Z0-9_]{2,30}$'
 then raise exception 'LEAVE_CONCEPT_INVALID' using errcode='23514';end if;
 insert into public.leave_payroll_concepts(tenant_id,code,label,category,jurisdiction,created_by)
 values(t,c,btrim(l),k,j,a) on conflict(tenant_id,code) do nothing returning id into rid;
 if rid is null then
  select id into rid from public.leave_payroll_concepts
  where tenant_id=t and code=c and label=btrim(l) and category=k and jurisdiction=j;
  if rid is null then raise exception 'LEAVE_CONCEPT_CODE_CONFLICT' using errcode='23514';end if;
 end if;
 return rid;
end $$;
revoke all on function public.leave_create_payroll_concept(uuid,uuid,text,text,public.leave_category,text) from public,anon,authenticated;
grant execute on function public.leave_create_payroll_concept(uuid,uuid,text,text,public.leave_category,text) to service_role;

create function public.leave_map_payroll_concept(
 t uuid,p uuid,d uuid,c uuid,a uuid,key_id uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare pack public.leave_payroll_packets%rowtype;cat public.leave_payroll_concepts%rowtype;
 previous public.leave_payroll_concept_assignments%rowtype; rid uuid; src text[];status text;
begin
 if t is null or p is null or d is null or c is null or a is null or key_id is null
 then raise exception 'LEAVE_MAP_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
 where m.organization_id=t and m.user_id=a and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_MAP_FORBIDDEN' using errcode='42501';end if;
 select * into pack from public.leave_payroll_packets where tenant_id=t and id=p;
 if not found then raise exception 'LEAVE_MAP_PACKET_NOT_FOUND' using errcode='23514';end if;
 perform 1 from public.tt_payroll_periods where organization_id=t and id=pack.period_id for update;
 select * into previous from public.leave_payroll_concept_assignments
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if row(previous.packet_id,previous.draft_id,previous.concept_id,previous.actor_id)
    is distinct from row(p,d,c,a)
  then raise exception 'LEAVE_MAP_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return previous.id;
 end if;
 if not exists(select 1 from public.leave_payroll_packet_reviews r
   where r.tenant_id=t and r.packet_id=p and r.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW')
 then raise exception 'LEAVE_MAP_DOC_REVIEW_REQUIRED' using errcode='23514';end if;
 if not exists(select 1 from public.leave_payroll_packet_items i
   where i.tenant_id=t and i.packet_id=p and i.draft_id=d)
 then raise exception 'LEAVE_MAP_DRAFT_NOT_IN_PACKET' using errcode='23514';end if;
 status:=codezero_private.leave_draft_payroll_readiness(t,d,pack.period_id);
 if status<>'READY_FOR_MANUAL_MAPPING'
 then raise exception 'LEAVE_MAP_STALE:%',status using errcode='23514';end if;
 select * into cat from public.leave_payroll_concepts where tenant_id=t and id=c;
 if not found then raise exception 'LEAVE_MAP_CONCEPT_NOT_FOUND' using errcode='23514';end if;
 src:=codezero_private.leave_draft_payroll_class(t,d);
 if src is null or src is distinct from array[cat.category::text,cat.jurisdiction]
 then raise exception 'LEAVE_MAP_CATEGORY_MISMATCH' using errcode='23514';end if;
 if exists(select 1 from public.leave_payroll_concept_assignments where
  tenant_id=t and packet_id=p and draft_id=d)
 then raise exception 'LEAVE_MAP_ALREADY_ASSIGNED' using errcode='23514';end if;
 insert into public.leave_payroll_concept_assignments(
  tenant_id,packet_id,draft_id,concept_id,actor_id,idempotency_key)
 values(t,p,d,c,a,key_id) returning id into rid;
 return rid;
end $$;
revoke all on function public.leave_map_payroll_concept(uuid,uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.leave_map_payroll_concept(uuid,uuid,uuid,uuid,uuid,uuid) to service_role;
