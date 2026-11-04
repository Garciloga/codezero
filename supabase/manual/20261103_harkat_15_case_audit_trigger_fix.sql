-- Fix an existing multi-table audit trigger that dereferenced columns absent on other records.
-- Keep every employer case event audited; never disable triggers or weaken RLS.
begin;
create or replace function public.talent_employer_case_audit()
returns trigger
language plpgsql
security invoker
set search_path=pg_catalog,public
as $$
declare
 actor uuid;
 payload jsonb;
 old_status text;
 new_status text;
begin
 payload:=to_jsonb(new);
 actor:=coalesce(
  nullif(payload->>'updated_by','')::uuid,
  nullif(payload->>'created_by','')::uuid,
  nullif(payload->>'submitted_by','')::uuid,
  nullif(payload->>'actor_id','')::uuid
 );
 if actor is null then
  raise exception 'TALENT_CASE_AUDIT_ACTOR_REQUIRED' using errcode='23514';
 end if;
 new_status:=payload->>'status';
 if TG_OP='INSERT' then
  insert into public.talent_employer_case_history(request_id,actor_id,entity_kind,entity_id,action)
  values(new.request_id,actor,TG_TABLE_NAME,new.id,coalesce(new_status,'recorded'));
 elsif TG_OP='UPDATE' then
  old_status:=to_jsonb(old)->>'status';
  if old_status is distinct from new_status then
   insert into public.talent_employer_case_history(request_id,actor_id,entity_kind,entity_id,action)
   values(new.request_id,actor,TG_TABLE_NAME,new.id,coalesce(new_status,'recorded'));
  end if;
 end if;
 return new;
end;
$$;
revoke all on function public.talent_employer_case_audit() from public,anon,authenticated;
grant execute on function public.talent_employer_case_audit() to service_role;
commit;