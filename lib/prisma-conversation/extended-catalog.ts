import type {Conversation} from './model.ts';
const T=(es:string,en:string,pt:string,fr:string)=>({es,en,pt,fr});
/** Original, deterministic decision simulations. Every choice is replayed by the canonical
 * Prisma causal engine; they are simulations, never official employee ratings. */
export const CONTRACT_NEGOTIATION:Conversation={
 id:'conv_contract_negotiation',version:1,start:'open',
 title:T('Negociación bajo presión','Negotiation under pressure','Negociação sob pressão','Négociation sous pression'),
 brief:T('Una compradora pide una rebaja de último momento antes de firmar un acuerdo. Cada concesión puede afectar el futuro.',
 'A buyer demands a last-minute discount before signing. Your concessions affect future rounds.',
 'Uma compradora pede desconto antes de assinar. Concessões mudam os próximos encontros.',
 'Une acheteuse demande une remise avant signature. Vos concessions affectent la suite.'),
 cast:[{id:'buyer',name:'Camila',role:'client'},{id:'chief',name:'Álex',role:'supervisor'}],
 initial:{trust:55,budget:75,risk:35,capacity:60},
 turns:[
 {id:'open',speaker:'buyer',line:T('Si no bajas 20 % hoy, firmaremos con alguien más.','If you cannot cut 20% today, we will sign elsewhere.','Sem 20% de desconto hoje, vamos assinar com outro fornecedor.','Sans 20 % de remise aujourd’hui, nous signerons ailleurs.'),
 hint:T('Explora condiciones, no prometas descuentos irreversibles.','Explore terms, not irreversible concessions.','Investigue condições antes de conceder.','Explorez les conditions avant de céder.'),
 replies:[
 {id:'ask_value',next:'terms',delta:{trust:7,risk:-5},signals:{negotiation:1,diagnosis:1},text:T('¿Qué resultado necesita asegurar para justificar la inversión?','Which outcome would justify the investment for you?','Que resultado justificaria o investimento?','Quel résultat justifierait votre investissement ?'),feedback:T('Averiguaste el valor buscado sin regalar margen.','You explored value before surrendering margin.','Você explorou o valor antes do desconto.','Vous avez exploré la valeur avant de céder.')},
 {id:'grant_discount',next:'terms',delta:{trust:3,budget:-25,risk:15},later:[{at:'final',delta:{budget:-10},text:T('El descuento se convierte en la nueva referencia de compras.','Your discount becomes the buyer’s future baseline.','O desconto vira referência para futuras compras.','La remise devient la référence pour les prochains contrats.')}],signals:{negotiation:-1},text:T('Acepto 20 % menos sin condiciones.','I accept 20% off without conditions.','Aceito 20% sem condições.','J’accepte 20 % sans condition.')},feedback:T('Concediste valor sin contraprestación.','You gave away value without a tradeoff.','Você cedeu sem contrapartida.','Vous avez concédé sans contrepartie.')},
 {id:'ultimatum',next:'terms',delta:{trust:-13,risk:10},signals:{communication:-1},text:T('Es nuestro precio, tómalo o déjalo.','Our price is final. Take it or leave it.','Esse é o preço, aceite ou não.','C’est notre prix, à prendre ou à laisser.')},feedback:T('El ultimátum cerró opciones de acuerdo.','An ultimatum narrowed negotiation options.','O ultimato reduziu as possibilidades.','L’ultimatum a réduit les options.')}
 ]},
 {id:'terms',speaker:'buyer',line:T('Entonces, ¿cómo haríamos que el contrato funcione para ambos?','How would we make this agreement work for both sides?','Como fazemos o contrato funcionar para ambos?','Comment rendre le contrat intéressant pour chacun ?'),
 memory:[{chose:'grant_discount',text:T('Muy bien, además del 20 %, quiero prioridad absoluta de soporte.','Besides that 20%, I also want first-priority support.','Além dos 20%, quero prioridade total no suporte.','En plus des 20 %, je veux le support prioritaire.')},
 {chose:'ultimatum',text:T('Tu respuesta me preocupa. ¿Habrá flexibilidad cuando algo falle?','Your answer worries me. Will there be flexibility if things fail?','Sua resposta preocupa. Haverá flexibilidade?','Votre réponse m’inquiète. Y aura-t-il de la souplesse ?')}],
 replies:[
 {id:'trade_terms',next:'final',delta:{trust:10,budget:5,risk:-10},signals:{negotiation:1,planning:1},text:T('Propongo un piloto con criterios y descuento condicionado a volumen.','Let us try a measurable pilot with volume-based pricing.','Proponho piloto medido e desconto por volume.','Proposons un pilote mesuré et une remise liée au volume.')},feedback:T('Vinculaste la concesión a un compromiso verificable.','You tied terms to a measurable commitment.','Você ligou condições a compromissos mensuráveis.','Vous avez lié les conditions à un engagement mesurable.')},
 {id:'promise_anything',next:'final',delta:{trust:-6,budget:-20,capacity:-15,risk:20},signals:{planning:-1,negotiation:-1},text:T('Garantizo todo lo que pidas desde hoy.','I guarantee everything you ask starting today.','Garanto tudo que pedir hoje.','Je garantis tout ce que vous demandez dès aujourd’hui.')},feedback:T('Sobreprometer crea obligaciones que el equipo quizá no cumpla.','Overpromising creates obligations the team may not fulfill.','Prometer demais cria riscos de entrega.','Surpromettre crée des obligations difficiles à tenir.')}
 ]},
 {id:'final',speaker:'chief',terminal:true,line:T('Prepararemos un resumen escrito con compromisos y riesgos.','We will prepare a written summary of commitments and risks.','Prepararemos um resumo de compromissos e riscos.','Nous préparerons un résumé des engagements et des risques.'),memory:[
 {chose:'trade_terms',text:T('La propuesta con condiciones se revisará como piloto.','The conditional proposal will be reviewed as a pilot.','A proposta condicionada será revisada como piloto.','La proposition conditionnelle sera examinée comme pilote.')},
 {chose:'promise_anything',text:T('Hay promesas sin capacidad confirmada que debemos corregir.','We must fix promises made without validated capacity.','Precisamos corrigir promessas sem capacidade comprovada.','Nous devons corriger les engagements sans capacité vérifiée.')}
 ],replies:[]}
 ]};
export const CUSTOMER_ESCALATION:Conversation={
 id:'conv_customer_escalation',version:1,start:'open',
 title:T('Cliente molesto y escalamiento','Upset customer escalation','Cliente irritado e escalonamento','Client mécontent et escalade'),
 brief:T('Un incidente afecta a clientes y los equipos discrepan sobre la causa. Debes comunicar sin inventar certezas.',
 'An incident affects customers and teams disagree on its cause. Communicate without inventing certainty.',
 'Um incidente afeta clientes e as equipes discordam da causa. Comunique com transparência.',
 'Un incident affecte des clients et les équipes divergent sur la cause. Communiquez sans certitude inventée.'),
 cast:[{id:'client',name:'Daniela',role:'client'},{id:'peer',name:'Rui',role:'peer'}],
 initial:{trust:42,budget:80,risk:66,capacity:55},
 turns:[
 {id:'open',speaker:'client',line:T('Llevo dos días esperando solución. ¿Por qué nadie responde?','I have waited two days for a fix. Why is no one responding?','Espero solução há dois dias. Por que ninguém responde?','J’attends une solution depuis deux jours. Pourquoi aucun retour ?'),
 replies:[
 {id:'own_impact',next:'internal',delta:{trust:10,risk:-5},signals:{deescalation:1,communication:1},text:T('Entiendo el impacto. Confirmaré el estado y te daré una actualización en una hora.','I understand the impact. I will confirm status and update you in an hour.','Entendo o impacto. Confirmarei o estado e avisarei em uma hora.','Je comprends l’impact. Je vérifierai le statut et vous informerai dans une heure.')},feedback:T('Validaste la frustración y ofreciste seguimiento verificable.','You acknowledged the concern and set a clear update.','Você validou a frustração e propôs acompanhamento.','Vous avez reconnu la frustration et fixé un suivi.')},
 {id:'blame_peer',next:'internal',delta:{trust:-15,risk:10},signals:{collaboration:-1},text:T('Es culpa de otro equipo, no puedo hacer nada.','It is another team’s fault. I cannot help.','É culpa de outra equipe, não posso ajudar.','C’est la faute d’une autre équipe. Je ne peux rien faire.')},feedback:T('Culpar a otros destruye confianza y dificulta la coordinación.','Blaming others damages trust and coordination.','Culpar os outros reduz confiança e colaboração.','Accuser les autres nuit à la confiance et à la coordination.')},
 {id:'false_fix',next:'internal',delta:{trust:5,risk:18},later:[{at:'final',delta:{trust:-20,risk:10},text:T('La falsa certeza se descubre durante el seguimiento.','The unsupported promise is uncovered in the follow-up.','A promessa sem base aparece no acompanhamento.','La promesse infondée apparaît lors du suivi.')}],signals:{diagnosis:-1},text:T('Está resuelto, no hay riesgo.','It is fixed, there is no risk.','Está resolvido, sem riscos.','Tout est réglé, aucun risque.')},feedback:T('Afirmaste algo que aún no había sido verificado.','You claimed a resolution without evidence.','Você afirmou uma solução sem verificação.','Vous avez annoncé une résolution sans preuve.')}
 ]},
 {id:'internal',speaker:'peer',line:T('Tenemos hipótesis, pero todavía no sabemos cuál es la causa.','We have hypotheses, but not a confirmed cause.','Temos hipóteses, mas a causa não está confirmada.','Nous avons des hypothèses, mais aucune cause confirmée.'),
 memory:[{chose:'blame_peer',text:T('El cliente dice que lo culpaste a nuestro equipo. Ahora necesitamos reconstruir la confianza.','The customer says you blamed our team. We need to rebuild trust.','O cliente disse que você nos culpou. Precisamos recuperar a confiança.','Le client dit que vous nous avez accusés. Il faut rétablir la confiance.')}],
 replies:[
 {id:'joint_triage',next:'final',delta:{trust:10,risk:-15,capacity:-5},signals:{collaboration:1,prioritization:1},text:T('Armemos un diagnóstico conjunto, un responsable y un horario de actualización.','Let us triage together with one owner and a public update time.','Vamos diagnosticar juntos com responsável e horário de atualização.','Faisons un diagnostic commun avec responsable et horaire de suivi.')},feedback:T('Acordaste responsabilidad, evidencia y tiempo de respuesta.','You agreed on ownership, evidence and a next update.','Você definiu responsabilidade, evidência e acompanhamento.','Vous avez défini un responsable, des preuves et un suivi.')},
 {id:'hide_uncertainty',next:'final',delta:{trust:-7,risk:15},signals:{documentation:-1},text:T('No digamos que desconocemos la causa, esperemos sin avisar.','Do not mention uncertainty. Just wait without updating them.','Não fale da incerteza. Vamos esperar sem avisar.','Ne mentionnons pas l’incertitude. Attendons sans prévenir.')},feedback:T('Ocultar incertidumbre impide decisiones informadas.','Hiding uncertainty prevents informed decisions.','Esconder incerteza impede decisões informadas.','Masquer l’incertitude empêche des décisions éclairées.')}
 ]},
 {id:'final',speaker:'client',terminal:true,line:T('Espero el reporte del incidente y el siguiente paso confirmado.','I expect a written incident report and a confirmed next step.','Espero o relatório do incidente e um próximo passo confirmado.','J’attends le rapport d’incident et une prochaine étape confirmée.'),replies:[]}
 ]};
export const LEADERSHIP_CONFLICT:Conversation={
 id:'conv_leadership_conflict',version:1,start:'open',
 title:T('Conflicto y liderazgo','Leadership conflict','Conflito e liderança','Conflit et leadership'),
 brief:T('Dos compañeros discrepan sobre una prioridad y el equipo necesita una decisión justa.',
 'Two colleagues disagree about priorities; the team needs a fair decision.',
 'Dois colegas discordam das prioridades e a equipe precisa decidir.',
 'Deux collègues contestent les priorités, et l’équipe attend une décision équitable.'),
 cast:[{id:'peer',name:'Nora',role:'peer'},{id:'supervisor',name:'Elías',role:'supervisor'}],
 initial:{trust:53,budget:90,risk:40,capacity:65},
 turns:[
 {id:'open',speaker:'peer',line:T('Prometiste ayudarme, pero ahora nos piden otro proyecto urgente. Siempre termino sin recursos.','You promised to help, but now another urgent project arrived. I never get the resources.','Você prometeu ajudar, mas chegou outro projeto urgente. Nunca tenho recursos.','Tu avais promis de m’aider, mais un nouveau projet urgent arrive. Je manque toujours de moyens.'),
 replies:[
 {id:'listen',next:'decision',delta:{trust:10,risk:-5},signals:{communication:1,collaboration:1},text:T('Escucho tu preocupación. Revisemos capacidad y compromisos antes de decidir.','I hear your concern. Let us review capacity and commitments before deciding.','Entendo sua preocupação. Vamos revisar capacidade e compromissos.','J’entends ton inquiétude. Regardons la capacité et les engagements.')},feedback:T('Buscaste contexto antes de arbitrar.','You gathered context before making a call.','Você buscou contexto antes de decidir.','Vous avez recueilli le contexte avant de trancher.')},
 {id:'order',next:'decision',delta:{trust:-16,risk:10},signals:{collaboration:-1},text:T('Hazlo sin discutir, la prioridad la decido yo.','Do it without debate. I decide priorities.','Faça sem discutir, eu decido as prioridades.','Fais-le sans discuter. Je décide des priorités.')},feedback:T('Una orden sin criterios erosiona confianza.','A command without clear criteria undermines trust.','Uma ordem sem critérios reduz a confiança.','Un ordre sans critères mine la confiance.')},
 {id:'promise_everything',next:'decision',delta:{trust:5,capacity:-15,risk:15},signals:{planning:-1},text:T('Tranquilos, haremos los dos proyectos sin cambiar fechas.','No worries. We will do both projects without changing deadlines.','Vamos fazer ambos sem mudar prazos.','Nous ferons les deux sans changer les délais.')},feedback:T('Ignorar capacidad crea sobrecarga futura.','Ignoring capacity creates future overload.','Ignorar capacidade gera sobrecarga futura.','Ignorer la capacité crée une surcharge future.')}
 ]},
 {id:'decision',speaker:'supervisor',line:T('Quiero una recomendación concreta con riesgos y responsables.','I need a specific proposal with risks and owners.','Preciso de uma proposta com riscos e responsáveis.','Je veux une proposition avec risques et responsables.'),
 memory:[{chose:'order',text:T('El equipo está molesto por la orden. ¿Cómo recuperarás confianza?','The team is upset by your command. How will you rebuild trust?','A equipe ficou abalada. Como recuperará a confiança?','L’équipe a mal pris ton ordre. Comment rétablir la confiance ?')}],
 replies:[
 {id:'replan',next:'final',delta:{trust:11,risk:-12,capacity:8},signals:{prioritization:1,planning:1},text:T('Propongo cambiar el alcance y confirmar un responsable por compromiso.','I propose re-scoping work and confirming an owner for each commitment.','Proponho ajustar escopo e definir responsáveis.','Je propose de revoir le périmètre et de désigner des responsables.')},feedback:T('Hiciste explícitos los intercambios y responsables.','You made tradeoffs and ownership clear.','Você explicitou compromissos e responsáveis.','Vous avez explicité les arbitrages et les responsabilités.')},
 {id:'hide_risks',next:'final',delta:{risk:20,capacity:-10,trust:-8},signals:{documentation:-1,planning:-1},text:T('Los dos estarán listos. No hace falta documentar riesgos.','Both will be ready. No need to document risks.','Ambos ficarão prontos. Não precisamos registrar riscos.','Les deux seront prêts. Inutile de documenter les risques.')},feedback:T('Sin riesgos visibles, el equipo no puede anticipar bloqueos.','Without visible risks, the team cannot prepare.','Sem riscos visíveis, a equipe não se prepara.','Sans risques visibles, l’équipe ne peut se préparer.')}
 ]},
 {id:'final',speaker:'peer',terminal:true,line:T('Gracias por explicar los criterios. Revisemos el resultado en la próxima reunión.','Thanks for explaining the criteria. Let us review the outcome next time.','Obrigado por explicar os critérios. Vamos revisar depois.','Merci pour les critères. Faisons un point lors de la prochaine réunion.'),memory:[{chose:'order',text:T('Sigo preocupada por cómo se tomó la decisión.','I remain concerned by how the decision was made.','Ainda me preocupa como a decisão foi tomada.','Je reste inquiète de la manière dont la décision a été prise.')}],replies:[]}
 ]};
export const EXTENDED_CONVERSATIONS:readonly Conversation[]=[CONTRACT_NEGOTIATION,CUSTOMER_ESCALATION,LEADERSHIP_CONFLICT];
