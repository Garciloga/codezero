/** Harkat communications: audience classification and safe contact preview.
 * Pure code: never sends email, mutates CRM records, or assumes consent.
 */
import {CRM_STAGES,type CrmStage} from '../crm.ts';

export const HARKAT_AUDIENCES=['clients','prospects','lost','churn'] as const;
export type HarkatAudience=typeof HARKAT_AUDIENCES[number];
export const HARKAT_AUDIENCE_LABELS:Record<HarkatAudience,string>={
 clients:'Clientes activos',prospects:'Prospectos y oportunidades',
 lost:'Prospectos perdidos',churn:'Clientes churn / cancelados'
};
export const HARKAT_CATEGORIES=['marketing','product_update','service_notice','critical_incident'] as const;
export type HarkatCategory=typeof HARKAT_CATEGORIES[number];
export const HARKAT_CATEGORY_LABELS:Record<HarkatCategory,string>={
 marketing:'Comercial / prospección',product_update:'Novedades de Garciloga',
 service_notice:'Aviso de servicio',critical_incident:'Aviso urgente / incidente'
};
export const isHarkatAudience=(v:unknown):v is HarkatAudience=>
 typeof v==='string'&&(HARKAT_AUDIENCES as readonly string[]).includes(v);
export const isHarkatCategory=(v:unknown):v is HarkatCategory=>
 typeof v==='string'&&(HARKAT_CATEGORIES as readonly string[]).includes(v);
export const isOperational=(category:HarkatCategory)=>
 category==='service_notice'||category==='critical_incident';
export const validAudienceCategory=(audience:HarkatAudience,category:HarkatCategory)=>
 !isOperational(category)||audience==='clients';

export type HarkatContact={full_name:string|null;email:string|null};
export type HarkatAccount={
 id:string;name:string;stage:CrmStage;organization_id:string|null;
 crm_contacts:HarkatContact[]|null
};
export type HarkatOrganization={id:string;active:boolean};
export type HarkatContract={organization_id:string;active:boolean;valid_until:string};
export type HarkatPreference={
 email:string;marketing_opt_in_at:string|null;marketing_consent_source:string|null;marketing_opt_out_at:string|null;blocked_at:string|null
};
export type AudienceRecord={account_id:string;account_name:string;contact_name:string|null;email:string};
export type AudiencePreview={
 audience:HarkatAudience;category:HarkatCategory;accountCount:number;contactCount:number;
 eligible:AudienceRecord[];missingConsent:number;blocked:number;invalidEmails:number;
 duplicates:number;missingEmails:number;archivedAccounts:number;unverifiedCustomers:number
};

const validEmail=(s:string)=>s.length<=254&&/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(s);
export function classifyHarkatAccount(
 account:HarkatAccount,organizations:Map<string,HarkatOrganization>,
 contracts:Map<string,HarkatContract[]>,today:string
):HarkatAudience|'unverified'{
 if(account.stage==='lost')return 'lost';
 if(!(CRM_STAGES as readonly string[]).includes(account.stage))return 'unverified';
 if(account.stage!=='won')return 'prospects';
 if(!account.organization_id)return 'unverified';
 const org=organizations.get(account.organization_id);
 if(!org)return 'unverified';
 const agreements=contracts.get(account.organization_id)??[];
 // A closed CRM deal is not proof of churn. Only explicit deactivation
 // marks a former customer; an expired contract with an active organization
 // needs reconciliation with billing before it can be targeted for win-back.
 if(!org.active)return 'churn';
 if(agreements.length>0&&!agreements.some(x=>x.active&&x.valid_until.slice(0,10)>=today))
  return 'unverified';
 return 'clients';
}

/** Email is deduplicated globally, not only per CRM account.
 * Marketing requires documented opt-in; an unknown preference is NOT permission.
 * Contractual/incident messages use an independent classification and still honor global blocks.
 */
export function previewHarkatAudience(input:{
 accounts:HarkatAccount[];organizations:HarkatOrganization[];
 contracts:HarkatContract[];archivedAccountIds:string[];preferences:HarkatPreference[];
 audience:HarkatAudience;category:HarkatCategory;today:string;
}):AudiencePreview{
 const {accounts,audience,category,today}=input;
 if(!validAudienceCategory(audience,category))throw Error('AUDIENCE_CATEGORY_NOT_ALLOWED');
 const orgs=new Map(input.organizations.map(o=>[o.id,o]));
 const contracts=new Map<string,HarkatContract[]>();
 for(const c of input.contracts)contracts.set(c.organization_id,[...(contracts.get(c.organization_id)??[]),c]);
 const archives=new Set(input.archivedAccountIds);
 const prefs=new Map(input.preferences.map(p=>[p.email.trim().toLowerCase(),p]));
 const seen=new Set<string>();const eligible:AudienceRecord[]=[];
 let accountCount=0,contactCount=0,missingConsent=0,blocked=0,invalidEmails=0,duplicates=0,missingEmails=0,archivedAccounts=0,unverifiedCustomers=0;
 for(const account of accounts){
  const group=classifyHarkatAccount(account,orgs,contracts,today);
  if(group==='unverified'&&account.stage==='won')unverifiedCustomers++;
  if(group!==audience)continue;
  if(archives.has(account.id)){archivedAccounts++;continue;}
  accountCount++;
  const contacts=account.crm_contacts??[];
  if(!contacts.length)missingEmails++;
  for(const contact of contacts){
   const email=(contact.email??'').trim().toLowerCase();
   if(!email){missingEmails++;continue;}
   if(!validEmail(email)){invalidEmails++;continue;}
   if(seen.has(email)){duplicates++;continue;}
   seen.add(email);contactCount++;
   const preference=prefs.get(email);
   if(preference?.blocked_at){blocked++;continue;}
   if(!isOperational(category)&&(!preference?.marketing_opt_in_at||!preference.marketing_consent_source||preference.marketing_opt_out_at)){
    missingConsent++;continue;
   }
   eligible.push({account_id:account.id,account_name:account.name,contact_name:contact.full_name,email});
  }
 }
 return {audience,category,accountCount,contactCount,eligible,missingConsent,blocked,invalidEmails,duplicates,missingEmails,archivedAccounts,unverifiedCustomers};
}
