import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import PublicPrismaTree from '../../components/public-prisma-tree';
import SuiteVisuals from '../../components/suite-visuals';
import SuiteCta from '../../components/suite-cta';
import {SUITE_AUDIENCES, SUITE_SOLUTIONS, SUITE_USE_CASES} from '../../../lib/public-suite';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Overview de la suite', 'Visión general de Garciloga: formación por puesto, decisiones en Prisma, inteligencia de habilidades, analítica, desarrollo y Garciloga Talent.', '/overview')); }

export default function Overview() {
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Visión general · Suite empresarial modular</p>
      <h1>Una suite para aprender, decidir, crecer y contratar mejor</h1>
      <p>Garciloga reúne formación por puesto, práctica de decisiones, inteligencia de habilidades, analítica de equipos, herramientas de desarrollo y servicios de talento. Asistencia, ausencias, documentos y checklists conectan también la operación de personas. El acceso se confirma según plan, configuración y rol.</p>
      <div className="public-actions"><PublicLink className="btn accent" href="/soluciones">Ver soluciones</PublicLink><PublicLink className="btn secondary" href="/productos">Ver productos</PublicLink></div>
    </section>
    <section className="gds-block public-section" aria-labelledby="overview-map">
      <h2 id="overview-map">Soluciones conectadas, una plataforma</h2>
      <div className="suite-card-grid">{SUITE_SOLUTIONS.map(s => <article className="card" key={s.id}><p className="public-eyebrow">{s.audience}</p><h3>{s.title}</h3><p>{s.benefit}</p><PublicLink href={'/soluciones#' + s.id}>Ver módulos →</PublicLink></article>)}</div>
    </section>
    <SuiteVisuals/>
    <PublicPrismaTree/>
    <section className="gds-block public-section" aria-labelledby="overview-audiences">
      <h2 id="overview-audiences">Para personas, equipos y empresas</h2>
      <div className="suite-card-grid">{SUITE_AUDIENCES.map(a => <article className="card" key={a.id}><p className="public-eyebrow">{a.title}</p><h3>{a.promise}</h3><ul className="suite-list">{a.items.map(i => <li key={i}>{i}</li>)}</ul><PublicLink className="btn secondary" href={a.href}>{a.cta}</PublicLink></article>)}</div>
    </section>
    <section className="gds-block public-section" aria-labelledby="overview-cases">
      <h2 id="overview-cases">Casos de uso</h2>
      <div className="suite-card-grid">{SUITE_USE_CASES.map(c => <article className="card" key={c.title}><p className="public-eyebrow">{c.who}</p><h3>{c.title}</h3><ol>{c.steps.map(s => <li key={s}>{s}</li>)}</ol></article>)}</div>
      <p className="muted">Ejemplos ilustrativos. La disponibilidad de cada módulo depende del plan, la configuración y los permisos.</p>
    </section>
    <section className="gds-block public-section card" aria-labelledby="overview-cycle"><p className="public-eyebrow">Del puesto al desarrollo</p><h2 id="overview-cycle">Cómo se conectan los módulos</h2><ol className="suite-list"><li>Define un puesto, competencias y objetivos.</li><li>Aprende en Academia y practica decisiones simuladas en Prisma.</li><li>Skills Intelligence reúne evidencias y muestra oportunidades de refuerzo.</li><li>Growth Suite y Analytics conectan planes, seguimiento y visibilidad autorizada.</li><li>Para contratar, Garciloga Talent ofrece búsqueda y evaluación especializada operada por Garciloga.</li></ol><p className="muted">Harkat y finanzas son herramientas internas de operación, no módulos de acceso general para clientes. El acceso depende del contrato, la configuración y el rol.</p><div className="public-actions"><PublicLink className="btn secondary" href="/como-funciona">Cómo funciona</PublicLink><PublicLink className="btn secondary" href="/garciloga-talent">Conocer Talent</PublicLink></div></section>
    <SuiteCta/>
  </main></LocalizedContent>;
}
