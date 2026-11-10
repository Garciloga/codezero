import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harkatMailReadiness} from '../lib/harkat/communications-readiness.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Commercial sending and scheduler fail closed with empty environment',()=>{
 const checks=harkatMailReadiness({});
 assert.ok(checks.length>=8);
 assert.ok(checks.every(x=>x.configured===false));
});
test('HTTPS origin alone does not authorize mass delivery',()=>{
 const checks=harkatMailReadiness({NEXT_PUBLIC_APP_URL:'https://garciloga.com'});
 const byLabel=Object.fromEntries(checks.map(x=>[x.label,x.configured]));
 assert.equal(byLabel['Origen HTTPS para enlaces de baja'],true);
 assert.equal(byLabel['Despacho masivo'],false);
 assert.equal(byLabel['Ejecución horaria'],false);
});
test('Owner checklist exposes status and labels but never provider key content',()=>{
 const secret='re_secret_fake_value_only_in_test';
 const keys={
  RESEND_API_KEY:secret,HARKAT_UNSUBSCRIBE_SECRET:'another-fake-32-character-secret-only-for-tests',
  RESEND_WEBHOOK_SECRET:'whsec_dummy',HARKAT_BULK_SEND_ENABLED:'1',
  NEXT_PUBLIC_APP_URL:'https://garciloga.com'
 };
 const result=harkatMailReadiness(keys);
 assert.equal(result.find(x=>x.label==='Credencial de envío Resend')?.configured,true);
 assert.equal(result.find(x=>x.label==='Despacho masivo')?.configured,false);
 assert.ok(!JSON.stringify(result).includes(secret));
 assert.match(read('app/admin/crm/comunicaciones/page.tsx'),/harkatMailReadiness/);
});
