import {cdmxTimeToIso} from './organic-demo-coordination.ts';

export const DEMO_DURATION_MINUTES=45;
export const DEMO_BUFFER_MINUTES=15;
export const DEMO_TIMEZONE='America/Mexico_City';
export type DemoAvailability='available'|'busy'|'not_configured'|'outside_policy'|'unavailable';
export type DemoSlot={start:string;end:string;checkEnd:string};
export type AvailabilityResult={status:DemoAvailability;checkedAt:string|null;durationMinutes:number};

/** Read-only availability for Garciloga's own operations calendar, not a client's tenant.
 * Even status "available" is not a reservation or a guarantee. */
export function demoCalendarReady(env:Record<string,string|undefined>){
 if(env.GARCILOGA_DEMO_GOOGLE_FREEBUSY_ENABLED!=='1')return false;
 for(const key of ['GARCILOGA_DEMO_GCAL_CLIENT_ID','GARCILOGA_DEMO_GCAL_CLIENT_SECRET','GARCILOGA_DEMO_GCAL_REFRESH_TOKEN','GARCILOGA_DEMO_GCAL_CALENDAR_ID']){
  const v=env[key];if(!v||v.length>2048||/[\r\n\u0000-\u001f\u007f]/.test(v))return false;
 }
 return true;
}
export function demoSlot(timeLocal:string,now=Date.now()):DemoSlot|null{
 const start=cdmxTimeToIso(timeLocal,now);
 if(!start)return null;
 // Explicitly conservative office window: Mon–Fri 09:00–18:00 CDMX.
 const day=new Date(start).getUTCDay(); // CDMX UTC−06:00; use local clock to avoid host TZ
 const localDay=new Date(Date.parse(start)-6*3600_000).getUTCDay();
 if(localDay===0||localDay===6)return null;
 const parts=timeLocal.slice(11).split(':').map(Number),minute=parts[0]*60+parts[1];
 if(minute<9*60||minute+DEMO_DURATION_MINUTES+DEMO_BUFFER_MINUTES>18*60)return null;
 const ms=Date.parse(start);
 return {
  start,
  end:new Date(ms+DEMO_DURATION_MINUTES*60_000).toISOString(),
  checkEnd:new Date(ms+(DEMO_DURATION_MINUTES+DEMO_BUFFER_MINUTES)*60_000).toISOString(),
 };
}
export function evaluateFreeBusy(data:unknown,calendarId:string,slot:DemoSlot):'available'|'busy'|'unavailable'{
 if(!data||typeof data!=='object')return 'unavailable';
 const calendars=(data as {calendars?:Record<string,unknown>}).calendars;
 if(!calendars||typeof calendars!=='object')return 'unavailable';
 const record=calendars[calendarId];
 if(!record||typeof record!=='object')return 'unavailable';
 const entry=record as {busy?:unknown;errors?:unknown};
 if(!Array.isArray(entry.busy)||Array.isArray(entry.errors)&&entry.errors.length>0)return 'unavailable';
 const start=Date.parse(slot.start),end=Date.parse(slot.checkEnd);
 for(const interval of entry.busy){
  if(!interval||typeof interval!=='object')return 'unavailable';
  const b=interval as {start?:unknown;end?:unknown};
  if(typeof b.start!=='string'||typeof b.end!=='string')return 'unavailable';
  const bs=Date.parse(b.start),be=Date.parse(b.end);
  if(!Number.isFinite(bs)||!Number.isFinite(be)||be<=bs)return 'unavailable';
  if(bs<end&&be>start)return 'busy';
 }
 return 'available';
}
export const availabilityResponse=(status:DemoAvailability,now=new Date()):AvailabilityResult=>({
 status,checkedAt:status==='available'||status==='busy'?now.toISOString():null,durationMinutes:DEMO_DURATION_MINUTES,
});
