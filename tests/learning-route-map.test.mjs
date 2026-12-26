import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_PROGRAMS} from '../lib/position-curriculum.ts';
import {positionRouteMap,positionItemAvailability,publishedCourseRouteMap} from '../lib/learning-route-map.ts';
const program=POSITION_PROGRAMS.customer_success;
const progress=(patch={})=>({passed:new Set(),projects:new Set(),completed:new Set(),attempted:new Set(),pendingReview:new Set(),entitled:true,...patch});
const find=(map,id)=>map.groups.flatMap(g=>g.nodes).find(n=>n.id===id);

test('all nine existing routes and four locales preserve actual catalog nodes and competency labels without answer keys',()=>{
 for(const p of Object.values(POSITION_PROGRAMS))for(const locale of ['es','en','pt','fr']){
  const map=positionRouteMap(p,progress(),locale,'00000000-0000-4000-8000-000000000555');
  const nodes=map.groups.flatMap(g=>g.nodes),keys=new Set(nodes.map(n=>n.id));
  assert.equal(map.groups.length,p.levels.length);
  assert.equal(keys.size,p.lessons.length+p.exams.length+p.projects.length);
  for(const node of nodes){
   const url=new URL(node.href,'https://garciloga.invalid');
   assert.equal(url.pathname,'/positions');assert.equal(url.searchParams.get('item'),node.id);assert.equal(url.searchParams.get('position'),p.key);assert.equal(url.searchParams.get('organization_id'),'00000000-0000-4000-8000-000000000555');
   assert.ok(node.title);assert.ok(node.requires.every(id=>keys.has(id)));
   assert.deepEqual(Object.keys(node).sort(),['id','title','kind','state','completed','href','requires','competencies'].sort());
  }
  const serialized=JSON.stringify(map);for(const secret of ['"correct"','"draft"','"answers"','"feedback"','"user_id"'])assert.ok(!serialized.includes(secret));
 }
});

test('plan access and previous exam gates remain independent from visual progress',()=>{
 const first=program.lessons.find(l=>l.level===1),second=program.lessons.find(l=>l.level===2);
 assert.equal(find(positionRouteMap(program,progress({entitled:false}),'es',null),first.key).state,'restricted');
 assert.equal(find(positionRouteMap(program,progress(),'es',null),first.key).state,'available');
 assert.equal(find(positionRouteMap(program,progress({completed:new Set([second.key])}),'es',null),second.key).state,'locked');
 assert.equal(find(positionRouteMap(program,progress({passed:new Set([1])}),'es',null),second.key).state,'available');
});

test('exam requires every lesson and human-approved project; submission alone never unlocks it',()=>{
 const exam=program.exams.find(e=>e.level===8),project=program.projects.find(p=>p.level===8),lessons=program.lessons.filter(l=>l.level===8);
 const submitted=progress({passed:new Set([7]),completed:new Set(lessons.map(l=>l.key)),attempted:new Set([project.key]),pendingReview:new Set([project.key])});
 const map=positionRouteMap(program,submitted,'es',null);
 assert.equal(find(map,project.key).state,'pending-review');assert.equal(find(map,exam.key).state,'locked');
 assert.deepEqual(positionItemAvailability(exam,program,submitted).missing,[project.key]);
 assert.equal(find(positionRouteMap(program,{...submitted,projects:new Set([8])},'es',null),exam.key).state,'available');
 assert.equal(find(positionRouteMap(program,{...submitted,projects:new Set([8]),passed:new Set([7,8])},'es',null),exam.key).state,'completed');
});

test('an attempted lesson is in progress until the authoritative completed set says otherwise',()=>{
 const lesson=program.lessons[0];
 assert.equal(find(positionRouteMap(program,progress({attempted:new Set([lesson.key])}),'es',null),lesson.key).state,'in-progress');
 assert.equal(find(positionRouteMap(program,progress({completed:new Set([lesson.key])}),'es',null),lesson.key).state,'completed');
});
test('a plan restriction does not erase previously approved progress',()=>{
 const lesson=program.lessons[0],node=find(positionRouteMap(program,progress({entitled:false,completed:new Set([lesson.key])}),'es',null),lesson.key);
 assert.equal(node.state,'restricted');assert.equal(node.completed,true);
});

const content={title:'Curso sintético',summary:'Solo pruebas locales',audience:'QA',modules:[{title:'Módulo',lessons:[{title:'A',body:'A',minutes:2},{title:'B',body:'B',minutes:2},{title:'C',body:'C',minutes:2}]}],prerequisites:[{module:0,lesson:1,requires:[{module:0,lesson:0}]},{module:0,lesson:2,requires:[{module:0,lesson:1}]}]};
test('course nodes use real version prerequisites, including stale descendants after an unread',()=>{
 const map=publishedCourseRouteMap(content,'curso-qa',[{module:0,lesson:1},{module:0,lesson:2}]);
 assert.equal(map.basis,'reading');assert.equal(find(map,'0:0').state,'available');assert.equal(find(map,'0:1').state,'locked');assert.equal(find(map,'0:2').state,'locked');
 assert.deepEqual(find(map,'0:2').requires,['0:1']);
 const completed=publishedCourseRouteMap(content,'curso-qa',[{module:0,lesson:0},{module:0,lesson:1},{module:0,lesson:2}]);assert.ok(completed.groups[0].nodes.every(n=>n.state==='completed'));
 assert.equal(find(completed,'0:2').href,'/courses/curso-qa?m=0&l=2');
});
test('a failed read query is unknown, never a zero or an unlocked course',()=>{
 const map=publishedCourseRouteMap(content,'curso-qa',null);assert.ok(map.groups[0].nodes.every(n=>n.state==='unknown'));
});
