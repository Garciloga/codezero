-- =====================================================================
-- Garciloga · Módulo "Evaluación de Desempeño y Planes de Carrera"
-- Se integra con:
--   organization_memberships (org_id, user_id, role, reports_to, learning_position_key)
--   learning_job_profiles     (position_key, version, weights jsonb, expected jsonb)
--   codezero_private.organization_access (viewer_id, target_id, can_manage)
-- Patrón de la base: lectura por RLS, escritura sólo vía RPC SECURITY DEFINER.
-- =====================================================================

-- ---------- Helpers --------------------------------------------------
-- Escala de perfiles de puesto = 1..3; escala de evaluación = 1..5.
-- Conversión lineal (1→1, 2→3, 3→5). Cambiar aquí si se decide otra.
create or replace function public.perf_required_level(p_expected int)
returns numeric language sql immutable as $$
  select least(5, greatest(1, 1 + (p_expected - 1) * 2))::numeric
$$;

-- ¿El usuario actual lidera (puede gestionar) a p_target en p_org?
create or replace function codezero_private.perf_is_leader(p_org uuid, p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from codezero_private.organization_access a
    where a.organization_id = p_org and a.viewer_id = (select auth.uid())
      and a.target_id = p_target and a.can_manage
      and a.viewer_id <> p_target)
$$;

create or replace function codezero_private.perf_is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.organization_id = p_org and m.user_id = (select auth.uid())
      and m.active and m.role in ('owner','admin'))
$$;

-- Puesto vigente del usuario (membership > profile) y versión más reciente
create or replace function codezero_private.perf_position_of(p_org uuid, p_user uuid)
returns table(position_key text, version int)
language sql stable security definer set search_path = '' as $$
  select jp.position_key, jp.version
  from public.organization_memberships m
  join public.profiles p on p.id = m.user_id
  join lateral (
    select j.position_key, j.version from public.learning_job_profiles j
    where j.position_key = coalesce(m.learning_position_key, p.learning_position_key)
    order by j.version desc limit 1) jp on true
  where m.organization_id = p_org and m.user_id = p_user
$$;

-- ---------- Tablas ---------------------------------------------------
create table public.perf_review_cycles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  starts_on date not null,
  ends_on date not null,
  state text not null default 'draft' check (state in ('draft','open','closed')),
  includes_peers boolean not null default true,   -- 360°
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (organization_id, id),
  foreign key (organization_id, created_by) references public.organization_memberships(organization_id, user_id)
);

create table public.perf_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  cycle_id uuid not null,
  subject_id uuid not null,
  reviewer_id uuid not null,
  kind text not null check (kind in ('self','manager','peer','direct_report')),
  position_key text not null,
  profile_version int not null,
  state text not null default 'draft' check (state in ('draft','submitted')),
  overall_comment text check (char_length(overall_comment) <= 4000),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, subject_id, reviewer_id),
  unique (organization_id, id),
  check ((kind = 'self') = (subject_id = reviewer_id)),
  check ((state = 'submitted') = (submitted_at is not null)),
  foreign key (organization_id, cycle_id) references public.perf_review_cycles(organization_id, id) on delete cascade,
  foreign key (organization_id, subject_id) references public.organization_memberships(organization_id, user_id) on delete cascade,
  foreign key (organization_id, reviewer_id) references public.organization_memberships(organization_id, user_id) on delete cascade,
  foreign key (position_key, profile_version) references public.learning_job_profiles(position_key, version)
);
create index perf_reviews_subject_idx on public.perf_reviews (organization_id, subject_id, cycle_id);
create index perf_reviews_reviewer_idx on public.perf_reviews (reviewer_id, state);

create table public.perf_review_scores (
  review_id uuid not null,
  organization_id uuid not null,
  competency_key text not null check (competency_key ~ '^[a-z_]{2,40}$'),
  weight text not null default 'medium' check (weight in ('low','medium','high')),
  required_level numeric(3,1) not null check (required_level between 1 and 5),
  score smallint check (score between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  primary key (review_id, competency_key),
  foreign key (organization_id, review_id) references public.perf_reviews(organization_id, id) on delete cascade
);

create table public.perf_development_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  subject_id uuid not null,
  cycle_id uuid,
  objective text not null check (char_length(btrim(objective)) between 3 and 300),
  target_position_key text,               -- enlaza con suite_career_targets
  state text not null default 'draft' check (state in ('draft','active','completed','cancelled')),
  due_on date,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, subject_id) references public.organization_memberships(organization_id, user_id) on delete cascade,
  foreign key (organization_id, created_by) references public.organization_memberships(organization_id, user_id),
  foreign key (organization_id, cycle_id) references public.perf_review_cycles(organization_id, id) on delete set null (cycle_id)
);
create index perf_plans_subject_idx on public.perf_development_plans (organization_id, subject_id);

create table public.perf_plan_key_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  plan_id uuid not null,
  competency_key text check (competency_key ~ '^[a-z_]{2,40}$'),
  description text not null check (char_length(btrim(description)) between 3 and 300),
  start_value numeric not null default 0,
  target_value numeric not null,
  current_value numeric not null default 0,
  unit text not null default '%' check (char_length(unit) <= 20),
  position smallint not null default 0,
  updated_at timestamptz not null default now(),
  foreign key (organization_id, plan_id) references public.perf_development_plans(organization_id, id) on delete cascade
);
create index perf_kr_plan_idx on public.perf_plan_key_results (plan_id);

-- ---------- RLS (sólo lectura directa; escritura por RPC) ----------
alter table public.perf_review_cycles     enable row level security;
alter table public.perf_reviews           enable row level security;
alter table public.perf_review_scores     enable row level security;
alter table public.perf_development_plans enable row level security;
alter table public.perf_plan_key_results  enable row level security;

revoke all on public.perf_review_cycles, public.perf_reviews, public.perf_review_scores,
              public.perf_development_plans, public.perf_plan_key_results from anon, authenticated;
grant select on public.perf_review_cycles, public.perf_reviews, public.perf_review_scores,
              public.perf_development_plans, public.perf_plan_key_results to authenticated;

-- Ciclos: cualquier miembro activo de la organización
create policy perf_cycles_read on public.perf_review_cycles for select to authenticated using (
  exists (select 1 from public.organization_memberships m
          where m.organization_id = perf_review_cycles.organization_id
            and m.user_id = (select auth.uid()) and m.active));

-- Evaluaciones: el evaluador ve las suyas; el líder ve las de su equipo;
-- el evaluado ve su autoevaluación y la de su jefe ya enviada.
-- Las evaluaciones de pares NO son visibles para el evaluado (anonimato 360°).
create policy perf_reviews_read on public.perf_reviews for select to authenticated using (
  reviewer_id = (select auth.uid())
  or codezero_private.perf_is_leader(organization_id, subject_id)
  or (subject_id = (select auth.uid()) and kind = 'manager' and state = 'submitted'));

create policy perf_scores_read on public.perf_review_scores for select to authenticated using (
  exists (select 1 from public.perf_reviews r where r.id = perf_review_scores.review_id));
  -- hereda la RLS de perf_reviews

-- Planes: dueño del plan + su líder
create policy perf_plans_read on public.perf_development_plans for select to authenticated using (
  subject_id = (select auth.uid())
  or codezero_private.perf_is_leader(organization_id, subject_id));

create policy perf_kr_read on public.perf_plan_key_results for select to authenticated using (
  exists (select 1 from public.perf_development_plans p where p.id = perf_plan_key_results.plan_id));

-- Corte por salida programada (mismo patrón que el resto de la base)
do $$ declare t text; begin
  foreach t in array array['perf_review_cycles','perf_reviews','perf_review_scores','perf_development_plans','perf_plan_key_results'] loop
    execute format('create policy scheduled_departure_cutoff on public.%I as restrictive for all to authenticated
      using (codezero_private.departure_access_allowed(organization_id))
      with check (codezero_private.departure_access_allowed(organization_id))', t);
    if to_regprocedure('account_security.account_not_archived()') is not null then
      execute format('create policy account_not_archived on public.%I as restrictive for all to authenticated
        using ((select account_security.account_not_archived()))
        with check ((select account_security.account_not_archived()))', t);
    end if;
  end loop; end $$;

-- ---------- RPCs ----------------------------------------------------
-- Crear / abrir / cerrar ciclo (owner/admin)
create or replace function public.perf_upsert_cycle(
  p_org uuid, p_name text, p_starts date, p_ends date,
  p_includes_peers boolean default true, p_state text default 'draft', p_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not codezero_private.perf_is_org_admin(p_org) then
    raise exception 'perf: solo owner/admin gestiona ciclos' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,includes_peers,state,created_by)
    values (p_org,btrim(p_name),p_starts,p_ends,p_includes_peers,p_state,auth.uid()) returning id into v_id;
  else
    update public.perf_review_cycles set name=btrim(p_name), starts_on=p_starts, ends_on=p_ends,
      includes_peers=p_includes_peers, state=p_state
    where id=p_id and organization_id=p_org returning id into v_id;
    if v_id is null then raise exception 'perf: ciclo no encontrado' using errcode='P0002'; end if;
  end if;
  return v_id;
end $$;

-- a) Iniciar evaluación: carga exactamente las competencias del puesto del evaluado.
--    Idempotente: si ya existe la evaluación (ciclo, evaluado, evaluador) la devuelve.
create or replace function public.perf_start_review(p_cycle uuid, p_subject uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.perf_review_cycles;
  v_pos text; v_ver int; v_id uuid;
begin
  select * into c from public.perf_review_cycles where id = p_cycle;
  if c.id is null or c.state <> 'open' then
    raise exception 'perf: el ciclo no está abierto' using errcode = '22023';
  end if;
  if not exists (select 1 from public.organization_memberships
                 where organization_id=c.organization_id and user_id=v_uid and active) then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;

  -- Reglas por tipo
  if p_kind = 'self' and p_subject <> v_uid then
    raise exception 'perf: autoevaluación solo sobre uno mismo' using errcode='42501';
  elsif p_kind = 'manager' and not codezero_private.perf_is_leader(c.organization_id, p_subject) then
    raise exception 'perf: no eres líder de esta persona' using errcode='42501';
  elsif p_kind in ('peer','direct_report') then
    if not c.includes_peers then raise exception 'perf: ciclo sin 360°' using errcode='22023'; end if;
    if p_subject = v_uid then raise exception 'perf: no puedes ser tu propio par' using errcode='22023'; end if;
    if p_kind = 'direct_report' and not exists (
         select 1 from public.organization_memberships
         where organization_id=c.organization_id and user_id=v_uid and reports_to=p_subject) then
      raise exception 'perf: no reportas a esta persona' using errcode='42501';
    end if;
    if p_kind = 'peer' and not exists (
         select 1 from public.organization_team_members a
         join public.organization_team_members b on b.team_id=a.team_id and b.organization_id=a.organization_id
         where a.organization_id=c.organization_id and a.user_id=v_uid and b.user_id=p_subject) then
      raise exception 'perf: solo puedes evaluar pares de tu equipo' using errcode='42501';
    end if;
  elsif p_kind not in ('self','manager') then
    raise exception 'perf: tipo inválido' using errcode='22023';
  end if;

  select id into v_id from public.perf_reviews
  where cycle_id=p_cycle and subject_id=p_subject and reviewer_id=v_uid;
  if v_id is not null then return v_id; end if;

  select position_key, version into v_pos, v_ver
  from codezero_private.perf_position_of(c.organization_id, p_subject);
  if v_pos is null then
    raise exception 'perf: la persona no tiene perfil de puesto asignado' using errcode='22023';
  end if;

  insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind,position_key,profile_version)
  values (c.organization_id,p_cycle,p_subject,v_uid,p_kind,v_pos,v_ver) returning id into v_id;

  insert into public.perf_review_scores(review_id,organization_id,competency_key,weight,required_level)
  select v_id, c.organization_id, e.key,
         coalesce(jp.weights->>e.key,'medium'),
         public.perf_required_level(e.value::int)
  from public.learning_job_profiles jp, jsonb_each_text(jp.expected) e
  where jp.position_key=v_pos and jp.version=v_ver;

  return v_id;
end $$;

-- b) Guardar resultados. p_scores = [{"competency_key":"planning","score":4,"comment":"..."}]
create or replace function public.perf_save_review(
  p_review uuid, p_scores jsonb, p_overall_comment text default null, p_submit boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.perf_reviews; v_missing int;
begin
  select * into r from public.perf_reviews where id=p_review for update;
  if r.id is null or r.reviewer_id <> auth.uid() then
    raise exception 'perf: evaluación no encontrada' using errcode='42501';
  end if;
  if r.state = 'submitted' then
    raise exception 'perf: la evaluación ya fue enviada' using errcode='22023';
  end if;
  if not exists (select 1 from public.perf_review_cycles where id=r.cycle_id and state='open') then
    raise exception 'perf: el ciclo está cerrado' using errcode='22023';
  end if;
  if jsonb_typeof(p_scores) <> 'array' then
    raise exception 'perf: formato inválido' using errcode='22023';
  end if;

  update public.perf_review_scores s
     set score = nullif(x->>'score','')::smallint,
         comment = nullif(btrim(x->>'comment'),'')
    from jsonb_array_elements(p_scores) x
   where s.review_id = p_review and s.competency_key = x->>'competency_key';

  if p_submit then
    select count(*) into v_missing from public.perf_review_scores where review_id=p_review and score is null;
    if v_missing > 0 then
      raise exception 'perf: faltan % competencias por calificar', v_missing using errcode='22023';
    end if;
  end if;

  update public.perf_reviews set
    overall_comment = nullif(btrim(p_overall_comment),''),
    state = case when p_submit then 'submitted' else 'draft' end,
    submitted_at = case when p_submit then now() else null end,
    updated_at = now()
  where id = p_review;
end $$;

-- c) Skills Gap: nivel actual (ponderado por fuente) vs. requerido.
--    Actual = jefe 50% · autoevaluación 20% · 360° 30% (re-normalizado si falta fuente).
--    Solo evaluaciones enviadas. Pares se agregan (anónimo) y solo si hay >= 2.
create or replace function public.perf_skills_gap(p_cycle uuid, p_subject uuid)
returns table(
  competency_key text, weight text, required_level numeric,
  self_score numeric, manager_score numeric, peer_score numeric, peer_count int,
  current_level numeric, gap numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.perf_review_cycles where id=p_cycle;
  if v_org is null or not (p_subject = auth.uid() or codezero_private.perf_is_leader(v_org, p_subject)) then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;

  return query
  with s as (
    select sc.competency_key k, sc.weight w, sc.required_level req, r.kind, sc.score
    from public.perf_reviews r join public.perf_review_scores sc on sc.review_id=r.id
    where r.cycle_id=p_cycle and r.subject_id=p_subject and r.state='submitted'),
  agg as (
    select k, max(w) w, max(req) req,
      avg(score) filter (where kind='self')::numeric selfv,
      avg(score) filter (where kind='manager')::numeric mgr,
      avg(score) filter (where kind in ('peer','direct_report'))::numeric peer,
      count(*) filter (where kind in ('peer','direct_report'))::int pc
    from s group by k),
  fin as (
    select a.*, case when a.pc >= 2 then a.peer end peer_ok,
      nullif((case when a.mgr is not null then 0.5 else 0 end)
            +(case when a.selfv is not null then 0.2 else 0 end)
            +(case when a.pc >= 2 then 0.3 else 0 end),0) wsum
    from agg a),
  cur as (
    select f.*, (coalesce(f.mgr*0.5,0)+coalesce(f.selfv*0.2,0)+coalesce(f.peer_ok*0.3,0))/f.wsum c
    from fin f)
  select x.k, x.w, x.req, round(x.selfv,2), round(x.mgr,2), round(x.peer_ok,2), x.pc,
         round(x.c,2), round(x.req - x.c,2)
  from cur x
  order by round(x.req - x.c,2) desc nulls last, x.k;
end $$;

-- Planes de desarrollo (OKR). p_key_results = [{"id"?,"competency_key","description","start_value","target_value","current_value","unit"}]
create or replace function public.perf_upsert_plan(
  p_org uuid, p_subject uuid, p_objective text, p_key_results jsonb,
  p_cycle uuid default null, p_due date default null, p_state text default 'draft',
  p_target_position text default null, p_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := auth.uid();
begin
  if not (p_subject = v_uid or codezero_private.perf_is_leader(p_org, p_subject)) then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;
  if jsonb_typeof(p_key_results) <> 'array' or jsonb_array_length(p_key_results) not between 1 and 5 then
    raise exception 'perf: un objetivo requiere entre 1 y 5 resultados clave' using errcode='22023';
  end if;

  if p_id is null then
    insert into public.perf_development_plans(organization_id,subject_id,cycle_id,objective,target_position_key,state,due_on,created_by)
    values (p_org,p_subject,p_cycle,btrim(p_objective),p_target_position,p_state,p_due,v_uid) returning id into v_id;
  else
    update public.perf_development_plans set objective=btrim(p_objective), cycle_id=p_cycle,
      target_position_key=p_target_position, state=p_state, due_on=p_due, updated_at=now()
    where id=p_id and organization_id=p_org and subject_id=p_subject returning id into v_id;
    if v_id is null then raise exception 'perf: plan no encontrado' using errcode='P0002'; end if;
    delete from public.perf_plan_key_results where plan_id=v_id
      and id not in (select (x->>'id')::uuid from jsonb_array_elements(p_key_results) x where x ? 'id');
  end if;

  insert into public.perf_plan_key_results(id,organization_id,plan_id,competency_key,description,start_value,target_value,current_value,unit,position)
  select coalesce((x->>'id')::uuid, gen_random_uuid()), p_org, v_id, nullif(x->>'competency_key',''),
         btrim(x->>'description'), coalesce((x->>'start_value')::numeric,0), (x->>'target_value')::numeric,
         coalesce((x->>'current_value')::numeric,0), coalesce(nullif(x->>'unit',''),'%'), (o-1)::smallint
  from jsonb_array_elements(p_key_results) with ordinality t(x,o)
  on conflict (id) do update set competency_key=excluded.competency_key, description=excluded.description,
    start_value=excluded.start_value, target_value=excluded.target_value, current_value=excluded.current_value,
    unit=excluded.unit, position=excluded.position, updated_at=now()
  where public.perf_plan_key_results.plan_id = excluded.plan_id;
  return v_id;
end $$;

revoke all on function public.perf_upsert_cycle(uuid,text,date,date,boolean,text,uuid),
  public.perf_start_review(uuid,uuid,text), public.perf_save_review(uuid,jsonb,text,boolean),
  public.perf_skills_gap(uuid,uuid),
  public.perf_upsert_plan(uuid,uuid,text,jsonb,uuid,date,text,text,uuid) from public, anon;
grant execute on function public.perf_upsert_cycle(uuid,text,date,date,boolean,text,uuid),
  public.perf_start_review(uuid,uuid,text), public.perf_save_review(uuid,jsonb,text,boolean),
  public.perf_skills_gap(uuid,uuid),
  public.perf_upsert_plan(uuid,uuid,text,jsonb,uuid,date,text,text,uuid) to authenticated;
revoke all on function codezero_private.perf_is_leader(uuid,uuid), codezero_private.perf_is_org_admin(uuid),
  codezero_private.perf_position_of(uuid,uuid) from public, anon;
grant execute on function codezero_private.perf_is_leader(uuid,uuid) to authenticated;
