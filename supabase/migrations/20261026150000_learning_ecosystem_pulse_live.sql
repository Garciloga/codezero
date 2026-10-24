-- Garciloga 360° · Prompt 1 · Pulse por correo (opcional) y evaluación de Academy Live solo para asistentes. Additive.
-- El aviso push ya sale de la bandeja de la app (trigger user_inbox_mobile_push) según las categorías del dispositivo.
alter table public.eco_pulse_preferences add column if not exists email_reminder boolean not null default false;

drop function public.eco_pulse_set_preferences(uuid,integer,integer);
create function public.eco_pulse_set_preferences(p_actor uuid,p_goal integer,p_hour integer,p_email boolean default false) returns void
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.eco_pulse_preferences(user_id,daily_goal,reminder_hour,email_reminder) values(p_actor,p_goal,p_hour,coalesce(p_email,false))
  on conflict(user_id) do update set daily_goal=excluded.daily_goal,reminder_hour=excluded.reminder_hour,email_reminder=excluded.email_reminder,updated_at=now();
end $$;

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


drop function public.eco_daily(timestamptz);
create function public.eco_daily(p_now timestamptz default now(),p_sender text default null,p_app_url text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r record; v_mail integer:=0; v_pulse integer:=0; v_live integer:=0; v_review integer:=0; v_launch integer:=0; v_plan uuid; t jsonb; i integer;
begin
 -- Pulse: un aviso al día a la hora elegida (UTC) si hay repasos vencidos o microlecciones nuevas.
 for r in select pp.user_id,m.organization_id,pp.email_reminder,u.email,u.email_confirmed_at from public.eco_pulse_preferences pp
   join auth.users u on u.id=pp.user_id
   join public.organization_memberships m on m.user_id=pp.user_id and m.active
   where pp.reminder_hour=extract(hour from p_now at time zone 'UTC')::integer and codezero_private.eco_module_allowed(m.organization_id,'pulse')
   and (exists(select 1 from public.eco_pulse_cards c where c.user_id=pp.user_id and c.organization_id=m.organization_id and c.due_on<=(p_now at time zone 'UTC')::date)
    or exists(select 1 from public.eco_items e where e.organization_id=m.organization_id and e.module_key='pulse' and e.state='published'
     and not exists(select 1 from public.eco_pulse_cards c where c.item_id=e.id and c.user_id=pp.user_id))) loop
  if public.notify_in_app(r.user_id,'eco-pulse:'||r.organization_id||':'||(p_now at time zone 'UTC')::date,'weekly','Tu práctica de Pulse de hoy está lista','/teams/'||r.organization_id||'/eco/pulse') is not null then v_pulse:=v_pulse+1; end if;
  -- Correo opcional (preferencia de la persona), con la cola común: respeta supresiones y deduplica por día.
  if r.email_reminder and p_sender is not null and length(p_sender)>3 and p_app_url ~ '^https://' and r.email is not null and r.email_confirmed_at is not null then
   if public.notify_email('eco-pulse-mail:'||r.user_id||':'||r.organization_id||':'||(p_now at time zone 'UTC')::date,'eco.pulse','weekly',r.user_id,r.email,p_sender,
    'Tu práctica de Pulse de hoy','Tienes microlecciones listas para repasar hoy.'||chr(10)||chr(10)||rtrim(p_app_url,'/')||'/teams/'||r.organization_id||'/eco/pulse'||chr(10)||chr(10)||
    'Puedes desactivar este correo en Pulse › Meta diaria y recordatorio.') is not null then v_mail:=v_mail+1; end if;
  end if;
 end loop;
 -- Academy Live: recordatorio en las 24 h previas a cada persona inscrita (sin enlace de reunión).
 for r in select s.user_id,e.organization_id,e.id,e.title from public.eco_session_seats s join public.eco_items e on e.id=s.item_id
   where s.status='registered' and e.state='published' and e.starts_at>p_now and e.starts_at<=p_now+interval '24 hours' loop
  if public.notify_in_app(r.user_id,'eco-live-24h:'||r.id,'workshop',left('Mañana: '||r.title,200),'/teams/'||r.organization_id||'/eco/live/'||r.id) is not null then v_live:=v_live+1; end if;
 end loop;
 -- Knowledge Hub: aviso al propietario cuando vence la fecha de revisión (una vez por fecha).
 for r in select e.id,e.organization_id,e.owner_id,e.title,e.review_due from public.eco_items e
   where e.module_key='knowledge' and e.state='published' and e.owner_id is not null and e.review_due<=(p_now at time zone 'UTC')::date loop
  if public.notify_in_app(r.owner_id,'eco-review:'||r.id||':'||r.review_due,'review',left('Revisión vencida: '||r.title,200),'/teams/'||r.organization_id||'/eco/knowledge/'||r.id) is not null then v_review:=v_review+1; end if;
 end loop;
 -- Launchpad: crea planes para empleados cuyo puesto coincide con una plantilla autoasignable y que no tienen plan.
 for r in select distinct on (m.organization_id,m.user_id) m.organization_id,m.user_id,e.id template_id,e.content,e.created_by,
    (select x.user_id from public.organization_memberships x where x.organization_id=m.organization_id and x.user_id=m.reports_to and x.active) manager_id
   from public.organization_memberships m join public.eco_items e on e.organization_id=m.organization_id
   where m.active and m.member_kind='employee' and e.module_key='launchpad' and e.state='published' and e.auto_assign
   and m.learning_position_key=any(e.position_keys) and codezero_private.eco_module_allowed(m.organization_id,'launchpad')
   and not exists(select 1 from public.eco_launch_plans p where p.organization_id=m.organization_id and p.user_id=m.user_id)
   order by m.organization_id,m.user_id,e.updated_at desc loop
  insert into public.eco_launch_plans(organization_id,template_id,user_id,manager_id,start_on,created_by)
   values(r.organization_id,r.template_id,r.user_id,r.manager_id,(p_now at time zone 'UTC')::date,r.created_by) returning id into v_plan;
  i:=0;
  for t in select * from jsonb_array_elements(r.content->'tasks') loop
   insert into public.eco_launch_tasks(organization_id,plan_id,position,phase,title,owner,due_on,depends_on)
    values(r.organization_id,v_plan,i,(t->>'phase')::integer,t->>'title',coalesce(t->>'owner','person'),(p_now at time zone 'UTC')::date+coalesce((t->>'day')::integer,0),nullif(t->>'depends_on','')::integer);
   i:=i+1;
  end loop;
  perform public.notify_in_app(r.user_id,'eco-launch:'||v_plan,'assignment','Tu plan de incorporación 30/60/90 está listo','/teams/'||r.organization_id||'/eco/launchpad');
  insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(r.organization_id,r.created_by,r.user_id,'eco_launch_auto',jsonb_build_object('plan',v_plan,'tasks',i));
  v_launch:=v_launch+1;
 end loop;
 return jsonb_build_object('pulse',v_pulse,'pulse_email',v_mail,'live',v_live,'review',v_review,'launch',v_launch);
end $$;


revoke all on function public.eco_pulse_set_preferences(uuid,integer,integer,boolean),public.eco_daily(timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.eco_pulse_set_preferences(uuid,integer,integer,boolean),public.eco_daily(timestamptz,text,text) to service_role;
