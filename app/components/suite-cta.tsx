import Link from 'next/link';
import LocalizedContent from './localization/server';

/** Shared commercial calls to action: interactive demo, contact and plans. */
export default function SuiteCta({title = 'Lleva Garciloga a tu equipo'}: {title?: string}) {
  return <LocalizedContent><section className="public-close suite-cta" aria-label="Siguientes pasos">
    <h2 style={{color:'#f8fffb'}}>{title}</h2>
    <p style={{color:'#f8fffb'}}>Explora la demostración interactiva, conversa con nuestro equipo o contrata el plan que necesitas.</p>
    <div className="public-actions">
      <Link prefetch={false} className="btn accent" href="/experiencia">Ver demostración interactiva</Link>
      <Link prefetch={false} className="btn secondary" href="/contact">Contactar a ventas</Link>
      <Link prefetch={false} className="btn secondary" href="/planes">Ver planes y contratar</Link>
    </div>
  </section></LocalizedContent>;
}
