import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createIntegrationEngine} from '../lib/integration-engine/core.mjs';
import {createRpcIntegrationStore,createRpcConnectorStore,createRpcRetention} from '../lib/integration-engine/supabase-rpc-store.mjs';

// PostgreSQL real en memoria: migración F7 runtime + motor original sobre el store RPC.
const migration=readFileSync(new URL('../supabase/migrations/20261021130000_integration_engine_f7_runtime.sql',import.meta.url),'utf8');
const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b',EXPIRED='00000000-0000-4000-8000-00000000000c';

async function setup(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create table public.organizations(id uuid primary key, active boolean not null default true);
  create table public.organization_contracts(organization_id uuid primary key, valid_until timestamptz not null, active boolean not null default true);
  insert into public.organizations values ('${A}',true),('${B}',true),('${EXPIRED}',true);
  insert into public.organization_contracts values ('${A}',now()+interval '1 day',true),('${B}',now()+interval '1 day',true),('${EXPIRED}',now()-interval '1 day',true);
  create schema vault;
  create table vault.secrets(id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text,n text,d text) returns uuid language sql as $$ insert into vault.secrets(name,secret,description) values(n,s,d) returning id $$;
  create function vault.update_secret(i uuid,s text) returns void language sql as $$ update vault.secrets set secret=s where id=i $$;
  insert into vault.secrets(name,secret) values ('platform_cron_token','NO-DEBE-SALIR'),('gi.${B}.webhook.crm','secreto-de-la-compania-b-123456789012');`);
 await db.exec(migration);
 // Cliente equivalente a supabase-js: rpc(nombre, args) -> {data,error}.
 const client={async rpc(name,args){
  const keys=Object.keys(args);
  const values=keys.map(k=>args[k]!==null&&typeof args[k]==='object'&&!Array.isArray(args[k])?JSON.stringify(args[k]):args[k]);
  try{const r=await db.query(`select public.${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) as data`,values);return {data:r.rows[0].data,error:null};}
  catch(error){return {data:null,error:{message:error.message}};}
 }};
 return {db,client};
}
const actor=(tenantId,permissions)=>({tenantId,permissions});
const authorize=async({actor,tenantId,permission})=>actor.tenantId===tenantId&&actor.permissions.includes(permission);
const ALL=['integrations:manage','integrations:publish','integrations:execute','integrations:read','integrations:retry','integrations:maintenance'];

test('F7 RPC: el motor original funciona de punta a punta sobre PostgreSQL',async()=>{
 const {db,client}=await setup();
 try{
  let now=Date.parse('2026-10-21T12:00:00Z');const calls=[];let failNext=0;
  const engine=createIntegrationEngine({store:createRpcIntegrationStore(client),authorize,clock:()=>now,leaseMs:30000,maxEventsPerMinute:3,
   handlers:{'mock.record':async input=>{calls.push(input.idempotencyKey);if(failNext-->0)throw Object.assign(Error('x'),{code:'HTTP_503'});}}});
  const admin=actor(A,ALL);
  await engine.upsertWorkflow({id:'flow-1',tenantId:A,enabled:true,trigger:{eventType:'member.joined'},conditions:[],action:{handler:'mock.record',configuration:{}},maxAttempts:2},admin);
  assert.deepEqual(await engine.publish({id:'evt-1',tenantId:A,type:'member.joined',payload:{n:1}},admin),{accepted:true,runIds:['flow-1:evt-1']});
  assert.deepEqual(await engine.publish({id:'evt-1',tenantId:A,type:'member.joined',payload:{n:1}},admin),{accepted:false,runIds:[]},'idempotente');
  const [ok]=await engine.processDue({tenantId:A,actor:admin});
  assert.deepEqual([ok.status,ok.settled],['succeeded',true]);
  assert.deepEqual(calls,[A+':flow-1:evt-1']);

  // Reintento con backoff y luego cola de fallidos al agotar intentos.
  failNext=2;
  await engine.publish({id:'evt-2',tenantId:A,type:'member.joined',payload:{}},admin);
  assert.equal((await engine.processDue({tenantId:A,actor:admin}))[0].status,'queued');
  assert.equal((await engine.processDue({tenantId:A,actor:admin})).length,0,'espera el backoff');
  now+=1500;
  assert.equal((await engine.processDue({tenantId:A,actor:admin}))[0].status,'dead');
  const dead=(await engine.listRuns(A,admin)).find(r=>r.id==='flow-1:evt-2');
  assert.deepEqual([dead.status,dead.lastError,dead.attempts],['dead','HTTP_503',2]);
  assert.equal(await engine.retryDead(A,'flow-1:evt-2',admin),true);
  assert.equal((await engine.processDue({tenantId:A,actor:admin}))[0].status,'succeeded','reintento manual');

  // Límite de eventos por minuto, atómico en la base.
  await engine.publish({id:'evt-3',tenantId:A,type:'member.joined',payload:{}},admin);
  await assert.rejects(()=>engine.publish({id:'evt-4',tenantId:A,type:'member.joined',payload:{}},admin),{code:'RATE_LIMITED'});
 }finally{await db.close();}
});

test('F7 RPC: fencing de lease, aislamiento por tenant y planificador',async()=>{
 const {db,client}=await setup();
 try{
  const store=createRpcIntegrationStore(client);const now=Date.now()-60000;
  const wf={id:'w',tenantId:A,enabled:true,trigger:{eventType:'t.x',version:1},conditions:[],action:{handler:'h',configuration:{}},maxAttempts:3};
  await store.saveWorkflow(wf);
  await store.ingest({id:'e1',tenantId:A,type:'t.x',version:1,occurredAt:'x',payload:{}},[wf],now,100,60000);
  await assert.rejects(()=>store.ingest({id:'e2',tenantId:B,type:'t.x',version:1,occurredAt:'x',payload:{}},[{...wf,tenantId:B}],now,100,60000),{code:'INVALID_WORKFLOW'},
   'B no puede encolar con un workflow que solo existe en A');
  const [run]=await store.claimDue(A,now,1,30000,[]);
  assert.equal((await store.claimDue(A,now,1,30000,[])).length,0,'SKIP LOCKED/lease: nadie más lo toma');
  assert.equal(await store.settle(A,run.id,'00000000-0000-4000-8000-000000000000',{ok:true},now),false,'lease ajeno');
  assert.equal(await store.settle(B,run.id,run.leaseId,{ok:true},now),false,'otro tenant');
  const [recovered]=await store.claimDue(A,now+31000,1,30000,[]);
  assert.equal(recovered.history.at(-1).type,'lease_recovered');
  assert.equal(await store.settle(A,run.id,run.leaseId,{ok:true},now+31000),false,'el worker original perdió el lease');
  assert.equal(await store.settle(A,run.id,recovered.leaseId,{ok:true},now+31000),true);
  assert.deepEqual(await store.listRuns(B),[]);

  // Planificador: solo compañías habilitadas con trabajo vencido.
  await store.saveWorkflow({...wf,tenantId:EXPIRED});
  await store.ingest({id:'e3',tenantId:EXPIRED,type:'t.x',version:1,occurredAt:'x',payload:{}},[{...wf,tenantId:EXPIRED}],now,100,60000);
  await store.ingest({id:'e4',tenantId:A,type:'t.x',version:1,occurredAt:'x',payload:{}},[wf],now,100,60000);
  assert.deepEqual((await client.rpc('gi_due_tenants',{p_limit:10})).data,[A],'una compañía sin contrato no se procesa');
  await client.rpc('gi_record_tick',{p_started_ms:Date.now(),p_tenants:1,p_processed:1,p_failures:0,p_error:null});
  const health=(await client.rpc('gi_health',{})).data;
  assert.equal(health.queued,2);assert.ok(health.last_tick);

  const retention=createRpcRetention({client,authorize,clock:()=>now+200*86400000});
  await assert.rejects(()=>retention.prune({tenantId:A,actor:actor(A,['integrations:read'])}),{code:'FORBIDDEN'});
  const pruned=await retention.prune({tenantId:A,actor:actor(A,ALL)});
  assert.equal(pruned.deletedRuns,1,'solo lo terminado');
 }finally{await db.close();}
});

test('F7 RPC: conectores con fencing, secretos con frontera por compañía y permisos',async()=>{
 const {db,client}=await setup();
 try{
  const connectors=createRpcConnectorStore(client);
  await connectors.put({tenantId:A,connectorId:'webhook',secretRef:'webhook.crm',enabled:true,status:'unverified'});
  const record=await connectors.get(A,'webhook');
  assert.equal(record.generation,0);
  await connectors.put({tenantId:A,connectorId:'webhook',secretRef:'webhook.crm',enabled:true,status:'unverified'});
  assert.equal(await connectors.finishVerification(A,'webhook',record.generation,true,new Date().toISOString()),false,'verificación obsoleta');
  assert.equal(await connectors.get(B,'webhook'),null);

  const read=(tenant,ref)=>client.rpc('gi_secret_read',{p_tenant:tenant,p_ref:ref});
  assert.equal((await read(A,'webhook.crm')).data,null,'A no lee el secreto de B con la misma referencia');
  assert.equal((await read(B,'webhook.crm')).data,'secreto-de-la-compania-b-123456789012');
  assert.match((await read(A,'../platform_cron_token')).error.message,/INVALID_CREDENTIAL_REF/);
  await client.rpc('gi_secret_store',{p_tenant:A,p_ref:'inbound.erp',p_secret:'x'.repeat(40)});
  await client.rpc('gi_secret_store',{p_tenant:A,p_ref:'inbound.erp',p_secret:'y'.repeat(40)});
  assert.equal((await read(A,'inbound.erp')).data,'y'.repeat(40),'rotación');
  assert.match((await client.rpc('gi_secret_store',{p_tenant:A,p_ref:'corto',p_secret:'abc'})).error.message,/INVALID_SECRET/);

  await client.rpc('gi_egress_set',{p_tenant:A,p_host:'Hooks.Example.com',p_actor:A,p_allowed:true});
  assert.deepEqual((await client.rpc('gi_egress_hosts',{p_tenant:A})).data,['hooks.example.com']);
  assert.deepEqual((await client.rpc('gi_egress_hosts',{p_tenant:B})).data,[]);
  assert.ok((await client.rpc('gi_egress_set',{p_tenant:A,p_host:'http://x',p_actor:A,p_allowed:true})).error,'solo nombres de host válidos');

  for(const role of ['anon','authenticated']){
   for(const sql of [`select public.gi_secret_read('${B}','webhook.crm')`,'select * from garciloga_integrations.runs',`select public.gi_due_tenants(5)`]){
    await db.exec('begin; set local role '+role+';');
    await assert.rejects(()=>db.query(sql),undefined,role+': '+sql);
    await db.exec('rollback');
   }
  }
 }finally{await db.close();}
});
