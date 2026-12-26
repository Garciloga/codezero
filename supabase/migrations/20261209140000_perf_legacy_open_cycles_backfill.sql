-- Compatibilidad: ciclos publicados ANTES del motor de modalidades (review_mode 90/180/360 sin participantes).
-- El motor exige participantes y asignaciones; sin ellos las evaluaciones en curso quedarían bloqueadas.
-- Se reconstruyen con las mismas reglas que aplicaba la versión anterior:
--   participantes = miembros activos con acceso al módulo y puesto con perfil, más quien ya tenga evaluaciones;
--   asignaciones  = autoevaluación (si la modalidad la admite), líder directo (reports_to)
--                   y toda evaluación ya iniciada (para no perder borradores ni envíos).
-- Idempotente: solo toca ciclos sin participantes. No cambia estados, fechas ni evaluaciones existentes.
begin;

do $$
declare c public.perf_review_cycles; n_part int; n_asg int;
begin
  for c in
    select * from public.perf_review_cycles cy
    where cy.review_mode in ('90','180','360') and cy.state <> 'draft'
      and not exists (select 1 from public.perf_cycle_participants p where p.cycle_id = cy.id)
  loop
    -- Participantes con evaluaciones ya iniciadas: conservan el puesto congelado en su evaluación.
    insert into public.perf_cycle_participants(organization_id,cycle_id,subject_id,position_key,profile_version,added_by)
    select distinct on (r.subject_id) c.organization_id, c.id, r.subject_id, r.position_key, r.profile_version, c.created_by
    from public.perf_reviews r
    where r.cycle_id = c.id
    order by r.subject_id, r.created_at
    on conflict (cycle_id, subject_id) do nothing;

    -- Resto de miembros activos con acceso al módulo y perfil de competencias (ciclos abiertos).
    if c.state = 'open' then
      insert into public.perf_cycle_participants(organization_id,cycle_id,subject_id,position_key,profile_version,added_by)
      select c.organization_id, c.id, m.user_id, x.position_key, x.version, c.created_by
      from public.organization_memberships m
      cross join lateral codezero_private.perf_position_of(c.organization_id, m.user_id) x
      where m.organization_id = c.organization_id and m.active and coalesce(m.member_kind,'employee') = 'employee'
        and x.position_key is not null
        and codezero_private.org_module_access(c.organization_id, m.user_id, 'performance_reviews')
      on conflict (cycle_id, subject_id) do nothing;
    end if;
    get diagnostics n_part = row_count;

    -- Evaluaciones ya iniciadas → asignación equivalente.
    insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,source,created_by)
    select c.organization_id, c.id, r.subject_id, r.reviewer_id, r.kind, 'manual', c.created_by
    from public.perf_reviews r
    join public.organization_memberships rm on rm.organization_id = c.organization_id and rm.user_id = r.reviewer_id
    where r.cycle_id = c.id
    on conflict (cycle_id, subject_id, reviewer_id) do nothing;

    if c.state = 'open' then
      -- Autoevaluación (180°/360°).
      if codezero_private.perf_mode_allows(c.review_mode, 'self') then
        insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
        select c.organization_id, c.id, p.subject_id, p.subject_id, 'self', c.created_by
        from public.perf_cycle_participants p where p.cycle_id = c.id and p.status = 'active'
        on conflict (cycle_id, subject_id, reviewer_id) do nothing;
      end if;
      -- Líder directo.
      insert into public.perf_cycle_assignments(organization_id,cycle_id,subject_id,reviewer_id,kind,created_by)
      select c.organization_id, c.id, p.subject_id, m.reports_to, 'manager', c.created_by
      from public.perf_cycle_participants p
      join public.organization_memberships m on m.organization_id = c.organization_id and m.user_id = p.subject_id
      join public.organization_memberships l on l.organization_id = c.organization_id and l.user_id = m.reports_to and l.active
      where p.cycle_id = c.id and p.status = 'active' and m.reports_to is not null and m.reports_to <> p.subject_id
      on conflict (cycle_id, subject_id, reviewer_id) do nothing;
    end if;

    -- Instantánea de líder y departamento, como al publicar.
    update public.perf_cycle_participants p set
      manager_id = (select a.reviewer_id from public.perf_cycle_assignments a where a.cycle_id = c.id and a.subject_id = p.subject_id
                    and a.kind = 'manager' and a.status = 'active' order by a.created_at limit 1),
      department_id = (select e.department_id from public.tt_employees e where e.organization_id = c.organization_id and e.user_id = p.subject_id limit 1)
    where p.cycle_id = c.id;

    select count(*) into n_asg from public.perf_cycle_assignments where cycle_id = c.id;
    insert into public.perf_audit_log(organization_id,cycle_id,actor_id,action,target_id,detail)
    values (c.organization_id, c.id, null, 'cycle.migrated', null,
            jsonb_build_object('participants', (select count(*) from public.perf_cycle_participants where cycle_id = c.id), 'assignments', n_asg));
  end loop;
end $$;

commit;
