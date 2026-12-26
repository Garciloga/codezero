import 'server-only';
import {createAdminSupabase} from '../../admin';
import {candidateFromApolloAccount,candidateFromApolloContact} from './connector-records';
import {ingestSalesCandidate,IngestConflict} from './ingest-server';
import {countryFromApolloValue,defaultHarkatMailLanguage} from '../../harkat/communications-geography';

const record=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
function providerAccountCountry(resource:Resource,raw:unknown){
 const data=record(raw),org=record(data.organization);
 const candidates=resource==='accounts'?
  [data.country_code,data.country,org.country_code,org.country]:
  [org.country_code,org.country,data.organization_country_code,data.organization_country];
 for(const value of candidates){
  const country=countryFromApolloValue(value);
  if(country)return country;
 }
 return null;
}
type Resource='accounts'|'contacts';
type Page={records:unknown[];totalPages:number};
const PAGE_SIZE=25;
const URLS:Record<Resource,string>={
 accounts:'https://api.apollo.io/api/v1/accounts/search',
 contacts:'https://api.apollo.io/api/v1/contacts/search'
};
async function fetchPage(apiKey:string,resource:Resource,page:number):Promise<Page>{
 const response=await fetch(URLS[resource],{
  method:'POST',headers:{'accept':'application/json','content-type':'application/json',
   'Cache-Control':'no-cache','x-api-key':apiKey},
  body:JSON.stringify({page,per_page:PAGE_SIZE,sort_by_field:resource==='accounts'?
   'account_updated_at':'contact_updated_at',sort_ascending:false}),
  cache:'no-store',signal:AbortSignal.timeout(12000)
 });
 if(!response.ok)throw new Error(response.status===401||response.status===403?
  'APOLLO_ACCESS_DENIED':response.status===429?'APOLLO_RATE_LIMIT':'APOLLO_READ_UNAVAILABLE');
 const length=Number(response.headers.get('content-length')||0);
 if(length>3000000)throw new Error('APOLLO_RESPONSE_TOO_LARGE');
 const json:unknown=await response.json();
 if(!json||typeof json!=='object'||Array.isArray(json))throw new Error('APOLLO_INVALID_RESPONSE');
 const data=json as Record<string,unknown>;
 const records=data[resource];if(!Array.isArray(records))throw new Error('APOLLO_INVALID_RESPONSE');
 const meta=data.pagination as {total_pages?:number}|undefined;
 const totalPages=Number.isSafeInteger(meta?.total_pages)&&Number(meta?.total_pages)>=0?
  Math.min(500,Number(meta?.total_pages)):page;
 return {records,totalPages};
}
export type ApolloSyncStats={read:number;created:number;reused:number;archived:number;review:number;skipped:number};
export type ApolloSyncReceipt={status:'complete'|'partial';accounts:ApolloSyncStats;contacts:ApolloSyncStats;
 sent:false;creditsSpent:0;fetchedPages:number};
const empty=():ApolloSyncStats=>({read:0,created:0,reused:0,archived:0,review:0,skipped:0});
/** Imports ONLY saved Apollo records via 0-credit endpoints; never calls enrichment or outbound.
 * Each run scans the newest page plus one rotating page to cover older records over time.
 */
export async function syncApolloSavedRecords(actor:string,apiKey:string):Promise<ApolloSyncReceipt>{
 if(!apiKey||apiKey.length<12)throw new Error('APOLLO_NOT_CONFIGURED');
 const db=createAdminSupabase();
 const accounts=empty(),contacts=empty();
 let fetchedPages=0;
 for(const resource of ['accounts','contacts'] as const){
  const state=await db.from('crm_connector_sync_state').select('next_page')
   .eq('provider','apollo').eq('resource',resource).maybeSingle();
  if(state.error||!state.data)throw new Error('APOLLO_STATE_UNAVAILABLE');
  const cursor=Number(state.data.next_page)||1;
  // Always recheck the newest page; process one additional rotating page.
  const next=cursor===1?2:cursor;
  const newest=await fetchPage(apiKey,resource,1);fetchedPages++;
  const pages=[newest];
  if(newest.totalPages>=next){
   pages.push(await fetchPage(apiKey,resource,next));fetchedPages++;
  }
  const stats=resource==='accounts'?accounts:contacts;
  const seen=new Set<string>();
  for(const page of pages){
   for(const raw of page.records){
    stats.read++;
    const candidate=resource==='accounts'?candidateFromApolloAccount(raw):candidateFromApolloContact(raw);
    if(!candidate||seen.has(candidate.external_ref)){stats.skipped++;continue;}
    seen.add(candidate.external_ref);
    try{
     const receipt=await ingestSalesCandidate(actor,candidate);
     if(receipt.archived)stats.archived++;
     else if(receipt.created)stats.created++;
     else stats.reused++;
     // Only explicit country metadata from saved Apollo account/organization
     // records is accepted. Never use email TLD, phone prefix or a person's IP.
     const country=!receipt.archived?providerAccountCountry(resource,raw):null;
     if(country){
      const saved=await db.rpc('harkat_set_account_communication_geo',{
       p_actor:actor,p_account:receipt.account_id,p_country:country,
       p_locale:defaultHarkatMailLanguage(country),p_source:'apollo'
      });
      if(saved.error)throw new Error('APOLLO_HARKAT_GEOGRAPHY_UNAVAILABLE');
     }
    }catch(error){
     if(error instanceof IngestConflict && error.code==='IDENTITY_REVIEW_REQUIRED'){
      stats.review++;continue;
     }
     throw error;
    }
   }
  }
  const newCursor=newest.totalPages<=next?1:Math.min(500,next+1);
  const updated=await db.from('crm_connector_sync_state').update({
   next_page:newCursor,last_completed_at:new Date().toISOString(),last_fetched:stats.read,
   last_created:stats.created,last_reused:stats.reused,last_archived:stats.archived,
   last_review:stats.review
  }).eq('provider','apollo').eq('resource',resource).select('provider').maybeSingle();
  if(updated.error||!updated.data)throw new Error('APOLLO_STATE_SAVE_FAILED');
 }
 return {status:'complete',accounts,contacts,sent:false,creditsSpent:0,fetchedPages};
}
