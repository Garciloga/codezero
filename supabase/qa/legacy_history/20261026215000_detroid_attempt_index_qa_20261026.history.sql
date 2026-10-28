set local lock_timeout='5s';
create index detroid_attempts_owner_created on codezero_private.detroid_attempts(owner_id,created_at desc,id desc);
create function public.list_detroid_attempts(p_actor uuid,p_before_at timestamptz default null,p_before_id text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare entries jsonb; more boolean;
begin
 perform 1 from public.profiles where id=p_actor and status='active';
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if (p_before_at is null) <> (p_before_id is null)
  or (p_before_at is not null and not isfinite(p_before_at))
  or (p_before_id is not null and p_before_id !~ '^[a-zA-Z0-9_-]{1,100}$') then raise exception 'INVALID_ATTEMPT_CURSOR';end if;
 with page as (
  select id,scenario_id,scenario_version,company,revision,created_at,updated_at
  from codezero_private.detroid_attempts
  where owner_id=p_actor and (p_before_at is null or (created_at,id)<(p_before_at,p_before_id))
  order by created_at desc,id desc limit 11
 ), numbered as (select *,row_number() over(order by created_at desc,id desc) n from page)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'scenarioId',scenario_id,'scenarioVersion',scenario_version,'company',company,'revision',revision,
  'createdAt',to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'updatedAt',to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) order by created_at desc,id desc) filter(where n<=10),'[]'::jsonb),coalesce(bool_or(n>10),false)
 into entries,more from numbered;
 return jsonb_build_object('attempts',entries,'nextCursor',case when more then (entries->9->>'createdAt')||'~'||(entries->9->>'id') else null end);
end;
$$;
revoke all on function public.list_detroid_attempts(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.list_detroid_attempts(uuid,timestamptz,text) to service_role;
