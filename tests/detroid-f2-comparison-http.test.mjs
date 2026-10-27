import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {academicDatabase,owner,outsider} from './helpers/detroid-academic-db.mjs';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {privateComparison} from '../lib/detroid/private-comparison.ts';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
const {sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const {supabaseAttemptRepository,personalAttemptAccess,supabaseComparisonPair}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const sessionId='66666666-6666-4666-8666-666666666666';
test('comparison HTTP → session dispatcher → saved histories: locale, revisions, ownership, revocation and closed input',async()=>{
 const db=await academicDatabase();try{
  await db.exec(`reset role;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   insert into auth.users(id) values('${owner}');insert into auth.sessions values('${sessionId}','${owner}',null);`);
  await db.exec(await readFile(new URL('../supabase/local_qa_drafts/detroid_session_dispatch.DRAFT.sql',import.meta.url),'utf8'));
  await db.exec('set role service_role');
  const client=sessionBoundDetroidClient({async rpc(_name,args){
   try{return {data:(await db.query('select public.detroid_session_dispatch($1,$2,$3,$4) result',[args.p_actor,args.p_session,args.p_operation,args.p_args])).rows[0].result,error:null};}
   catch(error){return {data:null,error:{code:error.code,message:error.message}};}
  }},{actorId:owner,sessionId});
  const actor={id:owner,active:true},scenario=async()=>FIRST_CHAPTER;
  const service=attemptService({repository:supabaseAttemptRepository(client,owner),access:personalAttemptAccess,scenario,
   compareAttempts:(actor,input)=>privateComparison({readPair:supabaseComparisonPair(client),scenario,allowed:async()=>true,compare:compareSavedAttempts},actor,input)});
  for(const id of ['left','right']){
   await service.start(actor,{id,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Faro'});
   for(const [i,[node,choice]]of [['request','promise'],['commitment','check'],['review','recover']].entries())await service.submit(actor,id,i,{node,choice,requestId:`r${i}`,reason:'Mi texto permanece tal como lo escribió la persona.',confidence:70,assistance:'independent'});
  }
  let signed=true,rate=true,enabled=true;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>enabled,personalDetroidSession:async()=>signed?{actor,service}:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:rate})},
  });
  const query='view=comparison&left=left&right=right&leftRevision=3&rightRevision=3';
  const get=(q=query)=>routes.GET(new Request('https://qa.example.test/api/detroid?'+q));
  const spanish=(await (await get()).json()).decisions[0].title;
  for(const locale of ['es','en','pt','fr']){
   const response=await get(query+'&locale='+locale);assert.equal(response.status,200);
   assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('vary'),'Cookie, Authorization');
   const body=await response.json();assert.equal(body.kind,'saved_attempt_comparison');assert.equal(body.grantsIndependentEvidence,false);
   assert.equal(body.decisions[0].left.reason,'Mi texto permanece tal como lo escribió la persona.');
   if(locale!=='es')assert.notEqual(body.decisions[0].title,spanish);
   for(const key of ['ownerId','commands','rules','rubric','sessionId'])assert.equal(Object.hasOwn(body,key),false);
  }
  for(const suffix of ['&left=left','&policy=relaxed','&metrics=100','&organizationId=org-a','&locale=xx','&rightRevision=3'])assert.equal((await get(query+suffix)).status,400);
  for(const rev of ['-1','3.0','3e0','03','9007199254740992'])assert.equal((await get(query.replace('leftRevision=3','leftRevision='+rev))).status,400);
  assert.equal((await get(query.replace('leftRevision=3','leftRevision=2'))).status,409);
  rate=false;assert.equal((await get()).status,429);rate=true;
  signed=false;assert.equal((await get()).status,401);signed=true;
  await db.query('update codezero_private.detroid_attempts set owner_id=$1 where id=$2',[outsider,'right']);
  assert.equal((await get()).status,404);
  await db.query('update codezero_private.detroid_attempts set owner_id=$1 where id=$2',[owner,'right']);
  await db.exec(`reset role;delete from auth.sessions where id='${sessionId}';set role service_role`);
  assert.equal((await get()).status,403);
  enabled=false;assert.equal((await get()).status,404);
 }finally{await db.close();}
});
