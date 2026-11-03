import Link from 'next/link';
import {PRODUCT_CAPABILITIES, PRODUCT_TAGLINE} from '../../lib/product-narrative';
import {PUBLIC_PROGRAM_GUIDE} from '../../lib/public-program-guide';

/** Public product explanation; private destinations keep their existing access controls. */
export default function ProductCapabilities(){
  return <section className="public-section" aria-labelledby="product-capabilities-title">
    <p className="public-eyebrow">{PRODUCT_TAGLINE}</p>
    <h2 id="product-capabilities-title">Todo lo que conecta tu desarrollo en Garciloga</h2>
    <p>Aprende un puesto, practica decisiones, reúne evidencias y prepara tu siguiente paso. Para equipos, conecta ese recorrido con asignaciones, acompañamiento e inteligencia de competencias.</p>
    <div className="grid grid3">{PRODUCT_CAPABILITIES.map(item=><article className="card" key={item.id}>
      <h3>{item.title}</h3><p>{item.detail}</p><p><strong>Para qué te sirve:</strong> {item.value}</p>
      <Link prefetch={false} className="btn secondary" href={item.href}>{item.action}</Link>
    </article>)}</div>
    <p className="muted">Tu cuenta muestra las funciones disponibles según el plan, el rol y la configuración de tu organización. Los ejemplos públicos usan datos ilustrativos; el progreso personal se consulta al iniciar sesión.</p>
    <details className="card"><summary>Puestos del catálogo académico público</summary>
      <p>Explora los objetivos de cada programa y consulta su temario, proyectos y condiciones de acceso.</p>
      <ul>{Object.entries(PUBLIC_PROGRAM_GUIDE).map(([key,program])=><li key={key}><Link prefetch={false} href={'/programas/'+key}>{program.name}</Link>: {program.goal}</li>)}</ul>
      <p>Las trayectorias especializadas de Prisma complementan la formación académica; cada recorrido conserva su propia disponibilidad.</p>
    </details>
  </section>;
}
