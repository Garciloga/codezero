import type {SuiteId} from './suite-navigation.ts';

/**
 * Canonical functional inventory (phase 2).
 *
 * This is an editorial/technical registry, NOT an authorization service and
 * NOT a price list. A route in source code is not proof of a live operation.
 * Checkout, feature gates and RLS keep their existing sources of truth.
 */
export type FeatureScope = 'personal'|'team'|'organization'|'service';
export type FeatureStage = 'route_mapped'|'planned';
export type BillingOwner = 'existing_plan'|'company_contract'|'talent_legacy'|'unassigned';
export type FeatureSpec = {
 id:string;
 suite:Exclude<SuiteId,'home'|'account'|'operator'|'other'>;
 module:string;
 title:string;
 description:string;
 routePattern:string|null;
 scope:FeatureScope;
 stage:FeatureStage;
 billingOwner:BillingOwner;
 entitlementKey:string|null;
 dependencies:readonly string[];
};
type Suite=FeatureSpec['suite'];
const feature=(id:string,suite:Suite,module:string,title:string,description:string,routePattern:string|null,
 scope:FeatureScope,billingOwner:BillingOwner='unassigned',
 entitlementKey:string|null=null,dependencies:readonly string[]=[],stage:FeatureStage='route_mapped'):FeatureSpec=>
 ({id,suite,module,title,description,routePattern,scope,billingOwner,entitlementKey,dependencies,stage});

/** Every id is stable across route moves; all URLs are examples, never grants. */
export const FEATURE_CATALOG:readonly FeatureSpec[]=[
 // Academy
 feature('academy.courses.browse','academy','courses','Cursos publicados','Explorar cursos y contenidos publicados.','/courses','personal','existing_plan'),
 feature('academy.positions.learn','academy','role_training','Formación por puesto','Seguir rutas de aprendizaje y práctica según rol.','/role-training','personal','existing_plan'),
 feature('academy.practice.start','academy','practice','Prácticas','Realizar actividades y ejercicios disponibles.','/practicar','personal','existing_plan'),
 feature('academy.workshops.join','academy','workshops','Talleres guiados','Acceder a los talleres habilitados.','/workshops','personal','existing_plan'),
 feature('academy.corporate.open','academy','corporate_academy','Academia empresarial','Explorar la academia autorizada de la empresa.','/teams/:organizationId/academy','organization','company_contract'),
 feature('academy.assignments.manage','academy','assignments','Asignaciones de aprendizaje','Asignar aprendizaje al equipo dentro del alcance autorizado.','/teams/:organizationId/courses','team','company_contract',null,['academy.corporate.open']),
 feature('academy.campaigns.manage','academy','training_campaigns','Campañas de formación','Agrupar y programar acciones formativas habilitadas.','/teams/:organizationId/training-campaigns','team','company_contract',null,['academy.assignments.manage']),
 feature('academy.resources.open','academy','playbooks','Recursos y playbooks','Consultar los recursos empresariales habilitados.','/teams/:organizationId/playbooks','organization','company_contract'),
 // Prisma
 feature('prisma.scenarios.open','prisma','scenarios','Escenarios y capítulos','Entrar a escenarios y capítulos autorizados.','/detroid/capitulos','personal','existing_plan'),
 feature('prisma.decisions.explore','prisma','decision_tree','Árbol de decisiones','Explorar alternativas y consecuencias simuladas.','/detroid/experiencia','personal','existing_plan',null,['prisma.scenarios.open']),
 feature('prisma.conversations.practice','prisma','conversation_lab','Conversation Lab','Practicar conversaciones y rutas de decisión.','/detroid/conversaciones','personal','existing_plan'),
 feature('prisma.evidence.review','prisma','evidence','Evidencias Prisma','Revisar evidencias disponibles de las prácticas.','/detroid/academia','personal','existing_plan',null,['prisma.scenarios.open']),
 // Skills
 feature('skills.profile.view','skills','competencies','Perfil de competencias','Consultar las competencias y evidencias propias.','/competencies','personal','existing_plan'),
 feature('skills.team.review','skills','competencies','Competencias del equipo','Revisar información del equipo conforme al alcance autorizado.','/teams/:organizationId/skills','team','company_contract'),
 feature('skills.projectproof.personal','skills','projectproof','ProjectProof personal','Consultar proyectos y evidencias personales.','/project-proof','personal','existing_plan'),
 feature('skills.projectproof.team','skills','projectproof','Revisión ProjectProof','Revisar entregables empresariales autorizados.','/teams/:organizationId/project-proof','team','company_contract',null,['skills.projectproof.personal']),
 feature('skills.passport.view','skills','passport','Pasaporte profesional','Consultar evidencias y logros propios.','/pasaporte','personal','existing_plan'),
 feature('skills.certificates.view','skills','certifications','Certificados y diplomas','Consultar documentos emitidos tras cumplir requisitos.','/certificates','personal','existing_plan'),
 feature('skills.credentials.internal','skills','company_credentials','Credenciales internas','Consultar credenciales empresariales sujetas a vigencia y revocación.','/teams/:organizationId/credentials','organization','company_contract'),
 feature('skills.evidence.team','skills','validated_evidence','Evidencia validada del equipo','Consultar niveles respaldados por evidencia revisada en equipos autorizados.','/teams/:organizationId/evidence','team','company_contract'),
 // Growth
 feature('growth.plan90.view','growth','growth_plan','GrowthPlan 90 días','Organizar objetivos y seguimiento profesional.','/plan-90','personal','existing_plan'),
 feature('growth.plan90.team','growth','growth_plan','Planes del equipo','Proponer objetivos de desarrollo a personas autorizadas.','/teams/:organizationId/growth-plan','team','company_contract',null,['growth.plan90.view']),
 feature('growth.mobility.view','growth','career_mobility','Movilidad profesional','Revisar opciones de trayectoria profesional.','/growth/mobility','personal','existing_plan'),
 feature('growth.mentoring.personal','growth','mentoring','Mentorías','Consultar las opciones de mentoría disponibles.','/mentoring','personal','existing_plan'),
 feature('growth.mentoring.team','growth','mentor_match','MentorMatch','Gestionar solicitudes consensuadas de mentoría interna.','/teams/:organizationId/mentor-match','team','company_contract'),
 feature('growth.opportunities.view','growth','opportunities','Oportunidades personales','Consultar opciones individuales con su propio flujo comercial.','/oportunidades','personal','unassigned'),
 // People
 feature('people.organization.view','people','organization','Personas y organigrama','Consultar la estructura de la organización.','/teams/:organizationId/organization','organization','company_contract'),
 feature('people.team.progress','people','teams','Progreso del equipo','Consultar progreso dentro del ámbito autorizado.','/teams/:organizationId/progress','team','company_contract'),
 feature('people.onboarding.personal','people','onboarding','Mi incorporación','Consultar los hitos 30/60/90 propios como empleado activo.','/teams/:organizationId/my-onboarding','personal','company_contract'),
 feature('people.onboarding.manage','people','onboarding','Incorporación empresarial','Gestionar hitos de incorporación habilitados.','/teams/:organizationId/onboarding','team','company_contract'),
 feature('people.oneonone.meet','people','one_on_one','Reuniones One-on-One','Gestionar conversaciones y acuerdos autorizados.','/teams/:organizationId/one-on-ones','team','company_contract'),
 feature('people.performance.review','people','performance','Desempeño y carrera','Acceder a evaluaciones con sus reglas de privacidad.','/desempeno','team','company_contract'),
 feature('people.messages.open','people','communications','Comunicación del equipo','Consultar mensajes de la empresa.','/teams/:organizationId/messages','organization','company_contract'),
 // Workforce
 feature('workforce.clockin.record','workforce','time_tracking','Clock In','Registrar entradas, descansos y salidas.','/asistencia','personal','company_contract','time_tracking'),
 feature('workforce.timecards.review','workforce','time_tracking','Time Tracking del equipo','Revisar registros y anomalías autorizadas.','/asistencia/equipo','team','company_contract','time_tracking',['workforce.clockin.record']),
 feature('workforce.schedule.configure','workforce','time_tracking','Horarios y políticas','Configurar turnos y políticas según permisos.','/asistencia/configuracion','organization','company_contract','time_tracking',['workforce.clockin.record']),
 feature('workforce.timeoff.manage','workforce','time_off','Time Off','Gestionar ausencias y aprobaciones empresariales.','/asistencia/ausencias','organization','unassigned','time_tracking',['workforce.clockin.record']),
 feature('workforce.documents.manage','workforce','documents','Documentos laborales','Administrar documentación laboral de manera protegida.',null,'organization','unassigned',null,[],'planned'),
 // BI
 feature('intelligence.analytics.open','intelligence','analytics','Centro de análisis','Consultar indicadores sujetos a permisos.','/analytics','personal','existing_plan'),
 feature('intelligence.learning_roi.view','intelligence','learning_roi','Learning ROI','Consultar análisis de impacto con evidencia trazable.','/teams/:organizationId/impact','organization','company_contract'),
 feature('intelligence.talent_radar.view','intelligence','talent_radar','Radar de talento','Consultar información y tendencias del equipo.','/teams/:organizationId/radar','organization','company_contract'),
 feature('intelligence.readiness.view','intelligence','readiness','Preparación organizacional','Consultar reportes de preparación de la organización.','/teams/:organizationId/readiness','organization','company_contract'),
 feature('intelligence.succession.view','intelligence','succession','Sucesión y movilidad','Consultar análisis de continuidad autorizados.','/teams/:organizationId/succession','organization','company_contract'),
 feature('intelligence.monthly.view','intelligence','reports','Reporte mensual','Consultar reportes del equipo con permisos vigentes.','/teams/:organizationId/monthly','team','company_contract'),
 // Talent (external billing service, no generic SaaS entitlement inferred)
 feature('talent.services.browse','talent','talent_services','Servicios Talent','Explorar servicios y sus planes autónomos.','/talent/planes','service','talent_legacy'),
 feature('talent.on_demand.request','talent','on_demand','Headhunting On-Demand','Solicitar búsquedas empresariales independientes.','/talent/on-demand','service','talent_legacy'),
 feature('talent.operations.track','talent','talent_operations','Operaciones de búsqueda','Seguir órdenes y procesos autorizados.','/talent/operaciones','organization','talent_legacy'),
 feature('talent.intelligence.view','talent','talent_intelligence','Inteligencia Talent','Consultar información del proceso con consentimiento.','/talent/inteligencia','organization','talent_legacy'),
];

/** Strictly explanatory: no inferred plan entitlements or fake prices. */
export function customerFeatures(suite?:Suite):FeatureSpec[]{
 return FEATURE_CATALOG.filter(f=>suite===undefined||f.suite===suite);
}

export function featureById(id:string):FeatureSpec|null{
 return FEATURE_CATALOG.find(f=>f.id===id)??null;
}
