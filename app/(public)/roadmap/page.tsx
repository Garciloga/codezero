import Link from 'next/link';
import ReleaseRoadmap from '../../components/release-roadmap';
import LocalizedContent from '../../components/localization/server';
import { translatedMetadata } from '../../../lib/localization/metadata';
import { publicMetadata } from '../../../lib/public-metadata';
import { pendingProductRoadmap, COMMERCIAL_REFERENCES } from '../../../lib/product-roadmap';
import {roleTrainingEnabled} from '../../../lib/role-training-policy';
import {workspaceProductionEnabled} from '../../../lib/workspace-sandbox';
import {codeRuntimeConfiguration} from '../../../lib/code-runtime-policy';
import {getAnnualPrices} from '../../../lib/annual-plans-server';
import {courseAssignmentsEnabled} from '../../../lib/course-assignments';
export async function generateMetadata() { return translatedMetadata(publicMetadata('Próximamente', 'Conoce los programas, espacios de aprendizaje y herramientas de Garciloga en desarrollo.', '/roadmap')); }
export default async function RoadmapPage() {
  const training=roleTrainingEnabled(),messaging=workspaceProductionEnabled(),code=Boolean(codeRuntimeConfiguration(process.env));
  const annual=await getAnnualPrices();
  const pending=pendingProductRoadmap({companyMessaging:messaging,codePractice:code,roleTraining:training,community:messaging,annualPlans:Boolean(annual),courseAssignments:courseAssignmentsEnabled()});
  return <LocalizedContent><main className="wrap public-roadmap">
    <section className="public-section"><p className="public-eyebrow">El siguiente paso de Garciloga</p><h1>Lo que viene en Garciloga</h1><p>Construimos habilidades para puestos y procesos: desde cero hasta colaboradores, supervisores, gerentes y directivos.</p><p>Aquí distinguimos lo que ya está publicado de lo que sigue en preparación. Los elementos etiquetados como próximos no admiten contratación ni tienen fecha confirmada.</p></section>
    <section className="card public-section"><span className="pill">Android disponible</span><h2>La APK aprobada ya está en Descargas</h2><p>La APK Android oficial se distribuye directamente desde Garciloga. Google Play e iOS siguen en preparación.</p><Link className="btn secondary" href="/descargas">Descargar Android</Link></section><section className="card"><h2>Primero: lo que puedes consultar hoy</h2><p>Empieza por tu puesto y su diagnóstico. Practica procesos, herramientas y decisiones para crecer hacia supervisión, gerencia y dirección. Programación e integraciones son una ruta técnica opcional.</p><div className="public-actions"><Link prefetch={false} className="btn" href="/programas">Explorar programas</Link><Link prefetch={false} className="btn secondary" href="/ruta">Ver las rutas por puesto</Link><Link prefetch={false} className="btn secondary" href="/news">Ver novedades publicadas</Link></div></section>
    <section className="public-section card"><h2>Funciones disponibles según tu acceso</h2><p>Algunas herramientas dependen del plan, los permisos de tu organización o la activación del entorno. No todas están habilitadas para todas las cuentas.</p><ul>{messaging&&<li><Link prefetch={false} href="/community">Comunidad moderada de alumnos</Link>: participación voluntaria con alias, revisión de publicaciones y reportes.</li>}{messaging&&<li><Link prefetch={false} href="/mentoring">Agenda y solicitudes de mentoría</Link>: sesiones sujetas a disponibilidad y confirmación.</li>}{training&&<li><Link prefetch={false} href="/role-training">Rutas de práctica por puesto, incluidos liderazgo, operaciones, calidad, datos, producto, soluciones y capacitación.</Link> Proyectos y revisión humana según acceso del plan.</li>}{messaging&&<li><Link prefetch={false} href="/teams">Comunicador de compañía</Link>: mensajes dentro de la organización y de los equipos autorizados.</li>}{code&&<li><Link prefetch={false} href="/practice">Práctica ejecutable de Python y SQL</Link>: editor con ejecución aislada y resultados verificables.</li>}</ul></section>
    <div className="grid grid2 public-section roadmap-pending">{pending.map(item => <article key={item.key} className="card"><span className="pill">Próximamente</span><h2>{item.label}</h2><p className="muted">{item.audience}</p><p>{item.detail}</p><p>{item.gate}</p>{item.key === 'mentoring' && <p>Precio previsto: ${COMMERCIAL_REFERENCES.mentoringMxn} MXN por {COMMERCIAL_REFERENCES.mentoringMinutes} minutos. Mentoría sobre posiciones y procesos.</p>}</article>)}</div>
    <section className="card"><span className="pill">Borradores académicos · Sin publicar</span><h2>Formación avanzada en desarrollo editorial</h2><p>Hay 12 programas en borrador editorial que abarcan GRC, riesgos, ventas, retención, IA, idiomas laborales, métricas, onboarding, talento y managers. La propuesta se estructura por competencias, simulaciones encadenadas y revisión humana, pero sus exámenes, idiomas y permisos todavía requieren validación.</p><p>Esta sección no habilita una compra, matrícula, certificación ni prueba real de desempeño laboral.</p><Link className="btn secondary" href="/guides/companies">Cómo se planificará la formación en equipos</Link></section>
     <section className="card roadmap-feedback"><h2>Conoce qué puedes usar hoy</h2><p>No utilizamos listas de espera ni vendemos anticipadamente las funciones de esta página. Explora el catálogo publicado, revisa tus opciones y envía sugerencias desde contacto.</p><div className="public-actions"><Link prefetch={false} className="btn secondary" href="/programas">Ver programas publicados</Link><Link prefetch={false} className="btn secondary" href="/contact">Enviar una sugerencia</Link></div></section>
  <ReleaseRoadmap/></main></LocalizedContent>;
}




