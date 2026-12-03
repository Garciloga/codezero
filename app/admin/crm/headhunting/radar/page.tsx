import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {demandRadar,uniqueSkill} from '../../../../../lib/harkat/headhunting-15';
import {candidateShareEligible} from '../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../lib/talent/network/model.ts';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../headhunting.css';
import '../operador/operador.css';
import {buttonClass} from '../../../../ui';
import styles from '../operations.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Radar privado de demanda de posiciones',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function HarkatDemandRadar(){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase();
 const [requests,people]=await Promise.all([
  db.from('talent_employer_requests').select('id,position_key,position_title,competencies,created_at,status,organization_id').order('created_at',{ascending:false}).limit(1000),
  db.from('talent_network_candidates').select('id,skills,status,consents,source,source_id').limit(2000)
 ]);
 if(requests.error||people.error)
  return <main className="wrap harkat-headhunter"><header className="gx-heading"><h1>Radar de posiciones</h1></header><p role="alert">No se pudo leer la demanda completa. No presentamos oportunidades calculadas con datos incompletos.</p></main>;
 const req=requests.data??[],pool=people.data??[];
 const complete=req.length<1000&&pool.length<2000;
 const radar=demandRadar(req);
 const consented=pool.filter(p=>candidateShareEligible(p as Candidate));
 const skills=new Map<string,number>();
 for(const p of consented){
  const declaredSkills:string[]=Array.isArray(p.skills)?p.skills.filter((v:unknown):v is string=>typeof v==='string'):[];
  for(const skill of new Set(declaredSkills.map(uniqueSkill).filter(Boolean))){
   skills.set(skill,(skills.get(skill)??0)+1);
  }
 }
 const demanded=[...new Set(radar.flatMap(x=>x.skills.map(y=>uniqueSkill(y.name))))];
 const unmet=complete?demanded.filter(s=>(skills.get(s)??0)===0).length:null;
 const distinctCompanies=new Set(req.filter(x=>Date.parse(x.created_at)>=Date.now()-90*86400000)
  .map(x=>x.organization_id)).size;
 return <main className={`wrap crm-x crm-owner-ui harkat-headhunter hh15 ${styles.page}`}>
  <header className={`hh-hero ${styles.hero}`}><div className="gx-heading"><p className="gx-eyebrow">HARKAT · INTELIGENCIA DE DEMANDA · SOLO PROPIETARIO</p><h1>Radar de posiciones y oportunidades</h1>
   <p>Solicitudes de empresas durante los últimos 90 días, competencias repetidas y cobertura declarativa del Talent Network con consentimiento vigente. Es inteligencia descriptiva: nunca un algoritmo que elige o rechaza personas.</p>
  </div><nav className={styles.nav} aria-label="Secciones relacionadas"><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/headhunting">Centro Harkat</Link><Link className={buttonClass({variant:'secondary'})} href="/admin/talent/sourcing">Sourcing privado</Link><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/headhunting/agenda">Agenda y SLA</Link></nav></header>
  <div className={`hh15-stats ${styles.metrics}`}>
   <article><strong>{radar.reduce((sum,x)=>sum+x.requests,0)}</strong><span>Solicitudes de los últimos 90 días</span></article>
   <article><strong>{radar.length}</strong><span>Posiciones distintas solicitadas</span></article>
   <article><strong>{distinctCompanies}</strong><span>Empresas que solicitaron posiciones</span></article>
   <article><strong>{unmet==null?'No verificable':unmet}</strong><span>Competencias sin coincidencia declarada en red consentida</span></article>
  </div>
  <nav className="head-jumps" aria-label="Secciones del radar"><a href="#demanda">Demanda por posición</a><a href="#lectura">Lectura comercial</a></nav>
  {!complete&&<p role="alert" className="hh15-note">Las fuentes alcanzaron el límite de lectura. Se ocultan estimaciones de cobertura y escasez para evitar conclusiones incorrectas; filtra el expediente en la fuente original.</p>}
  <section className={`crm-card hh15-panel ${styles.panel}`}><h2>Demanda observada por posición</h2>
   {!radar.length?<p>Sin solicitudes de headhunting en el período. Las oportunidades comerciales aparecerán cuando haya demanda registrada por empresas.</p>:
    <div className="hh15-cards">{radar.map(x=><article className="hh15-subcard" key={x.key}>
     <h3>{x.title}</h3>
     <p><strong>{x.requests}</strong> solicitud(es) en 90 días</p>
     <h4>Competencias frecuentes en los briefs</h4>
     {!x.skills.length?<p>Los briefs de esta posición no tienen competencias documentadas.</p>:
      <ul>{x.skills.map(y=><li key={uniqueSkill(y.name)}>
       <strong>{y.name}</strong> · {y.count} mención(es)
       {complete&&<span> · {skills.get(uniqueSkill(y.name))??0} persona(s) en la red con habilidad declarada y consentimiento actual</span>}
      </li>)}</ul>}
     <p className="hh15-note">La ausencia de coincidencias declaradas señala investigación adicional, no inexistencia de talento ni falta de capacidad.</p>
    </article>)}</div>}
  </section>
  <section className={`crm-card hh15-panel ${styles.panel}`}><h2>Lectura comercial responsable</h2>
   <p>Prioriza alianzas de sourcing, capacitación y nuevas guías de evaluación donde hay demanda repetida y escasa evidencia disponible. El radar no utiliza salarios de candidatos, contactos, nombres, evaluaciones privadas ni datos de otras cuentas en una vista empresarial.</p>
   <p>Las cifras de red indican solamente habilidades **declaradas** bajo consentimiento vigente: no equivalen a disponibilidad, desempeño probado, compatibilidad automática ni probabilidad de contratación.</p>
   <div className="hh15-links"><Link href="/admin/talent/sourcing">Continuar búsqueda humana</Link>
    <Link href="/admin/crm/headhunting">Abrir empresas y expedientes</Link></div>
  </section>
 </main>;
}
