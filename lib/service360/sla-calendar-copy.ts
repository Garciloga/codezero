export const SLA_CALENDAR_COPY = {
  es: {
    closures: "Días de cierre", closuresHelp: "Registra festivos y otros cierres de día completo. Se muestran hasta 30 fechas cercanas.", closureDate: "Fecha de cierre",
    addClosure: "Agregar cierre", removeClosure: "Retirar cierre",
    title: "Calendario laboral del SLA", inactive: "El SLA cuenta minutos naturales.",
    active: "El SLA de los tickets nuevos cuenta minutos dentro del horario de atención.",
    zone: "Zona horaria (IANA)", days: "Días de atención", opens: "Inicio de atención", closes: "Fin de atención",
    save: "Guardar calendario", remove: "Usar minutos naturales", interval: "El horario debe durar al menos una hora.",
  },
  en: {
    closures: "Closure dates", closuresHelp: "Add holidays and other full-day closures. Up to 30 nearby dates are shown.", closureDate: "Closure date",
    addClosure: "Add closure", removeClosure: "Remove closure",
    title: "SLA business calendar", inactive: "The SLA counts elapsed minutes.",
    active: "The SLA for new tickets counts minutes within business hours.",
    zone: "Time zone (IANA)", days: "Business days", opens: "Opening time", closes: "Closing time",
    save: "Save calendar", remove: "Use elapsed minutes", interval: "Business hours must span at least one hour.",
  },
  pt: {
    closures: "Dias sem atendimento", closuresHelp: "Registre feriados e outros fechamentos de dia inteiro. São exibidas até 30 datas próximas.", closureDate: "Data de fechamento",
    addClosure: "Adicionar fechamento", removeClosure: "Remover fechamento",
    title: "Calendário de atendimento do SLA", inactive: "O SLA conta minutos corridos.",
    active: "O SLA dos novos chamados conta minutos dentro do horário de atendimento.",
    zone: "Fuso horário (IANA)", days: "Dias de atendimento", opens: "Início do atendimento", closes: "Fim do atendimento",
    save: "Salvar calendário", remove: "Usar minutos corridos", interval: "O horário precisa durar pelo menos uma hora.",
  },
  fr: {
    closures: "Jours de fermeture", closuresHelp: "Ajoutez des jours fériés et autres fermetures à la journée. Jusqu’à 30 dates proches sont affichées.", closureDate: "Date de fermeture",
    addClosure: "Ajouter la fermeture", removeClosure: "Supprimer la fermeture",
    title: "Calendrier ouvré du SLA", inactive: "Le SLA compte les minutes écoulées.",
    active: "Le SLA des nouveaux tickets compte les minutes pendant les heures d’ouverture.",
    zone: "Fuseau horaire (IANA)", days: "Jours ouvrés", opens: "Heure d’ouverture", closes: "Heure de fermeture",
    save: "Enregistrer le calendrier", remove: "Utiliser les minutes écoulées", interval: "La plage horaire doit durer au moins une heure.",
  },
} as const;
