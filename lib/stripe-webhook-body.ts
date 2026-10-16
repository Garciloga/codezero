/**
 * Stripe signatures require exact raw bytes. Enforce an independent hard body
 * limit; Content-Length is only an early hint and can be forged or omitted.
 */
export async function readBoundedStripeWebhookBody(req:Request,maxBytes=131072):Promise<string|null>{
 const len=req.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>maxBytes))return null;
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return null;
 if(!req.body)return null;
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];
 let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>maxBytes){await reader.cancel();return null;}
   chunks.push(value);
  }
 }catch{return null;}
 finally{reader.releaseLock();}
 const all=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}
 try{return new TextDecoder('utf-8',{fatal:true}).decode(all);}
 catch{return null;}
}
