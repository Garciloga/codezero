-- Extracted from 20261026150000: attendance and offline revocation only.
-- Pulse email, preferences and daily signatures are deliberately excluded.
create or replace function public.eco_record_progress(p_org uuid,p_actor uuid,p_item uuid,p_status text,p_score numeric,p_answers jsonb,p_source text,p_op uuid) returns text
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; prev public.eco_progress; res text;
begin
 if p_op is not null and exists(select 1 from public.eco_sync_ops where op_id=p_op) then
  select result into res from public.eco_sync_ops where op_id=p_op and user_id=p_actor;
  if res is null then raise exception 'OP_CONFLICT'; end if;
  return res;
 end if;
 if not codezero_private.eco_can_view(p_item,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_item and organization_id=p_org and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 -- Academy Live: la evaluación posterior solo la responden quienes asistieron.
 if v.module_key='live' and not exists(select 1 from public.eco_session_seats s where s.item_id=p_item and s.user_id=p_actor and s.status='attended') then raise exception 'NOT_ATTENDED'; end if;
 if p_status not in('in_progress','completed') or coalesce(p_source,'online') not in('online','offline') then raise exception 'INVALID_PROGRESS'; end if;
 if p_source='offline' and p_status='completed' and coalesce((v.content->>'high_integrity')::boolean,false) then
  res:='SERVER_VALIDATION_REQUIRED';
 elsif exists(select 1 from unnest(v.prerequisites) x where not exists(select 1 from public.eco_progress pr where pr.item_id=x and pr.user_id=p_actor and pr.status='completed')) then
  raise exception 'PREREQUISITES_PENDING';
 else
  select * into prev from public.eco_progress where item_id=p_item and user_id=p_actor;
  insert into public.eco_progress(organization_id,item_id,user_id,version,status,score,answers,source,completed_at)
   values(p_org,p_item,p_actor,v.version,p_status,p_score,coalesce(p_answers,'{}'::jsonb),coalesce(p_source,'online'),case when p_status='completed' then now() end)
  on conflict(item_id,user_id) do update set
   status=case when public.eco_progress.status='completed' then 'completed' else excluded.status end,
   score=greatest(public.eco_progress.score,excluded.score),
   answers=excluded.answers,version=excluded.version,source=excluded.source,updated_at=now(),
   completed_at=coalesce(public.eco_progress.completed_at,excluded.completed_at);
  res:=case when prev.status='completed' then 'ALREADY_COMPLETED' else upper(p_status) end;
 end if;
 if p_op is not null then insert into public.eco_sync_ops(op_id,user_id,result) values(p_op,p_actor,res); end if;
 return res;
end $$;


-- Partner Academy: quitar a alguien del portal revoca también sus descargas de ese portal.
create or replace function public.eco_portal_member(p_org uuid,p_actor uuid,p_portal uuid,p_user uuid,p_cohort uuid,p_remove boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.eco_items where id=p_portal and organization_id=p_org and module_key='partner' and kind='portal') then raise exception 'NOT_FOUND'; end if;
 if p_remove then
  delete from public.eco_portal_members where portal_id=p_portal and user_id=p_user;
  -- Sin portal no hay copia offline: se revocan los permisos de descarga de ese portal y sus cohortes.
  update public.eco_offline_grants g set revoked_at=now() where g.user_id=p_user and g.revoked_at is null
   and exists(select 1 from public.eco_items e where e.id=g.item_id and (e.id=p_portal or e.parent_id=p_portal));
 else
  if codezero_private.eco_member_kind(p_org,p_user) is distinct from 'partner' then raise exception 'NOT_PARTNER'; end if;
  if p_cohort is not null and not exists(select 1 from public.eco_items where id=p_cohort and organization_id=p_org and kind='cohort' and parent_id=p_portal) then raise exception 'INVALID_COHORT'; end if;
  insert into public.eco_portal_members(organization_id,portal_id,user_id,cohort_id,added_by) values(p_org,p_portal,p_user,p_cohort,p_actor)
   on conflict(portal_id,user_id) do update set cohort_id=excluded.cohort_id;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_portal_member',jsonb_build_object('portal',p_portal,'removed',p_remove));
 return not p_remove;
end $$;

