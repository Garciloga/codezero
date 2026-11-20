-- PASO 1 · Pegar en el SQL Editor de garciloga-qa (NO en codezero/producción).
-- PR #742 (corregido), evidencias/supresión, retención 30 días, catálogo de planes, derechos por plan y checkout de prueba.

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

-- Screening Background · private evidence files and personal-data redaction (D8 mechanism).
-- Bucket follows the business-ops pattern: NO storage policies for anon/authenticated. The server
-- first authorizes through these SECURITY DEFINER RPCs with the user's session, then uses the
-- service client to upload / sign a 60 s URL / delete. When redaction must run is a legal policy
-- decision; this migration only provides the controlled, audited mechanism.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('screening-evidence','screening-evidence',false,10485760,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,
 allowed_mime_types=array['application/pdf','image/png','image/jpeg','image/webp'];

alter table public.screening_cases add column if not exists redacted_at timestamptz;

alter table public.screening_audit_events drop constraint if exists screening_audit_events_event_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_event_kind_check check (event_kind in
 ('case_created','consent_granted','consent_declined','consent_withdrawn','check_updated','review_finalized',
  'evidence_added','evidence_downloaded','evidence_redacted'));

create table if not exists public.screening_evidence_files (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 check_type text not null,
 object_path text not null unique,
 file_name text not null check (char_length(file_name) between 1 and 160),
 mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg','image/webp')),
 size_bytes integer not null check (size_bytes between 1 and 10485760),
 stored boolean not null default false,
 uploaded_by uuid not null,
 created_at timestamptz not null default now(),
 redacted_at timestamptz,
 unique (organization_id,id),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade,
 foreign key (case_id,check_type) references public.screening_checks(case_id,check_type) on delete cascade,
 foreign key (organization_id,uploaded_by) references public.organization_memberships(organization_id,user_id),
 check (object_path = organization_id::text || '/' || case_id::text || '/' || id::text)
);
create index if not exists screening_evidence_case_idx on public.screening_evidence_files(case_id,check_type);
alter table public.screening_evidence_files enable row level security;
revoke all on public.screening_evidence_files from public,anon,authenticated;
grant select on public.screening_evidence_files to authenticated;
drop policy if exists screening_evidence_admin_read on public.screening_evidence_files;
create policy screening_evidence_admin_read on public.screening_evidence_files
for select to authenticated using (codezero_private.screening_is_admin(organization_id));

-- Step 1 of an upload: authorize and reserve the object path. The file is invisible (stored=false)
-- until the server confirms the upload succeeded.
create or replace function public.screening_evidence_register(
 p_case uuid,p_check text,p_file_name text,p_mime text,p_size integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_id uuid := gen_random_uuid(); v_path text;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification')
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if not exists(select 1 from public.screening_checks k where k.case_id=p_case and k.check_type=p_check)
  or p_file_name is null or char_length(btrim(p_file_name)) not between 1 and 160
  or p_mime not in ('application/pdf','image/png','image/jpeg','image/webp')
  or p_size is null or p_size not between 1 and 10485760
 then raise exception 'SCREENING_INVALID_EVIDENCE' using errcode='22023'; end if;
 if (select count(*) from public.screening_evidence_files f where f.case_id=p_case and f.redacted_at is null)>=60
 then raise exception 'SCREENING_EVIDENCE_LIMIT' using errcode='22023'; end if;
 v_path := c.organization_id::text||'/'||c.id::text||'/'||v_id::text;
 insert into public.screening_evidence_files(id,organization_id,case_id,check_type,object_path,file_name,mime_type,size_bytes,uploaded_by)
 values(v_id,c.organization_id,c.id,p_check,v_path,btrim(p_file_name),p_mime,p_size,auth.uid());
 return jsonb_build_object('fileId',v_id,'objectPath',v_path);
end $$;

-- Step 2: the server reports the outcome. Success makes it visible and audits it; failure removes the row.
create or replace function public.screening_evidence_confirm(p_file uuid,p_stored boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file for update;
 if not found or f.stored or f.uploaded_by<>auth.uid() or not codezero_private.screening_is_admin(f.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not p_stored then delete from public.screening_evidence_files where id=p_file; return false; end if;
 update public.screening_evidence_files set stored=true where id=p_file;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(f.organization_id,f.case_id,'evidence_added',auth.uid(),'reviewer',f.check_type,left(f.file_name,400));
 return true;
end $$;

-- Every download is authorized and audited; the server then signs a 60 s URL.
create or replace function public.screening_evidence_download(p_file uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file;
 if not found or not codezero_private.screening_is_admin(f.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not f.stored or f.redacted_at is not null then raise exception 'SCREENING_EVIDENCE_UNAVAILABLE' using errcode='22023'; end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(f.organization_id,f.case_id,'evidence_downloaded',auth.uid(),'reviewer',f.check_type,left(f.file_name,400));
 return jsonb_build_object('objectPath',f.object_path,'fileName',f.file_name);
end $$;

-- D8 mechanism: only after the candidate declined/withdrew consent (case cancelled). Removes
-- candidate identity and evidence content, keeps the audit trail (what happened, not the data).
-- Returns the object paths the server must delete from the private bucket.
create or replace function public.screening_case_redact(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_paths jsonb;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state not in ('declined','withdrawn') or c.status<>'cancelled'
 then raise exception 'SCREENING_REDACTION_NOT_ALLOWED' using errcode='22023'; end if;
 -- Always return every object path of the case so a retry can finish deleting files
 -- if a previous storage removal failed (removing a missing object is harmless).
 select coalesce(jsonb_agg(f.object_path),'[]'::jsonb) into v_paths
  from public.screening_evidence_files f where f.case_id=p_case;
 if c.redacted_at is not null then return jsonb_build_object('alreadyRedacted',true,'objectPaths',v_paths); end if;
 update public.screening_evidence_files set redacted_at=now(),file_name='archivo-retirado' where case_id=p_case and redacted_at is null;
 update public.screening_checks set evidence_summary=null,evidence_source=null where case_id=p_case;
 update public.screening_audit_events set summary=null
  where case_id=p_case and event_kind in ('evidence_added','evidence_downloaded');
 update public.screening_cases set candidate_name='Datos retirados',candidate_email='retirado@redacted.invalid',
  redacted_at=now(),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(c.organization_id,c.id,'evidence_redacted',auth.uid(),'reviewer');
 return jsonb_build_object('alreadyRedacted',false,'objectPaths',v_paths);
end $$;

revoke all on function public.screening_evidence_register(uuid,text,text,text,integer) from public,anon,authenticated;
revoke all on function public.screening_evidence_confirm(uuid,boolean) from public,anon,authenticated;
revoke all on function public.screening_evidence_download(uuid) from public,anon,authenticated;
revoke all on function public.screening_case_redact(uuid) from public,anon,authenticated;
grant execute on function public.screening_evidence_register(uuid,text,text,text,integer) to authenticated;
grant execute on function public.screening_evidence_confirm(uuid,boolean) to authenticated;
grant execute on function public.screening_evidence_download(uuid) to authenticated;
grant execute on function public.screening_case_redact(uuid) to authenticated;
commit;

-- Screening retention policy (owner decision 2026-11-20): personal data and evidence of a case whose
-- candidate declined or withdrew consent are redacted automatically 30 days later. Admins can still
-- redact earlier from the case screen. The daily cron (service role) deletes the returned files.
begin;

alter table public.screening_audit_events drop constraint if exists screening_audit_events_actor_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_actor_kind_check
 check (actor_kind in ('candidate','reviewer','system'));

-- Shared redaction core. Callers are responsible for authorization.
create or replace function codezero_private.screening_redact_core(p_case uuid,p_actor uuid,p_actor_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_paths jsonb;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state not in ('declined','withdrawn') or c.status<>'cancelled'
 then raise exception 'SCREENING_REDACTION_NOT_ALLOWED' using errcode='22023'; end if;
 select coalesce(jsonb_agg(f.object_path),'[]'::jsonb) into v_paths
  from public.screening_evidence_files f where f.case_id=p_case;
 if c.redacted_at is not null then return jsonb_build_object('alreadyRedacted',true,'objectPaths',v_paths); end if;
 update public.screening_evidence_files set redacted_at=now(),file_name='archivo-retirado' where case_id=p_case and redacted_at is null;
 update public.screening_checks set evidence_summary=null,evidence_source=null where case_id=p_case;
 update public.screening_audit_events set summary=null
  where case_id=p_case and event_kind in ('evidence_added','evidence_downloaded');
 update public.screening_cases set candidate_name='Datos retirados',candidate_email='retirado@redacted.invalid',
  redacted_at=now(),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(c.organization_id,c.id,'evidence_redacted',p_actor,p_actor_kind);
 return jsonb_build_object('alreadyRedacted',false,'objectPaths',v_paths);
end $$;
revoke all on function codezero_private.screening_redact_core(uuid,uuid,text) from public,anon,authenticated;

-- Admin path (same contract as 20261120090000, now delegating to the core).
create or replace function public.screening_case_redact(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_is_admin(v_org)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return codezero_private.screening_redact_core(p_case,auth.uid(),'reviewer');
end $$;

-- Retention sweep: service role only. Redacts up to p_limit due cases and returns their object
-- paths for the cron to delete, plus the paths of cases redacted in the last 7 days so a failed
-- storage deletion is retried automatically on the next runs (deleting a missing object is harmless).
create or replace function public.screening_retention_sweep(p_days integer default 30,p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; v_paths jsonb := '[]'::jsonb; v_cases int := 0; v_out jsonb;
begin
 if p_days is null or p_days < 1 or p_days > 3650 or p_limit is null or p_limit not between 1 and 500
 then raise exception 'SCREENING_RETENTION_BAD_INPUT' using errcode='22023'; end if;
 for r in select id from public.screening_cases
   where redacted_at is null and status='cancelled' and consent_state in ('declined','withdrawn')
     and coalesce(consent_withdrawn_at,updated_at) <= now()-make_interval(days=>p_days)
   order by updated_at limit p_limit for update skip locked
 loop
   v_out := codezero_private.screening_redact_core(r.id,null,'system');
   v_paths := v_paths || coalesce(v_out->'objectPaths','[]'::jsonb);
   v_cases := v_cases + 1;
 end loop;
 v_paths := v_paths || coalesce((select jsonb_agg(f.object_path) from public.screening_evidence_files f
   join public.screening_cases c on c.id=f.case_id
   where c.redacted_at > now()-interval '7 days' and not (v_paths ? f.object_path)),'[]'::jsonb);
 return jsonb_build_object('redactedCases',v_cases,'objectPaths',v_paths,'retentionDays',p_days);
end $$;
revoke all on function public.screening_retention_sweep(integer,integer) from public,anon,authenticated;
grant execute on function public.screening_retention_sweep(integer,integer) to service_role;
commit;

-- Garciloga 360 plan catalog in the database (owner approved the catalog and proposal prices,
-- 2026-11-20). Contracts may now name Core/Workforce/Growth/Complete. Legacy starter/pro/enterprise
-- contracts keep their rights untouched. This migration does NOT change commercial_recompute and
-- does NOT grant entitlements by itself: wiring plan rights into recompute and Stripe Test checkout
-- is a separate, tested step. Included 360 cycles are consumed through a ledger that makes a
-- double charge impossible (one claim per cycle, yearly allowance per plan).
begin;

alter table public.organization_contracts drop constraint if exists organization_contracts_plan_name_check;
alter table public.organization_contracts add constraint organization_contracts_plan_name_check
 check (plan_name in ('starter','pro','enterprise','empresa_free','core','workforce','growth','complete'));

create table if not exists public.commercial_plan_catalog (
 plan_key text primary key check (plan_key ~ '^[a-z_]{2,40}$'),
 audience text not null check (audience in ('personal','company')),
 label text not null,
 inherits text references public.commercial_plan_catalog(plan_key),
 review_modes text[] not null default '{}',
 included_360_cycles_per_year smallint not null default 0 check (included_360_cycles_per_year between 0 and 12),
 proposed_annual_monthly_mxn numeric(10,2) not null check (proposed_annual_monthly_mxn >= 0),
 proposed_monthly_mxn numeric(10,2) not null check (proposed_monthly_mxn >= 0),
 min_seats smallint not null default 0,
 status text not null default 'approved_not_billable' check (status in ('approved_not_billable','billable','retired')),
 updated_at timestamptz not null default now()
);
create table if not exists public.commercial_plan_entitlements (
 plan_key text not null references public.commercial_plan_catalog(plan_key) on delete cascade,
 entitlement_key text not null check (entitlement_key ~ '^[a-z_]{2,40}$'),
 primary key (plan_key,entitlement_key)
);

insert into public.commercial_plan_catalog(plan_key,audience,label,inherits,review_modes,included_360_cycles_per_year,proposed_annual_monthly_mxn,proposed_monthly_mxn,min_seats) values
 ('personal_free','personal','Personal Free',null,'{}',0,0,0,0),
 ('personal_aprende','personal','Personal Aprende','personal_free','{}',0,29,39,0),
 ('personal_profesional','personal','Personal Profesional','personal_aprende','{}',0,59,79,0),
 ('empresa_free','company','Empresa Free',null,'{}',0,0,0,0),
 ('core','company','Core','empresa_free','{90}',0,19,25,5),
 ('workforce','company','Workforce','core','{90,180}',0,29,39,5),
 ('growth','company','Growth','workforce','{90,180,360}',1,45,59,5),
 ('complete','company','Complete 360°','growth','{90,180,270,360}',2,59,79,5)
on conflict (plan_key) do update set label=excluded.label,inherits=excluded.inherits,review_modes=excluded.review_modes,
 included_360_cycles_per_year=excluded.included_360_cycles_per_year,proposed_annual_monthly_mxn=excluded.proposed_annual_monthly_mxn,
 proposed_monthly_mxn=excluded.proposed_monthly_mxn,min_seats=excluded.min_seats,updated_at=now();

insert into public.commercial_plan_entitlements(plan_key,entitlement_key) values
 ('personal_free','learning'),('personal_aprende','academy'),
 ('core','time_off'),('core','time_tracking'),('core','performance_reviews'),('core','screening'),
 ('growth','learning'),('growth','academy'),('growth','talent')
on conflict do nothing;

alter table public.commercial_plan_catalog enable row level security;
alter table public.commercial_plan_entitlements enable row level security;
revoke all on public.commercial_plan_catalog,public.commercial_plan_entitlements from public,anon,authenticated;
grant select on public.commercial_plan_catalog,public.commercial_plan_entitlements to authenticated;
drop policy if exists commercial_plan_catalog_read on public.commercial_plan_catalog;
create policy commercial_plan_catalog_read on public.commercial_plan_catalog for select to authenticated using (true);
drop policy if exists commercial_plan_entitlements_read on public.commercial_plan_entitlements;
create policy commercial_plan_entitlements_read on public.commercial_plan_entitlements for select to authenticated using (true);

-- Effective entitlements of a plan, inheritance included.
create or replace function public.commercial_plan_effective_entitlements(p_plan text)
returns text[] language sql stable security invoker set search_path='' as $$
 with recursive up as (
  select plan_key,inherits from public.commercial_plan_catalog where plan_key=p_plan
  union all select c.plan_key,c.inherits from public.commercial_plan_catalog c join up on c.plan_key=up.inherits
 ) select coalesce(array_agg(distinct e.entitlement_key order by e.entitlement_key),'{}')
   from up join public.commercial_plan_entitlements e on e.plan_key=up.plan_key
$$;
grant execute on function public.commercial_plan_effective_entitlements(text) to authenticated;

-- Included 360 cycle ledger: one row per claimed cycle; the unique cycle_id makes double consumption impossible.
create table if not exists public.perf_360_included_cycle_claims (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 cycle_id uuid not null unique,
 plan_key text not null references public.commercial_plan_catalog(plan_key),
 plan_year smallint not null,
 evaluated_count smallint not null check (evaluated_count between 12 and 100),
 claimed_by uuid not null,
 claimed_at timestamptz not null default now(),
 foreign key (organization_id,cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
 foreign key (organization_id,claimed_by) references public.organization_memberships(organization_id,user_id)
);
create index if not exists perf_360_claims_org_year_idx on public.perf_360_included_cycle_claims(organization_id,plan_year);
alter table public.perf_360_included_cycle_claims enable row level security;
revoke all on public.perf_360_included_cycle_claims from public,anon,authenticated;
grant select on public.perf_360_included_cycle_claims to authenticated;
drop policy if exists perf_360_claims_admin_read on public.perf_360_included_cycle_claims;
create policy perf_360_claims_admin_read on public.perf_360_included_cycle_claims for select to authenticated
 using (codezero_private.perf_is_org_admin(organization_id));

-- Claim an included 360 cycle. Never charges; when the plan does not cover it the caller gets a
-- reason and the UI must quote a group package instead. Fail-closed on any missing data.
create or replace function public.perf_360_claim_included_cycle(p_cycle uuid,p_evaluated integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; k public.organization_contracts; p public.commercial_plan_catalog;
 v_year smallint := extract(year from now())::smallint; v_used int; v_id uuid;
begin
 select * into c from public.perf_review_cycles where id=p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id) or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode<>'360' then return jsonb_build_object('included',false,'reason','not_360'); end if;
 if p_evaluated is null or p_evaluated < 12 then raise exception '360_GROUP_MIN_12' using errcode='22023'; end if;
 if p_evaluated > 100 then return jsonb_build_object('included',false,'reason','over_100_multiple_cycles'); end if;
 if exists(select 1 from public.perf_360_included_cycle_claims where cycle_id=p_cycle)
 then return jsonb_build_object('included',true,'charge',false,'reason','already_claimed'); end if;
 select * into k from public.organization_contracts where organization_id=c.organization_id and active and valid_until>now();
 if not found then return jsonb_build_object('included',false,'reason','no_active_contract'); end if;
 select * into p from public.commercial_plan_catalog where plan_key=k.plan_name;
 if not found or p.included_360_cycles_per_year=0 then return jsonb_build_object('included',false,'reason','plan_without_included_cycles'); end if;
 if p_evaluated > k.seat_limit then return jsonb_build_object('included',false,'reason','evaluated_exceed_licensed_seats'); end if;
 perform 1 from public.organizations where id=c.organization_id for update;
 select count(*) into v_used from public.perf_360_included_cycle_claims where organization_id=c.organization_id and plan_year=v_year;
 if v_used >= p.included_360_cycles_per_year then return jsonb_build_object('included',false,'reason','yearly_allowance_used','used',v_used); end if;
 insert into public.perf_360_included_cycle_claims(organization_id,cycle_id,plan_key,plan_year,evaluated_count,claimed_by)
 values(c.organization_id,p_cycle,p.plan_key,v_year,p_evaluated,auth.uid()) returning id into v_id;
 return jsonb_build_object('included',true,'charge',false,'claimId',v_id,'remaining',p.included_360_cycles_per_year-v_used-1);
end $$;
revoke all on function public.perf_360_claim_included_cycle(uuid,integer) from public,anon,authenticated;
grant execute on function public.perf_360_claim_included_cycle(uuid,integer) to authenticated;
commit;

-- Conecta el catálogo de planes (20261120101000) con commercial_recompute_entitlements.
-- Autorizado por el propietario el 2026-11-20 («sí a todo»: catálogo y precios aprobados).
-- La función es idéntica a 20261114140000 salvo el bloque marcado «Plan del contrato vigente».
-- Además, cambiar un contrato (alta, plan, vigencia o activo) recalcula los derechos de esa empresa.
-- No hay cobro: el plan solo concede derechos ya contratados en organization_contracts.
begin;

do $guard$
begin
 if to_regprocedure('public.commercial_plan_effective_entitlements(text)') is null
  or to_regprocedure('codezero_private.platform_internal_org(uuid)') is null
 then raise exception 'PLAN_CATALOG_OR_OWNER_MIGRATION_NOT_INSTALLED'; end if;
end $guard$;

CREATE OR REPLACE FUNCTION public.commercial_recompute_entitlements(p_org uuid, p_actor text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer:=0; before_row jsonb;
begin
 if codezero_private.platform_internal_org(p_org) then return 0;end if;
 perform 1 from public.organizations where id=p_org for update;
 create temporary table if not exists _cm_next(entitlement_key text primary key,seat_limit int,valid_until timestamptz,sources text[]) on commit drop;
 delete from _cm_next;
 insert into _cm_next
 select e.k, max(case when m.seat_based then s.quantity else 0 end),
        max(greatest(s.current_period_end,coalesce(s.grace_until,s.current_period_end))),
        array_agg(distinct s.module_key||':'||s.source)
 from public.organization_module_subscriptions s
 join public.commercial_modules m on m.key=s.module_key
 cross join lateral unnest(m.entitlement_keys) e(k)
 where s.organization_id=p_org and (
   (s.status in ('active','trialing') and s.current_period_end>now())
   or (s.status='past_due' and s.grace_until>now()))
 group by e.k;
 -- Si alguna fuente no es por asiento, el derecho aplica a toda la empresa (0).
 update _cm_next x set seat_limit=0 where exists(select 1 from public.organization_module_subscriptions s join public.commercial_modules m on m.key=s.module_key
   where s.organization_id=p_org and not m.seat_based and x.entitlement_key=any(m.entitlement_keys)
   and ((s.status in ('active','trialing') and s.current_period_end>now()) or (s.status='past_due' and s.grace_until>now())));
 -- Plan del contrato vigente (Core/Workforce/Growth/Complete, 20261120101000): derechos a toda la empresa
 -- con fuente derivada 'plan:<clave>'. Al vencer o suspenderse el contrato, la fuente desaparece y el
 -- derecho se revoca como cualquier otro derivado; los contratos legados no aportan nada aquí.
 insert into _cm_next(entitlement_key,seat_limit,valid_until,sources)
 select e.k,0,k.valid_until,array['plan:'||k.plan_name]
 from public.organization_contracts k
 cross join lateral unnest(public.commercial_plan_effective_entitlements(k.plan_name)) e(k)
 where k.organization_id=p_org and k.active and k.valid_until>now()
 on conflict (entitlement_key) do update set seat_limit=0,
   valid_until=greatest(_cm_next.valid_until,excluded.valid_until),
   sources=_cm_next.sources||excluded.sources;
 for r in select e.* from public.organization_module_entitlements e where e.organization_id=p_org and e.active
   and not exists(select 1 from _cm_next x where x.entitlement_key=e.entitlement_key)
   -- Solo se revocan derechos DERIVADOS de suscripciones (origen 'modulo:fuente'). Los concedidos a mano
   -- (origen sin ':', p. ej. lanzamientos sin cobro) no los administra esta función y no se tocan.
   and not exists(select 1 from unnest(e.sources) src where position(':' in src)=0) loop
  update public.organization_module_entitlements set active=false,updated_at=now() where organization_id=p_org and entitlement_key=r.entitlement_key;
  delete from public.organization_module_seats where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after) values(p_org,p_actor,'entitlement_revoked',r.entitlement_key,to_jsonb(r),null);
  n:=n+1;
 end loop;
 for r in select * from _cm_next loop
  select to_jsonb(e) into before_row from public.organization_module_entitlements e where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources,updated_at)
   values(p_org,r.entitlement_key,r.seat_limit,r.valid_until,true,r.sources,now())
   on conflict(organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,active=true,
     -- Se conservan las marcas de concesión manual (sin ':') junto a las derivadas.
     sources=excluded.sources||array(select s from unnest(public.organization_module_entitlements.sources) s where position(':' in s)=0),updated_at=now();
  if before_row is null or not (before_row->>'active')::boolean or (before_row->>'seat_limit')::int<>r.seat_limit or (before_row->>'valid_until')::timestamptz<>r.valid_until then
   insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after)
    values(p_org,p_actor,case when before_row is null or not (before_row->>'active')::boolean then 'entitlement_granted' else 'entitlement_adjusted' end,r.entitlement_key,before_row,to_jsonb(r));
   n:=n+1;
  end if;
  -- Reducción de asientos: se retiran las asignaciones más recientes que excedan el límite.
  if r.seat_limit>0 then
   with excess as (select user_id from public.organization_module_seats where organization_id=p_org and entitlement_key=r.entitlement_key
     order by assigned_at asc,user_id offset r.seat_limit)
   delete from public.organization_module_seats s using excess where s.organization_id=p_org and s.entitlement_key=r.entitlement_key and s.user_id=excess.user_id;
  end if;
 end loop;
 return n;
end $function$;

create or replace function codezero_private.recompute_on_contract_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or new.plan_name is distinct from old.plan_name or new.active is distinct from old.active
    or new.valid_until is distinct from old.valid_until then
  perform public.commercial_recompute_entitlements(new.organization_id,'contract_change');
 end if;
 return null;
end $$;
revoke all on function codezero_private.recompute_on_contract_change() from public,anon,authenticated;
drop trigger if exists recompute_on_contract_change on public.organization_contracts;
create trigger recompute_on_contract_change after insert or update of plan_name,active,valid_until
 on public.organization_contracts for each row execute function codezero_private.recompute_on_contract_change();
commit;

-- Stripe TEST checkout for Garciloga plans (owner authorized Stripe Test, 2026-11-20). Stripe Live is
-- untouched. Orders are idempotent by request key; every Stripe event is applied at most once. A paid
-- subscription writes the plan into organization_contracts (reference 'stripe-test:<subscription>'),
-- and the contract trigger (20261120110000) recomputes entitlements. Legacy contracts are never
-- overwritten: an organization with an active non-test contract must migrate with consent first.
begin;

create table if not exists public.commercial_plan_test_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 plan_key text not null references public.commercial_plan_catalog(plan_key),
 seats integer not null check (seats between 5 and 100000),
 unit_amount_cents integer not null check (unit_amount_cents > 0),
 currency text not null default 'mxn' check (currency='mxn'),
 request_key uuid not null unique,
 actor_id uuid not null,
 stripe_session_id text unique,
 stripe_subscription_id text,
 status text not null default 'created' check (status in ('created','paid','canceled','payment_failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key (organization_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create table if not exists public.commercial_plan_test_events (
 event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]+$'),
 event_type text not null,
 order_id uuid references public.commercial_plan_test_orders(id) on delete set null,
 outcome text not null,
 processed_at timestamptz not null default now()
);
create index if not exists plan_test_orders_subscription_idx on public.commercial_plan_test_orders(stripe_subscription_id);
alter table public.commercial_plan_test_orders enable row level security;
alter table public.commercial_plan_test_events enable row level security;
revoke all on public.commercial_plan_test_orders,public.commercial_plan_test_events from public,anon,authenticated;
grant select on public.commercial_plan_test_orders to authenticated;
drop policy if exists plan_test_orders_admin_read on public.commercial_plan_test_orders;
create policy plan_test_orders_admin_read on public.commercial_plan_test_orders for select to authenticated
 using (codezero_private.screening_is_admin(organization_id));

-- Admin creates (or re-reads, same request key) an order. Paid company plans only, min 5 seats.
create or replace function public.commercial_plan_test_order_create(p_org uuid,p_plan text,p_seats integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.commercial_plan_catalog; o public.commercial_plan_test_orders; k public.organization_contracts;
begin
 if p_org is null or not codezero_private.screening_is_admin(p_org) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 select * into o from public.commercial_plan_test_orders where request_key=p_request;
 if found then
  if o.organization_id<>p_org or o.plan_key<>p_plan or o.seats<>p_seats then raise exception 'PLAN_REQUEST_KEY_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',true,'sessionId',o.stripe_session_id);
 end if;
 select * into p from public.commercial_plan_catalog where plan_key=p_plan;
 if not found or p.audience<>'company' or p.proposed_annual_monthly_mxn<=0 or p.status='retired'
 then raise exception 'PLAN_NOT_PURCHASABLE' using errcode='22023'; end if;
 if p_seats is null or p_seats < greatest(p.min_seats,5) or p_seats > 100000 then raise exception 'PLAN_MIN_SEATS' using errcode='22023'; end if;
 select * into k from public.organization_contracts where organization_id=p_org;
 if found and k.active and k.valid_until>now() and k.reference not like 'stripe-test:%'
 then raise exception 'LEGACY_CONTRACT_MIGRATION_REQUIRED' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and k.plan_name=p_plan and k.seat_limit>=p_seats
 then raise exception 'PLAN_ALREADY_ACTIVE' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and p_seats < k.seat_limit
 then raise exception 'PLAN_SEAT_REDUCTION_AT_RENEWAL' using errcode='22023'; end if;
 insert into public.commercial_plan_test_orders(organization_id,plan_key,seats,unit_amount_cents,request_key,actor_id)
 values(p_org,p_plan,p_seats,(p.proposed_annual_monthly_mxn*12*100)::integer,p_request,auth.uid()) returning * into o;
 -- Upgrades/seat expansions modify the existing TEST subscription (Stripe prorates); never a second one.
 return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',false,'sessionId',null,
  'existingSubscription',case when found and k.active and k.valid_until>now() and k.reference like 'stripe-test:sub_%'
    then substr(k.reference,13) end);
end $$;

create or replace function public.commercial_plan_test_order_bind(p_order uuid,p_session text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o public.commercial_plan_test_orders;
begin
 select * into o from public.commercial_plan_test_orders where id=p_order for update;
 if not found or o.actor_id<>auth.uid() or not codezero_private.screening_is_admin(o.organization_id) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 if p_session is null or p_session !~ '^cs_test_[A-Za-z0-9]+$' then raise exception 'PLAN_TEST_SESSION_REQUIRED' using errcode='22023'; end if;
 if o.stripe_session_id is not null and o.stripe_session_id<>p_session then raise exception 'PLAN_SESSION_ALREADY_BOUND' using errcode='22023'; end if;
 update public.commercial_plan_test_orders set stripe_session_id=p_session,updated_at=now() where id=p_order;
 return true;
end $$;

-- Service role only (verified webhook). p_status: 'paid' | 'canceled' | 'payment_failed'.
create or replace function public.commercial_plan_test_apply(
 p_event text,p_type text,p_order uuid,p_subscription text,p_status text,p_period_end timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commercial_plan_test_orders; k public.organization_contracts; v_ref text;
begin
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_status not in ('paid','canceled','payment_failed')
 then raise exception 'PLAN_EVENT_INVALID' using errcode='22023'; end if;
 insert into public.commercial_plan_test_events(event_id,event_type,order_id,outcome) values(p_event,p_type,p_order,'processing')
 on conflict (event_id) do nothing;
 if not found then return jsonb_build_object('duplicate',true); end if;
 select * into o from public.commercial_plan_test_orders where id=p_order for update;
 if not found then update public.commercial_plan_test_events set outcome='unknown_order' where event_id=p_event; return jsonb_build_object('applied',false,'reason','unknown_order'); end if;
 if p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9]+$' then raise exception 'PLAN_EVENT_INVALID' using errcode='22023'; end if;
 if o.stripe_subscription_id is not null and o.stripe_subscription_id<>p_subscription then raise exception 'PLAN_SUBSCRIPTION_MISMATCH' using errcode='22023'; end if;
 v_ref := 'stripe-test:'||p_subscription;
 select * into k from public.organization_contracts where organization_id=o.organization_id for update;
 if found and k.active and k.valid_until>now() and k.reference not like 'stripe-test:%' then
  update public.commercial_plan_test_events set outcome='legacy_contract_preserved' where event_id=p_event;
  return jsonb_build_object('applied',false,'reason','legacy_contract_preserved');
 end if;
 if p_status='paid' then
  if p_period_end is null or p_period_end<=now() then raise exception 'PLAN_PERIOD_END_REQUIRED' using errcode='22023'; end if;
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
  values(o.organization_id,v_ref,o.seats,o.plan_key,p_period_end,true,o.actor_id)
  on conflict (organization_id) do update set reference=excluded.reference,seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,
   valid_until=excluded.valid_until,active=true,recorded_by=excluded.recorded_by,updated_at=now();
 elsif found and k.reference=v_ref then
  update public.organization_contracts set active=false,updated_at=now() where organization_id=o.organization_id;
 end if;
 update public.commercial_plan_test_orders set status=p_status,stripe_subscription_id=p_subscription,updated_at=now() where id=o.id;
 update public.commercial_plan_test_events set outcome=p_status where event_id=p_event;
 return jsonb_build_object('applied',true,'status',p_status,'organizationId',o.organization_id);
end $$;

revoke all on function public.commercial_plan_test_order_create(uuid,text,integer,uuid) from public,anon,authenticated;
revoke all on function public.commercial_plan_test_order_bind(uuid,text) from public,anon,authenticated;
revoke all on function public.commercial_plan_test_apply(text,text,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.commercial_plan_test_order_create(uuid,text,integer,uuid) to authenticated;
grant execute on function public.commercial_plan_test_order_bind(uuid,text) to authenticated;
grant execute on function public.commercial_plan_test_apply(text,text,uuid,text,text,timestamptz) to service_role;
commit;

