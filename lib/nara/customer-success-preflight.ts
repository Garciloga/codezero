/** Explicit, bounded, read-only preflight for Nara Customer Success.
 * No RPC writers, no leases or receipts, no provider calls or external sends.
 * The preview is an observational diagnostic, never proof that cron ran.
 */
import {createAdminSupabase} from '../admin';
import {verifiedCustomerSuccessSuggestions} from '../crm-customer-success-server';
import {naraCustomerSuccessShard,mexicoDayKey} from './customer-success-autopilot-policy';

type Admin=ReturnType<typeof createAdminSupabase>;
export type NaraCsPreviewItem={
 id:string;name:string;organizationId:string;
 status:'suggestions'|'nothing_to_suggest'|'source_unavailable';
 suggestions:Array<{key:string;title:string;priority:string}>;
};
export type NaraCsPreview={
 observedAt:string;localDay:string;eligibleAccounts:number;
 shardIndex:number;shardCount:number;maxAccounts:number;
 inspected:number;sourceErrors:number;accountsWithSuggestions:number;
 suggestedDrafts:number;noCustomerAccounts:boolean;partial:boolean;
 items:NaraCsPreviewItem[];sideEffects:false;
};

export async function previewNaraCustomerSuccess(admin:Admin,now:Date):Promise<NaraCsPreview>{
 const localDay=mexicoDayKey(now);
 const {count,error:countError}=await admin.from('crm_accounts')
  .select('id',{count:'exact',head:true}).eq('stage','won').not('organization_id','is',null);
 if(countError||count===null)throw new Error('NARA_CS_PREFLIGHT_ACCOUNT_COUNT_FAILED');
 const shard=naraCustomerSuccessShard(count,now);
 const result:NaraCsPreview={
  observedAt:now.toISOString(),localDay,eligibleAccounts:count,
  shardIndex:shard.index,shardCount:shard.shardCount,
  maxAccounts:shard.maxAccounts,inspected:0,sourceErrors:0,
  accountsWithSuggestions:0,suggestedDrafts:0,
  noCustomerAccounts:count===0,partial:false,items:[],sideEffects:false,
 };
 if(count===0)return result;
 const {data,error}=await admin.from('crm_accounts')
  .select('id,name,organization_id').eq('stage','won')
  .not('organization_id','is',null).order('id',{ascending:true})
  .range(shard.offset,shard.offset+shard.maxAccounts-1);
 if(error||!data)throw new Error('NARA_CS_PREFLIGHT_SHARD_UNAVAILABLE');
 for(const account of data){
  if(!account.organization_id){result.sourceErrors++;result.partial=true;continue;}
  result.inspected++;
  try{
   const suggestions=await verifiedCustomerSuccessSuggestions(
    admin,account.id,account.organization_id
   );
   const shown=suggestions.slice(0,shard.maxDraftsPerAccount)
    .map(s=>({key:s.key,title:s.title,priority:s.priority}));
   if(shown.length){result.accountsWithSuggestions++;result.suggestedDrafts+=shown.length;}
   result.items.push({
    id:account.id,name:account.name,organizationId:account.organization_id,
    status:shown.length?'suggestions':'nothing_to_suggest',suggestions:shown,
   });
  }catch{
   result.sourceErrors++;result.partial=true;
   result.items.push({
    id:account.id,name:account.name,organizationId:account.organization_id,
    status:'source_unavailable',suggestions:[],
   });
  }
 }
 // Dry-run diagnostics do not create autonomous records, audit receipts, contacts or tasks.
 return result;
}
