import LocalizedContent from './localization/server';
import Link from 'next/link';
const pillars=[
 ['Visibilidad y contexto','Tu puesto, tu ruta y tus evidencias','Conecta objetivos, lecciones y práctica. Los líderes consultan información dentro de su alcance autorizado.','Puesto → Práctica → Evidencias','/programas'],
 ['Práctica por puesto','Mejora las decisiones de tu trabajo','Trabaja situaciones de clientes, cuentas, soporte, proyectos y liderazgo con contexto, alternativas y entregables.','Contexto → Decisión → Entregable','/programas'],
 ['Reportes y competencias','Decide qué necesitas reforzar','Consulta avances y feedback disponible. Las evidencias revisadas apoyan el desarrollo sin convertir una actividad aislada en una evaluación de desempeño.','Practicar → Revisar → Reforzar','/como-funciona'],
 ['Experiencia web adaptable','Aprende por tu cuenta o con tu equipo','Accede desde tu computadora o navegador móvil. Consulta en Descargas las opciones de instalación y la versión disponible para Android.','Individual · Equipo · Web adaptable','/companies'],
] as const;
export default function ProductPillars(){return <LocalizedContent><section className="public-section launch-pillars"><h2>Cuatro formas de avanzar con más claridad</h2>{pillars.map(([label,title,text,flow,href])=><article className="launch-pillar" key={label}><div><p className="public-eyebrow">{label}</p><h3>{title}</h3><p>{text}</p><Link prefetch={false} className="btn secondary" href={href}>Explorar →</Link></div><aside className="card launch-flow"><p>{flow}</p></aside></article>)}</section></LocalizedContent>;}


