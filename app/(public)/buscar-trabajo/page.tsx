import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {publicMetadata} from '../../../lib/public-metadata';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';
export async function generateMetadata(){return translatedMetadata(publicMetadata('Organiza tu búsqueda de trabajo','Conoce Mis oportunidades: vacantes, postulaciones, seguimiento y comparación de ofertas.','/buscar-trabajo'));}
export default function JobSearch(){return <LocalizedContent><main className="wrap gds-page editorial-page">
  <header className="gds-block gds-page-intro public-section"><p className="public-eyebrow">Mis oportunidades</p><h1>Organiza tu búsqueda de trabajo sin perder el siguiente paso.</h1><p>Conecta lo que quieres aprender con las oportunidades que estás explorando. Reúne tus vacantes, registra cada postulación y compara ofertas con contexto.</p><div className="public-actions"><PublicLink className="btn accent" href="/oportunidades">Ir a Mis oportunidades</PublicLink><PublicLink className="btn secondary" href="/pricing">Revisar planes</PublicLink></div><p className="muted">Módulo premium según suscripción y disponibilidad. Necesitas iniciar sesión; el registro no incluye automáticamente este módulo.</p></header>
  <section className="gds-block public-section grid grid2">{[
    ['Encuentra y guarda vacantes','Busca por puesto y país en la fuente externa disponible, o registra manualmente una vacante con empresa, enlace, modalidad y notas. No es una búsqueda en todas las bolsas de empleo.'],
    ['Sigue tus postulaciones','Conserva la fecha de envío, la versión de CV y la etapa del proceso: postulación, respuesta, entrevista, oferta y cierre.'],
    ['Prepara tu siguiente contacto','Anota contactos, fechas y próximos pasos para saber cuándo te toca responder o dar seguimiento.'],
    ['Compara ofertas con contexto','Registra salario, modalidad, prestaciones y traslado. Distingue los datos de la vacante, entrevista, contrato y tus estimaciones.'],
  ].map(([title,text])=><article className="card" key={title}><h2>{title}</h2><p>{text}</p></article>)}</section>
  <section className="gds-block card public-section"><h2>Tu búsqueda es personal</h2><p>El módulo sirve para organizar tus propios procesos. No envía postulaciones automáticamente ni garantiza entrevistas, contratación o ingresos. El acceso de un equipo a sus competencias no concede acceso a tus registros personales de búsqueda.</p><p>Los datos de ofertas y estimaciones se deben verificar con la empresa antes de tomar decisiones.</p></section>
  <section className="public-close"><h2>Aprende para el puesto al que quieres llegar.</h2><PublicLink className="btn accent" href="/programas">Explorar programas por puesto</PublicLink></section>
</main></LocalizedContent>;}

