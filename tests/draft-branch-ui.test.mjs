import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('draft student sees consequence of prior approved choice and branch-specific pressure',()=>{
 const s=fs.readFileSync('app/learn/draft-progress/page.tsx','utf8');
 assert.match(s,/draftBranchPressure/);
 assert.match(s,/record\?\.status==="approved"/);
 assert.match(s,/priorConsequence/);
 assert.match(s,/Índices simulados/);
});
test('manager reviews the actually chosen impact without automatic grading',()=>{
 const s=fs.readFileSync('app/components/enterprise/draft-decision-review.tsx','utf8');
 assert.match(s,/selected=phase\?\.alternatives.find/);
 assert.match(s,/Consecuencia simulada/);
 assert.match(s,/Contrasta esta evidencia con la rúbrica/);
});
test('editor shows scenario-specific choice tradeoffs, version and evidence',()=>{
 const s=fs.readFileSync('app/admin/curriculum/drafts/expanded/page.tsx','utf8');
 assert.match(s,/option.consequence/);
 assert.match(s,/option.evidenceRequired/);
 assert.match(s,/owner|propietario/i);
});
