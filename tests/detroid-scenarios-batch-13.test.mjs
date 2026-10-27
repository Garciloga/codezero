import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROLE_WORKFLOWS} from '../lib/career-role-workflows.ts';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {DETROID_STAGES} from '../lib/detroid/campaign.ts';
import {
 DETROID_BATCH_01_EDITORIAL,DETROID_BATCH_02_EDITORIAL,DETROID_BATCH_03_EDITORIAL,
 DETROID_BATCH_04_EDITORIAL,DETROID_BATCH_05_EDITORIAL,DETROID_BATCH_06_EDITORIAL,
 DETROID_BATCH_07_EDITORIAL,DETROID_BATCH_08_EDITORIAL
} from '../lib/detroid/scenarios/editorial.ts';
import {DETROID_EDITORIAL_ROLE_EXCEPTIONS} from '../lib/detroid/scenarios/editorial-chapters/role-references.ts';

const editorials=[
 ...DETROID_BATCH_01_EDITORIAL,...DETROID_BATCH_02_EDITORIAL,
 ...DETROID_BATCH_03_EDITORIAL,...DETROID_BATCH_04_EDITORIAL,
 ...DETROID_BATCH_05_EDITORIAL,...DETROID_BATCH_06_EDITORIAL,
 ...DETROID_BATCH_07_EDITORIAL,...DETROID_BATCH_08_EDITORIAL
];
const canonicalRoles=new Set(Object.keys(ROLE_WORKFLOWS));
const canonicalCompetencies=new Set(Object.keys(COMPETENCIES));
const exceptions=new Map(DETROID_EDITORIAL_ROLE_EXCEPTIONS.map(e=>[e.chapterNumber,e]));

test('role13: all 23 editor dossiers match the ordered chapter inventory',()=>{
 assert.equal(editorials.length,23);
 assert.deepEqual(editorials.map(e=>e.chapterNumber),Array.from({length:23},(_,i)=>i+2));
 assert.equal(new Set(editorials.map(e=>e.chapterNumber)).size,23);
});

test('role13: each noncanonical role is explicitly marked as editorial persona only',()=>{
 assert.equal(exceptions.size,DETROID_EDITORIAL_ROLE_EXCEPTIONS.length,'duplicate chapter exception');
 for(const dossier of editorials){
  const canonical=canonicalRoles.has(dossier.role.positionKey);
  const exception=exceptions.get(dossier.chapterNumber);
  if(canonical)assert.equal(exception,undefined,'remove obsolete exception after catalog approval');
  else{
   assert.ok(exception,'unreviewed noncanonical role at chapter '+dossier.chapterNumber);
   assert.equal(exception.positionKey,dossier.role.positionKey);
   assert.equal(exception.status,'editorial_persona_only');
   assert.equal(exception.requiresHumanMapping,true);
  }
 }
});

test('role13: seven named exceptions match the existing roster, not invented entitlements',()=>{
 assert.deepEqual([...exceptions.keys()].sort((a,b)=>a-b),[16,17,18,19,21,23,24]);
 const mismatch=DETROID_EDITORIAL_ROLE_EXCEPTIONS.filter(e=>canonicalRoles.has(e.positionKey));
 assert.deepEqual(mismatch,[],'canonicalized key requires removing the editorial-only exception');
 for(const e of DETROID_EDITORIAL_ROLE_EXCEPTIONS){
  assert.ok(e.reason.length>=60);
  assert.ok(Object.isFrozen(e));
  assert.ok(!Object.hasOwn(e,'replacementPositionKey'));
  assert.ok(!Object.hasOwn(e,'autoApproved'));
 }
 assert.equal(Object.isFrozen(DETROID_EDITORIAL_ROLE_EXCEPTIONS),true);
});

test('role13: all competency keys already exist in the canonical competency matrix',()=>{
 for(const dossier of editorials){
  assert.ok(dossier.role.competencyKeys.length>=3,'empty competency list at '+dossier.chapterNumber);
  assert.equal(new Set(dossier.role.competencyKeys).size,dossier.role.competencyKeys.length,'duplicated competency key');
  for(const key of dossier.role.competencyKeys)assert.ok(canonicalCompetencies.has(key),'unsupported '+key+' at '+dossier.chapterNumber);
 }
});

test('role13: unresolved chapter personas never become automatic badges, jobs or certification',()=>{
 for(const e of DETROID_EDITORIAL_ROLE_EXCEPTIONS){
  const data=Object.keys(e);
  assert.deepEqual(data.sort(),['chapterNumber','positionKey','reason','status','requiresHumanMapping'].sort());
  assert.ok(!data.some(k=>/grant|score|level|certificate|jobFit|promotion|entitlement/i.test(k)));
 }
});

test('role13: no editorial persona list is imported into a learner-facing chapter module',()=>{
 const source=relative=>readFileSync(new URL(relative,import.meta.url),'utf8');
 for(const relative of ['../lib/detroid/scenarios/index.ts','../lib/detroid/scenarios/public-catalog.ts']){
  const text=source(relative);
  assert.doesNotMatch(text,/role-references|EDITORIAL_ROLE_EXCEPTIONS|editorial-chapters/);
 }
});

test('role13: noncanonical roles remain explicit blockers for automatic competency links',()=>{
 for(const dossier of editorials){
  if(!exceptions.has(dossier.chapterNumber))continue;
  assert.equal(canonicalRoles.has(dossier.role.positionKey),false);
  assert.deepEqual(dossier.missingLocales,['en','pt','fr']);
  assert.equal(dossier.company.fictional,true);
  assert.ok(dossier.humanReview.questions.length>=4);
 }
});

test('role13: dossier chapter titles and stages match the canonical eight-stage outline',()=>{
 assert.equal(DETROID_STAGES.length,8);
 for(const dossier of editorials){
  const index=dossier.chapterNumber-1;
  const stage=DETROID_STAGES[Math.floor(index/3)];
  assert.equal(dossier.stageId,stage.id,'stage mismatch for chapter '+dossier.chapterNumber);
  assert.equal(dossier.title,stage.chapters[index%3],'title mismatch for chapter '+dossier.chapterNumber);
 }
});


test('role13: TypeScript positionKey is closed to canonical roles plus explicitly named editorial personas',()=>{
 const src=readFileSync(new URL('../lib/detroid/scenarios/types.ts',import.meta.url),'utf8');
 assert.match(src,/import type \{CareerPositionKey\} from '\.\.\/\.\.\/career-guidance\.ts'/);
 assert.match(src,/role: \{positionKey: DetroidEditorialRoleKey;/);
 assert.match(src,/export type DetroidEditorialRoleKey = CareerPositionKey \| DetroidEditorialPersonaKey;/);
 const declaration=src.split('export type DetroidEditorialPersonaKey =')[1]?.split(';')[0];
 assert.ok(declaration,'missing editorial persona declaration');
 const personaKeys=[...declaration.matchAll(/'([a-z_]+)'/g)].map(match=>match[1]).sort();
 assert.deepEqual(personaKeys,['individual_professional','learning_development','operations_manager']);
 assert.deepEqual([...new Set(DETROID_EDITORIAL_ROLE_EXCEPTIONS.map(e=>e.positionKey))].sort(),personaKeys);
 for(const dossier of editorials){
  assert.ok(canonicalRoles.has(dossier.role.positionKey)||personaKeys.includes(dossier.role.positionKey));
 }
});


test('role13: compiler-only role assertions are present and excluded from learner runtime',()=>{
 const file=readFileSync(new URL('../lib/detroid/scenarios/editorial-role-typecheck.ts',import.meta.url),'utf8');
 const required=[
  'CanonicalRoleCatalogIsExact',
  'NarrativeRoleNeverBroadensToString',
  'NarrativePersonaNeverBroadensToString',
  'NarrativePersonaSetIsExplicit',
  'NarrativePersonasAreNotCanonicalRoles',
  'NarrativeDossierUsesClosedRoleKey',
  'ManifestMatchesNarrativePersonaSet',
  'EditorialRoleUnionIsExact'
 ];
 for(const named of required)assert.match(file,new RegExp('export type '+named+'\\s*=\\s*Assert<'));
 assert.equal((file.match(/export type [A-Za-z]+ = Assert</g)??[]).length,required.length);
 assert.doesNotMatch(file,/^import (?!type\\b)/m,'runtime import in compiler-only policy');
 assert.doesNotMatch(file,/\\b(?:function|class|new Promise|fetch)\\b/,'compiler contract must have no executable logic');
 for(const relative of ['../lib/detroid/scenarios/index.ts','../lib/detroid/scenarios/public-catalog.ts']){
  assert.doesNotMatch(readFileSync(new URL(relative,import.meta.url),'utf8'),/editorial-role-typecheck/);
 }
});
