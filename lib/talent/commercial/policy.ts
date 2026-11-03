import {globallyDisabled, talentGloballyEnabled, type FlagEnv} from '../core/flags.ts';

export const SERVICES = ['search','assessment','intelligence','development','advisory','success','employer-brand'] as const;
export type Service = typeof SERVICES[number];
export const LOCALES = ['es','en','pt','fr'] as const;
export type Locale = typeof LOCALES[number];
export const localeOf = (value: unknown): Locale => LOCALES.includes(value as Locale) ? value as Locale : 'es';
export const CONSENT_VERSION = 'talent-commercial-preview-2026-11-03';

/** Public, synthetic marketing only: no tenant data or private Talent permissions.
 * Cannot be enabled on production, even with flags set. Private integrations retain
 * requireTalent/isTalentFeatureEnabled; integration owns a future public launch gate. */
export function commercialPreviewEnabled(env: FlagEnv): boolean {
  return talentGloballyEnabled(env) && !globallyDisabled(env).has('talent.core') &&
    env.TALENT_COMMERCIAL_PREVIEW === '1' && env.VERCEL_ENV !== 'production' &&
    (env.NODE_ENV !== 'production' || env.VERCEL_ENV === 'preview');
}

export interface Lead {
  company: string; name: string; email: string; role: string;
  intent: 'vacancy'|'quote'; service: Service; locale: Locale; marketing: boolean;
}
export function parseLead(form: FormData): Lead | null {
  const get = (key: string) => typeof form.get(key) === 'string' ? String(form.get(key)).trim() : '';
  const company=get('company'), name=get('name'), email=get('email').toLowerCase(), role=get('role');
  const service=get('service'), locale=get('locale'), intent=get('intent');
  if(company.length<2 || company.length>160 || name.length<2 || name.length>120 || role.length>80 ||
    email.length>200 || !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
    !SERVICES.includes(service as Service) || !LOCALES.includes(locale as Locale) ||
    !['vacancy','quote'].includes(intent) || (intent==='vacancy' && role.length<2) ||
    get('consent')!=='yes' || get('consentVersion')!==CONSENT_VERSION ||
    /[\u0000-\u001f\u007f]/.test(company+name+email+role)) return null;
  // Unknown fields (tenant, actor, owner, amount) never reach the CRM adapter.
  return {company,name,email,role,service:service as Service,locale:locale as Locale,
    intent:intent as Lead['intent'],marketing:get('marketing')==='yes'};
}

export function crmLeadArgs(lead:Lead, actor:string, now=new Date()) {
  return {p_actor:actor,p_name:lead.company,p_source:'web',p_contact_name:lead.name,p_contact_email:lead.email,
    p_contact_phone:null,p_seats:null,p_cents:null,p_next_at:null,
    p_next_step:JSON.stringify({i:lead.intent,s:lead.service,r:lead.role,l:lead.locale,c:CONSENT_VERSION,
      at:now.toISOString(),m:lead.marketing})};
}

export type SearchTier = {key:string;rate:number;minimumCents:number};
export const PROPOSED_SEARCH: readonly SearchTier[] = [
  {key:'Essential',rate:.12,minimumCents:1800000},
  {key:'Professional',rate:.18,minimumCents:3000000},
  {key:'Executive',rate:.25,minimumCents:6000000},
];
/** Server configuration only, never query parameters. Invalid config fails closed. */
export function previewSearchPricing(raw?:string): readonly SearchTier[] {
  if(!raw) return PROPOSED_SEARCH;
  const rows:unknown=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length!==3) throw Error('INVALID_PREVIEW_PRICING');
  return rows.map((r,i)=>{
    if(r.key!==PROPOSED_SEARCH[i].key || typeof r.rate!=='number'|| !Number.isFinite(r.rate)||r.rate<=0||r.rate>1 ||
      !Number.isSafeInteger(r.minimumCents)||r.minimumCents<0) throw Error('INVALID_PREVIEW_PRICING');
    return {key:r.key,rate:r.rate,minimumCents:r.minimumCents};
  });
}
