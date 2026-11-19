-- Screening Background hardening before any screen is exposed.
-- 1) Software is licensed PER AUTHORIZED OPERATOR (seat), never per candidate: owner/admin must also
--    hold a 'screening_background' seat. Module is inserted INACTIVE: nobody gets it until granted.
-- 2) Candidates can WITHDRAW consent even after the 14-day link expired (expiry only limits grant/decline).
-- 3) On withdrawal or decline, captured evidence summaries are purged; the audit trail keeps only
--    event kinds and check states (no evidence text), pending legal retention review (MX).
begin;

insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,active,catalog_version)
values ('screening_background','company','module','commercial-v1',true,array['screening_background']::text[],false,'screening-20261119')
on conflict (key) do nothing;

create or replace function codezero_private.screening_is_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid())
   and m.active and m.role in ('owner','admin'))
   and codezero_private.departure_access_allowed(p_org)
   and codezero_private.org_module_access(p_org,(select auth.uid()),'screening_background')
$$;

create or replace function public.screening_candidate_consent(p_token text,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_event text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_action not in ('grant','decline','withdraw')
 then raise exception 'SCREENING_INVALID_CONSENT' using errcode='22023';end if;
 select * into c from public.screening_cases
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex')
  for update;
 if not found or (p_action <> 'withdraw' and c.consent_link_expires_at<=now()) then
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
 if v_event in ('consent_withdrawn','consent_declined') then
  update public.screening_checks set evidence_summary=null, evidence_source=null where case_id=c.id;
  update public.screening_audit_events set summary=null where case_id=c.id and event_kind='check_updated'
   and summary is not null and summary not in
   ('not_started','awaiting_candidate','in_review','verified','inconclusive','disputed','not_applicable');
 end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind)
 values(c.organization_id,c.id,v_event,'candidate');
 return true;
end $$;

-- Preview must also work for a granted case after expiry so the candidate can find "Retirar".
create or replace function public.screening_consent_preview(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_case public.screening_cases; v_org text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null;end if;
 select * into v_case from public.screening_cases
  where token_sha256=encode(sha256(convert_to(p_token,'UTF8')),'hex')
    and (consent_link_expires_at>now() or consent_state='granted');
 if not found then return null;end if;
 select name into v_org from public.organizations where id=v_case.organization_id;
 return jsonb_build_object('organization',v_org,'role',v_case.role_name,
  'purpose',v_case.purpose,'consentState',v_case.consent_state,
  'status',v_case.status,'expiresAt',v_case.consent_link_expires_at,
  'linkExpired',v_case.consent_link_expires_at<=now(),
  'warning','No envíes documentos personales por correo ni por formularios sin protección.');
end $$;
commit;
