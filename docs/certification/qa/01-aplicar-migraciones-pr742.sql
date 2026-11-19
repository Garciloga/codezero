-- PASO 1 · Pegar en el SQL Editor de garciloga-qa (NO en codezero/producción).
-- Aplica las 2 migraciones de PR #742 con correcciones D1/D7/D9. Aditivas: tablas, funciones y una columna con default.

-- People Intelligence: guest feedback is a separate, private channel on existing performance cycles.
-- No live billing, mail transport, public route, or deployment is activated here.
begin;

alter table public.perf_review_cycles
  add column if not exists review_mode text not null default 'custom'
    check (review_mode in ('90','180','270','360','adhoc','custom'));

create table if not exists public.perf_external_invitations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 cycle_id uuid not null,
 subject_id uuid not null,
 invited_by uuid not null,
 guest_email text not null check (char_length(guest_email) between 5 and 254),
 guest_type text not null check (guest_type in ('client','vendor','consultant','partner','other')),
 token_sha256 text not null unique check (token_sha256 ~ '^[a-f0-9]{64}$'),
 status text not null default 'pending' check (status in ('pending','submitted','revoked')),
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 submitted_at timestamptz,
 unique (organization_id,id),
 unique (cycle_id,subject_id,guest_email),
 foreign key (organization_id,cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
 foreign key (organization_id,subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 foreign key (organization_id,invited_by) references public.organization_memberships(organization_id,user_id),
 check ((status = 'submitted') = (submitted_at is not null))
);
create index if not exists perf_external_invites_scope_idx
 on public.perf_external_invitations(organization_id,cycle_id,subject_id,status);

create table if not exists public.perf_external_submissions (
 invitation_id uuid primary key,
 organization_id uuid not null,
 scores jsonb not null,
 optional_comment text check (char_length(optional_comment) <= 1000),
 submitted_at timestamptz not null default now(),
 foreign key (organization_id,invitation_id)
  references public.perf_external_invitations(organization_id,id) on delete cascade
);
alter table public.perf_external_invitations enable row level security;
alter table public.perf_external_submissions enable row level security;
revoke all on public.perf_external_invitations, public.perf_external_submissions from public,anon,authenticated;
grant select on public.perf_external_invitations to authenticated;
-- The read policy below evaluates this helper as the caller; it was revoked from PUBLIC in
-- 20261104090000 and never granted, so without this every SELECT failed with permission denied.
-- It only reveals whether the caller is an active owner/admin of the given organization.
grant execute on function codezero_private.perf_is_org_admin(uuid) to authenticated;
-- No direct SELECT grant on submissions: nobody can join guest identities to individual ratings.
drop policy if exists perf_external_invitations_admin_read on public.perf_external_invitations;
create policy perf_external_invitations_admin_read on public.perf_external_invitations
for select to authenticated using (
 codezero_private.perf_is_org_admin(organization_id)
 and codezero_private.perf_active_member(organization_id)
);
-- No RLS read policy on submissions. Aggregate scores only via guarded RPC.

create or replace function public.perf_external_invite_create(
 p_cycle uuid,p_subject uuid,p_email text,p_guest_type text default 'other',p_valid_days int default 7
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_token text; v_id uuid; v_email text := lower(btrim(p_email));
begin
 select * into c from public.perf_review_cycles where id=p_cycle for share;
 if not found or c.state <> 'open' or current_date not between c.starts_on and c.ends_on then
   raise exception 'FEEDBACK_CYCLE_CLOSED' using errcode='22023'; end if;
 if not codezero_private.perf_is_org_admin(c.organization_id)
   or not codezero_private.perf_active_member(c.organization_id)
   or not codezero_private.org_module_access(c.organization_id,p_subject,'performance_reviews')
   or not exists(select 1 from public.organization_memberships m
         where m.organization_id=c.organization_id and m.user_id=p_subject and m.active)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if p_email is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or length(v_email)>254 or p_guest_type not in ('client','vendor','consultant','partner','other')
    or p_valid_days not between 1 and 14
 then raise exception 'FEEDBACK_BAD_INPUT' using errcode='22023';end if;
 if (select count(*) from public.perf_external_invitations where cycle_id=p_cycle)>=500
 then raise exception 'FEEDBACK_INVITE_LIMIT' using errcode='22023'; end if;
 v_token := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.perf_external_invitations
  (organization_id,cycle_id,subject_id,invited_by,guest_email,guest_type,token_sha256,expires_at)
 values (c.organization_id,p_cycle,p_subject,auth.uid(),v_email,p_guest_type,
  encode(sha256(convert_to(v_token,'UTF8')),'hex'), now()+(p_valid_days||' days')::interval)
 returning id into v_id;
 -- Caller receives the bearer secret only once; DB stores its SHA-256.
 return jsonb_build_object('invitationId',v_id,'token',v_token,'expiresInDays',p_valid_days);
end $$;

-- Anonymous guest can load only minimal survey information after presenting valid bearer secret.
create or replace function public.perf_external_invitation_preview(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles; v_subject text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null;end if;
 select * into i from public.perf_external_invitations
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex') and status='pending' and expires_at>now();
 if not found then return null;end if;
 select * into c from public.perf_review_cycles where id=i.cycle_id
  and state='open' and current_date between starts_on and ends_on;
 if not found then return null;end if;
 select coalesce(nullif(btrim(m.display_name),''),'Persona del equipo') into v_subject
  from public.organization_memberships m
  where m.organization_id=i.organization_id and m.user_id=i.subject_id and m.active;
 if v_subject is null then return null;end if;
 return jsonb_build_object('campaign',c.name,'subject',v_subject,'type',i.guest_type,
  'expiresAt',i.expires_at,'questions',jsonb_build_array('communication','collaboration','delivery','professionalism'),
  'privacy','Respuestas confidenciales; informe agregado solo con 3 o más invitados');
end $$;

create or replace function public.perf_external_submit(
 p_token text,p_scores jsonb,p_comment text default null
) returns boolean language plpgsql security definer set search_path='' as $$
declare i public.perf_external_invitations; c public.perf_review_cycles;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$'
   or jsonb_typeof(p_scores) is distinct from 'object'
   or (select count(*) from jsonb_object_keys(p_scores))<>4
   or exists(select 1 from jsonb_each(p_scores) kv
     where kv.key not in ('communication','collaboration','delivery','professionalism')
       or jsonb_typeof(kv.value)<>'number'
       or kv.value::text !~ '^[1-5]$')
   or char_length(coalesce(p_comment,''))>1000
 then raise exception 'FEEDBACK_BAD_RESPONSE' using errcode='22023';end if;
 select * into i from public.perf_external_invitations
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or i.status<>'pending' or i.expires_at<=now() then
   raise exception 'FEEDBACK_INVITE_INVALID' using errcode='42501'; end if;
 select * into c from public.perf_review_cycles where id=i.cycle_id;
 if not found or c.state<>'open' or current_date not between c.starts_on and c.ends_on
   or not exists(select 1 from public.organization_memberships m
       where m.organization_id=i.organization_id and m.user_id=i.subject_id and m.active)
 then raise exception 'FEEDBACK_CYCLE_CLOSED' using errcode='42501';end if;
 insert into public.perf_external_submissions(invitation_id,organization_id,scores,optional_comment)
 values(i.id,i.organization_id,p_scores,nullif(btrim(p_comment),''));
 update public.perf_external_invitations set status='submitted',submitted_at=now()
  where id=i.id;
 return true;
end $$;

create or replace function public.perf_external_invite_revoke(p_invitation uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.perf_external_invitations
  where id=p_invitation and status='pending' for update;
 if not found then return false;end if;
 if not codezero_private.perf_is_org_admin(v_org)
  or not codezero_private.perf_active_member(v_org)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501';end if;
 update public.perf_external_invitations set status='revoked' where id=p_invitation;
 return true;
end $$;

create or replace function public.perf_external_summary(p_cycle uuid,p_subject uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_count int; v_scores jsonb;
begin
 select * into c from public.perf_review_cycles where id=p_cycle;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
  or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 select count(*) into v_count from public.perf_external_invitations i
  join public.perf_external_submissions s on s.invitation_id=i.id
  where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted';
 -- Aggregates are released only after the cycle closes: no new responses can arrive,
 -- so comparing successive summaries cannot isolate one guest's ratings.
 if c.state<>'closed' then return jsonb_build_object('visible',false,'minimum',3,'reason','cycle_open'); end if;
 if v_count<3 then return jsonb_build_object('visible',false,'minimum',3); end if;
 select jsonb_build_object(
  'communication',round(avg((s.scores->>'communication')::numeric),2),
  'collaboration',round(avg((s.scores->>'collaboration')::numeric),2),
  'delivery',round(avg((s.scores->>'delivery')::numeric),2),
  'professionalism',round(avg((s.scores->>'professionalism')::numeric),2)
 ) into v_scores from public.perf_external_invitations i
 join public.perf_external_submissions s on s.invitation_id=i.id
 where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted';
 return jsonb_build_object('visible',true,'responseCount',v_count,'averages',v_scores);
end $$;

revoke all on function public.perf_external_invite_create(uuid,uuid,text,text,int) from public,anon,authenticated;
revoke all on function public.perf_external_invite_revoke(uuid) from public,anon,authenticated;
revoke all on function public.perf_external_summary(uuid,uuid) from public,anon,authenticated;
revoke all on function public.perf_external_invitation_preview(text) from public,anon,authenticated;
revoke all on function public.perf_external_submit(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.perf_external_invite_create(uuid,uuid,text,text,int) to authenticated;
grant execute on function public.perf_external_invite_revoke(uuid) to authenticated;
grant execute on function public.perf_external_summary(uuid,uuid) to authenticated;
grant execute on function public.perf_external_invitation_preview(text) to anon,authenticated;
grant execute on function public.perf_external_submit(text,jsonb,text) to anon,authenticated;
commit;

-- Screening Background: case/check ledger with candidate-controlled consent.
-- No automatic government queries, third-party searches, or background scoring.
begin;

create table if not exists public.screening_cases (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 candidate_name text not null check (char_length(btrim(candidate_name)) between 2 and 160),
 candidate_email text not null check (char_length(candidate_email) between 5 and 254),
 role_name text not null check (char_length(btrim(role_name)) between 2 and 160),
 purpose text not null default 'Verificación de información aportada para proceso de selección',
 status text not null default 'awaiting_consent'
   check (status in ('awaiting_consent','in_review','needs_clarification','reviewed','cancelled')),
 consent_state text not null default 'pending'
   check (consent_state in ('pending','granted','declined','withdrawn')),
 consent_granted_at timestamptz,
 consent_withdrawn_at timestamptz,
 token_sha256 text not null unique check (token_sha256 ~ '^[a-f0-9]{64}$'),
 consent_link_expires_at timestamptz not null,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reviewed_at timestamptz,
 unique (organization_id,id),
 foreign key (organization_id,created_by)
 references public.organization_memberships(organization_id,user_id),
 check (consent_state <> 'granted' or consent_granted_at is not null)
);
create index if not exists screening_cases_org_idx
 on public.screening_cases(organization_id,created_at desc);

create table if not exists public.screening_checks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 check_type text not null check (check_type in (
 'identity','curp','nss','imss_weeks','employment','references',
 'education','professional_license','certifications','work_authorization',
 'declared_address','clarifications'
 )),
 state text not null default 'not_started'
   check (state in ('not_started','awaiting_candidate','in_review','verified','inconclusive','disputed','not_applicable')),
 evidence_source text check (evidence_source in ('candidate_document','official_portal','reference_contact','professional_record','interview','other')),
 evidence_summary text check (char_length(evidence_summary)<=400),
 checked_by uuid,
 checked_at timestamptz,
 created_at timestamptz not null default now(),
 unique (organization_id,id),
 unique (case_id,check_type),
 foreign key (organization_id,case_id)
 references public.screening_cases(organization_id,id) on delete cascade,
 foreign key (organization_id,checked_by)
 references public.organization_memberships(organization_id,user_id)
);
create index if not exists screening_checks_case_idx on public.screening_checks(case_id,state);

create table if not exists public.screening_audit_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 event_kind text not null check (event_kind in
  ('case_created','consent_granted','consent_declined','consent_withdrawn','check_updated','review_finalized')),
 actor_id uuid,
 actor_kind text not null check (actor_kind in ('candidate','reviewer')),
 check_type text,
 summary text check (char_length(summary)<=400),
 occurred_at timestamptz not null default now(),
 foreign key (organization_id,case_id)
 references public.screening_cases(organization_id,id) on delete cascade
);
create index if not exists screening_audit_case_idx on public.screening_audit_events(case_id,occurred_at);

alter table public.screening_cases enable row level security;
alter table public.screening_checks enable row level security;
alter table public.screening_audit_events enable row level security;
revoke all on public.screening_cases,public.screening_checks,public.screening_audit_events from public,anon,authenticated;
grant select on public.screening_cases,public.screening_checks,public.screening_audit_events to authenticated;

-- Initial authorization: active owner/admin only; delegated HR scope is a later phase.
-- The guest has no table grants; candidate consent is a bearer-token RPC.
create or replace function codezero_private.screening_is_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid())
   and m.active and m.role in ('owner','admin'))
   and codezero_private.departure_access_allowed(p_org)
$$;
revoke all on function codezero_private.screening_is_admin(uuid) from public,anon;
grant execute on function codezero_private.screening_is_admin(uuid) to authenticated;

drop policy if exists screening_cases_admin_read on public.screening_cases;
create policy screening_cases_admin_read on public.screening_cases
for select to authenticated using (codezero_private.screening_is_admin(organization_id));

drop policy if exists screening_checks_admin_read on public.screening_checks;
create policy screening_checks_admin_read on public.screening_checks
for select to authenticated using (codezero_private.screening_is_admin(organization_id));

drop policy if exists screening_audit_admin_read on public.screening_audit_events;
create policy screening_audit_admin_read on public.screening_audit_events
for select to authenticated using (codezero_private.screening_is_admin(organization_id));

create or replace function public.screening_case_create(
 p_org uuid,p_candidate_name text,p_candidate_email text,p_role text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_token text; v_email text:=lower(btrim(p_candidate_email));
begin
 if p_org is null or not codezero_private.screening_is_admin(p_org)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_candidate_name is null or char_length(btrim(p_candidate_name)) not between 2 and 160
 or p_role is null or char_length(btrim(p_role)) not between 2 and 160
 or p_candidate_email is null or char_length(v_email)>254
 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 then raise exception 'SCREENING_INVALID_CANDIDATE' using errcode='22023';end if;
 v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.screening_cases
  (organization_id,candidate_name,candidate_email,role_name,created_by,token_sha256,consent_link_expires_at)
 values(p_org,btrim(p_candidate_name),v_email,btrim(p_role),auth.uid(),
   encode(sha256(convert_to(v_token,'UTF8')),'hex'),now()+interval '14 days')
 returning id into v_id;
 insert into public.screening_checks(organization_id,case_id,check_type)
 select p_org,v_id,k from unnest(array[
 'identity','curp','nss','imss_weeks','employment','references',
 'education','professional_license','certifications','work_authorization',
 'declared_address','clarifications']) as k;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(p_org,v_id,'case_created',auth.uid(),'reviewer');
 return jsonb_build_object('caseId',v_id,'consentToken',v_token,'expiresInDays',14);
end $$;

create or replace function public.screening_consent_preview(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_case public.screening_cases; v_org text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null;end if;
 select * into v_case from public.screening_cases
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex')
    and consent_link_expires_at>now();
 if not found then return null;end if;
 select name into v_org from public.organizations where id=v_case.organization_id;
 return jsonb_build_object('organization',v_org,'role',v_case.role_name,
  'purpose',v_case.purpose,'consentState',v_case.consent_state,
  'status',v_case.status,'expiresAt',v_case.consent_link_expires_at,
  'warning','No envíes documentos personales por correo ni por formularios sin protección.');
end $$;

-- The candidate may grant once or withdraw later using the delivered bearer token.
-- Note: link expiry means subsequent withdrawal must also be offered via privacy channel.
create or replace function public.screening_candidate_consent(p_token text,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_event text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_action not in ('grant','decline','withdraw')
 then raise exception 'SCREENING_INVALID_CONSENT' using errcode='22023';end if;
 select * into c from public.screening_cases
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex')
  for update;
 if not found then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 -- Expiry limits granting/declining only; withdrawal stays available while the case exists.
 if p_action<>'withdraw' and c.consent_link_expires_at<=now() then
  raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 if p_action='grant' and c.consent_state='pending' and c.status='awaiting_consent' then
  update public.screening_cases
    set consent_state='granted', consent_granted_at=now(),status='in_review',updated_at=now()
    where id=c.id;
  v_event:='consent_granted';
 elsif p_action='decline' and c.consent_state='pending' then
  update public.screening_cases set consent_state='declined',status='cancelled',updated_at=now()
   where id=c.id;
  v_event:='consent_declined';
 elsif p_action='withdraw' and c.consent_state='granted' then
  update public.screening_cases set consent_state='withdrawn',consent_withdrawn_at=now(),
   status='cancelled',updated_at=now() where id=c.id;
  v_event:='consent_withdrawn';
 else raise exception 'SCREENING_CONSENT_TRANSITION_DENIED' using errcode='22023';end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind)
 values(c.organization_id,c.id,v_event,'candidate');
 return true;
end $$;

create or replace function public.screening_check_update(
 p_case uuid,p_type text,p_state text,p_source text default null,p_summary text default null
) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_check uuid;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501';end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification')
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501';end if;
 if p_state not in ('not_started','awaiting_candidate','in_review','verified','inconclusive','disputed','not_applicable')
 or (p_source is not null and p_source not in
  ('candidate_document','official_portal','reference_contact','professional_record','interview','other'))
 or char_length(coalesce(p_summary,''))>400
 or (p_state='verified' and (p_source is null or char_length(btrim(coalesce(p_summary,'')))<10))
 then raise exception 'SCREENING_INVALID_CHECK' using errcode='22023';end if;
 update public.screening_checks
  set state=p_state,evidence_source=p_source,evidence_summary=nullif(btrim(p_summary),''),
  checked_by=auth.uid(),checked_at=now()
 where case_id=p_case and check_type=p_type returning id into v_check;
 if v_check is null then raise exception 'SCREENING_UNKNOWN_CHECK' using errcode='22023';end if;
 update public.screening_cases
  set status=(case when p_state='disputed' then 'needs_clarification'
    else 'in_review' end),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(c.organization_id,p_case,'check_updated',auth.uid(),'reviewer',p_type,p_state);
 return true;
end $$;

create or replace function public.screening_case_finalize(p_case uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501';end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification')
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501';end if;
 if not exists(select 1 from public.screening_checks
   where case_id=p_case and check_type='identity' and state='verified')
 or exists(select 1 from public.screening_checks where case_id=p_case
   and state in ('not_started','awaiting_candidate','in_review','disputed'))
 then raise exception 'SCREENING_CHECKS_UNRESOLVED' using errcode='22023';end if;
 update public.screening_cases
 set status='reviewed',reviewed_at=now(),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(c.organization_id,p_case,'review_finalized',auth.uid(),'reviewer');
 return true;
end $$;

revoke all on function public.screening_case_create(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.screening_consent_preview(text) from public,anon,authenticated;
revoke all on function public.screening_candidate_consent(text,text) from public,anon,authenticated;
revoke all on function public.screening_check_update(uuid,text,text,text,text) from public,anon,authenticated;
revoke all on function public.screening_case_finalize(uuid) from public,anon,authenticated;
grant execute on function public.screening_case_create(uuid,text,text,text) to authenticated;
grant execute on function public.screening_consent_preview(text) to anon,authenticated;
grant execute on function public.screening_candidate_consent(text,text) to anon,authenticated;
grant execute on function public.screening_check_update(uuid,text,text,text,text) to authenticated;
grant execute on function public.screening_case_finalize(uuid) to authenticated;
commit;
