import LocalizedContent from "./localization/server";
import Link from "next/link";
import LineIcon from "./line-icon";

type Counts = {
  levels: number;
  lessons: number;
  technicalProjects: number;
  roleProjects: number;
} | null;

const features = [
  {
    title: "Rutas por puesto",
    description: "Aprende según tu función, objetivos y nivel.",
    href: "/programas",
    icon: "route",
    color: "mint",
  },
  {
    title: "Casos y decisiones",
    description: "Elige alternativas y explora consecuencias simuladas.",
    href: "/como-funciona",
    icon: "decision",
    color: "peach",
  },
  {
    title: "Evidencias y certificados",
    description: "Consulta tus entregas y logros desde tu cuenta.",
    href: "/inicio",
    icon: "certificate",
    color: "green",
  },
  {
    title: "Prisma y analíticas",
    description: "Explora tu historia de decisiones y consulta indicadores de aprendizaje.",
    href: "/inicio",
    icon: "analytics",
    color: "violet",
  },
  {
    title: "Progreso individual y de equipo",
    description: "Identifica avances, competencias y necesidades de refuerzo de tu equipo.",
    href: "/companies",
    icon: "team",
    color: "blue",
  },
] as const;

/** Public Android-first editorial landing. Never fabricate personal metrics. */
export default function PublicMobileLanding({ counts }: { counts: Counts }) {
  const metrics = [
    { label: "Niveles del catálogo", value: counts?.levels ?? "—", icon: "learning" },
    { label: "Lecciones publicadas", value: counts?.lessons ?? "—", icon: "course" },
    { label: "Aprendizaje por puesto", value: "A tu ritmo", icon: "route" },
  ] as const;
  const navigation = [
    { href: "/", label: "Inicio", icon: "home" },
    { href: "/programas", label: "Aprender", icon: "course" },
    { href: "/como-funciona", label: "Casos", icon: "decision" },
    { href: "/companies", label: "Equipos", icon: "team" },
    { href: "/inicio", label: "Mi panel", icon: "person" },
  ] as const;

  return <LocalizedContent><div className="g26-mobile-home">
    <section className="g26-mobile-hero" aria-labelledby="g26-mobile-hero-title">
      <p className="g26-mobile-overline">WORKFORCE DEVELOPMENT &amp; SKILLS INTELLIGENCE SUITE</p>
      <div className="g26-mobile-hero-copy">
        <h1 id="g26-mobile-hero-title">Decide, aprende y haz visible tu progreso.</h1>
        <p>Conecta formación por puesto, decisiones en Prisma, evidencias y planificación profesional. Desarrolla tus habilidades o acompaña el crecimiento de tu equipo.</p>
      </div>
      <div className="g26-mobile-hero-art" aria-hidden="true">
        <div className="g26-mobile-hero-halo"/>
        <span className="g26-mobile-hero-mark"/>
        <span className="g26-mobile-data-card"><LineIcon kind="analytics" size={24}/><i/><i/><i/></span>
        <span className="g26-mobile-hero-spark"><LineIcon kind="competency" size={24}/></span>
      </div>
      <div className="g26-mobile-glass-journey" aria-label="Cómo se desarrolla experiencia">
        <div className="g26-mobile-journey-top"><span className="g26-mobile-journey-title"><LineIcon kind="prisma" size={20}/> TU EXPERIENCIA PROFESIONAL</span><span className="g26-mobile-journey-status">En tus manos</span></div>
        <div className="g26-mobile-journey-steps">
          <span><LineIcon kind="learning" size={20}/> Aprende</span>
          <span><LineIcon kind="decision" size={20}/> Decide</span>
          <span><LineIcon kind="competency" size={20}/> Evoluciona</span>
        </div>
        <p>Practica decisiones y explora sus consecuencias simuladas. Construye habilidades a tu ritmo.</p>
      </div>
      <div className="g26-mobile-hero-actions">
        <Link prefetch={false} href="/inicio" className="g26-mobile-action primary">Ir a mi panel <span aria-hidden="true">→</span></Link>
        <Link prefetch={false} href="#arbol-interactivo" className="g26-mobile-action secondary">Ver ejemplos <span aria-hidden="true">→</span></Link>
      </div>
      <p className="g26-mobile-hero-footnote">Nivel 1 gratis · Casos simulados · Accesos según plan y permisos</p>
    </section>

    <div className="g26-mobile-trust-line"><LineIcon kind="certificate" size={20}/><span>Experiencia práctica · Rutas por puesto · Evidencias revisadas</span></div>

    <section className="g26-mobile-metrics" aria-label="Catálogo de aprendizaje">
      {metrics.map(metric=><div className="g26-mobile-metric" key={metric.label}>
        <span className="g26-mobile-metric-icon"><LineIcon kind={metric.icon}/></span>
        <strong>{metric.value}</strong>
        <small>{metric.label}</small>
      </div>)}
    </section>

    <section className="g26-mobile-benefits" aria-labelledby="g26-mobile-benefits-title">
      <div className="g26-mobile-section-title"><h2 id="g26-mobile-benefits-title">¿Qué puedes hacer en Garciloga?</h2><Link prefetch={false} href="/como-funciona">Ver todo <span aria-hidden="true">→</span></Link></div>
      <div className="g26-mobile-feature-grid">
        {features.map((feature,index)=><Link prefetch={false} key={feature.title}
          className={"g26-mobile-feature g26-feature-"+feature.color+(index===4?" full":"")}
          href={feature.href}>
          <span className="g26-mobile-feature-icon"><LineIcon kind={feature.icon} size={24}/></span>
          <span className="g26-mobile-feature-copy"><strong>{feature.title}</strong><small>{feature.description}</small></span>
          <span className="g26-mobile-feature-arrow" aria-hidden="true">›</span>
        </Link>)}
      </div>
    </section>

    <section className="g26-mobile-continue" aria-labelledby="g26-mobile-continue-title">
      <div className="g26-mobile-section-title"><h2 id="g26-mobile-continue-title">Continúa tu desarrollo</h2><Link prefetch={false} href="/inicio">Ver mi ruta <span aria-hidden="true">→</span></Link></div>
      <Link prefetch={false} href="/inicio" className="g26-mobile-resume">
        <span className="g26-mobile-resume-symbol"><LineIcon kind="course" size={24}/></span>
        <span><small>Tu espacio personal</small><strong>Retoma tu ruta y revisa tu avance</strong><span>El progreso real se muestra al iniciar sesión.</span></span>
        <span aria-hidden="true" className="g26-mobile-resume-arrow">→</span>
      </Link>
    </section>
    <Link prefetch={false} href="/descargas" className="g26-mobile-resume" aria-label="Instalar Garciloga en Android desde el navegador"><span className="g26-mobile-resume-symbol"><LineIcon kind="download" size={24}/></span><span><small>Garciloga en Android</small><strong>Instala Garciloga en tu teléfono</strong><span>Acceso web instalable, con modo claro y oscuro.</span></span><span aria-hidden="true" className="g26-mobile-resume-arrow">→</span></Link>
    <nav className="g26-mobile-bottom-nav" aria-label="Accesos rápidos de Garciloga">
      {navigation.map((item,index)=><Link prefetch={false} key={item.href} href={item.href}
        aria-current={index===0?"page":undefined}>
        <LineIcon kind={item.icon} size={20}/><span>{item.label}</span>
      </Link>)}
    </nav>
  </div></LocalizedContent>;
}



