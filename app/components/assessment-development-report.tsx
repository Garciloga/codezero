"use client";

import type {DevelopmentFeedback} from "../../lib/assessment-development-feedback";
import {feedbackCopyFor} from "../../lib/localization/assessment-development-feedback";

export default function AssessmentDevelopmentReport({
 feedback,locale
}:{feedback:DevelopmentFeedback;locale:string}){
 const t=feedbackCopyFor(locale);
 return <section className="card" aria-labelledby="development-feedback-heading">
  <span className="pill">{t.level}: {t[feedback.evidenceConfidence]}</span>
  <h2 id="development-feedback-heading">{t.heading}</h2>
  <p>{t.intro}</p>
  <p role="note" className="muted">{t.subtitle}</p>
  <p><strong>{t.evidence}:</strong> {feedback.observations}. {t.modelNotice}</p>

  <div className="grid grid2">
   <section className="card">
    <h3>{t.strengths}</h3><p className="muted">{t.strengthDesc}</p>
    {feedback.strengths.length?<ul>{feedback.strengths.map(s=><li key={s.key}>
     <strong>{t[s.key]}</strong> · {s.observations} {t.observations}
    </li>)}</ul>:<p>{t.none}</p>}
   </section>
   <section className="card">
    <h3>{t.growth}</h3><p className="muted">{t.growthDesc}</p>
    {feedback.growth.length?<ul>{feedback.growth.map(s=><li key={s.key}>
      <strong>{t[s.key]}</strong> · {s.observations} {t.observations}
     </li>)}</ul>:<p>{t.none}</p>}
   </section>
  </div>

  <section className="card">
   <h3>{t.unknown}</h3><p className="muted">{t.unknownDesc}</p>
   {feedback.unknown.length?<ul>{feedback.unknown.map(s=><li key={s.key}>
    {t[s.key]} · {s.observations} {t.observations}
   </li>)}</ul>:<p>{t.none}</p>}
  </section>

  <section className="card">
   <h3>{t.moments}</h3><p className="muted">{t.momentsDesc}</p>
   {feedback.moments.length?<ol>{feedback.moments.map(m=><li key={m.stage}>
    <strong>{t.stage} {m.stage} · {t[m.skill]}:</strong> {t[m.reason]}
   </li>)}</ol>:<p>{t.sound_choice}</p>}
  </section>

  <section className="card">
   <h3>{t.support}</h3>
   {feedback.supports.length?<ul>{feedback.supports.map(s=><li key={s.skill}>
    <strong>{t[s.skill]}:</strong> {t[s.action]}
   </li>)}</ul>:<p>{t.additional_cases}</p>}
   <p><strong>{t.next}:</strong> {t[feedback.followUp]}</p>
  </section>

  <section className="card">
   <h3>{t.paths}</h3><p className="muted">{t.pathsDesc}</p>
   {feedback.pathways.length?<ul>{feedback.pathways.map(p=><li key={p.key}>
    <strong>{t[p.key]}</strong> · {p.basedOn.map(key=>t[key]).join(" + ")}
   </li>)}</ul>:<p>{t.noPaths}</p>}
  </section>

  <section className="card">
   <h3>{t.next}: 7 / 30 / 90</h3>
   <ol>
    <li><strong>{t.now}:</strong> {t.nextNow}</li>
    <li><strong>{t.week}:</strong> {t.nextWeek}</li>
    <li><strong>{t.month}:</strong> {t.nextMonth}</li>
    <li><strong>{t.quarter}:</strong> {t.quarterAction}</li>
   </ol>
  </section>
  <section className="card" role="note">
   <h3>{t.comparisonTitle}</h3>
   <p>{t.comparisonPending}</p>
  </section>
  <p role="note" className="muted">{t.humanNote} · {t.reviewers}</p>
 </section>;
}
