import test from 'node:test';
import assert from 'node:assert/strict';
import {runQASupportTicketJourney} from '../lib/qa-master/support-journey.mjs';
import {readFileSync} from 'node:fs';

const actor='12345678-abcd-4aaa-bbbb-123456789abc';
const runId='20261031-0a1b2c3d4e';
function harness({outsiderLeak=false,pretendDeleted=false,outsiderWrite=false,brokenIdempotency=false}={}){
 const tickets=[],messages=[],stats={rpcCalls:0,created:0};
 function from(table,role){
  function query(op,payload){
   const where={};
   return {
    eq(key,value){where[key]=value;return this;},
    in(key,values){where[key]=values;return this;},
    select(){return this;},
    async maybeSingle(){
     const rows=filtered();
     return {data:rows[0]??null,error:rows.length>1?{code:'PGRST116'}:null};
    },
    then(resolve,reject){
     let rows=filtered();
     if(role==='outsider'&&['update','insert'].includes(op)){
      if(!outsiderWrite)return Promise.resolve({data:[],error:{code:'42501'}}).then(resolve,reject);
      if(op==='update'){for(const row of rows)Object.assign(row,payload);}
      if(op==='insert'){
       const row={...payload,id:92};messages.push(row);rows=[row];
      }
     }
     if(op==='delete'&&!pretendDeleted&&role==='admin'){
      const source=table==='support_tickets'?tickets:messages;
      for(const row of rows){
       source.splice(source.indexOf(row),1);
       if(table==='support_tickets'){
        for(let i=messages.length-1;i>=0;i--)
         if(String(messages[i].ticket_id)===String(row.id))messages.splice(i,1);
       }
      }
     }
     return Promise.resolve({data:rows,error:null}).then(resolve,reject);
    }
   };
   function filtered(){
    const data=table==='support_tickets'?tickets:messages;
    if(role==='outsider'&&!outsiderLeak&&!(op==='update'&&outsiderWrite))return [];
    return data.filter(row=>Object.entries(where).every(([k,v])=>
     Array.isArray(v)?v.some(value=>String(row[k])===String(value)):String(row[k])===String(v)));
   }
  }
  return {select(){return query('select')},delete(){return query('delete')},
   update(patch){return query('update',patch)},insert(row){return query('insert',row)}};
 }
 const admin={
  from:table=>from(table,'admin'),
  async rpc(name,args){
   assert.equal(name,'mutate_support_ticket');
   assert.equal(args.p_actor,actor);
   assert.equal(args.p_action,'create');
   stats.rpcCalls++;
   const previous=tickets.find(t=>t.requestId===args.p_payload.request_id);
   if(previous&&!brokenIdempotency){
    return previous.fingerprint===args.p_payload.request_fingerprint?
     {data:previous.id,error:null}:{data:null,error:{code:'P0001'}};
   }
   const id=77+stats.created;
   const ticket={id,user_id:actor,subject:args.p_payload.subject,status:'open',
    requestId:args.p_payload.request_id,fingerprint:args.p_payload.request_fingerprint};
   stats.created++;
   tickets.push(ticket);
   messages.push({id:91+stats.created,ticket_id:id});
   return {data:id,error:null};
  }
 };
 return {admin,learner:{from:t=>from(t,'learner')},outsider:{from:t=>from(t,'outsider')},
 tickets,messages,stats};
}
test('QA-only fake ticket is created, read by its owner, blocked cross-tenant and cleaned',async()=>{
 const h=harness();
 const result=await runQASupportTicketJourney({...h,actorId:actor,runId});
 assert.deepEqual(result,{status:'PASS',cleanup:'PASS',
  code:'TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED'});
 assert.equal(h.tickets.length,0);
 assert.equal(h.messages.length,0);
 assert.equal(h.stats.rpcCalls,4);
 assert.equal(h.stats.created,1);
});
test('cross-tenant ticket visibility fails the module and still deletes the fixture',async()=>{
 const h=harness({outsiderLeak:true});
 const result=await runQASupportTicketJourney({...h,actorId:actor,runId});
 assert.equal(result.status,'FAIL');
 assert.equal(result.code,'QA_SUPPORT_RLS_ISOLATION_FAILED');
 assert.equal(result.cleanup,'PASS');
 assert.equal(h.tickets.length,0);
});
test('unverified ticket delete blocks the run instead of reporting PASS',async()=>{
 const h=harness({pretendDeleted:true});
 const result=await runQASupportTicketJourney({...h,actorId:actor,runId});
 assert.equal(result.status,'BLOCKED');
 assert.equal(result.cleanup,'FAIL');
 assert.equal(result.code,'QA_SUPPORT_TEARDOWN_UNVERIFIED');
});
test('run identity must be a fresh QA fixture; no arbitrary client IDs',async()=>{
 const h=harness();
 const result=await runQASupportTicketJourney({...h,actorId:actor,runId:'anyone'});
 assert.equal(result.status,'BLOCKED');
 assert.equal(result.cleanup,'NOT_STARTED');
 assert.equal(h.tickets.length,0);
});
test('the support test runs exclusively in the guarded QA auth smoke',()=>{
 const s=readFileSync(new URL('../scripts/qa-master-auth-smoke.mjs',import.meta.url),'utf8');
 assert.ok(s.includes("env.GARCILOGA_QA_SUPPORT_SMOKE==='1'"));
 assert.ok(s.includes("env.CODEZERO_ENVIRONMENT==='sandbox'"));
 assert.ok(s.includes("env.NEXT_PUBLIC_SUPABASE_URL===QA_URL"));
 assert.ok(s.includes('runQASupportTicketJourney'));
 assert.doesNotMatch(s,/STRIPE_SECRET_KEY|kwfzhpapvpdatdfwhouf/);
});

test('cross-company ticket tampering fails closed and always attempts teardown',async()=>{
 const h=harness({outsiderWrite:true});
 const res=await runQASupportTicketJourney({...h,actorId:actor,runId});
 assert.equal(res.status,'FAIL');
 assert.equal(res.cleanup,'PASS');
 assert.equal(res.code,'QA_SUPPORT_FOREIGN_UPDATE_ALLOWED');
 assert.equal(h.tickets.length,0);
 assert.equal(h.messages.length,0);
});

test('duplicate concurrent retries must not create a second QA ticket, with teardown',async()=>{
 const h=harness({brokenIdempotency:true});
 const res=await runQASupportTicketJourney({...h,actorId:actor,runId});
 assert.equal(res.status,'FAIL');
 assert.equal(res.cleanup,'PASS');
 assert.equal(res.code,'QA_SUPPORT_IDEMPOTENT_REPLAY_FAILED');
 assert.equal(h.tickets.length,0);
 assert.equal(h.messages.length,0);
});
