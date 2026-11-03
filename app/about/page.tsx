import PlatformValue from '../components/platform-value';
import ProductOverview from "../components/product-overview";
import Link from 'next/link';
import PublicHeader from '../components/public-header';
import PublicFooter from '../components/public-footer';
import LocalizedContent from '../components/localization/server';
import {getServerUser} from '../../lib/supabase-server';
import {translatedMetadata} from '../../lib/localization/metadata';
import {publicMetadata} from '../../lib/public-metadata';
export async function generateMetadata(){return translatedMetadata(publicMetadata('Sobre Garciloga','Garciloga une desarrollo profesional, decisiones con consecuencias simuladas y visibilidad del aprendizaje para personas y empresas.','/about'));}
// Approved institutional copy (Notion · Identidad, 9 Oct 2026). No dates, figures or claims beyond the record.
const values=[
 ['Libertad para elegir el propio camino','Cada persona puede construir más de un camino profesional; una recomendación nunca impone límites.'],
 ['Transparencia y confianza','Explicamos el motivo de cada recomendación y no exageramos capacidades ni resultados.'],
 ['Crecimiento profesional sin límites','Acompañamos el aprendizaje desde el nivel inicial hasta el liderazgo.'],
 ['Aprendizaje práctico y verificable','Escenarios, proyectos y decisiones reales. Un clic no es una competencia.'],
 ['Empatía y acompañamiento','Enseñamos con claridad y con retroalimentación constructiva.'],
 ['Innovación y mejora continua','Mejoramos la experiencia con evidencia, sin perseguir novedades por sí mismas.'],
 ['Inclusión y oportunidades','Diseño accesible para distintas edades y niveles de experiencia.'],
 ['Privacidad y respeto','Usamos solo los datos necesarios y respetamos los permisos de cada persona y cada compañía.'],
 ['Orientación hacia el trabajo real','Lo que se aprende aquí debe servir en un puesto, no solo en un examen.'],
];
const goals=[
 ['Preparar para el mundo laboral','Ofrecer formación alineada con las responsabilidades, procesos y decisiones que se enfrentan en diferentes puestos.'],
 ['Convertir el aprendizaje en experiencia práctica','Plantear decisiones en simulaciones, mostrar consecuencias posibles y permitir que las personas comparen alternativas, reflexionen y corrijan su criterio.'],
 ['Impulsar el crecimiento profesional','Facilitar rutas de aprendizaje desde niveles iniciales hasta responsabilidades de supervisión, gerencia y dirección.'],
 ['Dar visibilidad al desarrollo de equipos','Ayudar a las organizaciones a reconocer avances, competencias evidenciadas y necesidades de refuerzo por persona y equipo dentro de los permisos establecidos.'],
 ['Personalizar el aprendizaje','Ofrecer recomendaciones basadas en habilidades, intereses profesionales, evidencia y objetivos individuales, sin limitar las decisiones de cada persona.'],
 ['Promover el aprendizaje continuo','Mantener una experiencia educativa que evolucione con nuevas herramientas, competencias y necesidades del entorno profesional.'],
 ['Acercar la tecnología a todos','Integrar programación, datos, automatización, inteligencia artificial e integraciones como habilidades complementarias aplicables al trabajo.'],
];
export default async function About(){
 const {data:{user}}=await getServerUser();
 return <div className="public-site"><PublicHeader authenticated={Boolean(user)}/><LocalizedContent><main className="wrap about">
 <section className="about-intro"><p className="public-eyebrow">Sobre Garciloga</p><h1>Experiencia para las personas. Visibilidad para desarrollar talento.</h1>
 <p className="about-lead">Garciloga es una Workforce Development &amp; Skills Intelligence Suite: conecta formación por puesto, práctica de decisiones, consecuencias simuladas y evidencias de aprendizaje. Las personas desarrollan criterio y experiencia práctica; las empresas obtienen una visión autorizada del crecimiento de sus equipos.</p></section>
 <section className="public-section" aria-labelledby="about-audience">
  <span className="pill">¿A quién va dirigido?</span><h2 id="about-audience">Dos formas de avanzar con Garciloga</h2>
  <div className="grid grid2">
    <article className="card"><h3>Personas que buscan experiencia y crecimiento</h3><p>Si estás empezando, cambiando de profesión o reforzando tu carrera, explora casos por puesto, toma decisiones, observa las consecuencias simuladas de tus elecciones y aprende a justificar y mejorar tu criterio.</p><Link href="/como-funciona">Conoce la experiencia individual</Link></article>
    <article className="card"><h3>Empresas que necesitan visibilidad del talento</h3><p>Si diriges personas, lideras un equipo o gestionas aprendizaje, consulta competencias, entregables y avances dentro de los permisos autorizados. Identifica necesidades de capacitación sin confundir la práctica con resultados laborales.</p><Link href="/companies">Conoce Garciloga para empresas</Link></article>
  </div>
</section>
<PlatformValue/>
<section className="about-mission" aria-labelledby="about-mission"><h2 id="about-mission" className="public-eyebrow">Nuestra misión</h2>
 <p className="about-statement">Impulsar el crecimiento profesional de las personas mediante una formación práctica, accesible y enfocada en el mundo laboral real.</p>
 <div className="about-columns"><p>En Garciloga ayudamos a desarrollar conocimientos, habilidades y competencias para desempeñarse con confianza en distintos puestos de trabajo, desde los primeros pasos profesionales hasta posiciones de liderazgo y dirección.</p>
 <p>Combinamos aprendizaje estructurado, escenarios inspirados en el trabajo, decisiones con consecuencias simuladas, reflexión y proyectos para transformar conocimientos en capacidades demostrables.</p></div></section>
 <section className="public-dark about-vision" aria-labelledby="about-vision"><h2 id="about-vision" className="public-eyebrow">Nuestra visión</h2>
 <p className="about-statement">Construir una plataforma educativa donde cualquier persona pueda descubrir su potencial, desarrollar nuevas habilidades y avanzar profesionalmente sin límites impuestos por su experiencia inicial.</p>
 <div className="about-columns"><p>Aspiramos a transformar la manera en que las personas y las organizaciones desarrollan talento, conectando el aprendizaje con los desafíos reales del trabajo y ofreciendo rutas de crecimiento claras, flexibles y basadas en competencias.</p>
 <p>Queremos que aprender, mejorar y prepararse para nuevas responsabilidades sea una oportunidad continua.</p></div></section>
 <section className="public-section about-story" aria-labelledby="about-story"><h2 id="about-story">Nuestra historia</h2>
 <div className="brand-story">
 <p className="about-story-lead">Garciloga nació de una idea sencilla: aprender debería prepararnos para enfrentar situaciones reales, no únicamente para aprobar exámenes.</p>
 <h3>De dónde viene</h3>
 <p>El proyecto fue creado en Ciudad de México por Isaac López García, a partir de su experiencia profesional en empresas de tecnología, Customer Success, Onboarding, Account Management y atención a clientes.</p>
 <p>Inicialmente comenzó como CodeZero, una plataforma diseñada para enseñar programación desde cero.</p>
 <h3>Por qué cambió</h3>
 <p>Durante su evolución surgió una visión más amplia: las personas no solo necesitan aprender herramientas técnicas, sino también comprender procesos, resolver problemas, comunicarse, tomar decisiones y desarrollar las competencias necesarias para crecer profesionalmente.</p>
 <p>Así nació Garciloga como una propuesta de formación laboral integral.</p>
 <h3>Dónde está hoy</h3>
 <p>Hoy, Garciloga conecta formación por puesto, decisiones en Prisma, evidencias de competencias y herramientas de desarrollo. El Radar profesional orienta próximos pasos de aprendizaje y las vistas empresariales ayudan a priorizar refuerzos con información autorizada.</p>
 <p className="about-story-lead">Nuestra historia está comenzando y queremos construir una plataforma que evolucione junto con las personas que aprenden en ella.</p>
 </div></section>
 <section className="public-section" aria-labelledby="about-values"><h2 id="about-values">Valores</h2>
 <dl className="about-values">{values.map(([title,body])=><div key={title}><dt>{title}</dt><dd>{body}</dd></div>)}</dl></section>
 <section className="public-section" aria-labelledby="about-goals"><h2 id="about-goals">Nuestros objetivos</h2>
 <div className="about-goals">{goals.map(([title,body])=><article className="card" key={title}><h3>{title}</h3><p>{body}</p></article>)}</div></section>
 <section className="public-section" aria-labelledby="about-evolution"><span className="pill">Evolución continua</span><h2 id="about-evolution">¿Qué es Garciloga hoy y hacia dónde crece?</h2><div className="grid grid3"><article className="card"><h3>Aprender para tomar decisiones</h3><p>Garciloga combina programas por puesto, casos sintéticos, actividades y proyectos. La reflexión y la evidencia revisada son más importantes que marcar una lección como terminada.</p></article><article className="card"><h3>Desarrollo de personas y equipos</h3><p>Las organizaciones pueden organizar integrantes, permisos, actividades publicadas y evidencias de aprendizaje dentro de su alcance autorizado. Los líderes observan desarrollo y necesidades de refuerzo; una simulación no mide por sí sola el desempeño real.</p></article><article className="card"><h3>Preparación de nuevas rutas</h3><p>Seguimos ampliando y validando programas y capacidades avanzadas. La disponibilidad de cada ruta depende de su publicación, del plan y de los permisos. La APK oficial de Android se consulta en Descargas; las tiendas y la versión iOS deben verificarse allí antes de anunciarse.</p></article></div><p><Link href="/guides/companies">Conoce los procesos para formar a tu equipo</Link> · <Link href="/roadmap">Distingue lo publicado de lo próximo</Link></p></section>
 <section className="public-close"><h2>Explora la formación por puesto y elige por dónde empezar.</h2><Link className="btn accent" href="/programas">Ver la formación por puesto</Link></section>
 <ProductOverview/></main></LocalizedContent><PublicFooter/></div>;
}



