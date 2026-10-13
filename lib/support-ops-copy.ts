import type {Locale} from './localization/shared';

// Dedicated copies for the sandbox operator console; no dynamic user text is translated.
const es = {
  title:'Mesa de soporte', subtitle:'Ciclo completo de tickets · entorno de prueba',
  back:'Volver a administración', tickets:'Tickets', all:'Todos', open:'Abiertos',
  in_progress:'En curso', waiting_user:'Esperando al usuario', resolved:'Resueltos',
  closed:'Cerrados', low:'Baja', normal:'Normal', high:'Alta', urgent:'Urgente',
  status:'Estado', priority:'Prioridad', assigned:'Responsable', unassigned:'Sin asignar',
  subject:'Asunto', customer:'Usuario', category:'Categoría', created:'Creado',
  updated:'Actualizado', first_response:'Primera respuesta', resolution:'Resolución',
  response_due:'Límite interno primera respuesta', resolution_due:'Límite interno resolución',
  overdue:'Vencido', pending:'Pendiente', total:'Total de la bandeja',
  empty:'No hay tickets con este filtro.', detail:'Abrir ticket', conversation:'Conversación',
  events:'Historial', internal_notes:'Notas internas (no visibles para el usuario)',
  assign:'Asignar agente', priority_action:'Cambiar prioridad', transition:'Cambiar estado',
  reply:'Responder al usuario', resolution_action:'Resolver con explicación',
  close:'Cerrar caso resuelto', reopen:'Reabrir caso', note:'Agregar nota interna',
  save:'Guardar', send:'Enviar', body:'Mensaje', agent:'Soporte', user:'Usuario',
  no_messages:'Sin mensajes.', no_notes:'Sin notas.', error:'No fue posible guardar el cambio.',
  invalid:'Acción inválida o transición no permitida.', success:'Cambio guardado.',
  sandbox:'Función disponible únicamente en sandbox; no modifica producción.',
  selected:'Todos los estados', response_sla:'Objetivo interno: no representa una garantía contractual.',
  reopened:'Reaperturas', resolution_summary:'Resumen de resolución',
};
type OpsCopy = Record<keyof typeof es,string>;
const en:OpsCopy = {
  title:'Support desk',subtitle:'Complete ticket lifecycle · test environment',
  back:'Back to administration',tickets:'Tickets',all:'All',open:'Open',
  in_progress:'In progress',waiting_user:'Waiting for customer',resolved:'Resolved',
  closed:'Closed',low:'Low',normal:'Normal',high:'High',urgent:'Urgent',
  status:'Status',priority:'Priority',assigned:'Assigned agent',unassigned:'Unassigned',
  subject:'Subject',customer:'Customer',category:'Category',created:'Created',
  updated:'Updated',first_response:'First response',resolution:'Resolution',
  response_due:'Internal first-response deadline',resolution_due:'Internal resolution deadline',
  overdue:'Overdue',pending:'Pending',total:'Queue total',
  empty:'No tickets match this filter.',detail:'Open ticket',conversation:'Conversation',
  events:'History',internal_notes:'Internal notes (hidden from customer)',
  assign:'Assign agent',priority_action:'Change priority',transition:'Change status',
  reply:'Reply to customer',resolution_action:'Resolve with explanation',
  close:'Close resolved ticket',reopen:'Reopen ticket',note:'Add internal note',
  save:'Save',send:'Send',body:'Message',agent:'Support',user:'Customer',
  no_messages:'No messages.',no_notes:'No notes.',error:'Could not save this change.',
  invalid:'Invalid action or transition.',success:'Change saved.',
  sandbox:'Only available in sandbox; production remains unchanged.',
  selected:'All statuses',response_sla:'Internal goal, not a contractual guarantee.',
  reopened:'Reopens',resolution_summary:'Resolution summary',
};
const pt:OpsCopy = {
  title:'Central de suporte',subtitle:'Ciclo completo de tickets · ambiente de testes',
  back:'Voltar à administração',tickets:'Tickets',all:'Todos',open:'Abertos',
  in_progress:'Em andamento',waiting_user:'Aguardando o usuário',resolved:'Resolvidos',
  closed:'Fechados',low:'Baixa',normal:'Normal',high:'Alta',urgent:'Urgente',
  status:'Estado',priority:'Prioridade',assigned:'Responsável',unassigned:'Não atribuído',
  subject:'Assunto',customer:'Usuário',category:'Categoria',created:'Criado',
  updated:'Atualizado',first_response:'Primeira resposta',resolution:'Resolução',
  response_due:'Prazo interno da primeira resposta',resolution_due:'Prazo interno de resolução',
  overdue:'Atrasado',pending:'Pendente',total:'Total da fila',
  empty:'Nenhum ticket com este filtro.',detail:'Abrir ticket',conversation:'Conversa',
  events:'Histórico',internal_notes:'Notas internas (ocultas ao usuário)',
  assign:'Atribuir agente',priority_action:'Alterar prioridade',transition:'Alterar estado',
  reply:'Responder ao usuário',resolution_action:'Resolver com explicação',
  close:'Fechar ticket resolvido',reopen:'Reabrir ticket',note:'Adicionar nota interna',
  save:'Salvar',send:'Enviar',body:'Mensagem',agent:'Suporte',user:'Usuário',
  no_messages:'Sem mensagens.',no_notes:'Sem notas.',error:'Não foi possível salvar.',
  invalid:'Ação ou transição inválida.',success:'Alteração salva.',
  sandbox:'Disponível apenas em sandbox; produção não é alterada.',
  selected:'Todos os estados',response_sla:'Meta interna, não uma garantia contratual.',
  reopened:'Reaberturas',resolution_summary:'Resumo da resolução',
};
const fr:OpsCopy = {
  title:'Centre de support',subtitle:'Cycle complet des tickets · environnement de test',
  back:'Retour à l’administration',tickets:'Tickets',all:'Tous',open:'Ouverts',
  in_progress:'En cours',waiting_user:'En attente du client',resolved:'Résolus',
  closed:'Fermés',low:'Faible',normal:'Normale',high:'Élevée',urgent:'Urgente',
  status:'Statut',priority:'Priorité',assigned:'Responsable',unassigned:'Non attribué',
  subject:'Objet',customer:'Client',category:'Catégorie',created:'Créé',
  updated:'Mis à jour',first_response:'Première réponse',resolution:'Résolution',
  response_due:'Échéance interne première réponse',resolution_due:'Échéance interne résolution',
  overdue:'En retard',pending:'En attente',total:'Total de la file',
  empty:'Aucun ticket pour ce filtre.',detail:'Ouvrir le ticket',conversation:'Conversation',
  events:'Historique',internal_notes:'Notes internes (invisibles pour le client)',
  assign:'Attribuer un agent',priority_action:'Changer la priorité',transition:'Changer le statut',
  reply:'Répondre au client',resolution_action:'Résoudre avec explication',
  close:'Fermer un ticket résolu',reopen:'Rouvrir le ticket',note:'Ajouter une note interne',
  save:'Enregistrer',send:'Envoyer',body:'Message',agent:'Support',user:'Client',
  no_messages:'Aucun message.',no_notes:'Aucune note.',error:'Impossible d’enregistrer.',
  invalid:'Action ou transition invalide.',success:'Modification enregistrée.',
  sandbox:'Disponible uniquement en sandbox ; la production reste inchangée.',
  selected:'Tous les statuts',response_sla:'Objectif interne, sans garantie contractuelle.',
  reopened:'Réouvertures',resolution_summary:'Résumé de résolution',
};
const messages = {es,en,pt,fr};
export function supportOpsCopy(locale:Locale):OpsCopy {return messages[locale] ?? es;}
export const ticketStatuses=['open','in_progress','waiting_user','resolved','closed'] as const;
export const ticketPriorities=['low','normal','high','urgent'] as const;

const eventLabels = {
 es:{created:'Ticket creado',status_changed:'Cambio de estado',priority_changed:'Cambio de prioridad',
      assigned:'Agente asignado',unassigned:'Agente retirado',customer_replied:'Respuesta del usuario',agent_replied:'Respuesta de soporte'},
 en:{created:'Ticket created',status_changed:'Status changed',priority_changed:'Priority changed',
      assigned:'Agent assigned',unassigned:'Agent unassigned',customer_replied:'Customer replied',agent_replied:'Support replied'},
 pt:{created:'Ticket criado',status_changed:'Estado alterado',priority_changed:'Prioridade alterada',
      assigned:'Agente atribuído',unassigned:'Agente removido',customer_replied:'Resposta do usuário',agent_replied:'Resposta do suporte'},
 fr:{created:'Ticket créé',status_changed:'Statut modifié',priority_changed:'Priorité modifiée',
      assigned:'Agent affecté',unassigned:'Agent retiré',customer_replied:'Réponse du client',agent_replied:'Réponse du support'}
};
export function supportEventLabel(locale:Locale,type:string){
 const dictionary:eventLabelsType=eventLabels[locale]??eventLabels.es;
 return dictionary[type as keyof eventLabelsType]??type;
}
type eventLabelsType=Record<keyof typeof eventLabels.es,string>;
