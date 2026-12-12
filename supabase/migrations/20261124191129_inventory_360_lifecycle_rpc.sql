begin;
-- Lock asset before changing maintenance, and block custody changes while maintenance is active.
create function codezero_private.inventory_maintenance_custody_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.inventory_assets where organization_id=new.organization_id and id=new.asset_id for update;
 if new.kind in ('assign','loan','relocate','retire') and exists(select 1 from public.inventory_maintenance_jobs j where j.organization_id=new.organization_id and j.asset_id=new.asset_id and j.status='in_progress') then
 raise exception 'active maintenance prevents custody change' using errcode='23514';end if;
 return new;
end $$;
create trigger inventory_maintenance_custody_guard before insert on public.inventory_asset_events for each row execute function codezero_private.inventory_maintenance_custody_guard();
revoke all on function codezero_private.inventory_maintenance_custody_guard() from public,anon,authenticated,service_role;

create function codezero_private.inventory_lifecycle_command(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; item uuid:=gen_random_uuid(); ref uuid; loc uuid; prod uuid; lot uuid; asset uuid; member uuid; supplier uuid; scope_key text; why text; q bigint; ver bigint; due timestamptz; typ text; cond text; outcome_text text; scheduled timestamptz; old public.inventory_command_receipts%rowtype; st public.inventory_asset_custody%rowtype; job public.inventory_maintenance_jobs%rowtype; reservation public.inventory_reservations%rowtype; answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'inventory access denied' using errcode='42501';end if;
 case p_kind
 when 'loan' then allowed:=array['asset_id','location_id','custodian_id','expected_version','due_at','reason'];
 when 'maintenance_schedule' then allowed:=array['asset_id','responsible_id','supplier_id','kind','scheduled_at','description'];
 when 'maintenance_start','maintenance_cancel' then allowed:=array['job_id','reason'];
 when 'maintenance_complete' then allowed:=array['job_id','outcome','condition'];
 when 'reserve' then allowed:=array['product_id','location_id','lot_id','quantity','reason'];
 when 'release','fulfill' then allowed:=array['reservation_id','quantity','reason'];
 else raise exception 'unsupported lifecycle command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then raise exception 'unexpected field' using errcode='22023';end if;
 if p_kind in ('reserve','release','fulfill') then
 if p_kind='reserve' then prod:=(p_fields->>'product_id')::uuid;loc:=(p_fields->>'location_id')::uuid;lot:=nullif(p_fields->>'lot_id','')::uuid;
 else ref:=(p_fields->>'reservation_id')::uuid;
 select * into reservation from public.inventory_reservations where organization_id=p_org and id=ref;
 prod:=reservation.product_id;loc:=reservation.location_id;lot:=reservation.lot_id;end if;
 select scope into scope_key from public.inventory_products where organization_id=p_org and id=prod and active;
 if not codezero_private.inventory_can(p_org,loc,scope_key,'operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if jsonb_typeof(p_fields->'quantity') is distinct from 'number' or coalesce(p_fields->>'quantity','') !~ '^[0-9]+$' then raise exception 'invalid quantity' using errcode='22023';end if;
 q:=(p_fields->>'quantity')::bigint;if q<1 or q>9007199254740991 then raise exception 'invalid quantity' using errcode='22023';end if;
 why:=btrim(p_fields->>'reason');
 if coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023';end if;
 else
 scope_key:='assets';
 if p_kind in ('loan','maintenance_schedule') then asset:=(p_fields->>'asset_id')::uuid;
 else ref:=(p_fields->>'job_id')::uuid;
 select * into job from public.inventory_maintenance_jobs where organization_id=p_org and id=ref;asset:=job.asset_id;end if;
 perform 1 from public.inventory_assets where organization_id=p_org and id=asset for update;
 select * into st from public.inventory_asset_custody where organization_id=p_org and asset_id=asset for update;
 if not codezero_private.inventory_can(p_org,st.location_id,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind='loan' then
 loc:=(p_fields->>'location_id')::uuid;member:=(p_fields->>'custodian_id')::uuid;due:=(p_fields->>'due_at')::timestamptz;
 if not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if jsonb_typeof(p_fields->'expected_version') is distinct from 'number' or coalesce(p_fields->>'expected_version','') !~ '^[0-9]+$' then raise exception 'invalid version' using errcode='22023';end if;
 ver:=(p_fields->>'expected_version')::bigint;why:=btrim(p_fields->>'reason');
 if member is null or ver<1 or due is null or not isfinite(due) or coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid loan' using errcode='22023';end if;
 elsif p_kind='maintenance_schedule' then
 member:=(p_fields->>'responsible_id')::uuid;supplier:=nullif(p_fields->>'supplier_id','')::uuid;typ:=p_fields->>'kind';scheduled:=(p_fields->>'scheduled_at')::timestamptz;why:=btrim(p_fields->>'description');
 if typ is null or typ not in ('preventive','corrective','warranty','inspection') or scheduled is null or not isfinite(scheduled) or coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid maintenance' using errcode='22023';end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=member and m.active) or (supplier is not null and not exists(select 1 from public.inventory_suppliers s where s.organization_id=p_org and s.id=supplier and s.active)) then raise exception 'inventory access denied' using errcode='42501';end if;
 else
 select * into job from public.inventory_maintenance_jobs where organization_id=p_org and id=ref for update;
 if p_kind='maintenance_complete' then
 outcome_text:=btrim(p_fields->>'outcome');cond:=p_fields->>'condition';
 if coalesce(length(outcome_text),0) not between 1 and 500 or cond is null or cond not in ('new','good','fair','damaged') then raise exception 'invalid maintenance outcome' using errcode='22023';end if;
 else why:=btrim(p_fields->>'reason');if coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023';end if;end if;
 end if;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if old.command_kind<>p_kind or old.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;return old.result;end if;
 case p_kind
 when 'reserve','release','fulfill' then
 if p_kind='reserve' then ref:=item;end if;
 if p_kind in ('reserve','fulfill') and lot is not null and exists(select 1 from public.inventory_lots l where l.organization_id=p_org and l.product_id=prod and l.id=lot and l.expires_on<current_date) then raise exception 'expired lot' using errcode='23514';end if;
 insert into public.inventory_stock_events(organization_id,product_id,location_id,lot_id,kind,quantity,reference_id,actor_id,reason) values(p_org,prod,loc,lot,p_kind,q,ref,actor,why);
 when 'loan' then
 ref:=asset;
 insert into public.inventory_asset_events(organization_id,id,asset_id,kind,expected_version,actor_id,custodian_id,location_id,due_at,reason) values(p_org,item,asset,'loan',ver,actor,member,loc,due,why);
 when 'maintenance_schedule' then
 if st.status='retired' then raise exception 'retired asset' using errcode='23514';end if;
 ref:=item;
 insert into public.inventory_maintenance_jobs(organization_id,id,asset_id,kind,responsible_id,supplier_id,scheduled_at,description) values(p_org,ref,asset,typ,member,supplier,scheduled,why);
 when 'maintenance_start' then
 if job.status<>'scheduled' or st.status<>'stored' or st.condition='lost' then raise exception 'asset must be available for maintenance' using errcode='23514';end if;
 update public.inventory_maintenance_jobs set status='in_progress' where organization_id=p_org and id=ref;
 insert into public.inventory_asset_events(organization_id,id,asset_id,kind,expected_version,actor_id,location_id,condition,reason) values(p_org,item,asset,'condition',st.version,actor,st.location_id,'maintenance',why);
 when 'maintenance_complete' then
 if job.status<>'in_progress' or st.status<>'stored' or st.condition<>'maintenance' then raise exception 'invalid maintenance stage' using errcode='23514';end if;
 update public.inventory_maintenance_jobs set status='completed',completed_at=clock_timestamp(),outcome=outcome_text where organization_id=p_org and id=ref;
 insert into public.inventory_asset_events(organization_id,id,asset_id,kind,expected_version,actor_id,location_id,condition,reason) values(p_org,item,asset,'condition',st.version,actor,st.location_id,cond,'Maintenance completed: '||outcome_text);
 when 'maintenance_cancel' then
 if job.status<>'scheduled' then raise exception 'only scheduled maintenance can be cancelled' using errcode='23514';end if;
 update public.inventory_maintenance_jobs set status='cancelled' where organization_id=p_org and id=ref;
 end case;
 answer:=jsonb_build_object('ok',true,'event_id',item,'reference_id',ref);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,p_kind,p_fields,answer);
 return answer;
end $$;
revoke all on function codezero_private.inventory_lifecycle_command(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_lifecycle_command(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.inventory_submit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_kind in ('asset','product','supplier','contact','attach','detach') then codezero_private.inventory_catalog_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('purchase','purchase_submit','purchase_approve','purchase_cancel','purchase_receive') then codezero_private.inventory_purchase_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('dispatch','transfer_receive','count_open','count_submit','count_approve','count_cancel') then codezero_private.inventory_flow_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('loan','maintenance_schedule','maintenance_start','maintenance_complete','maintenance_cancel','reserve','release','fulfill') then codezero_private.inventory_lifecycle_command(p_org,p_request,p_kind,p_fields)
 else codezero_private.inventory_execute_command(p_org,p_request,p_kind,p_fields) end;
$$;
commit;