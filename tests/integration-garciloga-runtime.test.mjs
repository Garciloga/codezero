import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import https from 'node:https';
import {createHmac} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {createGarcilogaIntegrationRuntime,actorFromMembership} from '../lib/integration-engine/garciloga-runtime.mjs';
import {signWebhook} from '../lib/integration-engine/webhooks.mjs';

// Punta a punta: migración real en PostgreSQL (PGlite) + entrega HTTPS/TLS real a un servidor local.
const migration=readFileSync(new URL('../supabase/migrations/20261021130000_integration_engine_f7_runtime.sql',import.meta.url),'utf8');
const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b';
const OWNER='00000000-0000-4000-8000-0000000000a1',MANAGER='00000000-0000-4000-8000-0000000000a2',OWNER_B='00000000-0000-4000-8000-0000000000b1';
const HOST='hooks.garciloga.test';

async function database(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create table public.organizations(id uuid primary key, active boolean not null default true);
  create table public.organization_contracts(organization_id uuid primary key, valid_until timestamptz not null, active boolean not null default true);
  insert into public.organizations values ('${A}',true),('${B}',true);
  insert into public.organization_contracts values ('${A}',now()+interval '1 day',true),('${B}',now()+interval '1 day',true);
  create schema vault;
  create table vault.secrets(id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text,n text,d text) returns uuid language sql as $$ insert into vault.secrets(name,secret,description) values(n,s,d) returning id $$;
  create function vault.update_secret(i uuid,s text) returns void language sql as $$ update vault.secrets set secret=s where id=i $$;`);
 await db.exec(migration);
 const client={async rpc(name,args){
  const keys=Object.keys(args);
  const values=keys.map(k=>args[k]!==null&&typeof args[k]==='object'&&!Array.isArray(args[k])?JSON.stringify(args[k]):args[k]);
  try{const r=await db.query(`select public.${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) as data`,values);return {data:r.rows[0].data,error:null};}
  catch(error){return {data:null,error:{message:error.message}};}
 }};
 return {db,client};
}

function tlsServer(){
 const dir=mkdtempSync(join(tmpdir(),'gi-tls-'));
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,
  '-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem')],{stdio:'ignore'});
 const cert=readFileSync(join(dir,'cert.pem')),key=readFileSync(join(dir,'key.pem'));rmSync(dir,{recursive:true});
 const received=[];let status=200;
 const server=https.createServer({cert,key},(req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{received.push({headers:req.headers,body});res.statusCode=status;res.end('ok');});});
 return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve({server,cert,received,port:server.address().port,setStatus:s=>{status=s;}})));
}
// El transporte real valida DNS (IP pública fijada) y TLS; la prueba solo desvía el socket ya validado a 127.0.0.1.
const transport=(tls,{trust=true}={})=>({
 resolveHost:async()=>[{address:'93.184.216.34',family:4}],
 requestImpl:(url,options,callback)=>https.request(url,{...options,port:tls.port,...(trust?{ca:tls.cert}:{}),
  lookup:(host,opts,cb)=>options.lookup(host,opts,(err,address,family)=>err?cb(err):cb(null,'127.0.0.1',family))},callback),
});

async function configure(runtime,owner){
 await runtime.setEgressHost(owner,HOST,true);
 const {secret}=await runtime.createSigningSecret(owner,'webhook.crm');
 await runtime.connectors.configure({tenantId:A,connectorId:'webhook',secretRef:'webhook.crm'},owner);
 await runtime.admin.upsertWorkflow({actor:owner},{id:'crm-members',tenantId:A,enabled:true,trigger:{eventType:'member.joined'},conditions:[],
  action:{handler:'webhook.deliver',configuration:{endpoint:`https://${HOST}/garciloga`,secretRef:'webhook.crm'}},maxAttempts:3});
 return secret;
}

test('F7 runtime: evento del producto -> worker programado -> entrega HTTPS/TLS real firmada',async()=>{
 const {db,client}=await database();const tls=await tlsServer();
 try{
  const runtime=createGarcilogaIntegrationRuntime({client,...transport(tls)});
  const owner=actorFromMembership({organizationId:A,userId:OWNER,role:'owner'});
  const secret=await configure(runtime,owner);
  assert.deepEqual(await runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'member.joined.inv-1',payload:{user_id:OWNER,invitation_id:'inv-1'}}),
   {accepted:true,runIds:['crm-members:member.joined.inv-1']});
  await assert.rejects(()=>runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'x',payload:{user_id:OWNER,invitation_id:'i',email:'a@b.c'}}),
   {code:'INVALID_EVENT_SCHEMA'},'el contrato impide sacar datos personales extra');
  const tick=await runtime.runScheduledTick();
  assert.deepEqual([tick.tenants,tick.processed,tick.failures,tick.error],[1,1,0,null]);
  assert.equal(tls.received.length,1);
  const [{headers,body}]=tls.received;
  const [t,v1]=headers['x-garciloga-signature'].split(',').map(p=>p.split('=')[1]);
  assert.equal(v1,createHmac('sha256',secret).update(`${t}.${body}`).digest('hex'),'firma HMAC verificable por el receptor');
  assert.equal(headers['idempotency-key'],A+':crm-members:member.joined.inv-1');
  assert.equal(JSON.parse(body).event.payload.user_id,OWNER);
  const overview=await runtime.admin.overview({actor:owner});
  assert.equal(overview.counts.succeeded,1);
  assert.ok((await runtime.health()).last_tick,'latido registrado para el monitoreo');
 }finally{tls.server.close();await db.close();}
});

test('F7 runtime: TLS no confiable, DNS privado, host no aprobado y 5xx',async()=>{
 const {db,client}=await database();const tls=await tlsServer();
 try{
  const owner=actorFromMembership({organizationId:A,userId:OWNER,role:'owner'});
  const status=async runtime=>(await runtime.admin.overview({actor:owner})).runs[0];
  // Certificado autofirmado sin CA de confianza: falla de red reintentable, nunca se entrega.
  let runtime=createGarcilogaIntegrationRuntime({client,...transport(tls,{trust:false})});
  await configure(runtime,owner);
  await runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'e1',payload:{user_id:OWNER,invitation_id:'i1'}});
  await runtime.runScheduledTick();
  let run=await status(runtime);
  assert.deepEqual([run.status,run.lastError,tls.received.length],['queued','NETWORK_FAILURE',0]);
  await db.query(`update garciloga_integrations.runs set status='dead'`);
  // DNS que resuelve a red privada (rebinding): denegado de forma permanente.
  runtime=createGarcilogaIntegrationRuntime({client,resolveHost:async()=>[{address:'10.0.0.5',family:4}],requestImpl:transport(tls).requestImpl});
  await runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'e2',payload:{user_id:OWNER,invitation_id:'i2'}});
  await runtime.runScheduledTick();
  run=await status(runtime);
  assert.deepEqual([run.status,run.lastError,tls.received.length],['dead','EGRESS_DENIED',0]);
  // Host retirado de la lista de la compañía: denegado.
  runtime=createGarcilogaIntegrationRuntime({client,...transport(tls)});
  await runtime.setEgressHost(owner,HOST,false);
  await runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'e3',payload:{user_id:OWNER,invitation_id:'i3'}});
  await runtime.runScheduledTick();
  run=await status(runtime);
  assert.deepEqual([run.status,run.lastError],['dead','EGRESS_DENIED']);
  // 503 del destino: se reintenta.
  await runtime.setEgressHost(owner,HOST,true);tls.setStatus(503);
  await runtime.publishProductEvent({tenantId:A,type:'member.joined',id:'e4',payload:{user_id:OWNER,invitation_id:'i4'}});
  await runtime.runScheduledTick();
  run=await status(runtime);
  assert.deepEqual([run.status,run.lastError,tls.received.length],['queued','HTTP_503',1]);
 }finally{tls.server.close();await db.close();}
});

test('F7 runtime: permisos por rol, aislamiento entre compañías y webhooks entrantes',async()=>{
 const {db,client}=await database();
 try{
  const runtime=createGarcilogaIntegrationRuntime({client});
  const owner=actorFromMembership({organizationId:A,userId:OWNER,role:'owner'});
  const manager=actorFromMembership({organizationId:A,userId:MANAGER,role:'manager'});
  const ownerB=actorFromMembership({organizationId:B,userId:OWNER_B,role:'owner'});
  assert.equal(actorFromMembership({organizationId:A,userId:MANAGER,role:'learner'}),null,'un alumno no tiene actor de integraciones');
  await assert.rejects(()=>runtime.createSigningSecret(manager,'webhook.x'),{code:'FORBIDDEN'});
  await assert.rejects(()=>runtime.admin.retryRun({actor:manager},'flow:evt-1'),{code:'FORBIDDEN'});
  assert.equal((await runtime.admin.overview({actor:manager})).total,0,'el gerente puede consultar');
  await assert.rejects(()=>runtime.admin.upsertWorkflow({actor:ownerB},{id:'w',tenantId:A,enabled:true,trigger:{eventType:'x.y'},conditions:[],action:{handler:'mock.record'}}),
   {code:'FORBIDDEN'},'B no escribe workflows de A');

  // Entrante: solo con conector habilitado y firma del secreto de ESA compañía.
  const body=JSON.stringify({id:'erp-1',type:'erp.invoice.paid',occurredAt:new Date().toISOString(),payload:{amount:10}});
  await assert.rejects(()=>runtime.consumeInbound({tenantId:A,providerId:'erp',signature:'t=1,v1=00',rawBody:body}),{code:'NOT_FOUND'});
  const {secret}=await runtime.createSigningSecret(owner,'inbound.erp');
  await runtime.connectors.configure({tenantId:A,connectorId:'inbound',secretRef:'inbound.erp'},owner);
  await runtime.admin.upsertWorkflow({actor:owner},{id:'erp-flow',tenantId:A,enabled:true,trigger:{eventType:'erp.invoice.paid'},conditions:[],action:{handler:'mock.record'}});
  const accepted=await runtime.consumeInbound({tenantId:A,providerId:'erp',signature:signWebhook({secret,body}),rawBody:body});
  assert.deepEqual(accepted,{accepted:true,runIds:['erp-flow:erp.erp-1']});
  await assert.rejects(()=>runtime.consumeInbound({tenantId:A,providerId:'erp',signature:signWebhook({secret:'x'.repeat(40),body}),rawBody:body}),{code:'INVALID_SIGNATURE'});
  await assert.rejects(()=>runtime.consumeInbound({tenantId:B,providerId:'erp',signature:signWebhook({secret,body}),rawBody:body}),{code:'NOT_FOUND'},
   'el secreto de A no abre la fuente de B');
  assert.equal((await runtime.runScheduledTick()).processed,1);

  // Contrato HTTP montado: mutaciones exigen origen confiable; el actor nunca viene del cuerpo.
  const post=(extra)=>runtime.adminHttp({method:'POST',operation:'retry',contentType:'application/json',rawBody:JSON.stringify({runId:'erp-flow:erp.erp-1',actor:ownerB}),...extra});
  assert.equal((await post({context:{actor:owner},trustedOrigin:false})).status,403);
  assert.equal((await post({context:null,trustedOrigin:true})).status,401);
  assert.equal((await post({context:{actor:owner},trustedOrigin:true})).status,200);
 }finally{await db.close();}
});
