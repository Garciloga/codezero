import LocalizedContent from './localization/server';
import Link from 'next/link';
const pillars=[
 ['Visibilidad y contexto','Tu puesto, tu ruta y tus evidencias','Conecta objetivos, lecciones y práctica. Los líderes consultan información dentro de su alcance autorizado.','Puesto → Práctica → Evidencias','/programas'],
 ['Práctica por puesto','Mejora las decisiones de tu trabajo','Trabaja situaciones de clientes, cuentas, soporte, proyectos y liderazgo con contexto, alternativas y entregables.','Contexto → Decisión → Entregable','/programas'],
 ['Reportes y competencias','Orienta el desarrollo con evidencia','Conecta fortalezas observadas, necesidades de refuerzo y reportes para preparar conversaciones y priorizar formación.','Evidencia → Conversación → Plan','/companies'],
 ['Desarrollo integral','Convierte tu aprendizaje en próximos pasos','Conecta tu ruta con el plan de 90 días, el radar profesional y las herramientas de desarrollo habilitadas para tu cuenta.','Ruta → Práctica → Desarrollo','/ruta'],
] as const;
export default function ProductPillars(){return <LocalizedContent><section className="public-section launch-pillars"><h2>Cuatro formas de avanzar con más claridad</h2><div className="launch-pillar-list gds-carousel">{pillars.map(([label,title,text,flow,href])=><article className="launch-pillar" key={label}><div><p className="public-eyebrow">{label}</p><h3>{title}</h3><p>{text}</p><Link prefetch={false} className="btn secondary" href={href}>Explorar →</Link></div><aside className="card launch-flow"><p>{flow}</p></aside></article>)}</div></section></LocalizedContent>;}



