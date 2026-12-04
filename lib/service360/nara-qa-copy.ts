export const NARA_QA_COPY = {
  es: {
    title: "Sugerencia de Nara", note: "Puntuación orientativa calculada sobre las respuestas enviadas. Elige tú cada puntuación antes de registrar la revisión.", noReply: "Nara necesita al menos una respuesta del agente para sugerir puntuaciones.",
    reasons: { readableLength: "Extensión adecuada", tooShort: "Respuesta muy breve", tooLong: "Respuesta muy extensa", longSentences: "Frases muy largas", shouting: "Mayúsculas o signos excesivos", resolvedStatus: "Ticket resuelto o cerrado", openStatus: "Ticket aún abierto", addressesTopic: "Responde al tema del cliente", nextSteps: "Indica acciones o próximos pasos", noReply: "Sin respuestas", greeting: "Saludo", closing: "Despedida", empathy: "Muestra empatía", missingEmpathy: "Falta empatía ante un cliente molesto", sensitiveRequest: "Pide datos sensibles" },
  },
  en: {
    title: "Nara suggestion", note: "Indicative score based on the replies sent. Choose each score yourself before recording the review.", noReply: "Nara needs at least one agent reply to suggest scores.",
    reasons: { readableLength: "Appropriate length", tooShort: "Very short reply", tooLong: "Very long reply", longSentences: "Very long sentences", shouting: "Excessive capitals or punctuation", resolvedStatus: "Ticket resolved or closed", openStatus: "Ticket still open", addressesTopic: "Addresses the customer’s topic", nextSteps: "States actions or next steps", noReply: "No replies", greeting: "Greeting", closing: "Sign-off", empathy: "Shows empathy", missingEmpathy: "Lacks empathy with an upset customer", sensitiveRequest: "Asks for sensitive data" },
  },
  pt: {
    title: "Sugestão da Nara", note: "Pontuação indicativa calculada com base nas respostas enviadas. Escolha você cada pontuação antes de registrar a revisão.", noReply: "A Nara precisa de pelo menos uma resposta do agente para sugerir pontuações.",
    reasons: { readableLength: "Extensão adequada", tooShort: "Resposta muito curta", tooLong: "Resposta muito longa", longSentences: "Frases muito longas", shouting: "Maiúsculas ou pontuação excessivas", resolvedStatus: "Ticket resolvido ou fechado", openStatus: "Ticket ainda aberto", addressesTopic: "Responde ao tema do cliente", nextSteps: "Indica ações ou próximos passos", noReply: "Sem respostas", greeting: "Saudação", closing: "Despedida", empathy: "Demonstra empatia", missingEmpathy: "Falta empatia com um cliente insatisfeito", sensitiveRequest: "Pede dados sensíveis" },
  },
  fr: {
    title: "Suggestion de Nara", note: "Note indicative calculée à partir des réponses envoyées. Choisissez vous-même chaque note avant d’enregistrer l’évaluation.", noReply: "Nara a besoin d’au moins une réponse de l’agent pour suggérer des notes.",
    reasons: { readableLength: "Longueur adaptée", tooShort: "Réponse très courte", tooLong: "Réponse très longue", longSentences: "Phrases très longues", shouting: "Majuscules ou ponctuation excessives", resolvedStatus: "Ticket résolu ou fermé", openStatus: "Ticket encore ouvert", addressesTopic: "Répond au sujet du client", nextSteps: "Indique des actions ou les prochaines étapes", noReply: "Aucune réponse", greeting: "Salutation", closing: "Formule de clôture", empathy: "Fait preuve d’empathie", missingEmpathy: "Manque d’empathie envers un client mécontent", sensitiveRequest: "Demande des données sensibles" },
  },
} as const;
