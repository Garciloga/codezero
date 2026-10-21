/** Proposed (not approved) catalog from the roadmap. Internal only: nothing here is
 * published, sold or enrolled until content, evaluation and pricing are approved. */
export type ProposedItem={key:string;label:string;kind:'module'|'course'|'company_addon'|'app'|'other';scope:string};
export const PROPOSED_MODULES:ProposedItem[]=[
 ['difficult_conversations','Conversaciones difíciles','Feedback, desacuerdos y malas noticias con guion y práctica.'],
 ['discovery_objections','Discovery y objeciones','Preguntas de diagnóstico y manejo de objeciones en ventas B2B.'],
 ['employability','Empleabilidad','CV, entrevistas y portafolio conectados al kit de empleo.'],
 ['professional_writing','Escritura profesional','Correos, minutas y reportes claros para el puesto.'],
 ['candidate_evaluation','Evaluación de candidatos','Entrevista estructurada, rúbricas y sesgos.'],
 ['forecast_pipeline','Forecast y pipeline','Etapas, probabilidad y pronóstico de ventas.'],
 ['applied_ai','IA aplicada al puesto','Uso responsable de asistentes en tareas reales.'],
 ['professional_language','Idioma profesional','Vocabulario y situaciones de trabajo en otro idioma.'],
 ['incidents_crisis','Incidentes y crisis','Priorización, comunicación y postmortem.'],
 ['manager_kit','Kit del manager','1:1, metas, delegación y seguimiento.'],
 ['metrics_lab','Laboratorio de métricas','Definir, leer y comunicar indicadores.'],
 ['tools_lab','Laboratorio de herramientas','Práctica guiada en herramientas de trabajo simuladas.'],
 ['onboarding_30_60_90','Onboarding 30-60-90','Plan de incorporación con hitos verificables.'],
 ['qbr','QBR','Revisión trimestral de negocio con clientes.'],
].map(([key,label,scope])=>({key,label,scope,kind:'module'}));
export const PROPOSED_COURSES:ProposedItem[]=[
 ['upsell','Upsell','Ampliar valor en cuentas existentes.'],['cross_sell','Cross-sell','Ofrecer productos complementarios con criterio.'],
 ['retention','Retención','Detectar riesgo y recuperar clientes.'],['red_flags','Detector de red flags','Señales de riesgo en cuentas y equipos.'],
].map(([key,label,scope])=>({key,label,scope,kind:'course'}));
export const PROPOSED_COMPANY_ADDONS:ProposedItem[]=[
 ['own_playbooks','Playbooks propios','La empresa carga sus procesos y se convierten en prácticas evaluables.'],
 ['internal_career_plan','Plan de carrera interno','Rutas de crecimiento por puesto dentro de la compañía.'],
 ['industry_cases','Casos por industria','Escenarios adaptados al sector del cliente.'],
].map(([key,label,scope])=>({key,label,scope,kind:'company_addon'}));
export const PROPOSED_OTHER:ProposedItem[]=[
 {key:'ios_app',label:'App iOS',kind:'app',scope:'Borrador: mismo backend y permisos que Android.'},
 ...[['progress_test','Prueba de avance'],['weekly_league','Reto semanal y liga'],['grc_iso','GRC avanzado (ISO)'],['final_evaluation_report','Informe final de evaluaciones'],['fin_ops_13_14','FIN-OPS-13/14']].map(([key,label])=>({key,label,kind:'other' as const,scope:'Propuesta sin aprobar.'})),
];
export const PROPOSED_CATALOG=[...PROPOSED_MODULES,...PROPOSED_COURSES,...PROPOSED_COMPANY_ADDONS,...PROPOSED_OTHER];
/** Pending owner decisions that block release; not implemented on purpose. */
export const OWNER_DECISIONS=[
 {key:'terms_privacy',label:'Términos y privacidad',detail:'Falta domicilio completo del responsable y aprobación del aviso integral.'},
 {key:'taxes',label:'Impuestos con contador',detail:'RFC/régimen, tratamiento fiscal y proveedor de CFDI.'},
 {key:'RET-03',label:'RET-03',detail:'Alternativa comercial para equipos con menos de cinco personas.'},
 {key:'REV-04',label:'REV-04',detail:'Decisión pendiente del propietario.'},
] as const;
