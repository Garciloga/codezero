import LocalizedContent from './localization/server';
import Link from 'next/link';
import {WORKFORCE_AVAILABLE} from '../../lib/public-suite';
import {PRODUCT_AUDIENCES} from '../../lib/product-status';

export default function ProductOverview(){return <LocalizedContent><section className="public-section" aria-label="Garciloga individual y en equipo">
  <p className="public-eyebrow">Una plataforma, distintos caminos</p><h2>Personas, líderes y empresas: un recorrido conectado</h2>
  <div className="grid grid3">{PRODUCT_AUDIENCES.map(item=><article className="card" key={item.href}><h3>{item.title}</h3><p>{item.text}</p><Link prefetch={false} className="btn secondary" href={item.href}>Conocer el recorrido →</Link></article>)}</div>
</section><section className="public-section card" aria-labelledby="workforce-current-title">
  <p className="public-eyebrow">Operación de personas</p><h2 id="workforce-current-title">Jornada, documentos e incorporación en un mismo lugar</h2>
  <div className="grid grid2">{WORKFORCE_AVAILABLE.map(item=><article key={item.name}><h3>{item.name}</h3><p>{item.detail}</p></article>)}</div>
  <p>El acceso depende de la membresía, el plan, el rol y la configuración de la empresa. El archivero y la firma simple están incluidos para miembros activos de todos los planes. La firma simple no es e.firma avanzada ni constancia NOM-151.</p>
  <Link prefetch={false} className="btn secondary" href="/soluciones#workforce">Conocer la operación de personas</Link>
</section></LocalizedContent>;}

