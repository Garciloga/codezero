import test from 'node:test';import assert from 'node:assert/strict';
import {supabaseSkillProofRepository} from '../lib/future-modules/skillproof-supabase-repository.ts';
const db=(fn=async()=>({data:null,error:{code:'PGRST202',message:'Function does not exist'}}))=>({rpc:fn,from(table){assert.equal(table,'organization_memberships');return {select(){return this},eq(){return this},maybeSingle(){return Promise.resolve({data:{user_id:'user_1',organization_id:'org_1',active:true,role:'manager'},error:null})}}}});
test('session-scoped membership cannot override organization or identity',async()=>{
 const store=supabaseSkillProofRepository(db());
 assert.deepEqual(await store.membership('user_1','org_1'),{organizationId:'org_1',userId:'user_1',active:true,role:'manager'});
 await assert.rejects(()=>store.membership('user_2','org_1'),/SKILLPROOF_STORE_UNAVAILABLE/);
});
test('uninstalled SQL contract fails closed for evidence and read',async()=>{
 const store=supabaseSkillProofRepository(db());
 await assert.rejects(()=>store.evidence('org_1','user_1',['ev_1','ev_2']),/SKILLPROOF_STORE_UNAVAILABLE/);
 await assert.rejects(()=>store.read('org_1','proof_1'),/SKILLPROOF_STORE_UNAVAILABLE/);
});
test('untrusted rows and malformed RPC responses never pass',async()=>{
 const store=supabaseSkillProofRepository(db(async n=>({error:null,data:n==='evolution_skillproof_evidence'?[{evidenceId:'ev_1'}]:{strange:true}})));
 await assert.rejects(()=>store.evidence('org_1','user_1',['ev_1','ev_2']),/SKILLPROOF_STORE_UNAVAILABLE/);
 await assert.rejects(()=>store.read('org_1','proof_1'),/SKILLPROOF_STORE_UNAVAILABLE/);
});
test('database must derive state: adapter does not send proposed JSON',async()=>{
 let call=null;const store=supabaseSkillProofRepository(db(async (name,args)=>{call={name,args};return {data:'written',error:null}}));
 const before={proofId:'proof_1',organizationId:'org_1',revision:1,events:[]};
 const after={...before,revision:2,events:[{actionId:'action_1'}]};
 assert.equal(await store.compareAndAppend(before,after,{actionId:'action_1',kind:'approve',expectedRevision:1,reasonCode:'ok',decidedAt:'2026-10-28T12:00:00Z'}),'written');
 assert.equal(call.name,'evolution_skillproof_apply');
 assert.ok(!('p_next' in call.args));assert.ok(!('p_actor' in call.args));
});
