import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../lib/admin';
import content from '../../../../../docs/curriculum-drafts/2026-10/professional-needs-20261011.json';
export const dynamic='force-dynamic';
export const metadata={title:'Nuevos retos profesionales · Borrador',robots:{index:false,follow:false}};
type PageProps={searchParams:Promise<{case?:string}>};
export default async function NeedsDraft({searchParams}:PageProps){
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const query=await searchParams;
 const chosen=content.modules.find(m=>m.slug===query.case)??content.modules[0];
 return <main className="wrap">
  <header className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">BORRADOR · NO PUBLICADO</p><h1>Nueve iniciativas · escenarios de trabajo</h1></header><p>Revisión académica exclusiva del propietario. Las elecciones mostradas aquí no califican a usuarios ni alteran el progreso.</p></div><Link href="/admin/curriculum/drafts" className="btn secondary">Volver al editor</Link></header>
  <section className="card"><h2>Seleccionar módulo</h2><div className="public-actions">{content.modules.map(m=><Link key={m.id} href={'?case='+m.slug} className={m.slug===chosen.slug?'btn':'btn secondary'}>{m.title}</Link>)}</div><p>Extensión HR Tech: {content.hrTech.cases.length} casos ficticios. Diagnóstico CS: {content.diagnostic.questions.length} mini casos y otro banco a los 90 días. Ambos requieren revisión antes de habilitarse.</p></section>
  <section className="card"><h2>{chosen.title}</h2><p><strong>Hechos sintéticos:</strong> {chosen.case.facts}</p><p><b>Indicador de referencia:</b> {chosen.case.baselineMetric}</p><h3>Itinerario de seis unidades</h3><ol>{chosen.learningUnits.map(x=><li key={x}>{x}</li>)}</ol><p>Competencias: {chosen.competencies.join(' · ')}</p></section>
  {chosen.case.phases.map((phase,i)=><section className="card" key={phase.phase}><h3>Fase {i+1} · {phase.phase}</h3><p>{chosen.case.pressure}</p><ol type="A">{phase.choices.map(choice=><li key={choice.key}><b>{choice.action}</b><p><strong>Consecuencia heredada:</strong> {choice.branchConstraint}</p><p><strong>Evidencia:</strong> {choice.requiredEvidence.join(' · ')}</p><p>{choice.risk}</p></li>)}</ol></section>)}
  <section className="card"><h2>Diagnóstico inicial de Customer Success · Piloto sin calificación</h2>
   <p>Diez mini casos distintos en 20 a 30 minutos. Solo diagnóstico educativo, sin niveles desbloqueados. El manager verá resultados únicamente tras verificación de permisos, almacenamiento y evaluación.</p>
   <h3>{content.diagnostic.questions[0].facts}</h3>
   <ol type="A">{content.diagnostic.questions[0].choices.map(c=><li key={c.id}><b>{c.action}</b><p>Si eliges esta vía: {c.followOn}</p><p>Entregable: {c.deliverable}</p></li>)}</ol>
   <p><b>Versión día 90:</b> {content.diagnostic.followupDay90[0].prompt}</p>
  </section>
  <section className="card"><h2>Revisión humana previa al lanzamiento</h2><p>Razonamiento y alternativas, 25/100 · evidencia 25 · análisis inicial 20 · impacto 15 · seguridad y ética 15. Un error crítico bloquea la aprobación.</p><p>Español es la fuente. EN/PT/FR continúan beta y necesitan revisión nativa; aún faltan autoría profunda, práctica real y QA de permisos.</p></section>
 </main>;
}
