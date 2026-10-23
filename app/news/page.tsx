import Link from "next/link";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import LocalizedContent from "../components/localization/server";
import {getServerUser} from "../../lib/supabase-server";
import {translatedMetadata} from "../../lib/localization/metadata";
import {publicMetadata} from "../../lib/public-metadata";
import {RELEASE_NOTES} from "../../lib/release-notes";
import {activeShowcaseNotes} from "../../lib/enterprise-showcase";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Novedades de Garciloga","Mejoras verificadas, novedades publicadas y próximos pasos, sin prometer funciones aún en pruebas.","/news"));}
export default async function News(){const {data:{user}}=await getServerUser();return <LocalizedContent><div className="public-site"><PublicHeader authenticated={Boolean(user)}/><main className="wrap editorial-page public-news">
<header className="editorial-hero"><span className="pill">Novedades · 22 de octubre de 2026</span><h1>Qué mejoró en Garciloga y qué puedes explorar</h1><p className="editorial-lead">Este registro distingue mejoras publicadas en la plataforma de capacidades que siguen en evaluación. No todas las funciones están habilitadas para todas las cuentas.</p><div className="public-actions"><Link className="btn accent" href="/como-funciona">Conocer la experiencia</Link><Link className="btn secondary" href="/roadmap">Ver el futuro del producto</Link></div></header>
<section className="editorial-section"><div className="editorial-heading"><h2>Actualizaciones publicadas</h2><p>Las funciones comerciales y académicas se habilitan de acuerdo con plan, permisos y controles del entorno.</p></div><div className="editorial-news-grid">{[...activeShowcaseNotes().map(n=>({...n,date:''})),...RELEASE_NOTES].map((item,index)=><article className="card editorial-news-card" key={item.id}><div className="editorial-news-meta">{item.date?<time dateTime={item.date}>{item.date}</time>:<span>Disponible ahora</span>}<span className="pill">{item.tag}</span>{index===0&&<strong>Novedad destacada</strong>}</div><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
<section className="card editorial-callout"><h2>¿Qué todavía no debe anunciarse como disponible?</h2><p>Los programas avanzados en borrador, Tutor IA, distribución oficial de Android/iOS y funcionalidades empresariales sujetas a certificación. Consulta el estado del catálogo y las condiciones antes de inscribirte o contratar.</p><div className="public-actions"><Link className="btn" href="/programas">Temarios públicos</Link><Link className="btn secondary" href="/pricing">Planes y límites</Link></div></section>
</main><PublicFooter/></div></LocalizedContent>;}
