begin;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.service360_portal_articles(organization_id,title,body,published) values
  ('30000000-0000-4000-8000-000000000001','Published A','Visible A',true),
  ('30000000-0000-4000-8000-000000000001','Draft A','Private visible draft',false),
  ('30000000-0000-4000-8000-000000000002','Published B','Visible B',true);
insert into public.service360_tickets(organization_id,id,subject,description,external_channel_id,created_by)
values('30000000-0000-4000-8000-000000000001','37920000-0000-4000-8000-000000000001',
  'Suggestion fixture','Customer content','32000000-0000-4000-8000-000000000001',null);
set local role authenticated;
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  ticket constant uuid:='37920000-0000-4000-8000-000000000001';
begin
  if (select array_agg(body) from public.service360_staff_knowledge(org,ticket,'visible'))
      is distinct from array['Visible A']::text[]
    or exists(select 1 from public.service360_staff_knowledge(org,gen_random_uuid(),'visible'))
    or exists(select 1 from public.service360_staff_knowledge('30000000-0000-4000-8000-000000000002',ticket,'visible'))
    or exists(select 1 from public.service360_outbound_messages where ticket_id=ticket) then
    raise exception 'Evidence included drafts, foreign data, invalid ticket, or enqueued a reply';
  end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_staff_knowledge(org,ticket,'visible')) then
    raise exception 'Foreign admin obtained evidence';
  end if;
end $$;
reset role;
set local role anon;
do $$
begin
  perform public.service360_staff_knowledge(gen_random_uuid(),gen_random_uuid(),'visible');
  raise exception 'Anonymous caller could execute Nara evidence RPC';
exception when insufficient_privilege then null;
end $$;
rollback;
