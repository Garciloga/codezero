import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

function feed({failed=[],rejected=[],signedIn=true,locale='es',rows={}}={}){
 const reads=[],uid='00000000-0000-4000-8000-000000000001';
 function query(table,privileged){
  const row={table,privileged,filters:[]};reads.push(row);
  const result=()=>{
   if(rejected.includes(table))return Promise.reject(Error('NETWORK_FAILURE'));
   const denied=failed.includes(table)||(table==='mentoring_requests'&&!privileged);
   return Promise.resolve({data:denied?null:rows[table]?rows[table]:table==='notice_preferences'?{disabled_types:[]}:table==='mentoring_requests'?[{id:'request1',status:'confirmed',created_at:new Date().toISOString()}]:[],error:denied?{code:'42501'}:null});
  };
  const chain=new Proxy({}, {get(_t,key){if(key==='then')return (resolve,reject)=>result().then(resolve,reject);return (...args)=>{row.filters.push([key,...args]);return chain;};}});return chain;
 }
 const session={user:{id:uid},supabase:{from:table=>query(table,false),rpc:name=>query(name,false)}};
 const module=loadTs('lib/notifications-server.ts',{
  './workspace-server':{workspaceUser:async()=>signedIn?session:null},
  './admin':{createAdminSupabase:()=>({from:table=>query(table,true)})},
  './localization/server':{localeContext:async()=>({locale})},
  './release-notes':{RELEASE_NOTES:[]},
  './weekly-cases':{WEEKLY_CASES:[],WEEKLY_CASE_SEEDS:[],publishedWeeklyCases:()=>[]},
 });
 return {module,reads,uid};
}
test('mentoring notices use the existing server-only read and are scoped to the authenticated learner',async()=>{
 const {module,reads,uid}=feed();const data=await module.loadNotices();
 const mentoring=reads.find(r=>r.table==='mentoring_requests');
 assert.equal(mentoring.privileged,true);assert.ok(mentoring.filters.some(f=>f[0]==='eq'&&f[1]==='learner_id'&&f[2]===uid));
 assert.equal(data.notices[0].id,'mentoring:request1:confirmed');assert.deepEqual(data.unavailable,[]);
 assert.ok(reads.filter(r=>r.table!=='mentoring_requests').every(r=>!r.privileged));
});
test('one unavailable source preserves notices from healthy sources and reports the incomplete feed',async()=>{
 for(const setup of [{failed:['organization_messages']},{rejected:['organization_messages']}]){
  const {module}=feed(setup);const data=await module.loadNotices();
  assert.equal(data.notices.length,1);assert.deepEqual(data.unavailable,['organization_messages']);
 }
});
test('preference and read-state errors fail closed rather than inventing the users settings',async()=>{
 for(const table of ['notice_preferences','notice_read_states']){
  const {module}=feed({failed:[table]});await assert.rejects(()=>module.loadNotices(),/NOTIFICATIONS_UNAVAILABLE/);
 }
});
test('a logged-out request does not read privileged or personal notice sources',async()=>{
 const {module,reads}=feed({signedIn:false});assert.equal(await module.loadNotices(),null);assert.equal(reads.length,0);
});

test('system titles follow the reader language while announcements keep their authored words',async()=>{
 const at=new Date().toISOString();
 const rows={
  user_inbox_notifications:[{id:'i1',category:'operations',title:'Te pidieron una firma: Contrato 2026',href:'/documentos',created_at:at}],
  business_ops_notifications:[{id:'w1',organization_id:'o1',kind:'leave.approved',title:'Tu solicitud de ausencia fue aprobada',created_at:at}],
  announcements_for_me:[{id:'a1',title:'Nueva asignación',priority:'info',published_at:at,starts_at:at}],
 };
 const titles=async locale=>Object.fromEntries((await feed({locale,rows}).module.loadNotices()).notices.map(n=>[n.id,n.title]));
 const en=await titles('en');
 assert.equal(en['inbox:i1'],'Your signature was requested: Contrato 2026');
 assert.equal(en['workforce:w1'],'Your time off request was approved');
 assert.equal(en['mentoring:request1:confirmed'],'Your mentoring request changed status');
 assert.equal(en['announcement:a1'],'Nueva asignación');
 assert.equal((await titles('es'))['workforce:w1'],'Tu solicitud de ausencia fue aprobada');
});
