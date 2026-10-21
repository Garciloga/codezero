import Link from "next/link";
import {localeContext} from "../../../lib/localization/server";
import curriculumCopy from "../../../lib/position-curricula/ui.json";
import published from "../../../lib/position-curricula/published.json";
import {POSITION_PROGRAMS,positionProgramTotals} from "../../../lib/position-curriculum";
import LocalizedContent from "../../components/localization/server";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";
import {publicDiagnosticEnabled} from "../../../lib/public-diagnostic";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Programas por puesto","Explora los programas profesionales de Garciloga y sus temarios.","/programas"));}
export default async function ProgramsIndex(){const {locale}=await localeContext();return <LocalizedContent><main className="wrap program-catalog">
<header className="program-catalog-header"><span className="pill">Catálogo publicado · 9 programas</span><h1>Encuentra la formación que corresponde a tu puesto</h1><p>Compara los temarios, niveles, lecciones y proyectos publicados antes de registrarte. Trabaja con casos de ejemplo, decisiones profesionales y evidencia de aprendizaje; no necesitas conocimientos de programación para iniciar una ruta por puesto.</p><div className="public-actions"><Link className="btn secondary" href="/#como-funciona">Cómo funciona el aprendizaje</Link><Link className="btn secondary" href="/pricing">Comparar planes</Link></div></header>
<p className="program-beta-notice" role="note">{curriculumCopy[locale].languageBeta}</p>
{publicDiagnosticEnabled()&&<p className="program-diagnostic-link"><Link href="/diagnostico">¿No sabes por dónde empezar? Haz el diagnóstico inicial</Link></p>}
<section className="program-catalog-grid" aria-label="Programas profesionales">{published.map(x=>{const p=POSITION_PROGRAMS[x.key],n=positionProgramTotals(p);return <article className="card" key={x.key}><span className="pill">Temario publicado</span><h2>{x.title}</h2><p>{n.levels} niveles · {n.lessons} lecciones · {n.projects} proyectos</p><Link className="btn secondary" href={"/programas/"+x.key}>Ver el temario</Link></article>})}</section>
<section className="card program-catalog-cta"><h2>Empieza por tu profesión, a tu ritmo</h2><p>Tu ruta profesional no depende de comprar el complemento técnico. Las actividades, evaluaciones y proyectos accesibles dependen de tu plan y del progreso requerido. Las rutas futuras se distinguen en Próximamente.</p><Link className="btn" href="/login?modo=registro">Empezar gratis</Link></section>
</main></LocalizedContent>}
