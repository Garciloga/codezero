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
  no_brand_ticket uuid;
  brand uuid;
  article uuid;
  document constant uuid := '42000000-0000-4000-8000-000000000499';
  encoded constant text := encode(convert_to('%PDF-fixture','UTF8'),'base64');
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', admin, true);
  customer := (public.service360_save_customer(org,null,null,'Portal fixture',null,'portal-fixture@example.test',null,null)->>'id')::uuid;
  insert into public.service360_brands(organization_id,name) values (org,'Portal fixture brand') returning id into brand;
  insert into public.service360_tickets(organization_id,brand_id,subject,description) values
    (org,brand,'Portal case','Private contents') returning id into ticket;
  insert into public.service360_tickets(organization_id,subject,description) values
    (org,'Portal case without brand','Private contents') returning id into no_brand_ticket;
  perform public.service360_link_customer(org,ticket,customer,null);
  perform public.service360_link_customer(org,no_brand_ticket,customer,null);
  if public.service360_save_portal_article(org,null,null,'Published help','Public-facing text',true) <> 'saved'
    or public.service360_save_portal_article(org,null,null,'Draft help','Draft text',false) <> 'saved'
    then raise exception 'Could not save portal articles'; end if;
  select id into article from public.service360_portal_articles where organization_id=org and published;
  if public.service360_save_portal_article(org,article,2,'Stale edit','Stale text',true) <> 'conflict'
    then raise exception 'Stale article edit accepted'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if public.service360_save_portal_article('30000000-0000-4000-8000-000000000002',null,null,'Other org','Foreign article',true) <> 'saved'
    then raise exception 'Could not save other company fixture'; end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  if (select count(*) from public.service360_staff_knowledge(org,ticket,'help')) <> 1
    or exists (select 1 from public.service360_staff_knowledge(org,gen_random_uuid(),'help'))
    then raise exception 'Staff knowledge omitted or exposed the wrong article'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_staff_knowledge(org,ticket,'help'))
    then raise exception 'Foreign staff saw articles'; end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  if public.service360_set_portal_access(org,customer,1,true) <> 'invalid' then raise exception 'Unverified access'; end if;

  reset role;
  update auth.users set email_confirmed_at=now() where id=visitor::uuid;
  set local role authenticated;
  if public.service360_set_portal_access(org,customer,2,true) <> 'conflict' then raise exception 'Stale grant'; end if;
  if public.service360_set_portal_access(org,customer,1,true) <> 'saved' then raise exception 'Could not grant access'; end if;

  if not public.service360_share_portal_document(org,ticket,customer,document,'fixture.pdf',encoded) or
    not public.service360_share_portal_document(org,ticket,customer,document,'fixture.pdf',encoded) or
    public.service360_share_portal_document(org,ticket,customer,gen_random_uuid(),'bad.pdf','dGV4dCBmaWxl')
    then raise exception 'Document validation failed'; end if;

  if not public.service360_customer_portal_active(org,customer) then raise exception 'Verified grant not visible to supervisor'; end if;
  perform set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
  if public.service360_customer_portal_active(org,customer) then raise exception 'Foreign supervisor saw grant'; end if;
  perform set_config('request.jwt.claim.sub', other, true);
  if exists (select 1 from public.service360_portal_cases()) or exists (select 1 from public.service360_list_portal_articles())
    then raise exception 'Access crossed accounts'; end if;
  if exists(select 1 from public.service360_download_portal_document(document)) then raise exception 'Foreign download'; end if;
  perform set_config('request.jwt.claim.sub', visitor, true);
  if (select count(*) from public.service360_portal_documents()) <> 1 or
    not exists(select 1 from public.service360_download_portal_document(document) d where d.payload=encoded)
    then raise exception 'Authorized document is unavailable'; end if;
  if (select count(*) from public.service360_portal_cases()) <> 2 or
    not exists (select 1 from public.service360_portal_cases() p
      where p.ticket_id=ticket and p.status='open' and p.brand_name='Portal fixture brand') or
    not exists (select 1 from public.service360_portal_cases() p where p.ticket_id=no_brand_ticket and p.brand_name is null)
    then raise exception 'Missing scoped case'; end if;
  if (select count(*) from public.service360_search_portal_articles('PUBLIC-FACING')) <> 1 or
    (select count(*) from public.service360_search_portal_articles('  Published help  ')) <> 1 or
    exists (select 1 from public.service360_search_portal_articles('Draft')) or
    exists (select 1 from public.service360_search_portal_articles('Foreign article')) or
    exists (select 1 from public.service360_search_portal_articles('%')) or
    exists (select 1 from public.service360_search_portal_articles(repeat('x',121))) then
    raise exception 'Article search did not preserve scope and literal matching';
  end if;
  if (select count(*) from public.service360_list_portal_articles()) <> 1 or
    not exists (select 1 from public.service360_list_portal_articles() a where a.article_id=article and a.title='Published help') or
    exists (select 1 from public.service360_portal_articles) then raise exception 'Portal article access is not scoped'; end if;
  begin
    perform public.service360_save_portal_article(org,article,1,'Attempt','Forbidden',true);
    raise exception 'Visitor could edit articles';
  exception when insufficient_privilege then null;
  end;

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
  if public.service360_link_customer(org,ticket,null,customer) <> 'saved' then raise exception 'Could not unlink ticket'; end if;
  perform set_config('request.jwt.claim.sub',visitor,true);
  if exists(select 1 from public.service360_download_portal_document(document)) then raise exception 'Unlinked download'; end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  if public.service360_link_customer(org,ticket,customer,null) <> 'saved' then raise exception 'Could not relink ticket'; end if;
  if not public.service360_remove_portal_document(org,ticket,document) then raise exception 'Could not remove file'; end if;
  perform set_config('request.jwt.claim.sub',visitor,true);
  if exists(select 1 from public.service360_download_portal_document(document)) then raise exception 'Removed download'; end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  if not public.service360_share_portal_document(org,ticket,customer,document,'fixture.pdf',encoded)
    then raise exception 'Could not replace file before testing revocation'; end if;
  if public.service360_save_portal_article(org,article,1,'Published help','Public-facing text',false) <> 'saved'
    then raise exception 'Could not withdraw article'; end if;
  perform set_config('request.jwt.claim.sub',visitor,true);
  if exists (select 1 from public.service360_list_portal_articles()) then raise exception 'Withdrawn article remains visible'; end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  if public.service360_set_portal_access(org,customer,1,false) <> 'saved' then raise exception 'Could not revoke'; end if;
  if public.service360_customer_portal_active(org,customer) then raise exception 'Revocation status is not reflected'; end if;
  perform set_config('request.jwt.claim.sub', visitor, true);
  if exists(select 1 from public.service360_download_portal_document(document)) then raise exception 'Revoked download'; end if;
  if exists (select 1 from public.service360_portal_cases()) then raise exception 'Revocation failed'; end if;
end
$$;
rollback;
