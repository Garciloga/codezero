import assert from 'node:assert/strict';
const base=process.env.SUPPORT_QA_BASE_URL??'http://127.0.0.1:3095';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('LOCAL_QA_ONLY');
const cases=[
 ['download page','/descargas','GET',200],
 ['unpublished APK','/descargas/android.apk','GET',404],
 ['invalid evidence ID','/api/support/tickets/9007199254740993/evidence','GET',404],
 ['evidence without session','/api/support/tickets/1/evidence','GET',401],
 ['tickets without session','/help/tickets','GET',307],
 ['operator without session','/admin/support','GET',307],
 ['creation without session','/api/support/tickets','POST',303],
 ['operator mutation without session','/api/admin/support/tickets/action','POST',303],
 ['legacy bypass blocked with operator flag','/api/admin/support/tickets/update','POST',409]
];
for(const [name,path,method,status]of cases){
 const r=await fetch(base+path,{method,redirect:'manual',headers:method==='POST'?{origin:base}:{}});
 assert.equal(r.status,status,name);console.log('PASS',name,r.status,r.headers.get('location')??'');
 if(path==='/descargas/android.apk')assert.equal(r.headers.get('cache-control'),'no-store');
}
console.log(`${cases.length} local HTTP checks; no authenticated end-to-end flow or remote backend.`);
