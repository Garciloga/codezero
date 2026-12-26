import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Early signed receipt retains provider ID instead of marking it lost on worker timeout',()=>{
 const migration=read('supabase/migrations/20261110203000_harkat_communications_reputation_guard.sql');
 assert.match(migration,/p_state='uncertain' and j\.provider_message_id is not null/);
 assert.match(migration,/j\.delivery_state<>'unknown'/);
 assert.match(migration,/provider_message_id=case/);
 assert.match(migration,/j\.provider_message_id=p_provider_message_id/);
 assert.match(migration,/claim_token=null/);
 assert.match(migration,/claim_token=p_lease/);
});
test('Spam complaint and repeat permanent bounce pause only the matching queued campaign',()=>{
 const migration=read('supabase/migrations/20261110203000_harkat_communications_reputation_guard.sql');
 assert.match(migration,/new\.event_type='email\.complained'/);
 assert.match(migration,/v_hard_bounces>=2/);
 assert.match(migration,/new\.permanent_bounce/);
 assert.match(migration,/where id=v_campaign and status='queued'/);
 assert.match(migration,/after insert on public\.harkat_communication_delivery_receipts/);
 assert.doesNotMatch(migration,/update public\.notification_email_outbox/);
 assert.doesNotMatch(migration,/update public\.crm_accounts/);
});
