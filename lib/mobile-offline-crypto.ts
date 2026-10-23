/**
 * Explicit opt-in private study notes. Data never leaves the device.
 * PBKDF2 + AES-GCM with random salt/nonce; account-bound associated data.
 * NOT a credential vault, official course progress, or a cross-device sync system.
 */
export type EncryptedMobileNote = {
  version: 1; accountId: string; createdAt: number; expiresAt: number;
  salt: string; iv: string; ciphertext: string;
};
export const MOBILE_NOTE_TTL_MS = 7*24*60*60*1000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8",{fatal:true});
const MAX_NOTE = 5000;
const iterations = 250_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validMobileAccountId(value:unknown):value is string {
  return typeof value==="string" && uuid.test(value);
}
function toBase64(bytes:Uint8Array):string {
  let binary="";
  for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function fromBase64(value:string,expectedLength?:number):Uint8Array {
  if(!/^[a-z0-9+/]*={0,2}$/i.test(value) || value.length>128_000) throw new Error("INVALID_VAULT");
  const decoded=atob(value);
  if(expectedLength!==undefined && decoded.length!==expectedLength) throw new Error("INVALID_VAULT");
  return Uint8Array.from(decoded,c=>c.charCodeAt(0));
}
function cryptoService():Crypto {
  if(typeof globalThis.crypto==="undefined" || !globalThis.crypto.subtle) throw new Error("CRYPTO_UNAVAILABLE");
  return globalThis.crypto;
}
async function keyFor(passphrase:string,salt:Uint8Array):Promise<CryptoKey>{
  if(typeof passphrase!=="string" || passphrase.length<12 || passphrase.length>256)throw new Error("WEAK_PASSPHRASE");
  const api=cryptoService().subtle;
  const base=await api.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
  return api.deriveKey({name:"PBKDF2",salt:salt as BufferSource,iterations,hash:"SHA-256"},base,
    {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function aad(accountId:string,expiresAt:number):Uint8Array {
  return encoder.encode("garciloga-mobile-note:v1:"+accountId+":"+expiresAt);
}
export async function encryptMobileNote(accountId:string,note:string,passphrase:string,now=Date.now()):Promise<EncryptedMobileNote>{
  if(!validMobileAccountId(accountId))throw new Error("INVALID_ACCOUNT");
  if(typeof note!=="string" || !note.trim() || note.length>MAX_NOTE)throw new Error("INVALID_NOTE");
  if(!Number.isSafeInteger(now) || now<0)throw new Error("INVALID_TIME");
  const api=cryptoService();
  const salt=api.getRandomValues(new Uint8Array(16));
  const iv=api.getRandomValues(new Uint8Array(12));
  const expiresAt=now+MOBILE_NOTE_TTL_MS;
  const key=await keyFor(passphrase,salt);
  const encrypted=await api.subtle.encrypt({name:"AES-GCM",iv:iv as BufferSource,
    additionalData:aad(accountId,expiresAt) as BufferSource},key,encoder.encode(note));
  return {version:1,accountId,createdAt:now,expiresAt,salt:toBase64(salt),
    iv:toBase64(iv),ciphertext:toBase64(new Uint8Array(encrypted))};
}
export function validEncryptedNote(value:unknown):value is EncryptedMobileNote {
  if(!value || typeof value!=="object" || Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  return Object.keys(v).sort().join(",")==="accountId,ciphertext,createdAt,expiresAt,iv,salt,version" &&
    v.version===1 && validMobileAccountId(v.accountId) &&
    Number.isSafeInteger(v.createdAt) && Number.isSafeInteger(v.expiresAt) &&
    (v.createdAt as number)>=0 && (v.expiresAt as number)===(v.createdAt as number)+MOBILE_NOTE_TTL_MS &&
    typeof v.salt==="string" && v.salt.length===24 &&
    typeof v.iv==="string" && v.iv.length===16 &&
    typeof v.ciphertext==="string" && v.ciphertext.length>16 && v.ciphertext.length<8000;
}
export async function decryptMobileNote(value:unknown,accountId:string,passphrase:string,now=Date.now()):Promise<string>{
  if(!validMobileAccountId(accountId) || !validEncryptedNote(value) || value.accountId!==accountId)throw new Error("VAULT_NOT_AVAILABLE");
  if(!Number.isSafeInteger(now) || now<value.createdAt || now>=value.expiresAt)throw new Error("VAULT_EXPIRED");
  const salt=fromBase64(value.salt,16),iv=fromBase64(value.iv,12);
  const encrypted=fromBase64(value.ciphertext);
  const key=await keyFor(passphrase,salt);
  try {
    const plaintext=await cryptoService().subtle.decrypt({name:"AES-GCM",iv:iv as BufferSource,
      additionalData:aad(accountId,value.expiresAt) as BufferSource},key,encrypted as BufferSource);
    const note=decoder.decode(plaintext);
    if(!note || note.length>MAX_NOTE)throw new Error("INVALID_NOTE");
    return note;
  }catch{throw new Error("UNLOCK_FAILED");}
}
