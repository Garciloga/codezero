import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {syncApolloSavedRecords} from '../../../../lib/nara/sales/apollo-sync-server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
function authorized(req:Request):boolean{
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<16)return false;
 const expected=Buffer.from('Bearer '+secret),given=Buffer.from(req.headers.get('authorization')||'');
 return expected.length===given.length&&timingSafeEqual(expected,given);
}
export async function GET(req:Request){
 if(process.env.GARCILOGA_APOLLO_SYNC_ENABLED!=='1')return reply({enabled:false},200);
 if(!authorized(req))return reply({error:'FORBIDDEN'},403);
 const key=process.env.GARCILOGA_APOLLO_API_KEY;
 if(!key)return reply({error:'APOLLO_NOT_CONFIGURED'},503);
 const admin=createAdminSupabase();
 const result=await admin.from('profiles').select('id').eq('role','owner').eq('status','active').limit(2);
 if(result.error||result.data?.length!==1)return reply({error:'OWNER_NOT_UNIQUE'},503);
 try{
  return reply(await syncApolloSavedRecords(result.data[0].id,key));
 }catch(e){
  // Never log API credentials or contact details.
  const code=e instanceof Error&&e.message.startsWith('APOLLO_')?e.message:'SYNC_UNAVAILABLE';
  return reply({error:code},503);
 }
}
