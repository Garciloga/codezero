/** Customer data contract: operational identities stay distinct from sales contacts. */
export const CLIENT_DATA_CONTRACT = [
 {table:'organizations',key:'id',purpose:'Identidad de la compañía; no es una cuenta de acceso'},
 {table:'organization_memberships',key:'organization_id + user_id',purpose:'Vínculo, rol y estado de cada integrante'},
 {table:'profiles',key:'id → auth.users.id',purpose:'Cuenta personal; no se copia al trasladar a otra compañía'},
 {table:'organization_teams',key:'id → organization_id',purpose:'Equipos dentro de una sola compañía'},
 {table:'organization_contracts',key:'organization_id',purpose:'Plan, vigencia y cupo confirmados'},
 {table:'crm_accounts',key:'id → organization_id opcional',purpose:'Prospecto y oportunidad; ganar no cobra ni crea usuarios'},
 {table:'crm_contacts',key:'account_id',purpose:'Contacto comercial; nunca concede acceso a la plataforma'},
 {table:'crm_activities',key:'account_id + actor_id',purpose:'Historial comercial y cambios de etapa'},
 {table:'retention_alerts',key:'organization_id / crm_account_id',purpose:'Señales operativas sin causa personal sensible'},
 {table:'client_data_requests',key:'organization_id + requested_by',purpose:'Derechos de datos, revisión y evidencia de resolución'},
 {table:'company_continuity_processes',key:'organization_id + id',purpose:'Procedimientos, respaldo y competencias del equipo'},
 {table:'client_core_audit',key:'organization_id + actor_id',purpose:'Bitácora de consulta, exportación y cambios'},
] as const;
export const DATA_REQUEST_KINDS={export:'Exportación',rectification:'Rectificación',restriction:'Restricción',erasure:'Eliminación / retención',transfer:'Cambio de compañía'} as const;
export const DATA_REQUEST_STATES={requested:'Solicitada',in_review:'En revisión',fulfilled:'Atendida',rejected:'Rechazada'} as const;
export const CONTINUITY_AREAS={onboarding:'Onboarding',support:'Soporte',operations:'Operación'} as const;
export function clientPage(value:unknown){const n=Number(value);return Number.isSafeInteger(n)&&n>0?Math.min(n,100000):1;}
export function clientHealth(input:{active:boolean;contract_active:boolean|null;valid_until:string|null;seats:number|null;used:number;alerts:number},now=Date.now()){
 if(!input.active)return 'Suspendida';
 if(!input.contract_active||!input.valid_until||Date.parse(input.valid_until)<=now)return 'Revisar contrato';
 if(input.used>(input.seats??0))return 'Revisar cupo';
 return input.alerts?'Requiere seguimiento':'Sin alertas';
}
export function parseContinuity(form:FormData){
 const text=(key:string)=>String(form.get(key)??'').trim();
 const title=text('title'),procedure=text('procedure'),competencies=text('competencies'),area=text('area');
 const decisions=text('decisions').split('\n').map(s=>s.trim()).filter(Boolean);
 const rubric=text('rubric'),owner=text('owner_id'),backup=text('backup_id');
 if(title.length<3||title.length>160||procedure.length<20||procedure.length>8000||!competencies||competencies.length>1000||!Object.hasOwn(CONTINUITY_AREAS,area)||decisions.length<1||decisions.length>12||decisions.some(s=>s.length>1000)||rubric.length<10||rubric.length>2000||owner===backup)return null;
 return {title,procedure,competencies,area,decisions,rubric,owner,backup};
}
