/**
 * Offline (módulo 27) · copia local cifrada. Funciona igual en navegador, WebView de Android (TWA) y WKWebView de iOS.
 * La clave AES-GCM es no extraíble y vive en IndexedDB del mismo origen: el archivo de localStorage por sí solo no
 * revela contenido. No protege contra código malicioso ejecutándose en el mismo origen (eso lo cubre la CSP).
 */
export type VaultState={packages:unknown[];queue:unknown[];synced_at:string|null};
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=(u:Uint8Array)=>{let s="";for(const b of u)s+=String.fromCharCode(b);return btoa(s);};
const unb64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

export async function newVaultKey(subtle:SubtleCrypto=crypto.subtle){
 return subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
/** Cifra con IV aleatorio; el identificador de organización va como dato asociado para impedir mover copias entre empresas. */
export async function sealVault(key:CryptoKey,org:string,state:VaultState,subtle:SubtleCrypto=crypto.subtle){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(org)},key,enc.encode(JSON.stringify(state)));
 return JSON.stringify({v:1,iv:b64(iv),data:b64(new Uint8Array(data))});
}
export async function openVault(key:CryptoKey,org:string,sealed:string|null,subtle:SubtleCrypto=crypto.subtle):Promise<VaultState>{
 const empty={packages:[],queue:[],synced_at:null};
 if(!sealed)return empty;
 try{const p=JSON.parse(sealed);if(p?.v!==1)return empty;
  const plain=await subtle.decrypt({name:"AES-GCM",iv:unb64(p.iv),additionalData:enc.encode(org)},key,unb64(p.data));
  const v=JSON.parse(dec.decode(plain));return v&&Array.isArray(v.packages)&&Array.isArray(v.queue)?v:empty;}
 catch{return empty;}
}
/** Clave persistente por origen en IndexedDB (CryptoKey no extraíble es clonable estructuralmente). */
export function vaultKey(dbName="garciloga-eco-vault"):Promise<CryptoKey>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(dbName,1);
  req.onupgradeneeded=()=>req.result.createObjectStore("keys");
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{const db=req.result;const get=db.transaction("keys").objectStore("keys").get("k");
   get.onerror=()=>reject(get.error);
   get.onsuccess=async()=>{if(get.result){resolve(get.result as CryptoKey);return;}
    const k=await newVaultKey();const put=db.transaction("keys","readwrite").objectStore("keys").put(k,"k");
    put.onsuccess=()=>resolve(k);put.onerror=()=>reject(put.error);};};
 });
}
