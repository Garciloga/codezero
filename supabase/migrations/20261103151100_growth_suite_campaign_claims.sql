-- Claims are short transactions; no emails or notifications are issued inside SQL.
-- Prevent concurrent cron executions and campaign cancellation from racing with dispatch.
-- Safe for replays: side effects are deduplicated by their existing event keys.
alter table public.suite_training_campaigns
 add column if not exists processing_started_at timestamptz;

alter table public.suite_training_campaigns
 drop constraint if exists suite_training_campaigns_state_check;
alter table public.suite_training_campaigns
 add constraint suite_training_campaigns_state_check
 check (state in ('draft','scheduled','processing','dispatched','cancelled'));

create index if not exists suite_training_campaigns_stale_processing
 on public.suite_training_campaigns(processing_started_at)
 where state='processing';

create or replace function public.claim_suite_training_campaigns(p_limit integer default 15)
returns setof public.suite_training_campaigns
language sql security invoker set search_path = ''
as $$
 with candidates as materialized (
  select c.id
  from public.suite_training_campaigns c
  where (c.state='scheduled' and c.starts_at<=now())
     or (c.state='processing' and c.processing_started_at<now()-interval '15 minutes')
  order by c.starts_at,c.id
  limit least(greatest(coalesce(p_limit,15),1),15)
  for update skip locked
 )
 update public.suite_training_campaigns c
 set state='processing',processing_started_at=now(),updated_at=now()
 from candidates
 where c.id=candidates.id
 returning c.*;
$$;
-- RLS is unchanged. Only the server's service role can claim batches.
revoke all on function public.claim_suite_training_campaigns(integer) from public,anon,authenticated;
grant execute on function public.claim_suite_training_campaigns(integer) to service_role;
