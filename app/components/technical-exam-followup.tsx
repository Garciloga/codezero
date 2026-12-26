import Link from "next/link";
import {assessmentPlanCopyFor} from "../../lib/localization/assessment-next-plan";

export default function TechnicalExamFollowup({level,locale}:{level:number;locale:string}){
 const copy=assessmentPlanCopyFor(locale);
 const technical=copy.technical;
 return <section className="card" aria-label={technical.title}>
  <h2>{technical.title}</h2>
  <p className="muted">{technical.note}</p>
  <h3>{copy.title}</h3>
  <ol>{([7,30,90] as const).map(day=><li key={day}>
   <strong>{copy.timeline[day]} — {copy.phase[day===7?"review":day===30?"practice":"reassess"]}</strong>
   <p>{day===7?technical.review:day===30?technical.practice:technical.reassess}</p>
   <Link href={day===90?`/learn/${level}/exam`:`/learn/${level}`}>{technical.open}</Link>
  </li>)}</ol>
  <p className="muted">{copy.footnote}</p>
 </section>;
}

