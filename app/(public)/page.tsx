import PublicPrismaTree from '../components/public-prisma-tree';
import {publishedCatalogCounts} from '../../lib/published-catalog-server';
import PublicDevelopmentShowcase from '../components/public-development-showcase';
import ProductCapabilities from '../components/product-capabilities';
import ProductOverview from '../components/product-overview';
import ProductWalkthrough from '../components/product-walkthrough';
import ProductPillars from '../components/product-pillars';
import PublicMobileLanding from '../components/public-mobile-landing';
import './launch.css';
import SuiteVisuals from '../components/suite-visuals';
import {SUITE_SOLUTIONS} from '../../lib/public-suite';
import '../components/suite-visuals.css';
import './home-readability-20261101.css';
import './orbit-x-mobile-home.css';
import {PUBLIC_JOB_CASES} from '../../lib/public-job-cases';
import { translatedMetadata } from '../../lib/localization/metadata';
import LocalizedContent from "../components/localization/server";
import Link from "next/link";
import SuiteCta from '../components/suite-cta';
import { publicMetadata } from "../../lib/public-metadata";
export async function generateMetadata() { return translatedMetadata(publicMetadata("Suite empresarial de talento y aprendizaje", "Formación por puesto, Garciloga Prisma, inteligencia de habilidades, analítica, desarrollo de equipos y Garciloga Talent en una suite modular.", "/")); }
// Public editorial update, 2026-11-01. Curriculum counts remain sourced from the published catalogue.
export default async function Home() {
  const counts=await publishedCatalogCounts();
  return <LocalizedContent><main className="wrap public-home">
    <PublicMobileLanding counts={counts}/>
    <section className="public-hero">
      <div>
        <span className="pill">Suite empresarial modular de talento y aprendizaje</span><p className="public-eyebrow">Workforce Development &amp; Skills Intelligence Suite</p><h1>Aprende, decide, desarrolla y contrata talento en una sola suite.</h1>
        <p>Garciloga reúne formación por puesto, decisiones en Prisma, inteligencia de habilidades, analítica de equipos, herramientas de desarrollo y Garciloga Talent. Activa los módulos que necesitas para personas, equipos o toda tu empresa.</p>
        <p className="muted">Con Garciloga Prisma, explora escenarios de decisión y sus efectos simulados. La práctica no sustituye la experiencia laboral real; te ayuda a prepararte para ella.</p>
        <div className="public-actions"><Link prefetch={false} className="btn accent" href="/login?modo=registro">Empezar gratis</Link><Link prefetch={false} className="btn secondary" href="/overview">Ver overview de la suite</Link><Link prefetch={false} className="btn secondary" href="/contact#demo">Solicitar demostración</Link></div>
        <p className="muted">Registro sin costo · Nivel 1 gratis · Módulos según plan y permisos</p>
      </div>
      <ProductWalkthrough/>
    </section>
    <section className="public-section" aria-labelledby="home-suite-title"><span className="pill">Suite modular</span><h2 id="home-suite-title">Ocho soluciones conectadas</h2><div className="suite-card-grid">{SUITE_SOLUTIONS.map(x=><article className="card" key={x.id}><p className="public-eyebrow">{x.audience}</p><h3>{x.title}</h3><p>{x.benefit}</p><Link prefetch={false} href={'/soluciones#'+x.id}>Ver módulos →</Link></article>)}</div><div className="public-actions"><Link prefetch={false} className="btn secondary" href="/soluciones">Ver todas las soluciones</Link><Link prefetch={false} className="btn secondary" href="/productos">Ver productos</Link><Link prefetch={false} className="btn secondary" href="/planes">Ver planes</Link></div></section>
    <section className="public-section card" aria-labelledby="home-roadmap-20261104"><p className="public-eyebrow">Garciloga en evolución · 4 de noviembre de 2026</p><h2 id="home-roadmap-20261104">Qué hay de nuevo y qué estamos preparando</h2><p>Consulta los avances de la suite por estado: entregas publicadas, cambios integrados al repositorio y módulos todavía en desarrollo. En el roadmap añadimos Clock In, Time Tracking, Time Off y Documentos, aún sin acceso productivo.</p><div className="public-actions"><Link prefetch={false} className="btn secondary" href="/news">Ver novedades</Link><Link prefetch={false} className="btn secondary" href="/roadmap">Explorar el roadmap</Link></div></section>
    <SuiteVisuals/>
    <PublicPrismaTree/>
    <section className="public-section card" aria-labelledby="experiencia-completa"><span className="pill">Experiencia interactiva · Datos ilustrativos</span><h2 id="experiencia-completa">Descubre tu primer paso y cómo se ve el desarrollo de un equipo</h2><p>Explora una orientación inicial, un ejemplo empresarial y decisiones conectadas en Prisma sin compartir datos personales. Las muestras se identifican como ficticias.</p><Link className="btn accent" href="/experiencia">Abrir experiencia Garciloga</Link></section>
    <PublicDevelopmentShowcase/>
    <section className="public-section" aria-labelledby="audiencias-valor">
      <span className="pill">Personas · Team Leaders · Empresas</span>
      <h2 id="audiencias-valor">¿Qué ganas con Garciloga?</h2>
      <div className="grid grid2">
        <article className="card"><p className="public-eyebrow">Para personas</p><h3>Experiencia práctica antes de enfrentar el reto</h3><p>Explora puestos y escenarios, toma decisiones, observa consecuencias simuladas, identifica qué cambiarías y conserva evidencias de lo aprendido. Desarrolla criterio, no solo respuestas memorizadas.</p><Link prefetch={false} href="/como-funciona">Descubre cómo se aprende decidiendo</Link></article>
        <article className="card"><p className="public-eyebrow">Para empresas</p><h3>Visibilidad del desarrollo, no solo cursos completados</h3><p>Relaciona las competencias con puestos y equipos. Consulta avances, brechas de aprendizaje y entregables dentro de los permisos autorizados para orientar refuerzos y conversaciones de desarrollo.</p><Link prefetch={false} href="/companies">Descubre la visibilidad para empresas</Link></article>
      </div>
      <p className="muted">La visibilidad se limita al rol y a la organización. No se exponen árboles de decisiones personales o respuestas individuales a compañeros por defecto.</p>
      <p className="muted">Las decisiones y sus consecuencias se presentan en casos simulados. Los indicadores de aprendizaje no equivalen por sí solos a resultados ni desempeño laboral reales.</p>
    </section>
    <section className="public-section card" aria-labelledby="downloads-title">
      <span className="pill">GARCILOGA EN MÓVIL</span>
      <h2 id="downloads-title">Descarga nuestra aplicación</h2>
      <p>Instala Garciloga desde Chrome para Android y accede a las funciones disponibles. También puedes consultar las descargas Android de prueba. Google Play y App Store aún no están disponibles.</p>
      <div className="public-actions"><Link prefetch={false} className="btn accent" href="/descargas">Instalar versión web oficial</Link><Link prefetch={false} className="btn secondary" href="/como-funciona">Conocer cómo funciona</Link></div>
    </section>
    <section className="public-section card visual-demo-entry" aria-labelledby="visual-demo-heading">
      <span className="pill">Demostración · Datos ficticios</span>
      <h2 id="visual-demo-heading">Explora Garciloga por dentro</h2>
      <p className="muted">Explora un recorrido visual ilustrativo de Garciloga sin registrarte. En esta muestra las acciones son simuladas, no se guardan datos y no se procesan pagos ni se envían correos. Los módulos operativos se utilizan desde la cuenta y con sus permisos.</p>
      <div className="public-actions"><Link prefetch={false} className="btn accent" href="/recorrido/index.html">Recorrer seis módulos</Link><Link prefetch={false} className="btn secondary" href="/experience-center/index.html">Abrir Experience Center</Link></div>
      <p className="muted">Muestra visual, no disponibilidad comercial de las funciones.</p>
    </section>
    <ProductOverview/><ProductCapabilities/><ProductPillars/>
    
    <section className="public-section public-value-section"><h2>Qué es Garciloga y para qué sirve</h2><p className="muted">Garciloga es una suite de desarrollo profesional e inteligencia de competencias: conecta formación por puesto, decisiones, consecuencias simuladas, evidencias y seguimiento del talento. Las personas desarrollan experiencia práctica; las organizaciones obtienen visibilidad autorizada sobre el progreso de aprendizaje.</p><div className="grid grid3"><article className="card"><span className="public-step-number">01</span><h3>Aprende según tu puesto</h3><p>Explora los programas publicados y reconoce qué necesitas reforzar. No es necesario estudiar programación.</p></article><article className="card"><span className="public-step-number">02</span><h3>Demuestra cómo decides</h3><p>En Prisma, compara alternativas, observa efectos simulados y explica por qué cambiarías o mantendrías tu decisión.</p></article><article className="card"><span className="public-step-number">03</span><h3>Crece con evidencia</h3><p>Conserva evidencias y retroalimentación; los líderes consultan indicadores de aprendizaje según su rol y permisos.</p></article></div></section>
    <section className="public-section"><h2>Elige tu camino</h2><div className="public-paths">{[["Quiero crecer en mi puesto","Programas con niveles, proyectos y decisiones por puesto.","/programas"],["Quiero especializarme","Compara caminos por puesto y la ruta técnica opcional.","/ruta"],["Quiero formar a mi equipo","Competencias, refuerzos y seguimiento dentro de cada compañía.","/companies"]].map(([title,text,href])=><article key={title}><h3>{title}</h3><p>{text}</p><Link prefetch={false} className="btn secondary" href={href}>Explorar</Link></article>)}</div></section>
    <section className="public-section"><h2>Practica tu trabajo</h2><ul className="job-cases">{PUBLIC_JOB_CASES.map(unit=><li key={unit.key}><h3>{unit.title}</h3><p>{unit.caseTitle}</p><Link prefetch={false} href={'/role-training/mixed?unit='+unit.key}>Explorar el caso</Link></li>)}</ul><aside className="job-answer"><span className="pill">Decisión respondida · Cuenta Faro</span><h3>Dos usuarios no pueden exportar. ¿Qué confirmas primero?</h3><p>Respuesta: compara permisos, pasos y alcance con una cuenta que sí funciona. Un error aislado no demuestra una caída general.</p></aside></section>
    {counts&&<section className="public-stats" aria-label="Catálogo publicado">{[[counts.levels,"niveles técnicos"],[counts.lessons,"lecciones publicadas"],[counts.technicalProjects,"proyectos técnicos"],[counts.roleProjects,"integradores por ruta"]].map(([n,label])=><div key={String(label)}><strong>{n}</strong><span>{label}</span></div>)}</section>}
    <section id="como-funciona" className="public-section editorial-home-bridge"><span className="pill">Cómo funciona · contenido nuevo</span><h2>Decide, observa las consecuencias y aprende a corregir</h2><p>Elige un puesto, conoce el contexto, toma una decisión y contrasta sus consecuencias simuladas con otras alternativas. Explica tu razonamiento y reúne evidencias. El acceso a escenarios, revisión y seguimiento depende de tu ruta, plan y permisos.</p><div className="editorial-feature-grid"><article className="card"><h3>Aprende con contexto</h3><p>Conoce el objetivo, los datos y las limitaciones de cada situación.</p></article><article className="card"><h3>Descubre las consecuencias</h3><p>Compara riesgos y efectos dentro del caso, sin comprometer clientes ni operaciones reales.</p></article><article className="card"><h3>Presenta entregables</h3><p>Aplica lo aprendido en proyectos y consulta tu progreso cuando esté disponible.</p></article></div><Link prefetch={false} className="btn secondary" href="/como-funciona">Conocer los seis pasos y ver un caso práctico →</Link></section>
    
    <section id="ruta" className="public-section editorial-home-bridge"><span className="pill">La ruta · formación por puesto</span><h2>Nueve programas organizados en tres áreas</h2><p>Experiencia de cliente y soporte; cuentas, producto y proyectos; liderazgo y equipos. Empieza por una profesión: programación e integraciones son una especialización opcional y no el punto de partida obligatorio.</p><div className="editorial-feature-grid"><article className="card"><h3>Clientes y soporte</h3><p>Customer Success, Onboarding, Customer Support y Tech Support.</p></article><article className="card"><h3>Cuentas y proyectos</h3><p>Account Manager, Key Account Manager, Product Specialist y Project Manager.</p></article><article className="card"><h3>Liderazgo</h3><p>Managers y Team Leads: personas, procesos y decisiones de equipo.</p></article></div><Link prefetch={false} className="btn secondary" href="/ruta">Explorar rutas y proyectos por área →</Link></section>
    <section className="public-section">
      <h2>¿Para quién es?</h2><div className="public-audience grid grid2">
        {[["Empiezas o cambias de profesión", "Conoce un puesto desde sus procesos y practica decisiones sin asumir riesgos reales."], ["Ya tienes experiencia", "Enfrenta escenarios más complejos, contrasta tus decisiones y detecta áreas de mejora."], ["Lideras un equipo", "Consulta progreso, competencias y evidencias según tus permisos; orienta refuerzos sin invadir información privada."], ["Diriges una empresa", "Gana visibilidad sobre el desarrollo del talento por puesto y equipo para priorizar capacitación con contexto."]].map(([title, text]) => <article className="card" key={title}><h3>{title}</h3><p>{text}</p></article>)}
      </div><p className="notice">¿Tienes menos de 18 años? Puedes registrarte con la autorización de tu madre, padre o tutor.</p>
    </section>
    
    <section className="public-section company-marketing-path" aria-labelledby="company-marketing-title"><span className="pill">Garciloga para equipos</span><h2 id="company-marketing-title">Haz visible dónde crece tu talento y dónde necesita apoyo</h2><div className="grid grid3"><article className="card"><h3>Identifica fortalezas y brechas</h3><p>Relaciona puestos, procesos y competencias. Distingue una habilidad no evidenciada de una habilidad que necesita refuerzo.</p></article><article className="card"><h3>Acompaña el aprendizaje por equipo</h3><p>Consulta actividades disponibles y orienta refuerzos por persona o grupo dentro de tu organización, según la configuración y los permisos activos.</p></article><article className="card"><h3>Consulta indicadores con contexto</h3><p>Da seguimiento al avance individual y colectivo y revisa evidencias cuando tu rol lo permita. Un resultado simulado no prueba desempeño real ni diagnostica a las personas.</p></article></div><div className="public-actions"><Link prefetch={false} className="btn" href="/guides/companies">Guía empresarial paso a paso</Link><Link prefetch={false} className="btn secondary" href="/companies">Soluciones para compañías</Link></div></section>
 <section className="public-section card"><span className="pill">Desarrollo integral</span><h2>Conecta la formación con tu siguiente paso</h2><p>El plan de 90 días, el Radar de futuro profesional y la suite de desarrollo reúnen herramientas para orientar tu aprendizaje. Para equipos, Garciloga conecta academia, incorporación, conversaciones de desarrollo, mentorías y seguimiento de formación según las opciones habilitadas.</p><div className="public-actions"><Link prefetch={false} className="btn accent" href="/ruta">Encontrar mi camino profesional</Link><Link prefetch={false} className="btn secondary" href="/companies">Conocer el desarrollo de equipos</Link></div></section>
     <section id="preguntas" className="public-section public-faq">
      <h2>Preguntas frecuentes</h2><details><summary>¿Cómo empiezo individualmente o con mi equipo?</summary><p>Crea tu cuenta y explora un programa por puesto. Para equipos, revisa licencias, integrantes y permisos en <Link prefetch={false} href="/companies">Para empresas</Link>. El tiempo de configuración depende del alcance de la organización.</p></details><details><summary>¿Garciloga me ayuda a buscar trabajo?</summary><p>La formación y el desarrollo de competencias son el centro de Garciloga. Mis oportunidades es un complemento individual sujeto a su acceso y disponibilidad. <Link prefetch={false} href="/buscar-trabajo">Conoce el módulo</Link>. No garantiza empleo ni postula por ti.</p></details><details><summary>¿Se integra con mis herramientas?</summary><p>Las integraciones y la API empresarial requieren configuración y validación. Consulta <Link prefetch={false} href="/roadmap">el roadmap</Link>.</p></details><details><summary>¿Cómo se protege mi información?</summary><p>El acceso utiliza sesiones y permisos por persona y organización. Consulta el tratamiento de datos y tus derechos en <Link prefetch={false} href="/privacy">Privacidad</Link>.</p></details>
      <details open><summary>¿Necesito saber programar?</summary><p>No. Elige un puesto y empieza por sus situaciones y competencias. La programación es una ruta técnica opcional.</p></details>
      <details><summary>¿Cuánto cuesta?</summary><p>El Nivel 1 es gratis. Consulta los precios y los límites vigentes en <Link prefetch={false} href="/pricing">Precios</Link>.</p></details>
      <details><summary>¿Puedo cancelar cuando quiera?</summary><p>Solicita la cancelación conforme a los plazos vigentes. Conservas tu plan hasta el final del periodo pagado. Los detalles están en <Link prefetch={false} href="/refunds">Cancelaciones y reembolsos</Link>.</p></details>
      <details><summary>¿Dónde puedo pedir ayuda?</summary><p>Visita el <Link prefetch={false} href="/help">Centro de ayuda</Link> o consulta nuestras opciones de <Link prefetch={false} href="/contact">Contacto</Link>.</p></details>
    </section>
    <SuiteCta title="Empieza gratis o lleva Garciloga a tu empresa"/>
  </main></LocalizedContent>;
}






