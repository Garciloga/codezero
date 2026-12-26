import test from 'node:test';
import assert from 'node:assert/strict';
import {hasTeamActorCoverage} from '../lib/detroid/enterprise/role-coverage.ts';

const s=()=>({nodes:[
 {id:'start',choices:[{next:'left'},{next:'right'}]},
 {id:'left',choices:[{next:'end'}]},
 {id:'right',choices:[{next:'end'}]},
 {id:'end',terminal:true,choices:[]},
]});
const bindings=()=>({start:['leader'],left:['analyst'],right:['leader']});
const allow=(scenario=s(),nodes=bindings(),actors=['leader','analyst'])=>hasTeamActorCoverage(scenario,nodes,actors);
test('all actionable nodes covered across branches',()=>assert.equal(allow(),true));
test('start assigned but later node not assigned is rejected',()=>assert.equal(allow(s(),{start:['leader']},['leader','analyst']),false));
test('one unreachable-to-team alternative branch blocks assignment',()=>{let map=bindings();map.right=['ghost'];assert.equal(allow(s(),map),false)});
test('node role not held by any participant blocks assignment',()=>assert.equal(allow(s(),bindings(),['leader']),false));
test('multiple eligible roles for each node permit assignment',()=>{const map=bindings();map.left=['ghost','analyst'];assert.equal(allow(s(),map),true)});
test('terminal node is never required to have a decision owner',()=>assert.equal(allow(),true));
test('missing node actors denies even if inherited via prototype',()=>{const map=Object.create({right:['leader']});map.start=['leader'];map.left=['analyst'];assert.equal(allow(s(),map),false)});
test('null or malformed mappings deny cleanly',()=>{assert.equal(allow(s(),null),false);assert.equal(allow(s(),{...bindings(),left:'analyst'}),false)});
test('empty scenario and no assigned roles deny',()=>{assert.equal(allow({nodes:[]}),false);assert.equal(allow(s(),bindings(),[]),false)});
test('duplicate or malformed assigned roles deny',()=>{assert.equal(allow(s(),bindings(),['leader','leader']),false);assert.equal(allow(s(),bindings(),['leader','bad role']),false)});
test('nonterminal without choices is malformed and rejected',()=>{const graph=s();graph.nodes[1].choices=[];assert.equal(allow(graph),false)});
test('terminal with outgoing decision is malformed and rejected',()=>{const graph=s();graph.nodes[3].choices=[{next:'start'}];assert.equal(allow(graph),false)});
test('broken choice container is rejected rather than throwing',()=>{const graph=s();graph.nodes[1].choices=null;assert.equal(allow(graph),false)});
test('bindings with missing nodes cannot be rescued by unknown keys',()=>{const map=bindings();delete map.right;map.unknown=['leader'];assert.equal(allow(s(),map),false)});
