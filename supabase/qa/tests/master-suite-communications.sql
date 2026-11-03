-- QA only. No committed announcements, receipts, preferences or notifications.
-- Real policies with an existing owner and a non-owner; entire transaction rolls back.
begin;
create temp table suite_qa_context as
 select (select id from public.profiles where role='owner' and status='active' limit 1) owner_id,
        (select id from public.profiles where role not in ('owner','admin') and status='active' limit 1) learner_id,
        gen_random_uuid() announcement_id;
grant select on suite_qa_context to authenticated;
do $$begin if exists(select 1 from suite_qa_context where owner_id is null or learner_id is null) then raise exception 'BLOCKED: missing QA owner or learner';end if;end$$;
select set_config('request.jwt.claim.sub',(select owner_id::text from suite_qa_context),true);
set local role authenticated;
insert into public.platform_announcements(id,author_id,title,body,kind,scope,state,priority,dismissible)
 select announcement_id,owner_id,'QA master suite — rollback','Synthetic transaction-only verification','operational','global','published',3,false from suite_qa_context;
do $$begin
 if (select count(*) from public.announcement_history where announcement_id=(select announcement_id from suite_qa_context))<>1 then raise exception 'FAIL: immutable history';end if;
end$$;
reset role;
select set_config('request.jwt.claim.sub',(select learner_id::text from suite_qa_context),true);
set local role authenticated;
do $$begin
 if (select count(*) from public.platform_announcements where id=(select announcement_id from suite_qa_context))<>1 then raise exception 'FAIL: audience';end if;
 begin perform target_users from public.platform_announcements;raise exception 'FAIL: audience identity disclosure';exception when insufficient_privilege then null;end;
 begin
  insert into public.platform_announcements(author_id,title,body,kind,scope) select learner_id,'Unauthorized','Must be rejected','operational','global' from suite_qa_context;
  raise exception 'FAIL: unauthorized publication accepted';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.announcement_receipts(announcement_id,user_id,dismissed) select announcement_id,learner_id,true from suite_qa_context;
  raise exception 'FAIL: non-dismissible announcement dismissed';
 exception when insufficient_privilege then null;end;
end$$;
insert into public.announcement_receipts(announcement_id,user_id) select announcement_id,learner_id from suite_qa_context;
insert into public.welcome_preferences(user_id,hidden) select learner_id,true from suite_qa_context
 on conflict(user_id) do update set hidden=true;
do $$begin
 if not (select hidden from public.welcome_preferences where user_id=auth.uid()) then raise exception 'FAIL: persistence';end if;
end$$;
reset role;
rollback;
select 'PASS: real QA RLS publication, audience, immutable audit, critical dismissal protection, receipts and preference persistence; transaction rolled back' as result;
