import type {Locale} from '../localization/shared.ts';
import type {MissionRecommendation} from './mission-review.ts';
const copy={
 es:{eyebrow:'REVISIÓN COOPERATIVA',title:'Lo que aprendimos como equipo',roleCoverage:'Roles que participaron',handoffs:'Relevos entre roles',cross:'Consecuencias entre roles',decisions:'Decisiones simuladas',next:'Próxima práctica sugerida',notice:'Los roles son ficticios y los resultados describen una simulación. No califican ni comparan empleados.',action:'Abrir gestión de misiones',reason:{
  start:['Inicia una misión compartida','Crea una misión de equipo en Gestión Prisma y asigna roles antes de revisar la colaboración.'],
  'role-coverage':['Invita a participar a los roles pendientes','Revisa en qué escenas debe intervenir cada rol ficticio. Que un rol no haya decidido todavía no es un juicio sobre su titular.'],
  handoff:['Practiquen un relevo entre roles','Diseñen un punto de entrega donde una decisión se comunique y otro rol pueda continuar.'],
  'cross-role':['Conecten decisiones con consecuencias posteriores','Exploren cómo una decisión de un rol puede tener efectos verificables en el siguiente.'],
  reflect:['Analicen la consecuencia colectiva','Revisen las alternativas de la simulación y prueben una nueva ejecución, conservando el historial original.']
 }},
 en:{eyebrow:'COLLABORATIVE REVIEW',title:'What we learned as a team',roleCoverage:'Roles that participated',handoffs:'Role handoffs',cross:'Cross-role consequences',decisions:'Simulated decisions',next:'Suggested next practice',notice:'Roles are fictional and the results describe a simulation. They do not rate or rank employees.',action:'Open mission management',reason:{
  start:['Start a shared mission','Create a team mission in Prisma Management and assign roles before reviewing collaboration.'],
  'role-coverage':['Include the remaining roles','Review the fictional role responsible for each scene. A role with no decisions is not a judgment of the person playing it.'],
  handoff:['Practice a handoff','Create a decision handoff so the next role receives context and can continue.'],
  'cross-role':['Connect decisions to future consequences','Explore how one role’s choices influence another role later.'],
  reflect:['Review the collective outcome','Compare alternatives in the simulation and try a new run while preserving the original history.']
 }},
 pt:{eyebrow:'REVISÃO COOPERATIVA',title:'O que aprendemos em equipe',roleCoverage:'Papéis que participaram',handoffs:'Passagens entre papéis',cross:'Consequências entre papéis',decisions:'Decisões simuladas',next:'Próxima prática sugerida',notice:'Os papéis são fictícios e os resultados descrevem uma simulação. Não avaliam nem classificam funcionários.',action:'Abrir gestão de missões',reason:{
  start:['Inicie uma missão compartilhada','Crie uma missão de equipe na Gestão Prisma e atribua papéis.'],
  'role-coverage':['Inclua os papéis restantes','Revise as cenas em que cada papel fictício pode decidir. Um papel sem decisões não é avaliação da pessoa.'],
  handoff:['Pratique uma passagem entre papéis','Crie um ponto de transição para outro papel continuar com contexto.'],
  'cross-role':['Conecte decisões a consequências futuras','Explore como a escolha de um papel pode afetar outro posteriormente.'],
  reflect:['Analise o resultado coletivo','Compare alternativas da simulação e repita a missão, preservando o histórico.']
 }},
 fr:{eyebrow:'RETOUR COLLABORATIF',title:'Ce que nous avons appris en équipe',roleCoverage:'Rôles ayant participé',handoffs:'Passages entre rôles',cross:'Conséquences entre rôles',decisions:'Décisions simulées',next:'Prochain exercice suggéré',notice:'Les rôles sont fictifs et les résultats décrivent une simulation. Ils ne notent ni ne classent les employés.',action:'Ouvrir la gestion des missions',reason:{
  start:['Lancer une mission partagée','Créez une mission d’équipe dans Gestion Prisma et attribuez les rôles.'],
  'role-coverage':['Inclure les rôles restants','Vérifiez les scènes où chaque rôle fictif peut intervenir. Un rôle sans décision ne juge pas la personne qui le joue.'],
  handoff:['Pratiquer un relais entre rôles','Créez un passage de décision avec le contexte nécessaire pour le rôle suivant.'],
  'cross-role':['Relier les décisions à leurs conséquences','Explorez comment les choix d’un rôle peuvent affecter un autre rôle plus tard.'],
  reflect:['Analyser le résultat collectif','Comparez les options de simulation et relancez une nouvelle session tout en conservant l’historique.']
 }}
} as const;
export function missionReviewCopy(locale:Locale,recommendation:MissionRecommendation){
 const c=copy[locale]??copy.es;
 return {...c,recommendation:c.reason[recommendation]};
}
