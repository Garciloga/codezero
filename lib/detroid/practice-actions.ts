import type {Journey} from './retrospective';
import type {Locale} from '../localization/shared';

export type PracticeKind='scope'|'value'|'recovery'|'verification';
export type PracticeAction={
 id:PracticeKind;sourceSequence:number;sourceNode:string;
 title:string;reason:string;objective:string;closure:string;
 kind:'compare_alternative';status:'suggested';grantsIndependentEvidence:false;
};
type Text=Pick<PracticeAction,'title'|'reason'|'objective'|'closure'>;
// Only the selected cards are serialized after the authorized, completed replay.
const texts:Record<Locale,Record<PracticeKind,Text>>={
 es:{
  scope:{title:'Comprobar antes de comprometer',reason:'En esta decisión elegiste prometer una fecha o proponer formación antes de verificar su pertinencia.',objective:'Contrastar una alternativa que investigue el alcance, el objetivo y los datos que faltan antes de acordar un compromiso.',closure:'Redacta qué hechos comprobarías, con quién y cómo cambiarían tu compromiso. Compara las consecuencias y lleva tu justificación al entregable para revisión.'},
  value:{title:'Sostener la propuesta comercial con valor',reason:'En esta decisión elegiste solicitar un descuento o presentar una expansión.',objective:'Comparar el compromiso comercial con la adopción, la capacidad y el valor que necesita el cliente.',closure:'Explica las condiciones para ofrecer descuento o expansión, sus riesgos y una comprobación del valor. Incluye la alternativa descartada en el entregable para revisión.'},
  recovery:{title:'Verificar la recuperación',reason:'En la revisión elegiste reconocer desvíos y renegociar el compromiso.',objective:'Comprobar cómo distinguirías una recuperación observada de una nueva promesa.',closure:'Define una comprobación, un responsable y qué harías si no se cumple. Compara con la alternativa y presenta tu razonamiento para revisión.'},
  verification:{title:'Hacer verificable el riesgo pendiente',reason:'En la revisión elegiste mantener el plan y documentar el riesgo pendiente.',objective:'Contrastar cuándo mantener el plan y cuándo renegociarlo según hechos verificables.',closure:'Explica la señal que te haría cambiar el plan, quién la revisaría y el siguiente paso. Compara con la alternativa e inclúyelo en el entregable para revisión.'},
 },
 en:{
  scope:{title:'Verify before committing',reason:'At this decision you chose to promise a date or propose training before verifying its relevance.',objective:'Compare an alternative that investigates scope, objectives and missing facts before agreeing on a commitment.',closure:'Write which facts you would verify, with whom and how they would change your commitment. Compare the consequences and include your reasoning in the deliverable for review.'},
  value:{title:'Support the commercial proposal with value',reason:'At this decision you chose to request a discount or present an expansion.',objective:'Compare the commercial commitment with adoption, capacity and the value the customer needs.',closure:'Explain the conditions for a discount or expansion, its risks and a way to verify value. Include the rejected alternative in the deliverable for review.'},
  recovery:{title:'Verify the recovery',reason:'At the review you chose to acknowledge deviations and renegotiate the commitment.',objective:'Check how you would distinguish an observed recovery from a new promise.',closure:'Define a verification step, an owner and what you would do if it fails. Compare with the alternative and submit your reasoning for review.'},
  verification:{title:'Make the outstanding risk verifiable',reason:'At the review you chose to keep the plan and document the outstanding risk.',objective:'Compare when to keep the plan and when to renegotiate it using verifiable facts.',closure:'Explain the signal that would make you change the plan, who would review it and the next step. Compare with the alternative and include it in the deliverable for review.'},
 },
 pt:{
  scope:{title:'Verificar antes de assumir um compromisso',reason:'Nesta decisão você escolheu prometer uma data ou propor formação antes de verificar sua pertinência.',objective:'Comparar uma alternativa que investigue escopo, objetivo e dados faltantes antes de assumir um compromisso.',closure:'Escreva quais fatos verificaria, com quem e como mudariam seu compromisso. Compare as consequências e inclua a justificativa no entregável para revisão.'},
  value:{title:'Sustentar a proposta comercial com valor',reason:'Nesta decisão você escolheu solicitar um desconto ou apresentar uma expansão.',objective:'Comparar o compromisso comercial com a adoção, a capacidade e o valor de que o cliente precisa.',closure:'Explique as condições para desconto ou expansão, os riscos e uma verificação do valor. Inclua a alternativa descartada no entregável para revisão.'},
  recovery:{title:'Verificar a recuperação',reason:'Na revisão você escolheu reconhecer desvios e renegociar o compromisso.',objective:'Verificar como distinguiria uma recuperação observada de uma nova promessa.',closure:'Defina uma verificação, um responsável e o que faria se ela falhar. Compare com a alternativa e apresente o raciocínio para revisão.'},
  verification:{title:'Tornar verificável o risco pendente',reason:'Na revisão você escolheu manter o plano e documentar o risco pendente.',objective:'Comparar quando manter o plano e quando renegociá-lo com base em fatos verificáveis.',closure:'Explique o sinal que faria mudar o plano, quem o revisaria e o próximo passo. Compare com a alternativa e inclua no entregável para revisão.'},
 },
 fr:{
  scope:{title:'Vérifier avant de s’engager',reason:'À cette décision, vous avez choisi de promettre une date ou de proposer une formation avant d’en vérifier la pertinence.',objective:'Comparer une alternative qui examine le périmètre, l’objectif et les données manquantes avant de convenir d’un engagement.',closure:'Précisez les faits à vérifier, avec qui et leur effet sur votre engagement. Comparez les conséquences et incluez votre raisonnement dans le livrable à réviser.'},
  value:{title:'Appuyer la proposition commerciale sur la valeur',reason:'À cette décision, vous avez choisi de demander une remise ou de proposer une extension.',objective:'Comparer l’engagement commercial à l’adoption, à la capacité et à la valeur attendue par le client.',closure:'Expliquez les conditions d’une remise ou d’une extension, les risques et la vérification de la valeur. Incluez l’alternative écartée dans le livrable à réviser.'},
  recovery:{title:'Vérifier le rétablissement',reason:'Lors de la révision, vous avez choisi de reconnaître les écarts et de renégocier l’engagement.',objective:'Vérifier comment distinguer un rétablissement observé d’une nouvelle promesse.',closure:'Définissez une vérification, un responsable et la conduite à tenir en cas d’échec. Comparez avec l’alternative et soumettez votre raisonnement à révision.'},
  verification:{title:'Rendre vérifiable le risque restant',reason:'Lors de la révision, vous avez choisi de maintenir le plan et de documenter le risque restant.',objective:'Comparer quand maintenir le plan et quand le renégocier à partir de faits vérifiables.',closure:'Expliquez le signal qui ferait changer le plan, qui l’examinerait et l’étape suivante. Comparez avec l’alternative et incluez ce raisonnement dans le livrable à réviser.'},
 },
};

/** Versioned case rules, never a competency diagnosis or an academic assignment.
 * Only committed decisions of the completed original attempt enter this function.
 * Ordering follows the decision sequence; repeated choices in a retry add no cards.
 */
export function practiceActions(path:Journey):PracticeAction[]{
 if(!path.finished)throw Error('ATTEMPT_NOT_FINISHED');
 if(path.scenario!=='account-in-risk'||path.version!==1)return [];
 const selected=new Set<PracticeKind>(),actions:PracticeAction[]=[];
 for(const node of path.nodes){
  const d=node.decision;if(!d)continue;
  let id:PracticeKind|undefined;
  if((node.id==='request'&&d.choice==='promise')||(node.id==='findings'&&d.choice==='training'))id='scope';
  if((node.id==='coordination'&&d.choice==='discount')||(node.id==='commitment'&&d.choice==='expand'))id='value';
  if(node.id==='review'&&d.choice==='recover')id='recovery';
  if(node.id==='review'&&d.choice==='maintain')id='verification';
  if(id&&!selected.has(id)){
   selected.add(id);actions.push({id,sourceSequence:d.sequence,sourceNode:node.id,...texts.es[id],kind:'compare_alternative',status:'suggested',grantsIndependentEvidence:false});
  }
 }
 return actions.slice(0,3);
}
export function presentPracticeActions(actions:PracticeAction[],locale:Locale):PracticeAction[]{
 return actions.map(action=>({...action,...texts[locale][action.id]}));
}
