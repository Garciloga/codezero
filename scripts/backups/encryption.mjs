import {randomBytes,scryptSync,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {open,stat} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
const MAGIC=Buffer.from('GARCILOGA-ENC-V1\n');
const HEADER=MAGIC.length+16+12;
export const HEADER_LENGTH=HEADER;
function key(pass,salt){
 if(typeof pass!=='string'||pass.length<24)throw Error('BACKUP_KEY_TOO_SHORT');
 return scryptSync(pass,salt,32,{N:32768,maxmem:128*1024*1024});
}
/** AES-256-GCM authenticated encryption, random salt and nonce for every file. */
export async function encryptFile(source,destination,pass){
 const salt=randomBytes(16),iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key(pass,salt),iv);
 const file=await open(destination,'wx',0o600);
 try{await file.write(Buffer.concat([MAGIC,salt,iv]),0,HEADER,0);}
 finally{await file.close();}
 try{
  await pipeline(createReadStream(source),cipher,createWriteStream(destination,{flags:'a',mode:0o600}));
  const writer=await open(destination,'a');
  try{await writer.write(cipher.getAuthTag());}finally{await writer.close();}
 }catch(e){throw Error('BACKUP_ENCRYPTION_FAILED');}
 return await sha256File(destination);
}
export async function decryptFile(source,destination,pass){
 const {size}=await stat(source);
 if(size<HEADER+16)throw Error('INVALID_CIPHERTEXT');
 const file=await open(source,'r');
 let header=Buffer.alloc(HEADER),tag=Buffer.alloc(16);
 try{await file.read(header,0,HEADER,0);await file.read(tag,0,16,size-16);}
 finally{await file.close();}
 if(!header.subarray(0,MAGIC.length).equals(MAGIC))throw Error('WRONG_FORMAT');
 const salt=header.subarray(MAGIC.length,MAGIC.length+16),iv=header.subarray(MAGIC.length+16);
 const decipher=createDecipheriv('aes-256-gcm',key(pass,salt),iv);
 decipher.setAuthTag(tag);
 // The caller must never trust a partially written file after auth failure.
 await pipeline(createReadStream(source,{start:HEADER,end:size-17}),decipher,createWriteStream(destination,{flags:'wx',mode:0o600}));
 return await sha256File(destination);
}
export async function sha256File(source){
 const hash=createHash('sha256');
 await pipeline(createReadStream(source),new Transform({transform(chunk,enc,cb){hash.update(chunk);cb();}}),new Transform({transform(chunk,enc,cb){cb();}}));
 return hash.digest('hex');
}
