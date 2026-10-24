import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
import {courseDashboardSnapshot} from '../lib/dashboard-learning.ts';
function harness({enabled=true,user={id:'signed-in-user'},catalog=[],rows=[],error=null}={}){
 const calls=[];const query={};for(const name of ['select','eq','in','order','range'])query[name]=(...args)=>{calls.push([name,...args]);return query;};
 const {loadDashboardCourses}=loadTs('lib/dashboard-courses-server.ts',{
  './published-courses':{publishedCoursesEnabled:()=>enabled},
  './published-courses-server':{listPublishedCourses:async()=>{calls.push(['catalog']);return catalog;}},
  './supabase-server':{getServerUser:async()=>{calls.push(['auth']);return {data:{user},error:null};},createServerSupabase:async()=>({from:name=>{calls.push(['from',name]);return query;}})},
  './workspace-pages':{readWorkspacePages:async callback=>{callback(0,499);return {data:rows,error};}},
  './dashboard-learning':{courseDashboardSnapshot},
 });return {loadDashboardCourses,calls};
}
test('disabled courses never consult Auth, catalog or private reads',async()=>{const h=harness({enabled:false});assert.equal(await h.loadDashboardCourses(),null);assert.deepEqual(h.calls,[]);});
test('missing Auth or unavailable catalog is unknown, while an empty published catalog is a verified zero',async()=>{
 for(const options of [{user:null},{catalog:null}])assert.equal((await harness(options).loadDashboardCourses()).status,'unavailable');
 const h=harness();assert.equal((await h.loadDashboardCourses()).available,0);assert.ok(!h.calls.some(c=>c[0]==='from'));
});
test('one paged session query restricts reads to the verified user and current published versions; failures do not fake a zero',async()=>{
 const content={title:'Curso',modules:[{title:'Módulo',lessons:[{title:'Lección',body:'Contenido',minutes:5}]}]},catalog=[{versionId:'published-v1',slug:'curso-local',content}];
 const h=harness({catalog});assert.equal((await h.loadDashboardCourses()).active,0);assert.ok(h.calls.some(c=>c[0]==='eq'&&c[1]==='user_id'&&c[2]==='signed-in-user'));assert.deepEqual(h.calls.find(c=>c[0]==='in'),['in','version_id',['published-v1']]);assert.equal(h.calls.filter(c=>c[0]==='from').length,1);
 const failure=await harness({catalog,error:{message:'unavailable'}}).loadDashboardCourses();assert.equal(failure.status,'unavailable');assert.equal(failure.active,null);
});
