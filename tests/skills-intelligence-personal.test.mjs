import test from 'node:test';
import assert from 'node:assert/strict';
import {personalInsights,nextPersonalFocus} from '../lib/skills-intelligence/personal.ts';
test('missing evidence is not scored as a professional deficit',()=>{
 const [r]=personalInsights([{key:'communication',name:'Comunicación',count:1,level:0,expected:3}]);
 assert.equal(r.status,'insufficient');
 assert.equal(r.level,null);
});
test('a verified lower-than-reference level is an orientative focus',()=>{
 const r=nextPersonalFocus([
  {key:'diagnosis',name:'Diagnóstico',count:3,level:3,expected:3},
  {key:'documentation',name:'Documentación',count:4,level:2,expected:3}
 ]);
 assert.equal(r.key,'documentation');
 assert.equal(r.status,'reinforce');
});
test('no role reference never invents a gap',()=>{
 const [r]=personalInsights([{key:'technical',name:'Técnico',count:4,level:2,expected:null}]);
 assert.equal(r.status,'on_track');
 assert.equal(r.expected,null);
});
test('empty training profile yields no invented recommendation',()=>{
 assert.equal(nextPersonalFocus([]),null);
});
