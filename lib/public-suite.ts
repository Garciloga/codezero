/**
 * Public commercial catalogue of the Garciloga suite (editorial snapshot 2026-11-03).
 * Every module listed here maps to a route that exists in this repository. Presence in this
 * catalogue never grants access, activates a feature flag or implies that a plan includes it:
 * availability depends on plan, organization configuration and permissions.
 */
export const PUBLIC_SUITE_DATE = '2026-11-16';

export type SuiteModule = {name: string; detail: string; route: string};
export type SuiteSolution = {id: string; audience: string; title: string; benefit: string; modules: SuiteModule[]};

export const WORKFORCE_AVAILABLE = [
  {name: 'Asistencia y horarios', detail: 'Registra entradas, salidas y pausas, consulta el historial y organiza turnos según la configuración y los permisos de tu empresa.', route: '/asistencia'},
  {name: 'Ausencias y vacaciones', detail: 'Solicita días, consulta saldos y sigue las aprobaciones conforme a las políticas asignadas por tu organización.', route: '/time-off'},
  {name: 'Archivero de documentos', detail: 'Organiza documentos privados por persona y carpeta. Cada persona consulta sus archivos y los publicados para ella; los responsables gestionan su alcance autorizado.', route: '/documentos'},
  {name: 'Acuse y firma simple', detail: 'Solicita lectura o firma simple sobre una versión concreta y conserva su comprobante. Cada titular confirma desde su propia sesión.', route: '/documentos/firmas'},
  {name: 'Incorporación y salida', detail: 'Da seguimiento a checklists de onboarding y offboarding, responsables y tareas pendientes. El checklist de salida no cancela por sí solo licencias ni pagos.', route: '/offboarding'},
] as const;

export const SUITE_SOLUTIONS: SuiteSolution[] = [
  {id: 'workforce', audience: 'Empleados, líderes y administración', title: 'Operación de personas', benefit: 'Conecta la jornada, las ausencias, los documentos y los procesos de incorporación y salida.', modules: [...WORKFORCE_AVAILABLE]},
  {id: 'academia', audience: 'Personas y empresas', title: 'Academia por puesto', benefit: 'Desarrolla competencias conectadas con las responsabilidades reales de cada función.', modules: [
    {name: 'Programas por puesto', detail: 'Nueve programas publicados con niveles, lecciones, evaluaciones y proyectos integradores.', route: '/programas'},
    {name: 'Práctica y casos semanales', detail: 'Ejercicios, casos y repaso espaciado para aplicar lo aprendido.', route: '/practicar'},
    {name: 'Certificados verificables', detail: 'Diplomas y certificados emitidos al cumplir los requisitos académicos, con enlace de verificación opcional.', route: '/verificar'},
    {name: 'Talleres y comunidad', detail: 'Talleres con recordatorios y espacios de comunidad según disponibilidad.', route: '/workshops'},
  ]},
  {id: 'prisma', audience: 'Personas y equipos', title: 'Garciloga Prisma', benefit: 'Entrena el criterio con decisiones y consecuencias simuladas, sin riesgo para clientes reales.', modules: [
    {name: 'Árboles de decisiones', detail: 'Cada decisión abre ramas con efectos simulados que puedes revisar y comparar.', route: '/decisions'},
    {name: 'Simulador de situaciones', detail: 'Escenarios por puesto con historial, repetición y retroalimentación.', route: '/simulator'},
    {name: 'Evolución en Prisma', detail: 'Temporadas, analítica del recorrido y mapa de decisiones del equipo.', route: '/prisma-evolution'},
  ]},
  {id: 'skills', audience: 'Personas, líderes y empresas', title: 'Inteligencia de habilidades', benefit: 'Haz visibles las competencias con evidencias, no solo con cursos completados.', modules: [
    {name: 'Matriz de competencias', detail: 'Competencias por puesto, brechas medidas y procedencia de cada evidencia.', route: '/competencies'},
    {name: 'Radar profesional', detail: 'Compara tus evidencias con perfiles formativos e identifica qué reforzar.', route: '/radar-profesional'},
    {name: 'Pasaporte profesional y SkillProof', detail: 'Reúne evidencias, portafolio y logros que eliges compartir.', route: '/pasaporte'},
    {name: 'Mi evolución', detail: 'Línea de tiempo de tu avance, logros y siguientes pasos.', route: '/mi-evolucion'},
  ]},
  {id: 'desarrollo', audience: 'Equipos y empresas', title: 'Suite de desarrollo', benefit: 'Conecta la formación con el acompañamiento cotidiano de personas y equipos.', modules: [
    {name: 'Plan de 90 días', detail: 'Objetivos, check-ins semanales y replanificación con historial.', route: '/plan-90'},
    {name: 'Conversaciones 1:1 y mentoría', detail: 'Sesiones, recordatorios y mentorías acordadas entre participantes.', route: '/one-on-one'},
    {name: 'Academia corporativa', detail: 'Cursos propios de la empresa, asignaciones por equipo y playbooks.', route: '/teams'},
    {name: 'Campañas y proyectos corporativos', detail: 'Campañas de formación programadas y reportes de impacto.', route: '/suite-desarrollo'},
  ]},
  {id: 'analitica', audience: 'Líderes y dirección', title: 'Analítica e inteligencia organizacional', benefit: 'Prioriza capacitación e inversión con indicadores de aprendizaje y contexto.', modules: [
    {name: 'Dashboards de equipo', detail: 'Avance individual y colectivo, actividad y mapas de calor por área.', route: '/analytics'},
    {name: 'Inteligencia de negocio', detail: 'Comparativos, tendencias y reportes mensuales exportables.', route: '/bi'},
    {name: 'Mapa de talento y sucesión', detail: 'Centro de mando organizacional, mapa de talento y radar de futuro.', route: '/teams'},
  ]},
  {id: 'carrera', audience: 'Personas', title: 'Carrera y empleabilidad', benefit: 'Explora trayectorias, fortalece tu perfil y prepara tu siguiente movimiento profesional.', modules: [
    {name: 'Mi carrera y diagnóstico', detail: 'Orientación profesional y diagnóstico inicial con privacidad.', route: '/mi-diagnostico'},
    {name: 'Rutas de carrera', detail: 'Explora trayectorias profesionales y pasos de aprendizaje asociados a tu objetivo.', route: '/ruta'},
    {name: 'Kit de empleabilidad', detail: 'Recursos incluidos en Pro y Enterprise para preparar tu candidatura.', route: '/employment-kit'},
  ]},
  {id: 'talent', audience: 'Empresas contratantes', title: 'Garciloga Talent', benefit: 'Solicita headhunting especializado, evaluación y presentación de candidatos con criterios y consentimiento.', modules: [
    {name: 'Solicitud de búsqueda', detail: 'Define posición del catálogo, competencias, presupuesto y condiciones de búsqueda.', route: '/garciloga-talent'},
    {name: 'Búsqueda y evaluación', detail: 'Garciloga gestiona sourcing, entrevistas, roleplays, casos y scorecards con revisión humana.', route: '/garciloga-talent'},
    {name: 'Presentación y continuidad', detail: 'Shortlist autorizada y conexión con planes de incorporación y desarrollo.', route: '/garciloga-talent'},
  ]},
  {id: 'soporte', audience: 'Todos', title: 'Acompañamiento y movilidad', benefit: 'Aprende donde estés y resuelve dudas con ayuda verificada.', modules: [
    {name: 'Nara, asistente de soporte', detail: 'Respuestas sobre temas verificados y preparación de tickets.', route: '/nara'},
    {name: 'Web y Android beta', detail: 'Usa la web adaptable o instálala desde el navegador. También puedes probar la APK beta Android 1.3.0 con firma de desarrollo.', route: '/descargas'},
  ]},
];

export const SUITE_AUDIENCES = [
  {id: 'personas', title: 'Para personas', promise: 'Aprende tu puesto decidiendo y demuestra lo que sabes.', items: ['Programas por puesto con Nivel 1 gratis', 'Prisma: decisiones y consecuencias simuladas', 'Radar profesional y plan de 90 días', 'Certificados verificables y pasaporte profesional'], cta: 'Empezar gratis', href: '/login?modo=registro'},
  {id: 'equipos', title: 'Para equipos', promise: 'Acompaña a cada persona con evidencias y conversaciones de desarrollo.', items: ['Asignación de rutas y cursos por equipo', 'Matriz de competencias y brechas', 'Conversaciones 1:1, mentoría y check-ins', 'Dashboards de avance según permisos'], cta: 'Ver planes para equipos', href: '/pricing'},
  {id: 'empresas', title: 'Para empresas', promise: 'Gestiona talento, aprendizaje y contratación en una sola suite modular.', items: ['Academia corporativa y playbooks', 'Inteligencia organizacional, BI y sucesión', 'Garciloga Talent: búsqueda y evaluación', 'Aislamiento por organización y control de accesos'], cta: 'Hablar con Garciloga', href: '/contact'},
] as const;

export const SUITE_PRODUCTS = [
  {name: 'Garciloga Workforce', tag: 'Operación de personas', detail: 'Asistencia, horarios, ausencias, documentos, acuse y firma simple, incorporación y salida según acceso.', href: '/soluciones#workforce'},
  {name: 'Garciloga Academy', tag: 'Formación', detail: 'Programas por puesto, práctica, evaluaciones, proyectos y certificados.', href: '/programas'},
  {name: 'Garciloga Prisma', tag: 'Decisiones', detail: 'Árboles de decisiones, simulador de situaciones y evolución por temporadas.', href: '/experiencia'},
  {name: 'Skills Intelligence', tag: 'Habilidades', detail: 'Competencias, evidencias, Radar profesional, pasaporte y SkillProof.', href: '/overview#habilidades'},
  {name: 'Growth Suite', tag: 'Desarrollo', detail: 'Plan de 90 días, 1:1, mentoría, campañas, proyectos y reportes de impacto.', href: '/soluciones#desarrollo'},
  {name: 'Orbit Analytics', tag: 'Analítica', detail: 'Dashboards, mapas de calor, BI, comparativos y reportes mensuales.', href: '/overview#dashboards'},
  {name: 'Garciloga Talent', tag: 'Contratación empresarial', detail: 'Headhunting operado por Garciloga, entrevistas, evaluación y shortlists con consentimiento; no es una bolsa de empleo.', href: '/garciloga-talent'},
] as const;

export const SUITE_USE_CASES = [
  {title: 'Onboarding de un equipo de soporte', who: 'Empresa de servicios', steps: ['Asigna la ruta Customer Support', 'Practica casos en Prisma', 'Revisa brechas en la matriz', 'Da seguimiento con check-ins de 90 días']},
  {title: 'Promoción interna a Team Lead', who: 'Líder de área', steps: ['Compara competencias con el perfil objetivo', 'Planifica mentoría y conversaciones 1:1', 'Reúne evidencias en el pasaporte', 'Evalúa con scorecards revisados por personas']},
  {title: 'Cambio de carrera a Customer Success', who: 'Persona en transición', steps: ['Haz el diagnóstico inicial', 'Cursa el programa por puesto', 'Practica decisiones con consecuencias simuladas', 'Prepara tu candidatura con el kit de empleabilidad']},
  {title: 'Contratación especializada por posición', who: 'Empresa contratante', steps: ['Define el puesto y competencias', 'Garciloga realiza búsqueda y entrevistas', 'Recibe candidatos con consentimiento', 'Conecta incorporación y desarrollo']},
] as const;

export const TALENT_SERVICES = [
  {name: 'Talent Search', detail: 'Búsqueda especializada y headhunting. Definición del reto, identificación de perfiles y shortlist con criterios acordados.'},
  {name: 'Talent Assessment', detail: 'Entrevistas estructuradas, casos prácticos, roleplays y scorecards revisados por personas.'},
  {name: 'Talent Intelligence', detail: 'Contexto de mercado y escenarios de fuerza laboral con fuentes, fecha y límites de confianza.'},
  {name: 'Talent Development', detail: 'Rutas por brechas, práctica contextual y movilidad interna con consentimiento.'},
  {name: 'Talent Advisory', detail: 'Diseño de vacante, estrategia de contratación y acompañamiento del comité.'},
  {name: 'Talent Success', detail: 'Onboarding y seguimiento 30/60/90 con indicadores acordados, sin garantías de retención.'},
  {name: 'Employer Brand Studio', detail: 'Propuesta de valor del puesto y contenido de candidatura, sujeto a aprobación de la empresa.'},
] as const;
