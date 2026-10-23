import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const manifest=JSON.parse(fs.readFileSync(new URL("../docs/roadmap/garciloga4-approved-decisions.json",import.meta.url),"utf8"));
const expectedE=Array.from({length:8},(_,i)=>"E"+String(i+1).padStart(2,"0"));
const expectedN=Array.from({length:16},(_,i)=>"N"+String(i+1).padStart(2,"0"));
const expected=[...expectedE,...expectedN];
test("exact owner selections (8 strategy, 16 capabilities) are preserved, with no unauthorized F/P/O",()=>{
 const ids=manifest.decisions.map(d=>d.id);
 assert.equal(manifest.decisions.length,24);
 assert.deepEqual(ids,expected);
 assert.equal(new Set(ids).size,24);
 assert.deepEqual(manifest.disallowedImplicitIds,["F*","P*","O*"]);
 assert.equal(manifest.noProductionDeployment,true);
 assert.equal(manifest.policy.billingChanges,false);
 for(const d of manifest.decisions){
  assert.equal(d.option,["E04","E06","E08","E02","N09","N12","N14","N16"].includes(d.id)?"B":"C");
  assert.equal(d.publication,"not_approved");
  assert.equal(d.qa,"pending");
 }
});
test("cross-course consequence priority cannot be suppressed by later modules",()=>{
 const n01=manifest.decisions.find(d=>d.id==="N01");
 const n02=manifest.decisions.find(d=>d.id==="N02");
 const n03=manifest.decisions.find(d=>d.id==="N03");
 assert.equal(n01.option,"C");
 assert.equal(n02.option,"C");
 assert.equal(n03.option,"C");
 assert.ok(n02.dependencies.includes("N01"));
 assert.ok(n03.dependencies.includes("N01"));
 assert.ok(manifest.decisions.find(d=>d.id==="E07").selected.includes("impactos longitudinales"));
});
test("dependency graph is closed and acyclic",()=>{
 const records=new Map(manifest.decisions.map(d=>[d.id,d]));
 const active=new Set(),done=new Set();
 const visit=id=>{
  assert.ok(records.has(id),"Unknown dependency "+id);
  if(done.has(id))return;
  assert.ok(!active.has(id),"Dependency cycle "+id);
  active.add(id);for(const dep of records.get(id).dependencies)visit(dep);
  active.delete(id);done.add(id);
 };
 expected.forEach(visit);
 assert.equal(done.size,24);
});
test("pilot is private and marketing cannot publish by automatic date",()=>{
 assert.match(manifest.policy.commercialLaunch,/private_pilot_november/);
 assert.equal(manifest.policy.marketing,"prepare_not_publish");
 assert.deepEqual(manifest.policy.languages,["es","en","pt","fr"]);
});
