import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const base="docs/curriculum-drafts/2026-10/practice-packs/";
const keys=["qbr-executive","forecast-pipeline","discovery-objections","difficult-conversations","incident-crisis","professional-writing","industry-cases"];
const spanishTemplate=["Expediente del nivel","Datos sintéticos independientes","Error frecuente:","Auditoría de evidencias","Defensa ante objeciones","Lectura del caso inicial"];
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const strings=o=>typeof o==="string"?[o]:Array.isArray(o)?o.flatMap(strings):o&&typeof o==="object"?Object.values(o).flatMap(strings):[];
test("EN/PT/FR packs mirror the Spanish IDs, figures and word minimums",()=>{
 for(const lang of ["en","pt","fr"])for(const key of keys){
  const es=read(base+key+".json"),tr=read(base+"i18n/"+lang+"/"+key+".json");
  assert.equal(tr.language,lang);assert.equal(tr.publicationGate.enabled,false);
  assert.equal(tr.levels.length,es.levels.length,lang+key);
  es.levels.forEach((l,i)=>l.units.forEach((u,j)=>{
   const t=tr.levels[i].units[j];
   assert.equal(t.id,u.id);assert.equal(t.practiceDataset.expected,u.practiceDataset.expected,t.id);
   assert.deepEqual(t.practiceDataset.values,u.practiceDataset.values);
   assert.deepEqual(t.practices.map(p=>[p.id,p.type,p.minWords]),u.practices.map(p=>[p.id,p.type,p.minWords]),t.id);
   assert.equal(t.instructor.rubric.reduce((a,r)=>a+r.weight,0),100);
  }));
 }
});
test("translations leave no unfilled placeholders or Spanish template text",()=>{
 for(const lang of ["en","pt","fr"])for(const key of keys){
  const text=strings(read(base+"i18n/"+lang+"/"+key+".json")).join("\n");
  assert.ok(!/\{(ut|ltitle|facts|conflict|shock|vals|formula|unit|limit|deliverable|failure|objective|i|j|next)\}/.test(text),lang+key);
  assert.ok(!text.includes("undefined"),lang+key);
  for(const s of spanishTemplate)assert.ok(!text.includes(s),lang+"/"+key+" contains "+s);
 }
});
test("translated packs are not picked up by the Spanish import payload",async()=>{
 const {allPayloads}=await import("../scripts/draft-course-import-payload.mjs");
 assert.equal(allPayloads().length,19);
});
