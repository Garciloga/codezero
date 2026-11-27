-- Atomic company bulk departures. Validated with disposable PGlite fixtures; apply through normal migration review.
begin;
create table public.company_bulk_departure_receipts (
 organization_id uuid not null references public.organizations(id),
 request_id uuid not null,
 actor_id uuid not null,
 request_rows jsonb not null,
 expected_used integer not null check(expected_used>=0),
 result jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,request_id),
 check(jsonb_typeof(request_rows)='array' and jsonb_array_length(request_rows) between 1 and 100)
);
create index company_bulk_departure_receipts_org_created_idx
 on public.company_bulk_departure_receipts(organization_id,created_at desc,request_id desc);
alter table public.company_bulk_departure_receipts enable row level security;
revoke all on public.company_bulk_departure_receipts from public,anon,authenticated,service_role;
grant select,insert on public.company_bulk_departure_receipts to service_role;

-- Entire batch, existing offboard RPC calls and receipt commit together.
-- API supplies p_actor from authenticated session, not from request JSON.
create function public.company_execute_bulk_departures(
 p_org uuid,p_actor uuid,p_request uuid,p_expected_used integer,p_rows jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_saved public.company_bulk_departure_receipts%rowtype;
 v_row jsonb;
 v_target uuid;
 v_successor uuid;
 v_reason text;
 v_ids uuid[]:=array[]::uuid[];
 v_done uuid[]:=array[]::uuid[];
 v_path uuid[];
 v_cursor uuid;
 v_next uuid;
 v_results jsonb:='[]'::jsonb;
 v_before integer;
 v_after integer;
 v_result jsonb;
 v_member public.organization_memberships%rowtype;
begin
 if p_org is null or p_actor is null or p_request is null or p_expected_used is null or p_expected_used<0
  or p_rows is null or jsonb_typeof(p_rows)<>'array' then raise exception 'INVALID_BATCH'; end if;
 if jsonb_array_length(p_rows) not between 1 and 100 then raise exception 'INVALID_BATCH'; end if;
 -- Shared lock convention from offboard_company_member: serialize company seat mutations.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE'; end if;
 perform 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor
  and active and role in ('owner','admin') for share;
 if not found then raise exception 'FORBIDDEN'; end if;

 select * into v_saved from public.company_bulk_departure_receipts
 where organization_id=p_org and request_id=p_request;
 if found then
  if v_saved.actor_id<>p_actor or v_saved.request_rows<>p_rows or v_saved.expected_used<>p_expected_used
  then raise exception 'REQUEST_ID_CONFLICT'; end if;
  return v_saved.result;
 end if;
 v_before:=public.company_seat_usage(p_org);
 if v_before is distinct from p_expected_used then raise exception 'SEAT_USAGE_CHANGED'; end if;

 -- Lock membership rows in canonical order before validating the hierarchy.
 perform 1 from public.organization_memberships where organization_id=p_org order by user_id for update;
 for v_row in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(v_row)<>'object'
   or not (v_row ? 'target_id' and v_row ? 'reason' and v_row ? 'expected_activated_at')
   or (v_row - array['target_id','successor_id','reason','expected_activated_at'])<>'{}'::jsonb
  then raise exception 'INVALID_ROW'; end if;
  v_target:=(v_row->>'target_id')::uuid;
  v_reason:=v_row->>'reason';
  if v_target is null or v_target=p_actor or v_target=any(v_ids) or v_reason is null
   or v_reason not in ('left_company','role_change','other') then raise exception 'INVALID_TARGET_OR_REASON'; end if;
  select * into v_member from public.organization_memberships
  where organization_id=p_org and user_id=v_target and active;
  if not found or v_member.role='owner' then raise exception 'PROTECTED_OR_INACTIVE_TARGET'; end if;
  if v_member.last_activated_at is distinct from (v_row->>'expected_activated_at')::timestamptz
   then raise exception 'MEMBER_VERSION_CHANGED'; end if;
  v_ids:=array_append(v_ids,v_target);
 end loop;

 for v_row in select value from jsonb_array_elements(p_rows) loop
  v_target:=(v_row->>'target_id')::uuid;
  v_successor:=nullif(v_row->>'successor_id','')::uuid;
  if v_successor is null and exists(
   select 1 from public.organization_memberships m where m.organization_id=p_org
    and m.active and m.reports_to=v_target and not(m.user_id=any(v_ids))
  ) then raise exception 'SUCCESSOR_REQUIRED'; end if;
  if v_successor is not null then
   if v_successor=any(v_ids) or not exists(
    select 1 from public.organization_memberships m where m.organization_id=p_org
     and m.user_id=v_successor and m.active and m.role in ('owner','admin','manager','supervisor')
   ) then raise exception 'INVALID_SUCCESSOR'; end if;
   v_cursor:=v_successor;v_path:=array[]::uuid[];
   while v_cursor is not null loop
    if v_cursor=v_target or v_cursor=any(v_path) then raise exception 'HIERARCHY_CYCLE'; end if;
    v_path:=array_append(v_path,v_cursor);
    select reports_to into v_next from public.organization_memberships m
     where m.organization_id=p_org and m.user_id=v_cursor and m.active;
    if not found then raise exception 'INVALID_SUCCESSOR_HIERARCHY'; end if;
    v_cursor:=v_next;
   end loop;
  end if;
 end loop;

 -- Process departing direct reports first. The existing RPC rechecks permissions,
 -- updates membership and seat history, and may raise; any raise rolls back all rows.
 while cardinality(v_done)<cardinality(v_ids) loop
  select j.value into v_row from jsonb_array_elements(p_rows) with ordinality j(value,ord)
  where not ((j.value->>'target_id')::uuid=any(v_done))
   and not exists(
    select 1 from public.organization_memberships m where m.organization_id=p_org and m.active
    and m.reports_to=(j.value->>'target_id')::uuid and m.user_id=any(v_ids)
    and not(m.user_id=any(v_done))
   ) order by j.ord limit 1;
  if not found then raise exception 'DEPARTURE_HIERARCHY_CYCLE'; end if;
  v_target:=(v_row->>'target_id')::uuid;
  v_successor:=nullif(v_row->>'successor_id','')::uuid;
  perform public.offboard_company_member(p_org,p_actor,v_target,v_successor,v_row->>'reason');
  v_done:=array_append(v_done,v_target);
  v_results:=v_results||jsonb_build_array(jsonb_build_object('target_id',v_target,'status','APPLIED'));
 end loop;
 v_after:=public.company_seat_usage(p_org);
 -- Actual seat usage may include invitations or reserved seats. Never claim more
 -- capacity than the authoritative usage returned after all mutations.
 v_result:=jsonb_build_object('status','COMPLETED','request_id',p_request,
  'used_before',v_before,'used_after',v_after,'rows',v_results);
 insert into public.company_bulk_departure_receipts(organization_id,request_id,actor_id,request_rows,expected_used,result)
 values(p_org,p_request,p_actor,p_rows,p_expected_used,v_result);
 return v_result;
end;
$$;
revoke all on function public.company_execute_bulk_departures(uuid,uuid,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.company_execute_bulk_departures(uuid,uuid,uuid,integer,jsonb) to service_role;
commit;
