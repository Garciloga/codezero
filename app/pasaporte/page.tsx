import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {positionProgram} from '../../lib/position-curriculum';
import {createServerSupabase} from '../../lib/supabase-server';
import {passportStatus} from '../../lib/professional-passport';
import {skillproofLinksEnabled} from '../../lib/evolution/skillproof/proofs';
import type {PassportProofRow} from '../../lib/evolution/skillproof/passport-summary';
import PassportSkillProofPanel from '../components/passport-skillproof-panel';
import LocalizedContent from '../components/localization/server';
import LineIcon from '../components/line-icon';
import {localeContext} from '../../lib/localization/server';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import "../design-system/tokens.css";
import "../design-system/app-components.css";
import CompetencyProvenance from '../components/enterprise/competency-provenance';

export const metadata={title:'Mi pasaporte profesional',robots:{index:false,follow:false}};
export default async function Passport(){
  const account=await accountNavigation();if(!account)redirect('/login');
  if(account.profile?.status!=='active')redirect('/profile');
  const org=account.organization?.organization_id??null;
  const {locale}=await localeContext(),provenanceCopy=competencyProvenanceCopy(locale);
  let unavailable=false;
  const training=roleTrainingEnabled()?await trainingPerson(account.user.id,org).catch(()=>{unavailable=true;return null;}):null;
  const program=positionProgram(training?.position);
  const skills=training?.summary.competencies??[];
  const demonstrated=skills.filter(c=>c.level>=3&&c.count>=3);
  const reviewed=training?.evidence.filter(e=>['manager','admin'].includes(e.review_source)&&!e.critical_errors.length)??[];
  const projects=reviewed.filter(e=>e.kind==='project'||e.kind==='capstone').sort((a,b)=>b.observed_at.localeCompare(a.observed_at));
  const uniqueProjects=projects.filter((e,i)=>projects.findIndex(other=>other.independent_key===e.independent_key)===i);
  const supabase=await createServerSupabase();
  const certificates=await supabase.from('certificates').select('id',{count:'exact',head:true}).eq('user_id',account.user.id);
  // Owner-only proof records: keep both identity filters even when RLS is enabled.
  const proofRead=org&&skillproofLinksEnabled()?await supabase.from('skillproof_proofs')
    .select('id,organization_id,subject_id,competency,evidence_ids,status,revision,requested_at,decided_at')
    .eq('organization_id',org).eq('subject_id',account.user.id)
    .order('requested_at',{ascending:false}).limit(200):null;
  const proofRows:PassportProofRow[]|null=proofRead&&!proofRead.error?proofRead.data as PassportProofRow[]:null;
  return <LocalizedContent><main className="wrap gx-page gds-app" data-experience="pasaporte">
    <header className="gx-heading"><p className="gx-eyebrow">TU PASAPORTE PROFESIONAL</p><h1 translate="no">{account.profile?.full_name||'Mi desarrollo'}</h1><p>{program?.title??'Construye tu trayectoria, una evidencia a la vez.'}</p></header>
    <section className="gx-mission gx-passport-hero"><span className="gx-mission-icon"><LineIcon kind="certificate"/></span><p className="gx-eyebrow">LO QUE HAS DEMOSTRADO</p><h2>{demonstrated.length?`${demonstrated.length} habilidades con autonomía validada`:'Tu experiencia empieza a tomar forma.'}</h2><p>{demonstrated.length?'Cada habilidad está vinculada a actividades y revisiones. Consulta su nivel y sus evidencias.':'Completa actividades de tu ruta y reúne evidencias revisadas para mostrar tus habilidades.'}</p><Link className="gx-text-link" href="/mi-diagnostico">Consultar mi punto de partida →</Link><Link className="gx-button" href="/pasaporte/evidencias">Mis evidencias revisadas <span aria-hidden="true">→</span></Link><Link className="gx-button" href="/portfolio">Ver mi portafolio <span aria-hidden="true">→</span></Link><small>Tu pasaporte es privado. Compartir tu portafolio requiere tu elección explícita.</small></section>
    <section className="gx-panel" aria-labelledby="passport-skills"><div className="gx-section-heading"><h2 id="passport-skills">Habilidades</h2><Link className="gx-text-link" href="/competencies">Ver análisis completo →</Link></div>
      {unavailable?<p role="status">No pudimos consultar tus evidencias. Intenta de nuevo; no mostramos este fallo como progreso cero.</p>:skills.length?<ul className="gx-skills">{skills.map(skill=>{const status=passportStatus(skill.level,skill.count),canonical=training?.competencyView.competencies.find(row=>row.key===skill.key);return <li key={skill.key}><details><summary><span className="gx-icon"><LineIcon kind="learning"/></span><span className="gx-skill-name">{skill.name}</span><span className={'gx-status '+status.key}>{status.label}</span></summary><div className="gx-skill-detail"><p>{skill.label} · {skill.count} evidencias independientes válidas.</p><p>{skill.expected===null?'Elige un puesto para comparar el nivel esperado.':canonical?.validatedLevel==null?provenanceCopy.unknown:`Nivel validado: ${canonical.validatedLevel}/4 · Esperado para tu puesto: ${skill.expected}/4.`}</p>{skill.evidence.length?<ul>{skill.evidence.slice(0,3).map(e=><li key={e.id}><span translate="no">{e.activity_key}</span> · <time dateTime={e.observed_at}>{e.observed_at.slice(0,10)}</time> · {e.review_source==='self'?'Autoevaluación':e.review_source==='auto'?'Revisión automática':'Revisión humana'}</li>)}</ul>:<p>Esta habilidad aún no tiene evidencias registradas.</p>}<Link className="gx-text-link" href="/competencies">Consultar rúbricas e historial →</Link></div></details></li>;})}</ul>:<p>Las habilidades aparecerán cuando tengas actividades registradas. <Link href="/positions">Explorar mi ruta</Link></p>}
    </section>
    {skillproofLinksEnabled()&&<PassportSkillProofPanel rows={proofRows} userId={account.user.id} organizationId={org} locale={locale}/>}
    {training&&<CompetencyProvenance view={training.competencyView} locale={locale} evidencePath="/competencies"/>}
    <div className="gx-destinations"><Link href="/certificates"><span className="gx-icon"><LineIcon kind="certificate"/></span><div><h2>Mis certificados</h2><p>{certificates.error?'Consultar certificados disponibles':`${certificates.count??0} certificados registrados`}</p></div><span aria-hidden="true">↗</span></Link><Link href={'/role-training/career-map'+(org?'?organization_id='+org:'')}><span className="gx-icon"><LineIcon kind="learning"/></span><div><h2>Mi siguiente puesto</h2><p>Explora rutas y requisitos para crecer.</p></div><span aria-hidden="true">↗</span></Link></div>
    <section className="gx-panel"><h2>Proyectos con revisión humana</h2>{uniqueProjects.length?<ul className="gx-projects">{uniqueProjects.slice(0,4).map(e=><li key={e.id}><LineIcon kind="task"/><div><strong translate="no">{e.activity_key}</strong><p>{e.observed_at.slice(0,10)} · Evidencia revisada</p></div></li>)}</ul>:<p>{unavailable?'Los proyectos no están disponibles en este momento.':'Todavía no hay proyectos con revisión humana en este espacio de aprendizaje.'}</p>}<Link className="gx-text-link" href="/portfolio">Elegir qué compartir →</Link></section>
  </main></LocalizedContent>;
}
