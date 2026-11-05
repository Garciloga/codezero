-- Independent classification signoff; never approves monetary payroll/export.
create table public.leave_payroll_concept_reviews(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,
 packet_id uuid not null,reviewed_by uuid not null,
 decision text not null check(decision in ('ACKNOWLEDGE_CONCEPT_MAPPING','RETURN_CONCEPT_MAPPING')),
 reason text not null check(length(btrim(reason)) between 10 and 2000),
 idempotency_key uuid not null,created_at timestamptz not null default now(),
 unique(tenant_id,packet_id),unique(tenant_id,idempotency_key),
 foreign key(tenant_id,packet_id) references public.leave_payroll_packets(tenant_id,id),
 foreign key(tenant_id,reviewed_by) references public.organization_memberships(organization_id,user_id)
);
create index leave_concept_reviews_actor_fk_idx on public.leave_payroll_concept_reviews(tenant_id,reviewed_by);
alter table public.leave_payroll_concept_reviews enable row level security;
revoke all on public.leave_payroll_concept_reviews from public,anon,authenticated,service_role;
grant select on public.leave_payroll_concept_reviews to service_role;
create trigger leave_concept_review_immutable before update or delete on public.leave_payroll_concept_reviews
 for each row execute function codezero_private.leave_immutable();
create trigger leave_concept_review_no_truncate before truncate on public.leave_payroll_concept_reviews
 for each statement execute function codezero_private.leave_immutable();

create function public.leave_review_payroll_concepts(
 t uuid,p uuid,a uuid,decision_code text,why text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare pack public.leave_payroll_packets%rowtype;
 previous public.leave_payroll_concept_reviews%rowtype;
 required_count integer; mapped_count integer; item record; rid uuid; status text;
begin
 if t is null or p is null or a is null or key_id is null
  or decision_code not in ('ACKNOWLEDGE_CONCEPT_MAPPING','RETURN_CONCEPT_MAPPING')
  or why is null or length(btrim(why)) not between 10 and 2000
 then raise exception 'LEAVE_CONCEPT_REVIEW_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=a and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_CONCEPT_REVIEW_FORBIDDEN' using errcode='42501';end if;
 select * into pack from public.leave_payroll_packets where tenant_id=t and id=p;
 if not found then raise exception 'LEAVE_CONCEPT_REVIEW_PACKET_NOT_FOUND' using errcode='23514';end if;
 perform 1 from public.tt_payroll_periods where organization_id=t and id=pack.period_id for update;
 select * into previous from public.leave_payroll_concept_reviews
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if row(previous.packet_id,previous.reviewed_by,previous.decision,previous.reason)
   is distinct from row(p,a,decision_code,why)
  then raise exception 'LEAVE_CONCEPT_REVIEW_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('reviewId',previous.id,'decision',previous.decision,
   'replayed',true,'payrollAuthorized',false,'exportAuthorized',false);
 end if;
 if exists(select 1 from public.leave_payroll_concept_reviews where tenant_id=t and packet_id=p)
 then raise exception 'LEAVE_CONCEPT_REVIEW_ALREADY_DECIDED' using errcode='23514';end if;
 if pack.prepared_by_actor_id=a or exists(
  select 1 from public.leave_payroll_concept_assignments x
   where x.tenant_id=t and x.packet_id=p and x.actor_id=a
 ) then raise exception 'LEAVE_CONCEPT_SELF_REVIEW_FORBIDDEN' using errcode='42501';end if;
 if decision_code='ACKNOWLEDGE_CONCEPT_MAPPING' then
  if not exists(select 1 from public.leave_payroll_packet_reviews
    where tenant_id=t and packet_id=p and decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW')
  then raise exception 'LEAVE_CONCEPT_DOC_REVIEW_REQUIRED' using errcode='23514';end if;
  select count(*) into required_count from public.leave_payroll_packet_items
  where tenant_id=t and packet_id=p;
  select count(*) into mapped_count from public.leave_payroll_concept_assignments
  where tenant_id=t and packet_id=p;
  if required_count<1 or required_count<>mapped_count
  then raise exception 'LEAVE_CONCEPT_MAPPING_INCOMPLETE' using errcode='23514';end if;
  if pack.manifest_sha256<>encode(sha256(convert_to(pack.manifest::text,'UTF8')),'hex')
  then raise exception 'LEAVE_CONCEPT_MANIFEST_TAMPERED' using errcode='23514';end if;
  for item in select x.draft_id,c.category,c.jurisdiction
   from public.leave_payroll_concept_assignments x
   join public.leave_payroll_concepts c on c.tenant_id=x.tenant_id and c.id=x.concept_id
   where x.tenant_id=t and x.packet_id=p loop
   status:=codezero_private.leave_draft_payroll_readiness(t,item.draft_id,pack.period_id);
   if status<>'READY_FOR_MANUAL_MAPPING'
   then raise exception 'LEAVE_CONCEPT_MAPPING_STALE:%',status using errcode='23514';end if;
   if codezero_private.leave_draft_payroll_class(t,item.draft_id)
    is distinct from array[item.category::text,item.jurisdiction]
   then raise exception 'LEAVE_CONCEPT_CLASS_CHANGED' using errcode='23514';end if;
  end loop;
 end if;
 insert into public.leave_payroll_concept_reviews(
 tenant_id,packet_id,reviewed_by,decision,reason,idempotency_key)
 values(t,p,a,decision_code,btrim(why),key_id) returning id into rid;
 return jsonb_build_object('reviewId',rid,'decision',decision_code,'replayed',false,
  'payrollAuthorized',false,'exportAuthorized',false);
end $$;
revoke all on function public.leave_review_payroll_concepts(uuid,uuid,uuid,text,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_review_payroll_concepts(uuid,uuid,uuid,text,text,uuid)
 to service_role;

create function public.leave_list_payroll_concepts(
 t uuid,a uuid,p uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.organization_memberships m
 where m.organization_id=t and m.user_id=a and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_CONCEPT_LIST_FORBIDDEN' using errcode='42501';end if;
 if p is not null and not exists(select 1 from public.leave_payroll_packets
 where tenant_id=t and id=p)
 then raise exception 'LEAVE_CONCEPT_LIST_PACKET_NOT_FOUND' using errcode='23514';end if;
 select jsonb_build_object(
  'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'code',c.code,
    'label',c.label,'category',c.category,'jurisdiction',c.jurisdiction) order by c.code)
    from public.leave_payroll_concepts c where c.tenant_id=t),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('draftId',i.draft_id,
    'sourceClass',codezero_private.leave_draft_payroll_class(t,i.draft_id),
    'conceptId',x.concept_id,'code',c.code,'mappedBy',x.actor_id) order by i.draft_id)
    from public.leave_payroll_packet_items i
    left join public.leave_payroll_concept_assignments x on
     x.tenant_id=i.tenant_id and x.packet_id=i.packet_id and x.draft_id=i.draft_id
    left join public.leave_payroll_concepts c on c.tenant_id=x.tenant_id and c.id=x.concept_id
    where i.tenant_id=t and i.packet_id=p),'[]'::jsonb),
  'review',(select jsonb_build_object('decision',r.decision,'reason',r.reason,
    'reviewedBy',r.reviewed_by) from public.leave_payroll_concept_reviews r
    where r.tenant_id=t and r.packet_id=p),
  'payrollAuthorized',false,'exportAuthorized',false) into result;
 return result;
end $$;
revoke all on function public.leave_list_payroll_concepts(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_list_payroll_concepts(uuid,uuid,uuid) to service_role;
