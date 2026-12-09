-- =====================================================================
-- Desempeño · Evaluaciones externas completas, ciclo de vida de OKR y planes,
-- analítica histórica, Skills Gap ↔ Academia y preparación de carrera (Prisma)
-- con revisión humana obligatoria. Depende de 20261209100000_perf_modality_engine.
-- =====================================================================
begin;

-- =====================================================================
-- BLOQUE 4 · Evaluaciones externas
-- =====================================================================
create table if not exists public.perf_external_forms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  questions jsonb not null,
  active boolean not null default true,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 3 and 8)
);
alter table public.perf_external_forms enable row level security;
revoke all on public.perf_external_forms from public, anon, authenticated;
grant select on public.perf_external_forms to authenticated;
drop policy if exists perf_external_forms_read on public.perf_external_forms;
create policy perf_external_forms_read on public.perf_external_forms for select to authenticated
  using (codezero_private.perf_is_org_admin(organization_id));

alter table public.perf_external_invitations
  add column if not exists form_id uuid,
  add column if not exists renewals smallint not null default 0 check (renewals between 0 and 10),
  add column if not exists last_sent_at timestamptz,
  add column if not exists last_reminded_at timestamptz,
  add column if not exists batch_id uuid;
alter table public.perf_external_invitations drop constraint if exists perf_external_invitations_form_fk;
alter table public.perf_external_invitations add constraint perf_external_invitations_form_fk
  foreign key (organization_id, form_id) references public.perf_external_forms(organization_id, id);

-- Las esporádicas son ciclos 'adhoc' de una sola persona evaluada, autorizados por owner/admin.
create or replace function codezero_private.perf_default_external_questions()
returns jsonb language sql immutable as $$
  select '[{"key":"communication","label":"Comunicación"},{"key":"collaboration","label":"Colaboración"},
           {"key":"delivery","label":"Cumplimiento y entrega"},{"key":"professionalism","label":"Profesionalismo"}]'::jsonb
$$;

create or replace function codezero_private.perf_form_questions(p_form uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce((select f.questions from public.perf_external_forms f where f.id=p_form and f.active),
                  codezero_private.perf_default_external_questions())
$$;
revoke all on function codezero_private.perf_form_questions(uuid) from public,anon,authenticated;

create or replace function public.perf_external_form_save(p_org uuid, p_name text, p_questions jsonb, p_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; q jsonb; keys text[] := '{}';
begin
  if not codezero_private.perf_is_org_admin(p_org) then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 3 and 8 then
    raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    if coalesce(q->>'key','') !~ '^[a-z_]{2,40}$' or char_length(btrim(coalesce(q->>'label',''))) not between 3 and 160
       or (q->>'key') = any(keys) then raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
    keys := keys || (q->>'key');
  end loop;
  if p_id is null then
    insert into public.perf_external_forms(organization_id,name,questions,created_by)
    values (p_org,btrim(p_name),p_questions,auth.uid()) returning id into v_id;
  else
    -- Un formulario con respuestas no cambia preguntas: se crea uno nuevo para no mezclar escalas.
    if exists (select 1 from public.perf_external_invitations where form_id=p_id and status='submitted') then
      raise exception 'FEEDBACK_FORM_IN_USE' using errcode='22023'; end if;
    update public.perf_external_forms set name=btrim(p_name), questions=p_questions where id=p_id and organization_id=p_org returning id into v_id;
  end if;
  perform codezero_private.perf_audit(p_org,null,'external.form_saved',v_id);
  return v_id;
end $$;

create or replace function public.perf_external_form_archive(p_form uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.perf_external_forms where id=p_form;
  if v_org is null or not codezero_private.perf_is_org_admin(v_org) then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  update public.perf_external_forms set active=false where id=p_form;
end $$;

-- Evaluación externa esporádica autorizada: crea un ciclo 'adhoc' abierto para una persona.
create or replace function public.perf_external_adhoc_open(p_org uuid, p_subject uuid, p_name text, p_days int default 14)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if not codezero_private.perf_is_org_admin(p_org) then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  if p_days not between 1 and 60 or char_length(btrim(coalesce(p_name,''))) not between 2 and 120 then
    raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
  if not exists (select 1 from public.organization_memberships where organization_id=p_org and user_id=p_subject and active)
     or not codezero_private.org_module_access(p_org,p_subject,'performance_reviews') then
    raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,review_mode,external_enabled,created_by,frozen_at,
    weights)
  values (p_org,btrim(p_name),current_date,current_date+p_days,'open','adhoc',true,auth.uid(),now(),
    '{"self":0,"manager":0,"peer":0,"direct_report":0,"external":100}'::jsonb)
  returning id into v_id;
  insert into public.perf_cycle_participants(organization_id,cycle_id,subject_id,added_by)
  values (p_org,v_id,p_subject,auth.uid());
  perform codezero_private.perf_audit(p_org,v_id,'external.adhoc_opened',p_subject);
  return v_id;
end $$;

-- Emisión de invitación (individual o masiva). Devuelve el token una sola vez; la BD guarda su SHA-256.
create or replace function public.perf_external_invite_issue(
  p_cycle uuid, p_subject uuid, p_email text, p_guest_type text default 'other',
  p_valid_days int default 7, p_form uuid default null, p_batch uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_token text; v_id uuid; v_email text := lower(btrim(p_email)); v_subject text;
begin
  select * into c from public.perf_review_cycles where id=p_cycle for share;
  if not found or c.state <> 'open' or current_date not between c.starts_on and c.ends_on then
    raise exception 'FEEDBACK_CYCLE_CLOSED' using errcode='22023'; end if;
  if not codezero_private.perf_is_org_admin(c.organization_id)
     or not codezero_private.org_module_access(c.organization_id,p_subject,'performance_reviews')
     or not exists (select 1 from public.organization_memberships m where m.organization_id=c.organization_id and m.user_id=p_subject and m.active)
  then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  -- Restricciones por modalidad: solo 360° con externos habilitados o esporádicas.
  if c.review_mode in ('90','180') or (c.review_mode='360' and not c.external_enabled) then
    raise exception 'FEEDBACK_MODE_NOT_ALLOWED' using errcode='22023'; end if;
  if c.review_mode in ('360','adhoc') and not exists (select 1 from public.perf_cycle_participants p
       where p.cycle_id=c.id and p.subject_id=p_subject and p.status='active') then
    raise exception 'FEEDBACK_NOT_PARTICIPANT' using errcode='22023'; end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(v_email) > 254
     or p_guest_type not in ('client','vendor','consultant','partner','other') or p_valid_days not between 1 and 30
  then raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
  -- Un evaluador externo no puede ser miembro activo de la organización (no ocupa licencia ni ve datos internos).
  if exists (select 1 from public.organization_memberships m join auth.users u on u.id=m.user_id
             where m.organization_id=c.organization_id and m.active and lower(u.email)=v_email) then
    raise exception 'FEEDBACK_INTERNAL_EMAIL' using errcode='22023'; end if;
  if p_form is not null and not exists (select 1 from public.perf_external_forms f where f.id=p_form and f.organization_id=c.organization_id and f.active) then
    raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
  if (select count(*) from public.perf_external_invitations where cycle_id=p_cycle) >= 500 then
    raise exception 'FEEDBACK_INVITE_LIMIT' using errcode='22023'; end if;
  v_token := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into public.perf_external_invitations
    (organization_id,cycle_id,subject_id,invited_by,guest_email,guest_type,token_sha256,expires_at,form_id,batch_id,last_sent_at)
  values (c.organization_id,p_cycle,p_subject,auth.uid(),v_email,p_guest_type,
    encode(sha256(convert_to(v_token,'UTF8')),'hex'), least(now()+make_interval(days=>p_valid_days), (c.ends_on+1)::timestamptz),
    p_form,p_batch,now())
  returning id into v_id;
  select coalesce(nullif(btrim(m.display_name),''),'Persona del equipo') into v_subject
    from public.organization_memberships m where m.organization_id=c.organization_id and m.user_id=p_subject;
  perform codezero_private.perf_audit(c.organization_id,c.id,'external.invited',v_id,jsonb_build_object('type',p_guest_type));
  return jsonb_build_object('invitationId',v_id,'token',v_token,'expiresInDays',p_valid_days,'email',v_email,
    'subject',v_subject,'campaign',c.name,'organization',(select o.name from public.organizations o where o.id=c.organization_id));
end $$;

-- Compatibilidad: la firma original delega en la nueva (mismas restricciones).
create or replace function public.perf_external_invite_create(
 p_cycle uuid,p_subject uuid,p_email text,p_guest_type text default 'other',p_valid_days int default 7
) returns jsonb language sql security definer set search_path='' as $$
  select public.perf_external_invite_issue(p_cycle,p_subject,p_email,p_guest_type,p_valid_days,null,null)
$$;

-- Renovación segura: nuevo token (el anterior deja de servir) y nueva vigencia.
create or replace function public.perf_external_invite_renew(p_invitation uuid, p_valid_days int default 7)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles; v_token text;
begin
  select * into i from public.perf_external_invitations where id=p_invitation for update;
  if not found or not codezero_private.perf_is_org_admin(i.organization_id) then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
  if i.status <> 'pending' then raise exception 'FEEDBACK_INVITE_INVALID' using errcode='22023'; end if;
  if i.renewals >= 5 then raise exception 'FEEDBACK_RENEW_LIMIT' using errcode='22023'; end if;
  if p_valid_days not between 1 and 30 then raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023'; end if;
  select * into c from public.perf_review_cycles where id=i.cycle_id;
  if c.state <> 'open' or current_date > c.ends_on then raise exception 'FEEDBACK_CYCLE_CLOSED' using errcode='22023'; end if;
  v_token := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  update public.perf_external_invitations set token_sha256=encode(sha256(convert_to(v_token,'UTF8')),'hex'),
    expires_at=least(now()+make_interval(days=>p_valid_days),(c.ends_on+1)::timestamptz), renewals=renewals+1, last_sent_at=now()
  where id=i.id;
  perform codezero_private.perf_audit(i.organization_id,i.cycle_id,'external.renewed',i.id);
  return jsonb_build_object('invitationId',i.id,'token',v_token,'email',i.guest_email,'campaign',c.name,
    'subject',(select coalesce(nullif(btrim(m.display_name),''),'Persona del equipo') from public.organization_memberships m
               where m.organization_id=i.organization_id and m.user_id=i.subject_id),
    'organization',(select o.name from public.organizations o where o.id=i.organization_id));
end $$;

-- Recordatorios (service_role): rota el token para poder reenviar un enlace válido sin almacenarlo.
create or replace function public.perf_external_reminders_due()
returns setof uuid language sql stable security definer set search_path='' as $$
  select i.id from public.perf_external_invitations i
  join public.perf_review_cycles c on c.id=i.cycle_id and c.state='open'
  where i.status='pending' and i.expires_at > now() + interval '12 hours'
    and i.created_at < now() - interval '2 days'
    and coalesce(i.last_reminded_at, i.last_sent_at, i.created_at) < now() - make_interval(days => greatest(c.reminder_every_days,2))
    and i.renewals < 10
  limit 500
$$;
create or replace function public.perf_external_reminder_rotate(p_invitation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles; v_token text;
begin
  select * into i from public.perf_external_invitations where id=p_invitation and status='pending' and expires_at>now() for update;
  if not found then return null; end if;
  select * into c from public.perf_review_cycles where id=i.cycle_id and state='open';
  if not found then return null; end if;
  v_token := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  update public.perf_external_invitations set token_sha256=encode(sha256(convert_to(v_token,'UTF8')),'hex'),
    last_reminded_at=now(), renewals=least(renewals+1,10) where id=i.id;
  return jsonb_build_object('invitationId',i.id,'token',v_token,'email',i.guest_email,'campaign',c.name,'expiresAt',i.expires_at,
    'subject',(select coalesce(nullif(btrim(m.display_name),''),'Persona del equipo') from public.organization_memberships m
               where m.organization_id=i.organization_id and m.user_id=i.subject_id),
    'organization',(select o.name from public.organizations o where o.id=i.organization_id));
end $$;

-- Vista previa (anónima) con preguntas del formulario configurado. Sin datos internos.
create or replace function public.perf_external_invitation_preview(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles; v_subject text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null;end if;
 select * into i from public.perf_external_invitations
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex') and status='pending' and expires_at>now();
 if not found then return null;end if;
 select * into c from public.perf_review_cycles where id=i.cycle_id and state='open' and current_date between starts_on and ends_on;
 if not found then return null;end if;
 select coalesce(nullif(btrim(m.display_name),''),'Persona del equipo') into v_subject
  from public.organization_memberships m where m.organization_id=i.organization_id and m.user_id=i.subject_id and m.active;
 if v_subject is null then return null;end if;
 return jsonb_build_object('campaign',c.name,'subject',v_subject,'type',i.guest_type,'expiresAt',i.expires_at,
  'questions',codezero_private.perf_form_questions(i.form_id),
  'privacy','Respuestas confidenciales; informe agregado solo con 3 o más invitados');
end $$;

create or replace function public.perf_external_submit(p_token text,p_scores jsonb,p_comment text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles; q jsonb; v_keys text[];
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or jsonb_typeof(p_scores) is distinct from 'object'
   or char_length(coalesce(p_comment,''))>1000 then raise exception 'FEEDBACK_BAD_RESPONSE' using errcode='22023';end if;
 select * into i from public.perf_external_invitations where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or i.status<>'pending' or i.expires_at<=now() then raise exception 'FEEDBACK_INVITE_INVALID' using errcode='42501'; end if;
 q := codezero_private.perf_form_questions(i.form_id);
 select array_agg(x->>'key') into v_keys from jsonb_array_elements(q) x;
 if (select count(*) from jsonb_object_keys(p_scores)) <> cardinality(v_keys)
   or exists (select 1 from jsonb_each(p_scores) kv where not (kv.key = any(v_keys)) or jsonb_typeof(kv.value)<>'number' or kv.value::text !~ '^[1-5]$')
 then raise exception 'FEEDBACK_BAD_RESPONSE' using errcode='22023'; end if;
 select * into c from public.perf_review_cycles where id=i.cycle_id;
 if not found or c.state<>'open' or current_date not between c.starts_on and c.ends_on
   or not exists(select 1 from public.organization_memberships m where m.organization_id=i.organization_id and m.user_id=i.subject_id and m.active)
 then raise exception 'FEEDBACK_CYCLE_CLOSED' using errcode='42501';end if;
 insert into public.perf_external_submissions(invitation_id,organization_id,scores,optional_comment)
 values(i.id,i.organization_id,p_scores,nullif(btrim(p_comment),''));
 update public.perf_external_invitations set status='submitted',submitted_at=now() where id=i.id;
 return true;
end $$;

-- Resultados externos agregados por pregunta (3+ respuestas, ciclo cerrado). Admin, líder o la propia persona.
-- Los comentarios se devuelven separados, sin vínculo con calificaciones ni identidad, y solo con 3+ respuestas.
create or replace function public.perf_external_summary(p_cycle uuid,p_subject uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c public.perf_review_cycles; v_count int; v_scores jsonb; v_comments jsonb; v_overall numeric;
begin
 select * into c from public.perf_review_cycles where id=p_cycle;
 if not found or not codezero_private.perf_active_member(c.organization_id)
  or not (codezero_private.perf_is_org_admin(c.organization_id) or codezero_private.perf_is_leader(c.organization_id,p_subject) or p_subject=auth.uid())
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 select count(*) into v_count from public.perf_external_invitations i join public.perf_external_submissions s on s.invitation_id=i.id
  where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted';
 if c.state not in ('closed','archived') then return jsonb_build_object('visible',false,'minimum',3,'reason','cycle_open','responseCount',null); end if;
 if v_count<3 then return jsonb_build_object('visible',false,'minimum',3); end if;
 perform codezero_private.perf_audit(c.organization_id,c.id,'external.results_viewed',p_subject);
 select jsonb_object_agg(k, round(a,2)), round(avg(a),2) into v_scores, v_overall from (
   select kv.key k, avg((kv.value)::numeric) a
   from public.perf_external_invitations i join public.perf_external_submissions s on s.invitation_id=i.id, jsonb_each_text(s.scores) kv
   where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted' group by kv.key) x;
 select coalesce(jsonb_agg(s.optional_comment order by md5(s.invitation_id::text)),'[]'::jsonb) into v_comments
   from public.perf_external_invitations i join public.perf_external_submissions s on s.invitation_id=i.id
  where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted' and s.optional_comment is not null;
 return jsonb_build_object('visible',true,'responseCount',v_count,'averages',v_scores,'overall',v_overall,'comments',v_comments);
end $$;

-- =====================================================================
-- Resultado general de desempeño (interno ponderado + externo cuando corresponde)
-- =====================================================================
create or replace function public.perf_subject_overall(p_cycle uuid, p_subject uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c public.perf_review_cycles; v_internal numeric; v_ext jsonb; v_ext_avg numeric; w_ext numeric; v_overall numeric; v_comp int;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  select round(avg(g.current_level),2), count(*) into v_internal, v_comp from public.perf_skills_gap(p_cycle,p_subject) g where g.current_level is not null;
  v_ext := case when c.external_enabled or c.review_mode='adhoc' then public.perf_external_summary(p_cycle,p_subject) else null end;
  v_ext_avg := case when coalesce((v_ext->>'visible')::boolean,false) then (v_ext->>'overall')::numeric end;
  w_ext := case when c.review_mode='adhoc' then 100 else coalesce((c.weights->>'external')::numeric,0) end;
  v_overall := case
    when v_internal is null then v_ext_avg
    when v_ext_avg is null or w_ext = 0 then v_internal
    else round((v_internal*(100-w_ext) + v_ext_avg*w_ext)/100, 2) end;
  return jsonb_build_object('internal',v_internal,'competencies',v_comp,'external',v_ext_avg,'externalWeight',w_ext,'overall',v_overall,
    'released', c.review_mode not in ('360','adhoc') or c.state in ('closed','archived'));
end $$;

-- =====================================================================
-- BLOQUE 6 · Planes de desarrollo y OKR: ciclo de vida completo
-- =====================================================================
alter table public.perf_development_plans drop constraint if exists perf_development_plans_state_check;
alter table public.perf_development_plans add constraint perf_development_plans_state_check
  check (state in ('draft','pending_approval','active','at_risk','completed','cancelled','archived'));
alter table public.perf_development_plans
  add column if not exists plan_type text not null default 'development' check (plan_type in ('development','improvement','career','okr')),
  add column if not exists owner_id uuid,
  add column if not exists description text check (char_length(description) <= 2000),
  add column if not exists approved_by uuid,
  add column if not exists approved_at timestamptz,
  add column if not exists rejection_note text check (char_length(rejection_note) <= 1000),
  add column if not exists closed_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists review_id uuid,
  add column if not exists last_alert_at timestamptz;
alter table public.perf_plan_key_results
  add column if not exists due_on date,
  add column if not exists owner_id uuid,
  add column if not exists status text not null default 'on_track' check (status in ('on_track','at_risk','off_track','done'));

create table if not exists public.perf_plan_checkins (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  plan_id uuid not null,
  key_result_id uuid references public.perf_plan_key_results(id) on delete cascade,
  previous_value numeric, new_value numeric,
  status text check (status in ('on_track','at_risk','off_track','done')),
  note text check (char_length(note) <= 1000),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, plan_id) references public.perf_development_plans(organization_id,id) on delete cascade
);
create index if not exists perf_plan_checkins_plan_idx on public.perf_plan_checkins(plan_id, created_at desc);

create table if not exists public.perf_plan_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  plan_id uuid not null,
  author_id uuid not null,
  kind text not null default 'comment' check (kind in ('comment','feedback','approval','rejection')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, plan_id) references public.perf_development_plans(organization_id,id) on delete cascade
);
create index if not exists perf_plan_comments_plan_idx on public.perf_plan_comments(plan_id, created_at);

create table if not exists public.perf_plan_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  plan_id uuid not null,
  key_result_id uuid references public.perf_plan_key_results(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  url text check (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 2000),
  storage_path text check (storage_path ~ '^perf-evidence/[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,140}$'),
  content_type text check (char_length(content_type) <= 120),
  size_bytes int check (size_bytes between 1 and 10485760),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check ((url is not null) <> (storage_path is not null)),
  foreign key (organization_id, plan_id) references public.perf_development_plans(organization_id,id) on delete cascade
);

alter table public.perf_plan_checkins enable row level security;
alter table public.perf_plan_comments enable row level security;
alter table public.perf_plan_evidence enable row level security;
revoke all on public.perf_plan_checkins, public.perf_plan_comments, public.perf_plan_evidence from public, anon, authenticated;
grant select on public.perf_plan_checkins, public.perf_plan_comments, public.perf_plan_evidence to authenticated;

-- Lectura de planes: dueño, responsable, líder y owner/admin.
create or replace function codezero_private.perf_can_read_plan(p_plan uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.perf_development_plans p where p.id=p_plan
    and codezero_private.perf_active_member(p.organization_id)
    and (p.subject_id=(select auth.uid()) or p.owner_id=(select auth.uid())
         or codezero_private.perf_is_leader(p.organization_id,p.subject_id)
         or codezero_private.perf_is_org_admin(p.organization_id)))
$$;
grant execute on function codezero_private.perf_can_read_plan(uuid) to authenticated;
drop policy if exists perf_plans_read on public.perf_development_plans;
create policy perf_plans_read on public.perf_development_plans for select to authenticated using (
  subject_id = (select auth.uid()) or owner_id = (select auth.uid())
  or codezero_private.perf_is_leader(organization_id, subject_id)
  or codezero_private.perf_is_org_admin(organization_id));
do $$ declare t text; begin
  foreach t in array array['perf_plan_checkins','perf_plan_comments','perf_plan_evidence','perf_external_forms'] loop
    execute format('drop policy if exists perf_active_org_member on public.%I', t);
    execute format('create policy perf_active_org_member on public.%I as restrictive for all to authenticated
      using (codezero_private.perf_active_member(organization_id)) with check (codezero_private.perf_active_member(organization_id))', t);
  end loop;
  foreach t in array array['perf_plan_checkins','perf_plan_comments','perf_plan_evidence'] loop
    execute format('drop policy if exists perf_plan_child_read on public.%I', t);
    execute format('create policy perf_plan_child_read on public.%I for select to authenticated using (codezero_private.perf_can_read_plan(plan_id))', t);
  end loop;
end $$;

create or replace function codezero_private.perf_plan_role(p_plan uuid)
returns text language sql stable security definer set search_path='' as $$
  select case
    when p.id is null or not codezero_private.perf_active_member(p.organization_id) then null
    when codezero_private.perf_is_leader(p.organization_id,p.subject_id) or codezero_private.perf_is_org_admin(p.organization_id) then 'leader'
    when p.subject_id=(select auth.uid()) then 'subject'
    when p.owner_id=(select auth.uid()) then 'owner' end
  from (select 1) d left join public.perf_development_plans p on p.id=p_plan
$$;
revoke all on function codezero_private.perf_plan_role(uuid) from public,anon,authenticated;

-- Guardar plan / OKR. La persona crea borradores o los envía a aprobación; el líder puede activar directamente.
drop function if exists public.perf_upsert_plan(uuid,uuid,text,jsonb,uuid,date,text,text,uuid);
create or replace function public.perf_upsert_plan(
  p_org uuid, p_subject uuid, p_objective text, p_key_results jsonb,
  p_cycle uuid default null, p_due date default null, p_state text default 'draft',
  p_target_position text default null, p_id uuid default null,
  p_plan_type text default 'development', p_owner uuid default null, p_description text default null, p_review uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := auth.uid(); v_leader boolean; v_old public.perf_development_plans; v_state text := p_state;
begin
  if not codezero_private.perf_active_member(p_org) or not codezero_private.org_module_access(p_org,p_subject,'performance_reviews')
     or not exists (select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_subject and m.active)
  then raise exception 'perf: membresía inactiva' using errcode='42501'; end if;
  v_leader := codezero_private.perf_is_leader(p_org,p_subject) or codezero_private.perf_is_org_admin(p_org);
  if not (p_subject = v_uid or v_leader) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if p_plan_type not in ('development','improvement','career','okr') then raise exception 'perf: tipo de plan inválido' using errcode='22023'; end if;
  if v_state not in ('draft','pending_approval','active') then raise exception 'perf: usa las acciones del plan para cambiar su estado' using errcode='22023'; end if;
  if not v_leader and v_state = 'active' then v_state := 'pending_approval'; end if;
  if jsonb_typeof(p_key_results) <> 'array' or jsonb_array_length(p_key_results) not between 1 and 8 then
    raise exception 'perf: un objetivo requiere entre 1 y 8 resultados clave' using errcode='22023'; end if;
  if p_owner is not null and not exists (select 1 from public.organization_memberships where organization_id=p_org and user_id=p_owner and active) then
    raise exception 'perf: responsable inválido' using errcode='22023'; end if;
  if p_review is not null and not exists (select 1 from public.perf_reviews r where r.id=p_review and r.organization_id=p_org and r.subject_id=p_subject) then
    raise exception 'perf: evaluación inválida' using errcode='22023'; end if;

  if p_id is null then
    insert into public.perf_development_plans(organization_id,subject_id,cycle_id,objective,target_position_key,state,due_on,created_by,
      plan_type,owner_id,description,review_id,approved_by,approved_at)
    values (p_org,p_subject,p_cycle,btrim(p_objective),p_target_position,v_state,p_due,v_uid,
      p_plan_type,coalesce(p_owner,p_subject),nullif(btrim(p_description),''),p_review,
      case when v_state='active' then v_uid end, case when v_state='active' then now() end)
    returning id into v_id;
    perform codezero_private.perf_audit(p_org,p_cycle,'plan.created',v_id,jsonb_build_object('state',v_state,'type',p_plan_type));
  else
    select * into v_old from public.perf_development_plans where id=p_id and organization_id=p_org and subject_id=p_subject for update;
    if v_old.id is null then raise exception 'perf: plan no encontrado' using errcode='P0002'; end if;
    if v_old.state in ('completed','cancelled','archived') then raise exception 'perf: el plan está cerrado' using errcode='22023'; end if;
    -- Un plan aprobado modificado por la persona vuelve a aprobación.
    if not v_leader and v_old.state in ('active','at_risk') then v_state := 'pending_approval';
    elsif v_old.state in ('active','at_risk') and v_state='draft' then v_state := v_old.state; end if;
    update public.perf_development_plans set objective=btrim(p_objective), cycle_id=p_cycle, target_position_key=p_target_position,
      state=v_state, due_on=p_due, updated_at=now(), plan_type=p_plan_type, owner_id=coalesce(p_owner,owner_id,p_subject),
      description=nullif(btrim(p_description),''), review_id=coalesce(p_review,review_id),
      approved_by=case when v_state='active' and v_old.state<>'active' then v_uid when v_state='pending_approval' then null else approved_by end,
      approved_at=case when v_state='active' and v_old.state<>'active' then now() when v_state='pending_approval' then null else approved_at end
    where id=p_id returning id into v_id;
    delete from public.perf_plan_key_results where plan_id=v_id
      and id not in (select (x->>'id')::uuid from jsonb_array_elements(p_key_results) x where x ? 'id');
    perform codezero_private.perf_audit(p_org,p_cycle,'plan.updated',v_id,jsonb_build_object('state',v_state));
  end if;

  insert into public.perf_plan_key_results(id,organization_id,plan_id,competency_key,description,start_value,target_value,current_value,unit,position,due_on,owner_id)
  select coalesce((x->>'id')::uuid, gen_random_uuid()), p_org, v_id, nullif(x->>'competency_key',''),
         btrim(x->>'description'), coalesce((x->>'start_value')::numeric,0), (x->>'target_value')::numeric,
         coalesce((x->>'current_value')::numeric,(x->>'start_value')::numeric,0), coalesce(nullif(x->>'unit',''),'%'), (o-1)::smallint,
         nullif(x->>'due_on','')::date,
         (select m.user_id from public.organization_memberships m where m.organization_id=p_org and m.active and m.user_id=nullif(x->>'owner_id','')::uuid)
  from jsonb_array_elements(p_key_results) with ordinality t(x,o)
  on conflict (id) do update set competency_key=excluded.competency_key, description=excluded.description,
    start_value=excluded.start_value, target_value=excluded.target_value, current_value=excluded.current_value,
    unit=excluded.unit, position=excluded.position, due_on=excluded.due_on, owner_id=excluded.owner_id, updated_at=now()
  where public.perf_plan_key_results.plan_id = excluded.plan_id;
  if v_state='pending_approval' then
    perform public.notify_in_app(m.reports_to,'perf-plan-approval:'||v_id||':'||extract(epoch from now())::bigint,'review',
      'Un objetivo de tu equipo espera aprobación','/desempeno/planes/'||p_subject)
    from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_subject and m.reports_to is not null;
  end if;
  return v_id;
end $$;

-- Actualización periódica de avance (check-in) con historial.
create or replace function public.perf_plan_checkin(p_kr uuid, p_value numeric, p_status text default null, p_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare k public.perf_plan_key_results; p public.perf_development_plans; v_role text;
begin
  select * into k from public.perf_plan_key_results where id=p_kr for update;
  if k.id is null then raise exception 'perf: resultado clave no encontrado' using errcode='P0002'; end if;
  select * into p from public.perf_development_plans where id=k.plan_id;
  v_role := codezero_private.perf_plan_role(p.id);
  if v_role is null and k.owner_id is distinct from auth.uid() then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if p.state not in ('active','at_risk') then raise exception 'perf: solo se registran avances en planes activos' using errcode='22023'; end if;
  if p_value is null or p_status is not null and p_status not in ('on_track','at_risk','off_track','done') or char_length(coalesce(p_note,''))>1000 then
    raise exception 'perf: avance inválido' using errcode='22023'; end if;
  insert into public.perf_plan_checkins(organization_id,plan_id,key_result_id,previous_value,new_value,status,note,created_by)
  values (p.organization_id,p.id,k.id,k.current_value,p_value,p_status,nullif(btrim(p_note),''),auth.uid());
  update public.perf_plan_key_results set current_value=p_value,
    status=coalesce(p_status, case when (k.target_value>=k.start_value and p_value>=k.target_value) or (k.target_value<k.start_value and p_value<=k.target_value) then 'done' else status end),
    updated_at=now() where id=k.id;
  update public.perf_development_plans set updated_at=now(),
    state = case when exists (select 1 from public.perf_plan_key_results x where x.plan_id=p.id and x.status in ('at_risk','off_track')) then 'at_risk' else 'active' end
  where id=p.id;
end $$;

create or replace function public.perf_plan_comment(p_plan uuid, p_body text, p_kind text default 'comment')
returns uuid language plpgsql security definer set search_path='' as $$
declare v_role text := codezero_private.perf_plan_role(p_plan); p public.perf_development_plans; v_id uuid;
begin
  if v_role is null then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if p_kind not in ('comment','feedback') or (p_kind='feedback' and v_role<>'leader') then raise exception 'perf: tipo inválido' using errcode='22023'; end if;
  select * into p from public.perf_development_plans where id=p_plan;
  insert into public.perf_plan_comments(organization_id,plan_id,author_id,kind,body) values (p.organization_id,p_plan,auth.uid(),p_kind,btrim(p_body))
  returning id into v_id;
  perform public.notify_in_app(case when auth.uid()=p.subject_id then m.reports_to else p.subject_id end,
    'perf-plan-comment:'||v_id,'review','Nuevo comentario en un objetivo','/desempeno/planes/'||p.subject_id)
  from public.organization_memberships m where m.organization_id=p.organization_id and m.user_id=p.subject_id
    and (auth.uid()<>p.subject_id or m.reports_to is not null);
  return v_id;
end $$;

create or replace function public.perf_plan_add_evidence(p_plan uuid, p_title text, p_url text, p_kr uuid default null,
  p_storage_path text default null, p_content_type text default null, p_size int default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_role text := codezero_private.perf_plan_role(p_plan); p public.perf_development_plans; v_id uuid;
begin
  if v_role is null then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  select * into p from public.perf_development_plans where id=p_plan;
  if p.state in ('cancelled','archived') then raise exception 'perf: el plan está cerrado' using errcode='22023'; end if;
  if p_kr is not null and not exists (select 1 from public.perf_plan_key_results where id=p_kr and plan_id=p_plan) then
    raise exception 'perf: resultado clave inválido' using errcode='22023'; end if;
  if p_storage_path is not null and p_storage_path not like 'perf-evidence/'||p.organization_id||'/'||p_plan||'/%' then
    raise exception 'perf: archivo inválido' using errcode='22023'; end if;
  insert into public.perf_plan_evidence(organization_id,plan_id,key_result_id,title,url,storage_path,content_type,size_bytes,created_by)
  values (p.organization_id,p_plan,p_kr,btrim(p_title),nullif(btrim(p_url),''),p_storage_path,p_content_type,p_size,auth.uid()) returning id into v_id;
  perform codezero_private.perf_audit(p.organization_id,p.cycle_id,'plan.evidence_added',p_plan);
  return v_id;
end $$;

-- Transiciones: submit (persona), approve/reject (líder), complete/cancel/reopen (líder o persona según caso), archive.
create or replace function public.perf_plan_transition(p_plan uuid, p_action text, p_note text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_role text := codezero_private.perf_plan_role(p_plan); p public.perf_development_plans; v_new text;
begin
  if v_role is null then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  select * into p from public.perf_development_plans where id=p_plan for update;
  v_new := case
    when p_action='submit' and p.state='draft' then 'pending_approval'
    when p_action='approve' and v_role='leader' and p.state in ('pending_approval','draft') then 'active'
    when p_action='reject' and v_role='leader' and p.state='pending_approval' then 'draft'
    when p_action='complete' and v_role='leader' and p.state in ('active','at_risk') then 'completed'
    when p_action='cancel' and (v_role='leader' or p.state in ('draft','pending_approval')) and p.state not in ('completed','cancelled','archived') then 'cancelled'
    when p_action='reopen' and v_role='leader' and p.state in ('completed','cancelled') then 'active'
    when p_action='archive' and v_role='leader' and p.state in ('completed','cancelled') then 'archived'
    end;
  if v_new is null then raise exception 'perf: acción no permitida en el estado actual' using errcode='22023'; end if;
  if p_action='reject' and char_length(btrim(coalesce(p_note,''))) < 3 then raise exception 'perf: explica el motivo' using errcode='22023'; end if;
  update public.perf_development_plans set state=v_new, updated_at=now(),
    approved_by=case when v_new='active' and p_action='approve' then auth.uid() else approved_by end,
    approved_at=case when v_new='active' and p_action='approve' then now() else approved_at end,
    rejection_note=case when p_action='reject' then btrim(p_note) else rejection_note end,
    closed_at=case when v_new in ('completed','cancelled') then now() when v_new='active' then null else closed_at end,
    archived_at=case when v_new='archived' then now() else archived_at end
  where id=p_plan;
  if p_note is not null and char_length(btrim(p_note)) > 0 then
    insert into public.perf_plan_comments(organization_id,plan_id,author_id,kind,body)
    values (p.organization_id,p_plan,auth.uid(),case p_action when 'approve' then 'approval' when 'reject' then 'rejection' else 'comment' end,btrim(p_note));
  end if;
  perform codezero_private.perf_audit(p.organization_id,p.cycle_id,'plan.'||p_action,p_plan);
  if p_action in ('approve','reject','complete') then
    perform public.notify_in_app(p.subject_id,'perf-plan-'||p_action||':'||p_plan||':'||extract(epoch from now())::bigint,'review',
      case p_action when 'approve' then 'Tu objetivo fue aprobado' when 'reject' then 'Tu objetivo necesita cambios' else 'Tu objetivo se marcó como cumplido' end,
      '/desempeno/planes/'||p.subject_id);
  end if;
  return v_new;
end $$;

-- Seguimiento grupal (líder: su equipo; admin: toda la organización).
create or replace function public.perf_plans_overview(p_org uuid)
returns table(plan_id uuid, subject_id uuid, display_name text, objective text, plan_type text, state text, due_on date,
  progress numeric, overdue boolean, krs int, last_checkin timestamptz)
language sql stable security definer set search_path='' as $$
  select p.id, p.subject_id, m.display_name, p.objective, p.plan_type, p.state, p.due_on,
    round(coalesce(avg(least(1,greatest(0,case when k.target_value=k.start_value then case when k.current_value>=k.target_value then 1 else 0 end
      else (k.current_value-k.start_value)/(k.target_value-k.start_value) end))),0)*100,0),
    p.due_on is not null and p.due_on < current_date and p.state in ('active','at_risk','pending_approval','draft'),
    count(k.id)::int,
    (select max(c.created_at) from public.perf_plan_checkins c where c.plan_id=p.id)
  from public.perf_development_plans p
  join public.organization_memberships m on m.organization_id=p.organization_id and m.user_id=p.subject_id
  left join public.perf_plan_key_results k on k.plan_id=p.id
  where p.organization_id=p_org and p.state <> 'archived' and codezero_private.perf_active_member(p_org)
    and (codezero_private.perf_is_org_admin(p_org) or codezero_private.perf_is_leader(p_org,p.subject_id))
  group by p.id, m.display_name
  order by p.due_on nulls last
$$;

-- Alertas de vencimiento (service_role, cron diario): 7 días antes y vencidos.
create or replace function public.perf_plan_alerts_run()
returns int language plpgsql security definer set search_path='' as $$
declare n int := 0; r record;
begin
  for r in select p.id, p.subject_id, p.owner_id, p.organization_id, p.due_on, m.reports_to
    from public.perf_development_plans p join public.organization_memberships m on m.organization_id=p.organization_id and m.user_id=p.subject_id and m.active
    where p.state in ('active','at_risk') and p.due_on is not null and p.due_on <= current_date + 7
      and (p.last_alert_at is null or p.last_alert_at < now() - interval '6 days')
  loop
    perform public.notify_in_app(r.subject_id,'perf-plan-due:'||r.id||':'||current_date,'review',
      case when r.due_on < current_date then 'Un objetivo de tu plan está vencido' else 'Un objetivo de tu plan vence pronto' end,'/desempeno/planes/'||r.subject_id);
    if r.reports_to is not null then
      perform public.notify_in_app(r.reports_to,'perf-plan-due-l:'||r.id||':'||current_date,'review',
        'Un objetivo de tu equipo requiere seguimiento','/desempeno/planes/'||r.subject_id);
    end if;
    update public.perf_development_plans set last_alert_at=now() where id=r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- =====================================================================
-- BLOQUE 8 · Skills Gap ↔ Academia
-- =====================================================================
create table if not exists public.perf_learning_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  subject_id uuid not null,
  cycle_id uuid not null,
  competency_key text not null check (competency_key ~ '^[a-z_]{2,40}$'),
  activity_key text not null,
  activity_title text not null,
  baseline_level numeric(3,2),
  required_level numeric(3,1),
  plan_id uuid,
  key_result_id uuid references public.perf_plan_key_results(id) on delete set null,
  assigned_by uuid not null,
  assigned_at timestamptz not null default now(),
  unique (organization_id, subject_id, activity_key, cycle_id),
  foreign key (organization_id, cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
  foreign key (organization_id, subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
  foreign key (organization_id, plan_id) references public.perf_development_plans(organization_id,id) on delete set null (plan_id)
);
alter table public.perf_learning_links enable row level security;
revoke all on public.perf_learning_links from public, anon, authenticated;
grant select on public.perf_learning_links to authenticated;
drop policy if exists perf_learning_links_read on public.perf_learning_links;
create policy perf_learning_links_read on public.perf_learning_links for select to authenticated using (
  subject_id=(select auth.uid()) or codezero_private.perf_is_leader(organization_id,subject_id) or codezero_private.perf_is_org_admin(organization_id));
drop policy if exists perf_active_org_member on public.perf_learning_links;
create policy perf_active_org_member on public.perf_learning_links as restrictive for all to authenticated
  using (codezero_private.perf_active_member(organization_id)) with check (codezero_private.perf_active_member(organization_id));

-- Clasificación de brechas: crítica (peso alto y brecha ≥ 1, o brecha ≥ 2), relevante (brecha > 0), cubierta.
create or replace function public.perf_gap_recommendations(p_cycle uuid, p_subject uuid)
returns table(competency_key text, weight text, required_level numeric, current_level numeric, gap numeric, criticality text,
  activity_id bigint, activity_key text, activity_title text, activity_kind text, already_assigned boolean, completed boolean)
language plpgsql volatile security definer set search_path='' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.perf_review_cycles where id=p_cycle;
  return query
  with g as (select * from public.perf_skills_gap(p_cycle,p_subject) x where x.gap is not null and x.gap > 0),
  cls as (select g.*, case when (g.weight='high' and g.gap>=1) or g.gap>=2 then 'critical' else 'relevant' end crit from g)
  select cls.competency_key, cls.weight, cls.required_level, cls.current_level, cls.gap, cls.crit,
    a.id, 'route_unit:'||a.id, a.title, a.kind,
    la.activity_key is not null, coalesce(le.completed,false)
  from cls
  left join lateral (select c.* from public.learning_activity_catalog c where c.active and cls.competency_key = any(c.competencies)
                     order by cardinality(c.competencies), c.id limit 3) a on true
  left join public.learning_assignments la on la.organization_id=v_org and la.user_id=p_subject and la.activity_key='route_unit:'||a.id
  left join public.learning_evidence le on le.organization_id=v_org and le.user_id=p_subject and le.activity_key='route_unit:'||a.id
  order by case cls.crit when 'critical' then 0 else 1 end, cls.gap desc, a.id;
end $$;

-- Asignar formación desde Performance (líder/admin). Registra línea base para medir impacto.
create or replace function public.perf_assign_learning(p_cycle uuid, p_subject uuid, p_activity bigint, p_competency text,
  p_due date, p_plan uuid default null, p_kr uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; a public.learning_activity_catalog; g record; v_id uuid;
begin
  select * into c from public.perf_review_cycles where id=p_cycle;
  if c.id is null or not (codezero_private.perf_is_leader(c.organization_id,p_subject) or codezero_private.perf_is_org_admin(c.organization_id)) then
    raise exception 'perf: solo el líder o RR. HH. asigna formación' using errcode='42501'; end if;
  select * into a from public.learning_activity_catalog where id=p_activity and active and p_competency = any(competencies);
  if a.id is null then raise exception 'perf: la actividad no desarrolla esa competencia' using errcode='22023'; end if;
  if p_due is null or p_due <= current_date then raise exception 'perf: fecha límite inválida' using errcode='22023'; end if;
  if p_plan is not null and not exists (select 1 from public.perf_development_plans where id=p_plan and subject_id=p_subject and organization_id=c.organization_id) then
    raise exception 'perf: plan inválido' using errcode='22023'; end if;
  select * into g from public.perf_skills_gap(p_cycle,p_subject) x where x.competency_key=p_competency;
  insert into public.learning_assignments(organization_id,user_id,activity_key,activity_type,activity_id,title,competency,due_at,assigned_by)
  values (c.organization_id,p_subject,'route_unit:'||a.id,'route_unit',a.id,a.title,p_competency,(p_due + time '23:59:59')::timestamptz,auth.uid())
  on conflict (organization_id,user_id,activity_key) do update set due_at=excluded.due_at, assigned_by=excluded.assigned_by;
  insert into public.perf_learning_links(organization_id,subject_id,cycle_id,competency_key,activity_key,activity_title,baseline_level,required_level,plan_id,key_result_id,assigned_by)
  values (c.organization_id,p_subject,p_cycle,p_competency,'route_unit:'||a.id,a.title,g.current_level,g.required_level,p_plan,p_kr,auth.uid())
  on conflict (organization_id,subject_id,activity_key,cycle_id) do update set plan_id=coalesce(excluded.plan_id,public.perf_learning_links.plan_id),
    key_result_id=coalesce(excluded.key_result_id,public.perf_learning_links.key_result_id)
  returning id into v_id;
  perform codezero_private.perf_audit(c.organization_id,c.id,'learning.assigned',p_subject,jsonb_build_object('activity',a.id,'competency',p_competency));
  perform public.notify_in_app(p_subject,'perf-learning:'||v_id,'assignment','Tienes formación asignada desde tu evaluación de desempeño','/aprender');
  return v_id;
end $$;

-- Impacto: compara el nivel de la competencia en el primer ciclo cerrado posterior a la asignación.
create or replace function public.perf_learning_impact(p_org uuid, p_subject uuid default null)
returns table(link_id uuid, subject_id uuid, display_name text, competency_key text, activity_title text, assigned_at timestamptz,
  completed boolean, score int, baseline_level numeric, after_level numeric, after_cycle text, delta numeric)
language plpgsql volatile security definer set search_path='' as $$
begin
  if not codezero_private.perf_active_member(p_org) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  return query
  select l.id, l.subject_id, m.display_name, l.competency_key, l.activity_title, l.assigned_at,
    coalesce(le.completed,false), le.score, l.baseline_level, nx.lvl, nx.cname, round(nx.lvl - l.baseline_level,2)
  from public.perf_learning_links l
  join public.organization_memberships m on m.organization_id=l.organization_id and m.user_id=l.subject_id
  left join public.learning_evidence le on le.organization_id=l.organization_id and le.user_id=l.subject_id and le.activity_key=l.activity_key
  left join lateral (
    select c2.name cname, (select g.current_level from codezero_private.perf_gap_core(c2.id,l.subject_id) g where g.competency_key=l.competency_key) lvl
    from public.perf_review_cycles c2 join public.perf_reviews r on r.cycle_id=c2.id and r.subject_id=l.subject_id and r.state='submitted'
    where c2.organization_id=l.organization_id and c2.state in ('closed','archived') and c2.starts_on > l.assigned_at::date
    order by c2.starts_on limit 1) nx on true
  where l.organization_id=p_org and (p_subject is null or l.subject_id=p_subject)
    and (l.subject_id=auth.uid() or codezero_private.perf_is_leader(p_org,l.subject_id) or codezero_private.perf_is_org_admin(p_org))
  order by l.assigned_at desc;
end $$;

-- =====================================================================
-- BLOQUE 7 · Histórico y analítica (datos reales, con umbrales de privacidad)
-- =====================================================================
-- Evolución individual por competencia en todos los ciclos visibles.
create or replace function public.perf_subject_history(p_org uuid, p_subject uuid)
returns table(cycle_id uuid, cycle_name text, review_mode text, starts_on date, competency_key text, current_level numeric, required_level numeric, gap numeric)
language plpgsql volatile security definer set search_path='' as $$
begin
  if not codezero_private.perf_active_member(p_org)
     or not (p_subject=auth.uid() or codezero_private.perf_is_leader(p_org,p_subject) or codezero_private.perf_is_org_admin(p_org)) then
    raise exception 'perf: sin acceso' using errcode='42501'; end if;
  return query
  select c.id, c.name, c.review_mode, c.starts_on, g.competency_key, g.current_level, g.required_level, g.gap
  from public.perf_review_cycles c
  cross join lateral codezero_private.perf_gap_core(c.id, p_subject) g
  where c.organization_id=p_org and c.state in ('open','closed','archived')
    and exists (select 1 from public.perf_reviews r where r.cycle_id=c.id and r.subject_id=p_subject and r.state='submitted')
  order by c.starts_on, g.competency_key;
end $$;

-- Analítica organizacional / de equipo: promedio por ciclo × grupo × competencia con 5+ evaluados.
-- p_scope_leader=true limita a la estructura que la persona lidera (dashboard de líderes).
create or replace function public.perf_org_analytics(p_org uuid, p_group text default 'organization', p_from date default null, p_to date default null,
  p_mode text default null, p_scope_leader boolean default false)
returns table(cycle_id uuid, cycle_name text, starts_on date, group_key text, group_label text, competency_key text,
  evaluated int, avg_level numeric, avg_gap numeric, below_required int, low int, mid int, high int)
language plpgsql volatile security definer set search_path='' as $$
declare v_admin boolean := codezero_private.perf_is_org_admin(p_org);
begin
  if not codezero_private.perf_active_member(p_org) or (not v_admin and not p_scope_leader) then
    raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if p_group not in ('organization','department','team','position') then raise exception 'perf: agrupación inválida' using errcode='22023'; end if;
  perform codezero_private.perf_audit(p_org,null,'analytics.viewed',null,jsonb_build_object('group',p_group,'leader',p_scope_leader));
  return query
  with cyc as (
    select c.* from public.perf_review_cycles c where c.organization_id=p_org and c.state in ('closed','archived')
      and (p_from is null or c.starts_on >= p_from) and (p_to is null or c.starts_on <= p_to)
      and (p_mode is null or c.review_mode=p_mode)),
  subj as (
    select distinct c.id cid, r.subject_id sid,
      case p_group when 'organization' then 'all'
        when 'department' then coalesce((select p.department_id::text from public.perf_cycle_participants p where p.cycle_id=c.id and p.subject_id=r.subject_id),
                                        (select e.department_id::text from public.tt_employees e where e.organization_id=p_org and e.user_id=r.subject_id limit 1),'none')
        when 'position' then coalesce(r.position_key,'none')
        else coalesce((select t.team_id::text from public.organization_team_members t where t.organization_id=p_org and t.user_id=r.subject_id order by t.team_id limit 1),'none') end gk
    from cyc c join public.perf_reviews r on r.cycle_id=c.id and r.state='submitted'
    where v_admin or (p_scope_leader and codezero_private.perf_is_leader(p_org, r.subject_id))),
  per as (
    select s.cid, s.gk, g.competency_key k, g.current_level lvl, g.gap, g.required_level req
    from subj s cross join lateral codezero_private.perf_gap_core(s.cid, s.sid) g where g.current_level is not null)
  select c.id, c.name, c.starts_on, per.gk,
    case p_group when 'organization' then 'Organización'
      when 'department' then coalesce((select d.name from public.tt_departments d where d.id::text=per.gk),'Sin departamento')
      when 'team' then coalesce((select t.name from public.organization_teams t where t.id::text=per.gk),'Sin equipo')
      else per.gk end,
    per.k, count(*)::int, round(avg(per.lvl),2), round(avg(per.gap),2),
    count(*) filter (where per.lvl < per.req)::int,
    count(*) filter (where per.lvl < 2.5)::int, count(*) filter (where per.lvl >= 2.5 and per.lvl < 3.75)::int, count(*) filter (where per.lvl >= 3.75)::int
  from per join cyc c on c.id=per.cid
  group by c.id, c.name, c.starts_on, per.gk, per.k
  having count(*) >= 5
  order by c.starts_on, 4, per.k;
end $$;

-- Participación por ciclo (agregada, sin identificar evaluadores).
create or replace function public.perf_participation(p_org uuid)
returns table(cycle_id uuid, cycle_name text, review_mode text, state text, starts_on date, participants int, assigned int, submitted int, external_submitted int)
language sql stable security definer set search_path='' as $$
  select c.id, c.name, c.review_mode, c.state, c.starts_on,
    (select count(*) from public.perf_cycle_participants p where p.cycle_id=c.id and p.status='active')::int,
    (select count(*) from public.perf_cycle_assignments a where a.cycle_id=c.id and a.status='active')::int,
    (select count(*) from public.perf_reviews r where r.cycle_id=c.id and r.state='submitted')::int,
    (select count(*) from public.perf_external_invitations i where i.cycle_id=c.id and i.status='submitted')::int
  from public.perf_review_cycles c
  where c.organization_id=p_org and c.state <> 'draft' and codezero_private.perf_is_org_admin(p_org)
  order by c.starts_on desc
$$;

create or replace function public.perf_log_export(p_cycle uuid, p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.perf_review_cycles where id=p_cycle;
  if v_org is null or not codezero_private.perf_active_member(v_org) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  perform codezero_private.perf_audit(v_org,p_cycle,'export.downloaded',null,jsonb_build_object('kind',left(p_kind,60)));
end $$;
create or replace function public.perf_log_org_export(p_org uuid, p_kind text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.perf_active_member(p_org) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  perform codezero_private.perf_audit(p_org,null,'export.downloaded',null,jsonb_build_object('kind',left(p_kind,60)));
end $$;

-- =====================================================================
-- BLOQUE 9 · Preparación de carrera (Prisma) con revisión humana
-- =====================================================================
create table if not exists public.perf_career_recommendations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  subject_id uuid not null,
  target_position_key text not null check (target_position_key ~ '^[a-z0-9_-]{2,90}$'),
  source_cycle_id uuid,
  readiness numeric(5,2) not null check (readiness between 0 and 100),
  band text not null check (band in ('ready','ready_soon','developing','not_ready')),
  factors jsonb not null,
  path jsonb not null,
  status text not null default 'proposed' check (status in ('proposed','accepted','rejected','superseded')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 1000),
  plan_id uuid,
  foreign key (organization_id, subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index if not exists perf_career_rec_subject_idx on public.perf_career_recommendations(organization_id, subject_id, created_at desc);
alter table public.perf_career_recommendations enable row level security;
revoke all on public.perf_career_recommendations from public, anon, authenticated;
grant select on public.perf_career_recommendations to authenticated;
drop policy if exists perf_career_rec_read on public.perf_career_recommendations;
create policy perf_career_rec_read on public.perf_career_recommendations for select to authenticated using (
  subject_id=(select auth.uid()) or codezero_private.perf_is_leader(organization_id,subject_id) or codezero_private.perf_is_org_admin(organization_id));
drop policy if exists perf_active_org_member on public.perf_career_recommendations;
create policy perf_active_org_member on public.perf_career_recommendations as restrictive for all to authenticated
  using (codezero_private.perf_active_member(organization_id)) with check (codezero_private.perf_active_member(organization_id));

-- Análisis de preparación para un puesto: compara el último nivel evaluado (ciclo cerrado) por competencia
-- contra el perfil vigente del puesto objetivo. Explica cada factor y construye un árbol de decisión simple.
-- Solo lectura: no cambia puestos ni decide nada; la recomendación se guarda como «propuesta» para revisión humana.
create or replace function public.perf_career_readiness(p_org uuid, p_subject uuid, p_target text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare v_cycle uuid; v_cycle_name text; f jsonb; v_cov numeric; v_ready numeric; v_crit int; v_missing int; v_band text; v_path jsonb; v_trend numeric;
begin
  if not codezero_private.perf_active_member(p_org)
     or not (p_subject=auth.uid() or codezero_private.perf_is_leader(p_org,p_subject) or codezero_private.perf_is_org_admin(p_org)) then
    raise exception 'perf: sin acceso' using errcode='42501'; end if;
  if not exists (select 1 from public.learning_job_profiles where position_key=p_target) then
    raise exception 'perf: el puesto objetivo no tiene perfil de competencias' using errcode='22023'; end if;
  select c.id, c.name into v_cycle, v_cycle_name from public.perf_review_cycles c
   where c.organization_id=p_org and c.state in ('closed','archived')
     and exists (select 1 from public.perf_reviews r where r.cycle_id=c.id and r.subject_id=p_subject and r.state='submitted')
   order by c.starts_on desc limit 1;
  if v_cycle is null then
    return jsonb_build_object('available',false,'reason','Sin evaluaciones cerradas: no hay evidencia suficiente para analizar la preparación.');
  end if;
  with tgt as (
    select w.key k, coalesce(w.value #>> '{}','medium') wt, public.perf_required_level(coalesce((jp.expected->>w.key)::int,2)) req
    from (select * from public.learning_job_profiles where position_key=p_target order by version desc limit 1) jp, jsonb_each(jp.weights) w),
  cur as (select g.competency_key k, g.current_level lvl from codezero_private.perf_gap_core(v_cycle,p_subject) g),
  prev as (
    select g.competency_key k, g.current_level lvl from public.perf_review_cycles c2
    cross join lateral codezero_private.perf_gap_core(c2.id,p_subject) g
    where c2.id = (select c3.id from public.perf_review_cycles c3 where c3.organization_id=p_org and c3.state in ('closed','archived')
                   and c3.id<>v_cycle and exists (select 1 from public.perf_reviews r where r.cycle_id=c3.id and r.subject_id=p_subject and r.state='submitted')
                   order by c3.starts_on desc limit 1)),
  fac as (
    select t.k, t.wt, t.req, cur.lvl, prev.lvl prev_lvl,
      case t.wt when 'high' then 3 when 'medium' then 2 else 1 end wn,
      case when cur.lvl is null then null else least(1, cur.lvl / t.req) end cov
    from tgt t left join cur on cur.k=t.k left join prev on prev.k=t.k)
  select jsonb_agg(jsonb_build_object('competency',k,'weight',wt,'required',req,'current',lvl,'previous',prev_lvl,
           'gap', case when lvl is null then null else round(req-lvl,2) end,
           'contribution', case when cov is null then 0 else round(cov*wn,2) end, 'weightUnits', wn) order by wn desc, k),
         round(100*sum(coalesce(cov,0)*wn)/nullif(sum(wn),0),1),
         count(*) filter (where wt='high' and (lvl is null or req-lvl >= 1)),
         count(*) filter (where lvl is null),
         round(avg(lvl - prev_lvl) filter (where lvl is not null and prev_lvl is not null),2)
    into f, v_ready, v_crit, v_missing, v_trend
  from fac;
  -- Árbol de decisión explicable
  v_band := case
    when v_missing > 0 and v_ready < 60 then 'not_ready'
    when v_crit = 0 and v_ready >= 90 then 'ready'
    when v_crit <= 1 and v_ready >= 75 then 'ready_soon'
    when v_ready >= 50 then 'developing'
    else 'not_ready' end;
  v_path := jsonb_build_array(
    jsonb_build_object('question','¿Hay competencias del puesto sin evidencia evaluada?','answer', v_missing > 0, 'value', v_missing),
    jsonb_build_object('question','¿Cuántas competencias críticas tienen brecha de 1 nivel o más?','answer', v_crit > 0, 'value', v_crit),
    jsonb_build_object('question','Cobertura ponderada del perfil','value', v_ready),
    jsonb_build_object('question','Tendencia frente al ciclo anterior','value', v_trend),
    jsonb_build_object('result', v_band));
  return jsonb_build_object('available',true,'cycleId',v_cycle,'cycleName',v_cycle_name,'target',p_target,'readiness',coalesce(v_ready,0),
    'band',v_band,'criticalGaps',v_crit,'missingEvidence',v_missing,'trend',v_trend,'factors',coalesce(f,'[]'::jsonb),'path',v_path,
    'disclaimer','Análisis de apoyo basado solo en evaluaciones de desempeño. No es una decisión laboral: requiere revisión humana.');
end $$;

create or replace function public.perf_career_propose(p_org uuid, p_subject uuid, p_target text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r jsonb; v_id uuid;
begin
  r := public.perf_career_readiness(p_org,p_subject,p_target);
  if not coalesce((r->>'available')::boolean,false) then raise exception 'perf: sin evidencia suficiente' using errcode='22023'; end if;
  update public.perf_career_recommendations set status='superseded'
   where organization_id=p_org and subject_id=p_subject and target_position_key=p_target and status='proposed';
  insert into public.perf_career_recommendations(organization_id,subject_id,target_position_key,source_cycle_id,readiness,band,factors,path,created_by)
  values (p_org,p_subject,p_target,(r->>'cycleId')::uuid,(r->>'readiness')::numeric,r->>'band',r->'factors',r->'path',auth.uid())
  returning id into v_id;
  perform codezero_private.perf_audit(p_org,null,'career.proposed',p_subject,jsonb_build_object('target',p_target,'band',r->>'band'));
  return v_id;
end $$;

-- Revisión humana obligatoria: solo líder u owner/admin aceptan o rechazan; aceptar puede crear un plan de carrera (borrador).
create or replace function public.perf_career_review(p_rec uuid, p_decision text, p_note text, p_create_plan boolean default false, p_target_label text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.perf_career_recommendations; v_plan uuid; v_krs jsonb;
begin
  select * into r from public.perf_career_recommendations where id=p_rec for update;
  if r.id is null or not (codezero_private.perf_is_leader(r.organization_id,r.subject_id) or codezero_private.perf_is_org_admin(r.organization_id)) then
    raise exception 'perf: la revisión corresponde al líder o RR. HH.' using errcode='42501'; end if;
  if r.subject_id = auth.uid() then raise exception 'perf: nadie revisa su propia recomendación' using errcode='42501'; end if;
  if r.status <> 'proposed' then raise exception 'perf: la recomendación ya fue revisada' using errcode='22023'; end if;
  if p_decision not in ('accepted','rejected') or char_length(btrim(coalesce(p_note,''))) < 3 then
    raise exception 'perf: registra la decisión y su justificación' using errcode='22023'; end if;
  if p_decision='accepted' and p_create_plan then
    select coalesce(jsonb_agg(jsonb_build_object('competency_key',x->>'competency','description','Alcanzar nivel '||(x->>'required')||' en '||case x->>'competency'
               when 'communication' then 'Comunicación' when 'collaboration' then 'Colaboración' when 'data' then 'Análisis de datos'
               when 'deescalation' then 'Desescalamiento' when 'diagnosis' then 'Diagnóstico' when 'documentation' then 'Documentación'
               when 'negotiation' then 'Negociación' when 'planning' then 'Planeación' when 'prioritization' then 'Priorización'
               when 'technical' then 'Dominio técnico' else replace(x->>'competency','_',' ') end,
             'start_value',coalesce((x->>'current')::numeric,1),'target_value',(x->>'required')::numeric,'unit','nivel')) filter (where coalesce((x->>'gap')::numeric,1) > 0), '[]'::jsonb)
      into v_krs from jsonb_array_elements(r.factors) x;
    if jsonb_array_length(v_krs) > 8 then v_krs := (select jsonb_agg(e) from (select e from jsonb_array_elements(v_krs) e limit 8) s); end if;
    if jsonb_array_length(v_krs) > 0 then
      v_plan := public.perf_upsert_plan(r.organization_id,r.subject_id,'Preparación para '||coalesce(nullif(left(btrim(p_target_label),90),''),replace(r.target_position_key,'_',' ')),v_krs,
        r.source_cycle_id,null,'draft',r.target_position_key,null,'career',null,'Plan generado a partir de una recomendación revisada por '||'líder/RR. HH.',null);
    end if;
  end if;
  update public.perf_career_recommendations set status=p_decision, reviewed_by=auth.uid(), reviewed_at=now(), review_note=btrim(p_note), plan_id=v_plan where id=r.id;
  perform codezero_private.perf_audit(r.organization_id,null,'career.'||p_decision,r.subject_id,jsonb_build_object('target',r.target_position_key));
  return v_plan;
end $$;

-- Necesidades por equipo: competencias con brecha promedio en el último ciclo cerrado (5+ evaluados).
create or replace function public.perf_team_needs(p_org uuid)
returns table(competency_key text, evaluated int, avg_gap numeric, critical_count int, activities jsonb)
language plpgsql volatile security definer set search_path='' as $$
declare v_cycle uuid; v_admin boolean := codezero_private.perf_is_org_admin(p_org);
begin
  if not codezero_private.perf_active_member(p_org) then raise exception 'perf: sin acceso' using errcode='42501'; end if;
  select c.id into v_cycle from public.perf_review_cycles c where c.organization_id=p_org and c.state in ('closed','archived') order by c.ends_on desc limit 1;
  if v_cycle is null then return; end if;
  return query
  with subj as (select distinct r.subject_id sid from public.perf_reviews r where r.cycle_id=v_cycle and r.state='submitted'
                 and (v_admin or codezero_private.perf_is_leader(p_org,r.subject_id))),
  g as (select x.* from subj s cross join lateral codezero_private.perf_gap_core(v_cycle,s.sid) x where x.current_level is not null)
  select g.competency_key, count(*)::int, round(avg(g.gap),2),
    count(*) filter (where (g.weight='high' and g.gap>=1) or g.gap>=2)::int,
    (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title)),'[]'::jsonb) from (select c.id,c.title from public.learning_activity_catalog c
       where c.active and g.competency_key = any(c.competencies) order by c.id limit 3) a)
  from g group by g.competency_key having count(*) >= 5 and avg(g.gap) > 0
  order by avg(g.gap) desc;
end $$;

-- =====================================================================
-- Permisos
-- =====================================================================
do $$ declare f text; begin
  foreach f in array array[
    'public.perf_external_form_save(uuid,text,jsonb,uuid)','public.perf_external_form_archive(uuid)',
    'public.perf_external_adhoc_open(uuid,uuid,text,int)','public.perf_external_invite_issue(uuid,uuid,text,text,int,uuid,uuid)',
    'public.perf_external_invite_create(uuid,uuid,text,text,int)','public.perf_external_invite_renew(uuid,int)',
    'public.perf_external_summary(uuid,uuid)','public.perf_subject_overall(uuid,uuid)',
    'public.perf_upsert_plan(uuid,uuid,text,jsonb,uuid,date,text,text,uuid,text,uuid,text,uuid)',
    'public.perf_plan_checkin(uuid,numeric,text,text)','public.perf_plan_comment(uuid,text,text)',
    'public.perf_plan_add_evidence(uuid,text,text,uuid,text,text,int)','public.perf_plan_transition(uuid,text,text)',
    'public.perf_plans_overview(uuid)','public.perf_gap_recommendations(uuid,uuid)',
    'public.perf_assign_learning(uuid,uuid,bigint,text,date,uuid,uuid)','public.perf_learning_impact(uuid,uuid)',
    'public.perf_subject_history(uuid,uuid)','public.perf_org_analytics(uuid,text,date,date,text,boolean)',
    'public.perf_participation(uuid)','public.perf_log_export(uuid,text)','public.perf_log_org_export(uuid,text)',
    'public.perf_career_readiness(uuid,uuid,text)','public.perf_career_propose(uuid,uuid,text)',
    'public.perf_career_review(uuid,text,text,boolean,text)','public.perf_team_needs(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.perf_external_reminders_due()','public.perf_external_reminder_rotate(uuid)','public.perf_plan_alerts_run()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on function public.perf_external_invitation_preview(text) from public;
revoke all on function public.perf_external_submit(text,jsonb,text) from public;
grant execute on function public.perf_external_invitation_preview(text) to anon, authenticated;
grant execute on function public.perf_external_submit(text,jsonb,text) to anon, authenticated;

commit;
