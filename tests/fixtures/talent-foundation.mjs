// Deterministic fixtures for the talent foundation. Two tenants (A, B) with every role.
export const uuid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const ORG_A = uuid(1), ORG_B = uuid(2);
export const users = {
  ownerA: uuid(11), recruiterA: uuid(12), hmA: uuid(13), hmA2: uuid(14), candidateA: uuid(15), learnerA: uuid(16),
  ownerB: uuid(21), recruiterB: uuid(22), candidateB: uuid(25), outsider: uuid(99),
};
export const ids = {
  clientA: uuid(101), clientB: uuid(201),
  vacancyA: uuid(111), vacancyA2: uuid(112), vacancyB: uuid(211),
  candA: uuid(121), candA2: uuid(122), candB: uuid(221),
  appA: uuid(131), appA2: uuid(132), appB: uuid(231),
};

// Minimal stand-in for the validated workspace baseline (auth + organizations + profiles).
export const BASELINE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create table public.profiles(id uuid primary key references auth.users(id), status text not null default 'active');
create table public.organizations(id uuid primary key default gen_random_uuid(), name text not null, active boolean not null default true);
create table public.organization_memberships(organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade, role text not null, active boolean not null default true,
  primary key(organization_id, user_id));
grant select on public.profiles to authenticated, service_role;
grant all on public.organizations, public.organization_memberships to service_role;
`;

export function seedSql() {
  const u = users;
  const all = Object.values(u);
  const member = (org, user, wsRole) => `('${org}','${user}','${wsRole}')`;
  return `
insert into auth.users(id, raw_user_meta_data) values ${all.map((id) => `('${id}', '{"talent_role":"owner"}')`).join(',')};
insert into public.profiles(id) select id from auth.users;
insert into public.organizations(id, name) values ('${ORG_A}','Tenant A'),('${ORG_B}','Tenant B');
insert into public.organization_memberships(organization_id, user_id, role) values
 ${[member(ORG_A,u.ownerA,'owner'),member(ORG_A,u.recruiterA,'manager'),member(ORG_A,u.hmA,'manager'),member(ORG_A,u.hmA2,'manager'),member(ORG_A,u.learnerA,'learner'),
    member(ORG_B,u.ownerB,'owner'),member(ORG_B,u.recruiterB,'manager')].join(',')};
insert into talent_private.member_roles(organization_id, user_id, role) values
 ('${ORG_A}','${u.ownerA}','owner'),('${ORG_A}','${u.recruiterA}','recruiter'),('${ORG_A}','${u.hmA}','hiring_manager'),('${ORG_A}','${u.hmA2}','hiring_manager'),
 ('${ORG_B}','${u.ownerB}','owner'),('${ORG_B}','${u.recruiterB}','recruiter');
insert into public.talent_clients(id, organization_id, name) values ('${ids.clientA}','${ORG_A}','Cliente A'),('${ids.clientB}','${ORG_B}','Cliente B');
insert into public.talent_vacancies(id, organization_id, client_id, title, status) values
 ('${ids.vacancyA}','${ORG_A}','${ids.clientA}','Backend','open'),('${ids.vacancyA2}','${ORG_A}','${ids.clientA}','Data','open'),
 ('${ids.vacancyB}','${ORG_B}','${ids.clientB}','Ventas','open');
insert into public.talent_vacancy_members(organization_id, vacancy_id, user_id) values ('${ORG_A}','${ids.vacancyA}','${u.hmA}'),('${ORG_A}','${ids.vacancyA2}','${u.hmA2}');
insert into public.talent_candidates(id, organization_id, full_name, email) values
 ('${ids.candA}','${ORG_A}','Ana','ana@example.test'),('${ids.candA2}','${ORG_A}','Beto','beto@example.test'),('${ids.candB}','${ORG_B}','Caro','caro@example.test');
insert into talent_private.candidate_links(organization_id, candidate_id, user_id) values
 ('${ORG_A}','${ids.candA}','${u.candidateA}'),('${ORG_B}','${ids.candB}','${u.candidateB}');
insert into public.talent_applications(id, organization_id, vacancy_id, candidate_id) values
 ('${ids.appA}','${ORG_A}','${ids.vacancyA}','${ids.candA}'),('${ids.appA2}','${ORG_A}','${ids.vacancyA2}','${ids.candA2}'),
 ('${ids.appB}','${ORG_B}','${ids.vacancyB}','${ids.candB}');
insert into public.talent_assessments(organization_id, application_id, author_id, competency, score, notes) values
 ('${ORG_A}','${ids.appA}','${u.recruiterA}','sql',80,'internal note');
insert into public.talent_evidence(organization_id, application_id, kind, candidate_visible) values
 ('${ORG_A}','${ids.appA}','cv',true),('${ORG_A}','${ids.appA}','note',false);
insert into public.talent_offers(organization_id, application_id, status, salary_cents) values
 ('${ORG_A}','${ids.appA}','draft',100);
insert into public.talent_subscriptions(organization_id, plan, status) values ('${ORG_A}','growth','active'),('${ORG_B}','starter','active');
`;
}
