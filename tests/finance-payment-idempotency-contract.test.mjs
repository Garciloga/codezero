import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sql=readFileSync(new URL('../supabase/drafts/2026-10/20261011124500_finance_obligation_tracking_draft.sql',import.meta.url),'utf8');
const start=sql.indexOf('CREATE OR REPLACE FUNCTION public.finance_record_manual_payment(');
const end=sql.indexOf('REVOKE ALL ON FUNCTION public.finance_record_manual_payment',start);
const fn=sql.slice(start,end);

test('payment replay is only accepted for a matching immutable operation',()=>{
 assert.ok(start>=0&&end>start,'payment RPC exists');
 assert.match(fn,/SELECT \* INTO existing_payment FROM public\.finance_obligation_payments\s+WHERE request_key=p_request_key/);
 for(const field of ['obligation_id','amount','paid_on','recorded_by']){
   const expected={obligation_id:'p_obligation',amount:'p_amount',paid_on:'p_paid_on',recorded_by:'p_actor'}[field];
   assert.ok(fn.includes('existing_payment.'+field+' <> '+expected),'missing replay guard for '+field);
 }
 assert.match(fn,/IDEMPOTENCY_CONFLICT/);
 assert.ok(fn.indexOf('IDEMPOTENCY_CONFLICT')<fn.indexOf('RETURN QUERY SELECT row_data.id'),'replay payload must be checked before success');
});

test('payments continue to use a single locked and audited transaction',()=>{
 assert.match(fn,/FOR UPDATE/);
 assert.match(fn,/INSERT INTO public\.finance_obligation_payments/);
 assert.match(fn,/INSERT INTO public\.admin_audit_log/);
 assert.match(fn,/SECURITY INVOKER/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.finance_record_manual_payment\(uuid,numeric,date,uuid,uuid\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.finance_record_manual_payment\(uuid,numeric,date,uuid,uuid\) TO service_role/);
});
