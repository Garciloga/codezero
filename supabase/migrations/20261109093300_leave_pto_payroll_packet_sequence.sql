-- Same-transaction created_at ties are common in multi-step QA and batch jobs.
-- Preserve an unambiguous append-only order of payroll evidence packages.
alter table public.leave_payroll_packets
 add column packet_sequence bigint generated always as identity;
create unique index leave_payroll_packets_sequence_uq
 on public.leave_payroll_packets(tenant_id,packet_sequence);

create or replace function public.leave_list_payroll_packets(
 p_tenant uuid,p_actor uuid,p_limit integer default 50
) returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text; active_member boolean; rows jsonb;
begin
 if p_tenant is null or p_actor is null or p_limit is null or p_limit<1 or p_limit>100
 then raise exception 'LEAVE_PACKET_LIST_INVALID' using errcode='23514';end if;
 select role,active into role_name,active_member from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(active_member,false) or role_name not in ('admin','owner')
 then raise exception 'LEAVE_PACKET_LIST_ADMIN_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',p.id,'packetSequence',p.packet_sequence,'periodId',p.period_id,'createdAt',p.created_at,
  'preparedByActorId',p.prepared_by_actor_id,'manifestSha256',p.manifest_sha256,
  'itemCount',jsonb_array_length(p.manifest->'items'),
  'documentReview',coalesce(rev.decision,'PENDING_INDEPENDENT_REVIEW'),
  'reviewedByActorId',rev.reviewed_by_actor_id,
  'handoffState',case when rev.decision='RETURN_FOR_REWORK' then 'RETURNED'
    when exists(select 1 from public.leave_payroll_packet_items item
      where item.tenant_id=p.tenant_id and item.packet_id=p.id
       and codezero_private.leave_draft_payroll_readiness(p.tenant_id,item.draft_id,p.period_id)
         <>'READY_FOR_MANUAL_MAPPING') then 'STALE'
    when rev.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW' then 'ACKNOWLEDGED_EVIDENCE'
    else 'PENDING_INDEPENDENT_REVIEW' end,
  'payrollAuthorized',false,'paid',false
 ) order by p.created_at desc,p.id desc),'[]'::jsonb) into rows
 from (select * from public.leave_payroll_packets
       where tenant_id=p_tenant order by packet_sequence desc limit p_limit) p
 left join public.leave_payroll_packet_reviews rev
   on rev.tenant_id=p.tenant_id and rev.packet_id=p.id;
 return rows;
end $$;
