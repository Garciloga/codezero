import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {publicMetadata} from '../../../lib/public-metadata';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';
export async function generateMetadata(){
 return translatedMetadata(publicMetadata('Confianza y transparencia · Garciloga',
  'Información responsable sobre datos, evaluaciones, privacidad, decisiones y los límites del aprendizaje simulado.',
  '/confianza'));
}
export default function TrustCenter(){
 const questions=[
  ['¿Qué mide Garciloga?','La actividad formativa, los ejercicios, las entregas y, cuando existe evidencia suficiente y revisada, indicadores de competencias. No mide por sí solo el rendimiento de una persona en su empleo.'],
  ['¿Puede un líder ver todas mis decisiones?','No debe asumirlo: las vistas de equipo se limitan según rol, pertenencia y controles de acceso. Las respuestas privadas y los árboles individuales no forman parte de una muestra pública.'],
  ['¿La IA decide ascensos o despidos?','No. Los resúmenes y las recomendaciones deben entenderse como apoyos para conversaciones de desarrollo. Ningún indicador sustituye decisiones humanas justificadas.'],
  ['¿Qué significa una certificación?','Las constancias y credenciales reflejan criterios de aprendizaje de Garciloga. No son, por sí mismas, certificaciones oficiales de terceros ni promesas de empleo.'],
  ['¿Cómo se comparten las evidencias?','El pasaporte personal es privado. Las opciones de portafolio y enlaces de compartición requieren una elección separada y respetan sus propias condiciones y controles.'],
  ['¿Qué información de pago guarda Garciloga?','La integración usa Stripe para el procesamiento. Consulta el aviso de privacidad y las condiciones de contratación para conocer los datos y referencias que conserva la plataforma.'],
 ];
 return <LocalizedContent><main className="wrap gds-page editorial-page" style={{paddingBlock:'2rem'}}>
  <header className="gds-block gds-page-intro public-section editorial-hero"><span className="pill">Confianza y transparencia</span>
   <h1>Aprender con evidencia requiere claridad sobre los datos</h1>
   <p className="editorial-lead">Queremos que profesionales y empresas distingan entre progreso de aprendizaje, resultados simulados y desempeño laboral. Aquí explicamos cómo interpretar las herramientas de Garciloga sin exagerar sus alcances.</p>
   <div className="public-actions"><PublicLink className="btn accent" href="/privacy">Aviso de privacidad</PublicLink>
    <PublicLink className="btn secondary" href="/terms">Términos</PublicLink></div>
  </header>
  <section className="gds-block editorial-section"><h2>Principios de la experiencia</h2><div className="grid grid3">
   <article className="card"><h3>Acceso limitado</h3><p>Las funciones reales deben validar organización, roles y permisos, no solamente ocultar botones. La disponibilidad final requiere pruebas de seguridad por entorno.</p></article>
   <article className="card"><h3>Evidencia con procedencia</h3><p>Una autoevaluación, una práctica automática y una revisión humana son fuentes distintas. No se presentan como equivalentes.</p></article>
   <article className="card"><h3>Decisiones humanas</h3><p>Una recomendación explica qué dato la originó y propone revisar el contexto. No determina el futuro laboral de nadie.</p></article>
  </div></section>
  <section className="gds-block editorial-section" aria-labelledby="trust-faq"><h2 id="trust-faq">Preguntas frecuentes</h2>
   <div className="grid grid2">{questions.map(([title,answer])=><article className="card" key={title}><h3>{title}</h3><p>{answer}</p></article>)}</div>
  </section>
  <section className="gds-block card"><h2>Documentos y atención</h2>
   <p>Los derechos, responsabilidades y plazos aplicables se especifican en los documentos oficiales. No afirmamos certificaciones técnicas externas sin pruebas independientes.</p>
   <div className="public-actions">
    <PublicLink className="btn secondary" href="/privacy">Privacidad</PublicLink>
    <PublicLink className="btn secondary" href="/terms">Condiciones</PublicLink>
    <PublicLink className="btn secondary" href="/refunds">Cancelaciones y reembolsos</PublicLink>
    <PublicLink className="btn secondary" href="/contact">Contacto</PublicLink>
   </div>
  </section>
 </main></LocalizedContent>;
}
