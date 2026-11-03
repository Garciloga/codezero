export type ValueLocale = 'es' | 'en' | 'pt' | 'fr';
export type ValueView = 'personal' | 'manager' | 'company' | 'platform';
type ValueItem = {title: string; detail: string; value: string; href: string};

/** Editorial benefits, never entitlements, prices, live metrics or employee ratings. */
export const PLATFORM_VALUE = {
 es: {
  title: 'Del aprendizaje a un desarrollo que puedes acompañar',
  intro: 'Garciloga conecta formación por puesto, práctica de decisiones, evidencias y herramientas de desarrollo para personas y organizaciones.',
  note: 'El acceso a cada herramienta se muestra en tu cuenta según tu plan, organización y permisos.',
  action: 'Conocer cómo funciona',
  items: [
   {title:'Formación alineada con tu puesto',detail:'Nueve programas conectan procesos, lecciones, evaluaciones y proyectos de clientes, soporte, cuentas, producto, proyectos y liderazgo.',value:'Enfoca tu aprendizaje en las responsabilidades que necesitas practicar.',href:'/programas'},
   {title:'Prisma: decisiones con consecuencias',detail:'Practica alternativas, observa sus efectos simulados y revisa el razonamiento detrás de tus decisiones.',value:'Ensaya situaciones complejas antes de enfrentarlas con clientes y equipos.',href:'/#arbol-interactivo'},
   {title:'Competencias respaldadas por evidencias',detail:'Reúne entregables, retroalimentación, portafolio y logros; consulta las competencias que cuentan con evidencia revisada.',value:'Explica qué has aprendido y qué necesitas reforzar con ejemplos concretos.',href:'/como-funciona'},
   {title:'Desarrollo continuo y orientación',detail:'Conecta tu siguiente práctica con el plan de 90 días, el Radar de futuro profesional y la suite de desarrollo integral.',value:'Convierte la reflexión sobre tu carrera en próximos pasos de aprendizaje.',href:'/ruta'},
   {title:'Academia y acompañamiento del equipo',detail:'Organiza formación propia, asignaciones, incorporación, mentorías y conversaciones de desarrollo con las herramientas habilitadas para tu empresa.',value:'Da estructura al acompañamiento y conserva contexto entre actividades.',href:'/companies'},
   {title:'Inteligencia para priorizar formación',detail:'Consulta avances, fortalezas observadas, necesidades de refuerzo y reportes del equipo dentro de tu alcance autorizado.',value:'Orienta la inversión en capacitación con evidencias y seguimiento.',href:'/companies'},
  ],
 },
 en: {
  title:'From learning to development you can support',
  intro:'Garciloga connects role-based learning, decision practice, evidence and development tools for individuals and organizations.',
  note:'Your account shows access to each tool according to your plan, organization and permissions.',action:'See how it works',
  items:[
   {title:'Learning aligned with your role',detail:'Nine programs connect processes, lessons, assessments and projects across customer experience, support, accounts, product, projects and leadership.',value:'Focus your learning on the responsibilities you need to practice.',href:'/programas'},
   {title:'Prisma: decisions with consequences',detail:'Practice alternatives, observe simulated effects and review the reasoning behind your decisions.',value:'Rehearse complex situations before facing them with customers and teams.',href:'/#arbol-interactivo'},
   {title:'Skills backed by evidence',detail:'Collect deliverables, feedback, portfolio work and achievements; review skills supported by reviewed evidence.',value:'Explain what you have learned and what to strengthen with concrete examples.',href:'/como-funciona'},
   {title:'Ongoing development and guidance',detail:'Connect your next practice with the 90-day plan, Professional Future Radar and integrated development suite.',value:'Turn career reflection into next learning steps.',href:'/ruta'},
   {title:'Corporate learning and team support',detail:'Organize your own training, assignments, onboarding, mentoring and development conversations with the tools enabled for your organization.',value:'Structure ongoing support and retain context across activities.',href:'/companies'},
   {title:'Intelligence to prioritize learning',detail:'Review progress, observed strengths, learning needs and team reports within your authorized scope.',value:'Guide training investment with evidence and follow-up.',href:'/companies'},
  ],
 },
 pt: {
  title:'Da aprendizagem ao desenvolvimento que você pode acompanhar',
  intro:'A Garciloga conecta formação por função, prática de decisões, evidências e ferramentas de desenvolvimento para pessoas e organizações.',
  note:'Sua conta mostra o acesso a cada ferramenta conforme o plano, a organização e as permissões.',action:'Conhecer o funcionamento',
  items:[
   {title:'Formação alinhada à sua função',detail:'Nove programas conectam processos, lições, avaliações e projetos de clientes, suporte, contas, produto, projetos e liderança.',value:'Concentre sua aprendizagem nas responsabilidades que precisa praticar.',href:'/programas'},
   {title:'Prisma: decisões com consequências',detail:'Pratique alternativas, observe efeitos simulados e revise o raciocínio por trás das suas decisões.',value:'Ensaie situações complexas antes de enfrentá-las com clientes e equipes.',href:'/#arbol-interactivo'},
   {title:'Competências respaldadas por evidências',detail:'Reúna entregas, feedback, portfólio e conquistas; consulte competências com evidências revisadas.',value:'Explique o que aprendeu e o que precisa reforçar com exemplos concretos.',href:'/como-funciona'},
   {title:'Desenvolvimento contínuo e orientação',detail:'Conecte sua próxima prática ao plano de 90 dias, Radar de futuro profissional e desenvolvimento integral.',value:'Transforme a reflexão sobre a carreira em próximos passos de aprendizagem.',href:'/ruta'},
   {title:'Academia e acompanhamento da equipe',detail:'Organize formação própria, atribuições, integração, mentorias e conversas com as ferramentas habilitadas para sua empresa.',value:'Estruture o acompanhamento e preserve o contexto entre atividades.',href:'/companies'},
   {title:'Inteligência para priorizar formação',detail:'Consulte progresso, pontos fortes observados, necessidades de reforço e relatórios no seu escopo autorizado.',value:'Oriente o investimento em capacitação com evidências e acompanhamento.',href:'/companies'},
  ],
 },
 fr: {
  title:'De l’apprentissage à un développement que vous pouvez accompagner',
  intro:'Garciloga relie formation par métier, pratique des décisions, preuves et outils de développement pour les personnes et les organisations.',
  note:'Votre compte présente les outils accessibles selon votre abonnement, votre organisation et vos autorisations.',action:'Découvrir le fonctionnement',
  items:[
   {title:'Une formation adaptée à votre métier',detail:'Neuf programmes relient processus, leçons, évaluations et projets : relation client, support, comptes, produit, projets et management.',value:'Concentrez votre apprentissage sur les responsabilités à pratiquer.',href:'/programas'},
   {title:'Prisma : des décisions et leurs conséquences',detail:'Pratiquez différentes options, observez leurs effets simulés et analysez votre raisonnement.',value:'Préparez les situations complexes avant de les rencontrer avec vos clients et équipes.',href:'/#arbol-interactivo'},
   {title:'Des compétences étayées par des preuves',detail:'Rassemblez livrables, retours, portfolio et réalisations ; consultez les compétences appuyées par des preuves examinées.',value:'Expliquez vos acquis et vos besoins avec des exemples concrets.',href:'/como-funciona'},
   {title:'Développement continu et orientation',detail:'Reliez votre prochaine pratique au plan de 90 jours, au Radar professionnel et aux outils de développement intégral.',value:'Transformez votre réflexion professionnelle en prochaines étapes d’apprentissage.',href:'/ruta'},
   {title:'Académie et accompagnement des équipes',detail:'Organisez formations internes, activités, intégration, mentorat et échanges grâce aux outils activés pour votre entreprise.',value:'Structurez l’accompagnement et conservez le contexte entre les activités.',href:'/companies'},
   {title:'Des informations pour prioriser la formation',detail:'Consultez progrès, points forts observés, besoins et rapports dans votre périmètre autorisé.',value:'Orientez les investissements en formation avec des preuves et un suivi.',href:'/companies'},
  ],
 },
} satisfies Record<ValueLocale, {title:string;intro:string;note:string;action:string;items:ValueItem[]}>;

const DASHBOARD_VALUE = {
 es:{summary:'Qué puedes hacer desde esta vista',action:'Explorar',note:'Cada módulo conserva sus permisos y las opciones habilitadas para tu cuenta.',
  personal:[['Aprende para tu puesto','Explora las rutas y retoma tus lecciones, evaluaciones y proyectos.'],['Decide tu siguiente paso','Consulta competencias y organiza prácticas, planes y herramientas de desarrollo.'],['Da contexto a tu avance','Relaciona actividades, evidencias y progreso en tu analítica personal.']],
  manager:[['Prioriza el acompañamiento','Consulta las competencias y necesidades de refuerzo de tu equipo.'],['Convierte objetivos en práctica','Organiza asignaciones para las personas dentro de tu alcance.'],['Entiende la estructura del equipo','Consulta puestos y relaciones de responsabilidad en el mapa de talento.']],
  company:[['Conoce el talento de tu organización','Relaciona puestos, equipos y fortalezas observadas en el mapa de talento.'],['Enfoca la formación','Consulta competencias y necesidades de refuerzo para orientar el desarrollo.'],['Revisa la evolución','Consulta reportes mensuales y evidencias para preparar decisiones de capacitación.']],
  platform:[['Acompaña a tus clientes','Consulta organizaciones y sus espacios de administración.'],['Revisa la operación','Consulta los indicadores de uso disponibles para tu rol.'],['Conoce la propuesta de Garciloga','Revisa puestos, metodología y beneficios en la página pública.']]},
 en:{summary:'What you can do in this view',action:'Explore',note:'Each module retains its permissions and the options enabled for your account.',
  personal:[['Learn for your role','Explore paths and resume lessons, assessments and projects.'],['Choose your next step','Review skills and organize practice, plans and development tools.'],['Put progress in context','Connect activities, evidence and progress in your personal analytics.']],
  manager:[['Prioritize support','Review skills and learning needs within your team.'],['Turn goals into practice','Organize assignments for people within your scope.'],['Understand your team structure','Review roles and reporting relationships in the talent map.']],
  company:[['Understand your organization’s talent','Connect roles, teams and observed strengths in the talent map.'],['Focus learning','Review skills and learning needs to guide development.'],['Review development over time','Review monthly reports and evidence to prepare training decisions.']],
  platform:[['Support your customers','Review organizations and their administration spaces.'],['Review operations','Consult usage indicators available to your role.'],['Understand Garciloga’s offering','Review roles, methods and benefits on the public site.']]},
 pt:{summary:'O que você pode fazer nesta visão',action:'Explorar',note:'Cada módulo mantém suas permissões e as opções habilitadas para sua conta.',
  personal:[['Aprenda para sua função','Explore trilhas e retome lições, avaliações e projetos.'],['Escolha seu próximo passo','Consulte competências e organize práticas, planos e ferramentas.'],['Dê contexto ao progresso','Conecte atividades, evidências e progresso na sua análise pessoal.']],
  manager:[['Priorize o acompanhamento','Consulte competências e necessidades de reforço da equipe.'],['Transforme objetivos em prática','Organize atribuições para pessoas no seu escopo.'],['Entenda a estrutura da equipe','Consulte funções e relações de responsabilidade no mapa de talentos.']],
  company:[['Conheça os talentos da organização','Conecte funções, equipes e pontos fortes observados no mapa de talentos.'],['Direcione a formação','Consulte competências e necessidades para orientar o desenvolvimento.'],['Revise a evolução','Consulte relatórios mensais e evidências para preparar decisões de formação.']],
  platform:[['Acompanhe seus clientes','Consulte organizações e seus espaços de administração.'],['Revise a operação','Consulte os indicadores de uso disponíveis para sua função.'],['Conheça a proposta da Garciloga','Revise funções, metodologia e benefícios na página pública.']]},
 fr:{summary:'Ce que vous pouvez faire dans cette vue',action:'Explorer',note:'Chaque module conserve ses autorisations et les options activées pour votre compte.',
  personal:[['Apprenez pour votre métier','Explorez les parcours et reprenez leçons, évaluations et projets.'],['Choisissez votre prochaine étape','Consultez les compétences et organisez pratiques, plans et outils.'],['Donnez du contexte aux progrès','Reliez activités, preuves et progression dans vos analyses personnelles.']],
  manager:[['Priorisez l’accompagnement','Consultez les compétences et besoins de votre équipe.'],['Transformez les objectifs en pratique','Organisez des activités pour les personnes de votre périmètre.'],['Comprenez la structure de l’équipe','Consultez métiers et responsabilités dans la carte des talents.']],
  company:[['Comprenez les talents de votre organisation','Reliez métiers, équipes et points forts observés dans la carte des talents.'],['Orientez la formation','Consultez compétences et besoins pour guider le développement.'],['Suivez l’évolution','Consultez rapports mensuels et preuves pour préparer les décisions de formation.']],
  platform:[['Accompagnez vos clients','Consultez les organisations et leurs espaces de gestion.'],['Consultez les opérations','Consultez les indicateurs d’utilisation accessibles à votre rôle.'],['Découvrez la proposition de Garciloga','Consultez métiers, méthode et bénéfices sur le site public.']]},
} as const;

/** Navigation is explanatory only. Destination routes retain their own authorization. */
export function dashboardValue(view:ValueView,locale:ValueLocale='es',base='') {
 const copy=DASHBOARD_VALUE[locale];
 const team=/^\/teams\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(base)?base:null;
 if((view==='manager'||view==='company')&&!team)return null;
 const hrefs={personal:['/programas','/suite-desarrollo','/analytics'],manager:[team+'/skills',team+'/assign',team+'/organization'],company:[team+'/organization',team+'/skills',team+'/monthly'],platform:['/admin/clients','/admin/metrics','/']}[view];
 return {summary:copy.summary,action:copy.action,note:copy.note,items:copy[view].map(([title,detail],i)=>({title,detail,href:hrefs[i]}))};
}
