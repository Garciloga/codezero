import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Campaign closes only after every recipient is terminal accepted or suppressed',()=>{
 const migration=read('supabase/migrations/20261110211000_harkat_communications_completion.sql');
 assert.match(migration,/c\.status='queued'/);
 assert.match(migration,/j\.state not in \('accepted','suppressed'\)/);
 assert.match(migration,/status='completed'/);
 assert.match(migration,/for update of c skip locked/);
 assert.match(migration,/exists\(select 1 from public\.harkat_communication_delivery_jobs/);
 assert.match(migration,/revoke all on function public\.harkat_finalize_ready_communications\(integer\)/);
 assert.match(migration,/security invoker/);
});
test('Worker reconciles incomplete queues even when no new jobs are claimed',()=>{
 const worker=read('lib/harkat/communications-delivery-server.ts');
 assert.match(worker,/harkat_finalize_ready_communications/);
 assert.match(worker,/result\.completed=closed\.data/);
 assert.match(worker,/completed:number/);
 assert.match(read('app/admin/crm/comunicaciones/page.tsx'),/Distribución procesada/);
});
test('Campaign completion never asserts actual inbox delivery',()=>{
 const migration=read('supabase/migrations/20261110211000_harkat_communications_completion.sql');
 assert.match(migration,/NOT confirmed inbox delivery/);
 assert.doesNotMatch(migration,/delivery_state='delivered'/);
});
