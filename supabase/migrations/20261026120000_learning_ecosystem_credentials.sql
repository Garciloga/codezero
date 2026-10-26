-- Garciloga 360° · Prompt 1 · Studio → credenciales internas (B3.5). Additive.
-- Un curso de Studio puede vincular una credencial interna (content.credential_id). Terminarlo solo hace a la
-- persona elegible: el otorgamiento lo sigue haciendo una persona gestora distinta, con award_internal_credential,
-- que conserva todas sus reglas (alcance de gestión, vencimiento, renovación, aviso). Nada se acredita offline.

-- Completado: el curso mismo marcado completado o todas sus lecciones publicadas completadas.
create function codezero_private.eco_course_completed(p_course uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 with recursive tree as(
  select id,kind from public.eco_items where parent_id=p_course and state='published'
  union all select e.id,e.kind from public.eco_items e join tree t on e.parent_id=t.id where e.state='published')
 select exists(select 1 from public.eco_progress p where p.item_id=p_course and p.user_id=p_user and p.status='completed')
  or (exists(select 1 from tree where kind='lesson')
   and not exists(select 1 from tree t where t.kind='lesson' and not exists(select 1 from public.eco_progress p where p.item_id=t.id and p.user_id=p_user and p.status='completed')))
$$;
revoke all on function codezero_private.eco_course_completed(uuid,uuid) from public,anon;
grant execute on function codezero_private.eco_course_completed(uuid,uuid) to authenticated,service_role;

create function public.eco_award_course_credential(p_org uuid,p_actor uuid,p_course uuid,p_user uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; cred uuid;
begin
 select * into v from public.eco_items where id=p_course and organization_id=p_org and module_key='studio' and kind in('course','program') and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 cred:=nullif(v.content->>'credential_id','')::uuid;
 if cred is null or not exists(select 1 from public.organization_credentials c where c.id=cred and c.organization_id=p_org and c.active) then raise exception 'NO_CREDENTIAL'; end if;
 if not codezero_private.eco_course_completed(p_course,p_user) then raise exception 'NOT_ELIGIBLE'; end if;
 return public.award_internal_credential(p_org,p_actor,cred,p_user,left('Completó «'||v.title||'» (versión '||v.version||') en Academia 360°.',2000));
end $$;
revoke all on function public.eco_award_course_credential(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.eco_award_course_credential(uuid,uuid,uuid,uuid) to service_role;
