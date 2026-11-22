-- Production precondition: exactly one platform owner exists (fictitious QA user).
insert into auth.users(id,email) values ('00000000-0000-4000-8000-0000000000aa','owner.qa@example.invalid') on conflict do nothing;
update public.profiles set role='owner' where id='00000000-0000-4000-8000-0000000000aa';
