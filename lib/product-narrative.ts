/** Shared editorial copy. This catalogue never grants access or changes feature flags. */
export const PRODUCT_NARRATIVE_DATE = '2026-11-02';
export const PRODUCT_TAGLINE = 'Tu puesto. Tus habilidades. Tu siguiente nivel.';
export const PRODUCT_DESCRIPTION = 'Garciloga conecta formación por puesto, práctica de decisiones, evidencias de competencias y herramientas de desarrollo para personas, líderes y empresas.';

export const PRODUCT_CAPABILITIES = [
  {id:'learning',title:'Formación conectada con tu puesto',detail:'Programas, lecciones, casos, evaluaciones y proyectos para trabajar las responsabilidades de cada función.',value:'Da contexto a lo que aprendes y a lo que necesitas practicar.',href:'/programas',action:'Explorar los programas'},
  {id:'prisma',title:'Prisma: decisiones que dejan una historia',detail:'Practica situaciones profesionales, compara alternativas y observa consecuencias simuladas. El árbol conecta decisiones y efectos del recorrido disponible.',value:'Comprende tu razonamiento y vuelve sobre tus decisiones para aprender.',href:'/experiencia',action:'Explorar un ejemplo ilustrativo'},
  {id:'evidence',title:'Competencias y evidencias',detail:'Relaciona actividades, entregables, revisión y certificados de tu ruta. El portafolio permite elegir qué compartir.',value:'Explica tu progreso con trabajos y evidencias, además de actividades completadas.',href:'/como-funciona',action:'Conocer el recorrido'},
  {id:'career',title:'Radar y planificación profesional',detail:'Compara competencias con perfiles formativos, identifica qué reforzar y organiza tus siguientes prácticas con un plan de 90 días.',value:'Convierte tus objetivos en próximos pasos de aprendizaje.',href:'/inicio',action:'Consultar mi espacio'},
  {id:'team',title:'Desarrollo e inteligencia de equipos',detail:'Organiza personas, formación, competencias, evidencias y reportes. Los líderes pueden priorizar refuerzos y preparar conversaciones de desarrollo.',value:'Enfoca el acompañamiento donde hay una necesidad respaldada por datos.',href:'/companies',action:'Conocer la vista empresarial'},
  {id:'suite',title:'Herramientas para acompañar el crecimiento',detail:'La suite reúne academia corporativa, conversaciones, mentoría, onboarding, reuniones 1:1, proyectos, campañas de formación, movilidad y estudios de impacto.',value:'Conecta la práctica con el seguimiento cotidiano de personas y equipos.',href:'/suite-desarrollo',action:'Consultar mis herramientas'},
] as const;

export const DASHBOARD_PURPOSE = {
  personal:{title:'Tu desarrollo profesional en Garciloga',description:'Conecta tu puesto, tu práctica y tus evidencias para elegir qué aprender después.',items:[
    {title:'Practica tu puesto',detail:'Continúa la ruta y los casos disponibles en tu cuenta.',href:'/courses'},
    {title:'Reconoce qué reforzar',detail:'Compara tus evidencias con perfiles formativos en el Radar profesional.',href:'/radar-profesional'},
    {title:'Planifica tu siguiente paso',detail:'Consulta las herramientas de desarrollo habilitadas para ti.',href:'/suite-desarrollo'},
  ]},
  manager:{title:'Acompaña el desarrollo de tu equipo',description:'Relaciona asignaciones, competencias y evidencias para decidir dónde apoyar a las personas bajo tu responsabilidad.'},
  company:{title:'Desarrollo del talento con contexto de negocio',description:'Relaciona puestos, participación, competencias y evidencias para priorizar la formación y dar seguimiento a tu inversión.'},
} as const;
