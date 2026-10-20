import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const file=new URL('../scripts/verify-internal-qa-session-target.mjs',import.meta.url);
const code=readFileSync(file,'utf8');
test('QA-only session diagnostic parses on Node and contains no credential disclosure',()=>{
 assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',fileURLToPath(file)]));
 assert.match(code,/lfbviwinvgcydgcpfezp/);
 assert.match(code,/codezero-c6ocecdl6-codezerov1\.vercel\.app/);
 for(const role of ['owner','finance','staff','outsider'])assert.match(code,new RegExp("'"+role+"'"));
 assert.match(code,/OTHER_SUPABASE_PROJECT/);
 assert.match(code,/QA_MATCH/);
 assert.doesNotMatch(code,/console\.log\([^\n]*(?:authNames|cookies|json|storage)/);
 assert.doesNotMatch(code,/fetch\(|https\.request|writeFile|unlink|rename|execFile\(/);
});
