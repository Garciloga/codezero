import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeWrite,failure} from '../lib/detroid/http.ts';
import {loadTs} from './helpers/load-typescript.mjs';
const {detroidEnabled,prismaExperienceEnabled}=loadTs('lib/detroid/server.ts',{'../workspace-server':{},'../admin':{}});
const command={requestId:'r1',node:'request',choice:'promise',reason:'Consideré el impacto y la capacidad.',confidence:70,assistance:'independent'};
test('wire accepts clean commands and rejects scores, actor IDs, scopes and malformed values',()=>{
 const request={action:'submit',id:'attempt-1',revision:0,command};
 assert.deepEqual(decodeWrite(request),request);
 for(const body of [null,[],{...request,ownerId:'other'},{...request,organizationId:'org'},{...request,revision:-1},{...request,command:{...command,metrics:{trust:100}}},{...request,command:{...command,confidence:NaN}},{...request,command:{...command,node:null}}])assert.equal(decodeWrite(body),null);
 assert.equal(decodeWrite({action:'explore',id:'attempt-1',forkSequence:1,commands:[]}).action,'explore');
 assert.equal(decodeWrite({action:'explore',id:'attempt-1',forkSequence:1,commands:Array(51).fill(command)}),null);
});
test('feature requires explicit sandbox flag and never activates in production',()=>{
 const env={CODEZERO_DETROID:'1',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_SANDBOX_PROJECT_REF:'local',NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54321'};
 assert.equal(detroidEnabled(env),true);assert.equal(detroidEnabled({...env,CODEZERO_DETROID:'0'}),false);
 assert.equal(detroidEnabled({...env,VERCEL_ENV:'production'}),false);
 assert.equal(detroidEnabled({...env,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
});
test('failures preserve conflict status and do not publish database messages',async()=>{
 assert.equal(failure(Error('REVISION_CONFLICT')).status,409);
 assert.equal(failure(Error('NOT_FOUND')).status,404);
 const response=failure(Error('database host private detail'));assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{error:'DETROID_UNAVAILABLE'});
});

test('Prisma experience is opt-in and inherits all sandbox/production restrictions',()=>{
 const env={CODEZERO_DETROID:'1',CODEZERO_DETROID_EXPERIENCE:'1',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_SANDBOX_PROJECT_REF:'local',NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54321'};
 assert.equal(prismaExperienceEnabled(env),true);
 for(const patch of [{CODEZERO_DETROID_EXPERIENCE:undefined},{CODEZERO_DETROID:'0'},{VERCEL_ENV:'production'},{CODEZERO_ENVIRONMENT:'production'},{NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}])assert.equal(prismaExperienceEnabled({...env,...patch}),false);
});
