import Link from 'next/link';
import {localeContext} from '../../../lib/localization/server';
import {translator} from '../../../lib/localization/shared';
import {translateTree} from '../../../lib/localization/tree';
import experienceMessages from '../../../lib/skills-intelligence/experience-i18n.json';
import PublicPrismaTree from '../../components/public-prisma-tree';
import LaunchExperience from '../../components/launch-experience';
import LocalizedContent from '../../components/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {publicMetadata} from '../../../lib/public-metadata';
import './experience.css';

export async function generateMetadata(){
 return translatedMetadata(publicMetadata(
 'Experiencia Garciloga · Puestos, decisiones y evidencias',
 'Conoce una experiencia orientativa por perfil, un equipo ficticio y un árbol interactivo conectado al motor público de Prisma.',
 '/experiencia'));
}
export default async function ExperienceGarciloga(){
 const {locale}=await localeContext();
 return translateTree(<LocalizedContent><main className="wrap gl-experience">
  <header className="gl-hero">
   <span className="pill">Explora Garciloga · Experiencia conceptual</span>
   <h1>De tu primer día a la evidencia de lo que aprendes</h1>
   <p>Descubre tu camino, identifica qué practicar y explora cómo puede ver el progreso una empresa. Las muestras llevan una etiqueta clara: ilustración no equivale a función comercial certificada.</p>
   <div className="public-actions"><Link className="btn accent" href="#gl-entry-title">Empezar recorrido</Link>
    <Link className="btn secondary" href="/programas">Consultar programas publicados</Link></div>
  </header>
  <LaunchExperience/>
  <section className="gl-experience-section" aria-labelledby="gl-prisma-title">
   <div className="gl-heading"><span className="pill">04 · Prisma y consecuencias</span>
    <h2 id="gl-prisma-title">Las decisiones se conectan</h2>
    <p>Este módulo reutiliza el escenario público y el motor de decisiones de Prisma: las rutas, métricas y efectos son de una simulación ficticia, no resultados laborales reales.</p></div>
   <PublicPrismaTree/>
  </section>
  <section className="gl-experience-section" aria-labelledby="gl-value-title">
   <div className="gl-heading"><span className="pill">05–08 · Continúa con evidencia</span><h2 id="gl-value-title">Más allá de una demostración</h2>
    <p>Estas herramientas utilizan, cuando están habilitadas, datos existentes y permisos de la cuenta; no publican historias privadas en la portada.</p></div>
   <div className="gl-grid-four">
    <article className="gl-value-card"><span>05</span><h3>Acciones para líderes</h3><p>Recomendaciones de práctica sustentadas en el reporte empresarial y sujetas a revisión humana.</p><Link href="/teams">Entrar a mis equipos</Link></article>
    <article className="gl-value-card"><span>06</span><h3>Pasaporte de evidencias</h3><p>Actividades revisadas, competencias y certificados privados, con opción independiente de compartir.</p><Link href="/pasaporte/evidencias">Ver mis evidencias</Link></article>
    <article className="gl-value-card"><span>07</span><h3>Impacto mensual</h3><p>Reportes de avances y brechas con origen verificable, PDF y CSV para líderes autorizados.</p><Link href="/teams">Consultar mis reportes</Link></article>
    <article className="gl-value-card"><span>08</span><h3>Confianza y transparencia</h3><p>Qué significan los indicadores, quién ve cada dato y qué límites tiene la automatización.</p><Link href="/confianza">Conocer nuestras reglas</Link></article>
   </div>
  </section>
  <section className="gl-bottom-cta"><h2>Tu puesto. Tus habilidades. Tu siguiente nivel.</h2>
   <p>Elige un programa publicado o consulta las opciones para tu organización.</p>
   <div className="public-actions"><Link className="btn accent" href="/programas">Explorar programas</Link><Link className="btn secondary" href="/companies">Garciloga para empresas</Link></div>
  </section>
 </main></LocalizedContent>,translator(experienceMessages[locale]));
}
