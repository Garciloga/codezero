import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPersistentContext} from '../scripts/lib/nara-persistence-v45.mjs';
const fixture=()=>{const dir=mkdtempSync(join(tmpdir(),'nara-v45-')),file=join(dir,'context.sqlite'),key=Buffer.alloc(32,17);let now=1000;const connections=[];const connect=()=>{const db=new DatabaseSync(file);connections.push(db);return db;};const options={key,resolveScope:t=>({alpha:'tenant_A_user_A',beta:'tenant_A_user_B',gamma:'tenant_B_user_A'})[t],clock:()=>now,ttlMs:1000};const db=connect(),store=createPersistentContext({db,...options});return {db,store,connect,options,tick:n=>{now=n;},close:()=>{for(const x of connections)x.close();rmSync(dir,{recursive:true,force:true});}};};
const cases={
 'empty revision':({store})=>assert.equal(store.read('alpha').revision,0),
 'boolean update':({store})=>assert.equal(store.update('alpha',0,{licenseAvailable:false}).entries[0].value,false),
 'reopen disk database':({store,connect,options})=>{store.update('alpha',0,{openShift:true});assert.equal(createPersistentContext({db:connect(),...options}).read('alpha').entries[0].key,'openShift');},
 'same tenant different user':({store})=>{store.update('alpha',0,{openShift:true});assert.equal(store.read('beta').entries.length,0);},
 'different tenant':({store})=>{store.update('alpha',0,{openShift:true});assert.equal(store.read('gamma').revision,0);},
 'untrusted token rejected':({store})=>assert.throws(()=>store.read('tenant_A_user_A'),/AUTH/),
 'unknown context key rejected':({store})=>assert.throws(()=>store.update('alpha',0,{salary:true})),
 'free text rejected':({store})=>assert.throws(()=>store.update('alpha',0,{openShift:'secret'})),
 'no raw hypotheses or scope in stored row':({db,store})=>{store.update('alpha',0,{licenseAvailable:false});const r=db.prepare('SELECT * FROM nara_context_v45').get();assert.match(r.scope_hash,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(r),/licenseAvailable|tenant_A_user_A/);},
 'ciphertext authentication':({db,store})=>{store.update('alpha',0,{openShift:true});const r=db.prepare('SELECT sealed FROM nara_context_v45').get();const b=Buffer.from(r.sealed,'base64');b[30]^=1;db.prepare('UPDATE nara_context_v45 SET sealed=?').run(b.toString('base64'));assert.throws(()=>store.read('alpha'),/INTEGRITY/);},
 'scope swap authentication':({db,store})=>{store.update('alpha',0,{openShift:true});store.update('beta',0,{openShift:false});const rs=db.prepare('SELECT * FROM nara_context_v45').all();db.prepare('UPDATE nara_context_v45 SET sealed=? WHERE scope_hash=?').run(rs[0].sealed,rs[1].scope_hash);assert.throws(()=>store.read('alpha').entries.length+store.read('beta').entries.length,/INTEGRITY/);},
 'metadata authentication':({db,store})=>{store.update('alpha',0,{openShift:true});db.exec('UPDATE nara_context_v45 SET revision=2');assert.throws(()=>store.read('alpha'),/INTEGRITY/);},
 'stale competing connection rejected':({store,connect,options})=>{const other=createPersistentContext({db:connect(),...options});assert.equal(other.read('alpha').revision,0);store.update('alpha',0,{openShift:true});assert.throws(()=>other.update('alpha',0,{openShift:false}),/CONFLICT/);},
 'failed update rolled back':({store})=>{assert.throws(()=>store.update('alpha',0,{bad:true}));assert.equal(store.read('alpha').revision,0);},
 'expiry does not renew':({store,tick})=>{store.update('alpha',0,{openShift:true});tick(1999);assert.equal(store.read('alpha').entries[0].expiresAt,2000);tick(2000);assert.equal(store.read('alpha').entries.length,0);},
 'expiry preserves revision':({store,tick})=>{store.update('alpha',0,{openShift:true});tick(2000);assert.equal(store.read('alpha').revision,1);assert.throws(()=>store.update('alpha',0,{openShift:true}),/CONFLICT/);},
 'partial expiry':({store,tick})=>{store.update('alpha',0,{openShift:true});tick(1500);store.update('alpha',1,{licenseAvailable:false});tick(2000);assert.deepEqual(store.read('alpha').entries.map(e=>e.key),['licenseAvailable']);},
 'purge expired ciphertext':({store,db,tick})=>{store.update('alpha',0,{openShift:true});tick(2000);assert.equal(store.purgeExpired(),1);assert.equal(db.prepare('SELECT sealed FROM nara_context_v45').get().sealed,null);},
 'erase tombstone':({store,db})=>{store.update('alpha',0,{openShift:true});assert.equal(store.erase('alpha',1).revision,2);assert.equal(store.read('alpha').entries.length,0);assert.equal(db.prepare('SELECT sealed FROM nara_context_v45').get().sealed,null);},
 'stale erase cannot resurrect':({store})=>{store.update('alpha',0,{openShift:true});store.erase('alpha',1);assert.throws(()=>store.update('alpha',1,{openShift:true}),/CONFLICT/);assert.equal(store.update('alpha',2,{openShift:true}).revision,3);},
 'wrong key size':({db,options})=>assert.throws(()=>createPersistentContext({db,...options,key:Buffer.alloc(16)}),/CONFIG/),
 'clock rollback rejected':({store,tick})=>{store.update('alpha',0,{openShift:true});tick(999);assert.throws(()=>store.read('alpha'),/ROW/);}
};
for(const [name,run] of Object.entries(cases))test(name,()=>{const f=fixture();try{run(f);}finally{f.close();}});
