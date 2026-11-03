-- Extension proposal owned by front 01. Apply ONLY to disposable QA after foundation.
begin;
create table talent_private.hiring_members (
 organization_id uuid not null, client_id uuid not null, user_id uuid not null references public.profiles(id),
 role text not null check(role in ('viewer','reviewer','approver')), active boolean not null default true,
 primary key(organization_id,client_id,user_id),
 foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
create table talent_private.hiring_rooms (
 organization_id uuid not null, client_id uuid not null, vacancy_id uuid primary key,
 version integer not null default 0, cancelled boolean not null default false,
 export_allowed boolean not null default false,
 primary_approvers uuid[] not null default '{}',
 contract jsonb, -- signed contract snapshot; no default commercial promise
 unique(organization_id,vacancy_id),
 foreign key(organization_id,client_id) references public.talent_clients(organization_id,id),
 foreign key(organization_id,vacancy_id) references public.talent_vacancies(organization_id,id)
);
create table talent_private.hiring_publications (
 organization_id uuid not null, vacancy_id uuid not null,
 application_id uuid primary key, profile jsonb not null, revoked boolean not null default false,
 foreign key(organization_id,application_id) references public.talent_applications(organization_id,id),
 foreign key(organization_id,vacancy_id) references talent_private.hiring_rooms(organization_id,vacancy_id)
);
create table talent_private.hiring_events (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null,
 vacancy_id uuid not null, application_id uuid,
 actor_id uuid not null references public.profiles(id), kind text not null, payload jsonb not null,
 request_id uuid not null, version integer not null, occurred_at timestamptz not null default now(),
 unique(vacancy_id,request_id),
 foreign key(organization_id,application_id) references public.talent_applications(organization_id,id),
 foreign key(organization_id,vacancy_id) references talent_private.hiring_rooms(organization_id,vacancy_id)
);
create table talent_private.hiring_lists (
 organization_id uuid not null, vacancy_id uuid not null, label text not null check(label in ('shortlist','terna')),
 shortlist_id uuid not null, primary key(vacancy_id,label),
 foreign key(organization_id,vacancy_id) references talent_private.hiring_rooms(organization_id,vacancy_id),
 foreign key(organization_id,shortlist_id) references public.talent_shortlists(organization_id,id)
);
create table talent_private.hiring_outbox (
 id uuid primary key default gen_random_uuid(), event_id uuid not null unique references talent_private.hiring_events(id),
 organization_id uuid not null, client_id uuid not null, vacancy_id uuid not null,
 topic text not null, payload jsonb not null, delivered_at timestamptz, delivery_reference text
);
alter table talent_private.hiring_members enable row level security;
alter table talent_private.hiring_rooms enable row level security;
alter table talent_private.hiring_publications enable row level security;
alter table talent_private.hiring_events enable row level security;
alter table talent_private.hiring_outbox enable row level security;
alter table talent_private.hiring_lists enable row level security;
revoke all on talent_private.hiring_members,talent_private.hiring_rooms,talent_private.hiring_publications,
 talent_private.hiring_events,talent_private.hiring_outbox,talent_private.hiring_lists from public,anon,authenticated;
grant all on talent_private.hiring_members,talent_private.hiring_rooms,talent_private.hiring_publications,
 talent_private.hiring_events,talent_private.hiring_outbox,talent_private.hiring_lists to service_role;

-- Service-only gateway: p_actor MUST come from auth.getUser(), never HTTP input.
-- SECURITY INVOKER, no authenticated/anon EXECUTE. All scoped checks are repeated here.
create function public.talent_hiring_v1(p_org uuid,p_client uuid,p_vacancy uuid,p_actor uuid,
 p_action text default 'read',p_input jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r talent_private.hiring_rooms; staff boolean; owner_role boolean; member_role text;
 app public.talent_applications; offer_row public.talent_offers; placement public.talent_placements;
 application uuid; event_id uuid; request uuid; prior talent_private.hiring_events;
 result jsonb; body jsonb; next_version integer; terms jsonb; warranty public.talent_warranties; list_id uuid; list_count integer;
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if not exists(select 1 from public.organizations where id=p_org and active) or not exists
  (select 1 from public.talent_clients where organization_id=p_org and id=p_client and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.core' and enabled)
 or not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.hiring_room' and enabled)
 then raise exception 'TALENT_DISABLED'; end if;
 select exists(select 1 from talent_private.member_roles m join public.organization_memberships om
 on om.organization_id=m.organization_id and om.user_id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and om.active and m.role in ('owner','recruiter')),
 exists(select 1 from talent_private.member_roles where organization_id=p_org and user_id=p_actor and active and role='owner')
 into staff,owner_role;
 select role into member_role from talent_private.hiring_members where organization_id=p_org and client_id=p_client and user_id=p_actor and active;
 if not staff and member_role is null then raise exception 'TALENT_FORBIDDEN'; end if;
 if p_action in ('integration_events','integration_ack') then
   if not staff or not owner_role then raise exception 'TALENT_FORBIDDEN'; end if;
   if p_action='integration_ack' then
     if length(coalesce(p_input->>'deliveryReference','')) not between 1 and 500 then raise exception 'TALENT_INVALID_INPUT'; end if;
     update talent_private.hiring_outbox set delivered_at=now(),delivery_reference=p_input->>'deliveryReference'
      where id=(p_input->>'eventId')::uuid and organization_id=p_org and client_id=p_client and delivered_at is null;
     return jsonb_build_object('acknowledged',found);
   end if;
   return coalesce((select jsonb_agg(to_jsonb(x)) from (select o.id,o.event_id,o.organization_id,o.client_id,o.vacancy_id,o.topic,o.payload from talent_private.hiring_outbox o
    where o.organization_id=p_org and o.client_id=p_client and o.delivered_at is null order by o.id limit 100) x),'[]');
 end if;
 if p_action='list' then
   return coalesce((select jsonb_agg(jsonb_build_object('vacancyId',hr.vacancy_id,'title',v.title,'status',v.status,'cancelled',hr.cancelled))
    from talent_private.hiring_rooms hr join public.talent_vacancies v on v.organization_id=hr.organization_id and v.client_id=hr.client_id and v.id=hr.vacancy_id
    where hr.organization_id=p_org and hr.client_id=p_client),'[]');
 end if;
 select * into r from talent_private.hiring_rooms where organization_id=p_org and client_id=p_client and vacancy_id=p_vacancy for update;
 if not found or not exists(select 1 from public.talent_vacancies where organization_id=p_org and client_id=p_client and id=p_vacancy)
 then raise exception 'TALENT_NOT_FOUND'; end if;
 if p_action in ('read','export') then
   if p_action='export' and not r.export_allowed then raise exception 'TALENT_FORBIDDEN'; end if;
   select jsonb_build_object('vacancyId',r.vacancy_id,'clientId',r.client_id,'version',r.version,'cancelled',r.cancelled,
    'exportAllowed',r.export_allowed,'canPlace',staff and owner_role,'role',case when staff then 'staff' else member_role end,'approvers',r.primary_approvers,
    'title',(select title from public.talent_vacancies where id=p_vacancy),
    'status',(select status from public.talent_vacancies where id=p_vacancy),
    'candidates',coalesce((select jsonb_agg(jsonb_build_object('applicationId',a.id,'stage',a.stage,'profile',pub.profile,
      'lists',(select coalesce(jsonb_agg(l.label),'[]') from talent_private.hiring_lists l join public.talent_shortlist_items si on si.shortlist_id=l.shortlist_id where si.application_id=a.id),
      'interviews',(select coalesce(jsonb_agg(to_jsonb(i)-'organization_id'),'[]') from public.talent_interviews i where i.application_id=a.id),
      'offers',(select coalesce(jsonb_agg(to_jsonb(o)-'organization_id'),'[]') from public.talent_offers o where o.application_id=a.id),
      'placements',(select coalesce(jsonb_agg(to_jsonb(pl)-'organization_id'-'fee_cents'),'[]') from public.talent_placements pl where pl.application_id=a.id),
      'warranties',(select coalesce(jsonb_agg((to_jsonb(w)-'organization_id')||jsonb_build_object('status',case when w.status='active' and w.ends_on<current_date then 'expired' else w.status end)),'[]') from public.talent_warranties w join public.talent_placements pl on pl.id=w.placement_id where pl.application_id=a.id)))
      from talent_private.hiring_publications pub join public.talent_applications a on a.id=pub.application_id
      where pub.organization_id=p_org and pub.vacancy_id=p_vacancy and not pub.revoked and exists
       (select 1 from public.talent_consent_state c where c.organization_id=p_org and c.candidate_id=a.candidate_id and c.purpose='sharing_with_client' and c.granted)), '[]'),
    'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'actor',e.actor_id,'applicationId',e.application_id,'payload',e.payload,'at',e.occurred_at,'version',e.version) order by e.version)
      from talent_private.hiring_events e where e.vacancy_id=p_vacancy and (e.application_id is null or exists
       (select 1 from talent_private.hiring_publications pub join public.talent_applications a on a.id=pub.application_id
        join public.talent_consent_state c on c.organization_id=a.organization_id and c.candidate_id=a.candidate_id and c.purpose='sharing_with_client' and c.granted
        where pub.application_id=e.application_id and pub.vacancy_id=p_vacancy and not pub.revoked))), '[]')) into result;
   return result;
 end if;
 if member_role='viewer' and not staff then raise exception 'TALENT_FORBIDDEN'; end if;
 if (select count(*) from talent_private.hiring_events where actor_id=p_actor and occurred_at>now()-interval '1 minute')>=120 then raise exception 'TALENT_INVALID_INPUT'; end if;
 request := (p_input->>'requestId')::uuid;
 if request is null then raise exception 'TALENT_INVALID_INPUT'; end if;
 select * into prior from talent_private.hiring_events where vacancy_id=p_vacancy and request_id=request;
 if found then
   if prior.actor_id<>p_actor or prior.kind<>p_action or (prior.payload-'contract')<>(p_input-'requestId'-'expectedVersion') then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
   return jsonb_build_object('version',prior.version,'replay',true);
 end if;
 if (p_input->>'expectedVersion')::integer is distinct from r.version then raise exception 'TALENT_VERSION_CONFLICT'; end if;
 if r.cancelled then raise exception 'TALENT_INVALID_TRANSITION'; end if;
 application := nullif(p_input->>'applicationId','')::uuid;
 if application is not null then
   select * into app from public.talent_applications where organization_id=p_org and vacancy_id=p_vacancy and id=application for update;
   if not found then raise exception 'TALENT_NOT_FOUND'; end if;
   if p_action<>'publish' and (not exists(select 1 from talent_private.hiring_publications where application_id=application and vacancy_id=p_vacancy and not revoked)
    or not exists(select 1 from public.talent_consent_state where organization_id=p_org and candidate_id=app.candidate_id and purpose='sharing_with_client' and granted))
   then raise exception 'TALENT_FORBIDDEN'; end if;
 end if;
 body := p_input-'requestId'-'expectedVersion';
 if p_action='publish' then
   if not staff or application is null then raise exception 'TALENT_FORBIDDEN'; end if;
   if not exists(select 1 from public.talent_consent_state where organization_id=p_org and candidate_id=app.candidate_id and purpose='sharing_with_client' and granted)
    or jsonb_typeof(p_input->'profile') is distinct from 'object' then raise exception 'TALENT_FORBIDDEN'; end if;
   insert into talent_private.hiring_publications values(p_org,p_vacancy,application,p_input->'profile',false)
    on conflict(application_id) do update set profile=excluded.profile,revoked=false;
 elsif p_action='revoke' then
   if not staff then raise exception 'TALENT_FORBIDDEN'; end if;
   update talent_private.hiring_publications set revoked=true where application_id=application;
 elsif p_action in ('comment','message','assessment_request','incident','negotiation','evaluation','shortlist','approval') then
   if application is null or length(coalesce(p_input->>'text','')) not between 1 and 2000 then raise exception 'TALENT_INVALID_INPUT'; end if;
   if p_action='approval' and (not p_actor=any(r.primary_approvers) or member_role is distinct from 'approver') then raise exception 'TALENT_FORBIDDEN'; end if;
   if p_action='approval' and (p_input->>'decision' not in ('approve','reject') or not exists
    (select 1 from public.talent_offers where organization_id=p_org and application_id=application and id=(p_input->>'offerId')::uuid and status='draft')) then raise exception 'TALENT_INVALID_INPUT'; end if;
   if p_action='evaluation' and ((p_input->>'score')::numeric not between 0 and 100 or nullif(p_input->>'competency','') is null) then raise exception 'TALENT_INVALID_INPUT'; end if;
   if p_action='shortlist' then
     if p_input->>'list' not in ('shortlist','terna') or p_input->>'list' is null then raise exception 'TALENT_INVALID_INPUT'; end if;
     select shortlist_id into list_id from talent_private.hiring_lists where vacancy_id=p_vacancy and label=p_input->>'list';
     if list_id is null then
       insert into public.talent_shortlists(organization_id,vacancy_id,status) values(p_org,p_vacancy,'sent') returning id into list_id;
       insert into talent_private.hiring_lists values(p_org,p_vacancy,p_input->>'list',list_id);
     end if;
     if not exists(select 1 from public.talent_shortlist_items where shortlist_id=list_id and application_id=application) then
       select count(*) into list_count from public.talent_shortlist_items where shortlist_id=list_id;
       if p_input->>'list'='terna' and list_count>=3 then raise exception 'TALENT_INVALID_INPUT'; end if;
       insert into public.talent_shortlist_items(organization_id,shortlist_id,application_id,position) values(p_org,list_id,application,list_count+1);
     end if;
   end if;
 elsif p_action='interview' then
   if application is null or (p_input->>'scheduledAt')::timestamptz<=now() or (p_input->>'duration')::integer not between 15 and 240
    or p_input->>'scheduledAt' is null or p_input->>'duration' is null then raise exception 'TALENT_INVALID_INPUT'; end if;
   insert into public.talent_interviews(organization_id,application_id,kind,scheduled_at,duration_minutes)
    values(p_org,application,'client',(p_input->>'scheduledAt')::timestamptz,(p_input->>'duration')::integer);
 elsif p_action='cancel_interview' then
   update public.talent_interviews set status='cancelled' where organization_id=p_org and application_id=application and id=(p_input->>'interviewId')::uuid and status='scheduled';
   if not found then raise exception 'TALENT_INVALID_TRANSITION'; end if;
 elsif p_action='offer' then
   if not staff or application is null or app.stage<>'offer' then raise exception 'TALENT_FORBIDDEN'; end if;
   insert into public.talent_offers(organization_id,application_id,salary_cents,currency,start_date,expires_at,status)
    values(p_org,application,(p_input->>'salaryCents')::bigint,p_input->>'currency',(p_input->>'startDate')::date,(p_input->>'expiresAt')::timestamptz,'draft');
 elsif p_action in ('send_offer','accept_offer','decline_offer','withdraw_offer') then
   if not staff then raise exception 'TALENT_FORBIDDEN'; end if;
   select * into offer_row from public.talent_offers where organization_id=p_org and application_id=application and id=(p_input->>'offerId')::uuid for update;
   if not found then raise exception 'TALENT_NOT_FOUND'; end if;
   if p_action='send_offer' and (offer_row.expires_at is null or offer_row.expires_at<=now() or offer_row.start_date is null or offer_row.salary_cents<=0) then raise exception 'TALENT_INVALID_INPUT'; end if;
   if p_action='send_offer' and (cardinality(r.primary_approvers)=0 or exists(select 1 from unnest(r.primary_approvers) approver where not exists
    (select 1 from talent_private.hiring_events e where e.vacancy_id=p_vacancy and e.application_id=application and e.actor_id=approver and e.kind='approval'
     and e.payload->>'offerId'=offer_row.id::text and e.payload->>'decision'='approve' and e.version=(select max(e2.version) from talent_private.hiring_events e2
      where e2.application_id=application and e2.actor_id=approver and e2.kind='approval' and e2.payload->>'offerId'=offer_row.id::text)))) then raise exception 'TALENT_FORBIDDEN'; end if;
   if (p_action='send_offer' and offer_row.status<>'draft') or (p_action in ('accept_offer','decline_offer') and
     (offer_row.status<>'sent' or offer_row.expires_at<=now() or length(coalesce(p_input->>'responseReference',''))<1))
     or (p_action='withdraw_offer' and offer_row.status not in ('draft','sent')) then raise exception 'TALENT_INVALID_TRANSITION'; end if;
   update public.talent_offers set status=case p_action when 'send_offer' then 'sent' when 'accept_offer' then 'accepted' when 'decline_offer' then 'declined' else 'withdrawn' end,
    responded_at=case when p_action in ('accept_offer','decline_offer') then now() else null end where id=offer_row.id;
   if p_action='accept_offer' then
     update public.talent_offers set status='withdrawn' where organization_id=p_org and application_id=application and id<>offer_row.id and status in ('draft','sent');
   end if;
 elsif p_action='placement' then
   if not staff or not owner_role then raise exception 'TALENT_FORBIDDEN'; end if;
   select * into offer_row from public.talent_offers where organization_id=p_org and application_id=application and id=(p_input->>'offerId')::uuid and status='accepted';
   if not found or (p_input->>'startDate')::date>current_date then raise exception 'TALENT_INVALID_TRANSITION'; end if;
   terms:=r.contract;
   if length(coalesce(terms->>'signedReference',''))=0 or terms->>'verifiedBy' is null or terms->>'feeBps' is null or terms->>'minimumFeeCents' is null
    or terms->>'plan' is null or terms->>'plan' not in ('Essential','Professional','Executive')
    or (terms->>'feeBps')::integer not between 0 and 10000 or (terms->>'minimumFeeCents')::bigint<0
    or (p_input->>'feeCents')::bigint is distinct from greatest(ceil(offer_row.salary_cents::numeric*12*(terms->>'feeBps')::integer/10000)::bigint,(terms->>'minimumFeeCents')::bigint)
    then raise exception 'TALENT_FORBIDDEN'; end if;
   insert into public.talent_placements(organization_id,application_id,offer_id,start_date,fee_cents,currency)
    values(p_org,application,offer_row.id,(p_input->>'startDate')::date,(p_input->>'feeCents')::bigint,offer_row.currency);
   perform set_config('request.jwt.claim.sub',p_actor::text,true);
   update public.talent_applications set stage='hired',last_request_id=request where id=application;
 elsif p_action in ('activate_warranty','claim_warranty','cancel_placement') then
   if not owner_role or not staff then raise exception 'TALENT_FORBIDDEN'; end if;
   select * into placement from public.talent_placements where organization_id=p_org and application_id=application and id=(p_input->>'placementId')::uuid for update;
   if not found or placement.status<>'active' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
   terms:=r.contract;
   if p_action='activate_warranty' then
     if terms is null or terms->>'plan' is null or terms->>'plan' not in ('Essential','Professional','Executive') or length(coalesce(terms->>'signedReference',''))=0
      or terms->>'verifiedBy' is null or (terms->>'days')::integer not between 1 and 730
      or (terms->>'paidOnTime')::boolean is distinct from true or terms->>'days' is null or terms->>'exclusions' is null
      or (terms->>'maxReplacements')::integer is distinct from 1 or jsonb_typeof(terms->'eligibleReasons') is distinct from 'array' or jsonb_typeof(terms->'exclusions') is distinct from 'array'
      or placement.start_date+(terms->>'days')::integer<current_date then raise exception 'TALENT_FORBIDDEN'; end if;
     insert into public.talent_warranties(organization_id,placement_id,ends_on) values(p_org,placement.id,placement.start_date+(terms->>'days')::integer);
     body:=body||jsonb_build_object('contract',terms);
   elsif p_action='claim_warranty' then
     -- A claim is a review request, NEVER an automatic replacement promise.
     select e.payload->'contract' into terms from talent_private.hiring_events e where e.vacancy_id=p_vacancy and e.kind='activate_warranty'
       and e.payload->>'placementId'=placement.id::text order by e.version desc limit 1;
     if not coalesce(terms->'eligibleReasons' ? (p_input->>'reason'),false) or coalesce(terms->'exclusions' ? (p_input->>'reason'),true)
      or (terms->>'paidOnTime')::boolean is distinct from true or (r.contract->>'paidOnTime')::boolean is distinct from true then raise exception 'TALENT_FORBIDDEN'; end if;
     update public.talent_warranties set status='claimed',claimed_at=now(),claim_reason=p_input->>'text'
      where placement_id=placement.id and status='active' and ends_on>=current_date and length(coalesce(p_input->>'text','')) between 1 and 2000;
     if not found then raise exception 'TALENT_INVALID_TRANSITION'; end if;
   else
     update public.talent_placements set status='closed' where id=placement.id;
     update public.talent_warranties set status='void' where placement_id=placement.id and status in ('active','claimed');
   end if;
 elsif p_action='cancel_room' then
   if not staff then raise exception 'TALENT_FORBIDDEN'; end if;
   if exists(select 1 from public.talent_placements pl join public.talent_applications a on a.id=pl.application_id where a.vacancy_id=p_vacancy and pl.status='active') then raise exception 'TALENT_INVALID_TRANSITION'; end if;
   update talent_private.hiring_rooms set cancelled=true where vacancy_id=p_vacancy;
   update public.talent_offers set status='withdrawn' where application_id in(select id from public.talent_applications where vacancy_id=p_vacancy) and status in ('draft','sent');
   update public.talent_interviews set status='cancelled' where application_id in(select id from public.talent_applications where vacancy_id=p_vacancy) and status='scheduled';
 else raise exception 'TALENT_INVALID_INPUT'; end if;
 next_version:=r.version+1;
 update talent_private.hiring_rooms set version=next_version where vacancy_id=p_vacancy;
 insert into talent_private.hiring_events(organization_id,vacancy_id,application_id,actor_id,kind,payload,request_id,version)
 values(p_org,p_vacancy,application,p_actor,p_action,body,request,next_version) returning id into event_id;
 insert into talent_private.hiring_outbox(event_id,organization_id,client_id,vacancy_id,topic,payload)
 values(event_id,p_org,p_client,p_vacancy,'talent.hiring.'||p_action,jsonb_build_object('contractVersion','1.0.0','eventId',event_id,'applicationId',application));
 return jsonb_build_object('version',next_version,'replay',false);
end $$;
revoke all on function public.talent_hiring_v1(uuid,uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.talent_hiring_v1(uuid,uuid,uuid,uuid,text,jsonb) to service_role;
commit;
