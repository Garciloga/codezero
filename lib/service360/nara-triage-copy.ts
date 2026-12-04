export const NARA_TRIAGE_COPY = {
  es: {
    title: "Análisis de Nara", note: "Sugerencia automática sobre el texto del ticket. Revísala antes de cambiar la prioridad o el estado.",
    language: "Idioma detectado", intent: "Intención", urgency: "Urgencia sugerida", sentiment: "Tono", summary: "Resumen", signals: "Señales",
    unknown: "Sin determinar", differs: "Difiere de la prioridad actual.",
    languages: { es: "Español", en: "Inglés", pt: "Portugués", fr: "Francés" },
    intents: { billing: "Facturación y pagos", technical: "Problema técnico", account: "Acceso y cuenta", order: "Pedido y entrega", cancellation: "Cancelación", complaint: "Queja", information: "Consulta" },
    sentiments: { negative: "Negativo", neutral: "Neutral", positive: "Positivo" },
  },
  en: {
    title: "Nara analysis", note: "Automatic suggestion from the ticket text. Review it before changing the priority or status.",
    language: "Detected language", intent: "Intent", urgency: "Suggested urgency", sentiment: "Tone", summary: "Summary", signals: "Signals",
    unknown: "Undetermined", differs: "Differs from the current priority.",
    languages: { es: "Spanish", en: "English", pt: "Portuguese", fr: "French" },
    intents: { billing: "Billing and payments", technical: "Technical issue", account: "Access and account", order: "Order and delivery", cancellation: "Cancellation", complaint: "Complaint", information: "Inquiry" },
    sentiments: { negative: "Negative", neutral: "Neutral", positive: "Positive" },
  },
  pt: {
    title: "Análise da Nara", note: "Sugestão automática com base no texto do ticket. Revise antes de alterar a prioridade ou o status.",
    language: "Idioma detectado", intent: "Intenção", urgency: "Urgência sugerida", sentiment: "Tom", summary: "Resumo", signals: "Sinais",
    unknown: "Não determinado", differs: "Difere da prioridade atual.",
    languages: { es: "Espanhol", en: "Inglês", pt: "Português", fr: "Francês" },
    intents: { billing: "Cobrança e pagamentos", technical: "Problema técnico", account: "Acesso e conta", order: "Pedido e entrega", cancellation: "Cancelamento", complaint: "Reclamação", information: "Consulta" },
    sentiments: { negative: "Negativo", neutral: "Neutro", positive: "Positivo" },
  },
  fr: {
    title: "Analyse de Nara", note: "Suggestion automatique fondée sur le texte du ticket. Vérifiez-la avant de modifier la priorité ou le statut.",
    language: "Langue détectée", intent: "Intention", urgency: "Urgence suggérée", sentiment: "Ton", summary: "Résumé", signals: "Signaux",
    unknown: "Indéterminé", differs: "Diffère de la priorité actuelle.",
    languages: { es: "Espagnol", en: "Anglais", pt: "Portugais", fr: "Français" },
    intents: { billing: "Facturation et paiements", technical: "Problème technique", account: "Accès et compte", order: "Commande et livraison", cancellation: "Résiliation", complaint: "Réclamation", information: "Demande d’information" },
    sentiments: { negative: "Négatif", neutral: "Neutre", positive: "Positif" },
  },
} as const;
