import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path,overrides={}) {
 const code=ts.transpileModule(readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const fileUrl=new URL('../'+path,import.meta.url);
 // Unmocked relative imports resolve from the loaded file, not from tests/.
 const resolve=name=>name.endsWith("/operation-observability")?{observeOperation:(_event,handler)=>handler}:Object.hasOwn(overrides,name)?overrides[name]:require(name.startsWith('.')?fileURLToPath(new URL(name,fileUrl)):name);
 const module={exports:{}};new Function('require','module','exports',code)(resolve,module,module.exports);return module.exports;
}
const {normalizeSupportEvidence,MAX_SUPPORT_EVIDENCE_BYTES}=load('lib/support-evidence.ts');
const sharp=require('sharp');
test('evidence decoder: valid PNG/JPEG/WebP are normalized without metadata',async()=>{
 for(const type of ['png','jpeg','webp']){
  const bytes=await sharp({create:{width:24,height:16,channels:3,background:'#123456'}})[type]().withMetadata().toBuffer();
  const out=await normalizeSupportEvidence(bytes,'image/'+type);const m=await sharp(out).metadata();
  assert.equal(m.format,'webp');assert.equal(m.width,24);assert.equal(m.height,16);assert.equal(m.exif,undefined);assert.equal(m.icc,undefined);
 }
});
test('evidence decoder rejects hostile, malformed, oversized and multi-page inputs',async()=>{
 for(const [bytes,mime] of [[Buffer.alloc(0),'image/png'],[Buffer.alloc(MAX_SUPPORT_EVIDENCE_BYTES+1),'image/png'],[Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),'image/png'],[Buffer.from('%PDF-1.7 fake'),'image/jpeg'],[Buffer.from('MZ executable'),'image/webp'],[Buffer.from('not a png'),'image/png']]) await assert.rejects(()=>normalizeSupportEvidence(bytes,mime));
 const png=await sharp({create:{width:8,height:8,channels:3,background:'white'}}).png().toBuffer();
 await assert.rejects(()=>normalizeSupportEvidence(png,'text/html'));
 await assert.rejects(()=>normalizeSupportEvidence(png.subarray(0,20),'image/png'));
 const bomb=await sharp({create:{width:4100,height:4100,channels:3,background:'white'}}).png().toBuffer();
 await assert.rejects(()=>normalizeSupportEvidence(bomb,'image/png'));
 const frame1=await sharp({create:{width:2,height:2,channels:3,background:'red'}}).png().toBuffer();
 const frame2=await sharp({create:{width:2,height:2,channels:3,background:'blue'}}).png().toBuffer();
 const animated=await sharp([frame1,frame2],{join:{animated:true}}).webp({loop:0,delay:100}).toBuffer();
 assert.equal((await sharp(animated).metadata()).pages,2);
 await assert.rejects(()=>normalizeSupportEvidence(animated,'image/webp'));
});
const actor='00000000-0000-4000-8000-000000000001';
function route({rpc,registry,journal,remove=async()=>({error:null}),lookup=async()=>({data:null,error:null}),user={id:actor}}){
 const calls={upload:0,remove:0,rpc:0,registry:0,journal:0};
 const admin={rpc:async(...args)=>{if(args[0]==="stage_private_ticket_evidence"){calls.registry++;return registry?registry(args[1]):{data:args[1].p_actor+"/"+args[1].p_evidence_id+".webp",error:null};}if(args[0]==="register_support_evidence_upload"){calls.journal++;return journal?journal(args[1]):{data:args[1].p_actor+"/"+args[1].p_evidence_id+".webp",error:null};}calls.rpc++;return rpc(...args)},storage:{from:()=>({upload:async()=>{calls.upload++;return {error:null}},remove:async p=>{calls.remove++;return remove(p)}})},from:()=>({select(){return this},eq(){return this},maybeSingle:lookup})};
 const mods={
 'next/server':{NextResponse:{redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}}),json:(data,init)=>Response.json(data,init)}},
 '../../../../lib/support-modules.mjs':{isSupportModule:x=>x==='android'},
 '../../../../lib/support-evidence':{normalizeSupportEvidence,MAX_SUPPORT_EVIDENCE_BYTES,SUPPORT_EVIDENCE_BUCKET:'support-ticket-evidence'},
 '../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user}})}})},
 '../../../../lib/admin':{createAdminSupabase:()=>admin},
 '../../../../lib/security':{isTrustedBrowserRequest:r=>r.headers.get('origin')==='https://qa.invalid'},
 '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
 '../../../../lib/bounded-form':{boundedForm:r=>r.formData(),FORM_LIMIT_BYTES:256000}
 };
 return {POST:load('app/api/support/tickets/route.ts',mods).POST,calls};
}
async function request(withFile=true,requestId=null,category='otro'){
 const form=new FormData();if(requestId)form.set('request_id',requestId);form.set('category',category);form.set('subject','Synthetic request');form.set('description','Fictional description for route testing.');form.set('affected_module','android');
 if(withFile)form.set('evidence',new File([await sharp({create:{width:4,height:4,channels:3,background:'red'}}).png().toBuffer()],'fixture.png',{type:'image/png'}));
 return new Request('https://qa.invalid/api/support/tickets',{method:'POST',headers:{origin:'https://qa.invalid'},body:form});
}
test('ticket route compensates confirmed RPC failure',async()=>{
 const r=route({rpc:async()=>({data:null,error:{code:'P0001',message:'Fictional failure'}})});const res=await r.POST(await request());
 assert.equal(res.status,303);assert.equal(r.calls.remove,1);
});
test('ticket route preserves an uncertain in-flight upload until reconciliation',async()=>{
 const r=route({rpc:async()=>{throw Error('Synthetic connection reset')}});const res=await r.POST(await request());
 assert.equal(res.status,503);assert.equal(r.calls.remove,0);
});
test('ticket route reconciles uncertain commit before deleting its screenshot',async()=>{
 const r=route({rpc:async()=>{throw Error('Synthetic lost commit response')},lookup:async()=>({data:{id:42},error:null})});
 const res=await r.POST(await request());assert.equal(res.status,303);assert.match(res.headers.get('location'),/tickets\/42/);assert.equal(r.calls.remove,0);
});
test('ticket route preserves evidence on failed reconciliation and reports unavailable',async()=>{
 const r=route({rpc:async()=>({error:{message:'timeout'}}),lookup:async()=>({data:null,error:{message:'unavailable'}})});
 assert.equal((await r.POST(await request())).status,503);assert.equal(r.calls.remove,0);
});
test('ticket route handles failed compensating deletion without unhandled rejection',async()=>{
 const r=route({rpc:async()=>({error:{code:'P0001',message:'failed'}}),remove:async()=>{throw Error('Storage unavailable')}});
 assert.equal((await r.POST(await request())).status,503);assert.equal(r.calls.remove,1);
});
test('expired/absent route session cannot upload or call the privileged RPC',async()=>{
 const r=route({rpc:async()=>{throw Error('must never run')},user:null});assert.equal((await r.POST(await request())).status,303);assert.deepEqual(r.calls,{rpc:0,upload:0,remove:0,registry:0,journal:0});
});
function evidenceReader({user={id:actor},own=null,operator=false,operatorTicket=null,active=true,operatorRole='admin'}) {
 const calls={download:0,privilegedRead:0};
 const chain=data=>({select(){return this},eq(){return this},maybeSingle:async()=>({data})});
 const admin={from:table=>{if(table==="profiles")return chain({status:active?"active":"suspended",deleted_at:null});calls.privilegedRead++;return chain(operatorTicket)},storage:{from:()=>({download:async()=>{calls.download++;return {data:new Blob(['fictional webp bytes']),error:null}}})}};
 const GET=load('app/api/support/tickets/[id]/evidence/route.ts',{
 '../../../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user}})},from:()=>chain(own)})},
 '../../../../../../lib/admin':{createAdminSupabase:()=>admin,requireAdmin:async()=>{if(!operator)throw Error('FORBIDDEN');return {role:operatorRole}}},
 '../../../../../../lib/support-evidence':{SUPPORT_EVIDENCE_BUCKET:'support-ticket-evidence'}
 }).GET;
 return {calls,read:id=>GET(new Request('https://qa.invalid/evidence'),{params:Promise.resolve({id})})};
}
test('evidence reader denies foreign ticket and revoked operator without storage read',async()=>{
 for(const operator of [false]){
  const r=evidenceReader({operator,operatorTicket:{id:1,evidence_path:'foreign/fixture.webp'}});
  assert.equal((await r.read('1')).status,404);assert.deepEqual(r.calls,{download:0,privilegedRead:0});
 }
});
test('evidence reader verifies session, safe IDs and private response headers',async()=>{
 const absent=evidenceReader({user:null});assert.equal((await absent.read('1')).status,401);assert.equal(absent.calls.download,0);
 for(const id of ['-1','0','NaN','9007199254740993','1/../2'])assert.equal((await evidenceReader({}).read(id)).status,404);
 for(const options of [{own:{id:1,evidence_path:'own/fixture.webp'}},{operator:true,operatorTicket:{id:1,evidence_path:'own/fixture.webp'}}]){
  const r=evidenceReader(options);const response=await r.read('1');assert.equal(response.status,200);assert.equal(r.calls.download,1);
  assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.equal(response.headers.get('content-type'),'image/webp');
 }
});

test('ticket creation passes a scoped request fingerprint and accepts text-only submissions',async()=>{
 let received;
 const r=route({rpc:async(_name,payload)=>{received=payload;return {data:41,error:null}}});
 const res=await r.POST(await request(false,'00000000-0000-4000-8000-000000000088'));
 assert.equal(res.status,303);assert.equal(r.calls.upload,0);assert.equal(received.p_actor,actor);
 assert.equal(received.p_payload.request_id,'00000000-0000-4000-8000-000000000088');
 assert.match(received.p_payload.request_fingerprint,/^[0-9a-f]{64}$/);
});
test('idempotent replay removes its redundant upload without deleting the stored evidence',async()=>{
 const paths=[];
 const r=route({rpc:async()=>({data:41,error:null}),lookup:async()=>({data:{evidence_path:actor+'/original.webp'},error:null}),remove:async values=>{paths.push(...values);return {error:null}}});
 assert.equal((await r.POST(await request(true,'00000000-0000-4000-8000-000000000088'))).status,303);
 assert.equal(paths.length,1);assert.notEqual(paths[0],actor+'/original.webp');assert.equal(r.calls.upload,1);
});

test('suspended ticket owner cannot download evidence with a still valid session',async()=>{
 const r=evidenceReader({active:false,own:{id:1,evidence_path:'own/fixture.webp'}});assert.equal((await r.read('1')).status,404);assert.equal(r.calls.download,0);
});

async function withSandboxJournal(run){
 const keys=['CODEZERO_ENVIRONMENT','GARCILOGA_SUPPORT_EVIDENCE_JOURNAL'];const previous=keys.map(k=>process.env[k]);
 process.env.CODEZERO_ENVIRONMENT='sandbox';process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL='1';
 try{await run();}finally{keys.forEach((k,i)=>{if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i];});}
}
test('integrated private registry and opt-in sandbox journal both complete before ticket creation',()=>withSandboxJournal(async()=>{
 const r=route({rpc:async()=>({data:42,error:null})});assert.equal((await r.POST(await request())).status,303);
 assert.equal(r.calls.registry,1);assert.equal(r.calls.journal,1);assert.equal(r.calls.upload,1);assert.equal(r.calls.rpc,1);
}));
test('sandbox journal failure cannot upload evidence or create a ticket',()=>withSandboxJournal(async()=>{
 const r=route({rpc:async()=>({data:42}),journal:async()=>({data:null,error:{message:'Synthetic journal outage'}})});
 assert.equal((await r.POST(await request())).status,503);assert.equal(r.calls.registry,1);assert.equal(r.calls.journal,1);assert.equal(r.calls.upload,0);assert.equal(r.calls.rpc,0);
}));
test('mandatory private registry failure cannot be bypassed by the optional journal',()=>withSandboxJournal(async()=>{
 const r=route({rpc:async()=>({data:42}),registry:async()=>({data:null,error:{message:'Synthetic registry outage'}})});
 assert.equal((await r.POST(await request())).status,503);assert.equal(r.calls.registry,1);assert.equal(r.calls.journal,0);assert.equal(r.calls.upload,0);assert.equal(r.calls.rpc,0);
}));

test('privacy case evidence is rejected before private upload and journal staging',async()=>{
 const r=route({rpc:async()=>{throw Error('no ticket should be created')}});
 const response=await r.POST(await request(true,null,'privacidad'));
 assert.equal(response.status,303);
 assert.match(response.headers.get('location'),/\/privacy-requests\?error=attachments/);
 assert.deepEqual(r.calls,{rpc:0,upload:0,remove:0,registry:0,journal:0});
});

test('confidential legacy privacy evidence is owner-only for staff, but never public',async()=>{
 const legacy={id:1,evidence_path:'qa-owner/legacy.webp',category:'privacidad'};
 const regular=evidenceReader({operator:true,operatorTicket:legacy,operatorRole:'admin'});
 assert.equal((await regular.read('1')).status,404);
 assert.equal(regular.calls.download,0);
 const owner=evidenceReader({operator:true,operatorTicket:legacy,operatorRole:'owner'});
 assert.equal((await owner.read('1')).status,200);
 assert.equal(owner.calls.download,1);
});
