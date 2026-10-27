'use client';
import {useId} from 'react';
import type {canonicalCompetencyView} from '../../lib/detroid/competency-view';
import type {AcademicEvidenceReceipt} from '../../lib/detroid/academic-evidence';
import type {DebriefView} from '../../lib/detroid/client';
import type {Locale} from '../../lib/localization/shared';
import {detroidProfessionalCopy} from '../../lib/localization/detroid-professional';
import {detroidSubmissionCopy} from '../../lib/localization/detroid-submission';
import {detroidPracticeCopy} from '../../lib/localization/detroid-practice';
import CompetencyProvenance from './enterprise/competency-provenance';
import DetroidReviewSummary from './detroid-review-summary';
import DetroidPracticeActions from './detroid-practice-actions';
import './detroid-player.css';
import './detroid-professional-panel.css';

export type ProfessionalPanelState=
 |{status:'loading'|'empty'|'error'|'forbidden'}
 |{status:'ready';view:ReturnType<typeof canonicalCompetencyView>;receipt:AcademicEvidenceReceipt|null;debrief:DebriefView|null};
/** Detached presentation proposal. The integrating host must authorize every
 * snapshot, clear it on context/session changes and supply coherent receipts.
 * No fetching, scoring, gap calculation, persistence or business rules here. */
export default function DetroidProfessionalPanel({state,locale,mode,onRetry,onExplore}:{state:ProfessionalPanelState;locale:Locale;mode:'development'|'authorized';onRetry?:()=>void;onExplore?:(sequence:number)=>void}){
 const id=useId(),t=detroidProfessionalCopy(locale);
 return <section className="detroid-professional-panel" lang={locale} aria-labelledby={id} aria-busy={state.status==='loading'}>
  <header><p className="detroid-panel-brand">Garciloga · Detroid</p><h2 id={id}>{t.title}</h2><p>{t.intro}</p></header>
  {mode==='development'&&<p className="detroid-development-notice" role="note">{t.development}</p>}
  {state.status!=='ready'?<div className="detroid-panel-state" role={state.status==='error'||state.status==='forbidden'?'alert':'status'}>
   <p>{t[state.status]}</p>{state.status==='error'&&onRetry&&<button type="button" onClick={onRetry}>{t.retry}</button>}
  </div>:<>
   <div className="detroid-professional-grid">
    <div className="detroid-canonical-slot"><CompetencyProvenance key={state.view.context.kind+':'+state.view.context.id+':'+state.view.readAt} view={state.view} locale={locale} evidencePath={mode==='development'?'':'/competencies'}/></div>
    <div className="detroid-development-slot">
     {state.receipt?<DetroidReviewSummary receipt={state.receipt} locale={locale} copy={detroidSubmissionCopy(locale)}/>:<p className="detroid-panel-state">{t.receiptUnknown}</p>}
     {state.debrief===null?<p className="detroid-panel-state">{t.practiceUnknown}</p>:state.debrief.practiceActions.length?<DetroidPracticeActions actions={state.debrief.practiceActions} decisions={state.debrief.decisions} copy={detroidPracticeCopy(locale)} disabled={mode==='development'||!onExplore} onExplore={sequence=>onExplore?.(sequence)}/>:<p className="detroid-panel-state">{t.noPractice}</p>}
    </div>
   </div>
  </>}
 </section>;
}
