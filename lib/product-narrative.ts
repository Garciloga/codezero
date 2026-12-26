/** Shared editorial content only. It does not grant permissions or activate features. */
export const PRODUCT_NARRATIVE_DATE = '2026-11-04';
export const PRODUCT_TAGLINE = 'Tu puesto. Tus habilidades. Tu siguiente nivel.';
export const PRODUCT_DESCRIPTION = 'Garciloga es una suite modular de desarrollo de talento e inteligencia de habilidades: Academia, Prisma, competencias basadas en evidencias, desarrollo de personas, analítica y selección empresarial.';
export const PRODUCT_CAPABILITIES = [
{id:'learning',title:'Academia por puesto',detail:'Rutas, lecciones, casos, evaluaciones y proyectos ligados al trabajo.',value:'Aprende en el contexto de tu puesto.',href:'/programas',action:'Explorar programas'},
{id:'prisma',title:'Prisma: decisiones y consecuencias',detail:'Árboles con alternativas, efectos simulados y evolución del recorrido.',value:'Entrena el criterio sin exponer a clientes reales.',href:'/experiencia',action:'Explorar Prisma'},
{id:'evidence',title:'Skills Intelligence',detail:'Matrices de competencias, evidencias, Radar, portafolio y SkillProof según acceso.',value:'Distingue progreso demostrado de actividades completadas.',href:'/soluciones#skills',action:'Conocer competencias'},
{id:'career',title:'Radar y desarrollo profesional',detail:'Diagnóstico, comparación de competencias y plan de 90 días.',value:'Convierte objetivos en próximos pasos.',href:'/soluciones#carrera',action:'Explorar carreras'},
{id:'team',title:'Academia y equipos',detail:'Cursos corporativos, asignaciones, incorporación y conversaciones 1:1.',value:'Acompaña con contexto y continuidad.',href:'/companies',action:'Conocer empresas'},
{id:'analytics',title:'Inteligencia organizacional',detail:'Dashboards, mapas de calor, BI y reportes bajo permisos.',value:'Prioriza aprendizaje con datos, no supuestos.',href:'/soluciones#analitica',action:'Ver analítica'},
{id:'growth',title:'Growth Suite',detail:'Mentorías, planes, proyectos, campañas y seguimiento de impacto.',value:'Une aprendizaje y operación de personas.',href:'/suite-desarrollo',action:'Explorar desarrollo'},
{id:'talent',title:'Garciloga Talent',detail:'Headhunting y evaluación por posiciones del catálogo, realizados por Garciloga con consentimiento.',value:'Conecta selección y desarrollo sin bolsa de empleo.',href:'/garciloga-talent',action:'Conocer Talent'},
] as const;
export const DASHBOARD_PURPOSE = {
 personal:{title:'Garciloga para tu desarrollo',description:'Tu espacio conecta rutas, Prisma, competencias, evidencias y planes según tu acceso.',items:[
  {title:'Aprende y practica',detail:'Continúa tu ruta, lecciones y decisiones.',href:'/courses'},
  {title:'Reconoce competencias',detail:'Consulta evidencias en Radar profesional.',href:'/radar-profesional'},
  {title:'Planifica el siguiente paso',detail:'Explora Growth Suite según tus permisos.',href:'/suite-desarrollo'}]},
 manager:{title:'Garciloga para Team Leaders',description:'Consulta organigrama, progreso por persona, competencias, mapas y asignaciones dentro de tu alcance.'},
 company:{title:'Garciloga para empresas',description:'Conecta academia, analítica, desarrollo y talento, con aislamiento y permisos por organización.'},
} as const;
