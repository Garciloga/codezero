"use client";

import {ADVANCED_OPTION_IDS, type AdvancedSceneKey} from "../../lib/advanced-assessment-public";
import {advancedScenarioText} from "../../lib/localization/advanced-assessment";
import {assessmentDebriefCopyFor} from "../../lib/localization/assessment-debrief";
import type {AssessmentDebrief, DebriefSkill, DebriefRouteKey} from "../../lib/assessment-debrief";

export default function AssessmentDebriefView({report,locale}:{report:AssessmentDebrief;locale:string}){
 const t = assessmentDebriefCopyFor(locale);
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
