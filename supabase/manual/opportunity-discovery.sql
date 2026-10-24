-- Additive import support. Apply after the opportunities base schema.
alter table public.opportunity_records add column if not exists import_key text;
create unique index if not exists opportunity_records_import_unique on public.opportunity_records(user_id,import_key) where import_key is not null;
create or replace function public.import_opportunity_vacancies(p_user_id uuid,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare item jsonb; saved public.opportunity_records; saved_records jsonb:='[]'::jsonb; skipped integer:=0; record_count integer;
begin
 if p_user_id is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID_IMPORT'; end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then raise exception 'INVALID_IMPORT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('opportunities:'||p_user_id::text,0));
 select count(*) into record_count from public.opportunity_records where user_id=p_user_id;
 for item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(item->'data') is distinct from 'object'
    or item->>'key' is null or length(item->>'key')>500
    or item->>'key' !~ '^https://himalayas[.]app/companies/[^/?#]+/jobs/[^/?#]+$'
    or (item->'data'->>'url') is distinct from item->>'key'
    or (item->'data'->>'source') is distinct from 'Himalayas'
    or coalesce(item->'data'->>'title','')='' or coalesce(item->'data'->>'company','')=''
  then raise exception 'INVALID_IMPORT'; end if;
  if exists(select 1 from public.opportunity_records where user_id=p_user_id and kind='vacancy'
    and (import_key=item->>'key' or rtrim(split_part(split_part(data->>'url','?',1),'#',1),'/')=item->>'key'))
  then skipped:=skipped+1;continue;end if;
  if record_count>=1500 then raise exception 'RECORD_LIMIT';end if;
  insert into public.opportunity_records(user_id,kind,data,import_key,history)
    values(p_user_id,'vacancy',(item->'data')||'{"status":"pending"}'::jsonb,item->>'key',
      jsonb_build_array(jsonb_build_object('at',now(),'action','import','source','Himalayas')))
    returning * into saved;
  saved_records:=saved_records||jsonb_build_array(jsonb_build_object('id',saved.id,'kind',saved.kind,'data',saved.data,'created_at',saved.created_at,'updated_at',saved.updated_at));
  record_count:=record_count+1;
 end loop;
 return jsonb_build_object('records',saved_records,'skipped',skipped);
end;
$$;
revoke all on function public.import_opportunity_vacancies(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.import_opportunity_vacancies(uuid,jsonb) to service_role;
