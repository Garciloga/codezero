import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const text=readFileSync(new URL('../supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql',import.meta.url),'utf8');
test('enterprise DB guard remains a non-applied draft',()=>{
 assert.match(text,/DRAFT ONLY/);
 assert.match(text,/DO NOT APPLY TO QA OR PRODUCTION/);
 assert.match(text,/create or replace function public\.set_training_position/);
});
test('team role changes require a distinct manager and active organization',()=>{
 assert.match(text,/if p_actor = p_user then[\s\S]*?COMPANY_POSITION_MANAGER_REQUIRED/);
 assert.match(text,/m\.role in \('owner','admin','manager','supervisor'\)/);
 assert.match(text,/o\.active = true/);
 assert.match(text,/v\.viewer_id = p_actor/);
 assert.match(text,/v\.target_id = p_user/);
 assert.match(text,/security invoker/);
});
test('personal learning stays self-selected and public execution is revoked',()=>{
 assert.match(text,/if p_org is null then/);
 assert.match(text,/p_actor is distinct from p_user/);
 assert.match(text,/revoke all on function public\.set_training_position\(uuid,uuid,uuid,text\)/);
 assert.match(text,/to service_role/);
});

test('individual self-selection cannot bypass an existing enterprise assignment',()=>{
 assert.match(text,/if p_org is null then[\s\S]*?organization_memberships m/);
 assert.match(text,/m\.user_id = p_actor and m\.active = true/);
 assert.match(text,/m\.role = 'learner' or m\.learning_position_key is not null/);
 assert.match(text,/COMPANY_POSITION_REQUIRES_ORGANIZATION/);
});

test('role assignment requires an active target profile even when actor is manager',()=>{
 assert.match(text,/from public\.profiles target/);
 assert.match(text,/target\.id = p_user/);
 assert.match(text,/target\.status = 'active' and target\.deleted_at is null/);
});
