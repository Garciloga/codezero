-- QA discovered PostgreSQL does not support min(uuid).
create or replace function public.leave_publish_holiday_calendar(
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
 select count(*),(array_agg(id order by id))[1] into prior_count,existing_id from public.holiday_calendars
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
