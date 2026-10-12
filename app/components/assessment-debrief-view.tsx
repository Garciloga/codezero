"use client";

import {ADVANCED_OPTION_IDS, type AdvancedSceneKey} from "../../lib/advanced-assessment-public";
import {advancedScenarioText} from "../../lib/localization/advanced-assessment";
import type {AssessmentDebrief, DebriefSkill, DebriefRouteKey} from "../../lib/assessment-debrief";

const strings = {
 es: {
  title:"Tu informe de decisiones",intro:"Estas observaciones se basan únicamente en las opciones de este caso ficticio. Tus explicaciones escritas todavía requieren revisión humana.",
  strengths:"Fortalezas observadas",improve:"Dónde puedes mejorar",support:"Apoyo recomendado",routes:"Caminos profesionales para explorar",
  routesNote:"Son áreas con tareas relacionadas con tus decisiones, no un diagnóstico de aptitud ni una recomendación de contratación.",
  noStrength:"Aún no hay evidencia repetida suficiente de una fortaleza. Puedes practicar y volver a evaluar.",noImprovement:"No se detectó una prioridad de refuerzo en las opciones observadas; la revisión de tus argumentos puede cambiarlo.",
  noRoutes:"Este ejercicio no proporciona todavía evidencia suficiente para sugerir áreas específicas.",missing:"Evidencia insuficiente",missingNote:"Faltan decisiones comparables para evaluar:",observations:"decisiones observadas",stages:"Retos",critical:"Decisiones críticas que requieren análisis y corrección con un revisor:",decisions:"Revisar las decisiones de tu recorrido",chosen:"Elegiste",criticalLabel:"Decisión crítica",next:"Siguiente paso",nextNote:"Repite un caso equivalente, explica qué alternativa descartarías y pacta una revisión con tu mentor o supervisor.",human:"Este informe no modifica tu avance, nivel, certificado ni el expediente de otro usuario. Es provisional; el revisor autorizado debe evaluar tus argumentos y evidencias.",
  skill:{diagnosis:"Diagnóstico de problemas",data:"Análisis de datos y evidencia",planning:"Planeación, prioridades y riesgos"},
  tip:{diagnosis:"Practica la separación entre hechos, suposiciones y causas; valida una hipótesis antes de actuar.",data:"Compara línea base, calidad de registros y resultados verificables; explica los límites de los indicadores.",planning:"Construye un plan con responsables, escenarios alternativos, restricciones y contingencias."},
  route:{customer_success:"Customer Success",implementation:"Onboarding e implementación",operations_analysis:"Análisis de operaciones"}
 },
 en: {
  title:"Your decision debrief",intro:"These observations only reflect the choices made in this fictional case. Your written reasoning still requires human review.",
  strengths:"Observed strengths",improve:"Areas to develop",support:"Recommended support",routes:"Professional paths to explore",
  routesNote:"These are areas with related activities, not an aptitude diagnosis or a hiring recommendation.",
  noStrength:"There is not enough repeated evidence to identify a strength yet. You can practice and reassess.",noImprovement:"No priority was identified in observed choices; reviewing your reasoning may change that.",
  noRoutes:"This exercise does not yet provide enough evidence to suggest specific areas.",missing:"Not enough evidence",missingNote:"More comparable decisions are needed for:",observations:"observed decisions",stages:"Challenges",critical:"Critical choices requiring review and remediation:",decisions:"Review your decision trail",chosen:"You chose",criticalLabel:"Critical choice",next:"Next step",nextNote:"Retry an equivalent case, explain the rejected alternative and discuss your evidence with a mentor or supervisor.",human:"This report does not change your progress, level, certificate or another person's record. It is provisional; an authorized reviewer must assess your reasoning and evidence.",
  skill:{diagnosis:"Problem diagnosis",data:"Data and evidence analysis",planning:"Planning, priorities and risk"},
  tip:{diagnosis:"Separate facts, assumptions and causes; test a hypothesis before acting.",data:"Compare baselines, data quality and verifiable outcomes; describe indicator limitations.",planning:"Draft a plan with owners, alternatives, constraints and contingencies."},
  route:{customer_success:"Customer Success",implementation:"Onboarding and implementation",operations_analysis:"Operations analysis"}
 },
 pt: {
  title:"Seu relatório de decisões",intro:"As observações se baseiam apenas nas opções deste caso fictício. A justificativa escrita ainda requer revisão humana.",
  strengths:"Pontos fortes observados",improve:"O que pode melhorar",support:"Apoio recomendado",routes:"Caminhos profissionais para explorar",
  routesNote:"São áreas com tarefas relacionadas, não diagnóstico de aptidão nem recomendação de contratação.",
  noStrength:"Ainda não há evidências repetidas suficientes para indicar um ponto forte.",noImprovement:"Nenhuma prioridade foi identificada nas opções; a revisão da justificativa pode alterar isso.",
  noRoutes:"Este exercício ainda não oferece evidência suficiente para indicar áreas específicas.",missing:"Evidência insuficiente",missingNote:"São necessárias mais decisões comparáveis para:",observations:"decisões observadas",stages:"Desafios",critical:"Decisões críticas a revisar e corrigir com um avaliador:",decisions:"Rever o histórico de decisões",chosen:"Você escolheu",criticalLabel:"Decisão crítica",next:"Próximo passo",nextNote:"Repita um caso equivalente, explique a alternativa rejeitada e discuta as evidências com um mentor.",human:"O relatório não altera seu progresso, nível, certificado nem registros de outros usuários. É provisório e depende de revisão humana.",
  skill:{diagnosis:"Diagnóstico de problemas",data:"Análise de dados e evidências",planning:"Planejamento e riscos"},
  tip:{diagnosis:"Separe fatos, hipóteses e causas; teste a hipótese antes de agir.",data:"Compare linha de base e resultados verificáveis; indique limites dos dados.",planning:"Planeje responsáveis, alternativas, restrições e contingências."},
  route:{customer_success:"Customer Success",implementation:"Onboarding e implementação",operations_analysis:"Análise de operações"}
 },
 fr: {
  title:"Votre bilan des décisions",intro:"Ces observations reposent uniquement sur les choix du cas fictif. Vos justifications écrites nécessitent une évaluation humaine.",
  strengths:"Points forts observés",improve:"Axes d'amélioration",support:"Soutien recommandé",routes:"Pistes professionnelles à explorer",
  routesNote:"Il s'agit de domaines comportant des activités similaires, pas d'un diagnostic d'aptitude ni d'une recommandation d'embauche.",
  noStrength:"Les observations répétées ne suffisent pas encore à identifier un point fort.",noImprovement:"Aucune priorité n'apparaît dans les choix; l'analyse écrite peut modifier ce constat.",
  noRoutes:"Cet exercice ne fournit pas encore assez d'éléments pour proposer des domaines précis.",missing:"Observations insuffisantes",missingNote:"Davantage de décisions comparables sont nécessaires pour :",observations:"décisions observées",stages:"Défis",critical:"Choix critiques à examiner et corriger avec un évaluateur :",decisions:"Revoir votre parcours",chosen:"Vous avez choisi",criticalLabel:"Choix critique",next:"Étape suivante",nextNote:"Refaites un cas comparable, justifiez une alternative écartée et discutez avec un mentor.",human:"Ce bilan ne modifie ni votre progression, ni votre niveau, ni un certificat, ni le dossier d'autrui. Il est provisoire et nécessite une évaluation humaine.",
  skill:{diagnosis:"Diagnostic des problèmes",data:"Analyse des données et des preuves",planning:"Planification et risques"},
  tip:{diagnosis:"Distinguez faits, hypothèses et causes avant d'agir.",data:"Comparez données initiales et résultats vérifiables; exposez les limites.",planning:"Prévoyez responsables, alternatives, contraintes et plans de secours."},
  route:{customer_success:"Customer Success",implementation:"Intégration et déploiement",operations_analysis:"Analyse des opérations"}
 },
} as const;
type Lang = keyof typeof strings;
const langs = Object.keys(strings) as Lang[];
export default function AssessmentDebriefView({report,locale}:{report:AssessmentDebrief;locale:string}){
 const t = strings[langs.includes(locale as Lang)?locale as Lang:"es"];
 const list=(items:typeof report.strengths)=>items.map(item=><li key={item.skill}>
  <strong>{t.skill[item.skill as DebriefSkill]}</strong> · {item.observations} {t.observations} · {t.stages}: {item.evidenceStages.join(", ")}
 </li>);
 return <section className="card" aria-label={t.title}>
  <h2>{t.title}</h2><p className="muted">{t.intro}</p>
  <div className="grid grid2">
   <div><h3>{t.strengths}</h3>{report.strengths.length?<ul>{list(report.strengths)}</ul>:<p>{t.noStrength}</p>}</div>
   <div><h3>{t.improve}</h3>{report.developmentAreas.length?<ul>{list(report.developmentAreas)}</ul>:<p>{t.noImprovement}</p>}</div>
  </div>
  {report.missingEvidence.length>0&&<p className="muted"><strong>{t.missing}:</strong> {t.missingNote} {report.missingEvidence.map(x=>t.skill[x.skill]).join(", ")}.</p>}
  {report.criticalStages.length>0&&<p role="status"><strong>{t.critical}</strong> {report.criticalStages.join(", ")}.</p>}
  <h3>{t.support}</h3>
  {report.supportSkills.length?<ul>{report.supportSkills.map(skill=><li key={skill}><strong>{t.skill[skill]}</strong>: {t.tip[skill]}</li>)}</ul>:<p>{t.nextNote}</p>}
  <h3>{t.routes}</h3><p className="muted">{t.routesNote}</p>
  {report.exploratoryRoutes.length?<ul>{report.exploratoryRoutes.map(route=><li key={route.key}>
   <strong>{t.route[route.key as DebriefRouteKey]}</strong> · {t.stages} {route.evidenceStages.join(", ")}
  </li>)}</ul>:<p>{t.noRoutes}</p>}
  <details><summary><strong>{t.decisions}</strong></summary><ol>
   {report.decisions.map(decision=>{
    const ids=ADVANCED_OPTION_IDS[decision.scene as AdvancedSceneKey]??[];
    const localized=advancedScenarioText(locale,decision.scene);
    const index=ids.indexOf(decision.choice as never);
    return <li key={decision.stage}><strong>{t.stages} {decision.stage}: {localized.title}</strong>
     <p>{t.chosen}: {localized.choices[index]??decision.choice}</p>
     {decision.critical&&<p><strong>{t.criticalLabel}</strong></p>}
    </li>;
   })}
  </ol></details>
  <h3>{t.next}</h3><p>{t.nextNote}</p><p className="muted">{t.human}</p>
 </section>;
}
