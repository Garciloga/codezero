-- Reversa de 20261226103000. Primero revertir la app y, si ya se aplicó, 20261226104000 (viajes).
-- Se detiene si hay gastos enviados: son registros de la empresa y deben respaldarse antes.
-- El bucket `expense-receipts` se conserva; vaciarlo y borrarlo es un paso manual desde Storage.
do $$ begin
  if exists (select 1 from public.expenses where status <> 'DRAFT') then
    raise exception 'EXPENSES_IN_USE: respalda expenses, expense_receipts y expense_events antes de revertir';
  end if;
end $$;
drop function if exists public.expense_configure(uuid, uuid, text, uuid, text, boolean);
drop function if exists public.expense_totals(uuid, uuid[], text[], uuid, text, date, date);
drop function if exists public.expense_receipt_remove(uuid, uuid, uuid);
drop function if exists public.expense_receipt_add(uuid, uuid, uuid, text, bigint, text);
drop function if exists public.expense_delete_draft(uuid, uuid, uuid);
drop function if exists public.expense_transition(uuid, uuid, uuid, integer, text, text);
drop function if exists public.expense_save(uuid, uuid, uuid, integer, uuid, jsonb);
drop function if exists public.expense_ensure_defaults(uuid);
drop table if exists public.expense_events;
drop table if exists public.spend_pending_uploads;
drop table if exists public.expense_receipts;
drop table if exists public.expenses;
drop table if exists public.expense_categories;
drop table if exists public.expense_settings;
drop function if exists public.expense_receipts_guard();
drop function if exists public.expenses_guard();
drop function if exists public.spend_append_only();
drop function if exists public.spend_active_member(uuid, uuid);
drop function if exists public.spend_approvers(uuid, uuid);
drop function if exists public.spend_authority(uuid, uuid, uuid);
