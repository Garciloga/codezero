-- Bloque 2 · AC-02 · Historial versionado e idempotente de repaso. Additive; no toca datos existentes.
-- Cada fila es un evento fechado de práctica autodeclarada (calificada en el navegador). Sirve para
-- planear repasos; NO es evidencia de competencia, cuota, diploma ni dato para la empresa.

create table public.practice_review_events(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 content_version text not null check(content_version='samples-v1'),
 sample_id text not null check(sample_id in('handoff','python-output','python-error','sql-filter','support-note','safe-webhook','api-11','api-12','api-13','api-14','api-15')),
 outcome text not null check(outcome in('passed','reviewed')),
 source text not null default 'client_reported' check(source='client_reported'),
 request_id uuid not null,
 occurred_at timestamptz not null default now(),
 unique(user_id,request_id)
);
create index practice_review_events_user_idx on public.practice_review_events(user_id,sample_id,occurred_at desc);
create index practice_review_events_retention_idx on public.practice_review_events(occurred_at);
alter table public.practice_review_events enable row level security;
revoke all on public.practice_review_events from public,anon,authenticated;
grant select on public.practice_review_events to authenticated;
grant all on public.practice_review_events to service_role;
-- Solo la propia persona activa lee su historial. Sin política de empresa: es práctica privada.
create policy practice_review_events_own_read on public.practice_review_events for select to authenticated
using(user_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid()) and status='active'));

-- Idempotente por (persona, solicitud): un reintento devuelve el evento guardado; reutilizar el id
-- de solicitud para otra muestra se rechaza. La identidad sale de auth.uid(), nunca del cliente.
create function public.record_practice_review(p_sample text,p_outcome text,p_request uuid)
returns public.practice_review_events language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); r public.practice_review_events;
begin
 if actor is null or not exists(select 1 from public.profiles where id=actor and status='active' and deleted_at is null) then
  raise exception 'Active user required' using errcode='42501';
 end if;
 -- Límite defensivo: 200 eventos por persona en 24 h.
 if (select count(*) from public.practice_review_events where user_id=actor and occurred_at>now()-interval '1 day')>=200 then
  raise exception 'Too many review events' using errcode='54000';
 end if;
 insert into public.practice_review_events(user_id,content_version,sample_id,outcome,request_id)
 values(actor,'samples-v1',p_sample,p_outcome,p_request)
 on conflict(user_id,request_id) do nothing returning * into r;
 if r.id is null then
  select * into r from public.practice_review_events where user_id=actor and request_id=p_request;
  if r.sample_id<>p_sample or r.outcome<>p_outcome then raise exception 'REQUEST_REUSED' using errcode='23505'; end if;
 end if;
 return r;
end $$;
revoke all on function public.record_practice_review(text,text,uuid) from public,anon;
grant execute on function public.record_practice_review(text,text,uuid) to authenticated;

-- Retención: 400 días bastan para el calendario 1/3/7/14 de AC-03 y un año de historial.
create function public.purge_practice_review_events() returns integer
language sql security definer set search_path='' as $$
 with gone as (delete from public.practice_review_events where occurred_at<now()-interval '400 days' returning 1)
 select count(*)::integer from gone;
$$;
revoke all on function public.purge_practice_review_events() from public,anon,authenticated;
grant execute on function public.purge_practice_review_events() to service_role;
