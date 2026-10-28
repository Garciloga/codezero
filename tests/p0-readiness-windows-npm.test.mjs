import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../scripts/p0-readiness-check.mjs',import.meta.url),'utf8');
test('readiness invokes npm CLI via Node instead of spawning npm executable directly on Windows',()=>{
 assert.match(source,/const npmCli=process\.env\.npm_execpath/);
 assert.match(source,/npmCli&&existsSync\(npmCli\)/);
 assert.match(source,/spawnSync\(process\.execPath,\[npmCli,\.\.\.args\],options\)/);
 assert.match(source,/process\.platform==='win32'/);
 assert.match(source,/spawnSync\(process\.env\.ComSpec\|\|'cmd\.exe'/);
});
test('Windows fallback cannot execute user-supplied npm commands',()=>{
 assert.match(source,/args\.length!==2\|\|args\[0\]!=='run'/);
 assert.match(source,/\['typecheck','build'\]\.includes\(args\[1\]\)/);
 assert.match(source,/throw Error\('UNSUPPORTED_NPM_SCRIPT'\)/);
});
test('check still records actual spawn exit and BLOCKED when the runner cannot execute',()=>{
 assert.match(source,/const r=spawnChecked\(cmd,args,env\)/);
 assert.match(source,/status:r\.status===0\?'PASS':'FAIL'/);
 assert.match(source,/if\(r\.error\)\{result\.status='BLOCKED'/);
});
