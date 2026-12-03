export const SLA_ALERT_KINDS = ["overdue", "due_soon"] as const;
export type SlaAlertKind = typeof SLA_ALERT_KINDS[number];

export const SLA_ALERTS_COPY = {
  es: {
    overdue: "Vencidas", due_soon: "Próximas a vencer", refresh: "Actualizar alertas",
    empty: "No hay alertas activas de este tipo.", guide: "Guía de alertas SLA",
    hint: "Se muestran hasta 50 alertas activas por tipo. Las alertas de aviso se generan en los 30 minutos previos al vencimiento.",
    recorded: "Registrada", refreshed: "Alertas actualizadas.",
  },
  en: {
    overdue: "Overdue", due_soon: "Due soon", refresh: "Refresh alerts",
    empty: "There are no active alerts of this type.", guide: "SLA alerts guide",
    hint: "Up to 50 active alerts are shown per type. Warnings are generated in the 30 minutes before the deadline.",
    recorded: "Recorded", refreshed: "Alerts refreshed.",
  },
  pt: {
    overdue: "Vencidos", due_soon: "Prestes a vencer", refresh: "Atualizar alertas",
    empty: "Não há alertas ativos deste tipo.", guide: "Guia de alertas de SLA",
    hint: "São exibidos até 50 alertas ativos por tipo. Os avisos são gerados nos 30 minutos anteriores ao vencimento.",
    recorded: "Registrado", refreshed: "Alertas atualizados.",
  },
  fr: {
    overdue: "En retard", due_soon: "Échéance proche", refresh: "Actualiser les alertes",
    empty: "Aucune alerte active de ce type.", guide: "Guide des alertes SLA",
    hint: "Jusqu’à 50 alertes actives sont affichées par type. Les avertissements sont générés dans les 30 minutes précédant l’échéance.",
    recorded: "Enregistrée", refreshed: "Alertes actualisées.",
  },
} as const;
