import ProductOverview from "../../components/product-overview";
import Link from "next/link";
import {localeContext} from "../../../lib/localization/server";
import curriculumCopy from "../../../lib/position-curricula/ui.json";
import published from "../../../lib/position-curricula/published.json";
import {POSITION_PROGRAMS,positionProgramTotals} from "../../../lib/position-curriculum";
import {PUBLIC_PROGRAM_GUIDE} from "../../../lib/public-program-guide";
import LocalizedContent from "../../components/localization/server";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";
import {publicDiagnosticEnabled} from "../../../lib/public-diagnostic";
import {filterProgramCatalog} from "../../components/public-program-search.mjs";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Programas profesionales por puesto","Nueve temarios detallados: competencias, procesos, proyectos y requisitos de aprendizaje.","/programas"));}
export default async function ProgramsIndex({searchParams}:{searchParams:Promise<{q?:string|string[]}>}){
 const {locale}=await localeContext();
 const params=await searchParams;
 const query=typeof params.q==='string'?params.q.slice(0,200).trim():'';
 const searchable=published.map(entry=>{const p=POSITION_PROGRAMS[entry.key],guide=PUBLIC_PROGRAM_GUIDE[entry.key];return {...entry,searchTerms:[guide.area,guide.goal,...guide.topics,...p.levels.flatMap(level=>Object.values(level.title)),...p.lessons.flatMap(lesson=>Object.values(lesson.title)),...p.projects.flatMap(project=>Object.values(project.title))].join(' ')};});
 const visible=filterProgramCatalog(searchable,query);
 return <LocalizedContent><main className="wrap editorial-page program-catalog">
 <header className="editorial-hero"><span className="pill">9 temarios profesionales consultables</span><h1>Descubre qué aprenderás en cada puesto</h1><p className="editorial-lead">Customer Success, Onboarding, Soporte, Gestión de Cuentas, Producto, Proyectos y Liderazgo. Explora los temas, la estructura de las lecciones y los proyectos antes de decidir por dónde empezar.</p><div className="public-actions"><Link className="btn accent" href="/ruta">Encontrar mi ruta</Link><Link className="btn secondary" href="/como-funciona">Cómo se aprende</Link></div><p className="editorial-disclaimer">Temario público no equivale a curso totalmente certificado: la revisión editorial y la disponibilidad de actividades varían por programa y plan.</p></header>
 <p className="program-beta-notice" role="note">{curriculumCopy[locale].languageBeta}</p>
 {publicDiagnosticEnabled()&&<p className="program-diagnostic-link"><Link href="/diagnostico">¿No sabes por dónde empezar? Consulta el diagnóstico inicial disponible.</Link></p>}
 <section className="editorial-section"><div className="editorial-heading"><h2>Los nueve programas, con sus contenidos reales</h2><p>Los niveles, lecciones, exámenes y proyectos se cuentan directamente desde el currículo del repositorio, no desde cifras de marketing.</p></div>
 <form method="get" role="search" aria-label="Buscar programas" className="card">
 <label htmlFor="program-query">Buscar por nombre, puesto o contenido</label>
 <input id="program-query" name="q" type="search" maxLength={200} defaultValue={query} aria-controls="program-results"/>
 <div className="public-actions"><button className="btn" type="submit">Buscar</button><Link className="btn secondary" prefetch={false} href="/programas">Limpiar búsqueda</Link></div>
 </form>
 <p role="status">{visible.length} / {published.length}</p>
 {!visible.length&&<p>No encontramos programas con ese término.</p>}
 <div id="program-results" role="region" aria-label="Resultados de programas" className="editorial-program-grid">{visible.map(entry=>{const p=POSITION_PROGRAMS[entry.key],n=positionProgramTotals(p),guide=PUBLIC_PROGRAM_GUIDE[entry.key];return <article className="card editorial-program" key={entry.key}>
 <p className="public-eyebrow">{guide.area}</p><h3>{entry.title}</h3><p>{guide.goal}</p><div className="editorial-stat-row"><span><strong>{n.levels}</strong> niveles</span><span><strong>{n.lessons}</strong> lecciones</span><span><strong>{n.projects}</strong> proyectos</span></div>
 <h4>Aprenderás sobre</h4><ul>{guide.topics.map(topic=><li key={topic}>{topic}</li>)}</ul>
 <p className="editorial-project"><strong>Proyecto del temario:</strong> {p.projects[0]?.title.es||"Consulta el detalle de la ruta"}</p>
 <p className="editorial-disclaimer">Temario publicado · revisión académica en curso</p><Link className="btn secondary" href={"/programas/"+entry.key}>Ver niveles, lecciones y proyectos</Link>
 </article>})}</div></section>
 <section className="editorial-section editorial-scenario"><div><span className="pill">Aprendizaje por puesto</span><h2>Programación no es un prerrequisito</h2><p>Puedes elegir una ruta profesional sin contratar formación técnica. Si te interesa comprender Python, SQL, APIs e integraciones, revisa el complemento separado y su estado comercial.</p><div className="public-actions"><Link className="btn secondary" href="/ruta">Comparar caminos</Link><Link className="btn secondary" href="/technical-addon">Complemento técnico</Link></div></div>
 <aside className="card editorial-scenario-result"><h3>Antes de registrarte</h3><ul><li>Revisa el temario completo de tu puesto.</li><li>Comprueba qué actividades permite tu plan.</li><li>Distingue los contenidos publicados de los próximos.</li></ul><Link href="/pricing">Planes, precios y límites →</Link></aside></section>
 <section className="card editorial-callout"><h2>¿Listo para comenzar a explorar?</h2><p>La cuenta Free permite conocer Garciloga con los límites vigentes. Una inscripción no garantiza la disponibilidad inmediata de todas las actividades de todos los temarios.</p><div className="public-actions"><Link className="btn accent" href="/login?modo=registro">Empezar gratis</Link><Link className="btn secondary" href="/roadmap">Ver próximas rutas</Link></div></section>
 <ProductOverview/></main></LocalizedContent>;
}
