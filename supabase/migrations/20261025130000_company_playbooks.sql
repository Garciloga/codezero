-- Add-on empresas · Playbooks propios. Additive.
-- La empresa escribe sus procesos por módulos y pasos; al publicarlos se convierten en una ruta
-- que su equipo lee paso a paso. Editan owner/admin o can_brand (mismo permiso que la academia B3.3).
-- Cada publicación crea una versión nueva: si el proceso cambia, la lectura se vuelve a pedir.
-- Leer un paso no evalúa desempeño ni certifica competencias.

create table public.organization_playbooks(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
 state text not null default 'draft' check(state in('draft','published','archived')),
 version integer not null default 0 check(version between 0 and 10000),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 unique(organization_id,id)
);
create index organization_playbooks_org on public.organization_playbooks(organization_id,state,updated_at desc);

create table public.organization_playbook_reads(
 organization_id uuid not null,
 playbook_id uuid not null,
 user_id uuid not null,
 version integer not null check(version between 1 and 10000),
 module_index integer not null check(module_index between 0 and 19),
 lesson_index integer not null check(lesson_index between 0 and 29),
 read_at timestamptz not null default now(),
 primary key(playbook_id,user_id,version,module_index,lesson_index),
 foreign key(organization_id,playbook_id) references public.organization_playbooks(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index organization_playbook_reads_user on public.organization_playbook_reads(user_id,playbook_id,version);

alter table public.organization_playbooks enable row level security;
alter table public.organization_playbook_reads enable row level security;
revoke all on public.organization_playbooks,public.organization_playbook_reads from public,anon,authenticated;
grant select on public.organization_playbooks,public.organization_playbook_reads to authenticated;
grant all on public.organization_playbooks,public.organization_playbook_reads to service_role;
-- Personas activas ven los playbooks publicados de su organización; borradores solo vía servidor.
create policy organization_playbooks_member_read on public.organization_playbooks for select to authenticated
 using(state='published' and exists(select 1 from public.organization_memberships m
  where m.organization_id=organization_playbooks.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy organization_playbook_reads_own on public.organization_playbook_reads for select to authenticated
 using(user_id=(select auth.uid()));

-- Guardar crea o edita el borrador. Editar uno publicado lo devuelve a borrador hasta volver a publicar.
create function public.save_company_playbook(p_org uuid,p_actor uuid,p_playbook uuid,p_content jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid:=p_playbook;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_content is null or jsonb_typeof(p_content)<>'object' or jsonb_typeof(p_content->'modules')<>'array' then raise exception 'INVALID_PLAYBOOK'; end if;
 if v_id is null then
  if (select count(*) from public.organization_playbooks where organization_id=p_org and state<>'archived')>=100 then raise exception 'PLAYBOOK_LIMIT'; end if;
  insert into public.organization_playbooks(organization_id,content,created_by,updated_by) values(p_org,p_content,p_actor,p_actor) returning id into v_id;
 else
  update public.organization_playbooks set content=p_content,state='draft',updated_by=p_actor,updated_at=now()
   where id=v_id and organization_id=p_org and state<>'archived';
  if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'playbook_saved',jsonb_build_object('playbook',v_id,'title',left(p_content->>'title',120)));
 return v_id;
end $$;

create function public.transition_company_playbook(p_org uuid,p_actor uuid,p_playbook uuid,p_action text) returns text
language plpgsql security invoker set search_path='' as $$
declare v public.organization_playbooks; target text;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.organization_playbooks where id=p_playbook and organization_id=p_org for update;
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 target:=case when p_action='publish' and v.state='draft' then 'published'
  when p_action='archive' and v.state in('draft','published') then 'archived' else null end;
 if target is null then raise exception 'INVALID_TRANSITION'; end if;
 update public.organization_playbooks set state=target,updated_by=p_actor,updated_at=now(),
  version=case when target='published' then v.version+1 else v.version end,
  published_at=case when target='published' then now() else v.published_at end
  where id=v.id;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'playbook_'||p_action,jsonb_build_object('playbook',v.id));
 return target;
end $$;

-- Marcar un paso como leído: solo personas activas, playbook publicado, versión vigente y paso existente.
create function public.mark_playbook_step_read(p_org uuid,p_actor uuid,p_playbook uuid,p_module integer,p_lesson integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v public.organization_playbooks;
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active') then raise exception 'FORBIDDEN'; end if;
 select * into v from public.organization_playbooks where id=p_playbook and organization_id=p_org and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if p_module is null or p_lesson is null or (v.content->'modules'->p_module->'lessons'->p_lesson) is null then raise exception 'STEP_NOT_FOUND'; end if;
 insert into public.organization_playbook_reads(organization_id,playbook_id,user_id,version,module_index,lesson_index)
  values(p_org,v.id,p_actor,v.version,p_module,p_lesson) on conflict do nothing;
 return true;
end $$;

revoke all on function public.save_company_playbook(uuid,uuid,uuid,jsonb),public.transition_company_playbook(uuid,uuid,uuid,text),public.mark_playbook_step_read(uuid,uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.save_company_playbook(uuid,uuid,uuid,jsonb),public.transition_company_playbook(uuid,uuid,uuid,text),public.mark_playbook_step_read(uuid,uuid,uuid,integer,integer) to service_role;
