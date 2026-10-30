import {list} from '@vercel/blob';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {createWriteStream} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {decryptFile,sha256File} from './encryption.mjs';

const id=process.env.GARCILOGA_BACKUP_ID;
const token=process.env.BLOB_READ_WRITE_TOKEN;
const pass=process.env.GARCILOGA_BACKUP_KEY;
if(!id||!/^\d{8}-\d{9}-[a-f0-9]{8}$/.test(id)||!token||!pass)throw Error('VERIFY_CONFIG_REQUIRED');
const prefix='garciloga/prod/'+id+'/';
const folder=await mkdtemp(join(tmpdir(),'garciloga-verify-'));
async function inventory(){
 let cursor;const found=[];
 do{
  const r=await list({prefix,limit:1000,cursor,token});
  found.push(...r.blobs);cursor=r.hasMore?r.cursor:undefined;
  if(found.length>100002)throw Error('TOO_MANY_BACKUP_OBJECTS');
 }while(cursor);
 return found;
}
async function receive(entry,filename){
 if(!entry||!entry.url?.includes('.private.blob.vercel-storage.com/'))throw Error('BACKUP_BLOB_MISSING_OR_PUBLIC');
 const response=await fetch(entry.url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(120000)});
 if(!response.ok||!response.body)throw Error('PRIVATE_BLOB_READ_FAILED:'+response.status);
 const path=join(folder,filename);
 await pipeline(Readable.fromWeb(response.body),createWriteStream(path,{flags:'wx',mode:0o600}));
 return path;
}
try{
 const blobs=await inventory();
 const byPath=new Map(blobs.map(b=>[b.pathname,b]));
 if(blobs.length!==byPath.size)throw Error('DUPLICATE_ARCHIVE_PATH');
 const markerFile=await receive(byPath.get(prefix+'complete.json'),'complete.json');
 const complete=JSON.parse(await readFile(markerFile,'utf8'));
 if(complete.backupId!==id||complete.format!==1)throw Error('INVALID_COMPLETE_MARKER');
 if(complete.encryptedObjects!==complete.objectCount+3||blobs.length!==complete.objectCount+4)
  throw Error('INCOMPLETE_BACKUP_OBJECT_INVENTORY');
 const encryptedManifest=await receive(byPath.get(prefix+'manifest.enc'),'manifest.enc');
 if(await sha256File(encryptedManifest)!==complete.encryptedManifestSha256)throw Error('MANIFEST_SHA_MISMATCH');
 const decryptedManifest=join(folder,'manifest.json');
 await decryptFile(encryptedManifest,decryptedManifest,pass);
 const manifest=JSON.parse(await readFile(decryptedManifest,'utf8'));
 if(manifest.backupId!==id||manifest.projectRef!=='kwfzhpapvpdatdfwhouf'||
    complete.objectCount!==manifest.objects.length)throw Error('MANIFEST_MISMATCH');
 const encryptedDb=await receive(byPath.get(prefix+manifest.database.blobPath),'database.enc');
 if(await sha256File(encryptedDb)!==manifest.database.encryptedSha256)throw Error('DATABASE_ENCRYPTED_HASH_MISMATCH');
 const plainDb=join(folder,'database.dump');
 if(await decryptFile(encryptedDb,plainDb,pass)!==manifest.database.sha256)throw Error('DATABASE_PLAIN_HASH_MISMATCH');
 // Check the retrieved, decrypted archive with the matching PostgreSQL major
 // version. This verifies readable catalog structure, NOT a database restore.
 try{
  const uid=process.getuid?.()??1000,gid=process.getgid?.()??1000;
  execFileSync('docker',['run','--rm','--user',uid+':'+gid,
    '-v',folder+':/verify:ro','postgres:17-alpine','pg_restore','--list','/verify/database.dump'],
    {stdio:'pipe',timeout:120000});
 }catch{throw Error('DATABASE_ARCHIVE_CATALOG_UNREADABLE');}
 await rm(plainDb,{force:true});
 if(!manifest.source?.blobPath||!manifest.source.encryptedSha256||!manifest.source.sha256)
  throw Error('SOURCE_BUNDLE_MISSING');
 const encryptedSource=await receive(byPath.get(prefix+manifest.source.blobPath),'source.enc');
 if(await sha256File(encryptedSource)!==manifest.source.encryptedSha256)throw Error('SOURCE_ENCRYPTED_HASH_MISMATCH');
 const plainSource=join(folder,'source.bundle');
 if(await decryptFile(encryptedSource,plainSource,pass)!==manifest.source.sha256)throw Error('SOURCE_PLAIN_HASH_MISMATCH');
 // The bundle must be readable and its references independently valid
 // against this full-history checkout (fetch-depth: 0 in the workflow).
 try{execFileSync('git',['bundle','verify',plainSource],{stdio:'pipe',timeout:60000});}
 catch{throw Error('SOURCE_GIT_BUNDLE_UNREADABLE');}
 await rm(plainSource,{force:true});
 const strict=process.env.GARCILOGA_BACKUP_VERIFY_FULL==='1';
 if(strict){
  for(let i=0;i<manifest.objects.length;i++){
   const obj=manifest.objects[i],encrypted=await receive(byPath.get(prefix+obj.blobPath),'o'+i+'.enc');
   const plain=join(folder,'o'+i+'.bin');
   if(await sha256File(encrypted)!==obj.encryptedSha256)throw Error('STORAGE_ENCRYPTED_HASH_MISMATCH');
   if(await decryptFile(encrypted,plain,pass)!==obj.plainSha256)throw Error('STORAGE_PLAIN_HASH_MISMATCH');
   await rm(encrypted,{force:true});await rm(plain,{force:true});
  }
 }
 console.log(JSON.stringify({status:strict?'ARCHIVE_INTEGRITY_VERIFIED':'CORE_ARCHIVE_INTEGRITY_VERIFIED',verificationScope:'archive-integrity',restorationTested:false,recoveryReady:false,databaseCatalogReadable:true,sourceBundleVerified:true,backupId:id,objects:manifest.objects.length}));
}catch(e){
 console.error('BACKUP_VERIFICATION_FAILED',e instanceof Error?e.message:'UNKNOWN');
 process.exitCode=1;
}finally{await rm(folder,{recursive:true,force:true});}
