import { ADDON_OFFERS } from './modular-offers.ts';

/** Commercial references only; never used by Stripe or quota authorization. */
export const COMMERCIAL_REFERENCES = { mentoringMxn: 699, mentoringMinutes: 45, teamSeatMxn: 249, minimumSeats: 5 } as const;
export const PRODUCT_ROADMAP = [
  { key: 'learning_ecosystem', label: 'Nuevos espacios de aprendizaje', audience: 'Personas y equipos', detail: 'Studio, Knowledge Hub, Partner Academy, AI Readiness y Launchpad: creación y organización de conocimiento, aliados, preparación para IA y planes de incorporación.', gate: 'Desarrollo en curso. Sin contratación ni acceso general; requieren validación académica, permisos y pruebas.' },
  { key: 'learning_collaboration', label: 'Práctica, idiomas y colaboración', audience: 'Personas y equipos', detail: 'Pulse, Academy Live, Language Pro, Offline y Guilds: seguimiento, sesiones, idiomas laborales, continuidad de aprendizaje y grupos de colaboración.', gate: 'Desarrollo en curso. Sin fecha confirmada; sincronización, voz, privacidad y pruebas pendientes antes de habilitar las funciones.' },
  { key: 'grc_courses', label: 'GRC · Gobierno, Riesgo y Cumplimiento', audience: 'Profesionales y equipos', detail: 'Cursos previstos: fundamentos de gobierno corporativo, gestión de riesgos, controles internos, cumplimiento, auditoría y evidencias. Casos prácticos de matrices de riesgo, políticas y seguimiento de controles.', gate: 'Contenido en preparación. Cursos y prácticas todavía no disponibles; fecha de lanzamiento por confirmar.' },
  { key: 'enterprise_communicator', label: 'Comunicador Enterprise', audience: 'Equipos Enterprise', detail: 'Mensajes, emojis e información entre compañeros. Actualizaciones de líderes con contexto para su equipo.', gate: 'Permisos por organización, moderación, conservación y pruebas de privacidad antes de abrirlo.' },
  { key: 'leadership_courses', label: 'Cursos de supervisión, gerencia y dirección', audience: 'De colaborador a directivo', detail: 'Delegación, coaching, seguimiento de procesos, decisiones con datos y coordinación de equipos. La guía introductoria de liderazgo ya puede consultarse.', gate: 'Cursos completos, proyectos y evaluación humana antes de anunciar certificación.' },
  { key: 'career_guidance', label: 'Orientación profesional por habilidades', audience: 'Desarrollo profesional', detail: 'Explora afinidades, rutas y misiones por puesto. El laboratorio interno todavía no es una herramienta pública.', gate: 'Privacidad, consentimiento y validación de resultados antes de abrir una beta.' },
  { key: 'learner_community', label: 'Comunidad de alumnos', audience: 'Todos los alumnos', detail: 'Un espacio para compartir avances, dudas y experiencias durante una beta cerrada.', gate: 'Moderación, reglas y grupos de prueba antes de abrir la comunidad.' },
  { key: 'executable_code', label: 'Práctica de código ejecutable', audience: 'Programación e integraciones', detail: 'Editor y ejecución aislada de Python y SQL, con proyectos de integración aplicados al trabajo.', gate: 'Seguridad, límites y pruebas del motor antes de habilitarlo.' },
  { key: 'android_app', label: 'Publicación de Android en Google Play', audience: 'Alumnos y equipos', detail: 'Experiencia móvil de aprendizaje, casos, entrega de evidencias y asignaciones con acceso por organización.', gate: 'APK Android oficial disponible por descarga directa en /descargas. La publicación en Google Play sigue pendiente y no tiene fecha confirmada.' },
  { key: 'ios_app', label: 'Aplicación de Garciloga para iOS', audience: 'Alumnos y equipos', detail: 'Experiencia móvil de aprendizaje y revisión conectada al mismo backend y a sus permisos.', gate: 'Coming soon: ingeniería, pruebas de dispositivos, revisión de privacidad y distribución App Store pendientes. Sin fecha confirmada.' },
  { key: 'team_course_assignment', label: 'Asignar cursos completos por competencia y equipo', audience: 'Managers, supervisores y responsables', detail: 'Planificación de rutas por organización, equipo, persona, competencia prioritaria e intensidad, con control de permisos y revisión humana.', gate: 'Borrador aislado en sandbox; no disponible para clientes hasta integrar matrículas, entitlements y validar RLS.' },
    { key: 'annual_plans', label: 'Planes anuales y ofertas de lanzamiento', audience: 'Todos los alumnos', detail: 'Opciones comerciales futuras después de validar la beta y los procesos de facturación.', gate: 'Condiciones y precios por confirmar. Los planes mensuales actuales conservan sus límites.' },
  ...ADDON_OFFERS.filter(o => !['verified_certificate', 'route_customer_success'].includes(o.key)).map(o => ({ key: o.key, label: o.label, audience: o.key === 'mentoring' ? 'Puestos y procesos' : 'Desarrollo profesional', detail: 'detail' in o ? o.detail ?? '' : '', gate: o.key === 'mentoring' ? 'Horarios y reservas sujetos a disponibilidad y confirmación.' : o.key === 'ai_tutor' ? 'Proveedor, presupuesto y pruebas antes de activar el tutor. Las compras siguen bloqueadas.' : 'Contenido, evaluación y validación antes de habilitar compras.' })),
] as const;

/** Match labels to executable, guarded routes; commercial add-ons stay blocked. */
export const RELEASED_PRACTICE_ROUTES: Record<string,string> = {
 grc_courses:'grc', route_operations:'operations', route_qa:'quality', route_data_bi:'data_bi',
 route_product:'product', route_management:'leadership',
 route_solutions_integrations:'solutions', route_enablement:'enablement', route_growth:'growth',
};
export function pendingProductRoadmap({companyMessaging,codePractice,roleTraining,community=false,annualPlans=false,courseAssignments=false}:{companyMessaging:boolean;codePractice:boolean;roleTraining:boolean;community?:boolean;annualPlans?:boolean;courseAssignments?:boolean}){
 return PRODUCT_ROADMAP.filter(item=>!(courseAssignments&&item.key==='team_course_assignment')&&!(annualPlans&&item.key==='annual_plans')&&!(community&&['learner_community','mentoring'].includes(item.key))&&!(companyMessaging&&item.key==='enterprise_communicator')&&!(codePractice&&item.key==='executable_code')&&!(roleTraining&&(item.key==='leadership_courses'||Object.hasOwn(RELEASED_PRACTICE_ROUTES,item.key))));
}





