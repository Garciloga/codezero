import Link from "next/link";
import type {PositionAssessmentDebrief} from "../../lib/position-assessment-debrief";
import {COMPETENCIES} from "../../lib/competency-matrix";
import {assessmentPlanCopyFor} from "../../lib/localization/assessment-next-plan";

export default function PositionExamDebrief({
 report,locale,organizationId,translateCompetency,
}:{
 report:PositionAssessmentDebrief;locale:string;organizationId:string|null;
 translateCompetency:(name:string)=>string;
}){
 const t=assessmentPlanCopyFor(locale),p=t.position;
 const href=(key:string)=>"/positions?item="+encodeURIComponent(key)
  +(organizationId?"&organization_id="+encodeURIComponent(organizationId):"");
 return <section className="card" aria-label={p.title}>
  <h3>{p.title}</h3>
  <p className="muted">{p.notice}</p>
  <p><strong>{p.correct}: {report.correctChoices} {p.total} {report.observedChoices}</strong></p>
  {report.correctQuestionNumbers.length>0&&<p>{p.strong}: {report.correctQuestionNumbers.join(", ")}.</p>}
  <h4>{p.review}</h4>
  {report.reviewFeedback.length?<ol>{report.reviewFeedback.map(item=><li key={item.questionNumber}>
   <strong>{p.missed} {item.questionNumber}</strong>. {item.explanation}
  </li>)}</ol>:<p>{p.allCorrect}</p>}
  <h4>{p.topics}</h4>
  <ul>{report.exploredCompetencies.map(k=><li key={k}>{translateCompetency(COMPETENCIES[k])}</li>)}</ul>
  <p className="muted">{p.topicsNote}</p>
  <h4>{t.title}</h4>
  <ol>{report.steps.map(step=><li key={step.day}>
   <strong>{t.timeline[step.day]} — {t.phase[step.action]}</strong>
   <p>{step.action==="review"?p.reviewPlan:step.action==="practice"?p.practicePlan:p.reassessPlan}</p>
   <Link href={href(step.activityKey)}>{p.open}</Link>
  </li>)}</ol>
  <p className="muted">{t.footnote}</p>
 </section>;
}

