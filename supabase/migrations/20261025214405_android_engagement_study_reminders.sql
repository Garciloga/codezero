-- F12 study reminders. Requires android_engagement_account_state and the existing PR #220 mobile integrations.
-- Creates no scheduler and performs no network call. The app worker remains gated off by default.
alter table public.mobile_devices drop constraint if exists mobile_devices_push_categories_check;
alter table public.mobile_devices add constraint mobile_devices_push_categories_check
 check(push_categories<@array['assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop','study']);
alter table public.user_inbox_notifications drop constraint if exists user_inbox_notifications_category_check;
alter table public.user_inbox_notifications add constraint user_inbox_notifications_category_check
 check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop','study'));
alter table public.notice_preferences drop constraint if exists notice_preferences_disabled_types_check;
alter table public.notice_preferences add constraint notice_preferences_disabled_types_check
 check(disabled_types<@array['assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop','study']);

create function public.mobile_study_due(p_user uuid,p_kind text,p_now timestamptz default now()) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare s jsonb;local_time timestamp;today date;minutes integer;scheduled integer;done bigint;
begin
 if p_kind not in('daily','risk') or not public.mobile_study_scope(p_user,'personal') then return false;end if;
 select settings into s from public.mobile_study_accounts where user_id=p_user;
 if s is null or not (s->>'enabled')::boolean or (s->>'mutedUntil')::bigint>extract(epoch from p_now)*1000 then return false;end if;
 if exists(select 1 from public.notice_preferences where user_id=p_user and 'study'=any(disabled_types)) then return false;end if;
 local_time:=p_now at time zone (s->>'timeZone');today:=local_time::date;
 minutes:=extract(hour from local_time)::int*60+extract(minute from local_time)::int;
 scheduled:=case when p_kind='daily' then (s->>'dailyHour')::int*60+(s->>'dailyMinute')::int else (s->>'riskHour')::int*60+(s->>'riskMinute')::int end;
 if minutes<scheduled or minutes>=scheduled+15 then return false;end if;
 select count(*) into done from public.mobile_study_journal where user_id=p_user and day=today and kind in('study','reflection') and outcome='applied';
 if done>=(s->>'goal')::int then return false;end if;
 if p_kind='risk' and not exists(select 1 from public.mobile_study_journal where user_id=p_user and day in(today,today-1) and kind in('study','reflection') and outcome='applied') then return false;end if;
 return true;
end $$;
revoke all on function public.mobile_study_due(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.mobile_study_due(uuid,text,timestamptz) to service_role;

create function public.mobile_study_reminders(p_now timestamptz default now(),p_limit integer default 2000) returns integer
language plpgsql security invoker set search_path='' as $$
declare account record;kind text;day text;n integer:=0;affected integer;
begin
 for account in select a.user_id,a.settings from public.mobile_study_accounts a
  where exists(select 1 from public.mobile_devices d where d.user_id=a.user_id and d.platform='android' and d.revoked_at is null and d.push_token is not null and 'study'=any(d.push_categories))
  and exists(select 1 from unnest(array['daily','risk']) due_kind
   where public.mobile_study_due(a.user_id,due_kind,p_now) and not exists(select 1 from public.user_inbox_notifications n
    where n.user_id=a.user_id and n.dedupe_key='mobile-study:'||to_char(p_now at time zone (a.settings->>'timeZone'),'YYYY-MM-DD')||':'||due_kind))
  order by a.user_id limit least(2000,greatest(1,p_limit)) loop
  day:=to_char(p_now at time zone (account.settings->>'timeZone'),'YYYY-MM-DD');
  foreach kind in array array['daily','risk'] loop
   if not public.mobile_study_due(account.user_id,kind,p_now) then continue;end if;
   -- The existing inbox trigger fans out to opted-in devices and the existing outbox owns retries.
   insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href)
    values(account.user_id,'mobile-study:'||day||':'||kind,'study','Continúa tu aprendizaje','/mobile?studyKind='||kind)
    on conflict(user_id,dedupe_key) do nothing;
   get diagnostics affected=row_count;n:=n+affected;
  end loop;
 end loop;
 return n;
end $$;
revoke all on function public.mobile_study_reminders(timestamptz,integer) from public,anon,authenticated;
grant execute on function public.mobile_study_reminders(timestamptz,integer) to service_role;

-- A mute, opt-out, completed goal or schedule change after enqueue is checked again before delivery.
create function public.mobile_study_delivery_allowed(p_token text,p_kind text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.mobile_devices d where d.push_token=p_token and d.platform='android' and d.revoked_at is null
  and 'study'=any(d.push_categories) and public.mobile_study_due(d.user_id,p_kind,now()))
$$;
revoke all on function public.mobile_study_delivery_allowed(text,text) from public,anon,authenticated;
grant execute on function public.mobile_study_delivery_allowed(text,text) to service_role;
