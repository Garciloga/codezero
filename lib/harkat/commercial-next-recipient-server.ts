import 'server-only';
import {createAdminSupabase} from '../admin';
import {getCompleteHarkatPreview,loadPriorHarkatBatchEmails} from './communications-audience-server';
import {nextCommercialRecipient} from './commercial-next-recipient.mjs';
import {COMMERCIAL_TEMPLATE_VERSION} from './commercial-template-server';

/** Read only. The existing template RPC is the final transactional dedupe guard. */
export async function selectNextCommercialRecipient(){
 const admin=createAdminSupabase();
 const preview=await getCompleteHarkatPreview(admin,'prospects','marketing',{language:'es',country:null});
 const reserved:string[]=[];
 for(let offset=0;offset<10000;offset+=250){
  const rows=await admin.from('harkat_commercial_template_sends').select('email')
   .eq('version',COMMERCIAL_TEMPLATE_VERSION).order('email').range(offset,offset+249);
  if(rows.error)throw Error('TEMPLATE_SELECTION_UNAVAILABLE');
  reserved.push(...(rows.data??[]).map(x=>x.email));
  if((rows.data?.length??0)<250)break;
  if(offset===9750)throw Error('TEMPLATE_SELECTION_LIMIT');
 }
 // Earlier campaigns from this same template series also reserve their emails.
 const series=COMMERCIAL_TEMPLATE_VERSION.slice(0,32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 reserved.push(...await loadPriorHarkatBatchEmails(admin,series,'00000000-0000-0000-0000-000000000000'));
 const ids=[...new Set(preview.eligible.map(r=>r.account_id))];
 const accounts:Array<{id:string;stage:string}>=[];
 for(let start=0;start<ids.length;start+=200){
  const rows=await admin.from('crm_accounts').select('id,stage').in('id',ids.slice(start,start+200)).order('id').limit(201);
  if(rows.error)throw Error('TEMPLATE_SELECTION_UNAVAILABLE');
  accounts.push(...(rows.data??[]));
 }
 return {recipient:nextCommercialRecipient(preview.eligible,accounts,reserved),diagnostic:{
  accounts:preview.accountCount,contacts:preview.contactCount,missingEmails:preview.missingEmails,missingConsent:preview.missingConsent,
  blocked:preview.blocked,eligible:preview.eligible.length,allowedBeforeLanguage:preview.eligibleBeforeLanguage,
  unidentifiedCountry:preview.unidentifiedCountry,companiesWithLanguage:preview.geographies.length
 }};
}
