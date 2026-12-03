-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
-- Separate execution-only identity; the RLS-limited writer remains NOLOGIN.
begin;
create role garciloga_v21_qa_webhook nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant garciloga_v21_qa_webhook to postgres with set true;
grant usage on schema codezero_private to garciloga_v21_qa_webhook;
create function codezero_private.pricing_v21_qa_webhook_commit(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,p_start timestamptz,p_end timestamptz
) returns jsonb language sql security definer set search_path='' as $$
 select codezero_private.pricing_v21_qa_persist_initial(p_order,p_org,p_event,p_invoice,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
$$;
-- The owner is the restricted RLS-subject writer, not postgres or a bypassrls role.
grant create on schema codezero_private to garciloga_v21_qa_receipt_writer;
alter function codezero_private.pricing_v21_qa_webhook_commit(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) owner to garciloga_v21_qa_receipt_writer;
revoke create on schema codezero_private from garciloga_v21_qa_receipt_writer;
revoke all on function codezero_private.pricing_v21_qa_webhook_commit(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_qa_webhook_commit(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) to garciloga_v21_qa_webhook;
commit;