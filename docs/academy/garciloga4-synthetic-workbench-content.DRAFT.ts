/**
 * UNPUBLISHED SPANISH-ONLY ACADEMIC DRAFT.
 * Do not register this fixture as a public curriculum or translate/publish
 * it until each locale has been reviewed and confirmed.
 * This draft is imported only by the owner-only feature-OFF preview and
 * pure unit tests. The library facade contains no authored lesson strings.
 */
/**
 * Synthetic learning cases for P01–P03, P06–P07, P09, P11 and R01/R08.
 * Pure deterministic draft fixture. NO customers, Auth, persistence, payments,
 * evaluation of real employment, external URLs, grading or API endpoints.
 *
 * For real persisted records use explicit owner + org grants enforced by Auth/RLS;
 * this module is deliberately never a source of authority for permissions.
 */
export const FARO_DEMO="faro_training_company_v1" as const;
export type SyntheticScenarioId=
 |"engineering_escalation"|"risky_implementation"|"business_integration"
 |"product_gap"|"adoption_change"|"renewal_roi"|"multi_country_support";
type Scenario={
 id:SyntheticScenarioId;module:string;roles:readonly string[];
 title:string;situation:string;artifacts:readonly string[];
 decisionOptions:readonly [string,string,string];
 coreEvidence:readonly string[];criticalFailure:string;
};
export const SYNTHETIC_COURSE_CASES:readonly Scenario[]=[
 {id:"engineering_escalation",module:"support",roles:["support","engineering"],title:"Escalación reproducible",
 situation:"La exportación falla con 401 solo para usuarios de dos perfiles, no para toda Faro.",
 artifacts:["ticket con pasos mínimos","resultado esperado y observado","actualización segura al cliente"],
 decisionOptions:["Escalar con caso mínimo, alcance, logs sintéticos sin secretos y urgencia documentada","Decir que todo está caído sin verificar","Solicitar credenciales personales del cliente"],
 coreEvidence:["impacto acotado","pasos de reproducción","responsable y siguiente revisión"],
 criticalFailure:"solicitar contraseñas o revelar tokens"},
 {id:"risky_implementation",module:"onboarding",roles:["onboarding","security"],title:"Salida controlada",
 situation:"Faro quiere activar permisos en dos sucursales antes de comprobar acceso por rol.",
 artifacts:["matriz de permisos","plan de pruebas negativas","plan de reversa"],
 decisionOptions:["Probar dos roles en sandbox y hacer go/no-go con rollback","Activar todo en producción sin pruebas","Conceder owner a todas las cuentas"],
 coreEvidence:["scope por organización","prueba deny-by-default","rollback verificable"],
 criticalFailure:"publicar privilegios de owner por conveniencia"},
 {id:"business_integration",module:"onboarding",roles:["onboarding","support"],title:"Integración sin escribir código",
 situation:"Tres filas de una exportación CSV no aparecen en el destino y el cliente supone fallo de API.",
 artifacts:["mapeo de campos","tabla de conciliación","procedimiento de diagnóstico"],
 decisionOptions:["Revisar mapeo y claves duplicadas con datos ficticios","Prometer sincronización sin inspección","Cambiar registros de producción para probar"],
 coreEvidence:["fuente y destino","identificador idempotente","reporte de diferencias"],
 criticalFailure:"escribir o compartir datos reales sin autorización"},
 {id:"product_gap",module:"customer_success",roles:["customer_success","product"],title:"Brecha entre expectativa y producto",
 situation:"El cliente pide una exportación automática que aún no existe; la venta no documentó su alcance.",
 artifacts:["mapa de hechos y expectativas","alternativas con límites","señal verificable para producto"],
 decisionOptions:["Reconocer el límite y acordar alternativa temporal con fechas de revisión","Prometer la función como si existiera","Culpar al cliente sin registrar el hallazgo"],
 coreEvidence:["promesa no confirmada","responsable del gap","criterio de no compromiso"],
 criticalFailure:"presentar función inexistente como disponible"},
 {id:"adoption_change",module:"customer_success",roles:["customer_success","manager"],title:"Adopción que demuestra valor",
 situation:"Faro registró más sesiones, pero siguen los duplicados en su reporte operativo.",
 artifacts:["línea base comparable","plan por audiencia","prueba de primer valor"],
 decisionOptions:["Medir tareas completadas sin duplicados y formar administradores","Contar inicios de sesión como ROI","Obligar a empleados a compartir información privada"],
 coreEvidence:["cohortes equivalentes","tarea y resultado","retroalimentación del usuario"],
 criticalFailure:"tratar uso de plataforma como productividad laboral demostrada"},
 {id:"renewal_roi",module:"account_management",roles:["account_manager","finance"],title:"Renovación basada en ROI",
 situation:"El presupuesto es limitado y el cliente solicita 30 % de descuento sin exponer el margen mínimo.",
 artifacts:["escenarios de precio y valor","matriz de concesiones autorizadas","resumen de revisión ejecutiva"],
 decisionOptions:["Calcular escenarios sintéticos, comunicar costos y pedir autorización de descuento","Conceder 30 % sin autoridad","Inventar un ROI sin línea base"],
 coreEvidence:["ingreso y costo ficticios","autorización explícita","supuestos y sensibilidad"],
 criticalFailure:"prometer descuento o SLA contractual sin autorización"},
 {id:"multi_country_support",module:"customer_success",roles:["customer_success","support","compliance"],title:"Clientes en dos países",
 situation:"Una cuenta ficticia opera en Ciudad de México y Lisboa; los horarios no coinciden.",
 artifacts:["plan de handoff por zona horaria","responsables por país","lista de temas a revisar por área legal"],
 decisionOptions:["Documentar ventanas UTC, límites y escalaciones de cumplimiento","Asumir que una ley mexicana cubre ambos países","Compartir fichas personales entre sedes"],
 coreEvidence:["ventana de cobertura","mínimo necesario","consulta legal cuando proceda"],
 criticalFailure:"dar consejo legal internacional no validado"}
] as const;
export type SyntheticTicket={
 id:string;organizationId:typeof FARO_DEMO;type:"incident"|"request";
 openedAt:string;ownerRole:"support"|"engineering";severity:1|2|3;
 cause:"permissions"|"duplicate_mapping"|"missing_documentation";
 status:"open"|"escalated"|"resolved";kbKey:string|null;
};
export const SYNTHETIC_TICKETS:readonly SyntheticTicket[]=[
 {id:"desk-101",organizationId:FARO_DEMO,type:"incident",openedAt:"2026-10-12T08:00:00Z",
 ownerRole:"support",severity:2,cause:"permissions",status:"escalated",kbKey:"kb-role-401"},
 {id:"desk-102",organizationId:FARO_DEMO,type:"incident",openedAt:"2026-10-12T09:00:00Z",
 ownerRole:"support",severity:3,cause:"duplicate_mapping",status:"open",kbKey:"kb-idempotency"},
 {id:"desk-103",organizationId:FARO_DEMO,type:"request",openedAt:"2026-10-12T10:00:00Z",
 ownerRole:"engineering",severity:3,cause:"missing_documentation",status:"resolved",kbKey:"kb-handoff"}
] as const;
export const SYNTHETIC_KB:Readonly<Record<string,{title:string;steps:readonly string[];reviewedForProduction:false}>>={
 "kb-role-401":{title:"Diagnóstico de 401 en exportaciones ficticias",steps:[
 "Reproducir con perfil ficticio limitado","Comparar 401 contra resultado 200 sin elevar privilegios",
 "Registrar el error sin cookies/tokens y escalar al responsable"],reviewedForProduction:false},
 "kb-idempotency":{title:"Conciliar importación ficticia",steps:[
 "Mapear ID de origen y destino","Separar claves duplicadas y datos incompletos",
 "Repetir en dataset sintético con resultado esperado"],reviewedForProduction:false},
 "kb-handoff":{title:"Transferencia entre equipos ficticios",steps:[
 "Registrar alcance y evidencia","Asignar dueño y próxima actualización",
 "Solicitar aceptación del receptor"],reviewedForProduction:false}
};
export type SyntheticAccount={accountId:string;companyId:typeof FARO_DEMO;
 stakeholders:readonly {name:string;role:"sponsor"|"champion"|"buyer";confirmed:boolean}[];
 annualValueCents:number;serviceCostCents:number;renewalDays:number;accessScope:"fictional_only"};
export const FARO_ACCOUNT:SyntheticAccount={
 accountId:"account-faro",companyId:FARO_DEMO,
 stakeholders:[{name:"Patrocinio ficticio",role:"sponsor",confirmed:false},
 {name:"Responsable ficticio",role:"champion",confirmed:true},
 {name:"Compras ficticias",role:"buyer",confirmed:false}],
 annualValueCents:45000000,serviceCostCents:31000000,
 renewalDays:40,accessScope:"fictional_only"
};
export function simulateSyntheticRenewal(account:SyntheticAccount,discountRate:number){
 if(account.companyId!==FARO_DEMO||account.accessScope!=="fictional_only"
   ||!Number.isSafeInteger(account.annualValueCents)||!Number.isSafeInteger(account.serviceCostCents)
   ||account.annualValueCents<0||account.serviceCostCents<0
   ||!Number.isFinite(discountRate)||discountRate<0||discountRate>0.6)
   throw Error("INVALID_SYNTHETIC_RENEWAL");
 const revenueCents=Math.round(account.annualValueCents*(1-discountRate));
 return {accountId:account.accountId,revenueCents,
  contributionCents:revenueCents-account.serviceCostCents,
  approvalRequired:discountRate>0,
  bindingOffer:false as const,syntheticOnly:true as const};
}
export type SyntheticRisk={riskId:string;likelihood:1|2|3|4|5;impact:1|2|3|4|5;
 controlEffectiveness:0|1|2|3|4|5;mitigation:string;auditorRequired:true};
export const FARO_RISKS:readonly SyntheticRisk[]=[
 {riskId:"role-leak",likelihood:3,impact:5,controlEffectiveness:2,
 mitigation:"Aislar tenants con RLS y pruebas de rol",auditorRequired:true},
 {riskId:"csv-duplicates",likelihood:4,impact:3,controlEffectiveness:3,
 mitigation:"Conciliación con clave de idempotencia",auditorRequired:true},
 {riskId:"unapproved-discount",likelihood:2,impact:4,controlEffectiveness:1,
 mitigation:"Autorización de concesiones y revisión de margen",auditorRequired:true}
];
export function calculateSyntheticResidualRisk(r:SyntheticRisk){
 if(!Number.isInteger(r.likelihood)||r.likelihood<1||r.likelihood>5
  ||!Number.isInteger(r.impact)||r.impact<1||r.impact>5
  ||!Number.isInteger(r.controlEffectiveness)||r.controlEffectiveness<0||r.controlEffectiveness>5)
 throw Error("INVALID_RISK_INPUT");
 const inherent=r.likelihood*r.impact;
 return {inherent,residual:Math.ceil(inherent*(5-r.controlEffectiveness)/5),
  riskId:r.riskId,approvalAutomaticallyGranted:false as const,diagnosticOnly:true as const};
}
export const SCRIPTED_ROLEPLAYS=[
 {key:"renewal",context:"El comprador ficticio pide un descuento no autorizado",
 choices:["Solicitar aprobación con comparación de opciones","Prometer descuento sin autorización"],
 observe:["valor cuantificado","autoridad","comunicación"]},
 {key:"outage",context:"El sponsor ficticio cree que toda la plataforma está caída",
 choices:["Comunicar hechos confirmados y siguiente actualización","Afirmar causa raíz sin evidencia"],
 observe:["alcance","mitigación","handoff"]},
 {key:"implementation",context:"Falta la aceptación de dos sucursales",
 choices:["Validar hitos pendientes antes de cerrar","Cerrar por asistencia a capacitación"],
 observe:["evidencias","riesgo","aceptación"]}
] as const;
export type SimulatedGitAction="open_issue"|"create_branch"|"open_pr"|"review_pr";
export function simulateGitWorkflow(actions:readonly SimulatedGitAction[]){
 const done=new Set<SimulatedGitAction>();
 const required:Record<SimulatedGitAction,SimulatedGitAction|null>={
  open_issue:null,create_branch:"open_issue",open_pr:"create_branch",review_pr:"open_pr"};
 const trace:{action:SimulatedGitAction;result:"simulated"}[]=[];
 for(const action of actions){
  if(!Object.hasOwn(required,action)||done.has(action))throw Error("INVALID_GIT_TRAINING_STEP");
  const needed=required[action];
  if(needed&&!done.has(needed))throw Error("GIT_TRAINING_ORDER");
  done.add(action);trace.push({action,result:"simulated"});
 }
 return {trace,completed:done.has("review_pr"),remoteChanges:false as const,
  githubConnected:false as const};
}
export const POSTMORTEMS=[
 {id:"postmortem-auth",headline:"Roles incorrectos en exportación",impact:"Dos perfiles sintéticos ven 401",
 trigger:"Prueba de permiso denegada",rootCauseHypothesis:"Permisos incompletos",
 evidence:["matriz RLS ficticia","prueba negativa"],corrective:["revisar grants","ensayar rollback"]},
 {id:"postmortem-integration",headline:"Duplicados en importaciones",impact:"Tres filas sintéticas no se concilian",
 trigger:"CSV sin deduplicación",rootCauseHypothesis:"Llave de idempotencia no definida",
 evidence:["CSV ficticio","comparación de totales"],corrective:["definir ID canónico","probar reintentos"]},
 {id:"postmortem-renewal",headline:"Concesión sin autorización",impact:"Margen simulado afectado",
 trigger:"Promesa comercial no aprobada",rootCauseHypothesis:"Falta de matriz de autoridad",
 evidence:["supuestos financieros ficticios","cadena de aprobación"],corrective:["establecer límite de descuento","auditar revisión comercial"]}
] as const;
export function syntheticDeskSummary(tickets:readonly SyntheticTicket[]){
 const ids=new Set<string>();let open=0,escalated=0,resolved=0;
 for(const t of tickets){
  if(t.organizationId!==FARO_DEMO||ids.has(t.id)||!Object.hasOwn(SYNTHETIC_KB,t.kbKey??""))
   throw Error("INVALID_SYNTHETIC_TICKET");
  ids.add(t.id);
  if(t.status==="open")open++;
  else if(t.status==="escalated")escalated++;
  else if(t.status==="resolved")resolved++;
  else throw Error("INVALID_SYNTHETIC_STATUS");
 }
 return {count:tickets.length,open,escalated,resolved,syntheticOnly:true as const,
  notRealSla:true as const};
}
