// Reproduce a foundation contract gap without editing files owned by front 01.
import {PGlite} from '@electric-sql/pglite';import {readFileSync,writeFileSync} from 'node:fs';
import {BASELINE_STUB,seedSql,users,ids,uuid} from '../../tests/fixtures/talent-foundation.mjs';
import assert from 'node:assert/strict';
const db=new PGlite();
try{
 await db.exec(BASELINE_STUB);await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));await db.exec(seedSql());
 await db.exec(`select set_config('request.jwt.claim.sub','${users.recruiterA}',false);set role authenticated;`);
 const result=await db.query("select talent_move_application_v1($1,null,'screening',$2) as result",[ids.appA,uuid(1900)]);
 const evidence={status:'CONFIRMED_CONTRACT_GAP',owner:'01/12',expected:'Reject SQL NULL expected_version',actual:result.rows[0].result,
  mitigation02:'HTTP parser requires positive safe integer; no shared files changed',scope:'Foundation 1.0.0 on disposable PGlite baseline stub'};
 const proposed=new PGlite();
 try{
  const source=readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8');
  const marker='declare r public.talent_applications;\nbegin\n';
  const patched=source.replace(marker,marker+"  if p_expected_version is null or p_expected_version < 1 or p_request_id is null then\n    raise exception 'TALENT_INVALID_INPUT';\n  end if;\n");
  assert.notEqual(patched,source);await proposed.exec(BASELINE_STUB);await proposed.exec(patched);await proposed.exec(seedSql());
  await proposed.exec(`select set_config('request.jwt.claim.sub','${users.recruiterA}',false);set role authenticated;`);
  for(const expected of [null,0,-1])await assert.rejects(proposed.query("select talent_move_application_v1($1,$2,'screening',$3)",[ids.appA,expected,uuid(1901)]),/TALENT_INVALID_INPUT/);
  const run=()=>proposed.query("select talent_move_application_v1($1,1,'screening',$2) as result",[ids.appA,uuid(1901)]);
  assert.equal((await run()).rows[0].result.replay,false);assert.equal((await run()).rows[0].result.replay,true);
  await assert.rejects(proposed.query("select talent_move_application_v1($1,1,'interview',$2)",[ids.appA,uuid(1902)]),/TALENT_VERSION_CONFLICT/);
  evidence.proposedPatchValidation={status:'PASS',artifact:'scripts/talent-02/foundation-hardening.patch',scope:'SQL applied in memory only; shared files NOT edited',checks:['null/zero/negative rejection','valid transition','replay','version conflict']};
 }finally{await proposed.close();}
 writeFileSync('docs/talent/operations-02/executed/shared-contract-finding.json',JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence));
}finally{await db.close();}
