import {translatedMetadata} from '../../../lib/localization/metadata';
import LocalizedContent from '../../components/localization/server';
import PublicLink from '../../components/public-link';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';
import {publicMetadata} from '../../../lib/public-metadata';
import {usageGuides,type UsageGuideAudience} from '../../../lib/public-usage-guides';

const AUDIENCES:{key:UsageGuideAudience;label:string}[]=[
 {key:'empleado',label:'Para empleados'},
 {key:'aprendizaje',label:'Aprendizaje y desarrollo'},
 {key:'lider',label:'Team leaders y managers'},
 {key:'administrador',label:'Administradores'},
 {key:'carreras',label:'Carreras y empleabilidad'}
];

export async function generateMetadata(){return translatedMetadata(publicMetadata('Guías de uso','Cómo pedir vacaciones, registrar asistencia, estudiar, gestionar equipos y administrar tu empresa en Garciloga.','/guias'));}

export default function GuidesPage(){
 return <LocalizedContent><main className="wrap gds-page">
  <header className="gds-block gds-page-intro public-section gds-intro-row">
   <div><span className="pill">AYUDA</span><h1>Guías de uso</h1></div>
   <PublicLink className="btn secondary" href="/help">Centro de ayuda</PublicLink>
  </header>
  <section className="gds-block gds-prose card">
   {AUDIENCES.map(a=>{const items=usageGuides.filter(g=>g.audience===a.key);return items.length?<div key={a.key}>
    <h2>{a.label}</h2>
    <ul>{items.map(g=><li key={g.slug}><PublicLink href={'/guias/'+g.slug}><b>{g.title}</b></PublicLink> — {g.summary}</li>)}</ul>
   </div>:null;})}
  </section>
 </main></LocalizedContent>;
}
