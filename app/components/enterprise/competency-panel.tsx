import GlassPanel from '../glass-panel';
import {createServerSupabase} from '../../../lib/supabase-server';
import type {DevelopmentPlan} from '../../../lib/development-plan';
import LocalizedContent from '../localization/server';
import {COMPETENCIES,LEVEL_LABELS,competencyProfile,type CompetencyEvidence,type JobProfile} from '../../../lib/competency-matrix';
import {TRAINING_NOTICE,suggestedUnits} from '../../../lib/role-training-content';
import Link from 'next/link';
import {Target, ArrowRight, BookOpen, BadgeCheck} from 'lucide-react';
import './competency-orbit-mobile.css';
import { Button, DatePicker } from "../../ui";
function EvidenceReferences({records}:{records:CompetencyEvidence[]}){
 return <LocalizedContent>{records.length?<ul>{records.slice(0,3).map(e=><li key={e.id}><a href={'#evidence-'+e.id}>{e.activity_key} · {e.observed_at.slice(0,10)} · {e.approval_submission_id?'Flujo configurado':e.review_source}</a></li>)}</ul>:<p className="gds-empty-inline">Sin registros para esta competencia.</p>}</LocalizedContent>;
}
export default async function CompetencyPanel({evidence,profile,org,userId,canAssign=false,summary,scopedPositionOnly=false}:{evidence:CompetencyEvidence[];profile:JobProfile|null;org:string|null;userId:string;canAssign?:boolean;summary?:ReturnType<typeof competencyProfile>;scopedPositionOnly?:boolean}){
 const s=summary??competencyProfile(evidence,profile);
 const plans=org&&!scopedPositionOnly?await (await createServerSupabase()).from('learning_development_plans').select('goals,due_at,state').eq('organization_id',org).eq('user_id',userId):null;
 if(plans?.error)throw Error('DEVELOPMENT_PLAN_UNAVAILABLE');
 const activeGoals=(plans?.data??[]).filter(p=>Date.parse(p.due_at)>=Date.now()).flatMap(p=>(p.goals as DevelopmentPlan['goals']));
 const errors=new Map<string,Set<string>>();for(const e of evidence)for(const error of e.critical_errors){if(!errors.has(error))errors.set(error,new Set());errors.get(error)!.add(e.independent_key);}
 return <LocalizedContent><GlassPanel tone="critical" className="training-competency-panel">
  <h2>Competencias por evidencia</h2><details className="orbit-competency-notice"><summary>Sobre la validación de competencias</summary><p role="note">{TRAINING_NOTICE}</p></details>
  <p>{profile?`Perfil esperado: ${profile.position_key} · versión ${profile.version}`:'Elige un puesto de aprendizaje para comparar brechas. No concede permisos de organización.'}</p>
  <section className="orbit-competency-mobile" aria-label="Resumen de competencias y evidencias">
   <div className="orbit-competency-stats">
    <div><span>Competencias</span><strong>{s.competencies.length}</strong></div>
    <div><span>Con evidencia validada</span><strong>{s.competencies.filter(c=>c.level>=3&&c.count>=3).length}</strong></div>
    <div><span>Brechas por revisar</span><strong>{profile?s.competencies.filter(c=>c.expected!==null&&c.level<c.expected).length:'—'}</strong></div>
   </div>
   <h3>Prioridades de desarrollo</h3>
   <p className="orbit-competency-help">Los niveles reflejan evidencias revisadas; la falta de registros no demuestra falta de habilidad.</p>
   {s.gaps.length?s.gaps.map(c=><article className="orbit-competency-card" key={c.key}>
    <header className="orbit-competency-card-head">
     <span className="orbit-competency-card-icon"><Target size={24} aria-hidden="true"/></span>
     <div><h4>{c.name}</h4><span className="orbit-competency-state">Evidencia por reforzar</span></div>
    </header>
    <div className="orbit-competency-numbers"><span>Actual <strong>{c.level}</strong></span><span>Esperado <strong>{c.expected??'—'}</strong></span><span>{c.count} evidencias</span></div>
    <progress max={c.expected??4} value={Math.min(c.level,c.expected??4)} aria-label={'Nivel validado de '+c.name}/>
    <p className="orbit-competency-help">{c.count<3?'Faltan evidencias suficientes; esto no significa falta de habilidad.':'Revisa las evidencias y el nivel esperado para tu puesto.'}</p>
    <details className="orbit-competency-expander"><summary><BookOpen size={18} aria-hidden="true"/>Qué se espera de ti</summary>
     <p>Para tu perfil se espera el nivel {c.expected??'sin definir'} de 4. El nivel validado es {c.level} de 4.</p>
    </details>
    <details className="orbit-competency-expander"><summary><BadgeCheck size={18} aria-hidden="true"/>Evidencias registradas</summary><EvidenceReferences records={c.evidence}/></details>
    {!scopedPositionOnly&&<details className="orbit-competency-expander"><summary><Target size={18} aria-hidden="true"/>Recursos recomendados</summary>
     <ul>{suggestedUnits(c.key).map(u=><li key={u.key}><Link prefetch={false} href={'/role-training?'+(org?'organization_id='+encodeURIComponent(org)+'&':'')+'activity='+encodeURIComponent(u.key)}>{u.title}</Link></li>)}</ul>
    </details>}
    <div className="orbit-competency-actions">
     <details className="orbit-competency-secondary"><summary>Ver detalle</summary><p>Nivel validado {c.level}/4 · esperado {c.expected??"sin definir"}/4 · {c.count} evidencias.</p><EvidenceReferences records={c.evidence}/></details>
     {!scopedPositionOnly&&suggestedUnits(c.key)[0]&&<Link prefetch={false} className="orbit-competency-primary" href={'/role-training?'+(org?'organization_id='+encodeURIComponent(org)+'&':'')+'activity='+encodeURIComponent(suggestedUnits(c.key)[0].key)}>Cómo mejorar <ArrowRight size={16} aria-hidden="true"/></Link>}
    </div>
   </article>):<p className="orbit-competency-no-gap">{profile?'No hay brechas calculables con las evidencias disponibles.':'Selecciona una ruta para conocer los niveles esperados.'}</p>}
   <details className="orbit-competency-overview"><summary>Ver todas las competencias ({s.competencies.length})</summary>
    <ul>{s.competencies.map(c=><li key={c.key}><strong>{c.name}</strong><span>Validado {c.level}/4 · {c.expected===null?'Sin nivel esperado':'Esperado '+c.expected+'/4'} · {c.count} evidencias</span></li>)}</ul>
   </details>
  </section>
  <details className="orbit-competency-desktop-table"><summary>Ver tabla analítica completa de competencias</summary><div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Competencias por evidencia"><table><caption>Niveles demostrados, separados de las calificaciones históricas</caption><thead><tr><th>Competencia</th><th>Nivel validado</th><th>Autoevaluación provisional</th><th>Esperado</th><th>Evidencias</th><th>Rúbrica ponderada</th><th>Tendencia 90 días</th></tr></thead><tbody>{s.competencies.map(c=><tr key={c.key}><th scope="row">{c.name}{activeGoals.some(g=>g.key===c.key)&&<span className="pill">Objetivo activo</span>}</th><td>{c.level} · {c.label}</td><td>{c.provisional>c.level?LEVEL_LABELS[c.provisional]:'—'}</td><td>{c.expected??'Sin perfil'}{c.weight&&` · ${({high:'Alto',medium:'Medio',low:'Bajo'})[c.weight]}`}</td><td>{c.count}</td><td>{c.weightedScore===null?"Sin datos":`${c.weightedScore}/4`}</td><td>{c.trend90===null?'Datos insuficientes':`${c.trend90>0?'+':''}${c.trend90} puntos de rúbrica`}</td></tr>)}</tbody></table></div><p>La rúbrica ponderada da doble peso a los últimos 90 días. El nivel exige además evidencia de autonomía y revisión humana; una media no sustituye esas comprobaciones.</p></details><details className="orbit-competency-extra"><summary>Fortalezas con evidencia</summary>{s.strengths.length?<ul>{s.strengths.map(c=><li key={c.key}>{c.name} · nivel {c.level} · {c.count} evidencias independientes<EvidenceReferences records={c.evidence}/></li>)}</ul>:<p className="gds-empty-inline">Aún no hay evidencia suficiente para señalar fortalezas validadas.</p>}</details>
  <div className={canAssign&&!scopedPositionOnly?"orbit-competency-desktop-gaps orbit-competency-assignable":"orbit-competency-desktop-gaps"}><h3>Brechas y refuerzo</h3>{s.gaps.length?s.gaps.map(c=><div key={c.key}><h4>{c.name}</h4><p>Actual {c.level}; esperado {c.expected}. {c.count<3?'Faltan evidencias; esto no demuestra falta de habilidad.':''}</p>
   <EvidenceReferences records={c.evidence}/>{!scopedPositionOnly&&<ul>{suggestedUnits(c.key).map(u=><li key={u.key}><Link prefetch={false} href={'/role-training?'+(org?'organization_id='+org+'&':'')+'activity='+u.key}>{u.title}</Link></li>)}</ul>}
   {canAssign&&!scopedPositionOnly&&org&&<form action="/api/role-training" method="post"><input type="hidden" name="action" value="reinforce"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="user_id" value={userId}/><fieldset><legend>Asigna de una a tres unidades</legend>{suggestedUnits(c.key).map(u=><label key={u.key} style={{display:'block'}}><input type="checkbox" name="units" value={u.key}/>{u.title}</label>)}</fieldset><DatePicker label="Fecha de entrega" name="due_at" mark="required" /><Button type="submit">Asignar refuerzo</Button><p>Se guarda el nivel anterior y la comparación después de revisión humana.</p></form>}
  </div>):<p className="gds-empty-inline">No hay brechas calculables con el perfil y las evidencias disponibles.</p>}</div>
  <details className="orbit-competency-extra"><summary>Preguntas para el 1:1</summary><ol>{s.questions.map(q=><li key={q}>{q}</li>)}</ol></details>
  <details className="orbit-competency-extra"><summary>Criterio profesional: errores críticos registrados</summary>{errors.size?<ul>{[...errors].map(([key,activities])=><li key={key}>{key} · {activities.size} actividades con registro. Revisa abajo el historial y las correcciones.</li>)}</ul>:<p className="gds-empty-inline">Sin errores críticos registrados. Esto no acredita desempeño laboral real.</p>}</details>
  <details id="evidence-history" className="orbit-competency-extra"><summary>Evidencias e historial de revisión</summary>{evidence.length?<ul>{[...evidence].sort((a,b)=>Date.parse(b.observed_at)-Date.parse(a.observed_at)).map(e=><li key={e.id} id={'evidence-'+e.id}><strong>{e.activity_key}</strong> · {e.approval_submission_id?'Flujo configurado':e.review_source} · <time dateTime={e.observed_at}>{e.observed_at.slice(0,10)}</time><p>{Object.entries(e.competency_scores).map(([key,value])=>`${COMPETENCIES[key as keyof typeof COMPETENCIES]}: ${value}/4`).join(' · ')}</p>{e.feedback&&<p translate="no">{e.feedback}</p>}{e.critical_errors.length>0&&<p>Errores: {e.critical_errors.join(', ')}</p>}</li>)}</ul>:<p className="gds-empty-inline">Sin evidencia registrada.</p>}</details>
 </GlassPanel></LocalizedContent>;
}

