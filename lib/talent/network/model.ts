/** TALENT-03 · Sourcing, Talent Network y alianzas: tipos y catálogos compartidos. */
export const SOURCE_KINDS=['application','referral','event','alumni','partner','authorized_list','manual_human','rediscovery','self_opt_in'] as const;
export type SourceKind=typeof SOURCE_KINDS[number];
export const SOURCE_LABELS:Record<SourceKind,string>={application:'Postulación directa',referral:'Referido',event:'Evento o feria',alumni:'Alumni',partner:'Talent Partner',authorized_list:'Lista autorizada',manual_human:'Prospección humana',rediscovery:'Talent Rediscovery',self_opt_in:'Registro voluntario verificado'};
/** Orígenes nunca aceptados: scraping, compra de bases, extracción automática de perfiles. */
export const FORBIDDEN_ORIGINS=['scraping','scraped','crawler','purchased_list','bought_database','auto_extract','harvested'] as const;
export const LEGAL_BASES=['consent','pre_contract','legitimate_interest_reviewed'] as const;
export type LegalBasis=typeof LEGAL_BASES[number];
export const PURPOSES=['contact','talent_pool','reuse_cv','reuse_assessment','share_with_partner'] as const;
export type Purpose=typeof PURPOSES[number];
export const PURPOSE_LABELS:Record<Purpose,string>={contact:'Contacto',talent_pool:'Talent Network',reuse_cv:'Reutilizar CV',reuse_assessment:'Reutilizar assessment',share_with_partner:'Compartir con partner'};
/** Atributos protegidos: nunca filtrables, ordenables ni visibles en búsqueda. */
export const PROTECTED_ATTRIBUTES=['age','birth_date','birthdate','gender','sex','ethnicity','race','nationality','religion','disability','health','pregnancy','marital_status','sexual_orientation','political_opinion','union_membership','photo','name_origin','zip_code'] as const;
export type Consent={purpose:Purpose;basis:LegalBasis;granted_at:string;expires_at:string;withdrawn_at?:string|null;evidence:string};
export type Candidate={id:string;display_name:string;email_hash:string|null;phone_hash:string|null;skills:string[];source:SourceKind;source_id:string;consents:Consent[];status:'prospect'|'invited'|'candidate'|'suppressed';partner_id?:string|null;alumni?:boolean;passive?:boolean;last_activity_at?:string|null;attributes?:Record<string,unknown>};
export type AuthorizedSource={id:string;kind:SourceKind;name:string;origin:string;legal_basis:LegalBasis;evidence:string;owner:string;approved:boolean;expires_at:string};
export type Partner={id:string;name:string;scopes:Purpose[];allowed_skills:string[];expires_at:string;active:boolean};
export const DEFAULT_CONSENT_DAYS=365;
export const MAX_CONSENT_DAYS=730;
