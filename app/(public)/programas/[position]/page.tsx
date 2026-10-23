import Link from "next/link";
import curriculumCopy from "../../../../lib/position-curricula/ui.json";
import {notFound} from "next/navigation";
import published from "../../../../lib/position-curricula/published.json";
import {positionProgram,positionProgramTotals} from "../../../../lib/position-curriculum";
import {localeContext} from "../../../../lib/localization/server";
import LocalizedContent from "../../../components/localization/server";
import {translatedMetadata} from "../../../../lib/localization/metadata";
import {publicMetadata} from "../../../../lib/public-metadata";
import {PUBLIC_PROGRAM_GUIDE} from "../../../../lib/public-program-guide";
type Props={params:Promise<{position:string}>};
export function generateStaticParams(){return published.map(x=>({position:x.key}));}
export async function generateMetadata({params}:Props){const {position}=await params,x=published.find(y=>y.key===position);return x?translatedMetadata(publicMetadata(x.title+" · formación profesional","Temario de 15 niveles de "+x.title+" en Garciloga.","/programas/"+x.key)):{title:"Programa no encontrado",robots:{index:false,follow:false}};}
export default async function PublicProgram({params}:Props){
 const {position}=await params,p=positionProgram(position),entry=published.find(x=>x.key===position);if(!p||!entry)notFound();
 const {locale}=await localeContext(),totals=positionProgramTotals(p),local=(v:Record<string,string>)=>v[locale]||v.es,guide=PUBLIC_PROGRAM_GUIDE[position];
 return <LocalizedContent><main className="wrap program-detail">
 <nav aria-label="Volver al catálogo"><Link href="/programas">← Todos los programas</Link></nav>
 <header className="program-catalog-header"><span className="pill">Temario consultable · {guide.area}</span><h1>{entry.title}</h1><p>{guide.goal}</p><p>Explora las decisiones y herramientas del puesto. El acceso a actividades, evaluaciones y revisión depende de tu plan y del estado del programa.</p>
 <p className="program-beta-notice" role="note">{curriculumCopy[locale].languageBeta}</p><div className="program-quick-facts"><span>{totals.levels} niveles</span><span>{totals.lessons} lecciones</span><span>{totals.projects} proyectos</span></div>
 <div className="public-actions"><Link className="btn accent" href={"/login?modo=registro&position="+encodeURIComponent(p.key)}>Inscribirme en {entry.title}</Link><Link className="btn secondary" href="/pricing">Planes y límites</Link></div></header>
 <section className="card editorial-detail-preview"><h2>Competencias y proyectos que encontrarás</h2><ul>{guide.topics.map(topic=><li key={topic}>{topic}</li>)}</ul><div className="editorial-project-list">{p.projects.map(project=><p key={project.key}><strong>Nivel {project.level} · Proyecto:</strong> {local(project.title)}</p>)}</div><p className="editorial-disclaimer">El temario está publicado para consulta; el contenido académico continúa sujeto a revisión y los proyectos requieren las validaciones aplicables.</p></section>
 <section className="program-syllabus"><h2>Temario por nivel</h2><p className="muted">Aquí mostramos títulos y estructura, no preguntas ni respuestas de exámenes.</p>
 <nav className="public-actions" aria-label="Ir directamente a un nivel">{p.levels.map(l=><a className="btn secondary" key={l.number} href={"#nivel-"+l.number}>Nivel {l.number}</a>)}</nav>
 <div className="grid grid2">{p.levels.map(l=><article className="card" key={l.number} id={"nivel-"+l.number} tabIndex={-1} style={{scrollMarginTop:100}}><span className="program-level">Nivel {l.number}</span><h3>{local(l.title)}</h3><ul>{p.lessons.filter(x=>x.level===l.number).map(item=><li key={item.key}>{local(item.title)}</li>)}</ul>{p.projects.some(x=>x.level===l.number)&&<p className="program-project-label">{l.number===15?curriculumCopy[locale].finalRequired:"Incluye proyecto integrador"}</p>}</article>)}</div></section>
 <section className="card program-catalog-cta"><h2>Explora tu siguiente paso</h2><p>Al registrarte podrás seleccionar esta ruta. Consulta primero las condiciones de tu plan; algunos ejercicios, exámenes y proyectos pueden no estar habilitados todavía.</p><Link className="btn" href={"/login?modo=registro&position="+encodeURIComponent(p.key)}>Comenzar con {entry.title}</Link></section>
 </main></LocalizedContent>;
}
