import 'server-only';
import {createAdminSupabase} from '../admin';
import {
 previewHarkatAudience,type HarkatAccount,type HarkatContract,
 type HarkatOrganization,type HarkatPreference,type HarkatAudience,type HarkatCategory,type AudienceRecord
} from './communications-audience';

import {
 chooseHarkatGeoRecipients,type HarkatGeography,type HarkatMailLanguage
} from './communications-geography';

type Admin=ReturnType<typeof createAdminSupabase>;
const PAGE=250,MAX=10000;

/** Fetch every row or fail closed: a truncated audience must never be prepared. */
async function allRows<T>(query:()=>any,label:string):Promise<T[]>{
 const rows:T[]=[];
 for(let start=0;start<=MAX;start+=PAGE){
  const result=await query().range(start,start+PAGE-1);
  if(result.error)throw Error('HARKAT_AUDIENCE_'+label+'_UNAVAILABLE');
  const batch=(result.data??[]) as T[];
  rows.push(...batch);
  if(batch.length<PAGE)return rows;
  if(start+PAGE>=MAX)throw Error('HARKAT_AUDIENCE_'+label+'_LIMIT_REACHED');
 }
 throw Error('HARKAT_AUDIENCE_LIMIT_REACHED');
}
export async function loadCompleteHarkatAudience(admin:Admin){
 const [accounts,organizations,contracts,archives,preferences]=await Promise.all([
  allRows<HarkatAccount>(()=>admin.from('crm_accounts')
   .select('id,name,stage,organization_id,crm_contacts(full_name,email)')
   .order('id'),'ACCOUNTS'),
  allRows<HarkatOrganization>(()=>admin.from('organizations')
   .select('id,active').order('id'),'ORGANIZATIONS'),
  allRows<HarkatContract>(()=>admin.from('organization_contracts')
   .select('organization_id,active,valid_until').order('organization_id').order('valid_until'),'CONTRACTS'),
  allRows<{account_id:string}>(()=>admin.from('crm_outbound_account_archives')
   .select('account_id').order('account_id'),'ARCHIVES'),
  allRows<HarkatPreference>(()=>admin.from('harkat_communication_preferences')
   .select('email,marketing_opt_in_at,marketing_consent_source,marketing_opt_out_at,blocked_at').order('email'),'PREFERENCES')
 ]);
 return {accounts,organizations,contracts,archives:archives.map(a=>a.account_id),preferences};
}
export async function loadHarkatGeographies(admin:Admin):Promise<HarkatGeography[]>{
 return allRows<HarkatGeography>(()=>admin.from('harkat_communication_account_locales')
  .select('account_id,country_code,locale,source,updated_at').order('account_id'),'GEOGRAPHIES');
}
export async function loadHarkatGeoAccounts(admin:Admin):Promise<Array<HarkatAccount>>{
 return allRows<HarkatAccount>(()=>admin.from('crm_accounts')
  .select('id,name,stage,organization_id,crm_contacts(full_name,email)').order('id'),'GEO_ACCOUNTS');
}
/** All recipients frozen in earlier campaigns of this same outreach series.
 * A new batch excludes these emails even when the previous batch is still queued.
 * Incomplete reads fail closed rather than silently reusing previously selected contacts.
 */
export async function loadPriorHarkatBatchEmails(admin:Admin,seriesId:string,currentCampaignId:string):Promise<Set<string>>{
 const campaigns=await allRows<{id:string}>(()=>admin.from('harkat_communication_campaigns')
  .select('id').eq('batch_series_id',seriesId)
  .in('status',['prepared','queued','paused','completed']).order('id'),'BATCH_SERIES');
 const ids=campaigns.map(c=>c.id).filter(id=>id!==currentCampaignId);
 const seen=new Set<string>();
 for(let i=0;i<ids.length;i+=50){
  const chunk=ids.slice(i,i+50);
  const rows=await allRows<{email:string}>(()=>admin.from('harkat_communication_recipients')
   .select('email').in('campaign_id',chunk).order('email'),'BATCH_RECIPIENTS');
  for(const row of rows)seen.add(row.email.trim().toLowerCase());
 }
 return seen;
}

export async function getRemainingHarkatBatchPreview(
 admin:Admin,audience:HarkatAudience,category:HarkatCategory,
 filter:{language:HarkatMailLanguage;country:string|null},
 seriesId:string,currentCampaignId:string
){
 const [base,prior]=await Promise.all([
  getCompleteHarkatPreview(admin,audience,category,filter),
  loadPriorHarkatBatchEmails(admin,seriesId,currentCampaignId)
 ]);
 return {...base,eligible:base.eligible.filter(x=>!prior.has(x.email.trim().toLowerCase())),
  priorBatchRecipients:prior.size};
}

export async function getCompleteHarkatPreview(
 admin:Admin,audience:HarkatAudience,category:HarkatCategory,
 filter?:{language:HarkatMailLanguage;country:string|null}
){
 const [all,geographies]=await Promise.all([loadCompleteHarkatAudience(admin),loadHarkatGeographies(admin)]);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'}).format(new Date());
 const base=previewHarkatAudience({
  accounts:all.accounts,organizations:all.organizations,contracts:all.contracts,
  archivedAccountIds:all.archives,preferences:all.preferences,audience,category,today
 });
 const known=new Set(geographies.map(g=>g.account_id));
 const unidentified=base.eligible.filter(x=>!known.has(x.account_id)).length;
 const eligible:Array<AudienceRecord&{country_code?:string;locale?:HarkatMailLanguage}>=filter?chooseHarkatGeoRecipients(
  base.eligible,geographies,filter.language,filter.country,10000
 ):base.eligible;
 return {...base,eligible,eligibleBeforeLanguage:base.eligible.length,unidentifiedCountry:unidentified,geographies};
}
