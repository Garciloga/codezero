import {consumeRateLimit} from '../../../../lib/rate-limit';
import {getServerUser} from '../../../../lib/supabase-server';
import {ownDirectory,registerDirectory,revokeDirectory} from '../../../../lib/talent/directory/server';
import {validProgram} from '../../../../lib/talent/directory/model';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const code=(e:unknown)=>e instanceof Error?e.message:'TALENT_UNAVAILABLE';
async function allowed(){
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)return null;
 const rate=await consumeRateLimit('talent-directory-self:'+user.id,40,3600);
 return rate.allowed?user.id:null;
}
export async function GET(){
 if(!await allowed())return reply({code:'TALENT_FORBIDDEN'},403);
 try{return reply(await ownDirectory());}
 catch(e){return reply({code:code(e)},code(e)==='TALENT_FORBIDDEN'?403:503);}
}
export async function POST(req:Request){
 const origin=new URL(req.url).origin;
 if(req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')
  return reply({code:'TALENT_FORBIDDEN'},403);
 if(!await allowed())return reply({code:'TALENT_FORBIDDEN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'TALENT_INVALID_INPUT'},415);
 const raw=await req.text();
 if(raw.length>4000)return reply({code:'TALENT_INVALID_INPUT'},413);
 let input:Record<string,unknown>;
 try{input=JSON.parse(raw);if(!input||typeof input!=='object'||Array.isArray(input))throw Error();}
 catch{return reply({code:'TALENT_INVALID_INPUT'},400);}
 try{
  if(input.action==='join'){
   const {action:_,...payload}=input;
   return reply(await registerDirectory(payload));
  }
  if(input.action==='revoke'&&validProgram(input.program_key)&&Object.keys(input).length===2)
   return reply(await revokeDirectory(input.program_key));
  return reply({code:'TALENT_INVALID_INPUT'},400);
 }catch(e){
  const err=code(e);
  return reply({code:err},err==='TALENT_INVALID_INPUT'?400:err==='TALENT_SUPPRESSED'||err==='TALENT_FORBIDDEN'?403:err==='TALENT_NOT_FOUND'?404:503);
 }
}
