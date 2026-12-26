import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
function harness({schema=true,allowed=true}={}){
 const calls=[];
 const {POST}=loadTs('app/api/internal/academic/courses/route.ts',{
  '../../../../../lib/course-editorial-access':{editorialSession:async()=>allowed?{user:{id:'00000000-0000-4000-8000-000000000001'},admin:{rpc:async(name,args)=>{
   calls.push({name,args});return name==='valid_course_prerequisites'?{data:schema,error:schema?null:{message:'function unavailable'}}:{data:null,error:null};
  }}}:null},
  '../../../../../lib/security':{isTrustedBrowserRequest:()=>true},
  '../../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})}
 });
 const save=(prerequisites='1.2 <- 1.1')=>{
  const data=new URLSearchParams({action:'save',course_id:'00000000-0000-4000-8000-000000000010',expected_hash:'',title:'Curso de prueba',summary:'Un resumen suficientemente largo.',audience:'Todos',prerequisites});
  data.append('module_title','Primer módulo');data.append('module_body','## Introducción | 5\nUn texto académico suficientemente largo.\n\n## Siguiente | 5\nUn segundo texto suficientemente largo.');
  return POST(new Request('https://app.example/api/internal/academic/courses',{method:'POST',body:data}));
 };
 return {calls,save};
}
test('editor fails closed before persistence when the database prerequisite guard is unavailable',async()=>{
 const h=harness({schema:false}),r=await h.save();assert.equal(r.status,303);assert.match(r.headers.get('location'),/error=SAVE_FAILED/);
 assert.deepEqual(h.calls.map(c=>c.name),['valid_course_prerequisites']);
});
test('editor validates with the database before saving normalized versioned rules',async()=>{
 const h=harness(),r=await h.save();assert.match(r.headers.get('location'),/saved=1/);
 assert.deepEqual(h.calls.map(c=>c.name),['valid_course_prerequisites','course_editorial_save']);
 assert.deepEqual(h.calls[1].args.p_content.prerequisites,[{module:0,lesson:1,requires:[{module:0,lesson:0}]}]);
});
test('invalid forward dependency and unauthorized editor never persist content',async()=>{
 const h=harness(),r=await h.save('1.1 <- 1.2');assert.match(r.headers.get('location'),/error=INVALID_CONTENT/);assert.equal(h.calls.length,0);
 const denied=harness({allowed:false});assert.equal((await denied.save()).status,403);assert.equal(denied.calls.length,0);
});
test('courses without prerequisites retain their legacy save path',async()=>{
 const h=harness({schema:false}),r=await h.save('');assert.match(r.headers.get('location'),/saved=1/);
 assert.deepEqual(h.calls.map(c=>c.name),['course_editorial_save']);
});
