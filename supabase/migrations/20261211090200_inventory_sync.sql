begin;
create function public.inventory_sync(p_actor uuid,p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or coalesce(p_kind,'') not in ('stock','count_submit') then raise insufficient_privilege;end if;
 return public.inventory_submit(p_org,p_request,p_kind,p_fields);
end $$;
revoke all on function public.inventory_sync(uuid,uuid,uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.inventory_sync(uuid,uuid,uuid,text,jsonb) to authenticated;
commit;
