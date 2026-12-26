import type {Actor} from './attempt-service.ts';
import type {AttemptListPage} from './attempt-list.ts';
/** Fill a canonical page after filtering entitlements. A downgrade must neither
 * leak chapter metadata nor make the remaining chapter's history unreadable. */
export async function entitledAttemptPage(list:(actor:Actor,before:string|null)=>Promise<AttemptListPage>,actor:Actor,before:string|null,allowed:(id:string,version:number)=>boolean):Promise<AttemptListPage>{
 const attempts:AttemptListPage['attempts']=[];
 for(let page=0;page<100;page++){
  const batch=await list(actor,before);
  for(const item of batch.attempts){
   if(!allowed(item.scenarioId,item.scenarioVersion))continue;
   attempts.push(item);
   if(attempts.length===10)return {attempts,nextCursor:item.createdAt+'~'+item.id};
  }
  if(batch.nextCursor===null)return {attempts,nextCursor:null};
  if(batch.nextCursor===before)throw Error('INVALID_ATTEMPT_CURSOR');
  before=batch.nextCursor;
 }
 throw Error('CAMPAIGN_HISTORY_TOO_LARGE');
}
