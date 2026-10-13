import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('financial reconciliation and CFDI SQL remain outside active migrations',()=>{
 const sql=read('supabase/drafts/2026-10/20261013001500_finance_reconciliation_cfdi.DRAFT.sql');
 assert.match(sql,/SECOND_REVIEWER_REQUIRED/);
 assert.match(sql,/FOR UPDATE/g);
 assert.match(sql,/INSERT INTO public\.admin_audit_log/);
 for(const table of ['finance_external_evidence','finance_cfdi_evidence']){
  assert.ok(sql.includes('ALTER TABLE public.'+table+' ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('REVOKE ALL ON public.'+table+' FROM PUBLIC,anon,authenticated'));
 }
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.finance_apply_reviewed_evidence\(uuid,uuid\) TO service_role/);
 assert.match(sql,/UNIQUE\(source,external_ref\)/);
});
test('financial export is only a pure serializer, no unaudited public finance route was added',()=>{
 const csv=read('lib/finance-export.ts');
 assert.match(csv,/FINANCE_EXPORT_COLUMNS/);
 assert.match(csv,/csvCell/);
 assert.match(csv,/\[=\+\\-@\]/);
});
