import {TalentError} from '../core/index.ts';
import {parseCommand,type Command} from './commands.ts';
import {uuid} from './domain.ts';
export interface HttpDependencies {
 enabled():boolean;
 authorize(org:string,write:boolean):Promise<{userId:string}>;
 read(org:string,client:string|null):Promise<unknown>;
 execute(org:string,command:Command):Promise<unknown>;
 consume(actor:string):Promise<boolean>;
}
const statuses:Record<string,number>={TALENT_DISABLED:404,TALENT_FORBIDDEN:403,TALENT_NOT_FOUND:404,
 TALENT_INVALID_INPUT:400,TALENT_VERSION_CONFLICT:409,TALENT_IDEMPOTENCY_CONFLICT:409,TALENT_INVALID_TRANSITION:409};
export async function operationsHttp(req:Request,org:string,deps:HttpDependencies):Promise<Response>{
 const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 try{
  if(!deps.enabled())throw new TalentError('TALENT_DISABLED');
  uuid(org);
  if(!['GET','POST'].includes(req.method))return reply(405,{code:'METHOD_NOT_ALLOWED'});
  const url=new URL(req.url);
  // Exact request origin; never authorize writes from forwarded host headers.
  if(req.method==='POST'&&(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site'))return reply(403,{code:'TALENT_FORBIDDEN'});
  const actor=await deps.authorize(org,req.method==='POST');
  if(!await deps.consume(actor.userId))return reply(429,{code:'RATE_LIMITED'});
  if(req.method==='GET'){
   const client=url.searchParams.get('client');if(client)uuid(client);
   return reply(200,await deps.read(org,client));
  }
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply(415,{code:'TALENT_INVALID_INPUT'});
  const reader=req.body?.getReader();if(!reader)return reply(400,{code:'TALENT_INVALID_INPUT'});
  const chunks:Uint8Array[]=[];let bytes=0;
  while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.length;if(bytes>96_000){await reader.cancel();return reply(413,{code:'TALENT_INVALID_INPUT'});}chunks.push(r.value);}
  const body=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
  let raw:unknown;try{raw=JSON.parse(new TextDecoder().decode(body));}catch{return reply(400,{code:'TALENT_INVALID_INPUT'});}
  const command=parseCommand(raw);
  return reply(200,await deps.execute(org,command));
 }catch(e){const code=e instanceof TalentError?e.code:'UNAVAILABLE';return reply(statuses[code]??503,{code});}
}
