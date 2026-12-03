export const METRICS_COPY = {
  es: {
    current: "Período actual", previous: "Período anterior", delta: "Variación en minutos",
    title: "Indicadores", guide: "Guía de indicadores", periods: "Período", dayWindows: { "7": "7 días", "30": "30 días", "90": "90 días" },
    firstResponse: "Tiempo de primera respuesta (FRT)", resolution: "Tiempo de resolución (TTR)",
    empty: "Sin datos", sample: "Tamaño de muestra", contacts: "Conversaciones iniciadas",
    responseHint: "Desde el primer contacto hasta el primer envío confirmado de una respuesta humana, en el canal de origen.",
    resolutionHint: "Desde la apertura hasta la última resolución registrada en el período, por ticket.",
  },
  en: {
    current: "Current period", previous: "Previous period", delta: "Change in minutes",
    title: "Metrics", guide: "Metrics guide", periods: "Period", dayWindows: { "7": "7 days", "30": "30 days", "90": "90 days" },
    firstResponse: "First response time (FRT)", resolution: "Time to resolution (TTR)",
    empty: "No data", sample: "Sample size", contacts: "Conversations started",
    responseHint: "From the first contact to the first confirmed send of a human reply on the originating channel.",
    resolutionHint: "From opening to the last resolution recorded in the period, per ticket.",
  },
  pt: {
    current: "Período atual", previous: "Período anterior", delta: "Variação em minutos",
    title: "Indicadores", guide: "Guia de indicadores", periods: "Período", dayWindows: { "7": "7 dias", "30": "30 dias", "90": "90 dias" },
    firstResponse: "Tempo da primeira resposta (FRT)", resolution: "Tempo de resolução (TTR)",
    empty: "Sem dados", sample: "Tamanho da amostra", contacts: "Conversas iniciadas",
    responseHint: "Do primeiro contato ao primeiro envio confirmado de uma resposta humana no canal de origem.",
    resolutionHint: "Da abertura até a última resolução registrada no período, por chamado.",
  },
  fr: {
    current: "Période actuelle", previous: "Période précédente", delta: "Écart en minutes",
    title: "Indicateurs", guide: "Guide des indicateurs", periods: "Période", dayWindows: { "7": "7 jours", "30": "30 jours", "90": "90 jours" },
    firstResponse: "Délai de première réponse (FRT)", resolution: "Délai de résolution (TTR)",
    empty: "Aucune donnée", sample: "Taille de l’échantillon", contacts: "Conversations lancées",
    responseHint: "Du premier contact au premier envoi confirmé d’une réponse humaine sur le canal d’origine.",
    resolutionHint: "De l’ouverture à la dernière résolution enregistrée dans la période, pour chaque ticket.",
  },
} as const;
