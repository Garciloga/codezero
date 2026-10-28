import test from 'node:test';
import assert from 'node:assert/strict';
import {publicExperienceView} from './public-experience.ts';
import {redactCompetencyView} from './competency-public.ts';
import {publicEnterpriseView} from './enterprise-public.ts';

const projectors=[
 ['personal',publicExperienceView,['loading','empty','error','denied']],
 ['skills',redactCompetencyView,['loading','empty','error','denied','unavailable']],
 ['enterprise',publicEnterpriseView,['loading','empty','error','denied','unavailable','insufficient']],
];
test('all three server projections reject unknown states before client serialization',()=>{
 for(const [name,project] of projectors){
  for(const invalid of [undefined,null,{},[],{kind:null},{kind:undefined},
    {kind:'stale'},{kind:'waiting'},{kind:0}]){
   assert.deepEqual(project(invalid),{kind:'denied'},name+' '+String(invalid?.kind));
  }
 }
});
test('all projections preserve only supported non-ready state without stale data',()=>{
 for(const [name,project,states] of projectors){
  for(const kind of states){
   const result=project({kind,snapshot:{private:'SECRET'},journey:{private:'SECRET'}});
   assert.deepEqual(result,{kind},name+' '+kind);
   assert.equal(JSON.stringify(result).includes('SECRET'),false);
  }
 }
});
test('unsupported state is denied in scopes where it has no meaning',()=>{
 assert.deepEqual(publicExperienceView({kind:'insufficient'}),{kind:'denied'});
 assert.deepEqual(redactCompetencyView({kind:'insufficient'}),{kind:'denied'});
 assert.deepEqual(publicEnterpriseView({kind:'insufficient'}),{kind:'insufficient'});
});
test('a throwing status getter is caught and never escapes the server',()=>{
 for(const [name,project] of projectors){
  const hostile={get kind(){throw Error('stale readback');}};
  assert.doesNotThrow(()=>assert.deepEqual(project(hostile),{kind:'denied'}),name);
 }
});
test('a throwing ready payload getter produces a denied status',()=>{
 for(const [name,project] of projectors){
  const hostile={kind:'ready',source:'authorized_read',
    get snapshot(){throw Error('protected readback');},
    get journey(){throw Error('protected readback');}};
  assert.doesNotThrow(()=>assert.deepEqual(project(hostile),{kind:'denied'}),name);
 }
});
test('invalid ready payloads fail closed and never leak an input reference',()=>{
 for(const [name,project] of projectors){
  const invalid={kind:'ready',source:'unauthorized',journey:{personalId:'SECRET'},
    snapshot:{organizationId:'SECRET'}};
  assert.deepEqual(project(invalid),{kind:'denied'},name);
  assert.notStrictEqual(project(invalid),invalid);
 }
});
test('unknown state with a payload is never represented as a ready presentation',()=>{
 for(const [name,project] of projectors){
  const result=project({kind:'unrecognized',snapshot:{secret:'private'}});
  assert.equal(result.kind,'denied',name);
  assert.equal('snapshot' in result,false);
 }
});
test('source snapshots are not mutated by error-path projections',()=>{
 for(const [name,project] of projectors){
  const source={kind:'missing',snapshot:{private:1}};
  const before=JSON.stringify(source);
  project(source);
  assert.equal(JSON.stringify(source),before,name);
 }
});
