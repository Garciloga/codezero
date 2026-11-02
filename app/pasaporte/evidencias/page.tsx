import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../../lib/role-training-server';
import LocalizedContent from '../../components/localization/server';
export const metadata={title:'Mis evidencias profesionales · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function MyEvidence(){
 const account=await accountNavigation();
 if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const org=account.organization?.organization_id??null;
 let unavailable=false;
 const training=roleTrainingEnabled()?await trainingPerson(account.user.id,org).catch(()=>{unavailable=true;return null;}):null;
 const reviewed=(training?.evidence??[])
   .filter(e=>(e.review_source==='manager'||e.review_source==='admin')&&!e.critical_errors.length)
   .sort((a,b)=>b.observed_at.localeCompare(a.observed_at));
 const unique=reviewed.filter((e,i)=>reviewed.findIndex(v=>v.independent_key===e.independent_key)===i).slice(0,15);
 return <LocalizedContent><main className="wrap gx-page" style={{paddingBlock:'2rem'}}>
  <header className="card"><span className="pill">Tu información privada</span><h1>Mis evidencias profesionales</h1>
   <p>Este historial reúne actividades con revisión humana y sin errores críticos registrados. No equivale a acreditación externa ni predice contratación.</p>
   <Link href="/pasaporte" className="btn secondary">Volver al pasaporte</Link></header>
  {unavailable?<p role="status" className="card">No pudimos consultar tus evidencias ahora. No mostramos la ausencia temporal como falta de progreso.</p>:
    <section className="card"><h2>{unique.length} evidencias independientes revisadas</h2>
     {unique.length?<ul>{unique.map(e=><li key={e.id} style={{marginBottom:18}}>
       <strong translate="no">{e.activity_key}</strong>
       <p>Fecha: <time dateTime={e.observed_at}>{e.observed_at.slice(0,10)}</time> · {e.kind==='capstone'?'Proyecto final':e.kind==='project'?'Proyecto':e.kind==='deliverable'?'Entregable':'Ejercicio'} · Revisión {e.review_source==='admin'?'administrativa':'de responsable'}</p>
     </li>)}</ul>:<p>Aún no hay evidencias revisadas por una persona en este recorrido. Puedes completar actividades de tu ruta y solicitar revisión cuando corresponda.</p>}
     <p className="muted">Las evidencias siguen siendo privadas. Compartir material mediante el portafolio es una acción voluntaria separada, con sus propias revisiones y permisos.</p>
    </section>}
  <nav className="card" aria-label="Acciones de tu trayectoria">
   <h2>¿Qué sigue?</h2><div className="public-actions">
    <Link className="btn secondary" href="/competencies">Ver competencias y rúbricas</Link>
    <Link className="btn secondary" href="/portfolio">Elegir qué compartir</Link>
    <Link className="btn secondary" href="/certificates">Ver certificados obtenidos</Link>
   </div>
  </nav>
 </main></LocalizedContent>;
}
