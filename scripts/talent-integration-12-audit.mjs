import {readFileSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root = 'docs/talent/integration-12/';
const registry = JSON.parse(readFileSync(root+'certification-registry.json','utf8'));
const matrix = JSON.parse(readFileSync(root+'qa-matrix.json','utf8'));
assert.equal(registry.modules.length,11);
assert.equal(registry.capabilities.length,30);
const sources=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?sources(dir+'/'+e.name):/\.(ts|tsx)$/.test(e.name)?[readFileSync(dir+'/'+e.name,'utf8')]:[]);
const talentSource=sources('lib/talent').join('\n');
assert.equal(new Set(registry.modules.map(m=>m.front)).size,11);
assert.equal(matrix.roles.length,8);
assert.equal(matrix.scenarios.length,30);
assert.equal(matrix.cases.length,240);
assert.equal(new Set(matrix.cases.map(c=>c.id)).size,240);
for(const role of matrix.roles) for(const scenario of matrix.scenarios)
  assert.equal(matrix.cases.filter(c=>c.role===role && c.scenario===scenario.id).length,1);
for(const c of matrix.cases) {
  assert.ok(['PASS','FAIL','BLOCKED'].includes(c.status));
  if(c.status==='PASS') assert.ok(c.evidence && /^[a-f0-9]{40}$/.test(c.evidence.sha) && c.evidence.command && c.evidence.artifact);
}
for(const m of registry.modules) {
  if(m.pr) assert.match(m.sha,/^[a-f0-9]{40}$/);
  assert.ok(Array.isArray(m.flags)&&m.flags.length>0,'module flags required: '+m.front);
  for(const flag of m.flags)assert.ok(talentSource.includes(flag),'missing flag: '+flag);
  for(const id of m.requiredScenarios) assert.ok(matrix.scenarios.some(s=>s.id===id));
  if(m.certified) {
    assert.equal(m.integrated,true);
    assert.equal(m.status,'PASS');
    assert.equal(m.e2eStatus,'PASS');
    for(const c of matrix.cases.filter(c=>m.requiredScenarios.includes(c.scenario))) assert.equal(c.status,'PASS');
  }
}
const blockers = registry.modules.filter(m=>!m.integrated || !m.certified || m.status!=='PASS').map(m=>m.front);
const status = blockers.length || matrix.cases.some(c=>c.status!=='PASS') ? 'BLOCKED' : 'PASS';
mkdirSync('reports/talent-integration-12',{recursive:true});
const result={schemaValidation:'PASS',certification:status,blockedFronts:blockers,
  counts:Object.fromEntries(['PASS','FAIL','BLOCKED'].map(s=>[s,matrix.cases.filter(c=>c.status===s).length]))};
writeFileSync('reports/talent-integration-12/readiness.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
if(process.argv.includes('--certify') && status!=='PASS') process.exitCode=1;
