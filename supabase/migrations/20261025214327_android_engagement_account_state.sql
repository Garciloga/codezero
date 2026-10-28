-- F12 account continuity: additive, account-owned state. No expiry, pruning job or remote execution.
-- Reuses profiles, organization membership, mobile_devices, inbox and the existing push outbox.
create table public.mobile_study_accounts (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 revision bigint not null default 0 check(revision>=0),
 settings jsonb not null default '{"goal":1,"timeZone":"UTC","dailyHour":18,"dailyMinute":0,"riskHour":21,"riskMinute":0,"enabled":false,"mutedUntil":0}',
 updated_at timestamptz not null default now()
);
create table public.mobile_study_journal (
 sequence bigint generated always as identity primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 id uuid not null, kind text not null check(kind in('study','reflection','settings','checkpoint')),
 scope text not null check(scope='personal' or scope ~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'),
 day date not null, occurred_at timestamptz not null, body jsonb not null,
 outcome text not null check(outcome in('applied','conflict')),
 created_at timestamptz not null default now(), unique(user_id,id),
 check(jsonb_typeof(body)='object' and octet_length(body::text)<=120000)
);
create index mobile_study_journal_history on public.mobile_study_journal(user_id,kind,sequence desc);
create index mobile_study_journal_days on public.mobile_study_journal(user_id,day) where kind in('study','reflection');
create table public.mobile_study_checkpoints (
 user_id uuid not null references public.profiles(id) on delete cascade,
 scope text not null, item text not null, revision bigint not null check(revision>0), sequence bigint not null,
 body jsonb not null, updated_at timestamptz not null default now(), primary key(user_id,scope,item)
);
alter table public.mobile_study_accounts enable row level security;
alter table public.mobile_study_journal enable row level security;
alter table public.mobile_study_checkpoints enable row level security;
revoke all on public.mobile_study_accounts,public.mobile_study_journal,public.mobile_study_checkpoints from public,anon,authenticated;
grant select on public.mobile_study_accounts,public.mobile_study_journal,public.mobile_study_checkpoints to authenticated;
grant all on public.mobile_study_accounts,public.mobile_study_journal,public.mobile_study_checkpoints to service_role;
grant usage,select on sequence public.mobile_study_journal_sequence_seq to service_role;
-- Invoker helper: membership is checked under the reader's RLS, never by trusting JWT user_metadata.
create function public.mobile_study_scope(p_user uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null) and
 (p_scope='personal' or exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  where m.user_id=p_user and m.organization_id::text=p_scope and m.active and o.active))
$$;
revoke all on function public.mobile_study_scope(uuid,text) from public,anon;
grant execute on function public.mobile_study_scope(uuid,text) to authenticated,service_role;
create policy mobile_study_own_account on public.mobile_study_accounts for select to authenticated
 using(user_id=(select auth.uid()) and public.mobile_study_scope(user_id,'personal'));
create policy mobile_study_own_journal on public.mobile_study_journal for select to authenticated
 using(user_id=(select auth.uid()) and public.mobile_study_scope(user_id,scope));
create policy mobile_study_own_checkpoint on public.mobile_study_checkpoints for select to authenticated
 using(user_id=(select auth.uid()) and public.mobile_study_scope(user_id,scope));

create function public.mobile_study_snapshot() returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare u uuid:=auth.uid(); a public.mobile_study_accounts;
begin
 if u is null or not public.mobile_study_scope(u,'personal') then raise exception 'FORBIDDEN';end if;
 select * into a from public.mobile_study_accounts where user_id=u;
 return jsonb_build_object('revision',coalesce(a.revision,0),
 'settings',coalesce(a.settings,'{"goal":1,"timeZone":"UTC","dailyHour":18,"dailyMinute":0,"riskHour":21,"riskMinute":0,"enabled":false,"mutedUntil":0}'::jsonb),
 'days',coalesce((select jsonb_object_agg(d.day::text,d.n) from (select day,count(*) n from public.mobile_study_journal where user_id=u and kind in('study','reflection') and outcome='applied' group by day) d),'{}'::jsonb),
 'microAnswers',coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'sequence',j.sequence,'scope',j.scope,'at',(extract(epoch from j.occurred_at)*1000)::bigint,'text',j.body->>'text') order by j.sequence desc)
  from(select * from public.mobile_study_journal where user_id=u and kind='reflection' order by sequence desc limit 100) j),'[]'::jsonb),
 'checkpoints',coalesce((select jsonb_agg(jsonb_build_object('scope',c.scope,'item',c.item,'revision',c.revision,'body',c.body,'sequence',c.sequence,'updatedAt',c.updated_at) order by c.sequence desc) from public.mobile_study_checkpoints c where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.mobile_study_snapshot() from public,anon;
grant execute on function public.mobile_study_snapshot() to authenticated;

-- Only the authenticated HTTP adapter can supply p_actor. Entire batch is atomic; UUID replay is exact.
create function public.mobile_study_apply(p_actor uuid,p_events jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare e jsonb;b jsonb;s jsonb;a public.mobile_study_accounts;c public.mobile_study_checkpoints;prior public.mobile_study_journal;
 v_id uuid;v_sequence bigint;v_scope text;v_kind text;v_day date;v_at timestamptz;v_outcome text;result jsonb:='[]';
begin
 if p_actor is null or not public.mobile_study_scope(p_actor,'personal') then raise exception 'FORBIDDEN';end if;
 if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>20 or octet_length(p_events::text)>300000 then raise exception 'INVALID_BATCH';end if;
 perform pg_advisory_xact_lock(hashtextextended('mobile-study:'||p_actor::text,0));
 insert into public.mobile_study_accounts(user_id) values(p_actor) on conflict do nothing;
 for e in select value from jsonb_array_elements(p_events) loop
  if jsonb_typeof(e)<>'object' or (select array_agg(k order by k) from jsonb_object_keys(e) k)is distinct from array['at','body','day','id','kind','scope'] then raise exception 'INVALID_EVENT';end if;
  v_id:=(e->>'id')::uuid;v_scope:=e->>'scope';v_kind:=e->>'kind';v_day:=(e->>'day')::date;v_at:=to_timestamp((e->>'at')::numeric/1000);b:=e->'body';
  if v_id is null or v_kind not in('study','reflection','settings','checkpoint') or jsonb_typeof(b)<>'object' or octet_length(b::text)>120000 or
   not public.mobile_study_scope(p_actor,v_scope) or v_at<'2000-01-01'::timestamptz or v_at>'2100-01-01'::timestamptz then raise exception 'INVALID_EVENT';end if;
  select * into prior from public.mobile_study_journal where user_id=p_actor and id=v_id;
  if found then
   if prior.kind<>v_kind or prior.scope<>v_scope or prior.day<>v_day or prior.occurred_at<>v_at or prior.body<>b then raise exception 'REQUEST_CONFLICT';end if;
   result:=result||jsonb_build_array(jsonb_build_object('id',v_id,'outcome',prior.outcome,'replayed',true));continue;
  end if;
  v_sequence:=nextval('public.mobile_study_journal_sequence_seq');
  v_outcome:='applied';
  if v_kind='settings' then
   s:=b->'settings';
   if v_scope<>'personal' or (select array_agg(k order by k) from jsonb_object_keys(b) k)is distinct from array['baseRevision','settings'] or
    jsonb_typeof(s)<>'object' or (select array_agg(k order by k) from jsonb_object_keys(s) k)is distinct from array['dailyHour','dailyMinute','enabled','goal','mutedUntil','riskHour','riskMinute','timeZone'] or
    (s->>'goal')::int not between 1 and 5 or (s->>'dailyHour')::int not between 0 and 23 or (s->>'riskHour')::int not between 0 and 23 or
    (s->>'dailyMinute')::int not between 0 and 59 or (s->>'riskMinute')::int not between 0 and 59 or jsonb_typeof(s->'enabled')<>'boolean' or
    (s->>'mutedUntil')::bigint<0 or not exists(select 1 from pg_catalog.pg_timezone_names where name=s->>'timeZone') then raise exception 'INVALID_SETTINGS';end if;
   select * into a from public.mobile_study_accounts where user_id=p_actor for update;
   if a.revision<>(b->>'baseRevision')::bigint then v_outcome:='conflict';
   else update public.mobile_study_accounts set settings=s,revision=revision+1,updated_at=now() where user_id=p_actor;end if;
  elsif v_kind='checkpoint' then
   if (select array_agg(k order by k) from jsonb_object_keys(b) k)is distinct from array['answers','baseRevision','contentRevision','draft','item','scroll'] or
    length(b->>'item') not between 1 and 180 or (b->>'contentRevision')!~'^[a-f0-9]{64}$' or length(b->>'draft')>24000 or
    jsonb_typeof(b->'answers')<>'array' or jsonb_array_length(b->'answers')>20 or (b->>'scroll')::int not between 0 and 100 or (b->>'baseRevision')::bigint<0 then raise exception 'INVALID_CHECKPOINT';end if;
   select * into c from public.mobile_study_checkpoints where user_id=p_actor and scope=v_scope and item=b->>'item' for update;
   if coalesce(c.revision,0)<>(b->>'baseRevision')::bigint then v_outcome:='conflict';
   else insert into public.mobile_study_checkpoints(user_id,scope,item,revision,sequence,body) values(p_actor,v_scope,b->>'item',coalesce(c.revision,0)+1,v_sequence,b)
    on conflict(user_id,scope,item) do update set revision=excluded.revision,sequence=excluded.sequence,body=excluded.body,updated_at=now();end if;
  elsif v_kind='reflection' then
   if (select array_agg(k order by k) from jsonb_object_keys(b) k)is distinct from array['text'] or length(trim(b->>'text')) not between 1 and 2000 then raise exception 'INVALID_REFLECTION';end if;
  elsif v_kind='study' then
   if (select array_agg(k order by k) from jsonb_object_keys(b) k)is distinct from array['item'] or length(b->>'item') not between 1 and 180 then raise exception 'INVALID_STUDY';end if;
  end if;
  insert into public.mobile_study_journal(sequence,user_id,id,kind,scope,day,occurred_at,body,outcome) overriding system value values(v_sequence,p_actor,v_id,v_kind,v_scope,v_day,v_at,b,v_outcome);
  result:=result||jsonb_build_array(jsonb_build_object('id',v_id,'outcome',v_outcome,'replayed',false));
 end loop;
 return result;
end $$;
revoke all on function public.mobile_study_apply(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mobile_study_apply(uuid,jsonb) to service_role;
