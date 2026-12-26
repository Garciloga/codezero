import {validEncryptedNote,validMobileAccountId,type EncryptedMobileNote} from "./mobile-offline-crypto";

const DB="garciloga-private-notes-v1";
const STORE="encrypted_notes";
function database():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==="undefined"){reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));return;}
    const request=indexedDB.open(DB,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"accountId"});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));
    request.onblocked=()=>reject(new Error("OFFLINE_STORAGE_BUSY"));
  });
}
async function transact<T>(mode:IDBTransactionMode,handler:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await database();
  try{
    return await new Promise<T>((resolve,reject)=>{
      let settled=false,output:T;
      const tx=db.transaction(STORE,mode);
      tx.onerror=()=>{if(!settled){settled=true;reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));}};
      tx.onabort=()=>{if(!settled){settled=true;reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));}};
      tx.oncomplete=()=>{if(!settled){settled=true;resolve(output);}};
      try{
        const request=handler(tx.objectStore(STORE));
        request.onsuccess=()=>{output=request.result;};
        request.onerror=()=>{tx.abort();};
      }catch(e){tx.abort();if(!settled){settled=true;reject(e);}}
    });
  }finally{db.close();}
}
export async function saveEncryptedMobileNote(value:EncryptedMobileNote):Promise<void>{
  if(!validEncryptedNote(value))throw new Error("INVALID_VAULT");
  await transact("readwrite",store=>store.put(value));
}
export async function deleteEncryptedMobileNote(accountId:string):Promise<void>{
  if(!validMobileAccountId(accountId))throw new Error("INVALID_ACCOUNT");
  await transact("readwrite",store=>store.delete(accountId));
}
export async function readEncryptedMobileNote(accountId:string,now=Date.now()):Promise<EncryptedMobileNote|null>{
  if(!validMobileAccountId(accountId))throw new Error("INVALID_ACCOUNT");
  const record=await transact<unknown>("readonly",store=>store.get(accountId));
  if(record===undefined)return null;
  if(!validEncryptedNote(record) || record.accountId!==accountId || now>=record.expiresAt || now<record.createdAt){
    await deleteEncryptedMobileNote(accountId);
    return null;
  }
  return record;
}
