import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {personalInsights,nextPersonalFocus} from '../../lib/skills-intelligence/personal';
import {suggestedUnits} from '../../lib/role-training-content';
import LocalizedContent from '../components/localization/server';
import {IntroGuideFinish} from '../components/intro-guides';
export const metadata={title:'Mi punto de partida · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function MyBaseline(){
 const account=await accountNavigation();
 if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const orgId=account.organization?.organization_id??null;
 let unavailable=false;
 const person=roleTrainingEnabled()?await trainingPerson(account.user.id,orgId).catch(()=>{unavailable=true;return null;}):null;
 const source=person?.summary.competencies??[];
 const insights=personalInsights(source);
 const focus=nextPersonalFocus(source);
 const activity=focus?suggestedUnits(focus.key as Parameters<typeof suggestedUnits>[0])[0]:null;
 const href=activity?'/role-training?'+(orgId?'organization_id='+encodeURIComponent(orgId)+'&':'')+'activity='+encodeURIComponent(activity.key):'/competencies';
 return <LocalizedContent><main className="wrap editorial-page garciloga-orientation-page" style={{paddingBlock:'2rem'}}>
  <header className="editorial-hero"><span className="pill">Diagnóstico basado en evidencias · Privado</span>
   <h1>Tu punto de partida profesional</h1>
   <p className="editorial-lead">Mostramos niveles únicamente cuando existen evidencias suficientes en tu historial. La referencia por puesto no equivale a rendimiento laboral ni certificación externa.</p>
   <div className="public-actions"><Link className="btn secondary" href="/competencies">Mis competencias</Link>
    <Link className="btn secondary" href="/primeros-pasos">Primeros pasos</Link></div>
  </header>
  {unavailable?<section className="card" role="status"><h2>Evidencias temporalmente no disponibles</h2>
   <p>No convertimos un error de lectura en una puntuación de cero. Intenta de nuevo cuando el servicio esté disponible.</p></section>
  :!person?<section className="card"><h2>Evaluación por puesto no habilitada</h2>
   <p>Tu cuenta puede continuar con los programas y el pasaporte disponible. No se calculará un nivel sin fuente válida.</p>
   <Link href="/programas">Explorar programas</Link></section>
  :<><section className="card"><h2>Lo que tu evidencia indica</h2>
    {focus?<><strong>{focus.status==='reinforce'?'Área de refuerzo: ':focus.status==='insufficient'?'Primero reúne evidencias de: ':'Continuar desarrollando: '}{focus.name}</strong>
      <p>{focus.reason}</p><Link className="btn accent" href={href}>Explorar mi siguiente práctica</Link></>
     :<p className="gds-empty-inline">No hay competencias disponibles para resumir. Elige un puesto o inicia una ruta.</p>}
    <p className="muted">Sugerencias orientativas; solo una revisión humana y las reglas del programa pueden validar habilidades.</p>
   </section>
   <section className="editorial-section"><h2>Competencias y evidencia disponible</h2>
    <div className="grid grid2">{insights.map(item=><article className="card" key={item.key}>
     <h3>{item.name}</h3>
     <p><strong>{item.level===null?'Sin evidencia suficiente':'Nivel evidenciado: '+item.level+'/4'}</strong></p>
     {item.expected!==null&&<p>Referencia formativa del puesto: {item.expected}/4</p>}
     <p>{item.reason}</p>
    </article>)}</div>
   </section></>}
  <section className="card"><h2>Cómo reunir pruebas de aprendizaje</h2>
   <p>Practica situaciones por puesto, completa entregas, solicita revisión cuando corresponda y consulta los resultados con su procedencia.</p>
   <div className="public-actions"><Link className="btn secondary" href="/role-training">Mi formación por puesto</Link>
    <Link className="btn secondary" href="/pasaporte/evidencias">Mis evidencias privadas</Link></div>
  </section>
  <IntroGuideFinish userId={account.user.id} guide="diagnostico"/>
 </main></LocalizedContent>;
}
