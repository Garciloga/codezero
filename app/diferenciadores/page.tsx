import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {positionProgram} from '../../lib/position-curriculum';
import {careerGpsSnapshot,DIFFERENTIATORS,skillProofSnapshot} from '../../lib/differentiators-core.mjs';
import LocalizedContent from '../components/localization/server';
import './diferenciadores.css';

export const metadata={title:'Diferenciadores · Garciloga',robots:{index:false,follow:false}};

/** Block 4 pilot. Private, read-only, independently releasable from current navigation. */
export default async function DifferentiatorsPage(){
 const account=await accountNavigation();if(!account)redirect('/login');
 const org=account.organization?.organization_id??null;
 let unavailable=false;
 const training=roleTrainingEnabled()?await trainingPerson(account.user.id,org).catch(()=>{unavailable=true;return null;}):null;
 const skillproof=training?skillProofSnapshot(training.summary.competencies,training.evidence,{userId:account.user.id,organizationId:org}):null;
 const career=training?careerGpsSnapshot(training.summary.competencies):null;
 const position=training?positionProgram(training.position):null;
 const withOrg=(href:string)=>org?href+(href.includes('?')?'&':'?')+'organization_id='+encodeURIComponent(org):href;
 return <LocalizedContent><main className="wrap d4-page">
  <header className="d4-heading"><p className="muted">GARCILOGA 360° · BLOQUE 4 · VISTA PREVIA</p><h1>Misiones, evidencia y carrera</h1><p>Un solo punto de partida para transformar práctica revisada en un siguiente paso concreto. Tus resultados son privados y no equivalen a un título, certificado o promesa de empleo.</p></header>
  <nav className="d4-quick" aria-label="Accesos a tus herramientas"><Link className="btn secondary" href="/pasaporte">Pasaporte</Link><Link className="btn secondary" href="/competencies">Competencias</Link><Link className="btn secondary" href={withOrg('/growth')}>Desarrollo profesional</Link></nav>
  {(!roleTrainingEnabled()||unavailable||!training)&&<div className="card" role="status"><h2>Los indicadores no están disponibles</h2><p>Esta vista no convierte errores de consulta o funciones desactivadas en progreso cero. Tus datos y evidencias permanecen en sus módulos originales.</p></div>}
  {skillproof&&career&&<div className="d4-grid">
   <section className="card d4-card" aria-labelledby="skillproof-title"><p className="muted">SKILLPROOF · PILOTO</p><h2 id="skillproof-title">Lo que sí puedes demostrar</h2>
    <div className="d4-metrics"><div><strong>{skillproof.demonstrated}</strong><span>competencias demostradas</span></div><div><strong>{skillproof.practiced}</strong><span>en práctica</span></div><div><strong>{skillproof.reviewedProjects}</strong><span>proyectos únicos revisados</span></div></div>
    <p className="muted">Una competencia demostrada requiere nivel 3 o 4 y al menos tres evidencias independientes en el motor de competencias. Los proyectos cuentan solo con revisión humana válida.</p>
    <Link className="btn secondary" href="/pasaporte">Inspeccionar evidencias →</Link>
   </section>
   <section className="card d4-card" aria-labelledby="career-gps-title"><p className="muted">CAREER GPS · PILOTO</p><h2 id="career-gps-title">Tu próxima prioridad</h2>
    {career.hasProfile?<><p>Perfil de referencia: <strong>{position?.title??'Puesto seleccionado'}</strong></p><p><strong>{career.covered} de {career.considered}</strong> competencias cumplen el nivel esperado y el mínimo de evidencias independientes.</p>
     {career.topPriorities.length?<ol className="d4-gaps">{career.topPriorities.map(g=><li key={g.key}><strong>{g.name}</strong><span> Nivel validado {g.level}/4 · Meta {g.expected}/4 · {g.count} evidencias</span></li>)}</ol>:<p>Las competencias del perfil cumplen los criterios técnicos actuales. El siguiente paso se acuerda con revisión de evidencia y contexto.</p>}
     <p className="muted">Este comparativo orienta tu aprendizaje; no es un indicador de contratación, desempeño laboral ni promoción.</p>
    </>:<p>Elige un puesto en tu ruta para definir niveles esperados y obtener recomendaciones basadas en competencias.</p>}
    <Link className="btn secondary" href={withOrg('/role-training/career-map')}>Ver mapa de carrera →</Link>
   </section>
  </div>}
  <section className="d4-roadmap" aria-labelledby="d4-products"><h2 id="d4-products">Los cinco diferenciadores</h2><div className="d4-products">{DIFFERENTIATORS.map(item=><article className="card" key={item.key}><h3>{item.title}</h3><p>{item.description}</p><p className="muted">{item.status==='pilot'?'Primera integración en esta vista privada':'Planeado · sin activar'}</p>{item.href&&<Link className="btn secondary" href={item.key==='career-gps'?withOrg(item.href):item.href}>Abrir función existente →</Link>}</article>)}</div></section>
 </main></LocalizedContent>;
}
