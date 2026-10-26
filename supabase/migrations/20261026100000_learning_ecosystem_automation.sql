-- Garciloga 360° · Prompt 1 · Automatizaciones del ecosistema. Additive.
-- Un solo trabajo programado (eco.daily, cada hora) y una opción de autoasignación de Launchpad.
-- Todo es idempotente por clave de deduplicación y respeta flags, plan y preferencias existentes.

-- Launchpad: una plantilla publicada con auto_assign=true crea el plan al dar de alta a alguien con ese puesto.
alter table public.eco_items add column if not exists auto_assign boolean not null default false;

create function public.eco_daily(p_now timestamptz default now()) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r record; v_pulse integer:=0; v_live integer:=0; v_review integer:=0; v_launch integer:=0; v_plan uuid; t jsonb; i integer;
begin
 -- Pulse: un aviso al día a la hora elegida (UTC) si hay repasos vencidos o microlecciones nuevas.
 for r in select pp.user_id,m.organization_id from public.eco_pulse_preferences pp
   join public.organization_memberships m on m.user_id=pp.user_id and m.active
   where pp.reminder_hour=extract(hour from p_now at time zone 'UTC')::integer and codezero_private.eco_module_allowed(m.organization_id,'pulse')
   and (exists(select 1 from public.eco_pulse_cards c where c.user_id=pp.user_id and c.organization_id=m.organization_id and c.due_on<=(p_now at time zone 'UTC')::date)
    or exists(select 1 from public.eco_items e where e.organization_id=m.organization_id and e.module_key='pulse' and e.state='published'
     and not exists(select 1 from public.eco_pulse_cards c where c.item_id=e.id and c.user_id=pp.user_id))) loop
  if public.notify_in_app(r.user_id,'eco-pulse:'||r.organization_id||':'||(p_now at time zone 'UTC')::date,'weekly','Tu práctica de Pulse de hoy está lista','/teams/'||r.organization_id||'/eco/pulse') is not null then v_pulse:=v_pulse+1; end if;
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
 return jsonb_build_object('pulse',v_pulse,'live',v_live,'review',v_review,'launch',v_launch);
end $$;

-- Solo editoras cambian la autoasignación; requiere tareas válidas (ya validadas al guardar).
create function public.eco_set_auto_assign(p_org uuid,p_actor uuid,p_item uuid,p_on boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 update public.eco_items set auto_assign=p_on,updated_by=p_actor,updated_at=now() where id=p_item and organization_id=p_org and module_key='launchpad' and cardinality(position_keys)>0;
 if not found then raise exception 'INVALID_TEMPLATE'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_auto_assign',jsonb_build_object('item',p_item,'on',p_on));
 return p_on;
end $$;

revoke all on function public.eco_daily(timestamptz),public.eco_set_auto_assign(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.eco_daily(timestamptz),public.eco_set_auto_assign(uuid,uuid,uuid,boolean) to service_role;
insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values('eco.daily',60,10,160) on conflict(kind) do nothing;
