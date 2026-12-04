export const SLA_AUTOMATION_EVENTS = ["sla_due_soon", "sla_overdue"] as const;
export const AUTOMATION_EVENTS = ["created", "reopened", ...SLA_AUTOMATION_EVENTS] as const;
export const AUTOMATION_ACTIONS = ["set_priority", "review", "reminder"] as const;

export const AUTOMATIONS_COPY = {
  es: {
    reminder: "Crear recordatorio de SLA", reminders: "Recordatorios pendientes", acknowledge: "Marcar como revisado", noReminders: "No hay recordatorios pendientes.",
    title: "Automatizaciones", guide: "Guía de automatizaciones", builder: "Nueva regla", rules: "Reglas",
    when: "Cuando", condition: "Si coincide", then: "Entonces", name: "Nombre de la regla",
    created: "Se crea un ticket", reopened: "Se reabre un ticket", set_priority: "Cambiar prioridad", review: "Solicitar revisión interna",
    sla_due_soon: "El SLA vence en 30 minutos o menos", sla_overdue: "Vence el SLA",
    slaMatches: "Tickets elegibles ahora", slaPreviewHint: "La vista previa cuenta tickets abiertos o pendientes en esta fase del SLA que aún no registran una ejecución para el evento.",
    target: "Prioridad nueva", preview: "Previsualizar", draft: "Guardar borrador", activate: "Activar", pause: "Pausar",
    active: "Activa", inactive: "Inactiva", duplicate: "Ya existe una regla con ese nombre.",
    matches: "Tickets abiertos o pendientes que coinciden hoy", previewHint: "La vista previa comprueba las condiciones con la bandeja actual.",
    history: "Ejecuciones recientes", noRules: "Todavía no hay reglas.", noRuns: "Todavía no hay ejecuciones.",
  },
  en: {
    reminder: "Create SLA reminder", reminders: "Pending reminders", acknowledge: "Mark as reviewed", noReminders: "No pending reminders.",
    title: "Automations", guide: "Automation guide", builder: "New rule", rules: "Rules",
    when: "When", condition: "If it matches", then: "Then", name: "Rule name",
    created: "A ticket is created", reopened: "A ticket is reopened", set_priority: "Change priority", review: "Request internal review",
    sla_due_soon: "The SLA is due in 30 minutes or less", sla_overdue: "The SLA deadline passes",
    slaMatches: "Tickets eligible now", slaPreviewHint: "The preview counts open or pending tickets in this SLA phase with no recorded run for the event.",
    target: "New priority", preview: "Preview", draft: "Save draft", activate: "Activate", pause: "Pause",
    active: "Active", inactive: "Inactive", duplicate: "A rule with that name already exists.",
    matches: "Open or pending tickets matching today", previewHint: "The preview checks the conditions against the current inbox.",
    history: "Recent runs", noRules: "There are no rules yet.", noRuns: "There are no runs yet.",
  },
  pt: {
    reminder: "Criar lembrete de SLA", reminders: "Lembretes pendentes", acknowledge: "Marcar como revisado", noReminders: "Não há lembretes pendentes.",
    title: "Automações", guide: "Guia de automações", builder: "Nova regra", rules: "Regras",
    when: "Quando", condition: "Se corresponder", then: "Então", name: "Nome da regra",
    created: "Um chamado é criado", reopened: "Um chamado é reaberto", set_priority: "Alterar prioridade", review: "Solicitar revisão interna",
    sla_due_soon: "O SLA vence em até 30 minutos", sla_overdue: "O SLA vence",
    slaMatches: "Chamados elegíveis agora", slaPreviewHint: "A prévia conta chamados abertos ou pendentes nesta fase do SLA que ainda não registraram uma execução para o evento.",
    target: "Nova prioridade", preview: "Pré-visualizar", draft: "Salvar rascunho", activate: "Ativar", pause: "Pausar",
    active: "Ativa", inactive: "Inativa", duplicate: "Já existe uma regra com esse nome.",
    matches: "Chamados abertos ou pendentes que correspondem hoje", previewHint: "A prévia verifica as condições na caixa de entrada atual.",
    history: "Execuções recentes", noRules: "Ainda não há regras.", noRuns: "Ainda não há execuções.",
  },
  fr: {
    reminder: "Créer un rappel SLA", reminders: "Rappels en attente", acknowledge: "Marquer comme examiné", noReminders: "Aucun rappel en attente.",
    title: "Automatisations", guide: "Guide des automatisations", builder: "Nouvelle règle", rules: "Règles",
    when: "Quand", condition: "Si les conditions correspondent", then: "Alors", name: "Nom de la règle",
    created: "Un ticket est créé", reopened: "Un ticket est rouvert", set_priority: "Modifier la priorité", review: "Demander une revue interne",
    sla_due_soon: "Le SLA expire dans 30 minutes ou moins", sla_overdue: "Le délai du SLA est dépassé",
    slaMatches: "Tickets admissibles maintenant", slaPreviewHint: "L’aperçu compte les tickets ouverts ou en attente dans cette phase du SLA sans exécution enregistrée pour cet événement.",
    target: "Nouvelle priorité", preview: "Prévisualiser", draft: "Enregistrer le brouillon", activate: "Activer", pause: "Suspendre",
    active: "Active", inactive: "Inactive", duplicate: "Une règle porte déjà ce nom.",
    matches: "Tickets ouverts ou en attente correspondant aujourd’hui", previewHint: "L’aperçu vérifie les conditions dans la boîte de réception actuelle.",
    history: "Exécutions récentes", noRules: "Aucune règle pour le moment.", noRuns: "Aucune exécution pour le moment.",
  },
} as const;
