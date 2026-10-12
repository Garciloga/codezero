/** Copy for the self-reflection and optional recovery roadmap after assessments. */
export const assessmentPlanCopy={
 es:{
  title:"Tu siguiente etapa",footnote:"Plan orientativo, no agendado ni asignado. Puedes adaptar los tiempos con tu mentor. No cambia calificaciones ni desbloquea cursos.",
  phase:{review:"Repasar y comprender",practice:"Practicar una situación nueva",reassess:"Reevaluar con nueva evidencia"},
  timeline:{7:"En los próximos 7 días",30:"Durante los siguientes 30 días",90:"Dentro de 90 días"},
  faro:{review:"Revisa las decisiones observadas, los supuestos que utilizaste y cualquier error crítico.",practice:"Completa una actividad relacionada con tus áreas de mejora y explica otra solución posible.",reassess:"Vuelve a resolver un caso equivalente, registra qué cambió y solicita una revisión humana de tus argumentos."},
  position:{
   title:"Análisis al finalizar este examen",notice:"Este informe describe las respuestas de este intento, no tus capacidades personales. No evalúa automáticamente respuestas escritas ni sustituye la revisión académica.",
   correct:"Decisiones alineadas con la rúbrica de este examen",total:"de",strong:"Respuestas bien fundamentadas por la opción elegida",review:"Preguntas a reforzar",allCorrect:"No se identificaron errores en las opciones. Practica la justificación de tus decisiones en escenarios nuevos.",
   missed:"Pregunta",topics:"Competencias relacionadas con el contenido",topicsNote:"Son temas del examen; aún no constituyen fortalezas certificadas ni afinidad profesional.",
   reviewPlan:"Repasa las explicaciones y la lección de este nivel. Identifica el supuesto que cambiarías.",
   practicePlan:"Practica una segunda lección del nivel y explica evidencia, riesgos y alternativas.",
   reassessPlan:"Resuelve un nuevo intento permitido del examen y compara tus argumentos, no solo la calificación.",
   open:"Ir a la actividad",
  },
 },
 en:{
  title:"Your next steps",footnote:"Suggested plan, not scheduled or assigned. Adapt the timing with a mentor. It does not affect grades or unlock courses.",
  phase:{review:"Review and understand",practice:"Practice a new scenario",reassess:"Reassess with new evidence"},
  timeline:{7:"Within 7 days",30:"Within 30 days",90:"Within 90 days"},
  faro:{review:"Review your decisions, assumptions and any critical choice.",practice:"Complete an activity related to your development areas and defend an alternative.",reassess:"Try an equivalent case, reflect on what changed and request human review of your reasoning."},
  position:{
   title:"Your exam debrief",notice:"This report summarizes choices in this attempt, not personal ability. It does not automatically assess written reasoning or replace academic review.",
   correct:"Choices aligned with this exam rubric",total:"of",strong:"Choices aligned with the reference answers",review:"Questions to revisit",allCorrect:"No incorrect choices were detected. Practice explaining decisions in a new scenario.",
   missed:"Question",topics:"Competencies covered by this content",topicsNote:"These are exam topics, not certified strengths or evidence of professional fit.",
   reviewPlan:"Review the explanations and this level's lesson. Identify an assumption to revisit.",
   practicePlan:"Practice another lesson from this level and explain evidence, risks and alternatives.",
   reassessPlan:"Take another permitted exam attempt and compare your reasoning, not just the score.",
   open:"Open activity",
  },
 },
 pt:{
  title:"Seus próximos passos",footnote:"Plano sugerido, sem agendamento ou atribuição. Ajuste os prazos com um mentor. Não altera notas nem libera cursos.",
  phase:{review:"Revisar e compreender",practice:"Praticar um novo cenário",reassess:"Reavaliar com novas evidências"},
  timeline:{7:"Em 7 dias",30:"Em 30 dias",90:"Em 90 dias"},
  faro:{review:"Revise decisões, hipóteses e possíveis escolhas críticas.",practice:"Faça uma atividade sobre pontos a desenvolver e explique uma alternativa.",reassess:"Resolva um caso semelhante, reflita sobre mudanças e solicite revisão humana da justificativa."},
  position:{
   title:"Análise do exame",notice:"Este relatório resume as escolhas desta tentativa, não habilidades pessoais. Não avalia justificativas escritas automaticamente.",
   correct:"Escolhas alinhadas à rubrica",total:"de",strong:"Escolhas alinhadas às respostas de referência",review:"Questões para reforçar",allCorrect:"Nenhuma escolha incorreta detectada. Pratique justificar decisões em novo cenário.",
   missed:"Questão",topics:"Competências cobertas pelo conteúdo",topicsNote:"São temas do exame, não pontos fortes certificados ou adequação profissional.",
   reviewPlan:"Revise as explicações e a lição do nível. Identifique uma hipótese a revisar.",
   practicePlan:"Pratique outra lição deste nível, explicando evidências, riscos e alternativas.",
   reassessPlan:"Faça outra tentativa permitida e compare argumentos, não apenas a nota.",
   open:"Abrir atividade",
  },
 },
 fr:{
  title:"Vos prochaines étapes",footnote:"Plan suggéré, non programmé ou attribué. Adaptez les délais avec un mentor. Il ne modifie aucune note ni ne déverrouille de cours.",
  phase:{review:"Revoir et comprendre",practice:"S'entraîner sur un nouveau cas",reassess:"Réévaluer avec de nouvelles preuves"},
  timeline:{7:"Sous 7 jours",30:"Sous 30 jours",90:"Sous 90 jours"},
  faro:{review:"Revoyez vos décisions, hypothèses et éventuels choix critiques.",practice:"Réalisez une activité sur les axes d'amélioration et expliquez une autre option.",reassess:"Refaites un cas comparable, notez ce qui a changé et demandez une revue humaine des arguments."},
  position:{
   title:"Votre bilan d'examen",notice:"Ce bilan résume les choix de cette tentative, pas les aptitudes d'une personne. Il n'évalue pas automatiquement les arguments écrits.",
   correct:"Choix conformes au barème",total:"sur",strong:"Choix conformes aux réponses de référence",review:"Questions à revoir",allCorrect:"Aucun choix incorrect détecté. Entraînez-vous à expliquer vos décisions sur un nouveau cas.",
   missed:"Question",topics:"Compétences abordées",topicsNote:"Ce sont les thèmes de l'examen, pas des points forts certifiés ni une aptitude professionnelle.",
   reviewPlan:"Relisez les explications et la leçon du niveau. Identifiez une hypothèse à réviser.",
   practicePlan:"Entraînez-vous sur une autre leçon du niveau avec preuves, risques et alternatives.",
   reassessPlan:"Refaites l'examen si une tentative est autorisée, puis comparez votre raisonnement et non seulement la note.",
   open:"Ouvrir l'activité",
  },
 },
} as const;
export function assessmentPlanCopyFor(locale:string){
 const language=Object.hasOwn(assessmentPlanCopy,locale)?locale:"es";
 return assessmentPlanCopy[language as keyof typeof assessmentPlanCopy];
}
