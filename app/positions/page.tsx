import PositionExamDebrief from "../components/position-exam-debrief";
import OrbitMilestoneFeedback from '../components/orbit-milestone-feedback';
import {buildPositionAssessmentDebrief} from "../../lib/position-assessment-debrief";
import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {randomUUID} from 'node:crypto';
import {positionState} from '../../lib/position-server';
import {positionItem,POSITION_ITEMS,POSITION_PROGRAMS,POSITION_DIAGNOSTICS,DEFAULT_POSITION,positionProgram,positionProgramTotals,positionExamKey} from '../../lib/position-curriculum';
import {hasCustomerSuccessCourse} from '../../lib/customer-success-course';
import {localeContext,serverTranslator} from '../../lib/localization/server';
import {COMPETENCIES} from '../../lib/competency-matrix';
import ui from '../../lib/position-curricula/ui.json';
import LocalizedContent from '../components/localization/server';
import CompetencyPanel from '../components/enterprise/competency-panel';
import DraftAutosave from '../components/draft-autosave';
import {roleTrainingEnabled} from '../../lib/role-training-policy';
import {assignedPositionAccess} from '../../lib/p0/assigned-position-access.mjs';
import {positionLockEnabled} from '../../lib/p0/position-lock-server';
import {scopedPositionEvidence} from '../../lib/p0/position-evidence.mjs';
import {isUuid} from '../../lib/workspace-sandbox';
import nextDynamic from 'next/dynamic';
import {positionRouteMap,positionItemAvailability,type PositionMapProgress} from '../../lib/learning-route-map';
import LearnSwitcher from '../components/learn-switcher';
import { Button, TextArea } from "../ui";
const LearningRouteMap=nextDynamic(()=>import('../components/learning-route-map'));
export const dynamic='force-dynamic';
export default async function Positions({searchParams}:{searchParams:Promise<{organization_id?:string;item?:string;diagnostic?:string;result?:string;attempt?:string;position?:string}>}){
 if(!roleTrainingEnabled())notFound();const params=await searchParams,org=params.organization_id??null,state=await positionState(org);if(!state){if(org)notFound();redirect('/login');}
 let assignedPosition:string|null=null;
 if(org&&positionLockEnabled()){
  const {data:membership,error:membershipError}=await state.session.supabase.from('organization_memberships')
   .select('user_id,organization_id,active,learning_position_key')
   .eq('organization_id',org).eq('user_id',state.session.user.id).eq('active',true).maybeSingle();
  if(membershipError||!membership)notFound();
  const scope=assignedPositionAccess({organizationId:org,userId:state.session.user.id,membership,positionKey:membership.learning_position_key});
  if(!scope.authorized||!positionProgram(scope.positionKey))notFound();
  assignedPosition=scope.positionKey;
 }
 // Dropping organization_id must not bypass an active company position assignment.
 if(!org&&positionLockEnabled()){
  const {data:teams,error:teamsError}=await state.session.supabase.from('organization_memberships')
   .select('organization_id,learning_position_key').eq('user_id',state.session.user.id).eq('active',true)
   .or('role.eq.learner,learning_position_key.not.is.null').limit(2);
  if(teamsError)notFound();
  if(teams?.length===1){if(!isUuid(teams[0].organization_id))notFound();redirect('/positions?organization_id='+teams[0].organization_id);}
  if((teams?.length??0)>1)notFound();
 }
 const {locale}=await localeContext(),t=await serverTranslator(),s=ui[locale],base='/positions'+(org?'?organization_id='+org:'');
 const link=(key:string)=>base+(org?'&':'?')+'item='+key;
 const entitled=hasCustomerSuccessCourse(state.session.profile),item=params.item?positionItem(params.item):null;if(params.item&&!item)notFound();
 if(assignedPosition&&((item&&item.position!==assignedPosition)||(params.position&&params.position!==assignedPosition)||params.diagnostic))notFound();
 // The route shown is the one in the address, else the item's, else the saved position, else Customer Success.
 if(params.position&&!positionProgram(params.position))notFound();
 // A position chosen at sign-up (kept in the account metadata when e-mail confirmation delays the first session) is the fallback before Customer Success.
 const program=positionProgram(assignedPosition)??positionProgram(params.position)??positionProgram(item?.position)??positionProgram(state.position)??positionProgram(state.session.user.user_metadata?.learning_position_key as string|undefined)??POSITION_PROGRAMS[DEFAULT_POSITION];
 const displayEvidence=assignedPosition
  ?scopedPositionEvidence({scope:{userId:state.session.user.id,organizationId:org!,positionKey:assignedPosition},items:POSITION_ITEMS,evidence:state.person.evidence})
  :state.person.evidence;
 const totals=positionProgramTotals(program),passed=state.progress[program.key].passed,projects=state.progress[program.key].projects;
 const attempted=new Set(state.submissions.map(s=>s.key));
 const reviewed=new Set(displayEvidence.filter(e=>['manager','admin'].includes(e.review_source)).map(e=>(e as {submission_id?:string}).submission_id));
 const latestSubmissions=new Map(state.submissions.filter(s=>s.key).map(s=>[s.key!,s]));
 const pendingReview=new Set([...latestSubmissions].filter(([,s])=>!reviewed.has(s.id)).map(([key])=>key));
 const progressFor=(key:string):PositionMapProgress=>({
  ...state.progress[key],completed:state.completed,attempted,entitled,pendingReview,
 });
 const routeBase=base+(program.key===DEFAULT_POSITION&&!params.position?'':(org?'&':'?')+'position='+program.key);
 const latest=params.attempt?state.submissions.find(a=>a.id===params.attempt):null;
 const title=(a:typeof POSITION_ITEMS[number])=>(a.type==='diagnostic'||a.type==='optional')&&!a.application?t(a.source.title):a.title[locale];
 const renderItem=(a:typeof POSITION_ITEMS[number])=>{
 if(a.type!=='diagnostic'&&!entitled)return <section className="card" key={a.key}><h2>{title(a)}</h2><p>{t('Este curso práctico está incluido en Pro y Enterprise, con examen y certificado sin cargo adicional al aprobar.')}</p><Link className="btn" href="/pricing">{t('Ver planes')}</Link></section>;
 const application=a.application?.[locale],questions=application?.decisions??a.decisions;
 const own=positionProgram(a.position),ownProgress=own?state.progress[own.key]:null;
 const gate=own?positionItemAvailability(a,own,progressFor(own.key)):null;
 const unlocked=!a.required||a.level<=1||Boolean(ownProgress?.passed.has(a.level-1));
 const debrief=latest?.key===a.key&&own?buildPositionAssessmentDebrief(a,latest.answers,own.lessons,locale):null;
 const canSubmit=a.type==='diagnostic'||Boolean(gate?.canSubmit);
 return <section className="card" key={a.key}><span className="pill">{a.type==='diagnostic'?s.diagnostic:a.type==='optional'?s.optional:s.level+' '+a.level}</span><h2>{title(a)}</h2>{a.type==='lesson'&&<><h3>{s.focus}</h3><p>{s.focusNote}</p><p><b>{title(a)}</b> · {application?.task??t(a.source.task)}</p><h3>{s.focus}</h3><p>{application?.case??t(a.source.example)}</p>{application&&<><h3>{s.rubric}</h3><p>{application.rule}</p><p>{application.evidence}</p></>}<h3>{s.process}</h3><p>{t(a.source.lesson)}</p><h3>{s.steps}</h3>{application&&<p>{application.process}</p>}<ol>{[s.step1,s.step2,s.step3].map(x=><li key={x}>{x}</li>)}</ol></>}
 {a.type==='project'&&<>{a.level===15&&<><h3>{s.finalRequired}</h3><ol>{s.finalCriteria.map(rule=><li key={rule}>{rule}</li>)}</ol><p>{s.finalApproval}</p><p>{ownProgress?.projects.has(15)?s.finalPassed:s.finalPending}</p><p>{s.finalPortfolio}</p></>}<p>{a.brief?a.brief[locale]:a.level===8?s.project1:s.project2}</p><p>{s.projectNote}</p><h3>{s.rubric}</h3><ul>{a.source.rubric.map(r=><li key={r}>{t(r)}</li>)}</ul>{!a.brief&&<p>{t(a.source.task)}</p>}</>}
 {a.type==='exam'&&<p>{s.examNote}</p>}
 {a.type==='optional'&&<><p>{application?.process??t(a.source.lesson)}</p><p>{application?.task??t(a.source.task)}</p><p>{s.optional}</p></>}
 {canSubmit?<form action="/api/positions" method="post"><input type="hidden" name="action" value="submit"/><input type="hidden" name="item" value={a.key}/><input type="hidden" name="request_id" value={randomUUID()}/>{org&&<input type="hidden" name="organization_id" value={org}/>}<input type="hidden" name="assistance" value="guided"/>{questions.map((q,i)=><fieldset key={i}><legend>{a.type==='lesson'?s.exercise+' '+(i+1):i+1}. {application?q.prompt:t(q.prompt)}</legend>{q.options.map((o,n)=><label key={n} style={{display:'block'}}><input type="radio" required name={'q_'+i} value={n}/>{application?o:t(o)}</label>)}</fieldset>)}{a.type!=='exam'&&a.type!=='diagnostic'&&<><TextArea label={s.draft} name="draft" maxLength={24000} minLength={a.type==='project'?300:120} placeholder={application?.template??t(a.source.template)} isRequired rows={8} /><DraftAutosave userId={state.session.user.id} draftId={(org??"personal")+":"+a.key} submitted={params.result==='saved'||params.result==='passed'}/><details><summary>{s.example}</summary><p>{application?.example??t(a.source.example)}</p><p style={{whiteSpace:'pre-wrap'}}>{application?.template??t(a.source.template)}</p></details></>}<Button type="submit">{a.type==='exam'?s.exam:s.submit}</Button></form>:<p>{!entitled?t('Este curso práctico está incluido en Pro y Enterprise, con examen y certificado sin cargo adicional al aprobar.'):!unlocked?s.locked:s.projectNote}</p>}
 {latest?.key===a.key&&<div role="status"><h3>{s.feedback}</h3><ul>{questions.map((q,i)=><li key={i}>{latest.answers[i]===q.correct?'✓':'↻'} {application?q.feedback:t(q.feedback)}</li>)}</ul></div>}
 {debrief&&<PositionExamDebrief report={debrief} locale={locale} organizationId={org} translateCompetency={t}/>}
 <h3>{t('Competencias')}</h3><ul>{a.source.competencies.map(k=><li key={k}>{t(COMPETENCIES[k])}</li>)}</ul><ul>{a.source.sourceUrls.map(url=><li key={url}><a href={url} rel="noreferrer" target="_blank">{s.reference}</a></li>)}</ul>
 </section>;
 };
 return <LocalizedContent><main className="wrap workplace-route"><LearnSwitcher current="route"/><h1>{s.title}</h1><p className="oxp-summary">{s.intro}</p><p className="notice">{s.notice}</p><p role="note" className="program-beta-notice">{s.languageBeta} {locale!=='es'&&<Link prefetch={false} href={"/help/suggestions?item="+encodeURIComponent(item?.key??program.lessons[0].key)+"&lang="+encodeURIComponent(locale)}>{s.reportTranslation}</Link>}</p>{(params.result==='saved'||params.result==='passed')&&<OrbitMilestoneFeedback kind={params.result==='passed'?'approved':'submitted'}/>}
 {params.result&&<p role="status">{params.result==='passed'?s.approved:params.result==='failed'?s.failed:params.result==='saved'?s.saved:s.blocked}</p>}
 <section className="card"><h2>{s.choose}</h2>{assignedPosition&&<p role="status">Posición asignada por tu equipo: <b translate="no">{program.title}</b>. Las actividades de otras posiciones no están disponibles.</p>}{!assignedPosition&&<form action="/api/positions" method="post"><input type="hidden" name="action" value="position"/>{org&&<input type="hidden" name="organization_id" value={org}/>}<label>{s.choose}<select name="position" defaultValue={program.key}>{Object.values(POSITION_PROGRAMS).map(p=><option key={p.key} value={p.key} translate="no">{p.title}</option>)}</select></label><Button type="submit">{s.savePosition}</Button></form>}<nav>{!assignedPosition&&<><Link href={base+(org?'&':'?')+'diagnostic=1'}>{s.diagnostic}</Link> · </>}<Link href={routeBase}>{s.continue}</Link>{!assignedPosition&&<> · <Link href="/role-training">{s.legacy}</Link></>}{!assignedPosition&&<> · <Link href="/dashboard?view=learning#my-learning-path">{s.technical}</Link></>}</nav></section>
 {!params.diagnostic&&!item&&<LearningRouteMap map={positionRouteMap(program,progressFor(program.key),locale,org)}/>}
 <CompetencyPanel evidence={displayEvidence} profile={state.person.profile} org={org} userId={state.session.user.id} scopedPositionOnly={Boolean(assignedPosition)}/>
 {params.diagnostic?<><h2>{s.diagnostic}</h2><p>{s.diagnosticNote}</p>{POSITION_DIAGNOSTICS.map(renderItem)}<h3>{s.recommended}</h3><p>{t(COMPETENCIES[state.person.summary.competencies.slice().sort((a,b)=>a.level-b.level||a.count-b.count)[0].key])}</p></>:item?renderItem(item):<><h2 translate="no">{program.title}</h2><div className="gds-kpis">{[[totals.levels,s.level],[totals.lessons,s.lessons],[totals.exercises,s.exercises],[totals.questions,s.questions],[totals.projects,s.projects]].map(([n,label])=><div className="card gds-kpi" key={String(label)}><p className="gds-kpi-label">{label}</p><p className="gds-kpi-value">{n}</p></div>)}</div><progress max={totals.levels} value={passed.size} aria-label={s.approved}/><p>{passed.size}/{totals.levels} · {s.approved}</p>{passed.size===totals.levels&&<p><Link href="/certificates">{s.certificate}</Link></p>}<p>{s.hours} {totals.hours} h</p><div className="gds-level-grid">{program.levels.map(l=><section className="card" key={l.number}><details className="oxp-disclosure" open={l.number===program.levels.find(level=>!passed.has(level.number))?.number}><summary>{s.level} {l.number} · {l.title[locale]} {passed.has(l.number)?'✓':''}</summary><ul>{program.lessons.filter(a=>a.level===l.number).map(a=><li key={a.key}><Link href={link(a.key)}>{title(a)}</Link> {state.completed.has(a.key)&&'✓'}</li>)}</ul>{program.projects.filter(a=>a.level===l.number).map(a=><p key={a.key}><Link href={link(a.key)}>{l.number===15?s.finalRequired:title(a)}</Link> · {projects.has(l.number)?s.finalPassed:s.finalPending}{l.number===15&&projects.has(l.number)&&!org&&<> · <Link href="/portfolio">{s.portfolioLink}</Link></>}</p>)}<Link className="btn secondary" href={link(positionExamKey(program,l.number))}>{s.exam}</Link></details></section>)}</div>{program.optional.length>0&&<><h2>{s.optional}</h2><ul>{program.optional.map(a=><li key={a.key}><Link href={link(a.key)}>{title(a)}</Link></li>)}</ul></>}{org&&!assignedPosition&&<Link href={'/role-training/review?organization_id='+org}>{s.review}</Link>}</>}
 </main></LocalizedContent>;
}
