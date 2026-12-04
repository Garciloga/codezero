export const CALL_DIRECTIONS = ["inbound", "outbound"] as const;
export const CALL_OUTCOMES = ["answered", "missed", "voicemail", "failed"] as const;

export const PHONE_COPY = {
  es: {
    title: "Llamadas", manual: "Registrar llamada manualmente", direction: "Dirección", outcome: "Resultado",
    duration: "Duración en segundos", inbound: "Entrante", outbound: "Saliente",
    answered: "Atendida", missed: "Perdida", voicemail: "Buzón de voz", failed: "Fallida",
    noCalls: "Todavía no hay llamadas registradas.",
  },
  en: {
    title: "Calls", manual: "Log a call manually", direction: "Direction", outcome: "Outcome",
    duration: "Duration in seconds", inbound: "Inbound", outbound: "Outbound",
    answered: "Answered", missed: "Missed", voicemail: "Voicemail", failed: "Failed",
    noCalls: "No calls have been logged yet.",
  },
  pt: {
    title: "Chamadas", manual: "Registrar chamada manualmente", direction: "Direção", outcome: "Resultado",
    duration: "Duração em segundos", inbound: "Recebida", outbound: "Efetuada",
    answered: "Atendida", missed: "Perdida", voicemail: "Correio de voz", failed: "Falhou",
    noCalls: "Ainda não há chamadas registradas.",
  },
  fr: {
    title: "Appels", manual: "Consigner un appel manuellement", direction: "Sens", outcome: "Résultat",
    duration: "Durée en secondes", inbound: "Entrant", outbound: "Sortant",
    answered: "Décroché", missed: "Manqué", voicemail: "Messagerie vocale", failed: "Échec",
    noCalls: "Aucun appel n’a encore été consigné.",
  },
} as const;
