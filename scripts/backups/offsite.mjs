import {randomBytes,createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,rm,stat,appendFile} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Readable,Transform} from 'node:stream';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {put} from '@vercel/blob';
import {encryptFile,decryptFile,sha256File} from './encryption.mjs';

const required=['GARCILOGA_BACKUP_KEY','BLOB_READ_WRITE_TOKEN','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
for(const key of required)if(!process.env[key])throw Error('MISSING_BACKUP_SECRET:'+key);
if(process.env.BACKUP_ALLOW_PRODUCTION!=='1')throw Error('PRODUCTION_BACKUP_NOT_AUTHORIZED');
const base=new URL(process.env.SUPABASE_URL);
if(base.origin!=='https://kwfzhpapvpdatdfwhouf.supabase.co')throw Error('WRONG_SUPABASE_PROJECT');
const maxBytes=Math.min(Math.max(Number(process.env.BACKUP_MAX_BYTES||536870912),1048576),1073741824);
if(!Number.isSafeInteger(maxBytes))throw Error('INVALID_BACKUP_QUOTA');
const backupId=new Date().toISOString().replace(/[-:.]/g,'').replace('T','-').replace('Z','')+'-'+randomBytes(4).toString('hex');
const prefix='garciloga/prod/'+backupId;
const stage=await mkdtemp(join(tmpdir(),'garciloga-backup-'));
const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers={apikey:secret,Authorization:'Bearer '+secret};
let used=0;
const objects=[];
let uploaded=0;
let completed=false;
const dbPlain=process.env.GARCILOGA_BACKUP_DUMP_PATH;
const sourceBundle=process.env.GARCILOGA_BACKUP_SOURCE_BUNDLE_PATH;
const dbEnc=join(stage,'database.dump.enc');
async function request(url,init={}){
 const response=await fetch(url,{...init,headers:{...headers,...(init.headers??{})},signal:AbortSignal.timeout(90000)});
 if(!response.ok)throw Error('STORAGE_PROVIDER_REJECTED:'+response.status);
 return response;
}
async function upload(path,file){
 const result=await put(prefix+'/'+path,createReadStream(file),{
  access:'private',token:process.env.BLOB_READ_WRITE_TOKEN,
  addRandomSuffix:false,contentType:'application/octet-stream'
 });
 if(!result?.url?.includes('.private.blob.vercel-storage.com/'))throw Error('NOT_PRIVATE_STORE');
 uploaded++;
 return result;
}
async function exportObject(bucket,path){
 const encoded=path.split('/').map(encodeURIComponent).join('/');
 const res=await request(base.origin+'/storage/v1/object/authenticated/'+encodeURIComponent(bucket)+'/'+encoded);
 if(!res.body)throw Error('STORAGE_EMPTY_RESPONSE');
 const local=join(stage,createHash('sha256').update(bucket+'\n'+path).digest('hex')+'.raw');
 const digest=createHash('sha256');let downloaded=0;
 const checksum=new Transform({transform(chunk,enc,cb){
  downloaded+=chunk.length;used+=chunk.length;
  if(used>maxBytes){cb(Error('BACKUP_SIZE_LIMIT'));return;}
  digest.update(chunk);cb(null,chunk);
 }});
 try{await pipeline(Readable.fromWeb(res.body),checksum,createWriteStream(local,{flags:'wx',mode:0o600}));}
 catch(e){await rm(local,{force:true});throw e;}
 const encrypted=local+'.enc';
 const sha=await encryptFile(local,encrypted,process.env.GARCILOGA_BACKUP_KEY);
 await rm(local,{force:true});
 const blobPath='objects/'+objects.length.toString().padStart(7,'0')+'.enc';
 await upload(blobPath,encrypted);
 await rm(encrypted,{force:true});
 objects.push({bucket,path,blobPath,plainSha256:digest.digest('hex'),encryptedSha256:sha,bytes:downloaded});
}
async function enumerate(bucket,prefixPath='',depth=0){
 if(depth>24)throw Error('STORAGE_NESTING_LIMIT');
 const seen=new Set();let offset=0;
 while(true){
  const res=await request(base.origin+'/storage/v1/object/list/'+encodeURIComponent(bucket),{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({limit:100,offset,prefix:prefixPath,sortBy:{column:'name',order:'asc'}})
  });
  const rows=await res.json();
  if(!Array.isArray(rows))throw Error('STORAGE_LIST_UNAVAILABLE');
  for(const entry of rows){
   if(typeof entry.name!=='string'||!entry.name||entry.name==='.'||entry.name==='..')throw Error('INVALID_STORAGE_PATH');
   const path=prefixPath?prefixPath+'/'+entry.name:entry.name;
   if(seen.has(path))throw Error('STORAGE_PAGINATION_REPLAY');
   seen.add(path);
   if(entry.id===null||entry.id===undefined)await enumerate(bucket,path,depth+1);
   else await exportObject(bucket,path);
   if(objects.length>100000)throw Error('TOO_MANY_STORAGE_OBJECTS');
  }
  if(rows.length<100)break;
  offset+=rows.length;
 }
}
try{
 if(!dbPlain||!dbPlain.startsWith('/'))throw Error('DATABASE_DUMP_PATH_REQUIRED');
 const dbInfo=await stat(dbPlain);
 if(!sourceBundle||!sourceBundle.startsWith('/'))throw Error('SOURCE_BUNDLE_PATH_REQUIRED');
 const sourceInfo=await stat(sourceBundle);
 used+=sourceInfo.size;
 used+=dbInfo.size;
 if(used>maxBytes)throw Error('DATABASE_BACKUP_EXCEEDS_SIZE_LIMIT');
 const dbSha=await sha256File(dbPlain);
 const dbEncryptedSha=await encryptFile(dbPlain,dbEnc,process.env.GARCILOGA_BACKUP_KEY);
 // Authentication test: decrypt the database backup and compare hashes before upload.
 const verify=join(stage,'verification.dump');
 try{const check=await decryptFile(dbEnc,verify,process.env.GARCILOGA_BACKUP_KEY);
  if(check!==dbSha)throw Error('DATABASE_BACKUP_HASH_MISMATCH');}
 finally{await rm(verify,{force:true});}
 await upload('database.dump.enc',dbEnc);
 await rm(dbPlain,{force:true});await rm(dbEnc,{force:true});
 const sourceSha=await sha256File(sourceBundle);
 const sourceEncrypted=join(stage,'source.bundle.enc');
 const sourceEncSha=await encryptFile(sourceBundle,sourceEncrypted,process.env.GARCILOGA_BACKUP_KEY);
 const sourceVerify=join(stage,'source-check.bundle');
 try{if(await decryptFile(sourceEncrypted,sourceVerify,process.env.GARCILOGA_BACKUP_KEY)!==sourceSha)
  throw Error('SOURCE_HASH_MISMATCH');}
 finally{await rm(sourceVerify,{force:true});}
 await upload('source.bundle.enc',sourceEncrypted);
 await rm(sourceEncrypted,{force:true});await rm(sourceBundle,{force:true});
 const buckets=await (await request(base.origin+'/storage/v1/bucket')).json();
 if(!Array.isArray(buckets))throw Error('BUCKET_LIST_UNAVAILABLE');
 for(const bucket of buckets){
  if(typeof bucket.id!=='string'||!bucket.id)throw Error('INVALID_BUCKET');
  await enumerate(bucket.id);
 }
 // Manifest is encrypted: no customer file paths or authorization material in filenames.
 const manifest={format:1,backupId,createdAt:new Date().toISOString(),
  projectRef:'kwfzhpapvpdatdfwhouf',sourceCommit:process.env.GITHUB_SHA??null,
  schemas:['public','codezero_private','auth','storage','cron','net','realtime','supabase_migrations','vault'],
  database:{blobPath:'database.dump.enc',bytes:dbInfo.size,sha256:dbSha,encryptedSha256:dbEncryptedSha},
  source:{blobPath:'source.bundle.enc',bytes:sourceInfo.size,sha256:sourceSha,encryptedSha256:sourceEncSha},
  buckets:buckets.map(x=>({id:x.id,name:x.name,public:x.public})),objects};
 const manifestPlain=join(stage,'manifest.json'),manifestEnc=join(stage,'manifest.enc');
 await writeFile(manifestPlain,JSON.stringify(manifest),{mode:0o600});
 const manifestSha=await encryptFile(manifestPlain,manifestEnc,process.env.GARCILOGA_BACKUP_KEY);
 await rm(manifestPlain,{force:true});
 await upload('manifest.enc',manifestEnc);
 await rm(manifestEnc,{force:true});
 // Commit marker written last, and only after every upload and encryption check succeeded.
 const complete=Buffer.from(JSON.stringify({format:1,backupId,
  createdAt:manifest.createdAt,databaseBytes:dbInfo.size,sourceBytes:sourceInfo.size,objectCount:objects.length,
  totalBytes:used,encryptedManifestSha256:manifestSha,encryptedObjects:uploaded}));
 const marker=await put(prefix+'/complete.json',complete,{
  access:'private',token:process.env.BLOB_READ_WRITE_TOKEN,
  addRandomSuffix:false,contentType:'application/json'
 });
 if(!marker?.url?.includes('.private.blob.vercel-storage.com/'))throw Error('COMPLETION_MARKER_NOT_PRIVATE');
 completed=true;
 if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'backupId='+backupId+'\n');
 console.log(JSON.stringify({status:'COMPLETE',backupId,objects:objects.length,bytes:used}));
}catch(e){
 // Logs deliberately exclude SQL rows, object paths, key contents and customer details.
 console.error('BACKUP_FAILED',e instanceof Error?e.message:'UNKNOWN');
 process.exitCode=1;
}finally{
 await rm(stage,{recursive:true,force:true}).catch(()=>{});
 if(!completed)console.error('NO_COMPLETE_MARKER: snapshot must never be used to restore');
}
