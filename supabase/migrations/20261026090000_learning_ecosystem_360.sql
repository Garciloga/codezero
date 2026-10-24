-- Garciloga 360° · Prompt 1 · Ecosistema de aprendizaje compartido. Additive.
-- Una sola capa común para los módulos 1 (Studio), 6 (Knowledge Hub), 8 (Partner Academy), 9 (AI Readiness),
-- 11 (Launchpad), 12 (Pulse), 15 (Academy Live), 26 (Language Pro), 27 (Offline) y 28 (Guilds).
-- Reutiliza organizaciones, membresías (incluido member_kind='partner'), equipos, contratos (plan_name),
-- can_edit_academy, auditoría y notify_in_app. No toca cobros ni Stripe.
-- Toda escritura entra por funciones que re-verifican al actor; el cliente con RLS solo lee.
-- Completar una actividad no certifica competencias: los certificados siguen en organization_credentials.

-- ── Flags por organización y módulo, con plan mínimo validado en SQL ─────────────────────────────
create table public.eco_module_settings(
 organization_id uuid not null references public.organizations(id) on delete cascade,
 module_key text not null check(module_key in('studio','knowledge','partner','ai_readiness','launchpad','pulse','live','language','offline','guilds')),
 enabled boolean not null default false,
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 primary key(organization_id,module_key)
);

create function codezero_private.eco_plan_rank(p_plan text) returns integer language sql immutable set search_path='' as $$
 select case p_plan when 'starter' then 1 when 'pro' then 2 when 'enterprise' then 3 else 0 end $$;
create function codezero_private.eco_module_min_plan(p_module text) returns text language sql immutable set search_path='' as $$
 select case when p_module in('knowledge','launchpad','pulse','offline') then 'starter'
  when p_module='partner' then 'enterprise' else 'pro' end $$;
-- Un módulo está disponible si la organización tiene contrato vigente con plan suficiente y el flag activo.
create function codezero_private.eco_module_allowed(p_org uuid,p_module text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_contracts c join public.organizations o on o.id=c.organization_id
   where c.organization_id=p_org and c.active and c.valid_until>now() and o.active
   and codezero_private.eco_plan_rank(c.plan_name)>=codezero_private.eco_plan_rank(codezero_private.eco_module_min_plan(p_module)))
 and exists(select 1 from public.eco_module_settings s where s.organization_id=p_org and s.module_key=p_module and s.enabled) $$;
-- Tipo de miembro activo ('employee' | 'partner') o null.
create function codezero_private.eco_member_kind(p_org uuid,p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select m.member_kind from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_user and m.active and o.active and p.status='active' $$;
create function codezero_private.eco_can_manage(p_org uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_user and m.active and p.status='active' and m.member_kind='employee' and m.role in('owner','admin','manager','supervisor')) $$;

-- ── Contenido común: academias, cursos, artículos, plantillas, microlecciones, sesiones, rutas, guilds ──
create table public.eco_items(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 module_key text not null check(module_key in('studio','knowledge','partner','ai_readiness','launchpad','pulse','live','language','guilds')),
 kind text not null check(
  (module_key='studio' and kind in('academy','program','course','module','lesson'))
  or (module_key='knowledge' and kind in('article','manual','procedure'))
  or (module_key='partner' and kind in('portal','cohort'))
  or (module_key='ai_readiness' and kind in('diagnostic','path','case'))
  or (module_key='launchpad' and kind='template')
  or (module_key='pulse' and kind='micro')
  or (module_key='live' and kind='session')
  or (module_key='language' and kind in('path','scenario'))
  or (module_key='guilds' and kind='guild')),
 parent_id uuid,
 title text not null check(length(btrim(title)) between 3 and 200),
 summary text not null default '' check(length(summary)<=2000),
 content jsonb not null default '{}'::jsonb check(jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
 state text not null default 'draft' check(state in('draft','in_review','published','retired')),
 version integer not null default 0 check(version between 0 and 10000),
 audience text not null default 'employees' check(audience in('employees','partners','all')),
 team_id uuid,
 tags text[] not null default '{}' check(cardinality(tags)<=20),
 competency_keys text[] not null default '{}' check(cardinality(competency_keys)<=30),
 position_keys text[] not null default '{}' check(cardinality(position_keys)<=30),
 prerequisites uuid[] not null default '{}' check(cardinality(prerequisites)<=20),
 owner_id uuid references public.profiles(id),
 review_due date,
 starts_at timestamptz,
 duration_minutes integer check(duration_minutes is null or duration_minutes between 5 and 600),
 capacity integer check(capacity is null or capacity between 1 and 5000),
 meeting_url text check(meeting_url is null or (meeting_url ~ '^https://[A-Za-z0-9.-]+(/[^\s<>"]*)?$' and length(meeting_url)<=500)),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 submitted_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 unique(organization_id,id),
 foreign key(organization_id,parent_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,team_id) references public.organization_teams(organization_id,id) on delete set null (team_id),
 check(module_key<>'live' or (starts_at is not null and duration_minutes is not null)),
 check(parent_id is null or parent_id<>id)
);
create index eco_items_org_module on public.eco_items(organization_id,module_key,state,updated_at desc);
create index eco_items_parent on public.eco_items(parent_id);
create index eco_items_tags on public.eco_items using gin(tags);

-- Historial inmutable de lo publicado (trazabilidad y versiones).
create table public.eco_item_versions(
 item_id uuid not null,
 organization_id uuid not null,
 version integer not null check(version between 1 and 10000),
 title text not null,
 summary text not null,
 content jsonb not null,
 published_by uuid not null references public.profiles(id),
 approved_by uuid references public.profiles(id),
 published_at timestamptz not null default now(),
 primary key(item_id,version),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade
);

create table public.eco_assignments(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 item_id uuid not null,
 target_kind text not null check(target_kind in('user','team','position')),
 target text not null check(length(target) between 1 and 120),
 due_on date,
 assigned_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(item_id,target_kind,target),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade
);
create index eco_assignments_org on public.eco_assignments(organization_id,target_kind,target);

-- Progreso por persona y elemento. client_op_id hace idempotente la sincronización offline.
create table public.eco_progress(
 organization_id uuid not null,
 item_id uuid not null,
 user_id uuid not null,
 version integer not null check(version between 1 and 10000),
 status text not null check(status in('in_progress','completed')),
 score numeric(5,2) check(score is null or score between 0 and 100),
 answers jsonb not null default '{}'::jsonb check(jsonb_typeof(answers)='object' and octet_length(answers::text)<=20000),
 source text not null default 'online' check(source in('online','offline')),
 updated_at timestamptz not null default now(),
 completed_at timestamptz,
 primary key(item_id,user_id),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index eco_progress_user on public.eco_progress(user_id,organization_id);
create table public.eco_sync_ops(
 op_id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 result text not null,
 processed_at timestamptz not null default now()
);

-- Pulse: repaso espaciado por persona.
create table public.eco_pulse_cards(
 organization_id uuid not null,
 item_id uuid not null,
 user_id uuid not null,
 interval_days integer not null default 1 check(interval_days between 1 and 365),
 ease numeric(4,2) not null default 2.5 check(ease between 1.3 and 3.0),
 reps integer not null default 0 check(reps>=0),
 lapses integer not null default 0 check(lapses>=0),
 due_on date not null default current_date,
 last_reviewed_at timestamptz,
 primary key(item_id,user_id),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index eco_pulse_due on public.eco_pulse_cards(user_id,due_on);
create table public.eco_pulse_preferences(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 daily_goal integer not null default 3 check(daily_goal between 1 and 20),
 reminder_hour integer check(reminder_hour is null or reminder_hour between 0 and 23),
 updated_at timestamptz not null default now()
);

-- Academy Live: cupos, lista de espera y asistencia.
create table public.eco_session_seats(
 organization_id uuid not null,
 item_id uuid not null,
 user_id uuid not null,
 status text not null check(status in('registered','waitlisted','cancelled','attended','absent')),
 updated_at timestamptz not null default now(),
 primary key(item_id,user_id),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

-- Partner Academy: qué partners ven qué portal y en qué cohorte.
create table public.eco_portal_members(
 organization_id uuid not null,
 portal_id uuid not null,
 user_id uuid not null,
 cohort_id uuid,
 added_by uuid not null references public.profiles(id),
 added_at timestamptz not null default now(),
 primary key(portal_id,user_id),
 foreign key(organization_id,portal_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,cohort_id) references public.eco_items(organization_id,id) on delete set null (cohort_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

-- Launchpad: plan 30/60/90 materializado desde una plantilla.
create table public.eco_launch_plans(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 template_id uuid not null,
 user_id uuid not null,
 manager_id uuid references public.profiles(id),
 start_on date not null,
 state text not null default 'active' check(state in('active','completed','cancelled')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(organization_id,id),
 foreign key(organization_id,template_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create unique index eco_launch_plans_one_active on public.eco_launch_plans(organization_id,user_id) where state='active';
create table public.eco_launch_tasks(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 plan_id uuid not null,
 position integer not null check(position between 0 and 199),
 phase integer not null check(phase in(30,60,90)),
 title text not null check(length(title) between 2 and 200),
 owner text not null check(owner in('person','manager')),
 due_on date not null,
 depends_on integer check(depends_on is null or depends_on between 0 and 199),
 status text not null default 'pending' check(status in('pending','done','blocked')),
 blocked_reason text check(blocked_reason is null or length(blocked_reason)<=500),
 done_at timestamptz,
 done_by uuid references public.profiles(id),
 unique(plan_id,position),
 foreign key(organization_id,plan_id) references public.eco_launch_plans(organization_id,id) on delete cascade
);

-- Guilds: membresía, publicaciones, respuestas y reportes de moderación.
create table public.eco_guild_members(
 organization_id uuid not null,
 guild_id uuid not null,
 user_id uuid not null,
 role text not null default 'member' check(role in('member','moderator')),
 joined_at timestamptz not null default now(),
 primary key(guild_id,user_id),
 foreign key(organization_id,guild_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create table public.eco_posts(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 guild_id uuid not null,
 parent_id uuid references public.eco_posts(id) on delete cascade,
 author_id uuid not null,
 title text check(title is null or length(title) between 3 and 200),
 body text not null check(length(btrim(body)) between 2 and 8000),
 resource_url text check(resource_url is null or (resource_url ~ '^https://[A-Za-z0-9.-]+(/[^\s<>"]*)?$' and length(resource_url)<=500)),
 state text not null default 'visible' check(state in('visible','hidden')),
 created_at timestamptz not null default now(),
 foreign key(organization_id,guild_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,author_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index eco_posts_guild on public.eco_posts(guild_id,created_at desc);
create table public.eco_post_reports(
 post_id uuid not null references public.eco_posts(id) on delete cascade,
 reporter_id uuid not null references public.profiles(id) on delete cascade,
 reason text not null check(length(reason) between 3 and 500),
 created_at timestamptz not null default now(),
 resolved_by uuid references public.profiles(id),
 resolved_at timestamptz,
 primary key(post_id,reporter_id)
);

-- Offline: permisos de descarga con caducidad y revocación.
create table public.eco_offline_grants(
 organization_id uuid not null,
 item_id uuid not null,
 user_id uuid not null,
 version integer not null,
 granted_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 primary key(item_id,user_id),
 foreign key(organization_id,item_id) references public.eco_items(organization_id,id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

-- ── Visibilidad: una sola regla para RLS y para las funciones (security definer para no recursar en RLS) ─────────────────────────────────────
create function codezero_private.eco_can_view(p_item uuid,p_user uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare i public.eco_items; k text; g public.eco_items;
begin
 select * into i from public.eco_items where id=p_item;
 if i.id is null then return false; end if;
 k:=codezero_private.eco_member_kind(i.organization_id,p_user);
 if k is null then return false; end if;
 if codezero_private.can_edit_academy(i.organization_id,p_user) and k='employee' then return true; end if;
 if i.state<>'published' or not codezero_private.eco_module_allowed(i.organization_id,i.module_key) then return false; end if;
 -- Partners: solo contenido marcado para ellos y, en Partner Academy, solo portales a los que pertenecen.
 if k='partner' then
  if i.audience='employees' then return false; end if;
  if i.module_key='partner' then
   return exists(select 1 from public.eco_portal_members pm where pm.user_id=p_user and pm.portal_id=coalesce(case when i.kind='portal' then i.id end,i.parent_id));
  end if;
  if i.module_key in('guilds','launchpad') then return false; end if;
 elsif i.audience='partners' then return false;
 end if;
 if i.team_id is not null and k='employee' and not exists(select 1 from public.organization_team_members tm where tm.team_id=i.team_id and tm.user_id=p_user)
  and not codezero_private.eco_can_manage(i.organization_id,p_user) then return false; end if;
 if i.module_key='guilds' and coalesce(i.content->>'visibility','corporate')='private'
  and not exists(select 1 from public.eco_guild_members gm where gm.guild_id=i.id and gm.user_id=p_user) then return false; end if;
 return true;
end $$;

-- ── RLS: lectura propia o visible; escrituras solo vía service_role + funciones ─────────────────────
alter table public.eco_module_settings enable row level security;
alter table public.eco_items enable row level security;
alter table public.eco_item_versions enable row level security;
alter table public.eco_assignments enable row level security;
alter table public.eco_progress enable row level security;
alter table public.eco_sync_ops enable row level security;
alter table public.eco_pulse_cards enable row level security;
alter table public.eco_pulse_preferences enable row level security;
alter table public.eco_session_seats enable row level security;
alter table public.eco_portal_members enable row level security;
alter table public.eco_launch_plans enable row level security;
alter table public.eco_launch_tasks enable row level security;
alter table public.eco_guild_members enable row level security;
alter table public.eco_posts enable row level security;
alter table public.eco_post_reports enable row level security;
alter table public.eco_offline_grants enable row level security;
revoke all on public.eco_module_settings,public.eco_items,public.eco_item_versions,public.eco_assignments,public.eco_progress,public.eco_sync_ops,
 public.eco_pulse_cards,public.eco_pulse_preferences,public.eco_session_seats,public.eco_portal_members,public.eco_launch_plans,public.eco_launch_tasks,
 public.eco_guild_members,public.eco_posts,public.eco_post_reports,public.eco_offline_grants from public,anon,authenticated;
grant select on public.eco_module_settings,public.eco_items,public.eco_progress,public.eco_pulse_cards,public.eco_pulse_preferences,public.eco_session_seats,
 public.eco_launch_plans,public.eco_launch_tasks,public.eco_posts,public.eco_offline_grants to authenticated;
grant all on public.eco_module_settings,public.eco_items,public.eco_item_versions,public.eco_assignments,public.eco_progress,public.eco_sync_ops,
 public.eco_pulse_cards,public.eco_pulse_preferences,public.eco_session_seats,public.eco_portal_members,public.eco_launch_plans,public.eco_launch_tasks,
 public.eco_guild_members,public.eco_posts,public.eco_post_reports,public.eco_offline_grants to service_role;
create policy eco_settings_member_read on public.eco_module_settings for select to authenticated using(codezero_private.eco_member_kind(organization_id,(select auth.uid()))='employee');
create policy eco_items_visible on public.eco_items for select to authenticated using(codezero_private.eco_can_view(id,(select auth.uid())));
create policy eco_progress_own on public.eco_progress for select to authenticated using(user_id=(select auth.uid()));
create policy eco_pulse_own on public.eco_pulse_cards for select to authenticated using(user_id=(select auth.uid()));
create policy eco_pulse_prefs_own on public.eco_pulse_preferences for select to authenticated using(user_id=(select auth.uid()));
create policy eco_seats_own on public.eco_session_seats for select to authenticated using(user_id=(select auth.uid()));
create policy eco_plans_own on public.eco_launch_plans for select to authenticated using(user_id=(select auth.uid()) or manager_id=(select auth.uid()));
create policy eco_tasks_own on public.eco_launch_tasks for select to authenticated using(exists(select 1 from public.eco_launch_plans p where p.id=plan_id and (p.user_id=(select auth.uid()) or p.manager_id=(select auth.uid()))));
create policy eco_posts_visible on public.eco_posts for select to authenticated using(state='visible' and codezero_private.eco_can_view(guild_id,(select auth.uid())));
create policy eco_offline_own on public.eco_offline_grants for select to authenticated using(user_id=(select auth.uid()));

-- ── Funciones de escritura ────────────────────────────────────────────────────────────────────────
create function public.eco_set_module(p_org uuid,p_actor uuid,p_module text,p_enabled boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin') and m.member_kind='employee') then raise exception 'FORBIDDEN'; end if;
 if p_enabled and not exists(select 1 from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now()
  and codezero_private.eco_plan_rank(c.plan_name)>=codezero_private.eco_plan_rank(codezero_private.eco_module_min_plan(p_module))) then raise exception 'PLAN_REQUIRED'; end if;
 insert into public.eco_module_settings(organization_id,module_key,enabled,updated_by) values(p_org,p_module,p_enabled,p_actor)
  on conflict(organization_id,module_key) do update set enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_module_set',jsonb_build_object('module',p_module,'enabled',p_enabled));
 return p_enabled;
end $$;

-- Crear o editar. p_fields lleva los campos editables; editar algo publicado lo regresa a borrador.
create function public.eco_save_item(p_org uuid,p_actor uuid,p_item uuid,p_module text,p_kind text,p_fields jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid:=p_item; v_parent uuid:=nullif(p_fields->>'parent_id','')::uuid; v_team uuid:=nullif(p_fields->>'team_id','')::uuid;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 if not codezero_private.eco_module_allowed(p_org,p_module) then raise exception 'MODULE_DISABLED'; end if;
 if p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'INVALID_ITEM'; end if;
 if v_parent is not null and not exists(select 1 from public.eco_items where id=v_parent and organization_id=p_org) then raise exception 'INVALID_PARENT'; end if;
 if exists(select 1 from unnest(coalesce(array(select jsonb_array_elements_text(p_fields->'prerequisites'))::uuid[],'{}')) x
  where not exists(select 1 from public.eco_items e where e.id=x and e.organization_id=p_org)) then raise exception 'INVALID_PREREQUISITE'; end if;
 if v_id is null then
  if (select count(*) from public.eco_items where organization_id=p_org and state<>'retired')>=5000 then raise exception 'ITEM_LIMIT'; end if;
  insert into public.eco_items(organization_id,module_key,kind,parent_id,title,summary,content,audience,team_id,tags,competency_keys,position_keys,prerequisites,
   owner_id,review_due,starts_at,duration_minutes,capacity,meeting_url,created_by,updated_by)
  values(p_org,p_module,p_kind,v_parent,p_fields->>'title',coalesce(p_fields->>'summary',''),coalesce(p_fields->'content','{}'::jsonb),coalesce(nullif(p_fields->>'audience',''),'employees'),v_team,
   coalesce(array(select jsonb_array_elements_text(p_fields->'tags')),'{}'),coalesce(array(select jsonb_array_elements_text(p_fields->'competency_keys')),'{}'),
   coalesce(array(select jsonb_array_elements_text(p_fields->'position_keys')),'{}'),coalesce(array(select jsonb_array_elements_text(p_fields->'prerequisites'))::uuid[],'{}'),
   coalesce(nullif(p_fields->>'owner_id','')::uuid,p_actor),nullif(p_fields->>'review_due','')::date,nullif(p_fields->>'starts_at','')::timestamptz,
   nullif(p_fields->>'duration_minutes','')::integer,nullif(p_fields->>'capacity','')::integer,nullif(p_fields->>'meeting_url',''),p_actor,p_actor)
  returning id into v_id;
 else
  update public.eco_items set parent_id=v_parent,title=p_fields->>'title',summary=coalesce(p_fields->>'summary',''),content=coalesce(p_fields->'content','{}'::jsonb),
   audience=coalesce(nullif(p_fields->>'audience',''),'employees'),team_id=v_team,
   tags=coalesce(array(select jsonb_array_elements_text(p_fields->'tags')),'{}'),competency_keys=coalesce(array(select jsonb_array_elements_text(p_fields->'competency_keys')),'{}'),
   position_keys=coalesce(array(select jsonb_array_elements_text(p_fields->'position_keys')),'{}'),prerequisites=coalesce(array(select jsonb_array_elements_text(p_fields->'prerequisites'))::uuid[],'{}'),
   owner_id=coalesce(nullif(p_fields->>'owner_id','')::uuid,owner_id),review_due=nullif(p_fields->>'review_due','')::date,starts_at=nullif(p_fields->>'starts_at','')::timestamptz,
   duration_minutes=nullif(p_fields->>'duration_minutes','')::integer,capacity=nullif(p_fields->>'capacity','')::integer,meeting_url=nullif(p_fields->>'meeting_url',''),
   state=case when state='retired' then 'retired' else 'draft' end,submitted_by=null,updated_by=p_actor,updated_at=now()
   where id=v_id and organization_id=p_org and module_key=p_module and state<>'retired';
  if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_item_saved',jsonb_build_object('item',v_id,'module',p_module,'kind',p_kind));
 return v_id;
end $$;

-- Ciclo editorial. Knowledge Hub exige revisión por otra persona editora; el resto publica directo.
create function public.eco_transition_item(p_org uuid,p_actor uuid,p_item uuid,p_action text) returns text
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; target text; v_approver uuid;
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_item and organization_id=p_org for update;
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 target:=case
  when p_action='submit' and v.state='draft' and v.module_key='knowledge' then 'in_review'
  when p_action='approve' and v.state='in_review' then 'published'
  when p_action='reject' and v.state='in_review' then 'draft'
  when p_action='publish' and v.state='draft' and v.module_key<>'knowledge' then 'published'
  when p_action='retire' and v.state in('draft','in_review','published') then 'retired'
  else null end;
 if target is null then raise exception 'INVALID_TRANSITION'; end if;
 if p_action in('approve','reject') then
  if v.submitted_by=p_actor then raise exception 'SELF_APPROVAL'; end if;
  v_approver:=p_actor;
 end if;
 update public.eco_items set state=target,updated_by=p_actor,updated_at=now(),
  submitted_by=case when target='in_review' then p_actor when target='draft' then null else submitted_by end,
  version=case when target='published' then v.version+1 else v.version end,
  published_at=case when target='published' then now() else published_at end
  where id=v.id;
 if target='published' then
  insert into public.eco_item_versions(item_id,organization_id,version,title,summary,content,published_by,approved_by)
   values(v.id,p_org,v.version+1,v.title,v.summary,v.content,coalesce(v.submitted_by,p_actor),v_approver);
 end if;
 if target='retired' then update public.eco_offline_grants set revoked_at=now() where item_id=v.id and revoked_at is null; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_item_'||p_action,jsonb_build_object('item',v.id,'module',v.module_key));
 return target;
end $$;

-- Asignar a persona, equipo o puesto. Avisa en la app a cada persona alcanzada (sin correo).
create function public.eco_assign(p_org uuid,p_actor uuid,p_item uuid,p_target_kind text,p_target text,p_due date) returns integer
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; n integer:=0; r record;
begin
 if not codezero_private.eco_can_manage(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_item and organization_id=p_org and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if p_target_kind='user' and codezero_private.eco_member_kind(p_org,p_target::uuid) is null then raise exception 'INVALID_TARGET'; end if;
 if p_target_kind='team' and not exists(select 1 from public.organization_teams t where t.id=p_target::uuid and t.organization_id=p_org) then raise exception 'INVALID_TARGET'; end if;
 insert into public.eco_assignments(organization_id,item_id,target_kind,target,due_on,assigned_by) values(p_org,p_item,p_target_kind,p_target,p_due,p_actor)
  on conflict(item_id,target_kind,target) do update set due_on=excluded.due_on,assigned_by=excluded.assigned_by;
 for r in select m.user_id from public.organization_memberships m where m.organization_id=p_org and m.active and (
   (p_target_kind='user' and m.user_id=p_target::uuid)
   or (p_target_kind='team' and exists(select 1 from public.organization_team_members tm where tm.team_id=p_target::uuid and tm.user_id=m.user_id))
   or (p_target_kind='position' and m.learning_position_key=p_target)) loop
  if codezero_private.eco_can_view(p_item,r.user_id) then
   perform public.notify_in_app(r.user_id,'eco-assign:'||p_item||':'||r.user_id,'assignment',left('Nueva asignación: '||v.title,200),'/teams/'||p_org||'/eco/'||v.module_key||'/'||v.id);
   n:=n+1;
  end if;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'eco_assigned',jsonb_build_object('item',p_item,'kind',p_target_kind,'target',p_target,'people',n));
 return n;
end $$;

-- Registrar avance. Idempotente por p_op (cola offline). Nunca baja un 'completed' a 'in_progress'.
-- Contenido marcado high_integrity (exámenes/certificaciones) no se acredita si llega desde offline.
create function public.eco_record_progress(p_org uuid,p_actor uuid,p_item uuid,p_status text,p_score numeric,p_answers jsonb,p_source text,p_op uuid) returns text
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

-- Calificación humana con rúbrica (AI Readiness, Language Pro, Studio). Solo responsables; nunca la propia entrega.
create function public.eco_grade(p_org uuid,p_actor uuid,p_item uuid,p_user uuid,p_score numeric,p_points jsonb) returns numeric
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.eco_can_manage(p_org,p_actor) or p_actor=p_user then raise exception 'FORBIDDEN'; end if;
 if p_score is null or p_score not between 0 and 100 or jsonb_typeof(p_points)<>'array' then raise exception 'INVALID_ITEM'; end if;
 update public.eco_progress set score=p_score,status='completed',completed_at=coalesce(completed_at,now()),updated_at=now(),
  answers=answers||jsonb_build_object('rubric_points',p_points,'graded_by',p_actor,'graded_at',now())
  where item_id=p_item and user_id=p_user and organization_id=p_org;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_graded',jsonb_build_object('item',p_item,'score',p_score));
 perform public.notify_in_app(p_user,'eco-grade:'||p_item||':'||p_user||':'||extract(epoch from now())::bigint,'review','Tu entrega fue revisada','/teams/'||p_org||'/eco');
 return p_score;
end $$;

-- Pulse: repaso estilo SM-2 simplificado. p_quality 0..5.
create function public.eco_pulse_review(p_org uuid,p_actor uuid,p_item uuid,p_quality integer) returns date
language plpgsql security invoker set search_path='' as $$
declare c public.eco_pulse_cards; v_ease numeric; v_int integer;
begin
 if p_quality is null or p_quality not between 0 and 5 then raise exception 'INVALID_QUALITY'; end if;
 if not codezero_private.eco_can_view(p_item,p_actor) or not exists(select 1 from public.eco_items where id=p_item and organization_id=p_org and module_key='pulse') then raise exception 'FORBIDDEN'; end if;
 select * into c from public.eco_pulse_cards where item_id=p_item and user_id=p_actor for update;
 v_ease:=least(3.0,greatest(1.3,coalesce(c.ease,2.5)+(0.1-(5-p_quality)*(0.08+(5-p_quality)*0.02))));
 v_int:=case when p_quality<3 then 1 when coalesce(c.reps,0)=0 then 1 when c.reps=1 then 3 else least(365,ceil(c.interval_days*v_ease)::integer) end;
 insert into public.eco_pulse_cards(organization_id,item_id,user_id,interval_days,ease,reps,lapses,due_on,last_reviewed_at)
  values(p_org,p_item,p_actor,v_int,v_ease,case when p_quality<3 then 0 else 1 end,case when p_quality<3 then 1 else 0 end,current_date+v_int,now())
 on conflict(item_id,user_id) do update set interval_days=v_int,ease=v_ease,
  reps=case when p_quality<3 then 0 else public.eco_pulse_cards.reps+1 end,
  lapses=public.eco_pulse_cards.lapses+case when p_quality<3 then 1 else 0 end,due_on=current_date+v_int,last_reviewed_at=now();
 perform public.eco_record_progress(p_org,p_actor,p_item,case when p_quality>=3 then 'completed' else 'in_progress' end,p_quality*20,'{}'::jsonb,'online',null);
 return current_date+v_int;
end $$;

create function public.eco_pulse_set_preferences(p_actor uuid,p_goal integer,p_hour integer) returns void
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.eco_pulse_preferences(user_id,daily_goal,reminder_hour) values(p_actor,p_goal,p_hour)
  on conflict(user_id) do update set daily_goal=excluded.daily_goal,reminder_hour=excluded.reminder_hour,updated_at=now();
end $$;

-- Academy Live: inscripción con cupo y lista de espera; al cancelar asciende la primera persona en espera.
create function public.eco_session_register(p_org uuid,p_actor uuid,p_item uuid,p_action text) returns text
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; taken integer; st text; nxt uuid;
begin
 if not codezero_private.eco_can_view(p_item,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_item and organization_id=p_org and module_key='live' and state='published' for update;
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if v.starts_at<now() then raise exception 'SESSION_STARTED'; end if;
 if p_action='register' then
  select count(*) into taken from public.eco_session_seats where item_id=p_item and status='registered';
  st:=case when v.capacity is null or taken<v.capacity then 'registered' else 'waitlisted' end;
  insert into public.eco_session_seats(organization_id,item_id,user_id,status) values(p_org,p_item,p_actor,st)
   on conflict(item_id,user_id) do update set status=case when public.eco_session_seats.status in('registered','waitlisted') then public.eco_session_seats.status else excluded.status end,updated_at=now()
   returning status into st;
  return st;
 elsif p_action='cancel' then
  update public.eco_session_seats set status='cancelled',updated_at=now() where item_id=p_item and user_id=p_actor and status in('registered','waitlisted') returning user_id into nxt;
  if nxt is null then raise exception 'NOT_REGISTERED'; end if;
  select user_id into nxt from public.eco_session_seats where item_id=p_item and status='waitlisted' order by updated_at limit 1 for update;
  if nxt is not null and (v.capacity is null or (select count(*) from public.eco_session_seats where item_id=p_item and status='registered')<v.capacity) then
   update public.eco_session_seats set status='registered',updated_at=now() where item_id=p_item and user_id=nxt;
   perform public.notify_in_app(nxt,'eco-seat:'||p_item||':'||nxt,'workshop',left('Tienes lugar en: '||v.title,200),'/teams/'||p_org||'/eco/live/'||v.id);
  end if;
  return 'cancelled';
 end if;
 raise exception 'INVALID_ACTION';
end $$;

create function public.eco_session_attendance(p_org uuid,p_actor uuid,p_item uuid,p_user uuid,p_attended boolean) returns text
language plpgsql security invoker set search_path='' as $$
begin
 if not (codezero_private.eco_can_manage(p_org,p_actor) or exists(select 1 from public.eco_items where id=p_item and organization_id=p_org and owner_id=p_actor)) then raise exception 'FORBIDDEN'; end if;
 update public.eco_session_seats set status=case when p_attended then 'attended' else 'absent' end,updated_at=now()
  where item_id=p_item and user_id=p_user and organization_id=p_org and status in('registered','attended','absent');
 if not found then raise exception 'NOT_REGISTERED'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_attendance',jsonb_build_object('item',p_item,'attended',p_attended));
 return case when p_attended then 'attended' else 'absent' end;
end $$;

-- Partner Academy: solo miembros marcados como partner entran a un portal.
create function public.eco_portal_member(p_org uuid,p_actor uuid,p_portal uuid,p_user uuid,p_cohort uuid,p_remove boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.can_edit_academy(p_org,p_actor) or codezero_private.eco_member_kind(p_org,p_actor)<>'employee' then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.eco_items where id=p_portal and organization_id=p_org and module_key='partner' and kind='portal') then raise exception 'NOT_FOUND'; end if;
 if p_remove then
  delete from public.eco_portal_members where portal_id=p_portal and user_id=p_user;
 else
  if codezero_private.eco_member_kind(p_org,p_user) is distinct from 'partner' then raise exception 'NOT_PARTNER'; end if;
  if p_cohort is not null and not exists(select 1 from public.eco_items where id=p_cohort and organization_id=p_org and kind='cohort' and parent_id=p_portal) then raise exception 'INVALID_COHORT'; end if;
  insert into public.eco_portal_members(organization_id,portal_id,user_id,cohort_id,added_by) values(p_org,p_portal,p_user,p_cohort,p_actor)
   on conflict(portal_id,user_id) do update set cohort_id=excluded.cohort_id;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_portal_member',jsonb_build_object('portal',p_portal,'removed',p_remove));
 return not p_remove;
end $$;

-- Launchpad: materializa las tareas de la plantilla (content.tasks) con fechas relativas al inicio.
create function public.eco_launch_start(p_org uuid,p_actor uuid,p_template uuid,p_user uuid,p_manager uuid,p_start date) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; v_plan uuid; t jsonb; i integer:=0;
begin
 if not codezero_private.eco_can_manage(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_template and organization_id=p_org and module_key='launchpad' and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if codezero_private.eco_member_kind(p_org,p_user) is distinct from 'employee' then raise exception 'INVALID_TARGET'; end if;
 if p_manager is not null and codezero_private.eco_member_kind(p_org,p_manager) is distinct from 'employee' then raise exception 'INVALID_TARGET'; end if;
 if jsonb_typeof(v.content->'tasks')<>'array' or jsonb_array_length(v.content->'tasks') not between 1 and 200 then raise exception 'INVALID_TEMPLATE'; end if;
 insert into public.eco_launch_plans(organization_id,template_id,user_id,manager_id,start_on,created_by) values(p_org,p_template,p_user,p_manager,coalesce(p_start,current_date),p_actor) returning id into v_plan;
 for t in select * from jsonb_array_elements(v.content->'tasks') loop
  insert into public.eco_launch_tasks(organization_id,plan_id,position,phase,title,owner,due_on,depends_on)
   values(p_org,v_plan,i,(t->>'phase')::integer,t->>'title',coalesce(t->>'owner','person'),coalesce(p_start,current_date)+coalesce((t->>'day')::integer,0),nullif(t->>'depends_on','')::integer);
  i:=i+1;
 end loop;
 perform public.notify_in_app(p_user,'eco-launch:'||v_plan,'assignment','Tu plan de incorporación 30/60/90 está listo','/teams/'||p_org||'/eco/launchpad');
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_launch_started',jsonb_build_object('plan',v_plan,'tasks',i));
 return v_plan;
exception when unique_violation then raise exception 'PLAN_EXISTS';
end $$;

-- Completar o bloquear una tarea. Una tarea con dependencia pendiente no se puede completar.
create function public.eco_launch_task(p_org uuid,p_actor uuid,p_task uuid,p_action text,p_reason text) returns text
language plpgsql security invoker set search_path='' as $$
declare t public.eco_launch_tasks; p public.eco_launch_plans; allowed boolean;
begin
 select * into t from public.eco_launch_tasks where id=p_task and organization_id=p_org for update;
 if t.id is null then raise exception 'NOT_FOUND'; end if;
 select * into p from public.eco_launch_plans where id=t.plan_id;
 allowed:=(t.owner='person' and p.user_id=p_actor) or p.manager_id=p_actor or codezero_private.eco_can_manage(p_org,p_actor);
 if not allowed or p.state<>'active' then raise exception 'FORBIDDEN'; end if;
 if p_action='done' then
  if t.depends_on is not null and exists(select 1 from public.eco_launch_tasks d where d.plan_id=t.plan_id and d.position=t.depends_on and d.status<>'done') then raise exception 'DEPENDENCY_PENDING'; end if;
  update public.eco_launch_tasks set status='done',done_at=now(),done_by=p_actor,blocked_reason=null where id=t.id;
  if not exists(select 1 from public.eco_launch_tasks where plan_id=t.plan_id and status<>'done') then update public.eco_launch_plans set state='completed' where id=t.plan_id; end if;
 elsif p_action='block' then
  if p_reason is null or length(btrim(p_reason))<3 then raise exception 'REASON_REQUIRED'; end if;
  update public.eco_launch_tasks set status='blocked',blocked_reason=left(p_reason,500) where id=t.id;
  if p.manager_id is not null then perform public.notify_in_app(p.manager_id,'eco-block:'||t.id,'assignment',left('Tarea bloqueada: '||t.title,200),'/teams/'||p_org||'/eco/launchpad'); end if;
 elsif p_action='reopen' then
  update public.eco_launch_tasks set status='pending',blocked_reason=null,done_at=null,done_by=null where id=t.id;
 else raise exception 'INVALID_ACTION'; end if;
 return p_action;
end $$;

-- Guilds
create function public.eco_guild_join(p_org uuid,p_actor uuid,p_guild uuid,p_leave boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items;
begin
 select * into v from public.eco_items where id=p_guild and organization_id=p_org and module_key='guilds' and state='published';
 if v.id is null or codezero_private.eco_member_kind(p_org,p_actor) is distinct from 'employee' or not codezero_private.eco_module_allowed(p_org,'guilds') then raise exception 'FORBIDDEN'; end if;
 if p_leave then delete from public.eco_guild_members where guild_id=p_guild and user_id=p_actor; return false; end if;
 -- Comunidades privadas: solo quien edita la academia agrega personas (ver eco_guild_add).
 if coalesce(v.content->>'visibility','corporate')='private' then raise exception 'PRIVATE_GUILD'; end if;
 insert into public.eco_guild_members(organization_id,guild_id,user_id) values(p_org,p_guild,p_actor) on conflict do nothing;
 return true;
end $$;
create function public.eco_guild_add(p_org uuid,p_actor uuid,p_guild uuid,p_user uuid,p_role text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not (codezero_private.can_edit_academy(p_org,p_actor) or exists(select 1 from public.eco_guild_members where guild_id=p_guild and user_id=p_actor and role='moderator')) then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.eco_items where id=p_guild and organization_id=p_org and module_key='guilds') then raise exception 'NOT_FOUND'; end if;
 if codezero_private.eco_member_kind(p_org,p_user) is distinct from 'employee' then raise exception 'INVALID_TARGET'; end if;
 if p_role not in('member','moderator') or (p_role='moderator' and not codezero_private.can_edit_academy(p_org,p_actor)) then raise exception 'FORBIDDEN'; end if;
 insert into public.eco_guild_members(organization_id,guild_id,user_id,role) values(p_org,p_guild,p_user,p_role) on conflict(guild_id,user_id) do update set role=excluded.role;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'eco_guild_member',jsonb_build_object('guild',p_guild,'role',p_role));
 return true;
end $$;
create function public.eco_post(p_org uuid,p_actor uuid,p_guild uuid,p_parent uuid,p_title text,p_body text,p_url text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid; v_parent public.eco_posts; recent integer;
begin
 if not codezero_private.eco_can_view(p_guild,p_actor) or codezero_private.eco_member_kind(p_org,p_actor) is distinct from 'employee' then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.eco_items where id=p_guild and organization_id=p_org and module_key='guilds') then raise exception 'NOT_FOUND'; end if;
 select count(*) into recent from public.eco_posts where author_id=p_actor and created_at>now()-interval '10 minutes';
 if recent>=20 then raise exception 'RATE_LIMITED'; end if;
 if p_parent is not null then
  select * into v_parent from public.eco_posts where id=p_parent and guild_id=p_guild and parent_id is null and state='visible';
  if v_parent.id is null then raise exception 'INVALID_PARENT'; end if;
 end if;
 insert into public.eco_posts(organization_id,guild_id,parent_id,author_id,title,body,resource_url) values(p_org,p_guild,p_parent,p_actor,case when p_parent is null then nullif(btrim(p_title),'') end,p_body,nullif(p_url,'')) returning id into v_id;
 if v_parent.id is not null and v_parent.author_id<>p_actor then
  perform public.notify_in_app(v_parent.author_id,'eco-reply:'||v_parent.id||':'||p_actor,'message','Respondieron tu publicación','/teams/'||p_org||'/eco/guilds/'||p_guild);
 end if;
 return v_id;
end $$;
create function public.eco_report_post(p_org uuid,p_actor uuid,p_post uuid,p_reason text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v public.eco_posts;
begin
 select * into v from public.eco_posts where id=p_post and organization_id=p_org;
 if v.id is null or not codezero_private.eco_can_view(v.guild_id,p_actor) then raise exception 'NOT_FOUND'; end if;
 insert into public.eco_post_reports(post_id,reporter_id,reason) values(p_post,p_actor,left(p_reason,500)) on conflict do nothing;
 return true;
end $$;
create function public.eco_moderate_post(p_org uuid,p_actor uuid,p_post uuid,p_hide boolean) returns text
language plpgsql security invoker set search_path='' as $$
declare v public.eco_posts;
begin
 select * into v from public.eco_posts where id=p_post and organization_id=p_org for update;
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if not (codezero_private.can_edit_academy(p_org,p_actor) or exists(select 1 from public.eco_guild_members where guild_id=v.guild_id and user_id=p_actor and role='moderator')) then raise exception 'FORBIDDEN'; end if;
 update public.eco_posts set state=case when p_hide then 'hidden' else 'visible' end where id=v.id;
 update public.eco_post_reports set resolved_by=p_actor,resolved_at=now() where post_id=v.id and resolved_at is null;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,v.author_id,'eco_post_moderated',jsonb_build_object('post',v.id,'hidden',p_hide));
 return case when p_hide then 'hidden' else 'visible' end;
end $$;

-- Offline: concede (renueva) descarga de una versión publicada. Sin permiso vigente el cliente debe borrar la copia.
create function public.eco_offline_grant(p_org uuid,p_actor uuid,p_item uuid,p_days integer) returns timestamptz
language plpgsql security invoker set search_path='' as $$
declare v public.eco_items; exp timestamptz;
begin
 if not codezero_private.eco_module_allowed(p_org,'offline') or not codezero_private.eco_can_view(p_item,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.eco_items where id=p_item and organization_id=p_org and state='published';
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if coalesce((v.content->>'offline_allowed')::boolean,true)=false or v.module_key in('guilds','live') then raise exception 'OFFLINE_NOT_ALLOWED'; end if;
 exp:=now()+make_interval(days=>least(30,greatest(1,coalesce(p_days,14))));
 insert into public.eco_offline_grants(organization_id,item_id,user_id,version,expires_at) values(p_org,p_item,p_actor,v.version,exp)
  on conflict(item_id,user_id) do update set version=excluded.version,granted_at=now(),expires_at=excluded.expires_at,revoked_at=null;
 return exp;
end $$;

revoke all on function public.eco_set_module(uuid,uuid,text,boolean),public.eco_save_item(uuid,uuid,uuid,text,text,jsonb),public.eco_transition_item(uuid,uuid,uuid,text),
 public.eco_assign(uuid,uuid,uuid,text,text,date),public.eco_record_progress(uuid,uuid,uuid,text,numeric,jsonb,text,uuid),public.eco_pulse_review(uuid,uuid,uuid,integer),
 public.eco_pulse_set_preferences(uuid,integer,integer),public.eco_session_register(uuid,uuid,uuid,text),public.eco_session_attendance(uuid,uuid,uuid,uuid,boolean),
 public.eco_portal_member(uuid,uuid,uuid,uuid,uuid,boolean),public.eco_launch_start(uuid,uuid,uuid,uuid,uuid,date),public.eco_launch_task(uuid,uuid,uuid,text,text),
 public.eco_guild_join(uuid,uuid,uuid,boolean),public.eco_guild_add(uuid,uuid,uuid,uuid,text),public.eco_post(uuid,uuid,uuid,uuid,text,text,text),
 public.eco_report_post(uuid,uuid,uuid,text),public.eco_moderate_post(uuid,uuid,uuid,boolean),public.eco_offline_grant(uuid,uuid,uuid,integer),public.eco_grade(uuid,uuid,uuid,uuid,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.eco_set_module(uuid,uuid,text,boolean),public.eco_save_item(uuid,uuid,uuid,text,text,jsonb),public.eco_transition_item(uuid,uuid,uuid,text),
 public.eco_assign(uuid,uuid,uuid,text,text,date),public.eco_record_progress(uuid,uuid,uuid,text,numeric,jsonb,text,uuid),public.eco_pulse_review(uuid,uuid,uuid,integer),
 public.eco_pulse_set_preferences(uuid,integer,integer),public.eco_session_register(uuid,uuid,uuid,text),public.eco_session_attendance(uuid,uuid,uuid,uuid,boolean),
 public.eco_portal_member(uuid,uuid,uuid,uuid,uuid,boolean),public.eco_launch_start(uuid,uuid,uuid,uuid,uuid,date),public.eco_launch_task(uuid,uuid,uuid,text,text),
 public.eco_guild_join(uuid,uuid,uuid,boolean),public.eco_guild_add(uuid,uuid,uuid,uuid,text),public.eco_post(uuid,uuid,uuid,uuid,text,text,text),
 public.eco_report_post(uuid,uuid,uuid,text),public.eco_moderate_post(uuid,uuid,uuid,boolean),public.eco_offline_grant(uuid,uuid,uuid,integer),public.eco_grade(uuid,uuid,uuid,uuid,numeric,jsonb) to service_role;
revoke all on function codezero_private.eco_plan_rank(text),codezero_private.eco_module_min_plan(text),codezero_private.eco_module_allowed(uuid,text),
 codezero_private.eco_member_kind(uuid,uuid),codezero_private.eco_can_manage(uuid,uuid),codezero_private.eco_can_view(uuid,uuid) from public,anon;
grant execute on function codezero_private.eco_plan_rank(text),codezero_private.eco_module_min_plan(text),codezero_private.eco_module_allowed(uuid,text),
 codezero_private.eco_member_kind(uuid,uuid),codezero_private.eco_can_manage(uuid,uuid),codezero_private.eco_can_view(uuid,uuid) to authenticated,service_role;
