import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';

const hostname='codezero-po1vvatip-codezerov1.vercel.app';
const supabaseRef='lfbviwinvgcydgcpfezp';
const root=process.env.LOCALAPPDATA;
assert.ok(process.platform==='win32'&&root,'BLOCKED: run only on your Windows computer');
const names=['owner','finance','staff','outsider'];

function decodeStorage(raw) {
  const v=decodeURIComponent(raw);
  if(v.startsWith('base64-'))return JSON.parse(Buffer.from(v.slice(7),'base64').toString('utf8'));
  return JSON.parse(v);
}
function sessionFromCookie(json) {
  const base='sb-'+supabaseRef+'-auth-token';
  const cookies=(json.cookies??[]).filter(c=>c.domain?.replace(/^\./,'')===hostname);
  const direct=cookies.find(c=>c.name===base);
  const chunks=cookies.filter(c=>c.name?.startsWith(base+'.') && /^\d+$/.test(c.name.slice(base.length+1)))
    .sort((a,b)=>Number(a.name.slice(base.length+1))-Number(b.name.slice(base.length+1)));
  const complete=direct?.value??(chunks.length&&chunks.every((c,i)=>Number(c.name.slice(base.length+1))===i)
    ?chunks.map(c=>c.value).join(''):null);
  const local=(json.origins??[]).filter(o=>o.origin==='https://'+hostname)
    .flatMap(o=>o.localStorage??[]).find(x=>x.name===base)?.value;
  const raw=complete??local;
  if(!raw)return null;
  const value=decodeStorage(raw);
  return typeof value==='string'?value:
    Array.isArray(value)?value[0]:
    value?.access_token??value?.currentSession?.access_token??null;
}
function identityOf(json){
  const token=sessionFromCookie(json);
  if(typeof token!=='string'||token.split('.').length!==3)return {status:'SESSION_UNREADABLE'};
  let payload;
  try{payload=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}
  catch{return {status:'SESSION_UNREADABLE'};}
  if(payload.iss!=='https://'+supabaseRef+'.supabase.co/auth/v1' || payload.aud!=='authenticated')
    return {status:'UNEXPECTED_ISSUER'};
  if(typeof payload.exp!=='number'||payload.exp<=Date.now()/1000)return {status:'TOKEN_EXPIRED'};
  if(typeof payload.email!=='string'||!payload.email.includes('@'))return {status:'EMAIL_NOT_IN_SESSION'};
  // This checks locally saved session labels only; it does not validate JWT signatures or server authorization.
  return {status:'DECODABLE',email:payload.email.toLowerCase()};
}
const reader=createInterface({input:stdin,output:stdout});
let baseEmail='';
try{
  baseEmail=(process.env.GARCILOGA_QA_OWNER_EMAIL||
    await reader.question('Owner QA email (used locally only, never printed or saved): ')).trim().toLowerCase();
}finally{reader.close();}
assert.match(baseEmail,/^[^\s@+]+@[^\s@]+\.[^\s@]+$/,'BLOCKED: enter the primary QA address without a +alias');
const split=baseEmail.lastIndexOf('@');
const prefix=baseEmail.slice(0,split),domain=baseEmail.slice(split);
const expected={
  owner:baseEmail,
  finance:prefix+'+qa05'+domain,
  staff:prefix+'+qa06'+domain,
  outsider:prefix+'+qa08'+domain,
};
const expectedLabels=new Map(Object.entries(expected).map(([role,email])=>[email,role.toUpperCase()]));
function nonSensitiveIdentityLabel(email) {
  if(typeof email!=='string')return 'NOT_DECODED';
  const matched=expectedLabels.get(email);
  if(matched)return matched;
  if(email.startsWith(prefix+'+qa') && email.endsWith(domain)) {
    const alias=email.slice((prefix+'+').length,email.length-domain.length).toUpperCase();
    if(/^QA[0-9]{2}$/.test(alias))return alias;
  }
  return 'UNRECOGNIZED_ACCOUNT';
}
let invalid=0;
const observed=[];
for(const role of names){
  let check;
  let actual='NOT_DECODED';
  try{
    const pathname=join(root,'Garciloga-QA-Sessions',hostname,role+'.json');
    const content=JSON.parse(await readFile(pathname,'utf8'));
    const result=identityOf(content);
    check=result.status==='DECODABLE'?(result.email===expected[role]?'IDENTITY_MATCH':'WRONG_QA_ACCOUNT'):result.status;
    actual=nonSensitiveIdentityLabel(result.email);
    observed.push(result.email??null);
  }catch{check='FILE_OR_SESSION_UNREADABLE';observed.push(null);}
  if(check!=='IDENTITY_MATCH')invalid++;
  console.log('QA_IDENTITY '+role.toUpperCase()+' = '+check);
  if(check==='WRONG_QA_ACCOUNT')console.log('QA_IDENTITY_ACTUAL_LABEL '+role.toUpperCase()+' = '+actual);
}
const validObserved=observed.filter(Boolean);
const duplicates=new Set(validObserved).size!==validObserved.length;
if(duplicates){console.log('QA_IDENTITY_DUPLICATE_ACCOUNTS = DETECTED');invalid++}
console.log('QA_IDENTITY_CHECK '+(invalid?'NOT_VERIFIED':'ALL_FOUR_MATCH'));
if(invalid)process.exitCode=2;
