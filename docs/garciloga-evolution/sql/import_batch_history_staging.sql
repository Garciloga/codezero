-- EVOLUTION F4 audit history RPC (DRAFT, NOT A REMOTE MIGRATION).
-- Apply only AFTER import_batch_staging.sql in a local disposable instance.
-- Deliberately excludes CSV, email, staff identifiers and idempotency keys.
-- All privileges and the function become visible in ONE transaction.
begin;
do $preflight$
begin
 if to_regclass('codezero_private.evolution_import_audit') is null
    or to_regclass('codezero_private.evolution_import_batches') is null
 then raise exception 'EVOLUTION_IMPORT_HISTORY_DEPENDENCY_MISSING' using errcode='55000';end if;
 if to_regprocedure('public.evolution_import_batch_history(uuid,uuid)') is not null
 then raise exception 'EVOLUTION_IMPORT_HISTORY_EXISTS_RECONCILE_FIRST' using errcode='55000';end if;
end $preflight$;

create function public.evolution_import_batch_history(p_org uuid,p_batch uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_result jsonb; v_found boolean;
begin
 if v_actor is null or p_org is null or p_batch is null then
   raise exception 'IMPORT_NOT_FOUND' using errcode='42501';
 end if;
 -- No global/platform owner bypass. Require live active membership in
 -- the precise org. A privileged function must authorize every call.
 select exists(
  select 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id
  join public.organizations o on o.id=m.organization_id
  where p.id=v_actor and p.status='active' and m.organization_id=p_org
   and o.id=p_org and o.active and m.active
   and m.role in ('owner','admin')
 ) into v_found;
 if not v_found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from codezero_private.evolution_import_batches b
  where b.organization_id=p_org and b.batch_id=p_batch;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select pg_catalog.coalesce(pg_catalog.jsonb_agg(
  pg_catalog.jsonb_build_object(
   'action',a.action,
   'revision',a.revision,
   'actorId',a.actor_id,
   'recordedAt',a.occurred_at
  ) order by a.revision
 ),'[]'::jsonb)
 into v_result
 from codezero_private.evolution_import_audit a
 where a.organization_id=p_org and a.batch_id=p_batch;
 return v_result;
end $$;
revoke all on function public.evolution_import_batch_history(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.evolution_import_batch_history(uuid,uuid)
 to authenticated;
commit;
