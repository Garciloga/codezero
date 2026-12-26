/** Bounded daily Nara Customer Success shard selection.
 * Cursor rotates over linked, WON accounts and intentionally limits
 * database work to avoid both unbounded fan-out and runaway costs.
 */
export const NARA_CS_DAILY_ACCOUNTS=6;
export const NARA_CS_DRAFTS_PER_ACCOUNT=2;
export function mexicoDayKey(at:Date):string{
 if(!Number.isFinite(at.getTime()))throw new Error('INVALID_DATE');
 const parts=new Intl.DateTimeFormat('en-US',{
  timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',
 }).formatToParts(at);
 const value=(part:string)=>parts.find(p=>p.type===part)?.value??'';
 const key=value('year')+'-'+value('month')+'-'+value('day');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))throw new Error('INVALID_LOCAL_DAY');
 return key;
}
export function naraCustomerSuccessShard(total:number,at:Date){
 if(!Number.isSafeInteger(total)||total<0)throw new Error('INVALID_ACCOUNT_COUNT');
 const shardCount=Math.max(1,Math.ceil(total/NARA_CS_DAILY_ACCOUNTS));
 const day=Math.floor(Date.parse(mexicoDayKey(at)+'T00:00:00.000Z')/86400000);
 const index=day%shardCount;
 return {
  index,shardCount,offset:index*NARA_CS_DAILY_ACCOUNTS,
  maxAccounts:NARA_CS_DAILY_ACCOUNTS,maxDraftsPerAccount:NARA_CS_DRAFTS_PER_ACCOUNT,
 };
}
