do $$begin
 if has_table_privilege('authenticated','public.draft_course_unit_keys','SELECT') or has_table_privilege('anon','public.draft_course_unit_keys','SELECT') then raise exception 'Private answer keys exposed'; end if;
 if has_function_privilege('authenticated','public.import_draft_course_version(jsonb)','EXECUTE') or has_function_privilege('authenticated','public.publish_draft_course_version(text,text)','EXECUTE') then raise exception 'Privileged course RPC exposed'; end if;
end $$;
