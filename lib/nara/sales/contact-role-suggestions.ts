/** Nara Sales: non-authoritative grouping of publicly listed B2B contact channels.
 * Only helps the owner triage Harkat leads. Never grants consent or sends mail. */
export type SuggestedContactRole =
  | 'leadership' | 'people_training' | 'operations' | 'recruitment' | 'other_department' | 'unclassified';

export type EvidenceLevel = 'published_department' | 'email_alias' | 'none';

export type ContactRoleSuggestion = Readonly<{
  role: SuggestedContactRole;
  evidence: EvidenceLevel;
  namedPerson: boolean;
  outreachAuthorized: false;
}>;

export const CONTACT_ROLE_LABELS: Record<SuggestedContactRole,string> = {
  leadership:'Dirección potencial',
  people_training:'RH y formación',
  operations:'Operaciones',
  recruitment:'Reclutamiento / verificar uso',
  other_department:'Otro departamento',
  unclassified:'Canal sin clasificar'
};

const fold = (s:string) => s.normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

export function suggestContactRole(input: Readonly<{
 fullName?: string|null; email?: string|null; department?: string|null;
}>): ContactRoleSuggestion {
 const dept=fold(input.department??'');
 const usableDept = !!dept && !['general','canal empresarial','contacto general','informacion general','otro']
   .includes(dept);
 const alias=fold((input.email??'').split('@')[0]??'').replace(/[._-]+/g,' ');
 const text=usableDept?dept:alias;
 const evidence:EvidenceLevel=usableDept?'published_department':alias?'email_alias':'none';
 let role:SuggestedContactRole='unclassified';
 if(/\b(reclutamiento|vacantes|postulaciones|bolsa de trabajo|empleo|curriculum)\b/.test(text)){
   role='recruitment';
 }else if(usableDept && !/asistente|auxiliar/.test(text) &&
   /\b(direccion general|director general|directora general|gerencia general|gerente general|subdireccion|direccion rh|direccion de rh|direccion de recursos humanos|ceo|presidencia)\b/.test(text)){
   role='leadership';
 }else if(/\b(recursos humanos|capital humano|gestion humana|capacitacion|formacion|talento|rrhh|rh)\b/.test(text)){
   role='people_training';
 }else if(/\b(operaciones|operacion|logistica|trafico|coordinacion de flotilla|flotilla|monitoreo|transporte|produccion|almacen|distribucion)\b/.test(text)){
   role='operations';
 }else if(/\b(ventas|sales|comercial|contacto|info|informacion|finanzas|contabilidad|administracion|compras|customer service|servicio|atencion|clientes|calidad|sistemas|gerencia)\b/.test(text)){
   role='other_department';
 }
 return {role,evidence,namedPerson:!!input.fullName?.trim(),outreachAuthorized:false};
}

export function priorityForReview(suggestions: readonly ContactRoleSuggestion[]): 'high'|'medium'|'low' {
 if (suggestions.some(x=>x.namedPerson && (x.role==='leadership'||x.role==='people_training'||x.role==='operations'))) return 'high';
 if (suggestions.some(x=>x.role==='leadership'||x.role==='people_training'||x.role==='operations')) return 'medium';
 return 'low';
}
