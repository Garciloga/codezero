begin;
create table public.inventory_retirement_requests(
 organization_id uuid not null,id uuid not null default gen_random_uuid(),asset_id uuid not null,location_id uuid not null,
 expected_version bigint not null check(expected_version>0),requested_by uuid not null,requested_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(btrim(reason)) between 1 and 500),disposition text not null check(disposition in ('recycle','dispose','donate','sell','loss','other')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 decided_by uuid,decided_at timestamptz,decision_reason text,retirement_event_id uuid,
 primary key(organization_id,id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,requested_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,decided_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,retirement_event_id) references public.inventory_asset_events(organization_id,id),
 check((status='pending')=(decided_by is null)),check((decided_by is null)=(decided_at is null)),
 check(status not in ('approved','rejected') or decided_by<>requested_by),check((status='approved')=(retirement_event_id is not null)),
 check(status='pending' or coalesce(length(btrim(decision_reason)),0) between 1 and 500)
);
create unique index inventory_one_pending_retirement on public.inventory_retirement_requests(organization_id,asset_id) where status='pending';
alter table public.inventory_retirement_requests enable row level security;
revoke all on public.inventory_retirement_requests from public,anon,authenticated,service_role;

create function codezero_private.inventory_retirement_command(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; asset uuid; ref uuid; item uuid:=gen_random_uuid(); st public.inventory_asset_custody%rowtype; rr public.inventory_retirement_requests%rowtype; old public.inventory_command_receipts%rowtype; why text; disposition_value text; answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'inventory access denied' using errcode='42501';end if;
 case p_kind
 when 'retirement_request' then allowed:=array['asset_id','reason','disposition'];
 when 'retirement_approve','retirement_reject','retirement_cancel' then allowed:=array['retirement_id','reason'];
 else raise exception 'invalid retirement command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then raise exception 'unexpected field' using errcode='22023';end if;
 why:=btrim(p_fields->>'reason');if coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023';end if;
 if p_kind='retirement_request' then
 asset:=(p_fields->>'asset_id')::uuid;disposition_value:=p_fields->>'disposition';
 if disposition_value is null or disposition_value not in ('recycle','dispose','donate','sell','loss','other') then raise exception 'invalid disposition' using errcode='22023';end if;
 else ref:=(p_fields->>'retirement_id')::uuid;
 select * into rr from public.inventory_retirement_requests where organization_id=p_org and id=ref;asset:=rr.asset_id;end if;
 -- Match catalog accessory lock ordering, so links cannot change during approval.
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 perform 1 from public.inventory_assets where organization_id=p_org and id=asset for update;
 select * into st from public.inventory_asset_custody where organization_id=p_org and asset_id=asset for update;
 if not codezero_private.inventory_can(p_org,st.location_id,'assets',case when p_kind in ('retirement_approve','retirement_reject') then 'approve' else 'operate' end) then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind<>'retirement_request' then
 select * into rr from public.inventory_retirement_requests where organization_id=p_org and id=ref for update;
 if not codezero_private.inventory_can(p_org,rr.location_id,'assets',case when p_kind in ('retirement_approve','retirement_reject') then 'approve' else 'operate' end) then raise exception 'inventory access denied' using errcode='42501';end if;
 if (p_kind='retirement_cancel' and rr.requested_by<>actor) or (p_kind in ('retirement_approve','retirement_reject') and rr.requested_by=actor) then raise exception 'retirement actor denied' using errcode='42501';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if old.command_kind<>p_kind or old.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;return old.result;end if;
 if p_kind<>'retirement_request' and rr.status<>'pending' then raise exception 'closed retirement request' using errcode='23514';end if;
 if p_kind in ('retirement_request','retirement_approve') then
 if st.status<>'stored' or st.condition='maintenance' or exists(select 1 from public.inventory_maintenance_jobs j where j.organization_id=p_org and j.asset_id=asset and j.status in ('scheduled','in_progress')) or exists(select 1 from public.inventory_accessory_links l where l.organization_id=p_org and (l.parent_id=asset or l.child_id=asset)) then raise exception 'asset unavailable for retirement' using errcode='23514';end if;
 end if;
 case p_kind
 when 'retirement_request' then
 ref:=item;
 insert into public.inventory_retirement_requests(organization_id,id,asset_id,location_id,expected_version,requested_by,reason,disposition) values(p_org,ref,asset,st.location_id,st.version,actor,why,disposition_value);
 when 'retirement_approve' then
 if st.version<>rr.expected_version or st.location_id<>rr.location_id then raise exception 'asset changed; new request required' using errcode='23514';end if;
 insert into public.inventory_asset_events(organization_id,id,asset_id,kind,expected_version,actor_id,location_id,approval_ref,reason) values(p_org,item,asset,'retire',st.version,actor,st.location_id,ref::text,'Approved retirement: '||rr.reason);
 update public.inventory_retirement_requests set status='approved',decided_by=actor,decided_at=clock_timestamp(),decision_reason=why,retirement_event_id=item where organization_id=p_org and id=ref;
 when 'retirement_reject','retirement_cancel' then
 update public.inventory_retirement_requests set status=case when p_kind='retirement_reject' then 'rejected' else 'cancelled' end,decided_by=actor,decided_at=clock_timestamp(),decision_reason=why where organization_id=p_org and id=ref;
 end case;
 answer:=jsonb_build_object('ok',true,'event_id',item,'reference_id',ref);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,p_kind,p_fields,answer);
 return answer;
end $$;
revoke all on function codezero_private.inventory_retirement_command(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_retirement_command(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.inventory_submit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_kind in ('asset','product','supplier','contact','attach','detach') then codezero_private.inventory_catalog_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('purchase','purchase_submit','purchase_approve','purchase_cancel','purchase_receive') then codezero_private.inventory_purchase_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('dispatch','transfer_receive','count_open','count_submit','count_approve','count_cancel') then codezero_private.inventory_flow_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('loan','maintenance_schedule','maintenance_start','maintenance_complete','maintenance_cancel','reserve','release','fulfill') then codezero_private.inventory_lifecycle_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('retirement_request','retirement_approve','retirement_reject','retirement_cancel') then codezero_private.inventory_retirement_command(p_org,p_request,p_kind,p_fields)
 else codezero_private.inventory_execute_command(p_org,p_request,p_kind,p_fields) end;
$$;
commit;