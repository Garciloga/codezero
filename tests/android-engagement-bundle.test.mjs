import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {POSITION_PROGRAMS,positionProgram} from '../lib/position-curriculum.ts';
import {downloadableLessons,contentRevision} from '../lib/android-engagement.ts';
import {unmetPrerequisites} from '../lib/course-prerequisites.ts';
const org='00000000-0000-4000-8000-000000000003',version='00000000-0000-4000-8000-000000000004';
let membership=true,reads=[];
const query=table=>{
 const rows=()=>table==='organization_memberships'?(membership?[{organization_id:org}]:[]):table==='organizations'?(membership?[{id:org,name:'Empresa'}]:[]):table==='organization_course_assignments'?[{course_id:'course',organization_id:org},{course_id:'course',organization_id:'unrelated'}]:reads;
 const q={select:()=>q,eq:()=>q,is:()=>q,in:()=>q,limit:()=>q,then:resolve=>resolve({data:rows(),error:null})};return q;
};
const session={user:{id:'account'},supabase:{from:query},profile:{}};
globalThis.__bundle={positionProgram,downloadableLessons,contentRevision,unmetPrerequisites,hasCustomerSuccessCourse:()=>true,publishedCoursesEnabled:()=>true,
 positionState:async organizationId=>({session,position:POSITION_PROGRAMS.customer_success.key,submissions:[],completed:new Set(),progress:{customer_success:{passed:new Set(),projects:new Set()}}}),
 listPublishedCourses:async()=>[{courseId:'course',versionId:version,slug:'demo',content:{summary:'Summary',prerequisites:[{module:0,lesson:1,requires:[{module:0,lesson:0}]}],modules:[{lessons:[{title:'First',body:'Lesson one'},{title:'Second',body:'Lesson two'}]}]}}]};
const source=readFileSync(new URL('../lib/android-engagement-server.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const js=ts.transpile(`const {${Object.keys(globalThis.__bundle).join(',')}}=globalThis.__bundle;\n`+source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const {engagementBundle}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
test('bundle includes personal and active enterprise scopes, preserves gates and removes revoked scopes',async()=>{
 const bundle=await engagementBundle(session,'es');
 assert.deepEqual(bundle.scopes.map(s=>s.organizationId),[null,org]);
 const lessons=bundle.lessons.filter(l=>l.kind==='course');
 assert.equal(lessons.length,2);assert.ok(lessons.every(l=>l.lessonIndex===0));
 assert.equal(new Set(bundle.lessons.map(l=>l.cacheKey)).size,bundle.lessons.length);
 reads=[{module_index:0,lesson_index:0}];
 assert.equal((await engagementBundle(session,'es')).lessons.filter(l=>l.kind==='course').length,4);
 membership=false;
 assert.ok((await engagementBundle(session,'es')).lessons.every(l=>l.organizationId===null));
 delete globalThis.__bundle;
});
