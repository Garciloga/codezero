/**
 * Bienvenida inteligente V1: deterministic, client-safe guidance from the
 * current viewer's already-authorized dashboard summary. No predictions,
 * server access, cross-tenant lookups, or generated completion metrics.
 */
export type WelcomeLocale='es'|'en'|'pt'|'fr';
export type WelcomeGoal='role'|'career'|'team';
export type WelcomeView='personal'|'team'|'platform';
export type WelcomeReason='choose-route'|'resume'|'finish-route'|'career'|'notices'|'skills'|
  'unknown-route'|'team-pending'|'team-overview'|'team-unavailable'|'team-start'|
  'platform-overview'|'platform-unavailable'|'platform-start';
export type WelcomeSignals={
  view:WelcomeView;
  goal?:WelcomeGoal|null;
  canViewTeam?:boolean;
  positionTitle?:string|null;
  nextTitle?:string|null;
  nextHref?:string|null;
  pickPositionHref?:string|null;
  routeProgress?:number|null;
  learningUnavailable?:boolean;
  unread?:number|null;
  evidenceUnavailable?:boolean;
  verifiedSkills?:number|null;
  teamPending?:number|null;
  teamMembers?:number|null;
  teamUnavailable?:boolean;
  teamBase?:string|null;
  organizations?:number|null;
};
export type WelcomeDecision={reason:WelcomeReason;href:string;metric:number|null};

const validCount=(value:number|null|undefined)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
const validProgress=(value:number|null|undefined)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
const safeRoute=(href:string|null|undefined,fallback:string)=>typeof href==='string'&&
 /^\/(?!\/)[a-z0-9/_?=&%.-]*$/i.test(href)&&!href.includes('..')?href:fallback;

/** Every link has a real, existing destination; never build a URL from a name or tenant supplied by the browser. */
export function smartWelcomeDecision(s:WelcomeSignals):WelcomeDecision{
 if(s.view==='platform'){
  const total=validCount(s.organizations);
  return {reason:total===null?'platform-unavailable':total===0?'platform-start':'platform-overview',href:'/admin/clients',metric:total};
 }
 if(s.view==='team'){
  const base=typeof s.teamBase==='string'&&/^\/teams\/[0-9a-f-]{36}$/i.test(s.teamBase)?s.teamBase:null;
  const fallback='/inicio?vista=manager';
  if(s.teamUnavailable||!base)return {reason:'team-unavailable',href:fallback,metric:null};
  const pending=validCount(s.teamPending),members=validCount(s.teamMembers);
  if(pending!==null&&pending>0)return {reason:'team-pending',href:base+'/assign',metric:pending};
  if(members===0)return {reason:'team-start',href:base+'/people',metric:0};
  return {reason:'team-overview',href:base+'/progress',metric:members};
 }
 // Personal development stays separate from any manager's team or platform rights.
 const choice=safeRoute(s.pickPositionHref,'/positions');
 const progress=validProgress(s.routeProgress);
 const unread=validCount(s.unread);
 const skills=validCount(s.verifiedSkills);
 if(s.goal==='team'&&s.canViewTeam)return {reason:'team-overview',href:'/inicio?vista=manager',metric:null};
 if(s.goal==='career')return {reason:'career',href:'/radar-profesional',metric:null};
 if(!s.positionTitle&&!s.learningUnavailable)return {reason:'choose-route',href:choice,metric:null};
 if(s.positionTitle&&progress!==null&&progress<100)return {
  reason:'resume',href:safeRoute(s.nextHref,choice),metric:progress,
 };
 if(s.positionTitle&&progress===100)return {reason:'finish-route',href:'/radar-profesional',metric:100};
 if(unread!==null&&unread>0)return {reason:'notices',href:'/notifications',metric:unread};
 if(s.learningUnavailable)return {reason:'unknown-route',href:choice,metric:null};
 if(!s.evidenceUnavailable&&skills!==null&&skills>0)return {reason:'skills',href:'/competencies',metric:skills};
 return {reason:'unknown-route',href:choice,metric:null};
}

const copy={
 es:{
  eyebrow:'BIENVENIDA INTELIGENTE',guide:'Siguiente paso recomendado',context:'Recomendación basada en los datos disponibles de tu sesión.',change:'Configurar mi experiencia',
  choose_route:['Tu siguiente aventura profesional empieza aquí.','Elige una ruta de aprendizaje para comenzar.','Explorar mis rutas'],
  resume:['Tu aprendizaje continúa donde lo dejaste.','Retoma tu siguiente actividad disponible.','Continuar mi ruta'],
  finish_route:['Has completado las lecciones de esta ruta.','Explora un objetivo profesional; completar lecciones no equivale a certificación.','Explorar mi futuro'],
  career:['Explora hacia dónde quieres crecer.','Compara tus evidencias con un perfil de formación, sin cambiar tu puesto.','Abrir Radar de Futuro Profesional'],
  notices:['Tienes novedades por revisar.','Consulta tus notificaciones sin perder tu progreso.','Revisar mis avisos'],
  skills:['Descubre las competencias que ya has demostrado.','Consulta tu evidencia revisada y nuevas oportunidades de práctica.','Ver mis competencias'],
  unknown_route:['Tu próximo paso sigue disponible.','Consulta tu ruta. No inventamos progreso cuando faltan datos.','Consultar mi ruta'],
  team_pending:['Tu equipo tiene asignaciones que revisar.','Abre el seguimiento de actividades dentro de tu alcance autorizado.','Revisar pendientes'],
  team_overview:['Tu equipo tiene un espacio de progreso propio.','Consulta únicamente los datos que tu rol puede ver.','Ver progreso del equipo'],
  team_unavailable:['Tu equipo sigue a tu alcance.','Las métricas no están disponibles en este momento; puedes volver a consultar.','Volver a mi equipo'],
  team_start:['Organiza el desarrollo de tu equipo.','Comienza por revisar las personas de tu estructura autorizada.','Ver personas'],
  platform_overview:['Tus clientes y la plataforma están conectados aquí.','Abre el panel autorizado de organizaciones.','Administrar clientes'],
  platform_unavailable:['La operación sigue disponible.','No podemos confirmar el total de organizaciones ahora.','Consultar administración'],
  platform_start:['Prepara tu primera organización.','Accede a la administración de clientes.','Ver clientes'],
 },
 en:{
  eyebrow:'SMART WELCOME',guide:'Recommended next step',context:'Guidance based on the information available in your session.',change:'Customize my experience',
  choose_route:['Your next professional chapter starts here.','Choose a learning path to get started.','Explore learning paths'],
  resume:['Continue your learning where you left off.','Pick up your next available activity.','Continue my path'],
  finish_route:['You have completed this path’s lessons.','Explore a career goal; completing lessons is not certification.','Explore my future'],
  career:['Explore your next career direction.','Compare your evidence with an educational role profile without changing your job.','Open Professional Future Radar'],
  notices:['You have updates to review.','Check notifications without losing your progress.','Review notifications'],
  skills:['Discover the skills you have demonstrated.','Review verified evidence and new learning opportunities.','View my skills'],
  unknown_route:['Your next step is still available.','Check your path. We do not invent progress when data is missing.','Check my path'],
  team_pending:['Your team has assignments to review.','Open activity tracking within your authorized scope.','Review assignments'],
  team_overview:['Your team has its own progress space.','Review only the information your role can access.','View team progress'],
  team_unavailable:['Your team area is available.','Metrics are currently unavailable; you can try again.','Back to my team'],
  team_start:['Organize your team’s growth.','Start with the people in your authorized reporting structure.','View people'],
  platform_overview:['Your clients and platform come together here.','Open your authorized organization dashboard.','Manage clients'],
  platform_unavailable:['Platform operations remain available.','We cannot confirm organization totals right now.','Open administration'],
  platform_start:['Prepare your first organization.','Open client administration.','View clients'],
 },
 pt:{
  eyebrow:'BOAS-VINDAS INTELIGENTES',guide:'Próximo passo recomendado',context:'Orientação baseada nos dados disponíveis da sua sessão.',change:'Personalizar minha experiência',
  choose_route:['Seu próximo capítulo profissional começa aqui.','Escolha uma trilha de aprendizagem para começar.','Explorar trilhas'],
  resume:['Continue de onde parou.','Retome a próxima atividade disponível.','Continuar minha trilha'],
  finish_route:['Você concluiu as lições desta trilha.','Explore um objetivo; concluir lições não significa certificação.','Explorar meu futuro'],
  career:['Explore para onde deseja crescer.','Compare suas evidências com um perfil educacional sem alterar seu cargo.','Abrir Radar de Futuro Profissional'],
  notices:['Há novidades para revisar.','Confira as notificações sem perder seu progresso.','Ver notificações'],
  skills:['Descubra as competências que demonstrou.','Confira evidências revisadas e oportunidades de prática.','Ver competências'],
  unknown_route:['Seu próximo passo continua disponível.','Confira sua trilha. Não inventamos progresso quando faltam dados.','Ver minha trilha'],
  team_pending:['Sua equipe tem atividades para revisar.','Abra o acompanhamento dentro do seu acesso autorizado.','Revisar pendências'],
  team_overview:['Sua equipe tem um espaço de progresso próprio.','Consulte apenas os dados que seu cargo pode acessar.','Ver progresso da equipe'],
  team_unavailable:['A área da equipe está disponível.','As métricas estão indisponíveis no momento; tente novamente.','Voltar à equipe'],
  team_start:['Organize o crescimento da sua equipe.','Comece pelas pessoas da sua estrutura autorizada.','Ver pessoas'],
  platform_overview:['Seus clientes e a plataforma estão aqui.','Abra o painel autorizado de organizações.','Gerenciar clientes'],
  platform_unavailable:['A operação continua disponível.','Não podemos confirmar o total de organizações agora.','Abrir administração'],
  platform_start:['Prepare sua primeira organização.','Acesse a gestão de clientes.','Ver clientes'],
 },
 fr:{
  eyebrow:'ACCUEIL INTELLIGENT',guide:'Prochaine étape recommandée',context:'Conseil fondé sur les données disponibles dans votre session.',change:'Personnaliser mon expérience',
  choose_route:['Votre prochaine étape professionnelle commence ici.','Choisissez un parcours de formation pour commencer.','Explorer les parcours'],
  resume:['Reprenez votre apprentissage où vous en étiez.','Continuez avec votre prochaine activité disponible.','Continuer mon parcours'],
  finish_route:['Vous avez terminé les leçons de ce parcours.','Explorez un objectif professionnel ; les leçons terminées ne constituent pas une certification.','Explorer mon avenir'],
  career:['Explorez votre prochaine orientation professionnelle.','Comparez vos preuves à un profil pédagogique sans modifier votre poste.','Ouvrir le Radar professionnel'],
  notices:['Vous avez des nouveautés à consulter.','Consultez vos notifications sans perdre votre progression.','Voir les notifications'],
  skills:['Découvrez les compétences que vous avez démontrées.','Consultez vos preuves vérifiées et vos possibilités de pratique.','Voir mes compétences'],
  unknown_route:['Votre prochaine étape reste disponible.','Vérifiez votre parcours. Aucune progression n’est inventée si les données manquent.','Consulter mon parcours'],
  team_pending:['Votre équipe a des activités à examiner.','Ouvrez le suivi dans votre périmètre autorisé.','Examiner les activités'],
  team_overview:['Votre équipe dispose de son espace de suivi.','Consultez uniquement les données autorisées par votre rôle.','Voir le suivi de l’équipe'],
  team_unavailable:['L’espace équipe reste disponible.','Les indicateurs sont indisponibles pour le moment.','Retour à mon équipe'],
  team_start:['Organisez la progression de votre équipe.','Commencez par les personnes dans votre périmètre autorisé.','Voir les personnes'],
  platform_overview:['Vos clients et votre plateforme sont réunis ici.','Ouvrez le tableau de bord autorisé des organisations.','Gérer les clients'],
  platform_unavailable:['Les opérations restent disponibles.','Impossible de confirmer le nombre d’organisations pour le moment.','Ouvrir l’administration'],
  platform_start:['Préparez votre première organisation.','Accédez à la gestion des clients.','Voir les clients'],
 }
} as const;
const key:Record<WelcomeReason,keyof typeof copy.es>={
 'choose-route':'choose_route',resume:'resume','finish-route':'finish_route',career:'career',notices:'notices',
 skills:'skills','unknown-route':'unknown_route','team-pending':'team_pending','team-overview':'team_overview',
 'team-unavailable':'team_unavailable','team-start':'team_start',
 'platform-overview':'platform_overview','platform-unavailable':'platform_unavailable','platform-start':'platform_start'
};
export function smartWelcomeCopy(locale:WelcomeLocale|undefined,reason:WelcomeReason){
 const t=copy[locale??'es']??copy.es, entry=t[key[reason]];
 return {eyebrow:t.eyebrow,guide:t.guide,context:t.context,change:t.change,title:entry[0],detail:entry[1],action:entry[2]};
}
