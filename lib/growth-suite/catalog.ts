import {growthAdvancedEnabled} from './advanced-feature.ts';
export type SuiteLocale='es'|'en'|'pt'|'fr';
export type SuiteId='growth-plan'|'academy'|'conversations'|'mentor-match'|'onboarding'|'one-on-one'|'learning-roi'|'project-proof'|'training-campaigns'|'career-mobility';
export type SuiteStatus='available'|'restricted'|'inactive';
export type SuiteModule={id:SuiteId;number:number;name:string;detail:string;disclosure:string;href:string|null;status:SuiteStatus;group:'personal'|'company'};
export type SuiteContext={organizationId:string|null;role:string|null;academy:boolean;conversations:boolean;onboarding:boolean;impact:boolean;mobility:boolean;courses:boolean;portfolio:boolean};
const names={
 es:[
 ['GrowthPlan · 90 días','Plan de tres etapas con competencias revisadas y siguientes prácticas.','La sugerencia privada no asigna metas; una propuesta formal del líder puede asignar prácticas, previa confirmación.'],
 ['Academia Corporativa','Rutas, materiales y recursos propios de cada empresa.','Solo contenido de tu organización y según los permisos de publicación.'],
 ['Conversation Lab','Conversaciones con alternativas, consecuencias y reflexión en Prisma.','Simulación, no una evaluación de desempeño ni una conversación con IA generativa.'],
 ['MentorMatch','Mentorías internas de mutuo acuerdo entre colegas.','No muestra personas de otras empresas ni genera emparejamientos automáticos.'],
 ['Onboarding Empresarial','Inducción de nuevas personas con hitos 30, 60 y 90 días.','Las confirmaciones manuales corresponden únicamente al líder autorizado.'],
 ['One-on-One','Preparación de reuniones de desarrollo y feedback con acuerdos.','La agenda privada no se guarda; las reuniones confirmadas y acuerdos autorizados sí se registran.'],
 ['Learning ROI','Estudios de impacto con línea base y comparación cuando exista.','Una estimación de impacto no demuestra causalidad ni rentabilidad garantizada.'],
 ['ProjectProof','Proyectos y entregables reales como parte del portafolio.','Solo evidencia aprobada y compartida con autorización expresa.'],
 ['Training Campaigns','Asignaciones de formación por equipos, cursos y fechas objetivo.','Los avisos programados requieren activación; el correo solo se envía con consentimiento y controles del proveedor.'],
 ['Career Mobility','Puestos internos comparados con evidencias propias.','No equivale a una vacante, oferta laboral o decisión de contratación.'],
 ],
 en:[
 ['GrowthPlan · 90 days','A three-stage plan based on reviewed competencies and next practice steps.','Personal suggestions do not assign goals; leader proposals may assign practice after explicit confirmation.'],
 ['Corporate Academy','Your organization’s own learning paths and resources.','Only content from your organization within publication permissions.'],
 ['Conversation Lab','Prisma role-play conversations with consequences and reflection.','A simulation, not employee evaluation or generative AI chat.'],
 ['MentorMatch','Mutual-consent mentoring between colleagues.','No other-organization profiles or automated matching.'],
 ['Enterprise Onboarding','New-hire milestones at 30, 60 and 90 days.','Only authorized leaders can confirm manual milestones.'],
 ['One-on-One','Prepare growth conversations and feedback agreements.','Private agenda drafts are not saved; authorized meetings and confirmed agreements are stored.'],
 ['Learning ROI','Impact studies with baseline and a comparison group when available.','Impact estimates do not establish causation or guaranteed ROI.'],
 ['ProjectProof','Real project evidence through your professional portfolio.','Only approved, voluntarily shared evidence.'],
 ['Training Campaigns','Learning assignments by team, course and target date.','Scheduled reminders require activation; email is opt-in and provider controlled.'],
 ['Career Mobility','Compare internal roles with your own reviewed evidence.','Not a job opening or hiring prediction.'],
 ],
 pt:[
 ['GrowthPlan · 90 dias','Plano em três fases baseado em competências revisadas.','A sugestão não atribui metas; propostas formais podem atribuir práticas após confirmação.'],
 ['Academia Corporativa','Trilhas e recursos próprios da sua empresa.','Apenas conteúdo autorizado da organização.'],
 ['Conversation Lab','Conversas do Prisma com alternativas e consequências.','Simulação, não avaliação profissional nem chat generativo.'],
 ['MentorMatch','Mentorias internas com consentimento mútuo.','Sem perfis de outras empresas ou pareamento automático.'],
 ['Onboarding Empresarial','Integração com marcos de 30, 60 e 90 dias.','Somente líderes autorizados confirmam marcos manuais.'],
 ['One-on-One','Prepare conversas de desenvolvimento e feedback.','A agenda privada não é salva; sessões e acordos autorizados são registrados.'],
 ['Learning ROI','Estudos de impacto com linha de base e comparação.','Estimativas não comprovam causalidade nem retorno garantido.'],
 ['ProjectProof','Projetos e entregas reais no seu portfólio.','Somente evidências aprovadas e compartilhadas voluntariamente.'],
 ['Training Campaigns','Atribuições por equipe, curso e prazo.','Avisos programados exigem ativação; e-mails dependem de consentimento e fornecedor.'],
 ['Career Mobility','Compare cargos internos com suas evidências revisadas.','Não representa vagas nem previsão de contratação.'],
 ],
 fr:[
 ['GrowthPlan · 90 jours','Plan en trois phases fondé sur des compétences vérifiées.','La suggestion ne crée aucune affectation; une proposition du responsable peut attribuer des exercices après confirmation.'],
 ['Académie d’entreprise','Parcours et ressources propres à votre organisation.','Uniquement le contenu autorisé de votre organisation.'],
 ['Conversation Lab','Conversations Prisma avec choix et conséquences.','Une simulation, pas une évaluation professionnelle ni un chat génératif.'],
 ['MentorMatch','Mentorat interne soumis au consentement des deux personnes.','Aucun profil externe ni appariement automatique.'],
 ['Onboarding d’entreprise','Accueil avec étapes à 30, 60 et 90 jours.','Seuls les responsables autorisés confirment les étapes manuelles.'],
 ['One-on-One','Préparer les échanges de développement et retours.','Le brouillon privé n’est pas sauvegardé; les réunions et accords autorisés le sont.'],
 ['Learning ROI','Études d’impact avec mesures initiales et comparaison.','Les estimations ne démontrent ni causalité ni retour garanti.'],
 ['ProjectProof','Projets réels et réalisations de votre portfolio.','Preuves approuvées et publiées volontairement uniquement.'],
 ['Training Campaigns','Formations attribuées par équipe, cours et échéance.','Les rappels demandent une activation; l’envoi d’e-mails exige accord et configuration.'],
 ['Career Mobility','Comparer des postes internes à vos propres preuves.','Ni offre d’emploi ni prédiction de recrutement.'],
 ]
} as const;
export const SUITE_IDS:SuiteId[]=['growth-plan','academy','conversations','mentor-match','onboarding','one-on-one','learning-roi','project-proof','training-campaigns','career-mobility'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function growthSuiteModules(context:SuiteContext,locale:SuiteLocale='es'):SuiteModule[]{
 const org=context.organizationId&&uuid.test(context.organizationId)?context.organizationId:null;
 const leader=Boolean(org&&['owner','admin','manager','supervisor'].includes(context.role??''));
 const admin=Boolean(org&&['owner','admin'].includes(context.role??''));
 const segments=[
 {href:'/plan-90',enabled:true,group:'personal'},
 {href:org?'/teams/'+org+'/academy':null,enabled:context.academy,group:'company'},
 {href:'/detroid/conversaciones',enabled:context.conversations,group:'personal'},
 {href:org?'/teams/'+org+(growthAdvancedEnabled()?'/mentor-match':'/feedback'):null,enabled:!!org,group:'company'},
 {href:leader&&context.onboarding?'/teams/'+org+'/onboarding':context.onboarding?'/growth':null,enabled:context.onboarding,group:'company'},
 {href:'/one-on-one',enabled:true,group:'personal'},
 {href:admin&&context.impact?'/teams/'+org+'/impact':null,enabled:context.impact,group:'company'},
 {href:context.portfolio?'/project-proof':null,enabled:context.portfolio,group:'personal'},
 {href:leader&&context.courses?'/teams/'+org+'/training-campaigns':null,enabled:context.courses,group:'company'},
 {href:org&&context.mobility?'/growth/mobility':null,enabled:context.mobility,group:'personal'},
 ] as const;
 return SUITE_IDS.map((id,i)=>{
  const c=segments[i],copy=(names[locale]??names.es)[i];
  return {id,number:i+1,name:copy[0],detail:copy[1],disclosure:copy[2],
   href:c.enabled?c.href:null,status:!c.enabled?'inactive':c.href===null?'restricted':'available',group:c.group};
 });
}
