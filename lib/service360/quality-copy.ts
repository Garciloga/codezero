export const QUALITY_CRITERIA = ["clarity", "resolution", "protocol"] as const;
export const DEFAULT_QUALITY_WEIGHTS = { clarity_weight: 40, resolution_weight: 40, protocol_weight: 20, revision: 1, criteria: {} };

export type QualityCriterionText = Partial<Record<(typeof QUALITY_CRITERIA)[number], { label: string; guidance: string }>>;

export const QUALITY_WEIGHT_COPY = {
  es: { title: "Ponderación de Calidad", label: "Nombre personalizado", guidance: "Guía de puntuación", instructions: "Indica porcentajes enteros que sumen 100. Se aplican a las revisiones futuras.", save: "Guardar ponderación" },
  en: { title: "Quality weights", label: "Custom label", guidance: "Scoring guidance", instructions: "Enter whole percentages that add up to 100. They apply to future reviews.", save: "Save weights" },
  pt: { title: "Pesos de Qualidade", label: "Nome personalizado", guidance: "Orientação de pontuação", instructions: "Informe porcentagens inteiras que somem 100. Eles se aplicam às avaliações futuras.", save: "Salvar pesos" },
  fr: { title: "Pondération de la qualité", label: "Nom personnalisé", guidance: "Consigne de notation", instructions: "Saisissez des pourcentages entiers dont le total est de 100. Ils s’appliquent aux futures évaluations.", save: "Enregistrer la pondération" },
} as const;

export const QUALITY_COPY = {
  es: { approve: "Aprobar revisión", approved: "Revisión aprobada", awaitingApproval: "Pendiente de aprobación", title: "Calidad de atención", rubric: "Formulario v1", clarity: "Claridad", resolution: "Resolución", protocol: "Protocolo", scale: "0 = deficiente, 4 = excelente", save: "Registrar revisión", saved: "Revisión registrada", training: "Formación recomendada", ticketRevision: "Revisión del ticket", practice: { clarity: "Practicar comunicación", resolution: "Practicar resolución", protocol: "Practicar protocolo y escalamiento" } },
  en: { approve: "Approve review", approved: "Review approved", awaitingApproval: "Awaiting approval", title: "Service quality", rubric: "Form v1", clarity: "Clarity", resolution: "Resolution", protocol: "Protocol", scale: "0 = poor, 4 = excellent", save: "Record review", saved: "Review recorded", training: "Recommended training", ticketRevision: "Ticket revision", practice: { clarity: "Practice communication", resolution: "Practice resolution", protocol: "Practice protocol and escalation" } },
  pt: { approve: "Aprovar revisão", approved: "Revisão aprovada", awaitingApproval: "Aguardando aprovação", title: "Qualidade do atendimento", rubric: "Formulário v1", clarity: "Clareza", resolution: "Resolução", protocol: "Protocolo", scale: "0 = ruim, 4 = excelente", save: "Registrar revisão", saved: "Revisão registrada", training: "Formação recomendada", ticketRevision: "Revisão do chamado", practice: { clarity: "Praticar comunicação", resolution: "Praticar resolução", protocol: "Praticar protocolo e escalonamento" } },
  fr: { approve: "Approuver l’évaluation", approved: "Évaluation approuvée", awaitingApproval: "En attente d’approbation", title: "Qualité du service", rubric: "Formulaire v1", clarity: "Clarté", resolution: "Résolution", protocol: "Protocole", scale: "0 = insuffisant, 4 = excellent", save: "Enregistrer l’évaluation", saved: "Évaluation enregistrée", training: "Formation recommandée", ticketRevision: "Version du ticket", practice: { clarity: "Pratiquer la communication", resolution: "Pratiquer la résolution", protocol: "Pratiquer le protocole et l’escalade" } },
} as const;
