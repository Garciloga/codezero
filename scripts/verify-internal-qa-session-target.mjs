import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const qaRef='lfbviwinvgcydgcpfezp';
const origin='https://codezero-po1vvatip-codezerov1.vercel.app';
const roles=['owner','finance','staff','outsider'];
const dir=process.env.LOCALAPPDATA;
assert.ok(process.platform==='win32' && dir,'BLOCKED: run locally on Windows (LOCALAPPDATA required)');
let mismatched=0,unrecognized=0;
for (const role of roles) {
  let result='MISSING_FILE';
  try {
    const json=JSON.parse(await readFile(join(dir,'Garciloga-QA-Sessions','codezero-po1vvatip-codezerov1.vercel.app',role+'.json'),'utf8'));
    const cookies=Array.isArray(json.cookies)?json.cookies:[];
    const names=cookies.filter(c=>typeof c?.name==='string').map(c=>c.name);
    const storage=(Array.isArray(json.origins)?json.origins:[]).filter(o=>o.origin===origin)
      .flatMap(o=>Array.isArray(o.localStorage)?o.localStorage.map(s=>s.name):[]);
    const authNames=[...names,...storage].filter(n=>/^sb-[a-z0-9]{20}-auth-token(?:[.-]|$)/.test(n));
    const own=authNames.some(n=>n.startsWith('sb-'+qaRef+'-auth-token'));
    result=own?'QA_MATCH':authNames.length>0?'OTHER_SUPABASE_PROJECT':'NO_SUPABASE_SESSION';
  } catch(err) {
    if(err?.code!=='ENOENT')result='UNREADABLE_FILE';
  }
  console.log(role.toUpperCase()+' = '+result);
  if(result==='OTHER_SUPABASE_PROJECT')mismatched++;
  else if(result!=='QA_MATCH')unrecognized++;
}
console.log('SESSION_TARGET_QA '+(mismatched?'MISMATCH':unrecognized?'INCOMPLETE':'CONFIRMED_BY_COOKIE_NAMES'));
if(mismatched||unrecognized)process.exitCode=2;
