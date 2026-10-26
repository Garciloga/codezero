import 'server-only';
import {presentPracticeActions} from './practice-actions.ts';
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
} satisfies Texts;
type Texts=Record<Exclude<Locale,'es'>,{titles:Record<string,string>;choices:Record<string,string>}>;
const renewalScope={
 en:{titles:{brief:'The renewal is due in three weeks. Sales wants to expand the contract; the customer reports low adoption in one area.',meeting:'The customer asks for a discount and doubts the value for the low-adoption area.',terms:'You must agree on terms. Support confirms limited capacity next month.',close:'Wrap-up: explain the agreements, the risk you accepted and how you will verify adoption. Review required.'},
  choices:{'brief.evidence':'Review adoption by area and signed objectives before the meeting','brief.pitch':'Go straight to the expansion proposal','meeting.plan':'Propose an adoption plan with owners and a verification date','meeting.discount':'Grant the discount to secure the signature','meeting.defer':'Postpone the conversation until after the renewal','terms.conditional':'Renew the current scope with expansion conditional on verified adoption','terms.full':'Sign the full expansion with immediate delivery'}},
 pt:{titles:{brief:'A renovação vence em três semanas. Vendas quer ampliar o contrato; o cliente relata baixa adoção em uma área.',meeting:'O cliente pede um desconto e duvida do valor para a área com baixa adoção.',terms:'Você precisa acordar as condições. O suporte confirma capacidade limitada no próximo mês.',close:'Encerramento: explique os acordos, o risco que aceitou e como verificará a adoção. Requer revisão.'},
  choices:{'brief.evidence':'Revisar a adoção por área e os objetivos assinados antes da reunião','brief.pitch':'Levar diretamente a proposta de ampliação','meeting.plan':'Propor um plano de adoção com responsáveis e data de verificação','meeting.discount':'Conceder o desconto para garantir a assinatura','meeting.defer':'Adiar a conversa para depois da renovação','terms.conditional':'Renovar o escopo atual com ampliação condicionada à adoção verificada','terms.full':'Assinar a ampliação completa com entrega imediata'}},
 fr:{titles:{brief:'Le renouvellement arrive à échéance dans trois semaines. Les ventes veulent étendre le contrat ; le client signale une faible adoption dans un service.',meeting:'Le client demande une remise et doute de la valeur pour le service à faible adoption.',terms:'Vous devez convenir des conditions. Le support confirme une capacité limitée le mois prochain.',close:'Bilan : expliquez les accords, le risque accepté et comment vous vérifierez l’adoption. Révision requise.'},
  choices:{'brief.evidence':'Examiner l’adoption par service et les objectifs signés avant la réunion','brief.pitch':'Présenter directement la proposition d’extension','meeting.plan':'Proposer un plan d’adoption avec responsables et date de vérification','meeting.discount':'Accorder la remise pour obtenir la signature','meeting.defer':'Reporter la discussion après le renouvellement','terms.conditional':'Renouveler le périmètre actuel avec une extension conditionnée à l’adoption vérifiée','terms.full':'Signer l’extension complète avec livraison immédiate'}},
} satisfies Texts;
const registry:Record<string,Texts>={'account-in-risk:1':translations,'renewal-scope:1':renewalScope};
function textFor(scenario:string,version:number,locale:Exclude<Locale,'es'>){
 const set=registry[scenario+':'+version];if(!set)throw Error('SCENARIO_UNAVAILABLE');
 const texts=set[locale],title=(id:string)=>{const value=(texts.titles as Record<string,string>)[id];if(!value)throw Error('SCENARIO_UNAVAILABLE');return value;};
 const choice=(node:string,id:string)=>{const value=(texts.choices as Record<string,string>)[node+'.'+id];if(!value)throw Error('SCENARIO_UNAVAILABLE');return value;};
 const node=(value:JourneyNode):JourneyNode=>({...value,title:title(value.id),decision:value.decision?{...value.decision,label:choice(value.id,value.decision.choice)}:null});
 return {node,choice};
}
export function presentJourney<T extends Journey>(path:T,locale:Locale):T{
 if(locale==='es')return structuredClone(path);
 const texts=textFor(path.scenario,path.version,locale);
 return {...path,nodes:path.nodes.map(texts.node),choices:path.choices.map(option=>({...option,label:texts.choice(path.current,option.id)}))};
}
export function presentDebrief<T extends ReturnType<typeof debrief>>(data:T,locale:Locale):T{
 if(locale==='es')return structuredClone(data);
 const texts=textFor(data.scenario,data.version,locale);
 return {...data,decisions:data.decisions.map(texts.node),practiceActions:presentPracticeActions(data.practiceActions,locale)};
}
export function presentExploration<T extends ReturnType<typeof explore>>(data:T,locale:Locale):T{
 return {...data,journey:presentJourney(data.journey,locale)};
}
