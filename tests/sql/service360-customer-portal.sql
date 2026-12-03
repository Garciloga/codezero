begin;

update auth.users set email = 'portal-fixture@example.test', email_confirmed_at = null
where id = '20000000-0000-4000-8000-000000000005';

do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  admin constant text := '20000000-0000-4000-8000-000000000001';
  visitor constant text := '20000000-0000-4000-8000-000000000005';
  other constant text := '20000000-0000-4000-8000-000000000006';
  customer uuid;
  ticket uuid;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', admin, true);
  customer := (public.service360_save_customer(org,null,null,'Portal fixture',null,'portal-fixture@example.test',null,null)->>'id')::uuid;
  insert into public.service360_tickets(organization_id,subject,description) values
    (org,'Portal case','Private contents') returning id into ticket;
  perform public.service360_link_customer(org,ticket,customer,null);
  if public.service360_set_portal_access(org,customer,1,true) <> 'invalid' then raise exception 'Unverified access'; end if;

  reset role;
  update auth.users set email_confirmed_at=now() where id=visitor::uuid;
  set local role authenticated;
  if public.service360_set_portal_access(org,customer,2,true) <> 'conflict' then raise exception 'Stale grant'; end if;
  if public.service360_set_portal_access(org,customer,1,true) <> 'saved' then raise exception 'Could not grant access'; end if;

  perform set_config('request.jwt.claim.sub', other, true);
  if exists (select 1 from public.service360_portal_cases()) then raise exception 'Access crossed accounts'; end if;
  perform set_config('request.jwt.claim.sub', visitor, true);
  if (select count(*) from public.service360_portal_cases()) <> 1 or
    not exists (select 1 from public.service360_portal_cases() p where p.ticket_id=ticket and p.status='open')
    then raise exception 'Missing scoped case'; end if;
  begin
    perform public.service360_set_portal_access(org,customer,1,false);
    raise exception 'Visitor could administer grants';
  exception when insufficient_privilege then null;
  end;

  reset role;
  update auth.users set email='changed-fixture@example.test' where id=visitor::uuid;
  set local role authenticated;
  if exists (select 1 from public.service360_portal_cases()) then raise exception 'Old email retained access'; end if;
  reset role;
  update auth.users set email='portal-fixture@example.test' where id=visitor::uuid;
  set local role authenticated;

  perform set_config('request.jwt.claim.sub', admin, true);
  if public.service360_set_portal_access(org,customer,1,false) <> 'saved' then raise exception 'Could not revoke'; end if;
  perform set_config('request.jwt.claim.sub', visitor, true);
  if exists (select 1 from public.service360_portal_cases()) then raise exception 'Revocation failed'; end if;
end
$$;
rollback;
