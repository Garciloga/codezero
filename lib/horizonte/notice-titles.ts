/**
 * Títulos de los avisos que escribe el sistema. En la base se guardan en español; aquí se
 * traducen al leerlos. {x}, {y} y {z} son datos (nombre de un curso, documento, fecha) y nunca
 * se traducen. Los comunicados y mensajes redactados por personas no pasan por aquí.
 */
type Row=readonly [es:string,en:string,pt:string,fr:string];
const TITLES:readonly Row[]=[
 // Aprendizaje, soporte y mensajes
 ['Asignación próxima a vencer','Assignment due soon','Atribuição prestes a vencer','Affectation bientôt à échéance'],
 ['Nueva asignación','New assignment','Nova atribuição','Nouvelle affectation'],
 ['Nueva asignación: {x}','New assignment: {x}','Nova atribuição: {x}','Nouvelle affectation : {x}'],
 ['Tu entrega recibió revisión','Your submission was reviewed','Sua entrega foi revisada','Votre travail a été évalué'],
 ['Tu entrega fue revisada','Your submission was reviewed','Sua entrega foi revisada','Votre travail a été évalué'],
 ['Entrega pendiente de tu revisión','Submission awaiting your review','Entrega aguardando sua revisão','Travail en attente de votre évaluation'],
 ['Respuesta a tu ticket','Reply to your ticket','Resposta ao seu chamado','Réponse à votre ticket'],
 ['Nuevo mensaje de compañía','New company message','Nova mensagem da empresa','Nouveau message de l’entreprise'],
 ['Invitación a una compañía','Company invitation','Convite para uma empresa','Invitation à rejoindre une entreprise'],
 ['Caso semanal disponible','Weekly case available','Caso semanal disponível','Cas de la semaine disponible'],
 ['Continúa tu aprendizaje','Continue your learning','Continue seu aprendizado','Poursuivez votre apprentissage'],
 ['Te asignaron el curso «{x}»','You were assigned the course “{x}”','Você recebeu o curso “{x}”','Le cours « {x} » vous a été attribué'],
 ['Formación asignada: {x}','Assigned training: {x}','Formação atribuída: {x}','Formation attribuée : {x}'],
 ['Tienes formación asignada desde tu evaluación de desempeño','You have training assigned from your performance review','Você tem uma formação atribuída a partir da sua avaliação de desempenho','Une formation vous a été attribuée à la suite de votre évaluation de performance'],
 ['Tu práctica de Pulse de hoy está lista','Your Pulse practice for today is ready','Sua prática do Pulse de hoje está pronta','Votre exercice Pulse du jour est prêt'],
 ['Tu plan de incorporación 30/60/90 está listo','Your 30/60/90 onboarding plan is ready','Seu plano de integração 30/60/90 está pronto','Votre plan d’intégration 30/60/90 est prêt'],
 ['Tarea bloqueada: {x}','Blocked task: {x}','Tarefa bloqueada: {x}','Tâche bloquée : {x}'],
 ['Revisión vencida: {x}','Overdue review: {x}','Revisão vencida: {x}','Révision en retard : {x}'],
 ['Respondieron tu publicación','Someone replied to your post','Responderam à sua publicação','Quelqu’un a répondu à votre publication'],
 ['Recibiste la credencial interna «{x}»','You received the internal credential “{x}”','Você recebeu a credencial interna “{x}”','Vous avez reçu la certification interne « {x} »'],
 ['Tu credencial «{x}» vence pronto','Your credential “{x}” expires soon','Sua credencial “{x}” vence em breve','Votre certification « {x} » expire bientôt'],
 // Talleres y mentoría
 ['Tu taller «{x}» empieza pronto','Your workshop “{x}” starts soon','Seu workshop “{x}” começa em breve','Votre atelier « {x} » commence bientôt'],
 ['Tienes lugar en: {x}','You have a spot in: {x}','Você tem uma vaga em: {x}','Vous avez une place pour : {x}'],
 ['Mañana: {x}','Tomorrow: {x}','Amanhã: {x}','Demain : {x}'],
 ['Tu solicitud de mentoría cambió de estado','Your mentoring request changed status','Sua solicitação de mentoria mudou de status','Votre demande de mentorat a changé de statut'],
 ['Te propusieron una mentoría interna','You were offered internal mentoring','Propuseram a você uma mentoria interna','Un mentorat interne vous a été proposé'],
 ['Tienes una sesión de mentoría programada','You have a mentoring session scheduled','Você tem uma sessão de mentoria agendada','Vous avez une séance de mentorat prévue'],
 ['Tienes una conversación de desarrollo programada','You have a development conversation scheduled','Você tem uma conversa de desenvolvimento agendada','Vous avez un entretien de développement prévu'],
 // Desempeño y carrera
 ['Te pidieron feedback de desarrollo','You were asked for development feedback','Pediram a você um feedback de desenvolvimento','Un retour de développement vous a été demandé'],
 ['Te invitaron a un plan de desarrollo para un puesto clave','You were invited to a development plan for a key role','Você foi convidado para um plano de desenvolvimento para um cargo-chave','Vous êtes invité à un plan de développement pour un poste clé'],
 ['Tienes evaluaciones de desempeño pendientes: {x}','You have pending performance reviews: {x}','Você tem avaliações de desempenho pendentes: {x}','Vous avez des évaluations de performance en attente : {x}'],
 ['Tienes {x} evaluación(es) pendiente(s) en «{y}» (cierra el {z})','You have {x} pending review(s) in “{y}” (closes {z})','Você tem {x} avaliação(ões) pendente(s) em “{y}” (encerra em {z})','Vous avez {x} évaluation(s) en attente dans « {y} » (clôture le {z})'],
 ['Un objetivo de tu equipo espera aprobación','A goal from your team is awaiting approval','Um objetivo da sua equipe aguarda aprovação','Un objectif de votre équipe attend une approbation'],
 ['Un objetivo de tu equipo requiere seguimiento','A goal from your team needs follow-up','Um objetivo da sua equipe precisa de acompanhamento','Un objectif de votre équipe nécessite un suivi'],
 ['Nuevo comentario en un objetivo','New comment on a goal','Novo comentário em um objetivo','Nouveau commentaire sur un objectif'],
 ['Tu objetivo fue aprobado','Your goal was approved','Seu objetivo foi aprovado','Votre objectif a été approuvé'],
 ['Tu objetivo necesita cambios','Your goal needs changes','Seu objetivo precisa de ajustes','Votre objectif doit être modifié'],
 ['Tu objetivo se marcó como cumplido','Your goal was marked as completed','Seu objetivo foi marcado como concluído','Votre objectif a été marqué comme atteint'],
 ['Un objetivo de tu plan está vencido','A goal in your plan is overdue','Um objetivo do seu plano está vencido','Un objectif de votre plan est en retard'],
 ['Un objetivo de tu plan vence pronto','A goal in your plan is due soon','Um objetivo do seu plano vence em breve','Un objectif de votre plan arrive bientôt à échéance'],
 // Ausencias
 ['Tu solicitud de ausencia fue aprobada','Your time off request was approved','Sua solicitação de ausência foi aprovada','Votre demande d’absence a été approuvée'],
 ['Tu solicitud de ausencia fue rechazada','Your time off request was rejected','Sua solicitação de ausência foi recusada','Votre demande d’absence a été refusée'],
 ['Tu solicitud avanzó a otra etapa de revisión','Your request moved to the next review stage','Sua solicitação avançou para outra etapa de revisão','Votre demande est passée à une autre étape de validation'],
 ['Tu solicitud de ausencia tiene otro responsable','Your time off request has a new approver','Sua solicitação de ausência tem outro responsável','Votre demande d’absence a un nouveau responsable'],
 ['Tienes una solicitud de ausencia por revisar','You have a time off request to review','Você tem uma solicitação de ausência para revisar','Vous avez une demande d’absence à examiner'],
 ['Te asignaron una solicitud de ausencia pendiente','You were assigned a pending time off request','Você recebeu uma solicitação de ausência pendente','Une demande d’absence en attente vous a été attribuée'],
 ['RR. HH.: solicitud de ausencia pendiente','HR: pending time off request','RH: solicitação de ausência pendente','RH : demande d’absence en attente'],
 ['Se modificó un turno relacionado con tu ausencia aprobada','A shift related to your approved time off was changed','Um turno relacionado à sua ausência aprovada foi alterado','Un horaire lié à votre absence approuvée a été modifié'],
 ['Una propuesta de cambio de turno necesita revisión','A shift change proposal needs review','Uma proposta de mudança de turno precisa de revisão','Une proposition de changement d’horaire doit être examinée'],
 // Asistencia y horas extra
 ['Horas extra pendientes de aprobación','Overtime awaiting approval','Horas extras aguardando aprovação','Heures supplémentaires en attente d’approbation'],
 ['Tu solicitud de horas extra se autorizó automáticamente','Your overtime request was approved automatically','Sua solicitação de horas extras foi autorizada automaticamente','Votre demande d’heures supplémentaires a été autorisée automatiquement'],
 ['Tus horas extra fueron aprobadas','Your overtime was approved','Suas horas extras foram aprovadas','Vos heures supplémentaires ont été approuvées'],
 ['Tu solicitud de horas extra fue rechazada','Your overtime request was rejected','Sua solicitação de horas extras foi recusada','Votre demande d’heures supplémentaires a été refusée'],
 ['Empleado alcanzó o superó el tope semanal de horas extra','An employee reached or exceeded the weekly overtime limit','Um funcionário atingiu ou ultrapassou o limite semanal de horas extras','Un employé a atteint ou dépassé le plafond hebdomadaire d’heures supplémentaires'],
 ['Empleado cerca del tope semanal de horas extra','An employee is close to the weekly overtime limit','Um funcionário está perto do limite semanal de horas extras','Un employé approche du plafond hebdomadaire d’heures supplémentaires'],
 ['Fichaje provisional: comprobar presencia','Provisional clock-in: check attendance in person','Registro provisório: verificar presença','Pointage provisoire : présence à vérifier'],
 ['Intento de fichaje sin verificación de presencia','Clock-in attempt without presence verification','Tentativa de registro sem verificação de presença','Tentative de pointage sans vérification de présence'],
 // Documentos y firmas
 ['Te pidieron una firma: {x}','Your signature was requested: {x}','Pediram sua assinatura: {x}','Votre signature est demandée : {x}'],
 ['Te pidieron confirmar un documento: {x}','You were asked to confirm a document: {x}','Pediram que você confirme um documento: {x}','On vous demande de confirmer un document : {x}'],
 ['Documento firmado: {x}','Document signed: {x}','Documento assinado: {x}','Document signé : {x}'],
 ['Recibo confirmado: {x}','Receipt confirmed: {x}','Recebimento confirmado: {x}','Réception confirmée : {x}'],
 ['No se firmó a tiempo: {x}','Not signed on time: {x}','Não foi assinado a tempo: {x}','Non signé à temps : {x}'],
 ['Firma pendiente: {x}','Signature pending: {x}','Assinatura pendente: {x}','Signature en attente : {x}'],
 ['Acuse pendiente: {x}','Acknowledgment pending: {x}','Confirmação pendente: {x}','Accusé de réception en attente : {x}'],
 ['Vencido · Firma pendiente: {x}','Overdue · Signature pending: {x}','Vencido · Assinatura pendente: {x}','En retard · Signature en attente : {x}'],
 ['Vencido · Acuse pendiente: {x}','Overdue · Acknowledgment pending: {x}','Vencido · Confirmação pendente: {x}','En retard · Accusé de réception en attente : {x}'],
 ['Vence hoy · Firma pendiente: {x}','Due today · Signature pending: {x}','Vence hoje · Assinatura pendente: {x}','Échéance aujourd’hui · Signature en attente : {x}'],
 ['Vence hoy · Acuse pendiente: {x}','Due today · Acknowledgment pending: {x}','Vence hoje · Confirmação pendente: {x}','Échéance aujourd’hui · Accusé de réception en attente : {x}'],
 ['Vence pronto · Firma pendiente: {x}','Due soon · Signature pending: {x}','Vence em breve · Assinatura pendente: {x}','Échéance proche · Signature en attente : {x}'],
 ['Vence pronto · Acuse pendiente: {x}','Due soon · Acknowledgment pending: {x}','Vence em breve · Confirmação pendente: {x}','Échéance proche · Accusé de réception en attente : {x}'],
 // Operación de Garciloga
 ['Nueva solicitud: {x}','New request: {x}','Nova solicitação: {x}','Nouvelle demande : {x}'],
 ['Nuevo prospecto: {x}','New lead: {x}','Novo lead: {x}','Nouveau prospect : {x}'],
 ['Finanzas: {x} aviso abierto','Finance: {x} open alert','Finanças: {x} alerta aberto','Finances : {x} alerte ouverte'],
 ['Finanzas: {x} avisos abiertos','Finance: {x} open alerts','Finanças: {x} alertas abertos','Finances : {x} alertes ouvertes'],
];
const COLUMN:Record<string,1|2|3>={en:1,pt:2,fr:3};
const exact=new Map(TITLES.filter(row=>!row[0].includes('{')).map(row=>[row[0],row]));
const patterns=TITLES.filter(row=>row[0].includes('{')).map(row=>({row,
 match:new RegExp('^'+row[0].replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{([xyz])\}/g,'(?<$1>.+)')+'$','su')}));

/** Devuelve el título en el idioma pedido; si no lo conoce, lo deja como está. */
export function systemNoticeTitle(title:string,locale:string):string{
 const column=COLUMN[locale];if(!column)return title;
 const known=exact.get(title);if(known)return known[column];
 for(const {row,match} of patterns){
  const found=match.exec(title);
  if(found)return row[column].replace(/\{([xyz])\}/g,(_,name:string)=>found.groups?.[name]??'');
 }
 return title;
}

/** Categoría, estado y botón de cada tarjeta de aviso. */
const CARD:readonly Row[]=[
 ['Asignaciones','Assignments','Atribuições','Affectations'],
 ['Revisiones','Reviews','Revisões','Évaluations'],
 ['Casos semanales','Weekly cases','Casos semanais','Cas de la semaine'],
 ['Invitaciones','Invitations','Convites','Invitations'],
 ['Respuestas de soporte','Support replies','Respostas do suporte','Réponses du support'],
 ['Mensajes de compañía','Company messages','Mensagens da empresa','Messages de l’entreprise'],
 ['Mentorías','Mentoring','Mentorias','Mentorat'],
 ['Novedades','What’s new','Novidades','Nouveautés'],
 ['Avisos operativos','Operational notices','Avisos operacionais','Avis opérationnels'],
 ['Talleres guiados','Guided workshops','Workshops guiados','Ateliers guidés'],
 ['Leído','Read','Lido','Lu'],
 ['Sin leer','Unread','Não lido','Non lu'],
 ['Marcar leído','Mark as read','Marcar como lido','Marquer comme lu'],
];
const card=new Map(CARD.map(row=>[row[0],row]));
export const noticeCardText=(text:string,locale:string)=>card.get(text)?.[COLUMN[locale]??0]??text;
