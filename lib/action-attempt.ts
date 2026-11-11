/** Component-local gate: claims synchronously, before React commits disabled state.
 * Reuse the receipt key on an uncertain retry of the same payload. Never caches data globally. */
export function createActionAttempt(){
 let busy=false;
 let pending:{payload:string;key:string}|null=null;
 return {
  begin(){if(busy)return false;busy=true;return true;},
  end(){busy=false;},
  key(payload:unknown){
   const serialized=JSON.stringify(payload);
   if(pending?.payload!==serialized)pending={payload:serialized,key:crypto.randomUUID()};
   return pending!.key;
  },
  confirmed(){pending=null;}
 };
}
