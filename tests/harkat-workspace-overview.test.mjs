import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {crmPipeline} from '../lib/crm.ts';
import {crmTasks,crmSegment,CRM_SEGMENTS} from '../lib/crm-workspace.ts';
import {createFixture,insertRows,legacyActive,legacySql,overview,now,id,stages} from './helpers/harkat-overview-fixture.mjs';
const task=t=>({...t,next_step_at:new Date(t.next_step_at).toISOString()});
async function assertParity(db,at=now){
 const rows=await legacyActive(db),pipeline=crmPipeline(rows,at),tasks=crmTasks(rows,at);
 for(const view of ['resumen','pipeline','actividad']){
  const r=await overview(db,view,1,at);assert.deepEqual(r.pipeline,pipeline,view);
  assert.deepEqual(r.segments,Object.fromEntries(CRM_SEGMENTS.map(s=>[s,rows.filter(a=>crmSegment(a.stage)===s).length])));
  assert.equal(r.task_count,tasks.length);assert.equal(r.overdue_task_count,tasks.filter(t=>t.bucket==='vencida').length);
  assert.deepEqual(r.tasks.map(task),(view==='pipeline'?[]:tasks.slice(0,view==='resumen'?6:50)).map(task));
  for(const stage of stages)assert.deepEqual(r.cards.filter(a=>a.stage===stage).map(a=>a.id),view==='pipeline'?rows.filter(a=>a.stage===stage).slice(0,12).map(a=>a.id):[]);
 }
 return tasks;
}
test('real SQL preserves full aggregates, cards and all follow-ups across pages with service-only privileges',async()=>{
 const db=await createFixture();
 try{
  await db.exec('set role service_role');
  const tasks=await assertParity(db);
  const seen=[];
  for(let page=1;page<=Math.ceil(tasks.length/50);page++){
   const r=await overview(db,'actividad',page);assert.equal(r.task_page,page);seen.push(...r.tasks.map(task));
  }
  assert.deepEqual(seen,tasks.map(task));
  assert.equal((await overview(db,'actividad',999999999)).task_page,Math.ceil(tasks.length/50));
  assert.equal((await overview(db,'actividad',0)).task_page,1);
  assert.equal(await overview(db,'unknown'),null);assert.equal(await overview(db,'resumen',1,null),null);
  for(const role of ['anon','authenticated']){await db.exec(`reset role;set role ${role}`);await assert.rejects(overview(db),/permission denied/);}
  await db.exec('reset role');
  await db.exec(`insert into crm_accounts(id,name,stage,source,expected_mxn_cents,updated_at) select gen_random_uuid(),'Extra '||i,'lead','web',100,now() from generate_series(1,20001) i`);
  await assertParity(db);
  const large=await overview(db);assert.ok(large.pipeline.byStage.lead.count>20000);assert.ok(large.tasks.length<=6);
 }finally{await db.close();}
});
test('UTC month/day/week boundaries, fractional-cent rounding and millisecond-stable task ties match existing JS',async()=>{
 const db=await createFixture(0);
 try{
  await assertParity(db);
  const cases=[
   [{stage:'lead',expected_mxn_cents:10}],
   [{stage:'lead',expected_mxn_cents:1},{stage:'contacted',expected_mxn_cents:3}],
   [{stage:'lead',expected_mxn_cents:3},{stage:'contacted',expected_mxn_cents:3}],
   [{stage:'won',closed_at:'2026-10-31T23:59:59.999999Z',expected_mxn_cents:100},{stage:'lost',closed_at:'2026-11-01T00:00:00Z',expected_mxn_cents:1}],
   [{stage:'nurture',next_step_at:'2026-11-11T11:00:00Z'},{stage:'on_hold',next_step_at:'2026-11-10T23:59:59.999Z'},{stage:'demo',next_step_at:'2026-11-18T23:59:59.999Z'}],
   [{stage:'lead',next_step_at:'2026-11-11T12:00:00.0009Z',updated_at:'2026-11-11T10:00:01Z'},{stage:'demo',next_step_at:'2026-11-11T12:00:00.0001Z',updated_at:'2026-11-11T10:00:00Z'}],
   [{stage:'lead',next_step_at:'infinity'},{stage:'lead',next_step_at:'-infinity'}],
   Array.from({length:121},(_,i)=>({stage:stages[i%11],expected_mxn_cents:100000000000-i})),
  ];
  for(const rows of cases){
   await db.exec('begin;delete from crm_accounts');
   await insertRows(db,rows.map((r,i)=>({id:id(i+1),name:'Caso '+i,stage:'lead',source:'web',expected_mxn_cents:1,expected_seats:null,next_step:'Revisar',next_step_at:null,updated_at:'2026-11-11T10:00:00Z',...r})));
   for(const at of [now,new Date('2026-11-01T00:00:00Z'),new Date('2026-11-18T00:00:00Z')])await assertParity(db,at);
   await db.exec('rollback');
  }
 }finally{await db.close();}
});
test('synthetic before/after measures portfolio transfer separately from real Web Vitals',{skip:!process.env.HARKAT_OVERVIEW_METRICS_OUT},async()=>{
 const db=await createFixture();
 try{
  const before=[],after=[],pipeline=[],activity=[];let previous,r;
  for(let sample=0;sample<6;sample++){
   let start=performance.now();const rows=[],archives=[];
   for(let offset=0;;offset+=250){const batch=(await db.query(legacySql+' limit 250 offset $1',[offset])).rows.map(r=>r.row);rows.push(...batch);if(batch.length<250)break;}
   for(let offset=0;;offset+=250){const batch=(await db.query('select account_id,archived_at from crm_outbound_account_archives order by account_id limit 250 offset $1',[offset])).rows;archives.push(...batch);if(batch.length<250)break;}
   const ids=new Set(archives.map(a=>a.account_id)),active=rows.filter(a=>!ids.has(a.id));crmPipeline(active,now);crmTasks(active,now);
   previous={rows,archives};if(sample)before.push(performance.now()-start);
   start=performance.now();r=await overview(db);if(sample)after.push(performance.now()-start);
   start=performance.now();await overview(db,'pipeline');if(sample)pipeline.push(performance.now()-start);
   start=performance.now();await overview(db,'actividad');if(sample)activity.push(performance.now()-start);
  }
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const metrics={environment:'PGlite local; 2362 synthetic accounts, no contacts; 1 warmup + 5 samples; fixed clock; no network/CPU throttling',baseline:{accounts:previous.rows.length,portfolioRequests:Math.floor(previous.rows.length/250)+1+Math.floor(previous.archives.length/250)+1,jsonBytes:Buffer.byteLength(JSON.stringify(previous)),medianMs:median(before)},summary:{portfolioRequests:1,tasks:r.tasks.length,jsonBytes:Buffer.byteLength(JSON.stringify(r)),medianMs:median(after)},pipeline:{portfolioRequests:1,maxCards:132,medianMs:median(pipeline)},activity:{portfolioRequests:1,pageSize:50,medianMs:median(activity)}};
  writeFileSync(process.env.HARKAT_OVERVIEW_METRICS_OUT,JSON.stringify(metrics,null,2)+'\n');console.log('SYNTHETIC_METRICS',JSON.stringify(metrics));
 }finally{await db.close();}
});
