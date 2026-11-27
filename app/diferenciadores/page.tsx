import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {positionProgram} from '../../lib/position-curriculum';
import {createServerSupabase} from '../../lib/supabase-server';
import {competencyProfile,type CompetencyKey} from '../../lib/competency-matrix';
import {findTrainingActivity,suggestedUnits} from '../../lib/role-training-content';
import {ROLE_WORKFLOWS} from '../../lib/career-role-workflows';
import {careerGpsSnapshot,DIFFERENTIATORS,missionList,skillProofBreakdown,skillProofSnapshot} from '../../lib/differentiators-core.mjs';
import LocalizedContent from '../components/localization/server';
import './diferenciadores.css';
import { Button } from "../ui";

export const metadata={title:'Diferenciadores · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

/** Block 4. Private and read-only: Mission Control, SkillProof and Career GPS over existing data. */
export default async function DifferentiatorsPage({searchParams}:{searchParams:Promise<{compare?:string}>}){
 const account=await accountNavigation();if(!account)redirect('/login');
 const org=account.organization?.organization_id??null;
 const {compare}=await searchParams;
 let unavailable=false;
 const training=roleTrainingEnabled()?await trainingPerson(account.user.id,org).catch(()=>{unavailable=true;return null;}):null;
 const skillproof=training?skillProofSnapshot(training.summary.competencies,training.evidence,{userId:account.user.id,organizationId:org}):null;
 const career=training?careerGpsSnapshot(training.summary.competencies):null;
 const position=training?positionProgram(training.position):null;
 // 4.3: compare against another role profile without changing the saved position.
 const altProfile=training&&compare&&compare!==training.position?training.profiles.find(p=>p.position_key===compare)??null:null;
 const alt=altProfile&&training?careerGpsSnapshot(competencyProfile(training.evidence,altProfile).competencies):null;
 // 4.4: missions come from the person's own assignments (RLS); a read failure is shown, not turned into zero.
 let missions:ReturnType<typeof missionList>|null=null;
 if(org){
  const s=await createServerSupabase();
  const [a,e]=await Promise.all([
   s.from('learning_assignments').select('activity_key,title,due_at').eq('organization_id',org).eq('user_id',account.user.id).limit(500),
   s.from('learning_evidence').select('activity_key,completed').eq('organization_id',org).eq('user_id',account.user.id).limit(1000),
  ]);
  missions=a.error||e.error?null:missionList(a.data??[],e.data??[]);
 }
 const withOrg=(href:string)=>org?href+(href.includes('?')?'&':'?')+'organization_id='+encodeURIComponent(org):href;
 const title=(key:string)=>findTrainingActivity(key)?.title??key;
 return <LocalizedContent><main className="wrap d4-page">
  <header className="d4-heading"><p className="muted">GARCILOGA 360° · BLOQUE 4 · VISTA PREVIA</p><header className="gx-heading"><h1>Misiones, evidencia y carrera</h1></header><p>Un solo punto de partida para transformar práctica revisada en un siguiente paso concreto. Tus resultados son privados y no equivalen a un título, certificado ni evaluación de desempeño.</p></header>
  <nav className="d4-quick" aria-label="Accesos a tus herramientas"><Link className="btn secondary" href="/pasaporte">Pasaporte</Link><Link className="btn secondary" href="/competencies">Competencias</Link><Link className="btn secondary" href={withOrg('/growth')}>Desarrollo profesional</Link><Link className="btn secondary" href="/diferenciadores/escenarios">Scenario Studio</Link></nav>

  <section className="card d4-card" id="mission-control" aria-labelledby="mission-title"><p className="muted">MISSION CONTROL</p><h2 id="mission-title">Tus misiones</h2>
   {!org?<p>Las misiones aparecen cuando una empresa te asigna actividades. Mientras tanto, elige tu práctica en <Link href="/practicar">Practicar</Link>.</p>
    :missions===null?<p role="status">No pudimos leer tus asignaciones. No se muestra como cero; inténtalo de nuevo.</p>
    :missions.items.length?<><p>{missions.pending} pendientes{missions.overdue?` · ${missions.overdue} vencidas`:''}</p><ol className="d4-gaps">{missions.items.map(m=><li key={m.key}><strong>{m.title}</strong><span>{m.due_at?` · ${m.overdue?'venció':'vence'} ${m.due_at.slice(0,10)}`:' · sin fecha'}</span></li>)}</ol>
     <p><Link className="btn secondary" href="/notifications?vista=todo">Ver tareas y avisos</Link></p></>
    :<p>No tienes misiones pendientes. Buen momento para practicar algo nuevo.</p>}
  </section>

  {(!roleTrainingEnabled()||unavailable||!training)&&<div className="card" role="status"><h2>Los indicadores no están disponibles</h2><p>Esta vista no convierte errores de consulta o funciones desactivadas en progreso cero. Tus datos y evidencias permanecen en sus módulos originales.</p></div>}
  {skillproof&&career&&training&&<div className="d4-grid">
   <section className="card d4-card" aria-labelledby="skillproof-title"><p className="muted">SKILLPROOF</p><h2 id="skillproof-title">Lo que sí puedes demostrar</h2>
    <div className="d4-metrics"><div><strong>{skillproof.demonstrated}</strong><span>competencias demostradas</span></div><div><strong>{skillproof.practiced}</strong><span>en práctica</span></div><div><strong>{skillproof.reviewedProjects}</strong><span>proyectos únicos revisados</span></div></div>
    <p className="muted">Una competencia demostrada requiere nivel 3 o 4 y al menos tres evidencias independientes. Solo cuenta evidencia con revisión humana válida; la de más de un año se marca para renovar.</p>
    {skillproof.skills.filter(s=>s.status!=='developing').map(s=>{const items=skillProofBreakdown(training.evidence,s.key);return <details key={s.key}><summary>{s.name} · nivel {s.level}/4 · {items.length} evidencias revisadas</summary>
     {items.length?<ul>{items.map(i=><li key={i.id}><time dateTime={i.observed_at}>{i.observed_at.slice(0,10)}</time> · {title(i.activity_key)} · {i.score}/4{i.freshness==='renew'?' · por renovar':''}</li>)}</ul>:<p className="muted">Aún sin evidencia con revisión humana.</p>}</details>;})}
    <p className="muted">SkillProof es privado: no genera certificados ni enlaces públicos. Para compartir, usa tu portafolio, donde tú decides qué publicar.</p>
    <Link className="btn secondary" href="/portfolio">Portafolio y opciones para compartir →</Link>
   </section>
   <section className="card d4-card" aria-labelledby="career-gps-title"><p className="muted">CAREER GPS</p><h2 id="career-gps-title">Tu próxima prioridad</h2>
    {career.hasProfile?<><p>Perfil de referencia: <strong>{position?.title??'Puesto seleccionado'}</strong></p><p><strong>{career.covered} de {career.considered}</strong> competencias cumplen el nivel esperado y el mínimo de evidencias independientes.</p>
     {career.topPriorities.length?<ol className="d4-gaps">{career.topPriorities.map(g=><li key={g.key}><strong>{g.name}</strong><span> Nivel validado {g.level}/4 · Meta {g.expected}/4 · {g.count} evidencias</span>
      {suggestedUnits(g.key as CompetencyKey).length>0&&<span> · Practica: {suggestedUnits(g.key as CompetencyKey).map((u,i)=><span key={u.key}>{i?', ':''}<Link prefetch={false} href={withOrg(`/role-training?route=${u.route==='common'?'customer_success':u.route}&activity=${u.key}`)}>{u.title}</Link></span>)}</span>}</li>)}</ol>
      :<p>Las competencias del perfil cumplen los criterios técnicos actuales.</p>}
    </>:<p>Elige un puesto en tu ruta para definir niveles esperados y obtener recomendaciones basadas en competencias.</p>}
    <form method="get" action="/diferenciadores"><label>Comparar con otro puesto<select name="compare" defaultValue={compare??''}><option value="">Elegir puesto</option>{training.profiles.filter((p,i,all)=>all.findIndex(x=>x.position_key===p.position_key)===i&&p.position_key!==training.position).map(p=><option key={p.position_key} value={p.position_key}>{ROLE_WORKFLOWS[p.position_key as keyof typeof ROLE_WORKFLOWS]?.title??p.position_key}</option>)}</select></label> <Button variant="secondary" type="submit">Comparar</Button></form>
    {alt&&altProfile&&<div><h3>Si apuntaras a {ROLE_WORKFLOWS[altProfile.position_key as keyof typeof ROLE_WORKFLOWS]?.title??altProfile.position_key}</h3><p>{alt.covered} de {alt.considered} competencias ya cumplen.</p>
     {alt.topPriorities.length?<ol className="d4-gaps">{alt.topPriorities.map(g=><li key={g.key}><strong>{g.name}</strong><span> Nivel {g.level}/4 · Meta {g.expected}/4</span></li>)}</ol>:<p className="gds-empty-inline">Sin brechas frente a ese perfil.</p>}<p className="muted">Comparar no cambia tu puesto guardado.</p></div>}
    <p className="muted">Este comparativo orienta tu aprendizaje; no es un indicador de contratación, desempeño laboral ni promoción.</p>
    <Link className="btn secondary" href={withOrg('/role-training/career-map')}>Ver mapa de carrera →</Link>
   </section>
  </div>}
  <section className="d4-roadmap" aria-labelledby="d4-products"><h2 id="d4-products">Los cinco diferenciadores</h2><div className="d4-products">{DIFFERENTIATORS.map(item=><article className="card" key={item.key}><h3>{item.title}</h3><p>{item.description}</p><p className="muted">{item.key==='team-radar'?'Disponible para managers en cada empresa':item.status==='pilot'?'Disponible en vista previa':'Planeado · sin activar'}</p>{item.href&&<Link className="btn secondary" href={item.key==='career-gps'?withOrg(item.href):item.key==='team-radar'&&org?`/teams/${org}/radar`:item.href}>Abrir →</Link>}</article>)}</div></section>
 </main></LocalizedContent>;
}
