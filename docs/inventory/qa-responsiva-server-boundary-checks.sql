begin;

do $$
declare
  client_role text;
  signature_rpc constant text := 'public.emp_doc_complete_signature(uuid,uuid,uuid,text,text,text,text,text,text,text)';
  link_rpc constant text := 'public.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid)';
  private_link_rpc constant text := 'codezero_private.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid)';
begin
  foreach client_role in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(client_role, link_rpc, 'EXECUTE')
      or has_function_privilege(client_role, private_link_rpc, 'EXECUTE') then
      raise exception 'Legacy link is still available to %', client_role;
    end if;
  end loop;

  if not has_function_privilege('service_role', signature_rpc, 'EXECUTE')
    or has_function_privilege('authenticated', signature_rpc, 'EXECUTE')
    or has_function_privilege('anon', signature_rpc, 'EXECUTE') then
    raise exception 'Employee signature completion must be available only to the server';
  end if;
end $$;

rollback;
