import 'server-only';
import {presentPracticeActions} from './practice-actions.ts';
import type {ComparisonPresentation} from './comparison-presentation';
import type {Locale} from '../localization/shared';
import type {Journey,JourneyNode,debrief,explore} from './retrospective';
/** Narrative translations stay on the server. Shipping this registry to a client
 * would reveal scenes the participant has not reached. */
const translations={
 en:{
  titles:{request:'The customer wants a resolution date before renewing. The scope is still unknown.',findings:'Usage dropped after a change of ownership; no technical fault has been confirmed.',coordination:'Support needs an example; the customer needs to regain value. Team capacity is limited.',commitment:'You need to communicate a commitment. The date depends on confirming capacity and scope.',review:'It is time to review the commitment. Compare resources, risks and trust with the initial state.',close:'Wrap-up: explain what you investigated, which commitment you changed and how you would verify the outcome. Review required.'},
  choices:{'request.investigate':'Check usage, history and owners before committing to a date','request.promise':'Promise an immediate date to reassure the customer','request.escalate':'Escalate the impact and ask for help to validate scope','findings.ask':'Interview the new owner and verify their objective','findings.training':'Propose a training session and validate its relevance afterwards','coordination.scope':'Agree on the objective, owner and verification before setting a deadline','coordination.discount':'Request approval for a discount as a temporary measure','commitment.check':'Check capacity and agree on a date conditional on verification','commitment.expand':'Present an expansion now and address adoption later','review.recover':'Acknowledge deviations, renegotiate and define a verification step','review.maintain':'Keep the plan and document the outstanding risk'},
 },
 pt:{
  titles:{request:'O cliente pede uma data de solução antes de renovar. O escopo ainda é desconhecido.',findings:'O uso caiu após uma troca de responsáveis; não há falha técnica confirmada.',coordination:'O suporte precisa de um exemplo; o cliente precisa recuperar valor. A capacidade da equipe é limitada.',commitment:'Você precisa comunicar um compromisso. A data depende de confirmar capacidade e escopo.',review:'Chegou a revisão do compromisso. Compare recursos, riscos e confiança com o estado inicial.',close:'Encerramento: explique o que investigou, qual compromisso alterou e como verificaria o resultado. Requer revisão.'},
  choices:{'request.investigate':'Consultar uso, histórico e responsáveis antes de assumir uma data','request.promise':'Prometer uma data imediata para tranquilizar o cliente','request.escalate':'Escalar o impacto e pedir apoio para validar o escopo','findings.ask':'Entrevistar o novo responsável e verificar seu objetivo','findings.training':'Propor uma formação e validar sua pertinência depois','coordination.scope':'Acordar objetivo, responsável e verificação antes de definir o prazo','coordination.discount':'Solicitar aprovação de um desconto como medida temporária','commitment.check':'Revisar a capacidade e acordar uma data condicionada à verificação','commitment.expand':'Apresentar uma expansão agora e deixar a adoção para depois','review.recover':'Reconhecer desvios, renegociar e definir uma verificação','review.maintain':'Manter o plano e documentar o risco pendente'},
 },
 fr:{
  titles:{request:'Le client demande une date de résolution avant de renouveler. Le périmètre reste inconnu.',findings:'L’utilisation a baissé après un changement de responsables ; aucune panne technique n’est confirmée.',coordination:'Le support a besoin d’un exemple ; le client doit retrouver de la valeur. La capacité de l’équipe est limitée.',commitment:'Vous devez communiquer un engagement. La date dépend de la confirmation de la capacité et du périmètre.',review:'L’heure est venue de revoir l’engagement. Comparez les ressources, les risques et la confiance à l’état initial.',close:'Bilan : expliquez vos recherches, l’engagement modifié et la façon de vérifier le résultat. Révision requise.'},
  choices:{'request.investigate':'Consulter l’utilisation, l’historique et les responsables avant de fixer une date','request.promise':'Promettre une date immédiate pour rassurer le client','request.escalate':'Signaler l’impact et demander de l’aide pour valider le périmètre','findings.ask':'Interroger le nouveau responsable et vérifier son objectif','findings.training':'Proposer une formation et vérifier sa pertinence ensuite','coordination.scope':'Convenir de l’objectif, du responsable et de la vérification avant de fixer le délai','coordination.discount':'Demander l’autorisation d’une remise temporaire','commitment.check':'Vérifier la capacité et convenir d’une date sous réserve de vérification','commitment.expand':'Proposer une extension maintenant et traiter l’adoption ensuite','review.recover':'Reconnaître les écarts, renégocier et définir une vérification','review.maintain':'Maintenir le plan et documenter le risque restant'},
 },
} satisfies Record<Exclude<Locale,'es'>,{titles:Record<string,string>;choices:Record<string,string>}>;
function textFor(scenario:string,version:number,locale:Exclude<Locale,'es'>){
 if(scenario!=='account-in-risk'||version!==1)throw Error('SCENARIO_UNAVAILABLE');
 const texts=translations[locale],title=(id:string)=>{const value=(texts.titles as Record<string,string>)[id];if(!value)throw Error('SCENARIO_UNAVAILABLE');return value;};
 const choice=(node:string,id:string)=>{const value=(texts.choices as Record<string,string>)[node+'.'+id];if(!value)throw Error('SCENARIO_UNAVAILABLE');return value;};
 const node=(value:JourneyNode):JourneyNode=>({...value,title:title(value.id),decision:value.decision?{...value.decision,label:choice(value.id,value.decision.choice)}:null});
 return {node,choice,title};
}
export function presentJourney<T extends Journey>(path:T,locale:Locale):T{
 if(locale==='es'||path.scenario!=='account-in-risk'||path.version!==1)return structuredClone(path);
 const texts=textFor(path.scenario,path.version,locale);
 return {...path,nodes:path.nodes.map(texts.node),choices:path.choices.map(option=>({...option,label:texts.choice(path.current,option.id)}))};
}
export function presentDebrief<T extends ReturnType<typeof debrief>>(data:T,locale:Locale):T{
 if(locale==='es'||data.scenario!=='account-in-risk'||data.version!==1)return structuredClone(data);
 const texts=textFor(data.scenario,data.version,locale);
 return {...data,decisions:data.decisions.map(texts.node),practiceActions:presentPracticeActions(data.practiceActions,locale)};
}
export function presentExploration<T extends ReturnType<typeof explore>>(data:T,locale:Locale):T{
 return {...data,journey:presentJourney(data.journey,locale)};
}

/** Localize only nodes already present in the authorized redacted comparison. */
export function presentComparison<T extends ComparisonPresentation>(data:T,locale:Locale):T{
 if(locale==='es'||data.scenario!=='account-in-risk'||data.version!==1)return structuredClone(data);
 const texts=textFor(data.scenario,data.version,locale);
 return {...data,nodes:data.nodes.map(row=>({...row,title:texts.title(row.node),
  left:row.left?{...row.left,label:texts.choice(row.node,row.left.choice)}:null,
  right:row.right?{...row.right,label:texts.choice(row.node,row.right.choice)}:null,
 }))};
}
