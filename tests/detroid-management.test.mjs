import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeManagement,executeManagement} from '../lib/detroid/enterprise/management.ts';
import {decodeManagementRead,managementFailure} from '../lib/detroid/enterprise/management-http.ts';
import {loadTs} from './helpers/load-typescript.mjs';
const actor='00000000-0000-4000-8000-000000000101',org='00000000-0000-4000-8000-000000000001',team='00000000-0000-4000-8000-000000000011';
const base={kind:'company',action:'save',organizationId:org,resourceId:'ficticia',version:1,expectedRevision:0,requestId:'save-1',payload:{name:'Ficticia',sector:'Logística',context:'Empresa ficticia',challenges:['Alcance'],resources:['Equipo'],objectives:['Comprobar']}};
const snapshot={profile:{id:actor,status:'active'},organization:{id:org,active:true},membership:{userId:actor,organizationId:org,role:'admin',active:true},laboratoryGrants:[]};
const access={loadAccessSnapshot:async()=>snapshot};
test('management wire rejects identity/approval/revision injection and mismatched decision idempotency',()=>{
 assert.deepEqual(decodeManagement(base),base);
 for(const b of [{...base,actorId:actor},{...base,approved:true},{...base,expectedRevision:-1},{...base,teamId:team},{...base,payload:{...base.payload,approved:true}},{...base,participantId:actor},{...base,resourceId:'__proto__'}])assert.equal(decodeManagement(b),null);
 const c={...base,kind:'team',action:'decide',teamId:team,payload:{requestId:'save-1',node:'request',choice:'ask',reason:'Reviso capacidad y alcance.',confidence:50,assistance:'independent'}};
 assert.deepEqual(decodeManagement(c),c);assert.equal(decodeManagement({...c,payload:{...c.payload,requestId:'different'}}),null);
 for(const query of ['kind=company&organizationId='+org+'&resourceId=x&teamId='+team,'kind=context&organizationId='+org+'&organizationId='+org,'kind=team&resourceId=x&organizationId='+org,'kind=context&approved=true'])assert.equal(decodeManagementRead(new URLSearchParams(query)),null);
});
test('dispatcher fixes scope and actor, denies impersonated deliveries, and reports unknown outcome after revocation',async()=>{
 let called=0,valid=true;const calls=[];
 const services={actorId:actor,access,revalidate:async()=>valid,company:{save:async(...args)=>{called++;calls.push(args);return {revision:1,companyId:'ficticia'};}}};
 await executeManagement(services,base);assert.equal(calls[0][0],actor);assert.equal(calls[0][1].organizationId,org);
 valid=false;await assert.rejects(executeManagement(services,base),/FORBIDDEN/);assert.equal(called,1);
 valid=true;services.company.save=async()=>{valid=false;called++;return {revision:2};};await assert.rejects(executeManagement(services,base),/OPERATION_STATUS_UNKNOWN/);assert.equal(called,2);
 valid=true;await assert.rejects(executeManagement(services,{...base,kind:'evaluation',action:'submit',teamId:team,participantId:'00000000-0000-4000-8000-000000000102',payload:{deliverables:[]}}),/FORBIDDEN/);
});
test('private HTTP guard blocks disabled, cross-origin, malformed/query bodies and strips sensitive errors',async()=>{
 let enabled=true,authenticated=true,calls=0;
 const s={actorId:actor,context:async()=>({organizations:[]}),read:async()=>({revision:2})};
 const route=loadTs('app/api/detroid/management/route.ts',{
 '../../../../lib/detroid/enterprise/management-server':{prismaManagementEnabled:()=>enabled,corporateManagementSession:async()=>authenticated?s:null},
 '../../../../lib/detroid/enterprise/management':{decodeManagement,executeManagement:async(_s,c)=>{calls++;if(c.requestId==='crash')throw Error('secret database host');return {revision:1,companyId:c.resourceId};}},
 '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
 '../../../../lib/workspace-sandbox':{trustedWorkspaceMutation:r=>r.headers.get('origin')==='https://garciloga.test'},
 });
 const req=(body=base,origin='https://garciloga.test',suffix='')=>new Request('https://garciloga.test/api/detroid/management'+suffix,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 enabled=false;assert.equal((await route.POST(req())).status,404);enabled=true;
 assert.equal((await route.POST(req(base,'https://evil.test'))).status,403);
 assert.equal((await route.POST(req(base,undefined,'?actorId=other'))).status,400);
 authenticated=false;assert.equal((await route.POST(req())).status,401);authenticated=true;
 assert.equal((await route.POST(req({...base,payload:{...base.payload,approved:true}}))).status,400);assert.equal(calls,0);
 const ok=await route.POST(req());assert.equal(ok.status,200);assert.match(ok.headers.get('cache-control'),/no-store/);assert.deepEqual((await ok.json()).receipt,{revision:1,companyId:'ficticia'});
 const unknown=await route.POST(req({...base,requestId:'crash'}));assert.equal(unknown.status,503);assert.deepEqual(await unknown.json(),{error:'OPERATION_STATUS_UNKNOWN'});
 assert.equal((await route.GET(new Request('https://garciloga.test/api/detroid/management?kind=context&organizationId='+org))).status,200);
 assert.equal((await managementFailure(Error('REVISION_CONFLICT'))).status,409);
});
