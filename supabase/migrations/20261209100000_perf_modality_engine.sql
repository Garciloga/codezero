-- =====================================================================
-- Desempeño · Motor de modalidades 90° / 180° / 360°, ciclos grupales,
-- confidencialidad, auditoría y libro de créditos 360°.
-- Sustituye la casilla genérica includes_peers: la modalidad del ciclo
-- (review_mode) determina qué tipos de evaluación existen.
-- Ciclos 'custom' anteriores conservan su comportamiento histórico.
-- =====================================================================
begin;

-- ---------- Ciclo: modalidad, ponderaciones, estado y congelación ----
alter table public.perf_review_cycles drop constraint if exists perf_review_cycles_state_check;
alter table public.perf_review_cycles add constraint perf_review_cycles_state_check
  check (state in ('draft','open','closed','archived'));
alter table public.perf_review_cycles
  add column if not exists weights jsonb not null default '{"self":20,"manager":50,"peer":15,"direct_report":15,"external":0}'::jsonb,
  add column if not exists external_enabled boolean not null default false,
  add column if not exists reminder_every_days smallint not null default 3 check (reminder_every_days between 1 and 14),
  add column if not exists frozen_at timestamptz,
  add column if not exists closed_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists description text check (char_length(description) <= 1000);

-- includes_peers queda derivada de la modalidad (compatibilidad con lecturas antiguas).
create or replace function codezero_private.perf_cycle_sync_mode()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.review_mode in ('90','180','360') then
    new.includes_peers := new.review_mode = '360';
    if new.review_mode <> '360' then new.external_enabled := false; end if;
  end if;
  return new;
end $$;
drop trigger if exists perf_cycle_sync_mode on public.perf_review_cycles;
create trigger perf_cycle_sync_mode before insert or update on public.perf_review_cycles
  for each row execute function codezero_private.perf_cycle_sync_mode();

-- Tipos de evaluación permitidos por modalidad.
create or replace function codezero_private.perf_mode_allows(p_mode text, p_kind text)
returns boolean language sql immutable as $$
  select case p_mode
    when '90'  then p_kind = 'manager'
    when '180' then p_kind in ('self','manager')
    when '360' then p_kind in ('self','manager','peer','direct_report')
    else p_kind in ('self','manager','peer','direct_report') end
$$;

-- ---------- Participantes congelados ---------------------------------
create table if not exists public.perf_cycle_participants (
  organization_id uuid not null,
  cycle_id uuid not null,
  subject_id uuid not null,
  position_key text,
  profile_version int,
  manager_id uuid,
  department_id uuid,
  status text not null default 'active' check (status in ('active','withdrawn')),
  withdrawn_reason text check (withdrawn_reason in ('departure','position_change','excluded','other')),
  position_changed_to text,
  added_by uuid not null,
  added_at timestamptz not null default now(),
  primary key (cycle_id, subject_id),
  foreign key (organization_id, cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
  foreign key (organization_id, subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index if not exists perf_participants_org_idx on public.perf_cycle_participants(organization_id, subject_id);

-- ---------- Asignaciones de evaluadores ------------------------------
create table if not exists public.perf_cycle_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  cycle_id uuid not null,
  subject_id uuid not null,
  reviewer_id uuid not null,
  kind text not null check (kind in ('self','manager','peer','direct_report')),
  source text not null default 'auto' check (source in ('auto','manual','group')),
  status text not null default 'active' check (status in ('active','cancelled')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  last_reminded_at timestamptz,
  unique (cycle_id, subject_id, reviewer_id),
  check ((kind = 'self') = (subject_id = reviewer_id)),
  foreign key (organization_id, cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
  foreign key (cycle_id, subject_id) references public.perf_cycle_participants(cycle_id, subject_id) on delete cascade,
  foreign key (organization_id, reviewer_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index if not exists perf_assign_reviewer_idx on public.perf_cycle_assignments(reviewer_id, cycle_id);

-- ---------- Auditoría ------------------------------------------------
create table if not exists public.perf_audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  cycle_id uuid,
  actor_id uuid,
  action text not null check (char_length(action) between 3 and 60),
  target_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists perf_audit_org_idx on public.perf_audit_log(organization_id, created_at desc);

create or replace function codezero_private.perf_audit(p_org uuid, p_cycle uuid, p_action text, p_target uuid, p_detail jsonb default '{}'::jsonb)
returns void language sql security definer set search_path='' as $$
  insert into public.perf_audit_log(organization_id,cycle_id,actor_id,action,target_id,detail)
  values (p_org,p_cycle,auth.uid(),p_action,p_target,coalesce(p_detail,'{}'::jsonb))
$$;
revoke all on function codezero_private.perf_audit(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;

-- ---------- Créditos 360° (libro mayor) ------------------------------
-- quantity > 0: emisión (compra confirmada, ajuste); quantity < 0: consumo / reembolso.
create table if not exists public.perf_360_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entry_kind text not null check (entry_kind in ('purchase','consume','refund','expire','adjustment')),
  quantity int not null check (quantity <> 0),
  package_key text check (package_key in ('team','business','corporate','enterprise')),
  capacity smallint check (capacity between 12 and 100),
  valid_until timestamptz,
  cycle_id uuid unique,                    -- un ciclo consume a lo sumo un crédito
  stripe_session_id text unique,           -- una sesión pagada emite a lo sumo una vez
  stripe_payment_intent text,
  source_entry uuid references public.perf_360_credit_ledger(id),
  note text check (char_length(note) <= 300),
  created_by uuid,
  created_at timestamptz not null default now(),
  check ((entry_kind = 'consume') = (cycle_id is not null)),
  check ((entry_kind in ('purchase','adjustment')) = (quantity > 0))
);
create index if not exists perf_credit_org_idx on public.perf_360_credit_ledger(organization_id, created_at desc);
create unique index if not exists perf_credit_one_refund_idx on public.perf_360_credit_ledger(source_entry)
  where entry_kind in ('refund','expire');

-- Compras de paquetes pendientes de pago (para conciliar con Stripe).
create table if not exists public.perf_360_credit_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  package_key text not null check (package_key in ('team','business','corporate','enterprise')),
  variant text not null default 'self_service' check (variant in ('self_service','managed_standard')),
  amount_cents bigint not null check (amount_cents > 0),
  currency char(3) not null default 'MXN',
  status text not null default 'pending' check (status in ('pending','paid','cancelled','refunded','expired')),
  stripe_session_id text unique,
  requested_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists perf_credit_orders_one_pending
  on public.perf_360_credit_orders(organization_id, package_key) where status = 'pending';

-- ---------- RLS ------------------------------------------------------
alter table public.perf_cycle_participants enable row level security;
alter table public.perf_cycle_assignments enable row level security;
alter table public.perf_audit_log enable row level security;
alter table public.perf_360_credit_ledger enable row level security;
alter table public.perf_360_credit_orders enable row level security;
revoke all on public.perf_cycle_participants, public.perf_cycle_assignments, public.perf_audit_log,
  public.perf_360_credit_ledger, public.perf_360_credit_orders from public, anon, authenticated;
grant select on public.perf_cycle_participants, public.perf_cycle_assignments, public.perf_audit_log,
  public.perf_360_credit_ledger, public.perf_360_credit_orders to authenticated;

drop policy if exists perf_participants_read on public.perf_cycle_participants;
create policy perf_participants_read on public.perf_cycle_participants for select to authenticated using (
  codezero_private.perf_is_org_admin(organization_id)
  or subject_id = (select auth.uid())
  or codezero_private.perf_is_leader(organization_id, subject_id));
-- El evaluado no ve quién lo evalúa (salvo autoevaluación y líder); el evaluador ve sus asignaciones.
drop policy if exists perf_assignments_read on public.perf_cycle_assignments;
create policy perf_assignments_read on public.perf_cycle_assignments for select to authenticated using (
  codezero_private.perf_is_org_admin(organization_id)
  or reviewer_id = (select auth.uid()));
drop policy if exists perf_audit_read on public.perf_audit_log;
create policy perf_audit_read on public.perf_audit_log for select to authenticated using (
  codezero_private.perf_is_org_admin(organization_id));
drop policy if exists perf_credit_read on public.perf_360_credit_ledger;
create policy perf_credit_read on public.perf_360_credit_ledger for select to authenticated using (
  codezero_private.perf_is_org_admin(organization_id));
drop policy if exists perf_credit_orders_read on public.perf_360_credit_orders;
create policy perf_credit_orders_read on public.perf_360_credit_orders for select to authenticated using (
  codezero_private.perf_is_org_admin(organization_id));
do $$ declare t text; begin
  foreach t in array array['perf_cycle_participants','perf_cycle_assignments','perf_audit_log','perf_360_credit_ledger','perf_360_credit_orders'] loop
    execute format('drop policy if exists perf_active_org_member on public.%I', t);
    execute format('create policy perf_active_org_member on public.%I as restrictive for all to authenticated
      using (codezero_private.perf_active_member(organization_id))
      with check (codezero_private.perf_active_member(organization_id))', t);
  end loop; end $$;

-- ---------- Helpers de ciclo ----------------------------------------
create or replace function codezero_private.perf_admin_cycle(p_cycle uuid, p_lock boolean default false)
returns public.perf_review_cycles language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  if p_lock then select * into c from public.perf_review_cycles where id=p_cycle for update;
  else select * into c from public.perf_review_cycles where id=p_cycle; end if;
  if c.id is null or not codezero_private.perf_is_org_admin(c.organization_id) then
    raise exception 'perf: solo owner/admin gestiona ciclos' using errcode='42501';
  end if;
  return c;
end $$;
revoke all on function codezero_private.perf_admin_cycle(uuid,boolean) from public,anon,authenticated;

create or replace function codezero_private.perf_validate_weights(p_mode text, p_w jsonb)
returns jsonb language plpgsql immutable as $$
declare k text; total numeric := 0; out jsonb := '{}'::jsonb; v numeric;
begin
  if jsonb_typeof(p_w) is distinct from 'object' then raise exception 'perf: ponderaciones inválidas' using errcode='22023'; end if;
  foreach k in array array['self','manager','peer','direct_report','external'] loop
    v := coalesce((p_w->>k)::numeric, 0);
    if v < 0 or v > 100 then raise exception 'perf: ponderación fuera de rango' using errcode='22023'; end if;
    if k = 'external' then
      if p_mode <> '360' then v := 0; end if;
    elsif not codezero_private.perf_mode_allows(p_mode, k) then v := 0; end if;
    total := total + v; out := out || jsonb_build_object(k, v);
  end loop;
  if total <> 100 then raise exception 'perf: las ponderaciones deben sumar 100' using errcode='22023'; end if;
  if (out->>'manager')::numeric <= 0 then raise exception 'perf: el líder directo debe tener ponderación' using errcode='22023'; end if;
  return out;
end $$;

-- ---------- RPC: crear / editar borrador de ciclo --------------------
create or replace function public.perf_cycle_save(
  p_org uuid, p_name text, p_mode text, p_starts date, p_ends date,
  p_weights jsonb, p_external boolean default false, p_reminder_days int default 3,
  p_description text default null, p_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; c public.perf_review_cycles; w jsonb;
begin
  if not codezero_private.perf_is_org_admin(p_org) then
    raise exception 'perf: solo owner/admin gestiona ciclos' using errcode='42501'; end if;
  if p_mode not in ('90','180','360') then raise exception 'perf: modalidad inválida' using errcode='22023'; end if;
  if p_starts is null or p_ends is null or p_ends < p_starts then raise exception 'perf: fechas inválidas' using errcode='22023'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 120 then raise exception 'perf: nombre inválido' using errcode='22023'; end if;
  -- La modalidad debe estar incluida en el plan contratado (si hay contrato con catálogo vigente).
  if exists (select 1 from public.organization_contracts k join public.commercial_plan_catalog p on p.plan_key=k.plan_name
             where k.organization_id=p_org and k.active and k.valid_until>now())
     and not exists (select 1 from public.organization_contracts k join public.commercial_plan_catalog p on p.plan_key=k.plan_name
             where k.organization_id=p_org and k.active and k.valid_until>now() and p_mode = any(p.review_modes))
     and not (p_mode='360' and codezero_private.perf_360_credit_balance(p_org) > 0) then
    raise exception 'perf: la modalidad no está incluida en el plan contratado' using errcode='42501';
  end if;
  w := codezero_private.perf_validate_weights(p_mode, p_weights);
  if p_id is null then
    insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,review_mode,weights,
      external_enabled,reminder_every_days,description,created_by)
    values (p_org,btrim(p_name),p_starts,p_ends,'draft',p_mode,w,coalesce(p_external,false) and p_mode='360',
      greatest(1,least(14,coalesce(p_reminder_days,3))),nullif(btrim(p_description),''),auth.uid())
    returning id into v_id;
    perform codezero_private.perf_audit(p_org,v_id,'cycle.created',v_id,jsonb_build_object('mode',p_mode));
  else
    select * into c from public.perf_review_cycles where id=p_id and organization_id=p_org for update;
    if c.id is null then raise exception 'perf: ciclo no encontrado' using errcode='P0002'; end if;
    if c.state = 'draft' then
      update public.perf_review_cycles set name=btrim(p_name), review_mode=p_mode, starts_on=p_starts, ends_on=p_ends,
        weights=w, external_enabled=coalesce(p_external,false) and p_mode='360',
        reminder_every_days=greatest(1,least(14,coalesce(p_reminder_days,3))), description=nullif(btrim(p_description),'')
      where id=p_id;
      -- Al cambiar de modalidad se cancelan asignaciones que la nueva modalidad no permite.
      update public.perf_cycle_assignments set status='cancelled'
        where cycle_id=p_id and not codezero_private.perf_mode_allows(p_mode, kind);
    elsif c.state = 'open' then
      -- Ciclo publicado: modalidad y participantes congelados; solo nombre, cierre y recordatorios.
      if p_mode <> c.review_mode then raise exception 'perf: la modalidad se congela al publicar' using errcode='22023'; end if;
      update public.perf_review_cycles set name=btrim(p_name), ends_on=p_ends,
        reminder_every_days=greatest(1,least(14,coalesce(p_reminder_days,3))), description=nullif(btrim(p_description),'')
      where id=p_id;
    else raise exception 'perf: el ciclo ya no admite cambios' using errcode='22023'; end if;
    perform codezero_private.perf_audit(p_org,p_id,'cycle.updated',p_id,jsonb_build_object('mode',p_mode));
    v_id := p_id;
  end if;
  return v_id;
end $$;

-- ---------- RPC: participantes (individual o grupal) -----------------
-- p_scope: 'users' (p_ids = user_ids) | 'team' (p_ids = team ids) | 'department' (tt_departments) | 'position' (p_keys)
create or replace function public.perf_cycle_add_participants(
  p_cycle uuid, p_scope text, p_ids uuid[] default '{}', p_keys text[] default '{}')
returns int language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_count int;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state <> 'draft' then raise exception 'perf: los participantes se congelan al publicar' using errcode='22023'; end if;
  if p_scope not in ('users','team','department','position','all') then raise exception 'perf: alcance inválido' using errcode='22023'; end if;
  with cand as (
    select m.user_id from public.organization_memberships m
    where m.organization_id=c.organization_id and m.active and coalesce(m.member_kind,'employee')='employee'
      and codezero_private.org_module_access(c.organization_id,m.user_id,'performance_reviews')
      and case p_scope
        when 'users' then m.user_id = any(p_ids)
        when 'team' then exists (select 1 from public.organization_team_members t
             where t.organization_id=c.organization_id and t.user_id=m.user_id and t.team_id = any(p_ids))
        when 'department' then exists (select 1 from public.tt_employees e
             where e.organization_id=c.organization_id and e.user_id=m.user_id and e.department_id = any(p_ids))
        when 'position' then m.learning_position_key = any(p_keys)
        else true end
  ), ins as (
    insert into public.perf_cycle_participants(organization_id,cycle_id,subject_id,added_by)
    select c.organization_id, c.id, cand.user_id, auth.uid() from cand
    on conflict (cycle_id, subject_id) do update set status='active', withdrawn_reason=null
      where public.perf_cycle_participants.status='withdrawn'
    returning 1)
  select count(*) into v_count from ins;
  perform codezero_private.perf_audit(c.organization_id,c.id,'participants.added',null,jsonb_build_object('scope',p_scope,'count',v_count));
  return v_count;
end $$;

create or replace function public.perf_cycle_remove_participant(p_cycle uuid, p_subject uuid)
returns void language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state <> 'draft' then raise exception 'perf: usa «dar de baja» en ciclos publicados' using errcode='22023'; end if;
  delete from public.perf_cycle_participants where cycle_id=p_cycle and subject_id=p_subject;
  perform codezero_private.perf_audit(c.organization_id,c.id,'participants.removed',p_subject);
end $$;

-- ---------- Asignación automática según modalidad --------------------
create or replace function public.perf_cycle_auto_assign(p_cycle uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_new int := 0; n int; v_noleader int;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state <> 'draft' then raise exception 'perf: las asignaciones automáticas se generan en borrador' using errcode='22023'; end if;
  -- Autoevaluación (180/360)
  if codezero_private.perf_mode_allows(c.review_mode,'self') then
    insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
    select c.organization_id,c.id,p.subject_id,p.subject_id,'self',auth.uid()
    from public.perf_cycle_participants p where p.cycle_id=c.id and p.status='active'
    on conflict (cycle_id,subject_id,reviewer_id) do nothing;
    get diagnostics n = row_count; v_new := v_new + n;
  end if;
  -- Líder directo (todas)
  insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
  select c.organization_id,c.id,p.subject_id,m.reports_to,'manager',auth.uid()
  from public.perf_cycle_participants p
  join public.organization_memberships m on m.organization_id=c.organization_id and m.user_id=p.subject_id
  join public.organization_memberships l on l.organization_id=c.organization_id and l.user_id=m.reports_to and l.active
  where p.cycle_id=c.id and p.status='active' and m.reports_to is not null and m.reports_to<>p.subject_id
  on conflict (cycle_id,subject_id,reviewer_id) do nothing;
  get diagnostics n = row_count; v_new := v_new + n;
  if c.review_mode = '360' then
    -- Colaboradores subordinados
    insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
    select c.organization_id,c.id,p.subject_id,r.user_id,'direct_report',auth.uid()
    from public.perf_cycle_participants p
    join public.organization_memberships r on r.organization_id=c.organization_id and r.reports_to=p.subject_id and r.active
    where p.cycle_id=c.id and p.status='active'
      and codezero_private.org_module_access(c.organization_id,r.user_id,'performance_reviews')
    on conflict (cycle_id,subject_id,reviewer_id) do nothing;
    get diagnostics n = row_count; v_new := v_new + n;
    -- Compañeros: hasta 4 del mismo equipo, misma jefatura primero
    insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
    select c.organization_id,c.id,x.subject_id,x.peer,'peer',auth.uid() from (
      select p.subject_id, o.user_id peer,
        row_number() over (partition by p.subject_id order by (o.reports_to is not distinct from sm.reports_to) desc, o.user_id) rn
      from public.perf_cycle_participants p
      join public.organization_memberships sm on sm.organization_id=c.organization_id and sm.user_id=p.subject_id
      join public.organization_team_members a on a.organization_id=c.organization_id and a.user_id=p.subject_id
      join public.organization_team_members b on b.organization_id=c.organization_id and b.team_id=a.team_id and b.user_id<>p.subject_id
      join public.organization_memberships o on o.organization_id=c.organization_id and o.user_id=b.user_id and o.active
      where p.cycle_id=c.id and p.status='active' and o.user_id is distinct from sm.reports_to and o.reports_to is distinct from p.subject_id
        and codezero_private.org_module_access(c.organization_id,o.user_id,'performance_reviews')
      group by p.subject_id,o.user_id,o.reports_to,sm.reports_to) x
    where x.rn <= 4
    on conflict (cycle_id,subject_id,reviewer_id) do nothing;
    get diagnostics n = row_count; v_new := v_new + n;
  end if;
  select count(*) into v_noleader from public.perf_cycle_participants p
   where p.cycle_id=c.id and p.status='active' and not exists (select 1 from public.perf_cycle_assignments a
     where a.cycle_id=c.id and a.subject_id=p.subject_id and a.kind='manager' and a.status='active');
  perform codezero_private.perf_audit(c.organization_id,c.id,'assignments.auto',null,jsonb_build_object('created',v_new));
  return jsonb_build_object('created',v_new,'withoutLeader',v_noleader);
end $$;

-- Asignación manual (individual o a un grupo de evaluados). Se usa también para
-- dar un evaluador sustituto a quien no tiene líder asignado.
create or replace function public.perf_cycle_assign(p_cycle uuid, p_subjects uuid[], p_reviewer uuid, p_kind text)
returns int language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; n int;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state not in ('draft','open') then raise exception 'perf: ciclo cerrado' using errcode='22023'; end if;
  if not codezero_private.perf_mode_allows(c.review_mode, p_kind) then
    raise exception 'perf: la modalidad % no admite este tipo de evaluación', c.review_mode using errcode='22023'; end if;
  if p_kind = 'self' then raise exception 'perf: la autoevaluación se asigna automáticamente' using errcode='22023'; end if;
  if not exists (select 1 from public.organization_memberships where organization_id=c.organization_id and user_id=p_reviewer and active)
     or not codezero_private.org_module_access(c.organization_id,p_reviewer,'performance_reviews') then
    raise exception 'perf: el evaluador no está activo o no tiene licencia' using errcode='42501'; end if;
  if p_reviewer = any(p_subjects) then raise exception 'perf: nadie puede evaluarse fuera de la autoevaluación' using errcode='22023'; end if;
  insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,source,created_by)
  select c.organization_id,c.id,p.subject_id,p_reviewer,p_kind,
    case when cardinality(p_subjects)>1 then 'group' else 'manual' end, auth.uid()
  from public.perf_cycle_participants p where p.cycle_id=c.id and p.status='active' and p.subject_id = any(p_subjects)
  on conflict (cycle_id,subject_id,reviewer_id) do update set status='active', kind=excluded.kind
    where public.perf_cycle_assignments.status='cancelled';
  get diagnostics n = row_count;
  perform codezero_private.perf_audit(c.organization_id,c.id,'assignments.manual',p_reviewer,jsonb_build_object('kind',p_kind,'count',n));
  return n;
end $$;

create or replace function public.perf_cycle_unassign(p_assignment uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a public.perf_cycle_assignments; c public.perf_review_cycles;
begin
  select * into a from public.perf_cycle_assignments where id=p_assignment;
  if a.id is null then raise exception 'perf: asignación no encontrada' using errcode='P0002'; end if;
  c := codezero_private.perf_admin_cycle(a.cycle_id, true);
  if exists (select 1 from public.perf_reviews r where r.cycle_id=a.cycle_id and r.subject_id=a.subject_id
             and r.reviewer_id=a.reviewer_id and r.state='submitted') then
    raise exception 'perf: la evaluación ya fue enviada' using errcode='22023'; end if;
  update public.perf_cycle_assignments set status='cancelled' where id=p_assignment;
  delete from public.perf_reviews where cycle_id=a.cycle_id and subject_id=a.subject_id and reviewer_id=a.reviewer_id and state='draft';
  perform codezero_private.perf_audit(c.organization_id,c.id,'assignments.cancelled',a.reviewer_id);
end $$;

-- ---------- Saldo de créditos 360° -----------------------------------
create or replace function codezero_private.perf_360_credit_balance(p_org uuid)
returns int language sql stable security definer set search_path='' as $$
  select coalesce(sum(l.quantity),0)::int from public.perf_360_credit_ledger l
  where l.organization_id=p_org
    and (l.entry_kind <> 'purchase' or l.valid_until is null or l.valid_until > now()
         or exists (select 1 from public.perf_360_credit_ledger x where x.source_entry=l.id))
$$;
revoke all on function codezero_private.perf_360_credit_balance(uuid) from public,anon,authenticated;

-- Consume crédito para un ciclo 360: primero el incluido en el plan, luego un crédito comprado
-- vigente con capacidad suficiente. Idempotente por ciclo (unique cycle_id).
create or replace function codezero_private.perf_360_consume_for_cycle(c public.perf_review_cycles, p_evaluated int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_claim jsonb; v_entry uuid;
begin
  if exists (select 1 from public.perf_360_included_cycle_claims where cycle_id=c.id)
     or exists (select 1 from public.perf_360_credit_ledger where cycle_id=c.id) then
    return jsonb_build_object('source','already');
  end if;
  if p_evaluated < 12 then raise exception 'perf: un ciclo 360° grupal requiere al menos 12 colaboradores' using errcode='22023'; end if;
  if p_evaluated > 100 then raise exception 'perf: más de 100 colaboradores requieren varios ciclos' using errcode='22023'; end if;
  v_claim := public.perf_360_claim_included_cycle(c.id, p_evaluated);
  if coalesce((v_claim->>'included')::boolean,false) then return jsonb_build_object('source','included'); end if;
  perform 1 from public.organizations where id=c.organization_id for update;
  select l.id into v_entry from public.perf_360_credit_ledger l
   where l.organization_id=c.organization_id and l.entry_kind='purchase' and l.capacity >= p_evaluated
     and (l.valid_until is null or l.valid_until > now())
     and not exists (select 1 from public.perf_360_credit_ledger x where x.source_entry=l.id)
   order by l.capacity, l.valid_until nulls last limit 1;
  if v_entry is null then
    raise exception 'perf: sin ciclos 360° disponibles (%). Adquiere un paquete grupal', coalesce(v_claim->>'reason','sin crédito')
      using errcode='P0001';
  end if;
  insert into public.perf_360_credit_ledger(organization_id,entry_kind,quantity,cycle_id,source_entry,created_by,note)
  values (c.organization_id,'consume',-1,c.id,v_entry,auth.uid(),'Apertura de ciclo 360°');
  return jsonb_build_object('source','credit','entry',v_entry);
end $$;
revoke all on function codezero_private.perf_360_consume_for_cycle(public.perf_review_cycles,int) from public,anon,authenticated;

-- ---------- Publicar (congelar) ciclo --------------------------------
create or replace function public.perf_cycle_publish(p_cycle uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_n int; v_noleader int; v_credit jsonb := null;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state <> 'draft' then raise exception 'perf: el ciclo ya fue publicado' using errcode='22023'; end if;
  if c.review_mode not in ('90','180','360') then raise exception 'perf: elige una modalidad' using errcode='22023'; end if;
  select count(*) into v_n from public.perf_cycle_participants where cycle_id=c.id and status='active';
  if v_n = 0 then raise exception 'perf: agrega participantes antes de publicar' using errcode='22023'; end if;
  select count(*) into v_noleader from public.perf_cycle_participants p where p.cycle_id=c.id and p.status='active'
    and not exists (select 1 from public.perf_cycle_assignments a where a.cycle_id=c.id and a.subject_id=p.subject_id
                    and a.kind='manager' and a.status='active');
  if v_noleader > 0 then
    raise exception 'perf: % colaborador(es) sin líder evaluador; asigna uno antes de publicar', v_noleader using errcode='22023';
  end if;
  -- Validar licencias de todos los evaluadores asignados
  if exists (select 1 from public.perf_cycle_assignments a where a.cycle_id=c.id and a.status='active'
             and not codezero_private.org_module_access(c.organization_id,a.reviewer_id,'performance_reviews')) then
    raise exception 'perf: hay evaluadores sin licencia de Desempeño' using errcode='42501';
  end if;
  if c.review_mode = '360' then v_credit := codezero_private.perf_360_consume_for_cycle(c, v_n); end if;
  -- Congelar puesto, líder y departamento vigentes al iniciar
  update public.perf_cycle_participants p set
    position_key = pos.position_key, profile_version = pos.version,
    manager_id = (select a.reviewer_id from public.perf_cycle_assignments a where a.cycle_id=c.id and a.subject_id=p.subject_id
                  and a.kind='manager' and a.status='active' order by a.created_at limit 1),
    department_id = (select e.department_id from public.tt_employees e where e.organization_id=c.organization_id and e.user_id=p.subject_id limit 1)
  from (select pp.subject_id, x.position_key, x.version from public.perf_cycle_participants pp
        left join lateral codezero_private.perf_position_of(c.organization_id, pp.subject_id) x on true
        where pp.cycle_id=c.id) pos
  where p.cycle_id=c.id and pos.subject_id=p.subject_id;
  if exists (select 1 from public.perf_cycle_participants where cycle_id=c.id and status='active' and position_key is null) then
    raise exception 'perf: hay participantes sin puesto con perfil de competencias' using errcode='22023';
  end if;
  update public.perf_review_cycles set state='open', frozen_at=now() where id=c.id;
  perform codezero_private.perf_audit(c.organization_id,c.id,'cycle.published',c.id,
    jsonb_build_object('participants',v_n,'credit',v_credit));
  -- Aviso en bandeja a cada evaluador
  perform public.notify_in_app(a.reviewer_id, 'perf-assigned:'||c.id||':'||a.reviewer_id, 'review',
     'Tienes evaluaciones de desempeño pendientes: '||c.name, '/desempeno?ciclo='||c.id)
  from (select distinct reviewer_id from public.perf_cycle_assignments where cycle_id=c.id and status='active') a;
  return jsonb_build_object('participants',v_n,'credit',v_credit);
end $$;

-- ---------- Bajas y cambios de puesto durante el ciclo --------------
create or replace function public.perf_cycle_withdraw_participant(p_cycle uuid, p_subject uuid, p_reason text, p_new_position text default null)
returns void language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if c.state <> 'open' then raise exception 'perf: solo en ciclos abiertos' using errcode='22023'; end if;
  if p_reason not in ('departure','position_change','excluded','other') then raise exception 'perf: motivo inválido' using errcode='22023'; end if;
  update public.perf_cycle_participants set status='withdrawn', withdrawn_reason=p_reason,
    position_changed_to = case when p_reason='position_change' then p_new_position end
  where cycle_id=p_cycle and subject_id=p_subject and status='active';
  if not found then raise exception 'perf: participante no encontrado' using errcode='P0002'; end if;
  update public.perf_cycle_assignments set status='cancelled' where cycle_id=p_cycle and subject_id=p_subject;
  -- Los borradores se descartan; las evaluaciones enviadas se conservan como evidencia histórica.
  delete from public.perf_reviews where cycle_id=p_cycle and subject_id=p_subject and state='draft';
  perform codezero_private.perf_audit(c.organization_id,c.id,'participants.withdrawn',p_subject,jsonb_build_object('reason',p_reason));
end $$;

-- Si un evaluador sale de la empresa, sus asignaciones pendientes se cancelan para no bloquear el avance.
create or replace function codezero_private.perf_on_membership_inactive()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.active and not new.active then
    update public.perf_cycle_assignments a set status='cancelled'
      from public.perf_review_cycles c
     where c.id=a.cycle_id and c.state in ('draft','open') and a.organization_id=new.organization_id
       and a.reviewer_id=new.user_id and a.status='active'
       and not exists (select 1 from public.perf_reviews r where r.cycle_id=a.cycle_id and r.subject_id=a.subject_id
                       and r.reviewer_id=a.reviewer_id and r.state='submitted');
    update public.perf_cycle_participants p set status='withdrawn', withdrawn_reason='departure'
      from public.perf_review_cycles c
     where c.id=p.cycle_id and c.state in ('draft','open') and p.organization_id=new.organization_id
       and p.subject_id=new.user_id and p.status='active';
  end if;
  return new;
end $$;
drop trigger if exists perf_membership_inactive on public.organization_memberships;
create trigger perf_membership_inactive after update of active on public.organization_memberships
  for each row execute function codezero_private.perf_on_membership_inactive();

-- ---------- Cerrar / reabrir / archivar ------------------------------
create or replace function public.perf_cycle_set_state(p_cycle uuid, p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  c := codezero_private.perf_admin_cycle(p_cycle, true);
  if p_state = 'closed' and c.state = 'open' then
    update public.perf_review_cycles set state='closed', closed_at=now() where id=c.id;
    update public.perf_external_invitations set status='revoked' where cycle_id=c.id and status='pending';
  elsif p_state = 'open' and c.state = 'closed' and c.archived_at is null then
    update public.perf_review_cycles set state='open', closed_at=null where id=c.id;
  elsif p_state = 'archived' and c.state = 'closed' then
    update public.perf_review_cycles set state='archived', archived_at=now() where id=c.id;
  elsif p_state = 'deleted' and c.state = 'draft' then
    delete from public.perf_review_cycles where id=c.id;
  else
    raise exception 'perf: transición de estado no permitida' using errcode='22023';
  end if;
  perform codezero_private.perf_audit(c.organization_id,case when p_state='deleted' then null else c.id end,'cycle.'||p_state,c.id);
end $$;

-- ---------- Iniciar evaluación (respeta modalidad y asignaciones) ----
create or replace function public.perf_start_review(p_cycle uuid, p_subject uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.perf_review_cycles;
  part public.perf_cycle_participants;
  v_pos text; v_ver int; v_id uuid;
begin
  select * into c from public.perf_review_cycles where id = p_cycle;
  if c.id is null or c.state <> 'open' then
    raise exception 'perf: el ciclo no está abierto' using errcode = '22023';
  end if;
  if not codezero_private.perf_active_member(c.organization_id)
     or not codezero_private.org_module_access(c.organization_id,p_subject,'performance_reviews') then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;
  if not exists (select 1 from public.organization_memberships
                 where organization_id=c.organization_id and user_id=p_subject and active) then
    raise exception 'perf: persona evaluada no activa' using errcode='42501';
  end if;
  if p_kind not in ('self','manager','peer','direct_report') then
    raise exception 'perf: tipo inválido' using errcode='22023'; end if;

  select id into v_id from public.perf_reviews where cycle_id=p_cycle and subject_id=p_subject and reviewer_id=v_uid;
  if v_id is not null then return v_id; end if;   -- prevención de duplicados

  if c.review_mode in ('90','180','360') then
    -- Motor de modalidades: solo asignaciones activas, del tipo permitido.
    if not codezero_private.perf_mode_allows(c.review_mode, p_kind) then
      raise exception 'perf: la modalidad %° no admite este tipo de evaluación', c.review_mode using errcode='22023'; end if;
    select * into part from public.perf_cycle_participants where cycle_id=p_cycle and subject_id=p_subject and status='active';
    if part.subject_id is null then raise exception 'perf: la persona no participa en este ciclo' using errcode='42501'; end if;
    if not exists (select 1 from public.perf_cycle_assignments a where a.cycle_id=p_cycle and a.subject_id=p_subject
                   and a.reviewer_id=v_uid and a.kind=p_kind and a.status='active') then
      raise exception 'perf: no tienes asignada esta evaluación' using errcode='42501'; end if;
    v_pos := part.position_key; v_ver := part.profile_version;
  else
    -- Ciclos históricos ('custom'): reglas originales.
    if p_kind = 'self' and p_subject <> v_uid then
      raise exception 'perf: autoevaluación solo sobre uno mismo' using errcode='42501';
    elsif p_kind = 'manager' and not codezero_private.perf_is_leader(c.organization_id, p_subject) then
      raise exception 'perf: no eres líder de esta persona' using errcode='42501';
    elsif p_kind in ('peer','direct_report') then
      if not c.includes_peers then raise exception 'perf: ciclo sin 360°' using errcode='22023'; end if;
      if p_subject = v_uid then raise exception 'perf: no puedes ser tu propio par' using errcode='22023'; end if;
      if p_kind = 'direct_report' and not exists (
           select 1 from public.organization_memberships
           where organization_id=c.organization_id and user_id=v_uid and reports_to=p_subject and active) then
        raise exception 'perf: no reportas a esta persona' using errcode='42501';
      end if;
      if p_kind = 'peer' and not exists (
           select 1 from public.organization_team_members a
           join public.organization_team_members b on b.team_id=a.team_id and b.organization_id=a.organization_id
           where a.organization_id=c.organization_id and a.user_id=v_uid and b.user_id=p_subject) then
        raise exception 'perf: solo puedes evaluar pares de tu equipo' using errcode='42501';
      end if;
    end if;
    select position_key, version into v_pos, v_ver from codezero_private.perf_position_of(c.organization_id, p_subject);
  end if;
  if v_pos is null then raise exception 'perf: la persona no tiene puesto con perfil de competencias' using errcode='22023'; end if;

  insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind,position_key,profile_version)
  values (c.organization_id,p_cycle,p_subject,v_uid,p_kind,v_pos,v_ver)
  on conflict (cycle_id,subject_id,reviewer_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.perf_reviews where cycle_id=p_cycle and subject_id=p_subject and reviewer_id=v_uid;
    return v_id;
  end if;

  insert into public.perf_review_scores(review_id,organization_id,competency_key,weight,required_level)
  select v_id, c.organization_id, w.key, coalesce(w.value #>> '{}','medium'),
         public.perf_required_level(coalesce((jp.expected->>w.key)::int,2))
  from public.learning_job_profiles jp, jsonb_each(jp.weights) w
  where jp.position_key=v_pos and jp.version=v_ver and w.key ~ '^[a-z_]{2,40}$';
  return v_id;
end $$;

-- ---------- Avance y seguimiento -------------------------------------
create or replace function public.perf_cycle_progress(p_cycle uuid)
returns table(subject_id uuid, display_name text, job_title text, status text, manager_id uuid,
  assigned int, submitted int, drafts int, self_done boolean, manager_done boolean, external_submitted int)
language plpgsql stable security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null or not codezero_private.perf_active_member(c.organization_id) then
    raise exception 'perf: sin acceso' using errcode='42501'; end if;
  return query
  select p.subject_id, m.display_name, m.job_title, p.status, p.manager_id,
    count(a.id) filter (where a.status='active')::int,
    count(r.id) filter (where a.status='active' and r.state='submitted')::int,
    count(r.id) filter (where a.status='active' and r.state='draft')::int,
    bool_or(a.kind='self' and r.state='submitted') is true,
    bool_or(a.kind='manager' and r.state='submitted') is true,
    (select count(*) from public.perf_external_invitations i where i.cycle_id=c.id and i.subject_id=p.subject_id and i.status='submitted')::int
  from public.perf_cycle_participants p
  join public.organization_memberships m on m.organization_id=p.organization_id and m.user_id=p.subject_id
  left join public.perf_cycle_assignments a on a.cycle_id=p.cycle_id and a.subject_id=p.subject_id
  left join public.perf_reviews r on r.cycle_id=a.cycle_id and r.subject_id=a.subject_id and r.reviewer_id=a.reviewer_id
  where p.cycle_id=c.id
    and (codezero_private.perf_is_org_admin(c.organization_id) or codezero_private.perf_is_leader(c.organization_id,p.subject_id))
  group by p.subject_id, m.display_name, m.job_title, p.status, p.manager_id
  order by m.display_name;
end $$;

-- Asignaciones pendientes del evaluador actual (sin exponer a otros evaluadores).
create or replace function public.perf_my_assignments(p_cycle uuid)
returns table(assignment_id uuid, subject_id uuid, display_name text, kind text, review_id uuid, review_state text)
language sql stable security definer set search_path='' as $$
  select a.id, a.subject_id, m.display_name, a.kind, r.id, r.state
  from public.perf_cycle_assignments a
  join public.perf_review_cycles c on c.id=a.cycle_id
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.subject_id
  left join public.perf_reviews r on r.cycle_id=a.cycle_id and r.subject_id=a.subject_id and r.reviewer_id=a.reviewer_id
  where a.cycle_id=p_cycle and a.reviewer_id=(select auth.uid()) and a.status='active'
    and codezero_private.perf_active_member(c.organization_id)
  order by a.kind, m.display_name
$$;

-- ---------- Confidencialidad: Skills Gap con ponderaciones y umbrales
-- Resultados anónimos (compañeros/subordinados) se revelan con 3+ respuestas
-- independientes por fuente; en 360° los agregados se ocultan hasta el cierre.
-- Comentarios individuales nunca se exponen aquí.
-- Núcleo de cálculo sin controles de acceso (solo para funciones que ya validaron permisos).
create or replace function codezero_private.perf_gap_core(p_cycle uuid, p_subject uuid)
returns table(
  competency_key text, weight text, required_level numeric,
  self_score numeric, manager_score numeric, peer_score numeric, peer_count int,
  current_level numeric, gap numeric)
language plpgsql stable security definer set search_path = '' as $$
declare c public.perf_review_cycles; w jsonb; v_hide boolean;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null then return; end if;
  w := case when c.review_mode in ('90','180','360') then c.weights
            else '{"self":20,"manager":50,"peer":15,"direct_report":15}'::jsonb end;
  v_hide := c.review_mode = '360' and c.state not in ('closed','archived');
  return query
  with s as (
    select sc.competency_key k, sc.weight wt, sc.required_level req, r.kind, sc.score
    from public.perf_reviews r join public.perf_review_scores sc on sc.review_id=r.id
    where r.cycle_id=p_cycle and r.subject_id=p_subject and r.state='submitted' and sc.score is not null),
  agg as (
    select k, max(wt) wt, max(req) req,
      avg(score) filter (where kind='self')::numeric selfv,
      avg(score) filter (where kind='manager')::numeric mgr,
      avg(score) filter (where kind='peer')::numeric pr,
      count(*) filter (where kind='peer')::int prc,
      avg(score) filter (where kind='direct_report')::numeric dr,
      count(*) filter (where kind='direct_report')::int drc
    from s group by k),
  safe as (
    select a.k, a.wt, a.req, a.selfv, a.mgr,
      case when not v_hide and a.prc >= 3 then a.pr end pr_ok,
      case when not v_hide and a.drc >= 3 then a.dr end dr_ok,
      case when not v_hide then a.prc + a.drc else 0 end anon_n
    from agg a),
  fin as (
    select x.*,
      case when x.pr_ok is null and x.dr_ok is null then null
           else (coalesce(x.pr_ok*(w->>'peer')::numeric,0)+coalesce(x.dr_ok*(w->>'direct_report')::numeric,0))
                / nullif((case when x.pr_ok is not null then (w->>'peer')::numeric else 0 end)
                        +(case when x.dr_ok is not null then (w->>'direct_report')::numeric else 0 end),0) end anon_avg,
      nullif((case when x.mgr is not null then (w->>'manager')::numeric else 0 end)
            +(case when x.selfv is not null then coalesce((w->>'self')::numeric,0) else 0 end)
            +(case when x.pr_ok is not null then (w->>'peer')::numeric else 0 end)
            +(case when x.dr_ok is not null then (w->>'direct_report')::numeric else 0 end),0) wsum
    from safe x),
  cur as (
    select f.*, (coalesce(f.mgr*(w->>'manager')::numeric,0)+coalesce(f.selfv*coalesce((w->>'self')::numeric,0),0)
               +coalesce(f.pr_ok*(w->>'peer')::numeric,0)+coalesce(f.dr_ok*(w->>'direct_report')::numeric,0))/f.wsum cv
    from fin f)
  select x.k, x.wt, x.req, round(x.selfv,2), round(x.mgr,2), round(x.anon_avg,2),
         case when x.anon_avg is null then 0 else x.anon_n end,
         round(x.cv,2), round(x.req - x.cv,2)
  from cur x
  order by round(x.req - x.cv,2) desc nulls last, x.k;
end $$;
revoke all on function codezero_private.perf_gap_core(uuid,uuid) from public,anon,authenticated;

drop function if exists public.perf_skills_gap(uuid,uuid);
create or replace function public.perf_skills_gap(p_cycle uuid, p_subject uuid)
returns table(
  competency_key text, weight text, required_level numeric,
  self_score numeric, manager_score numeric, peer_score numeric, peer_count int,
  current_level numeric, gap numeric)
language plpgsql volatile security definer set search_path = '' as $$
declare c public.perf_review_cycles;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null or not codezero_private.perf_active_member(c.organization_id)
    or not codezero_private.org_module_access(c.organization_id,p_subject,'performance_reviews')
    or not (p_subject = auth.uid() or codezero_private.perf_is_leader(c.organization_id, p_subject)
            or codezero_private.perf_is_org_admin(c.organization_id)) then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;
  if p_subject <> auth.uid() then
    perform codezero_private.perf_audit(c.organization_id,c.id,'results.viewed',p_subject);
  end if;
  return query select * from codezero_private.perf_gap_core(p_cycle, p_subject);
end $$;

-- Resultados grupales: solo competencias con 5+ colaboradores evaluados, tras el cierre.
create or replace function public.perf_cycle_group_results(p_cycle uuid, p_group text default 'organization')
returns table(group_key text, group_label text, competency_key text, evaluated int, avg_level numeric, avg_gap numeric)
language plpgsql volatile security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null or not codezero_private.perf_is_org_admin(c.organization_id) then
    raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if c.state not in ('closed','archived') then return; end if;
  if p_group not in ('organization','department','team','position') then raise exception 'perf: agrupación inválida' using errcode='22023'; end if;
  perform codezero_private.perf_audit(c.organization_id,c.id,'results.group_viewed',null,jsonb_build_object('group',p_group));
  return query
  with subj as (
    select p.subject_id,
      case p_group when 'organization' then 'all'
        when 'department' then coalesce(p.department_id::text,'none')
        when 'position' then coalesce(p.position_key,'none')
        else coalesce((select t.team_id::text from public.organization_team_members t
                       where t.organization_id=c.organization_id and t.user_id=p.subject_id order by t.team_id limit 1),'none') end gk
    from public.perf_cycle_participants p where p.cycle_id=c.id),
  per as (
    select s.gk, g.competency_key k, g.current_level lvl, g.gap
    from subj s cross join lateral codezero_private.perf_gap_core(c.id, s.subject_id) g
    where g.current_level is not null)
  select per.gk,
    case p_group when 'organization' then 'Organización'
      when 'department' then coalesce((select d.name from public.tt_departments d where d.id::text=per.gk),'Sin departamento')
      when 'team' then coalesce((select t.name from public.organization_teams t where t.id::text=per.gk),'Sin equipo')
      else per.gk end,
    per.k, count(*)::int, round(avg(per.lvl),2), round(avg(per.gap),2)
  from per group by per.gk, per.k having count(*) >= 5
  order by 1, 3;
end $$;

-- Compras de créditos y saldo visibles para admins.
create or replace function public.perf_360_credit_summary(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_plan record; v_used_included int; v_year smallint := extract(year from now())::smallint;
begin
  if not codezero_private.perf_is_org_admin(p_org) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  select p.plan_key, p.label, p.included_360_cycles_per_year, p.review_modes, k.seat_limit into v_plan
    from public.organization_contracts k join public.commercial_plan_catalog p on p.plan_key=k.plan_name
   where k.organization_id=p_org and k.active and k.valid_until>now() limit 1;
  select count(*) into v_used_included from public.perf_360_included_cycle_claims where organization_id=p_org and plan_year=v_year;
  return jsonb_build_object(
    'plan', v_plan.plan_key, 'planLabel', v_plan.label, 'reviewModes', coalesce(to_jsonb(v_plan.review_modes),'[]'::jsonb),
    'seatLimit', v_plan.seat_limit,
    'includedPerYear', coalesce(v_plan.included_360_cycles_per_year,0), 'includedUsed', v_used_included,
    'purchasedAvailable', (select count(*) from public.perf_360_credit_ledger l where l.organization_id=p_org and l.entry_kind='purchase'
        and (l.valid_until is null or l.valid_until>now()) and not exists (select 1 from public.perf_360_credit_ledger x where x.source_entry=l.id)),
    'purchasedUsed', (select count(*) from public.perf_360_credit_ledger l where l.organization_id=p_org and l.entry_kind='consume'),
    'purchasedExpired', (select count(*) from public.perf_360_credit_ledger l where l.organization_id=p_org and l.entry_kind='expire'),
    'refunded', (select count(*) from public.perf_360_credit_ledger l where l.organization_id=p_org and l.entry_kind='refund'));
end $$;

-- Emisión tras pago confirmado (solo service_role desde el webhook). Idempotente por sesión.
create or replace function public.perf_360_credit_issue(p_order uuid, p_session text, p_payment_intent text, p_capacity int, p_valid_months int default 12)
returns uuid language plpgsql security definer set search_path='' as $$
declare o public.perf_360_credit_orders; v_id uuid;
begin
  select * into o from public.perf_360_credit_orders where id=p_order for update;
  if o.id is null then raise exception 'perf: orden no encontrada' using errcode='P0002'; end if;
  select id into v_id from public.perf_360_credit_ledger where stripe_session_id=p_session;
  if v_id is not null then return v_id; end if;
  insert into public.perf_360_credit_ledger(organization_id,entry_kind,quantity,package_key,capacity,valid_until,stripe_session_id,stripe_payment_intent,created_by,note)
  values (o.organization_id,'purchase',1,o.package_key,p_capacity,now()+make_interval(months=>greatest(1,least(24,p_valid_months))),
          p_session,p_payment_intent,o.requested_by,'Paquete grupal 360° '||o.package_key)
  returning id into v_id;
  update public.perf_360_credit_orders set status='paid', stripe_session_id=p_session, updated_at=now() where id=o.id;
  insert into public.perf_audit_log(organization_id,actor_id,action,target_id,detail)
  values (o.organization_id,null,'credits.issued',v_id,jsonb_build_object('package',o.package_key));
  return v_id;
end $$;

-- Reembolso: si el crédito no se ha consumido, se revierte; si ya se consumió, se registra sin revertir el ciclo.
create or replace function public.perf_360_credit_refund(p_session text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.perf_360_credit_ledger;
begin
  select * into l from public.perf_360_credit_ledger where stripe_session_id=p_session and entry_kind='purchase' for update;
  if l.id is null then return jsonb_build_object('status','unknown_session'); end if;
  update public.perf_360_credit_orders set status='refunded', updated_at=now() where stripe_session_id=p_session;
  if exists (select 1 from public.perf_360_credit_ledger x where x.source_entry=l.id) then
    return jsonb_build_object('status', 'already_settled');
  end if;
  insert into public.perf_360_credit_ledger(organization_id,entry_kind,quantity,source_entry,note)
  values (l.organization_id,'refund',-1,l.id,'Reembolso Stripe');
  insert into public.perf_audit_log(organization_id,action,target_id) values (l.organization_id,'credits.refunded',l.id);
  return jsonb_build_object('status','refunded');
end $$;

-- Vencimiento: registra la expiración de créditos comprados no usados (cron diario).
create or replace function public.perf_360_credit_expire()
returns int language sql security definer set search_path='' as $$
  with ex as (
    insert into public.perf_360_credit_ledger(organization_id,entry_kind,quantity,source_entry,note)
    select l.organization_id,'expire',-1,l.id,'Vigencia concluida'
    from public.perf_360_credit_ledger l
    where l.entry_kind='purchase' and l.valid_until <= now()
      and not exists (select 1 from public.perf_360_credit_ledger x where x.source_entry=l.id)
    returning 1)
  select count(*)::int from ex
$$;

-- ---------- Recordatorios (cron, service_role) -----------------------
create or replace function public.perf_reminders_due()
returns table(assignment_id uuid, reviewer_id uuid, cycle_id uuid, cycle_name text, ends_on date)
language sql stable security definer set search_path='' as $$
  select a.id, a.reviewer_id, c.id, c.name, c.ends_on
  from public.perf_cycle_assignments a
  join public.perf_review_cycles c on c.id=a.cycle_id and c.state='open'
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.reviewer_id and m.active
  where a.status='active'
    and not exists (select 1 from public.perf_reviews r where r.cycle_id=a.cycle_id and r.subject_id=a.subject_id
                    and r.reviewer_id=a.reviewer_id and r.state='submitted')
    and (a.last_reminded_at is null or a.last_reminded_at < now() - make_interval(days => c.reminder_every_days))
    and current_date >= c.starts_on
$$;

create or replace function public.perf_reminders_mark(p_ids uuid[])
returns void language sql security definer set search_path='' as $$
  update public.perf_cycle_assignments set last_reminded_at=now() where id = any(p_ids)
$$;

-- ---------- Permisos de ejecución ------------------------------------
do $$ declare f text; begin
  foreach f in array array[
    'public.perf_cycle_save(uuid,text,text,date,date,jsonb,boolean,int,text,uuid)',
    'public.perf_cycle_add_participants(uuid,text,uuid[],text[])',
    'public.perf_cycle_remove_participant(uuid,uuid)',
    'public.perf_cycle_auto_assign(uuid)',
    'public.perf_cycle_assign(uuid,uuid[],uuid,text)',
    'public.perf_cycle_unassign(uuid)',
    'public.perf_cycle_publish(uuid)',
    'public.perf_cycle_withdraw_participant(uuid,uuid,text,text)',
    'public.perf_cycle_set_state(uuid,text)',
    'public.perf_cycle_progress(uuid)',
    'public.perf_my_assignments(uuid)',
    'public.perf_skills_gap(uuid,uuid)',
    'public.perf_cycle_group_results(uuid,text)',
    'public.perf_360_credit_summary(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'public.perf_360_credit_issue(uuid,text,text,int,int)',
    'public.perf_360_credit_refund(text)',
    'public.perf_360_credit_expire()',
    'public.perf_reminders_due()',
    'public.perf_reminders_mark(uuid[])'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function codezero_private.perf_mode_allows(text,text) to authenticated;

commit;
