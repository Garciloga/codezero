import * as adapters from '../lib/talent/hiring/adapters.ts';
// Actual route -> actual service -> real PostgreSQL (PGlite).
// Only session resolution and Supabase transport are replaced; RLS and SQL are real.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import * as domain from '../lib/talent/assessment/domain.ts';
import * as documents from '../lib/talent/assessment/documents.ts';
import * as calendar from '../lib/talent/assessment/calendar.ts';
import * as core from '../lib/talent/core/index.ts';
import {BASELINE_STUB,seedSql,users,ids,ORG_A,ORG_B} from './fixtures/talent-foundation.mjs';
const require=createRequire(import.meta.url),pg=new PGlite();
let actor=users.recruiterA,org=ORG_A,role='recruiter',enabled=true;
function load(path,dependencies){
  const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('require','module','exports',code)(name=>name in dependencies?dependencies[name]:require(name),module,module.exports);
  return module.exports;
}
class Query {
  constructor(table){assert.match(table,/^[a-z0-9_]+$/);this.table=table;this.columns='*';this.filters=[];}
  select(columns='*'){assert.match(columns,/^[a-z0-9_,*]+$/);this.columns=columns;return this;}
  eq(key,value){assert.match(key,/^[a-z0-9_]+$/);this.filters.push([key,value]);return this;}
  insert(value){this.operation='insert';this.value=value;return this;}
  update(value){this.operation='update';this.value=value;return this;}
  order(key,{ascending=true}={}){assert.match(key,/^[a-z0-9_]+$/);this.sort=key+' '+(ascending?'asc':'desc');return this;}
  limit(n){this.maximum=n;return this;}
  single(){this.one=true;return this;}
  async then(resolve,reject){
    try{
      await pg.exec(`reset role;select set_config('request.jwt.claim.sub','${actor}',false);set role authenticated`);
      const params=[],param=v=>{params.push(v!==null&&typeof v==='object'?JSON.stringify(v):v);return '$'+params.length;};
      let sql;
      if(this.operation==='insert'){
        const keys=Object.keys(this.value);
        sql=`insert into public.${this.table}(${keys.join(',')}) values(${keys.map(k=>param(this.value[k])).join(',')}) returning ${this.columns}`;
      }else{
        let start=this.operation==='update'?`update public.${this.table} set ${Object.entries(this.value).map(([k,v])=>k+'='+param(v)).join(',')}`:
          `select ${this.columns} from public.${this.table}`;
        if(this.filters.length)start+=' where '+this.filters.map(([k,v])=>k+'='+param(v)).join(' and ');
        sql=start+(this.operation==='update'?' returning '+this.columns:(this.sort?' order by '+this.sort:'')+(this.maximum?' limit '+this.maximum:''));
      }
      const result=await pg.query(sql,params);
      await pg.exec('reset role');
      resolve(this.one?result.rows.length===1?{data:result.rows[0],error:null}:{data:null,error:{message:'TALENT_NOT_FOUND'}}:{data:result.rows,error:null});
    }catch(e){await pg.exec('reset role');resolve({data:null,error:{message:e.message,code:e.code}});}
  }
}
const transport={from:table=>new Query(table)};
const service=load('lib/talent/assessment/server.ts',{
  'server-only':{},
  '../../supabase-server':{createServerSupabase:async()=>transport},
  '../server/authz':{requireTalent:async(requestOrg,permission)=>{
    if(!enabled)throw new core.TalentError('TALENT_DISABLED');
    if(requestOrg!==org||!core.can(role,permission))throw new core.TalentError('TALENT_FORBIDDEN');
    return {userId:actor,organizationId:org,role,candidateIds:[],flags:[]};
  }},
  '../core/index.ts':core,'./domain.ts':domain,'./documents.ts':documents,'./calendar.ts':calendar,'../hiring/adapters.ts':adapters,
});
const route=load('app/api/talent/[organizationId]/assessment/route.ts',{
  '../../../../../lib/talent/core/index.ts':core,
  '../../../../../lib/talent/assessment/domain.ts':domain,
  '../../../../../lib/talent/assessment/server':service,
});
const context=()=>({params:Promise.resolve({organizationId:ORG_A})});
async function post(body,origin='http://localhost'){
  const response=await route.POST(new Request('http://localhost/api/talent/'+ORG_A+'/assessment',
    {method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),context());
  return {status:response.status,data:await response.json(),headers:response.headers};
}
try{
  await pg.exec(BASELINE_STUB);
  await pg.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
  await pg.exec(seedSql());
  await pg.exec(readFileSync('scripts/talent-05/schema.sql','utf8'));
  assert.equal((await post({action:'start',applicationId:ids.appA,program:'customer_success'},'https://other.example')).status,403);
  enabled=false;assert.equal((await post({action:'start',applicationId:ids.appA,program:'customer_success'})).status,404);enabled=true;
  const created=await post({action:'start',applicationId:ids.appA,program:'customer_success'});
  assert.equal(created.status,200,JSON.stringify(created.data));
  const runId=created.data.id;
  let room=await service.dossier(ORG_A,runId);
  assert.equal(room.rubric.criteria.length,15);assert.equal(room.candidate.full_name,'Ana');
  const draft=domain.preliminary(room.rubric,[]);
  let saved=await post({action:'save',runId,expectedVersion:0,review:draft});
  assert.equal(saved.status,200,JSON.stringify(saved.data));
  assert.equal((await post({action:'save',runId,expectedVersion:0,review:draft})).status,409);
  const form=new FormData();
  form.set('file',new File(['evidencia de prueba'],'prueba.txt',{type:'text/plain'}));form.set('applicationId',ids.appA);form.set('shareable','true');
  let response=await route.POST(new Request('http://localhost/api/talent/'+ORG_A+'/assessment',{method:'POST',headers:{origin:'http://localhost'},body:form}),context());
  assert.equal(response.status,200,await response.text());
  room=await service.dossier(ORG_A,runId);
  assert.equal(room.documents.length,1);
  const full={status:'human_validated',recommendation:'Revisar evidencia con el comité',observations:room.rubric.criteria.map(c=>({
    criterionId:c.id,response:'Respuesta registrada',notes:'NO EXPORTAR',justification:'Evidencia verificada',score:3,evidenceIds:[room.documents[0].id]}))};
  saved=await post({action:'save',runId,expectedVersion:1,review:full});
  assert.equal(saved.status,200,JSON.stringify(saved.data));
  assert.equal((await post({action:'committee',revisionId:saved.data.id,recommendation:'hold',rationale:'Pedir seguimiento'})).status,200);
  assert.equal((await post({action:'export',runId,revisionId:saved.data.id})).status,403);
  await pg.exec(`select set_config('request.jwt.claim.sub','${actor}',false);set role authenticated`);
  await pg.query("insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'sharing_with_client',true,'1',$3)",[ORG_A,ids.candA,actor]);
  await pg.exec('reset role');
  const exported=await post({action:'export',runId,revisionId:saved.data.id});
  assert.equal(exported.status,200,JSON.stringify(exported.data));
  assert.equal(exported.data.evaluationVersion,2);
  assert.equal(exported.data.documents[0].name,'prueba.txt');
  assert.ok(!JSON.stringify(exported.data).includes('NO EXPORTAR'));
  assert.ok(!JSON.stringify(exported.data).includes('content_base64'));
  assert.equal(exported.headers.get('cache-control'),'private, no-store');
  assert.equal((await post({action:'schedule',applicationId:ids.appA,date:'2026-11-06T16:00:00Z',duration:45})).status,200);
  response=await route.GET(new Request('http://localhost/api/talent/'+ORG_A+'/assessment?action=calendar&run='+runId),context());
  assert.equal(response.status,200);
  assert.match(await response.text(),/DTSTART:20261106T160000Z/);
  response=await route.GET(new Request('http://localhost/api/talent/'+ORG_A+'/assessment?action=document&id='+room.documents[0].id),context());
  assert.equal(response.status,200);assert.equal(await response.text(),'evidencia de prueba');
  assert.match(response.headers.get('content-disposition'),/^attachment/);
  // Authenticated tenant B and unassigned HM cannot use guessed IDs.
  actor=users.ownerB;org=ORG_B;role='owner';
  response=await route.GET(new Request('http://localhost/api/talent/'+ORG_A+'/assessment?run='+runId),context());
  assert.equal(response.status,403);
  actor=users.hmA2;org=ORG_A;role='hiring_manager';
  response=await route.GET(new Request('http://localhost/api/talent/'+ORG_A+'/assessment?run='+runId),context());
  assert.equal(response.status,404);
  actor=users.candidateA;role='candidate';
  response=await route.GET(new Request('http://localhost/api/talent/'+ORG_A+'/assessment?run='+runId),context());
  assert.equal(response.status,403);
  console.log('PASS actual route -> service -> SQL: CSRF, flags, official template, draft, conflict, file, human review, committee, consent, export, calendar, download and tenancy');
}finally{await pg.close();}
