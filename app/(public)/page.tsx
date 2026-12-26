import "@fontsource/bricolage-grotesque/latin-400.css";
import "@fontsource/bricolage-grotesque/latin-500.css";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-500.css";
import "@fontsource/figtree/latin-600.css";
import catalog from '../../lib/commercial/pricing-360-v2.json';
import {SUITE_SOLUTIONS} from '../../lib/public-suite';
import {PUBLIC_JOB_CASES} from '../../lib/public-job-cases';
// Compact sticky mobile header for the public root (shared with the previous home).
import './orbit-x-mobile-home.css';
// Garciloga design system tokens first, then the home layout. home-mercury.css is the final word on the home page.
import '../design-system/tokens.css';
import './home.css';
import './home-mercury.css';
import { translatedMetadata } from '../../lib/localization/metadata';
import LocalizedContent from "../components/localization/server";
import PublicLink from "../components/public-link";
import { publicMetadata } from "../../lib/public-metadata";
export async function generateMetadata() { return translatedMetadata(publicMetadata("Suite empresarial de recursos humanos y talento", "Gestiona asistencia, ausencias, documentos, desempeño y desarrollo de talento con Garciloga, una suite empresarial modular.", "/")); }

/*
 * Public home, redesign 2026-11-26 ("Propuesta B · Mercury").
 * Calm, institutional layout: dark forest hero with the product as protagonist, hairline columns
 * instead of card grids, split feature sections and a quiet trust band.
 * Commercial figures come from the approved pricing catalogue; product scenes are labelled as fictional.
 */
export default async function Home() {
  const free = catalog.plans.find(p => p.key === "free")!;
  const essential = catalog.plans.find(p => p.key === "essential")!;
  return <LocalizedContent><main className="gm-home public-home">
    {/* Route marker: the shared compact mobile header (orbit-x and Android header rescue) keys on it. */}
    <span className="g26-mobile-home gm-route-marker" hidden aria-hidden="true"/>

    {/* Hero */}
    <section className="gm-hero" aria-labelledby="gm-hero-title">
      <div className="gm-wrap gm-hero-copy">
        <p className="gm-eyebrow">Workforce Management &amp; Skills Intelligence Suite</p>
        <h1 id="gm-hero-title">Gestiona personas. Optimiza operaciones. Impulsa el talento.</h1>
        <p className="gm-lead">Centraliza recursos humanos, asistencia, vacaciones, documentos, evaluaciones y desarrollo profesional en una sola plataforma.</p>
        <div className="gm-actions">
          <PublicLink className="gm-btn gm-btn-light" href="/login?modo=registro">Empezar gratis</PublicLink>
          <PublicLink className="gm-btn gm-btn-ghost" href="/soluciones">Explorar módulos</PublicLink>
        </div>
        <p className="gm-hero-note">Plan gratuito para hasta 5 colaboradores · Planes empresariales desde $59 MXN por usuario al mes, antes de impuestos · <PublicLink href="/contact">Contactar a ventas</PublicLink></p>
      </div>

      <figure className="gm-wrap gm-scene" aria-label="Ejemplo ilustrativo del panel de Garciloga">
        <div className="gm-app">
          <div className="gm-app-side" aria-hidden="true">
            <span className="gm-app-brand">Garciloga</span>
            <span className="is-active">Inicio</span><span>Mi equipo</span><span>Asistencia</span><span>Ausencias</span><span>Documentos</span><span>Evaluaciones</span><span>Prisma</span>
          </div>
          <div className="gm-app-main">
            <div className="gm-app-head">
              <div><p>Buenos días, Ana</p><strong>Panel de gestión empresarial</strong></div>
              <span>Ejemplo · datos ficticios</span>
            </div>
            <dl className="gm-app-kpis">
              <div><dt>Colaboradores</dt><dd>48</dd></div>
              <div><dt>Asistencia</dt><dd>96%</dd></div>
              <div><dt>Solicitudes pendientes</dt><dd>3</dd></div>
            </dl>
            <div className="gm-app-bars" aria-hidden="true">{[22,30,28,41,39,52,58,63,71,78].map((h, i) => <span key={i} style={{height: h + "%"}} data-tone={i > 7 ? "strong" : i > 5 ? "mid" : undefined}/>)}</div>
            <ul className="gm-app-list">
              <li><span>Registro de asistencia</span><b>Completado</b></li>
              <li><span>Solicitud de vacaciones</span><em>En curso</em></li>
            </ul>
          </div>
        </div>
        <div className="gm-credential" aria-hidden="true">
          <div className="gm-credential-top"><svg viewBox="0 0 463 475" width="30" height="30"><path fill="#81f3bd" d="M216,1 L172,10 L122,31 L82,59 L53,89 L25,132 L9,172 L0,221 L1,267 L9,305 L30,354 L58,393 L93,425 L141,453 L174,465 L225,474 L270,473 L314,464 L368,441 L414,408 L447,372 L461,351 L461,212 L291,212 L221,277 L345,277 L353,283 L356,291 L356,418 L353,426 L345,433 L334,433 L302,424 L228,395 L180,369 L141,340 L117,310 L105,278 L104,157 L76,190 L54,233 L61,201 L76,169 L99,137 L124,112 L153,92 L176,81 L226,69 L207,79 L192,94 L187,110 L187,147 L203,130 L223,119 L242,114 L272,113 L311,122 L335,135 L355,152 L431,86 L388,46 L361,29 L330,15 L272,1Z"/></svg><span>Credencial de habilidades</span></div>
          <p className="gm-credential-code">DESARROLLO · COMPETENCIAS</p>
          <div className="gm-credential-foot"><span>Ana Ejemplo</span><span>Garciloga Prisma</span></div>
        </div>
      </figure>
    </section>

    {/* Catalogue counts */}
    <section className="gm-wrap gm-stats" aria-label="Planes empresariales">
      {[[free.maxSeats, "colaboradores gratis"], ["$" + essential.monthlyCents / 100, "MXN por usuario al mes, desde"], ["360°", "visión integral del talento"], [catalog.annualDiscountPercent + "%", "descuento con anualidad"]].map(([n, label]) => <div key={String(label)}><strong>{n}</strong><span>{label}</span></div>)}
    </section>

    {/* Three pillars */}
    <section className="gm-wrap gm-section" aria-labelledby="gm-pillars-title">
      <h2 id="gm-pillars-title" className="gm-h2 gm-measure">Toda tu organización, en un solo lugar.</h2>
      <div className="gm-columns">
        <article><p className="gm-kicker">Gestiona</p><h3>Recursos humanos y asistencia</h3><p>Organiza colaboradores, jornadas, vacaciones y documentos con permisos por rol.</p><PublicLink className="gm-link" href="/soluciones#workforce">Ver operación de personas →</PublicLink></article>
        <article><p className="gm-kicker">Desarrolla</p><h3>Talento y desempeño</h3><p>Conecta formación por puesto, competencias, evaluaciones y conversaciones de desarrollo.</p><PublicLink className="gm-link" href="/soluciones#desarrollo">Explorar desarrollo →</PublicLink></article>
        <article><p className="gm-kicker">Decide</p><h3>Inteligencia organizacional</h3><p>Consulta indicadores, identifica brechas y practica decisiones con Garciloga Prisma.</p><PublicLink className="gm-link" href="/soluciones#analitica">Conocer inteligencia organizacional →</PublicLink></article>
      </div>
    </section>

    {/* Split: people + Prisma */}
    <section className="gm-wrap gm-section gm-split" aria-labelledby="gm-people-title">
      <div className="gm-split-copy">
        <p className="gm-kicker">Para personas</p>
        <h2 id="gm-people-title" className="gm-h2">Practica la decisión antes de tomarla.</h2>
        <p>Cada caso muestra los efectos de tu elección, incluso los diferidos. La práctica no sustituye la experiencia laboral real; te ayuda a prepararte para ella.</p>
        <ul className="gm-cases">{PUBLIC_JOB_CASES.map(unit => <li key={unit.key}><PublicLink href={'/role-training/mixed?unit=' + unit.key}><span>{unit.title}</span><b>{unit.caseTitle}</b></PublicLink></li>)}</ul>
      </div>
      <div className="gm-panel">
        <div className="gm-panel-card">
          <div className="gm-panel-meta"><span>Customer Success · Cuenta en riesgo</span><span>Datos ficticios</span></div>
          <p className="gm-panel-title">El uso cayó 40% en un trimestre. ¿Qué haces primero?</p>
          <div className="gm-option"><span>Ofrecer un descuento</span><em>Riesgo alto</em></div>
          <div className="gm-option is-picked"><span>Revisión de valor con el sponsor</span><b>Recomendada</b></div>
          <div className="gm-option"><span>Escalar a ventas</span><em>Efecto diferido</em></div>
        </div>
      </div>
    </section>

    {/* Split: leaders + companies */}
    <section className="gm-wrap gm-section gm-split gm-split-reverse" aria-labelledby="gm-teams-title">
      <div className="gm-panel gm-panel-green">
        <div className="gm-panel-card gm-team">
          <div className="gm-panel-meta"><span>Mi equipo · 4 personas</span><span>Datos ficticios</span></div>
          <div className="gm-team-row gm-team-head"><span>Persona</span><span>Ruta</span><span>Turno</span><span>Pendiente</span></div>
          <div className="gm-team-row"><span>Ana E.</span><span>64%</span><span>Matutino</span><span>—</span></div>
          <div className="gm-team-row"><span>Luis R.</span><span>41%</span><span>Vespertino</span><span className="gm-warn">Firma</span></div>
          <div className="gm-team-row"><span>Marta G.</span><span>78%</span><span>Descanso</span><span>—</span></div>
          <div className="gm-team-row"><span>Pablo T.</span><span>22%</span><span>Matutino</span><span className="gm-warn">Reforzar</span></div>
        </div>
      </div>
      <div className="gm-split-copy">
        <p className="gm-kicker">Para líderes y empresas</p>
        <h2 id="gm-teams-title" className="gm-h2">Tu equipo, tu operación y tus decisiones, conectados.</h2>
        <p>Organiza colaboradores, turnos, asistencia, ausencias, documentos y evaluaciones. Conecta los indicadores de personas con sus competencias y planes de desarrollo según los permisos autorizados.</p>
        <PublicLink className="gm-link" href="/companies">Descubre la visibilidad para empresas →</PublicLink>
      </div>
    </section>

    {/* Suite */}
    <section className="gm-wrap gm-section" aria-labelledby="gm-suite-title">
      <div className="gm-section-head">
        <h2 id="gm-suite-title" className="gm-h2">Módulos y soluciones conectadas</h2>
        <PublicLink className="gm-link" href="/soluciones">Ver todas las soluciones →</PublicLink>
      </div>
      <ul className="gm-suite">{SUITE_SOLUTIONS.map(x => <li key={x.id}><PublicLink href={'/soluciones#' + x.id}><span className="gm-suite-title">{x.title}</span><span className="gm-suite-benefit">{x.benefit}</span><span className="gm-suite-audience">{x.audience}</span></PublicLink></li>)}</ul>
      <div className="gm-actions gm-actions-start"><PublicLink className="gm-btn gm-btn-outline" href="/productos">Ver productos</PublicLink><PublicLink className="gm-btn gm-btn-outline" href="/planes">Ver planes</PublicLink></div>
    </section>

    <section className="gm-wrap gm-section" aria-labelledby="gm-extra-title">
      <h2 id="gm-extra-title" className="gm-h2">Más capacidades para tu organización</h2>
      <div className="gm-explore"><article><h3>Presence Shield</h3><p>Validación de asistencia con GPS y QR dinámico.</p></article>
<article><h3>Evaluaciones 90°, 180° y 360°</h3><p>Retroalimentación y desempeño según configuración.</p></article>
<article><h3>Inventory 360</h3><p>Control de activos e inventarios de oficina y negocio; disponibilidad por confirmar.</p></article>
<article><h3>Screening Background</h3><p>Verificación de antecedentes y referencias; disponibilidad por confirmar.</p></article>
<article><h3>Nara IA</h3><p>Asistencia especializada en información verificada de Garciloga.</p></article>
<article><h3>Garciloga Pocket</h3><p>Acceso móvil a jornada, ausencias y documentos.</p></article>
<article><h3>Service 360°</h3><p>Centro de atención multiempresa; disponibilidad por confirmar.</p></article></div>
      <p className="gm-fine">La disponibilidad de los módulos depende del plan, la configuración y la confirmación comercial.</p>
      <PublicLink className="gm-link" href="/contact">Consultar disponibilidad →</PublicLink>
    </section>
    <section className="gm-wrap gm-section" aria-labelledby="gm-pricing-title">
      <h2 id="gm-pricing-title" className="gm-h2">Planes para cada etapa de crecimiento</h2>
      <p>Tarifas empresariales de referencia en MXN por usuario al mes, antes de impuestos. Contratación sujeta a confirmación comercial.</p>
      <div className="gm-explore">{catalog.plans.map(plan => <article key={plan.key}><h3 translate="no">{plan.label}</h3><p>{plan.customQuote && "Desde "}<strong translate="no">{"$" + plan.monthlyCents / 100}</strong>{" MXN"}</p>{plan.key === "free" && <p>Hasta cinco colaboradores con acceso limitado.</p>}</article>)}</div>
      <p>Consulta también los servicios de incorporación asistida y gestión completa.</p>
      <div className="gm-actions gm-actions-start"><PublicLink className="gm-btn gm-btn-outline" href="/planes">Comparar planes</PublicLink><PublicLink className="gm-btn gm-btn-dark" href="/contact">Solicitar propuesta</PublicLink></div>
    </section>

    {/* Trust */}
    <section className="gm-trust" aria-labelledby="gm-trust-title">
      <div className="gm-wrap">
        <h2 id="gm-trust-title" className="gm-h2 gm-measure">Tu información, tratada con el cuidado de una institución.</h2>
        <div className="gm-trust-grid">
          <article><h3>Visibilidad por rol</h3><p>La visibilidad se limita al rol y a la organización. No se exponen árboles de decisiones personales o respuestas individuales a compañeros por defecto.</p></article>
          <article><h3>Casos simulados</h3><p>Las decisiones y sus consecuencias se presentan en casos simulados. Los indicadores de aprendizaje no equivalen por sí solos a resultados ni desempeño laboral reales.</p></article>
          <article><h3>Documentos con acuse</h3><p>Solicita lectura o firma simple sobre una versión concreta y conserva su comprobante. Cada titular confirma desde su propia sesión.</p></article>
        </div>
        <PublicLink className="gm-link gm-link-light" href="/confianza">Confianza y transparencia →</PublicLink>
      </div>
    </section>

    {/* Explore */}
    <section className="gm-wrap gm-section" aria-labelledby="gm-explore-title">
      <h2 id="gm-explore-title" className="gm-h2">Explora y descarga</h2>
      <div className="gm-explore">
        <article><h3>Explora Garciloga por dentro</h3><p>Explora un recorrido visual ilustrativo de Garciloga sin registrarte. En esta muestra las acciones son simuladas, no se guardan datos y no se procesan pagos ni se envían correos.</p><div className="gm-inline-links"><PublicLink className="gm-link" href="/recorrido/index.html">Recorrer seis módulos</PublicLink><PublicLink className="gm-link" href="/experience-center/index.html">Abrir Experience Center</PublicLink><PublicLink className="gm-link" href="/experiencia">Abrir experiencia Garciloga</PublicLink></div></article>
        <article><h3>Descarga nuestra aplicación</h3><p>Instala Garciloga desde Chrome para Android y accede a las funciones disponibles. También puedes consultar las descargas Android de prueba. Google Play y App Store aún no están disponibles.</p><div className="gm-inline-links"><PublicLink className="gm-link" href="/descargas">Instalar versión web oficial</PublicLink></div></article>
        <article><h3>Qué hay de nuevo y qué estamos preparando</h3><p>Consulta los avances de la suite por estado: entregas publicadas, cambios integrados al repositorio y módulos todavía en desarrollo.</p><div className="gm-inline-links"><PublicLink className="gm-link" href="/news">Ver novedades</PublicLink><PublicLink className="gm-link" href="/roadmap">Explorar el roadmap</PublicLink></div></article>
      </div>
    </section>

    {/* FAQ */}
    <section id="preguntas" className="gm-wrap gm-section gm-faq" aria-labelledby="gm-faq-title">
      <h2 id="gm-faq-title" className="gm-h2">Preguntas frecuentes</h2>
      <div>
        <details open><summary>¿Garciloga es solo para capacitación?</summary><p>No. Integra gestión de personas, operación laboral y desarrollo profesional en una suite modular.</p></details>
        <details><summary>¿Cómo empiezo individualmente o con mi equipo?</summary><p>Crea tu cuenta y explora un programa por puesto. Para equipos, revisa licencias, integrantes y permisos en <PublicLink href="/companies">Para empresas</PublicLink>. El tiempo de configuración depende del alcance de la organización.</p></details>
        <details><summary>¿Cuánto cuesta?</summary><p>El plan empresarial gratuito admite hasta cinco colaboradores con acceso limitado. Compara las tarifas de referencia y confirma disponibilidad y condiciones en <PublicLink href="/pricing">Precios</PublicLink>.</p></details>
        <details><summary>¿Garciloga me ayuda a buscar trabajo?</summary><p>La formación y el desarrollo de competencias forman parte de Garciloga. Mis oportunidades es un complemento individual sujeto a su acceso y disponibilidad. <PublicLink href="/buscar-trabajo">Conoce el módulo</PublicLink>. No garantiza empleo ni postula por ti.</p></details>
        <details><summary>¿Se integra con mis herramientas?</summary><p>Las integraciones y la API empresarial requieren configuración y validación. Consulta <PublicLink href="/roadmap">el roadmap</PublicLink>.</p></details>
        <details><summary>¿Cómo se protege mi información?</summary><p>El acceso utiliza sesiones y permisos por persona y organización. Consulta el tratamiento de datos y tus derechos en <PublicLink href="/privacy">Privacidad</PublicLink>.</p></details>
        <details><summary>¿Puedo cancelar cuando quiera?</summary><p>Solicita la cancelación conforme a los plazos vigentes. Conservas tu plan hasta el final del periodo pagado. Los detalles están en <PublicLink href="/refunds">Cancelaciones y reembolsos</PublicLink>.</p></details>
        <details><summary>¿Dónde puedo pedir ayuda?</summary><p>Visita el <PublicLink href="/help">Centro de ayuda</PublicLink> o consulta nuestras opciones de <PublicLink href="/contact">Contacto</PublicLink>.</p></details>
        <p className="gm-fine">¿Tienes menos de 18 años? Puedes registrarte con la autorización de tu madre, padre o tutor.</p>
      </div>
    </section>

    {/* Closing call to action */}
    <section className="gm-wrap gm-close" aria-labelledby="gm-close-title">
      <h2 id="gm-close-title">Transforma la gestión de tu organización.</h2>
      <div className="gm-actions">
        <PublicLink className="gm-btn gm-btn-dark" href="/login?modo=registro">Empezar gratis</PublicLink>
        <PublicLink className="gm-btn gm-btn-outline" href="/contact">Contactar a ventas</PublicLink>
      </div>
    </section>
  </main></LocalizedContent>;
}
