-- External feedback (clients, vendors, consultants) only inside a 360 GROUP cycle.
-- 1) Invitations only for 360 cycles and rostered subjects: external feedback must not become a
--    per-person 360 sold or run outside a whole-team cycle.
-- 2) External summary visible only after the cycle closes (same re-identification rule as peers).
-- 3) Admin list RPC without guest e-mails beyond what the admin typed (masked) and never tokens.
begin;

-- Allow re-inviting the same guest after revoking a lost link (one live invitation at a time).
alter table public.perf_external_invitations drop constraint if exists perf_external_invitations_cycle_id_subject_id_guest_email_key;
create unique index if not exists perf_external_invites_one_live_idx
 on public.perf_external_invitations(cycle_id,subject_id,guest_email) where status <> 'revoked';

create or replace function codezero_private.perf_external_invite_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.perf_review_cycles c where c.id = new.cycle_id and c.review_mode = '360')
    or not exists(select 1 from public.perf_360_cycle_roster r where r.cycle_id = new.cycle_id and r.subject_id = new.subject_id) then
   raise exception 'FEEDBACK_ONLY_IN_360_GROUP_CYCLE' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function codezero_private.perf_external_invite_guard() from public,anon,authenticated;
drop trigger if exists perf_external_invite_guard on public.perf_external_invitations;
create trigger perf_external_invite_guard before insert on public.perf_external_invitations
 for each row execute function codezero_private.perf_external_invite_guard();

create or replace function public.perf_external_summary(p_cycle uuid,p_subject uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_count int; v_scores jsonb;
begin
 select * into c from public.perf_review_cycles where id=p_cycle;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
  or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if c.state <> 'closed' then return jsonb_build_object('visible',false,'reason','CYCLE_OPEN','minimum',3); end if;
 select count(*) into v_count from public.perf_external_invitations i
  join public.perf_external_submissions s on s.invitation_id=i.id
  where i.cycle_id=p_cycle and i.subject_id=p_subject and i.status='submitted';
 if v_count<3 then return jsonb_build_object('visible',false,'reason','BELOW_MINIMUM','minimum',3); end if;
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

-- Follow-up list for admins: status, masked e-mail, expiry. Never returns tokens or answers.
create or replace function public.perf_external_invitations_list(p_cycle uuid)
returns table(id uuid, subject_id uuid, guest_email_masked text, guest_type text, status text, expires_at timestamptz, expired boolean)
language plpgsql stable security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
 select * into c from public.perf_review_cycles pc where pc.id=p_cycle;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
  or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 return query select i.id, i.subject_id,
   left(split_part(i.guest_email,'@',1),2)||'…@'||split_part(i.guest_email,'@',2),
   i.guest_type, i.status, i.expires_at, i.expires_at <= now()
  from public.perf_external_invitations i where i.cycle_id = p_cycle order by i.created_at desc limit 500;
end $$;
revoke all on function public.perf_external_invitations_list(uuid) from public,anon,authenticated;
grant execute on function public.perf_external_invitations_list(uuid) to authenticated;
commit;
