import type {Locale} from './shared';
import type {ApplicationStatus, MissionError, MissionStage, RubricCriterion} from '../evolution/mission-market';
import {challengeCopy} from './challenge-bank.ts';

type NewMissionError = Exclude<MissionError, keyof ReturnType<typeof challengeCopy>['errors']>;
export type MissionCopy = {
  eyebrow: string; title: string; intro: string; internal: string; noOrg: string; mine: string; myApplications: string; open: string; manage: string; empty: string;
  competencies: string; requirements: string; realContext: string; due: string; noDue: string; seats: string;
  challengeStatus: Record<'draft' | 'open' | 'closed', string>;
  stages: Record<MissionStage, string>; stageHelp: Record<MissionStage, string>;
  rubricTitle: string; rubric: Record<RubricCriterion, string>; rubricNote: string;
  motivation: string; apply: string; withdrawApplication: string; applied: string; declinedNote: string; participating: string; limitHint: string;
  applicationStatuses: Record<ApplicationStatus, string>;
  create: string; fTitle: string; fBrief: string; fRequirements: string; fContext: string; fActivity: string; fCompetencies: string; fMax: string; fDue: string; fMode: string;
  modeApply: string; modeInvite: string; save: string; publish: string; close: string;
  applicants: string; noApplicants: string; select: string; decline: string; applicantSummary: string; participants: string; acceptDelivery: string; reviewRubric: string;
  practice: string; career: string; challengesLink: string; evidence: string;
  notIncluded: string;
  done: Record<string, string>; errors: Record<MissionError, string>;
};
type Source = Omit<MissionCopy, 'errors'> & {errors: Record<NewMissionError, string>};

const sources: Record<Locale, Source> = {
  es: {
    eyebrow: 'GARCILOGA · MISIONES', title: 'Mercado interno de misiones',
    intro: 'Trabajo real, corto y con rúbrica dentro de tu organización. Solicita una misión, hazla y genera evidencia que una persona pueda validar.',
    internal: 'Solo para personas de tu organización. No es una bolsa de empleo ni un curso.',
    noOrg: 'El mercado de misiones aparece cuando perteneces a una organización.', mine: 'Mis misiones', myApplications: 'Mis solicitudes', open: 'Misiones abiertas',
    manage: 'Gestionar misiones', empty: 'No hay misiones abiertas por ahora.', competencies: 'Competencias', requirements: 'Requisitos', realContext: 'Contexto del trabajo real',
    due: 'Fecha límite', noDue: 'Sin fecha límite', seats: '{0} lugares disponibles', challengeStatus: {draft: 'Borrador', open: 'Abierta', closed: 'Cerrada'},
    stages: {not_started: 'Sin entrega', presented: 'Evidencia presentada', completed: 'Misión completada', validated: 'Evidencia validada'},
    stageHelp: {not_started: 'Aún no hay entrega.', presented: 'El entregable existe y puede revisarse. Todavía no cuenta como competencia.',
      completed: 'El trabajo fue aceptado. Es actividad, no competencia demostrada.', validated: 'Una persona autorizada la revisó con rúbrica, sin errores críticos y con todas las competencias en 3 o más.'},
    rubricTitle: 'Rúbrica de evidencia (escala 0–4)',
    rubric: {deliverable_quality: 'Calidad del entregable', objective_met: 'Cumplimiento del objetivo', competency_applied: 'Aplicación de competencias', demonstrated_impact: 'Impacto demostrado',
      documentation_quality: 'Calidad de la documentación', verifiable_evidence: 'Evidencia verificable'},
    rubricNote: 'Un error crítico impide validar. La retroalimentación mínima es de 40 caracteres y quien revisa nunca es quien ejecuta.',
    motivation: 'Por qué quieres esta misión (10 a 500 caracteres)', apply: 'Solicitar misión', withdrawApplication: 'Retirar solicitud', applied: 'Solicitud enviada',
    declinedNote: 'Tu solicitud no fue elegida.', participating: 'Ya participas', limitHint: 'Puedes tener hasta 2 misiones activas a la vez.',
    applicationStatuses: {pending: 'Pendiente', selected: 'Elegida', declined: 'No elegida', withdrawn: 'Retirada'},
    create: 'Crear misión', fTitle: 'Título', fBrief: 'Descripción', fRequirements: 'Requisitos (opcional)', fContext: 'Contexto del trabajo real (sin datos de clientes ni personales)',
    fActivity: 'Entregable de la Academia', fCompetencies: 'Competencias que trabaja', fMax: 'Máximo de participantes', fDue: 'Fecha límite (opcional)', fMode: 'Cómo se une la gente',
    modeApply: 'Solicitud: las personas piden la misión y tú eliges', modeInvite: 'Invitación: tú invitas a las personas', save: 'Guardar', publish: 'Publicar misión', close: 'Cerrar misión',
    applicants: 'Solicitudes', noApplicants: 'Sin solicitudes por ahora.', select: 'Elegir', decline: 'Rechazar', applicantSummary: '{0} pendientes · {1} elegidas · {2} rechazadas',
    participants: 'Participantes y entregas', acceptDelivery: 'Aceptar entrega como trabajo', reviewRubric: 'Revisar con rúbrica',
    practice: 'Abrir el entregable', career: 'Ver en Mi carrera', challengesLink: 'Ver el Banco de retos',
    evidence: 'Una misión completada no es una competencia demostrada: para figurar como validada, una persona autorizada debe revisar tu entrega con rúbrica, sin errores críticos y con todas las competencias en 3 o más. Evita incluir datos personales o de clientes en tus entregas.',
    notIncluded: 'El Mercado de misiones está incluido en el asiento base Enterprise. Tu organización todavía no lo tiene habilitado.',
    done: {save: 'Misión guardada.', open: 'Misión publicada.', close: 'Misión cerrada.', apply: 'Solicitud enviada.', withdraw_application: 'Solicitud retirada.', decide: 'Decisión registrada.', accept_delivery: 'Entrega aceptada como trabajo.'},
    errors: {MISSION_NOT_ACCEPTING_APPLICATIONS: 'Esta misión no recibe solicitudes: se une por invitación.', MISSION_ALREADY_PARTICIPATING: 'Ya participas en esta misión.',
      MISSION_ACTIVE_LIMIT: 'Alcanzaste el máximo de 2 misiones activas. Completa una para solicitar otra.', MISSION_TOO_MANY_APPLICATIONS: 'Tienes demasiadas solicitudes pendientes. Espera una respuesta o retira alguna.',
      MISSION_ALREADY_APPLIED: 'Ya enviaste una solicitud para esta misión.', MISSION_APPLICATION_DECLINED: 'Tu solicitud para esta misión no fue elegida.', INVALID_MISSION_APPLICATION: 'Revisa la solicitud: el texto debe tener entre 10 y 500 caracteres.',
      INVALID_MISSION_TRANSITION: 'Esta solicitud ya no admite ese cambio.', MISSION_MODE_LOCKED: 'La modalidad no puede cambiar después de publicar la misión.', INVALID_MISSION_INPUT: 'Revisa los datos de la misión.',
      SELF_ACCEPT_FORBIDDEN: 'No puedes aceptar tu propia entrega.', MISSION_NO_DELIVERY: 'Aún no hay una entrega posterior a la asignación.', MISSION_ALREADY_ACCEPTED: 'Esta entrega ya fue aceptada.', MISSION_MODULE_NOT_INCLUDED: 'Tu organización no tiene habilitado el Mercado de misiones.'},
  },
  en: {
    eyebrow: 'GARCILOGA · MISSIONS', title: 'Internal mission market',
    intro: 'Real, short work with a rubric inside your organization. Apply for a mission, do it, and produce evidence a person can validate.',
    internal: 'Only for people in your organization. It is not a job board or a course.',
    noOrg: 'The mission market appears when you belong to an organization.', mine: 'My missions', myApplications: 'My applications', open: 'Open missions',
    manage: 'Manage missions', empty: 'There are no open missions right now.', competencies: 'Competencies', requirements: 'Requirements', realContext: 'Real-work context',
    due: 'Deadline', noDue: 'No deadline', seats: '{0} seats available', challengeStatus: {draft: 'Draft', open: 'Open', closed: 'Closed'},
    stages: {not_started: 'No submission', presented: 'Evidence presented', completed: 'Mission completed', validated: 'Evidence validated'},
    stageHelp: {not_started: 'There is no submission yet.', presented: 'The deliverable exists and can be reviewed. It does not count as competence yet.',
      completed: 'The work was accepted. It is activity, not demonstrated competence.', validated: 'An authorized person reviewed it with the rubric, no critical errors and every competency at 3 or above.'},
    rubricTitle: 'Evidence rubric (0–4 scale)',
    rubric: {deliverable_quality: 'Deliverable quality', objective_met: 'Objective met', competency_applied: 'Competencies applied', demonstrated_impact: 'Demonstrated impact',
      documentation_quality: 'Documentation quality', verifiable_evidence: 'Verifiable evidence'},
    rubricNote: 'A critical error prevents validation. Feedback must be at least 40 characters and the reviewer is never the person who did the work.',
    motivation: 'Why you want this mission (10 to 500 characters)', apply: 'Apply for mission', withdrawApplication: 'Withdraw application', applied: 'Application sent',
    declinedNote: 'Your application was not selected.', participating: 'You are participating', limitHint: 'You can have up to 2 active missions at a time.',
    applicationStatuses: {pending: 'Pending', selected: 'Selected', declined: 'Not selected', withdrawn: 'Withdrawn'},
    create: 'Create mission', fTitle: 'Title', fBrief: 'Description', fRequirements: 'Requirements (optional)', fContext: 'Real-work context (no client or personal data)',
    fActivity: 'Academy deliverable', fCompetencies: 'Competencies it develops', fMax: 'Maximum participants', fDue: 'Deadline (optional)', fMode: 'How people join',
    modeApply: 'Application: people ask for the mission and you choose', modeInvite: 'Invitation: you invite people', save: 'Save', publish: 'Publish mission', close: 'Close mission',
    applicants: 'Applications', noApplicants: 'No applications yet.', select: 'Select', decline: 'Decline', applicantSummary: '{0} pending · {1} selected · {2} declined',
    participants: 'Participants and deliverables', acceptDelivery: 'Accept delivery as work', reviewRubric: 'Review with rubric',
    practice: 'Open the deliverable', career: 'View in My career', challengesLink: 'View the Challenge bank',
    evidence: 'A completed mission is not demonstrated competence: to show as validated, an authorized person must review your delivery with the rubric, no critical errors and every competency at 3 or above. Avoid including personal or client data in your deliveries.',
    notIncluded: 'The mission market is included in the Enterprise base seat. Your organization does not have it enabled yet.',
    done: {save: 'Mission saved.', open: 'Mission published.', close: 'Mission closed.', apply: 'Application sent.', withdraw_application: 'Application withdrawn.', decide: 'Decision recorded.', accept_delivery: 'Delivery accepted as work.'},
    errors: {MISSION_NOT_ACCEPTING_APPLICATIONS: 'This mission does not take applications: people join by invitation.', MISSION_ALREADY_PARTICIPATING: 'You are already participating in this mission.',
      MISSION_ACTIVE_LIMIT: 'You reached the maximum of 2 active missions. Complete one to apply for another.', MISSION_TOO_MANY_APPLICATIONS: 'You have too many pending applications. Wait for a reply or withdraw one.',
      MISSION_ALREADY_APPLIED: 'You already applied for this mission.', MISSION_APPLICATION_DECLINED: 'Your application for this mission was not selected.', INVALID_MISSION_APPLICATION: 'Check the application: the text must be between 10 and 500 characters.',
      INVALID_MISSION_TRANSITION: 'This application no longer allows that change.', MISSION_MODE_LOCKED: 'The mode cannot change after the mission is published.', INVALID_MISSION_INPUT: 'Check the mission details.',
      SELF_ACCEPT_FORBIDDEN: 'You cannot accept your own delivery.', MISSION_NO_DELIVERY: 'There is no delivery made after the assignment yet.', MISSION_ALREADY_ACCEPTED: 'This delivery was already accepted.', MISSION_MODULE_NOT_INCLUDED: 'Your organization does not have the mission market enabled.'},
  },
  pt: {
    eyebrow: 'GARCILOGA · MISSÕES', title: 'Mercado interno de missões',
    intro: 'Trabalho real, curto e com rubrica dentro da sua organização. Solicite uma missão, execute-a e gere evidências que uma pessoa possa validar.',
    internal: 'Somente para pessoas da sua organização. Não é um portal de vagas nem um curso.',
    noOrg: 'O mercado de missões aparece quando você pertence a uma organização.', mine: 'Minhas missões', myApplications: 'Minhas solicitações', open: 'Missões abertas',
    manage: 'Gerenciar missões', empty: 'Não há missões abertas no momento.', competencies: 'Competências', requirements: 'Requisitos', realContext: 'Contexto do trabalho real',
    due: 'Prazo', noDue: 'Sem prazo', seats: '{0} vagas disponíveis', challengeStatus: {draft: 'Rascunho', open: 'Aberta', closed: 'Encerrada'},
    stages: {not_started: 'Sem entrega', presented: 'Evidência apresentada', completed: 'Missão concluída', validated: 'Evidência validada'},
    stageHelp: {not_started: 'Ainda não há entrega.', presented: 'A entrega existe e pode ser revisada. Ainda não conta como competência.',
      completed: 'O trabalho foi aceito. É atividade, não competência demonstrada.', validated: 'Uma pessoa autorizada revisou com a rubrica, sem erros críticos e com todas as competências em 3 ou mais.'},
    rubricTitle: 'Rubrica de evidência (escala 0–4)',
    rubric: {deliverable_quality: 'Qualidade da entrega', objective_met: 'Cumprimento do objetivo', competency_applied: 'Aplicação de competências', demonstrated_impact: 'Impacto demonstrado',
      documentation_quality: 'Qualidade da documentação', verifiable_evidence: 'Evidência verificável'},
    rubricNote: 'Um erro crítico impede a validação. O feedback mínimo é de 40 caracteres e quem revisa nunca é quem executa.',
    motivation: 'Por que você quer esta missão (10 a 500 caracteres)', apply: 'Solicitar missão', withdrawApplication: 'Retirar solicitação', applied: 'Solicitação enviada',
    declinedNote: 'Sua solicitação não foi escolhida.', participating: 'Você já participa', limitHint: 'Você pode ter até 2 missões ativas ao mesmo tempo.',
    applicationStatuses: {pending: 'Pendente', selected: 'Escolhida', declined: 'Não escolhida', withdrawn: 'Retirada'},
    create: 'Criar missão', fTitle: 'Título', fBrief: 'Descrição', fRequirements: 'Requisitos (opcional)', fContext: 'Contexto do trabalho real (sem dados de clientes nem pessoais)',
    fActivity: 'Entrega da Academia', fCompetencies: 'Competências trabalhadas', fMax: 'Máximo de participantes', fDue: 'Prazo (opcional)', fMode: 'Como as pessoas entram',
    modeApply: 'Solicitação: as pessoas pedem a missão e você escolhe', modeInvite: 'Convite: você convida as pessoas', save: 'Salvar', publish: 'Publicar missão', close: 'Encerrar missão',
    applicants: 'Solicitações', noApplicants: 'Sem solicitações por enquanto.', select: 'Escolher', decline: 'Recusar', applicantSummary: '{0} pendentes · {1} escolhidas · {2} recusadas',
    participants: 'Participantes e entregas', acceptDelivery: 'Aceitar entrega como trabalho', reviewRubric: 'Revisar com rubrica',
    practice: 'Abrir a entrega', career: 'Ver em Minha carreira', challengesLink: 'Ver o Banco de desafios',
    evidence: 'Uma missão concluída não é competência demonstrada: para aparecer como validada, uma pessoa autorizada deve revisar sua entrega com a rubrica, sem erros críticos e com todas as competências em 3 ou mais. Evite incluir dados pessoais ou de clientes nas suas entregas.',
    notIncluded: 'O mercado de missões está incluído no assento base Enterprise. Sua organização ainda não o tem habilitado.',
    done: {save: 'Missão salva.', open: 'Missão publicada.', close: 'Missão encerrada.', apply: 'Solicitação enviada.', withdraw_application: 'Solicitação retirada.', decide: 'Decisão registrada.', accept_delivery: 'Entrega aceita como trabalho.'},
    errors: {MISSION_NOT_ACCEPTING_APPLICATIONS: 'Esta missão não recebe solicitações: a entrada é por convite.', MISSION_ALREADY_PARTICIPATING: 'Você já participa desta missão.',
      MISSION_ACTIVE_LIMIT: 'Você atingiu o máximo de 2 missões ativas. Conclua uma para solicitar outra.', MISSION_TOO_MANY_APPLICATIONS: 'Você tem muitas solicitações pendentes. Aguarde uma resposta ou retire alguma.',
      MISSION_ALREADY_APPLIED: 'Você já enviou uma solicitação para esta missão.', MISSION_APPLICATION_DECLINED: 'Sua solicitação para esta missão não foi escolhida.', INVALID_MISSION_APPLICATION: 'Revise a solicitação: o texto deve ter entre 10 e 500 caracteres.',
      INVALID_MISSION_TRANSITION: 'Esta solicitação não admite mais essa alteração.', MISSION_MODE_LOCKED: 'A modalidade não pode mudar depois que a missão é publicada.', INVALID_MISSION_INPUT: 'Revise os dados da missão.',
      SELF_ACCEPT_FORBIDDEN: 'Você não pode aceitar a sua própria entrega.', MISSION_NO_DELIVERY: 'Ainda não há uma entrega posterior à atribuição.', MISSION_ALREADY_ACCEPTED: 'Esta entrega já foi aceita.', MISSION_MODULE_NOT_INCLUDED: 'Sua organização não tem o mercado de missões habilitado.'},
  },
  fr: {
    eyebrow: 'GARCILOGA · MISSIONS', title: 'Marché interne de missions',
    intro: 'Un travail réel, court et évalué par grille au sein de votre organisation. Demandez une mission, réalisez-la et produisez une preuve qu’une personne peut valider.',
    internal: 'Réservé aux personnes de votre organisation. Ce n’est ni un site d’emploi ni un cours.',
    noOrg: 'Le marché de missions apparaît lorsque vous appartenez à une organisation.', mine: 'Mes missions', myApplications: 'Mes demandes', open: 'Missions ouvertes',
    manage: 'Gérer les missions', empty: 'Aucune mission ouverte pour le moment.', competencies: 'Compétences', requirements: 'Exigences', realContext: 'Contexte du travail réel',
    due: 'Échéance', noDue: 'Sans échéance', seats: '{0} places disponibles', challengeStatus: {draft: 'Brouillon', open: 'Ouverte', closed: 'Clôturée'},
    stages: {not_started: 'Aucune remise', presented: 'Preuve présentée', completed: 'Mission terminée', validated: 'Preuve validée'},
    stageHelp: {not_started: 'Il n’y a pas encore de remise.', presented: 'Le livrable existe et peut être révisé. Il ne compte pas encore comme compétence.',
      completed: 'Le travail a été accepté. C’est de l’activité, pas une compétence démontrée.', validated: 'Une personne autorisée l’a révisée avec la grille, sans erreur critique et avec toutes les compétences à 3 ou plus.'},
    rubricTitle: 'Grille de preuve (échelle 0–4)',
    rubric: {deliverable_quality: 'Qualité du livrable', objective_met: 'Atteinte de l’objectif', competency_applied: 'Application des compétences', demonstrated_impact: 'Impact démontré',
      documentation_quality: 'Qualité de la documentation', verifiable_evidence: 'Preuve vérifiable'},
    rubricNote: 'Une erreur critique empêche la validation. Le retour doit faire au moins 40 caractères et la personne qui révise n’est jamais celle qui a réalisé le travail.',
    motivation: 'Pourquoi vous voulez cette mission (10 à 500 caractères)', apply: 'Demander la mission', withdrawApplication: 'Retirer la demande', applied: 'Demande envoyée',
    declinedNote: 'Votre demande n’a pas été retenue.', participating: 'Vous participez déjà', limitHint: 'Vous pouvez avoir jusqu’à 2 missions actives à la fois.',
    applicationStatuses: {pending: 'En attente', selected: 'Retenue', declined: 'Non retenue', withdrawn: 'Retirée'},
    create: 'Créer une mission', fTitle: 'Titre', fBrief: 'Description', fRequirements: 'Exigences (facultatif)', fContext: 'Contexte du travail réel (sans données clients ni personnelles)',
    fActivity: 'Livrable de l’Académie', fCompetencies: 'Compétences travaillées', fMax: 'Nombre maximal de participants', fDue: 'Échéance (facultatif)', fMode: 'Comment les personnes rejoignent',
    modeApply: 'Demande : les personnes demandent la mission et vous choisissez', modeInvite: 'Invitation : vous invitez les personnes', save: 'Enregistrer', publish: 'Publier la mission', close: 'Clôturer la mission',
    applicants: 'Demandes', noApplicants: 'Aucune demande pour le moment.', select: 'Retenir', decline: 'Refuser', applicantSummary: '{0} en attente · {1} retenues · {2} refusées',
    participants: 'Participants et livrables', acceptDelivery: 'Accepter la remise comme travail', reviewRubric: 'Réviser avec la grille',
    practice: 'Ouvrir le livrable', career: 'Voir dans Ma carrière', challengesLink: 'Voir la banque de défis',
    evidence: 'Une mission terminée n’est pas une compétence démontrée : pour apparaître comme validée, une personne autorisée doit réviser votre remise avec la grille, sans erreur critique et avec toutes les compétences à 3 ou plus. Évitez d’inclure des données personnelles ou clients dans vos remises.',
    notIncluded: 'Le marché de missions est inclus dans le siège de base Enterprise. Votre organisation ne l’a pas encore activé.',
    done: {save: 'Mission enregistrée.', open: 'Mission publiée.', close: 'Mission clôturée.', apply: 'Demande envoyée.', withdraw_application: 'Demande retirée.', decide: 'Décision enregistrée.', accept_delivery: 'Remise acceptée comme travail.'},
    errors: {MISSION_NOT_ACCEPTING_APPLICATIONS: 'Cette mission ne reçoit pas de demandes : on la rejoint sur invitation.', MISSION_ALREADY_PARTICIPATING: 'Vous participez déjà à cette mission.',
      MISSION_ACTIVE_LIMIT: 'Vous avez atteint le maximum de 2 missions actives. Terminez-en une pour en demander une autre.', MISSION_TOO_MANY_APPLICATIONS: 'Vous avez trop de demandes en attente. Attendez une réponse ou retirez-en une.',
      MISSION_ALREADY_APPLIED: 'Vous avez déjà envoyé une demande pour cette mission.', MISSION_APPLICATION_DECLINED: 'Votre demande pour cette mission n’a pas été retenue.', INVALID_MISSION_APPLICATION: 'Vérifiez la demande : le texte doit comporter entre 10 et 500 caractères.',
      INVALID_MISSION_TRANSITION: 'Cette demande n’admet plus ce changement.', MISSION_MODE_LOCKED: 'Le mode ne peut plus changer une fois la mission publiée.', INVALID_MISSION_INPUT: 'Vérifiez les données de la mission.',
      SELF_ACCEPT_FORBIDDEN: 'Vous ne pouvez pas accepter votre propre remise.', MISSION_NO_DELIVERY: 'Il n’y a pas encore de remise postérieure à l’affectation.', MISSION_ALREADY_ACCEPTED: 'Cette remise a déjà été acceptée.', MISSION_MODULE_NOT_INCLUDED: 'Votre organisation n’a pas activé le marché de missions.'},
  },
};

export function missionCopy(locale: Locale): MissionCopy {
  const s = sources[locale];
  return {...s, errors: {...challengeCopy(locale).errors, ...s.errors}};
}
