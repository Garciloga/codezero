// Filter recovered unchanged from PR #141 / Zona #76; exercise actual matching.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {filterProgramCatalog,normalizeProgramQuery} from '../app/components/public-program-search.mjs';
const programs=[
 {key:'customer_success',title:'Customer Success',searchTerms:'éxito del cliente retención'},
 {key:'customer_support',title:'Customer Support',searchTerms:'atención al cliente soporte'},
 {key:'manager_team_lead',title:'Managers y Team Leads',searchTerms:'gerencia liderazgo'}
];
test('program search normalizes accents, case and whitespace',()=>{
 assert.equal(normalizeProgramQuery('  ATENCIÓN   AL Cliente '),'atencion al cliente');
 assert.deepEqual(filterProgramCatalog(programs,'ATENCION').map(x=>x.key),['customer_support']);
 assert.deepEqual(filterProgramCatalog(programs,'éxito cliente').map(x=>x.key),['customer_success']);
 assert.deepEqual(filterProgramCatalog(programs,'team LEAD').map(x=>x.key),['manager_team_lead']);
});
test('program search has empty results and resets without mutating the catalogue',()=>{
 assert.equal(filterProgramCatalog(programs,'no_existe').length,0);
 assert.deepEqual(filterProgramCatalog(programs,' '),programs);
 assert.notEqual(filterProgramCatalog(programs,''),programs);
 assert.equal(programs.length,3);
});
