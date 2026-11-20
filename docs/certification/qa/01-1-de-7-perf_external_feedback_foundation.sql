-- PASO 1 · parte 1 de 7 · Pegar COMPLETO en el SQL Editor de garciloga-qa (NO codezero) y ejecutar.
-- Debe terminar sin error. Luego la parte 2.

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
