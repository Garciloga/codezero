-- Bloque 3 · B3.8 · Impacto y retorno de la formación con línea base y método verificable. Additive.
-- Solo valores agregados (promedio y tamaño de muestra por grupo y periodo), capturados por owner/admin
-- con su fuente. No hay datos por persona, ni conexión automática con nómina o RR. HH.

create table public.impact_studies(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120),
 metric text not null check(length(metric) between 3 and 120),
 unit text not null check(length(unit) between 1 and 30),
 better text not null check(better in('higher','lower')),
 training_plan_id uuid references public.training_plans(id) on delete set null,
 baseline_label text not null check(length(baseline_label) between 3 and 80),
 after_label text not null check(length(after_label) between 3 and 80),
 training_cost numeric(14,2) check(training_cost is null or training_cost>=0),
 value_per_unit numeric(14,2) check(value_per_unit is null or value_per_unit>=0),
 currency text not null default 'MXN' check(currency ~ '^[A-Z]{3}$'),
 method_notes text check(length(method_notes)<=3000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 archived_at timestamptz
);
create table public.impact_measurements(
 study_id uuid not null references public.impact_studies(id) on delete cascade,
 cohort text not null check(cohort in('trained','comparison')),
 period text not null check(period in('baseline','after')),
 mean numeric(18,4) not null,
 sample_size integer not null check(sample_size between 1 and 1000000),
 source text not null check(length(source) between 5 and 500),
 recorded_by uuid not null references public.profiles(id),
 recorded_at timestamptz not null default now(),
 primary key(study_id,cohort,period)
);
alter table public.impact_studies enable row level security;
alter table public.impact_measurements enable row level security;
revoke all on public.impact_studies,public.impact_measurements from public,anon,authenticated;
grant all on public.impact_studies,public.impact_measurements to service_role;

create function public.impact_study_save(p_org uuid,p_actor uuid,p_study uuid,p_data jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare s uuid:=p_study; plan uuid:=nullif(p_data->>'training_plan_id','')::uuid;
begin
 if not codezero_private.is_org_admin(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if plan is not null and not exists(select 1 from public.training_plans where id=plan and organization_id=p_org) then raise exception 'INVALID_PLAN'; end if;
 if s is null then
  insert into public.impact_studies(organization_id,name,metric,unit,better,training_plan_id,baseline_label,after_label,training_cost,value_per_unit,currency,method_notes,created_by)
  values(p_org,p_data->>'name',p_data->>'metric',p_data->>'unit',p_data->>'better',plan,p_data->>'baseline_label',p_data->>'after_label',
   nullif(p_data->>'training_cost','')::numeric,nullif(p_data->>'value_per_unit','')::numeric,coalesce(nullif(p_data->>'currency',''),'MXN'),nullif(p_data->>'method_notes',''),p_actor) returning id into s;
 else
  update public.impact_studies set name=p_data->>'name',metric=p_data->>'metric',unit=p_data->>'unit',better=p_data->>'better',training_plan_id=plan,
   baseline_label=p_data->>'baseline_label',after_label=p_data->>'after_label',training_cost=nullif(p_data->>'training_cost','')::numeric,
   value_per_unit=nullif(p_data->>'value_per_unit','')::numeric,currency=coalesce(nullif(p_data->>'currency',''),'MXN'),method_notes=nullif(p_data->>'method_notes',''),updated_at=now()
  where id=s and organization_id=p_org and archived_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'impact_study_saved',jsonb_build_object('study',s));
 return s;
end $$;

-- Registrar o corregir un valor agregado. La corrección reemplaza el valor y queda en la bitácora.
create function public.impact_measure(p_org uuid,p_actor uuid,p_study uuid,p_cohort text,p_period text,p_mean numeric,p_n integer,p_source text,p_remove boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_org_admin(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.impact_studies where id=p_study and organization_id=p_org and archived_at is null) then raise exception 'NOT_FOUND'; end if;
 if p_remove then delete from public.impact_measurements where study_id=p_study and cohort=p_cohort and period=p_period;
 else
  insert into public.impact_measurements(study_id,cohort,period,mean,sample_size,source,recorded_by) values(p_study,p_cohort,p_period,p_mean,p_n,p_source,p_actor)
  on conflict(study_id,cohort,period) do update set mean=excluded.mean,sample_size=excluded.sample_size,source=excluded.source,recorded_by=excluded.recorded_by,recorded_at=now();
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'impact_measurement',jsonb_build_object('study',p_study,'cohort',p_cohort,'period',p_period,'removed',p_remove,'mean',p_mean,'n',p_n));
end $$;

revoke all on function public.impact_study_save(uuid,uuid,uuid,jsonb),public.impact_measure(uuid,uuid,uuid,text,text,numeric,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.impact_study_save(uuid,uuid,uuid,jsonb),public.impact_measure(uuid,uuid,uuid,text,text,numeric,integer,text,boolean) to service_role;
