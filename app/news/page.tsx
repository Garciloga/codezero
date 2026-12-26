import Link from "next/link";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import LocalizedContent from "../components/localization/server";
import {getServerUser} from "../../lib/supabase-server";
import {translatedMetadata} from "../../lib/localization/metadata";
import {publicMetadata} from "../../lib/public-metadata";
import {RELEASE_NOTES,EDITORIAL_UPDATES} from "../../lib/release-notes";
import "./news-mobile-responsive.css";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Novedades de Garciloga","Mejoras verificadas, novedades publicadas y próximos pasos, sin prometer funciones aún en pruebas.","/news"));}
export default async function News(){const {data:{user}}=await getServerUser();return <LocalizedContent><div className="public-site"><PublicHeader authenticated={Boolean(user)}/><main className="wrap editorial-page public-news">
<header className="editorial-hero"><span className="pill">Novedades · 16 de noviembre de 2026</span><h1>Qué mejoró en Garciloga y qué puedes explorar</h1><p className="editorial-lead">Este registro distingue mejoras publicadas en la plataforma de capacidades que siguen en evaluación. No todas las funciones están habilitadas para todas las cuentas.</p><div className="public-actions"><Link className="btn accent" href="/como-funciona">Conocer la experiencia</Link><Link className="btn secondary" href="/roadmap">Ver el futuro del producto</Link></div></header>
<section className="editorial-section" aria-labelledby="news-integration-status"><div className="editorial-heading"><h2 id="news-integration-status">Mejoras disponibles según tu acceso</h2><p>Consulta los módulos habilitados para tu organización. La disponibilidad depende de la membresía, el plan y los permisos.</p></div><div className="editorial-news-grid">{EDITORIAL_UPDATES.map(item=><article className="card editorial-news-card" key={item.id}><div className="editorial-news-meta"><time dateTime={item.date}>{item.date}</time><span className="pill">{item.status}</span></div><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
<section className="editorial-section"><div className="editorial-heading"><h2>Historial de actualizaciones publicadas</h2><p>Las funciones comerciales y académicas se habilitan de acuerdo con plan, permisos y controles del entorno.</p></div><div className="editorial-news-grid">{RELEASE_NOTES.map((item,index)=><article className="card editorial-news-card" key={item.id}><div className="editorial-news-meta"><time dateTime={item.date}>{item.date}</time><span className="pill">{item.tag}</span>{index===0&&<strong>Novedad destacada</strong>}</div><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
<section className="card editorial-callout"><h2>Consulta la evolución del producto</h2><p>El Roadmap reúne las ampliaciones que seguimos preparando, separadas de las funciones disponibles hoy.</p><div className="public-actions"><Link className="btn" href="/programas">Temarios públicos</Link><Link className="btn secondary" href="/roadmap">Consultar Próximamente</Link></div></section>
</main><PublicFooter/></div></LocalizedContent>;}

