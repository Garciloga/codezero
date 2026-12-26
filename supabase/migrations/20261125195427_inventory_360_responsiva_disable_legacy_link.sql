begin;

-- Finalization links the reserved document internally after byte attestation.
revoke execute on function public.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid),
  codezero_private.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid)
from public, anon, authenticated, service_role;

-- The authenticated signing route invokes this routine after verifying the signer.
grant execute on function public.emp_doc_complete_signature(uuid, uuid, uuid, text, text, text, text, text, text, text)
to service_role;

do $$
begin
  if has_function_privilege('authenticated',
    'public.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid)', 'EXECUTE')
    or has_function_privilege('authenticated',
    'codezero_private.inventory_asset_document_link(uuid,uuid,text,uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'Legacy Inventory document linking still grants authenticated execution';
  end if;
  if has_function_privilege('anon',
    'public.emp_doc_complete_signature(uuid,uuid,uuid,text,text,text,text,text,text,text)', 'EXECUTE')
    or has_function_privilege('authenticated',
    'public.emp_doc_complete_signature(uuid,uuid,uuid,text,text,text,text,text,text,text)', 'EXECUTE') then
    raise exception 'Employee signature completion must remain server-only';
  end if;
end $$;

commit;
