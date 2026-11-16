import {translatedMetadata} from '../../../lib/localization/metadata';
import LocalizedContent from '../../components/localization/server';
import PublicLink from '../../components/public-link';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';
import {publicMetadata} from '../../../lib/public-metadata';
import {usageGuides} from '../../../lib/public-usage-guides';

export async function generateMetadata(){return translatedMetadata(publicMetadata('Guías de uso','Cómo pedir vacaciones, registrar asistencia, consultar documentos y más en Garciloga.','/guias'));}

export default function GuidesPage(){
 return <LocalizedContent><main className="wrap gds-page">
  <header className="gds-block gds-page-intro public-section gds-intro-row">
   <div><span className="pill">AYUDA</span><h1>Guías de uso</h1></div>
   <PublicLink className="btn secondary" href="/help">Centro de ayuda</PublicLink>
  </header>
  <section className="gds-block gds-prose card">
   <ul>{usageGuides.map(g=><li key={g.slug}><PublicLink href={'/guias/'+g.slug}><b>{g.title}</b></PublicLink> — {g.summary}</li>)}</ul>
  </section>
 </main></LocalizedContent>;
}
