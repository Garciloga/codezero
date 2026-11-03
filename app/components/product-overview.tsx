import LocalizedContent from './localization/server';
import Link from 'next/link';
import {PRODUCT_AUDIENCES} from '../../lib/product-status';

export default function ProductOverview(){return <LocalizedContent><section className="public-section" aria-label="Garciloga individual y en equipo">
  <p className="public-eyebrow">Una plataforma, distintos caminos</p><h2>Personas, líderes y empresas: un recorrido conectado</h2>
  <div className="grid grid3">{PRODUCT_AUDIENCES.map(item=><article className="card" key={item.href}><h3>{item.title}</h3><p>{item.text}</p><Link prefetch={false} className="btn secondary" href={item.href}>Conocer el recorrido →</Link></article>)}</div>
</section></LocalizedContent>;}

