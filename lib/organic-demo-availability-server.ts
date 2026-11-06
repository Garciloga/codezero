import 'server-only';
import {demoCalendarReady,demoSlot,evaluateFreeBusy,availabilityResponse,type AvailabilityResult,DEMO_TIMEZONE} from './organic-demo-availability';

type Fetcher=typeof fetch;
const TOKEN_ENDPOINT='https://oauth2.googleapis.com/token';
const FREEBUSY_ENDPOINT='https://www.googleapis.com/calendar/v3/freeBusy';

async function responseJson(response:Response):Promise<unknown>{
 if(!response.ok)return null;
 try{return await response.json();}catch{return null;}
}
/** Never returns credentials, event details or a list of busy intervals. */
export async function checkDemoAvailability(
 local:string,now=new Date(),env:Record<string,string|undefined>=process.env,http:Fetcher=fetch,
):Promise<AvailabilityResult>{
 if(!demoCalendarReady(env))return availabilityResponse('not_configured',now);
 const slot=demoSlot(local,now.getTime());
 if(!slot)return availabilityResponse('outside_policy',now);
 const calendarId=env.GARCILOGA_DEMO_GCAL_CALENDAR_ID!;
 try{
  const token=await http(TOKEN_ENDPOINT,{
   method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'content-type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({
    client_id:env.GARCILOGA_DEMO_GCAL_CLIENT_ID!,
    client_secret:env.GARCILOGA_DEMO_GCAL_CLIENT_SECRET!,
    refresh_token:env.GARCILOGA_DEMO_GCAL_REFRESH_TOKEN!,
    grant_type:'refresh_token',
   }),
  });
  const tokenData=await responseJson(token);
  const auth=tokenData&&typeof tokenData==='object'?(tokenData as {access_token?:unknown;token_type?:unknown}):null;
  if(!auth||typeof auth.access_token!=='string'||auth.access_token.length<10||
     auth.access_token.length>4096||auth.token_type!=='Bearer')
   return availabilityResponse('unavailable',now);
  const freebusy=await http(FREEBUSY_ENDPOINT,{
   method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'authorization':'Bearer '+auth.access_token,'content-type':'application/json'},
   body:JSON.stringify({
    timeMin:slot.start,timeMax:slot.checkEnd,timeZone:DEMO_TIMEZONE,
    items:[{id:calendarId}],
   }),
  });
  const freebusyData=await responseJson(freebusy);
  const outcome=evaluateFreeBusy(freebusyData,calendarId,slot);
  return availabilityResponse(outcome,now);
 }catch{
  // An OAuth error, timeout, revocation or provider outage must never become "free".
  return availabilityResponse('unavailable',now);
 }
}
