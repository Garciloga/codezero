import { translatedMetadata } from '../../lib/localization/metadata';
import LocalizedDate from '../components/localization/date';
import LocalizedContent from "../components/localization/server";
import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {workspaceEnabled} from '../../lib/workspace-sandbox';
import {workspaceUser} from '../../lib/workspace-server';
import "../design-system/tokens.css";
import "../design-system/app-components.css";
import CertificateSharing from '../components/certificate-sharing';
export const dynamic='force-dynamic';
export async function generateMetadata() { return translatedMetadata({title:'Mis certificados',robots:{index:false,follow:false}}); }
export default async function Certificates(){if(!workspaceEnabled())notFound();const session=await workspaceUser();if(!session)redirect('/login');
 const [{data:certificates,error},{data:publications,error:publicationError}]=await Promise.all([session.supabase.from('certificates').select('id,title,certificate_type,issued_at').eq('user_id',session.user.id).order('issued_at',{ascending:false}),session.supabase.from('certificate_publications').select('certificate_id,public_id,status').eq('user_id',session.user.id)]);
 if(error||publicationError)throw Error('CERTIFICATES_UNAVAILABLE');return <LocalizedContent><main className="wrap gx-page gds-app"><header className="gx-heading"><p className="gx-eyebrow">MIS LOGROS</p><h1>Mis certificados</h1><p>Incluidos al aprobar; no hay cargo adicional por emisión. Tus documentos ya emitidos se conservan al cambiar de plan. Publicar el enlace es opcional.</p></header>{!certificates?.length&&<section className="gds-empty"><h2>Todavía no tienes certificados emitidos.</h2><p>Completa las lecciones, exámenes y proyectos requeridos.</p></section>}<div className="g26-certificates-grid">{certificates?.map(cert=>{const publication=publications?.find(x=>x.certificate_id===cert.id);return <article className="card g26-certificate-card" key={cert.id}><span className="g26-certificate-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h9l4 4v13H6z"/><path d="M15 3v5h4M9 12h7M9 15h7"/><path d="m11 20-1 2 3-1 3 1-1-2"/></svg></span><span className="pill">EMITIDO POR GARCILOGA</span><h2>{cert.title}</h2><p><span translate="no">{session.profile.full_name||'Estudiante Garciloga'}</span></p><p>Fecha: <LocalizedDate value={cert.issued_at} /></p><p className="muted">Constancia de formación. No es un título con reconocimiento oficial ni garantiza empleo.</p><CertificateSharing certificateId={cert.id} displayName={session.profile.full_name||'Estudiante Garciloga'} initialPath={publication?.status==='verified'?'/verify/'+publication.public_id:null}/>{cert.certificate_type==='codezero-complete'&&<Link prefetch={false} href="/certificate">Ver documento del programa</Link>}</article>})}</div><div className="gds-app-actions"><Link prefetch={false} className="btn secondary" href="/logros-compartibles">Ver logros compartibles</Link><Link prefetch={false} className="btn secondary" href="/dashboard">Volver a Mi Garciloga</Link></div></main></LocalizedContent>;
}

