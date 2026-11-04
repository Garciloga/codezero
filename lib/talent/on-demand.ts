/** Validación compartida del intake. No aceptar perfiles personales ni generar cargos. */
export const OD_MODES = ['headhunting','talent_on_demand'] as const;
export type OnDemandMode = (typeof OD_MODES)[number];
export const OD_BRIEF_FIELDS = [
 ['department','Área o departamento'],
 ['seniority','Nivel jerárquico'],
 ['reason','Motivo de la contratación'],
 ['employmentType','Tipo de contrato'],
 ['workMode','Modalidad (presencial, híbrida o remota)'],
 ['location','Ubicación / huso horario'],
 ['schedule','Jornada y disponibilidad'],
 ['benefits','Prestaciones, bonos y comisiones'],
 ['travel','Viajes y reubicación'],
 ['responsibilities','Responsabilidades y entregables'],
 ['requirements','Requisitos indispensables'],
 ['competencies','Competencias técnicas y humanas'],
 ['tools','Herramientas y tecnologías'],
 ['languages','Idiomas y niveles'],
 ['certifications','Estudios y certificaciones'],
 ['reportsTo','Reporta a / personas a cargo'],
 ['culture','Cultura y estilo de liderazgo'],
 ['first30','Objetivos de los primeros 30 días'],
 ['first60','Objetivos de los primeros 60 días'],
 ['first90','Objetivos de los primeros 90 días'],
 ['interviews','Etapas y participantes en entrevistas'],
 ['timing','Fecha de incorporación y urgencia'],
 ['previousSearch','Historial de búsqueda del puesto'],
 ['excluded','Criterios objetivos indispensables'],
 ['targetCompanies','Sectores objetivo y conflictos de interés'],
 ['confidentialityNotes','Instrucciones de confidencialidad']
] as const;
export type OnDemandBrief = Record<(typeof OD_BRIEF_FIELDS)[number][0],string>;
const BRIEF_KEYS=new Set<string>(OD_BRIEF_FIELDS.map(x=>x[0]));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isOdUuid=(s:unknown):s is string=>typeof s==='string'&&uuid.test(s);
const plain=(v:unknown,max:number):string|null=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
export function cleanOdAccount(raw:unknown,confirmedEmail:string){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;
 if(Object.keys(r).some(k=>!['companyName','legalName','taxId','industry','companySize','website','contactName','contactRole','contactPhone'].includes(k)))return null;
 const company=plain(r.companyName,160),contact=plain(r.contactName,120),role=plain(r.contactRole,100);
 if(!company||company.length<2||!contact||contact.length<2||!role||role.length<2)return null;
 const optional=['legalName','taxId','industry','companySize','website','contactPhone'] as const;
 const limits={legalName:160,taxId:32,industry:120,companySize:50,website:250,contactPhone:40};
 const values:Record<string,string>={};
 for(const key of optional){
  const item=plain(r[key]??'',limits[key]);if(item===null)return null;values[key]=item;
 }
 if(values.website){
  try{const link=new URL(values.website);if(!['https:','http:'].includes(link.protocol))return null;}
  catch{return null;}
 }
 return {
  company_name:company,legal_name:values.legalName,tax_id:values.taxId,
  industry:values.industry,company_size:values.companySize,website:values.website,
  contact_name:contact,contact_role:role,contact_email:confirmedEmail,
  contact_phone:values.contactPhone
 };
}
export function cleanOdRequest(raw:unknown,positions:readonly {key:string;title:string}[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;
 const keys=['requestKey','modality','positionKey','openings','confidentiality','salaryMin','salaryMax','currency','brief'];
 if(Object.keys(r).some(k=>!keys.includes(k)))return null;
 if(!isOdUuid(r.requestKey)||!OD_MODES.includes(r.modality as OnDemandMode))return null;
 const role=positions.find(p=>p.key===r.positionKey);
 if(!role||typeof r.openings!=='number'||!Number.isInteger(r.openings)||r.openings<1||r.openings>2)return null;
 if(!['public','confidential','strict'].includes(String(r.confidentiality)))return null;
 if(!['MXN','USD'].includes(String(r.currency)))return null;
 if(typeof r.salaryMin!=='number'||typeof r.salaryMax!=='number'||!Number.isSafeInteger(r.salaryMin)||!Number.isSafeInteger(r.salaryMax))return null;
 const min=Number(r.salaryMin),max=Number(r.salaryMax);
 if(min<=0||max<min||max>1_000_000_000)return null;
 if(!r.brief||typeof r.brief!=='object'||Array.isArray(r.brief))return null;
 const source=r.brief as Record<string,unknown>;
 if(Object.keys(source).some(key=>!BRIEF_KEYS.has(key)))return null;
 const brief={} as OnDemandBrief;
 for(const [key] of OD_BRIEF_FIELDS){
  const value=plain(source[key]??'',1500);if(value===null)return null;
  brief[key]=value;
 }
 for(const key of ['requirements','responsibilities','competencies','interviews'] as const){
  if(brief[key].length<5)return null;
 }
 return {
  request_key:r.requestKey,modality:r.modality as OnDemandMode,
  position_key:role.key,position_title:role.title,openings:Number(r.openings),
  confidentiality:r.confidentiality as 'public'|'confidential'|'strict',
  salary_min:min,salary_max:max,salary_currency:r.currency as 'MXN'|'USD',brief
 };
}
