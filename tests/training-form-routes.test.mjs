import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import ts from 'typescript';
import {trainingSavedResponse,sendTrainingForm} from '../lib/training-form.ts';
import {boundedForm} from '../lib/bounded-form.ts';
import {trustedWorkspaceMutation,isUuid} from '../lib/workspace-sandbox.ts';
import {readTrainingScores} from '../lib/training-score-input.ts';
import {readTrainingDecisions} from '../lib/training-decision-input.ts';
const actor='00000000-0000-4000-8000-000000000001',org='00000000-0000-4000-8000-000000000002';
const activity={key:'cs-pilot-task',route:'customer_success',kind:'deliverable',competencies:['communication'],decisions:[]};
function load(path,mocks){const out={exports:{}};const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',js)(key=>{if(!(key in mocks))throw Error('Missing '+key);return mocks[key]},out,out.exports);return out.exports;}
function client(tables,rpcError=null){return{rpc:async()=>({error:rpcError}),from(table){const row=tables[table];const q={select:()=>q,eq:()=>q,single:async()=>({data:row,error:null}),maybeSingle:async()=>({data:row,error:null})};return q;}};}
const request=(url,fields,json=true)=>{const f=new FormData();for(const[k,v]of Object.entries(fields))f.set(k,v);return new Request('https://fixture.test'+url,{method:'POST',headers:{origin:'https://fixture.test',...(json?{accept:'application/json'}:{})},body:f});};
function learner(error=null){const db=client({learning_activity_catalog:{id:71}},error);return load('app/api/role-training/route.ts',{'../../../lib/training-score-input':{readTrainingScores},'../../../lib/training-decision-input':{readTrainingDecisions},'../../../lib/training-form':{trainingSavedResponse},'../../../lib/bounded-form':{boundedForm},'../../../lib/role-training-server':{roleTrainingEnabled:()=>true,roleTrainingSession:async()=>({user:{id:actor},profile:{},supabase:db})},'../../../lib/workspace-sandbox':{trustedWorkspaceMutation,isUuid},'../../../lib/admin':{createAdminSupabase:()=>db},'../../../lib/customer-success-course':{hasCustomerSuccessCourse:()=>true},'../../../lib/role-training-content':{findTrainingActivity:key=>key===activity.key?activity:null,gradeTrainingDecisions:()=>{}},'../../../lib/competency-matrix':{COMPETENCIES:{communication:'Comunicación'},validScores:()=>true},'../../../lib/professional-route-content':{PROFESSIONAL_ROUTES:[{key:'account_manager'}]},'../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})}});}
const submission={action:'submit',activity:activity.key,organization_id:org,route:'account_manager',request_id:actor,draft:'Respuesta que permanece en el formulario.',assistance:'guided',score_communication:'3'};
test('real learner handler returns current activity/team/route to JSON and native callers',async()=>{
 for(const json of [true,false]){const r=await learner().POST(request('/api/role-training',submission,json));const location=json?(await r.json()).redirectTo:r.headers.get('location');const url=new URL(location,'https://fixture.test');assert.equal(url.searchParams.get('activity'),activity.key);assert.equal(url.searchParams.get('organization_id'),org);assert.equal(url.searchParams.get('route'),'account_manager');assert.equal(url.searchParams.get('result'),'submitted');assert.equal(url.hash,'#'+activity.key);assert.equal(r.status,json?200:303);}
});
test('real learner handler error reaches inline form as actionable conflict, not navigation',async()=>{
 const route=learner({message:'INSUFFICIENT_REVIEWERS'}),body=new FormData();for(const[k,v]of Object.entries(submission))body.set(k,v);
 const result=await sendTrainingForm('/api/role-training',body,async(url,init)=>route.POST(new Request('https://fixture.test'+url,{...init,headers:{...init.headers,origin:'https://fixture.test'}})));
 assert.equal(result.status,'error');assert.match(result.message,/revisores/);assert.equal(body.get('draft'),submission.draft);
});
function reviewer({pending=false,rpcError=null,runReadError=false}={}){const sub={id:actor,user_id:org,organization_id:pending?org:null,activity_id:71};const db=client({learning_practice_submissions:sub,learning_activity_catalog:{competencies:['communication']},learning_project_review_runs:pending?{state:'pending'}:null},rpcError);if(runReadError){const original=db.from.bind(db);db.from=table=>table==='learning_project_review_runs'?{select:()=>({eq:()=>({maybeSingle:async()=>({error:Error('private')})})})}:original(table);}
 return load('app/api/role-training/review/route.ts',{'../../../../lib/training-score-input':{readTrainingScores},'../../../../lib/training-form':{trainingSavedResponse},'../../../../lib/bounded-form':{boundedForm},'../../../../lib/role-training-server':{roleTrainingEnabled:()=>true,roleTrainingSession:async()=>({user:{id:actor},profile:{role:'manager'},supabase:db})},'../../../../lib/workspace-sandbox':{trustedWorkspaceMutation,isUuid},'../../../../lib/admin':{createAdminSupabase:()=>db},'../../../../lib/competency-matrix':{validScores:()=>true},'../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},'../../../../lib/workspace-pages':{}});}
const reviewFields={submission_id:actor,score_communication:'3',assistance:'guided',feedback:'Feedback con evidencia y un siguiente paso verificable.'};
test('real reviewer handler keeps team and confirms saved in both pending and complete cases',async()=>{
 for(const pending of [true,false]){const response=await reviewer({pending}).POST(request('/api/role-training/review',reviewFields));const location=(await response.json()).redirectTo;const url=new URL(location,'https://fixture.test');assert.equal(url.pathname,'/role-training/review');assert.equal(url.searchParams.get('result'),'saved');if(pending)assert.equal(url.searchParams.get('organization_id'),org);}
});
test('already saved review with failed status read is surfaced as saved/pending instead of retry',async()=>{
 const route=reviewer({runReadError:true});const body=new FormData();for(const[k,v]of Object.entries(reviewFields))body.set(k,v);
 const result=await sendTrainingForm('/api/role-training/review',body,async(url,init)=>route.POST(new Request('https://fixture.test'+url,{...init,headers:{...init.headers,origin:'https://fixture.test'}})));
 assert.equal(result.status,'saved');assert.match(result.message,/no vuelvas a enviar/);assert.equal(body.get('feedback'),reviewFields.feedback);
});
test('review save returns to the selected queue and team, sanitizing unknown filters',async()=>{
 for(const filter of ['pending','reviewed','changes','all','https://outside.test']){const response=await reviewer({pending:true}).POST(request('/api/role-training/review',{...reviewFields,queue:filter}));const location=(await response.json()).redirectTo;const url=new URL(location,'https://fixture.test');assert.equal(url.pathname,'/role-training/review');assert.equal(url.searchParams.get('queue'),filter.startsWith('https:')?'pending':filter);assert.equal(url.searchParams.get('organization_id'),org);}
});
test('learner and reviewer reject blank or noncanonical rubric values instead of converting them to zero',async()=>{
 for(const value of ['', ' ', '00', '+0', '0.0', '0e0', '4.0', '-0']){
  const learnerResponse=await learner().POST(request('/api/role-training',{...submission,score_communication:value}));
  assert.equal(learnerResponse.status,400,'learner '+JSON.stringify(value));
  const reviewerResponse=await reviewer().POST(request('/api/role-training/review',{...reviewFields,score_communication:value}));
  assert.equal(reviewerResponse.status,400,'reviewer '+JSON.stringify(value));
 }
});
test('duplicate rubric fields are rejected by both real handlers',async()=>{
 for(const [url,route,fields] of [['/api/role-training',learner(),submission],['/api/role-training/review',reviewer(),reviewFields]]){
  const form=new FormData();for(const [key,value]of Object.entries(fields))form.set(key,value);
  form.append('score_communication','0');
  const response=await route.POST(new Request('https://fixture.test'+url,{method:'POST',headers:{origin:'https://fixture.test',accept:'application/json'},body:form}));
  assert.equal(response.status,400);
 }
});

test('real learner handler rejects duplicated and out-of-range decisions, but accepts unique canonical choices',async()=>{
  const saved=activity.decisions;
  activity.decisions=[{options:['first','second'],correct:1}];
  try{
    for(const value of ['', '00', '2', '-1', '+1', '1.0']){
      const response=await learner().POST(request('/api/role-training',{...submission,decision_0:value}));
      assert.equal(response.status,400,'choice '+JSON.stringify(value));
    }
    const missing=await learner().POST(request('/api/role-training',submission));
    assert.equal(missing.status,400,'missing answer');
    const body=new FormData();
    for(const [key,value] of Object.entries({...submission,decision_0:'1'}))body.set(key,value);
    body.append('decision_0','0');
    const duplicated=await learner().POST(new Request('https://fixture.test/api/role-training',{
      method:'POST',headers:{origin:'https://fixture.test',accept:'application/json'},body,
    }));
    assert.equal(duplicated.status,400,'duplicate answer');
    const valid=await learner().POST(request('/api/role-training',{...submission,decision_0:'1'}));
    assert.equal(valid.status,200,'canonical answer');
  }finally{activity.decisions=saved;}
});
