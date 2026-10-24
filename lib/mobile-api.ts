import 'server-only';
import {workspaceUser} from './workspace-server';
import {trustedWorkspaceMutation} from './workspace-sandbox';
import {consumeRateLimit} from './rate-limit';
/** Shared guard for the authenticated mobile JSON routes: origin, session, rate limit and bounded JSON. */
export const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export const reply=(body:object,status=200)=>Response.json(body,{status,headers:noStore});
type Session=NonNullable<Awaited<ReturnType<typeof workspaceUser>>>;
export async function mobileJson(req:Request,bucket:string,limit:number,maxBytes=4096):Promise<{error:Response}|{session:Session;body:Record<string,unknown>}>{
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return {error:reply({error:'INVALID_ORIGIN'},403)};
 const session=await workspaceUser();if(!session)return {error:reply({error:'UNAUTHENTICATED'},401)};
 const rate=await consumeRateLimit(bucket+':'+session.user.id,limit,600);if(!rate.allowed)return {error:reply({error:'RATE_LIMITED'},429)};
 const text=await req.text();if(text.length>maxBytes)return {error:reply({error:'TOO_LARGE'},413)};
 let body:unknown;try{body=text?JSON.parse(text):{};}catch{return {error:reply({error:'INVALID_JSON'},400)};}
 return {session,body:body as Record<string,unknown>};
}
