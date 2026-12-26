/** Experimental local SQLite persistence; trusted server-side scope resolver required. */
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';
import {createContextMemory,CONTEXT_KEYS} from './nara-context-v25.mjs';
export function createPersistentContext({db,key,resolveScope,clock=Date.now,ttlMs=1800000}){
 const fail=code=>{throw Error('V45_'+code)};
 if(!Buffer.isBuffer(key)||key.length!==32||typeof resolveScope!=='function'||typeof clock!=='function'||!Number.isSafeInteger(ttlMs)||ttlMs<1000||ttlMs>86400000)fail('CONFIG');
 const derive=label=>createHmac('sha256',key).update('nara-v45:'+label).digest(),enc=derive('encryption'),index=derive('index');
 db.exec('CREATE TABLE IF NOT EXISTS nara_context_v45 (scope_hash TEXT PRIMARY KEY, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, sealed TEXT)');
 const get=db.prepare('SELECT * FROM nara_context_v45 WHERE scope_hash=?'),put=db.prepare('INSERT INTO nara_context_v45 VALUES (?,?,?,?,?) ON CONFLICT(scope_hash) DO UPDATE SET revision=excluded.revision,updated_at=excluded.updated_at,expires_at=excluded.expires_at,sealed=excluded.sealed');
 const sweep=db.prepare('UPDATE nara_context_v45 SET sealed=NULL WHERE sealed IS NOT NULL AND expires_at<=?');
 const time=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<0||n>Number.MAX_SAFE_INTEGER-86400000)fail('CLOCK');return n;};
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const x=f();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}};
 const aad=(id,r,u,e)=>Buffer.from(JSON.stringify(['nara-context-v45',id,r,u,e,ttlMs]));
 function open(token){const scope=resolveScope(token);if(typeof scope!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(scope))fail('AUTH');return {scope,id:createHmac('sha256',index).update(scope).digest('hex'),memory:createContextMemory({scope,ttlMs,keys:CONTEXT_KEYS})};}
 function load(x,now){const row=get.get(x.id);if(!row)return x.memory.empty(now);if(!Number.isSafeInteger(row.revision)||row.revision<1||!Number.isSafeInteger(row.updated_at)||row.updated_at>now||!Number.isSafeInteger(row.expires_at)||row.expires_at<row.updated_at)fail('ROW');
  if(row.sealed===null)return {...x.memory.empty(row.updated_at),revision:row.revision};
  const buf=Buffer.from(row.sealed,'base64');if(buf.length<29||buf.length>24000)fail('SEALED');
  let raw;try{const dec=createDecipheriv('aes-256-gcm',enc,buf.subarray(0,12));dec.setAAD(aad(x.id,row.revision,row.updated_at,row.expires_at));dec.setAuthTag(buf.subarray(12,28));raw=Buffer.concat([dec.update(buf.subarray(28)),dec.final()]).toString('utf8');}catch{fail('INTEGRITY');}
  const s=x.memory.restore(raw,now);if(s.revision!==row.revision||s.updatedAt!==row.updated_at)fail('ROW');
  if(row.expires_at<=now){if(s.entries.length)fail('EXPIRY');put.run(x.id,row.revision,row.updated_at,row.expires_at,null);}return s;
 }
 function save(x,s,now){const expires=Math.max(s.updatedAt,...s.entries.map(e=>e.expiresAt));let sealed=null;if(s.entries.length){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',enc,iv);c.setAAD(aad(x.id,s.revision,s.updatedAt,expires));const payload=Buffer.concat([c.update(x.memory.serialize(s,now),'utf8'),c.final()]);sealed=Buffer.concat([iv,c.getAuthTag(),payload]).toString('base64');}put.run(x.id,s.revision,s.updatedAt,expires,sealed);return s;}
 const read=token=>{const x=open(token),now=time();return tx(()=>load(x,now));};
 const update=(token,expected,patch)=>{const x=open(token),now=time();return tx(()=>{const s=load(x,now);if(!Number.isSafeInteger(expected)||expected!==s.revision||s.revision>=Number.MAX_SAFE_INTEGER-1)fail('CONFLICT');return save(x,x.memory.update(s,now,expected,patch),now);});};
 const erase=(token,expected)=>{const x=open(token),now=time();return tx(()=>{const s=load(x,now);if(!Number.isSafeInteger(expected)||expected!==s.revision||s.revision>=Number.MAX_SAFE_INTEGER-1)fail('CONFLICT');return save(x,{...x.memory.empty(now),revision:s.revision+1},now);});};
 return {read,update,erase,purgeExpired:()=>tx(()=>Number(sweep.run(time()).changes))};
}
