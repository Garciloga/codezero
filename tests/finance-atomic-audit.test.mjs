import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('finance creation uses atomic RPCs with service role-only execution',()=>{
  const checks=[
    ['app/api/internal/finance/entries/route.ts','supabase/migrations/20261021131000_finance_finops.sql','finance_create_entry_v2'],
    ['app/api/internal/finance/obligations/route.ts','supabase/migrations/20261021132000_finance_obligations_v2.sql','finance_obligation_v2']
  ];
  for(const [route,migration,rpc] of checks){
    const api=read(route),sql=read(migration).toUpperCase();
    assert.ok(api.includes("admin.rpc('"+rpc+"'"),rpc+' missing from route');
    assert.ok(sql.includes('FUNCTION PUBLIC.'+rpc.toUpperCase()+'('),rpc+' missing from migration');
    assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION PUBLIC.'+rpc.toUpperCase()),rpc+' missing service role grant');
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION PUBLIC.'+rpc.toUpperCase()),rpc+' missing revoke');
    assert.ok(sql.includes('INSERT INTO PUBLIC.ADMIN_AUDIT_LOG'),rpc+' missing transactional audit');
  }
});
