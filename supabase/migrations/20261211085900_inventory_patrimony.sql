begin;
create table codezero_private.inventory_asset_values(
 org uuid not null,asset uuid not null,actor uuid not null,created timestamptz not null default clock_timestamp(),
 original bigint not null check(original between 0 and 9007199254740991), residual bigint not null check(residual between 0 and original),
 months integer not null check(months between 1 and 1200),start_date date not null,currency text not null check(currency ~ '^[A-Z]{3}$'),
 method text not null check(method in ('linear','none')),primary key(org,asset,created),
 foreign key(org,asset) references public.inventory_assets(organization_id,id)
);
create table codezero_private.inventory_condition_reviews(
 org uuid not null,asset uuid not null,loc uuid not null,actor uuid not null,created timestamptz not null default clock_timestamp(),
 obsolete boolean not null,reason text not null check(length(btrim(reason)) between 1 and 500),
 primary key(org,asset,created),foreign key(org,asset) references public.inventory_assets(organization_id,id)
);
revoke all on codezero_private.inventory_condition_reviews from public,anon,authenticated,service_role;
create table codezero_private.inventory_calendar(
 id uuid primary key,org uuid not null,loc uuid not null,scope text not null,product uuid not null,
 due date not null,interval_days int not null check(interval_days between 0 and 3650),actor uuid not null,
 session_id uuid,foreign key(org,product) references public.inventory_products(organization_id,id),
 foreign key(org,loc) references public.inventory_locations(organization_id,id),
 foreign key(org,session_id) references public.inventory_count_sessions(organization_id,id)
);
create index on codezero_private.inventory_calendar(org,loc,scope,due);
revoke all on codezero_private.inventory_asset_values,codezero_private.inventory_calendar from public,anon,authenticated,service_role;
create function codezero_private.inventory_patrimony(p_org uuid,p_location uuid,p_scope text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; plan codezero_private.inventory_calendar%rowtype; receipt jsonb; answer jsonb;
begin
 if auth.uid() is null or codezero_private.inventory_can(p_org,p_location,p_scope,'view') is not true then raise insufficient_privilege;end if;
 if p_action='schedule' then
 if codezero_private.inventory_can(p_org,p_location,p_scope,'approve') is not true then raise insufficient_privilege;end if;
 select id into strict target from public.inventory_products where organization_id=p_org and scope=p_scope and active and not tracks_lots and id=(p_data->>'product')::uuid;
 insert into codezero_private.inventory_calendar(id,org,loc,scope,product,due,interval_days,actor)
 values((p_data->>'id')::uuid,p_org,p_location,p_scope,target,(p_data->>'due')::date,(p_data->>'days')::integer,auth.uid());
 elsif p_action='start' then
 select * into strict plan from codezero_private.inventory_calendar where org=p_org and loc=p_location and scope=p_scope
 and id=(p_data->>'id')::uuid and session_id is null and due<=current_date for update;
 receipt:=codezero_private.inventory_flow_command(p_org,plan.id,'count_open',jsonb_build_object('location_id',p_location,'product_id',plan.product,'reason','Calendar '||plan.due));
 update codezero_private.inventory_calendar set session_id=(receipt->>'reference_id')::uuid where id=plan.id;
 if plan.interval_days>0 then
 insert into codezero_private.inventory_calendar(id,org,loc,scope,product,due,interval_days,actor)
 values(gen_random_uuid(),p_org,p_location,p_scope,plan.product,current_date+plan.interval_days,plan.interval_days,plan.actor);
 end if;
 elsif p_action='review' then
 if p_scope<>'assets' or codezero_private.inventory_can(p_org,p_location,p_scope,'approve') is not true then raise insufficient_privilege;end if;
 select a.id into strict target from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 where a.organization_id=p_org and c.location_id=p_location and upper(a.tag)=upper(btrim(p_data->>'tag')) and c.status<>'retired' for update;
 insert into codezero_private.inventory_condition_reviews(org,asset,loc,actor,obsolete,reason)
 values(p_org,target,p_location,auth.uid(),(p_data->>'obsolete')::boolean,p_data->>'reason');
 elsif p_action='value' then
 if p_scope<>'assets' or codezero_private.inventory_can(p_org,p_location,'assets','approve') is not true
 or codezero_private.inventory_can(p_org,p_location,'assets','view_cost') is not true then raise insufficient_privilege;end if;
 select a.id into strict target from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 where a.organization_id=p_org and c.location_id=p_location and upper(a.tag)=upper(btrim(p_data->>'tag')) and c.status<>'retired' for update;
 if (p_data->>'start')::date>current_date then raise invalid_parameter_value;end if;
 insert into codezero_private.inventory_asset_values(org,asset,actor,original,residual,months,start_date,currency,method)
 values(p_org,target,auth.uid(),(p_data->>'original')::bigint,(p_data->>'residual')::bigint,(p_data->>'months')::int,(p_data->>'start')::date,p_data->>'currency',p_data->>'method');
 elsif p_action is distinct from 'list' then raise invalid_parameter_value;end if;
 select coalesce(jsonb_agg(q order by due),'[]') into answer from (
 select c.id,c.due,c.interval_days,p.name,p.sku,c.due<=current_date as ready,s.status,p.unit_scale,
 case when s.status='approved' or (s.status='submitted' and s.counted_by<>auth.uid() and codezero_private.inventory_can(p_org,p_location,p_scope,'approve'))
 then s.counted_physical-s.snapshot_physical end difference
 from codezero_private.inventory_calendar c join public.inventory_products p on p.organization_id=c.org and p.id=c.product
 left join public.inventory_count_sessions s on s.organization_id=c.org and s.id=c.session_id
 where c.org=p_org and c.loc=p_location and c.scope=p_scope and (s.id is null or s.counted_by=auth.uid() or codezero_private.inventory_can(p_org,p_location,p_scope,'approve'))) q;
 return answer;
end $$;
create function public.inventory_patrimony(p_org uuid,p_location uuid,p_scope text,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$select codezero_private.inventory_patrimony($1,$2,$3,$4,$5)$$;
revoke all on function public.inventory_patrimony(uuid,uuid,text,text,jsonb),codezero_private.inventory_patrimony(uuid,uuid,text,text,jsonb) from public,anon,service_role;
grant execute on function public.inventory_patrimony(uuid,uuid,text,text,jsonb),codezero_private.inventory_patrimony(uuid,uuid,text,text,jsonb) to authenticated;
commit;
