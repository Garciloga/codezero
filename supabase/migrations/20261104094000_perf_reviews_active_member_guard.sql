-- Protect persisted HR reviews from former organization members.
-- Restrictive RLS policies apply to all select/insert/update/delete paths;
-- SECURITY DEFINER RPCs need independent guards because they bypass RLS.
create or replace function codezero_private.perf_active_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active);
$$;
revoke all on function codezero_private.perf_active_member(uuid) from public, anon;
grant execute on function codezero_private.perf_active_member(uuid) to authenticated;

do $guard$ declare t text; begin
  foreach t in array array['perf_review_cycles','perf_reviews','perf_review_scores','perf_development_plans','perf_plan_key_results'] loop
    execute format('create policy perf_active_org_member on public.%I as restrictive for all to authenticated
      using (codezero_private.perf_active_member(organization_id))
      with check (codezero_private.perf_active_member(organization_id))',t);
  end loop;
end $guard$;

-- Enforce active actor + subject in privileged RPCs (RLS does not apply inside).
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

  if not exists (select 1 from public.organization_memberships
                 where organization_id=c.organization_id and user_id=p_subject and active) then
    raise exception 'perf: persona evaluada no activa' using errcode='42501';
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

create or replace function public.perf_save_review(
  p_review uuid, p_scores jsonb, p_overall_comment text default null, p_submit boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.perf_reviews; v_missing int;
begin
  select * into r from public.perf_reviews where id=p_review for update;
  if r.id is null or r.reviewer_id <> auth.uid() then
    raise exception 'perf: evaluación no encontrada' using errcode='42501';
  end if;
  if not codezero_private.perf_active_member(r.organization_id) or not exists (
    select 1 from public.organization_memberships m where m.organization_id=r.organization_id
      and m.user_id=r.subject_id and m.active
  ) then raise exception 'perf: membresía inactiva' using errcode='42501'; end if;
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

create or replace function public.perf_skills_gap(p_cycle uuid, p_subject uuid)
returns table(
  competency_key text, weight text, required_level numeric,
  self_score numeric, manager_score numeric, peer_score numeric, peer_count int,
  current_level numeric, gap numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.perf_review_cycles where id=p_cycle;
  if v_org is null or not codezero_private.perf_active_member(v_org) or not (p_subject = auth.uid() or codezero_private.perf_is_leader(v_org, p_subject)) then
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

create or replace function public.perf_upsert_plan(
  p_org uuid, p_subject uuid, p_objective text, p_key_results jsonb,
  p_cycle uuid default null, p_due date default null, p_state text default 'draft',
  p_target_position text default null, p_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := auth.uid();
begin
  if not codezero_private.perf_active_member(p_org) or not exists (
    select 1 from public.organization_memberships m where m.organization_id=p_org
      and m.user_id=p_subject and m.active
  ) then raise exception 'perf: membresía inactiva' using errcode='42501'; end if;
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

