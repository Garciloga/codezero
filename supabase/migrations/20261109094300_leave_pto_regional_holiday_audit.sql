-- Regional holiday calendar revisions for Time Off; replaces the CURRENT source
-- used by previews, preserving all former calendar versions as append-only audit.
create table public.leave_holiday_calendar_revisions(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.organizations(id),
 calendar_id uuid not null references public.holiday_calendars(id),
 revision_no integer not null check(revision_no>0),
 country_code text not null check(country_code~'^[A-Z]{2}$'),
 region_code text,
 calendar_name text not null check(length(btrim(calendar_name)) between 3 and 120),
 holidays jsonb not null check(jsonb_typeof(holidays)='array'),
 actor_id uuid not null,
 reason text not null check(length(btrim(reason)) between 10 and 1000),
 created_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,calendar_id,revision_no),
 unique(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_holiday_revision_calendar_idx on public.leave_holiday_calendar_revisions(tenant_id,calendar_id,revision_no desc);
create index leave_holiday_revision_actor_idx on public.leave_holiday_calendar_revisions(tenant_id,actor_id);
alter table public.leave_holiday_calendar_revisions enable row level security;
revoke all on public.leave_holiday_calendar_revisions from public,anon,authenticated,service_role;
grant select on public.leave_holiday_calendar_revisions to service_role;
create trigger leave_holiday_revision_immutable before update or delete on public.leave_holiday_calendar_revisions
 for each row execute function codezero_private.leave_immutable();
create trigger leave_holiday_revision_no_truncate before truncate on public.leave_holiday_calendar_revisions
 for each statement execute function codezero_private.leave_immutable();

create function public.leave_publish_holiday_calendar(
 p_tenant uuid,p_actor uuid,p_country text,p_region text,
 p_name text,p_holidays jsonb,p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare h jsonb;day_str text;holidays_count int;unique_count int;valid_count int;
 existing_id uuid;prior_count int;next_revision int;rid uuid;clean_region text;
begin
 if p_tenant is null or p_actor is null or p_country is null
 or p_country !~ '^[A-Z]{2}$' or p_name is null
 or length(btrim(p_name)) not between 3 and 120
 or p_reason is null or length(btrim(p_reason)) not between 10 and 1000
 or p_holidays is null or jsonb_typeof(p_holidays)<>'array'
 then raise exception 'LEAVE_HOLIDAY_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships
  where organization_id=p_tenant and user_id=p_actor and active and role in ('admin','owner'))
 then raise exception 'LEAVE_HOLIDAY_ADMIN_REQUIRED' using errcode='42501';end if;
 clean_region:=nullif(btrim(coalesce(p_region,'')),'');
 if clean_region is not null and (length(clean_region)>24 or clean_region !~ '^[A-Z0-9_-]+$'
  or left(clean_region,2)<>p_country)
 then raise exception 'LEAVE_HOLIDAY_REGION_INVALID' using errcode='23514';end if;
 holidays_count:=jsonb_array_length(p_holidays);
 if holidays_count>370 then raise exception 'LEAVE_HOLIDAY_TOO_MANY' using errcode='23514';end if;
 for h in select value from jsonb_array_elements(p_holidays) loop
  if jsonb_typeof(h)<>'object' or jsonb_typeof(h->'date')<>'string' or
    jsonb_typeof(h->'name')<>'string' or h->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or length(btrim(h->>'name')) not between 3 and 120
  then raise exception 'LEAVE_HOLIDAY_BAD_ITEM' using errcode='23514';end if;
  day_str:=h->>'date';
  begin
   if to_char(to_date(day_str,'YYYY-MM-DD'),'YYYY-MM-DD')<>day_str
   then raise exception 'LEAVE_HOLIDAY_INVALID_DATE' using errcode='23514';end if;
  exception when datetime_field_overflow or invalid_datetime_format then
   raise exception 'LEAVE_HOLIDAY_INVALID_DATE' using errcode='23514';
  end;
 end loop;
 select count(distinct e.value->>'date') into unique_count
 from jsonb_array_elements(p_holidays) e;
 if unique_count<>holidays_count
 then raise exception 'LEAVE_HOLIDAY_DUPLICATE_DATES' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_country||coalesce(clean_region,''),0));
 select count(*),min(id) into prior_count,existing_id from public.holiday_calendars
 where tenant_id=p_tenant and country_code=p_country
   and region_code is not distinct from clean_region;
 if prior_count>1 then raise exception 'LEAVE_HOLIDAY_EXISTING_DUPLICATE_CALENDARS' using errcode='23514';end if;
 if existing_id is null then
  insert into public.holiday_calendars(tenant_id,name,country_code,region_code,holidays)
  values(p_tenant,btrim(p_name),p_country,clean_region,p_holidays) returning id into existing_id;
 else
  update public.holiday_calendars set name=btrim(p_name),holidays=p_holidays
  where tenant_id=p_tenant and id=existing_id;
 end if;
 select coalesce(max(revision_no),0)+1 into next_revision
 from public.leave_holiday_calendar_revisions
 where tenant_id=p_tenant and calendar_id=existing_id;
 insert into public.leave_holiday_calendar_revisions(
  tenant_id,calendar_id,revision_no,country_code,region_code,
  calendar_name,holidays,actor_id,reason)
 values(p_tenant,existing_id,next_revision,p_country,clean_region,
  btrim(p_name),p_holidays,p_actor,btrim(p_reason)) returning id into rid;
 return jsonb_build_object('calendarId',existing_id,'revisionId',rid,
 'revision',next_revision,'holidayCount',holidays_count,'auditStored',true);
end $$;
revoke all on function public.leave_publish_holiday_calendar(uuid,uuid,text,text,text,jsonb,text)
 from public,anon,authenticated;
grant execute on function public.leave_publish_holiday_calendar(uuid,uuid,text,text,text,jsonb,text)
 to service_role;

create function public.leave_list_holiday_calendars(
 p_tenant uuid,p_actor uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare results jsonb;
begin
 if not exists(select 1 from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor and active)
 then raise exception 'LEAVE_HOLIDAY_MEMBER_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',c.id,'name',c.name,'countryCode',c.country_code,
 'regionCode',c.region_code,'holidays',c.holidays,
 'latestRevision',coalesce((select max(v.revision_no)
  from public.leave_holiday_calendar_revisions v where v.tenant_id=c.tenant_id and v.calendar_id=c.id),0)
 ) order by c.country_code,c.region_code,c.id),'[]'::jsonb)
 into results from public.holiday_calendars c where c.tenant_id=p_tenant;
 return results;
end $$;
revoke all on function public.leave_list_holiday_calendars(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_list_holiday_calendars(uuid,uuid) to service_role;
