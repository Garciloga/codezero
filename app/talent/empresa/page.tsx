import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import "../../design-system/tokens.css";
import "../../design-system/app-components.css";
import {getServerUser} from '../../../lib/supabase-server';
export const dynamic='force-dynamic';
export const metadata={title:'Talent para empresas · Garciloga',robots:{index:false,follow:false}};
/** Solo administradores empresariales pueden iniciar encargos; no requieren roles Talent. */
export default async function EnterpriseOrganizations(){
 if(process.env.TALENT_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user)return <LocalizedServer><main className="wrap"><h1>Talent para empresas</h1><p>Inicia sesión con tu cuenta empresarial para solicitar headhunting a Garciloga.</p><Link href="/login?next=%2Ftalent%2Fempresa">Iniciar sesión</Link></main></LocalizedServer>;
 const admin=createAdminSupabase();
 const [memberships,profile]=await Promise.all([
  admin.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).in('role',['owner','admin']).limit(100),
  admin.from('profiles').select('status').eq('id',user.id).maybeSingle(),
 ]);
 if(memberships.error||profile.error)throw Error('TALENT_UNAVAILABLE');
 if(profile.data?.status!=='active')notFound();
 const allowed=(memberships.data??[]).map(m=>m.organization_id);
 const companies=allowed.length?await admin.from('organizations').select('id,name').in('id',allowed).eq('active',true).order('name'):{data:[],error:null};
 if(companies.error)throw Error('TALENT_UNAVAILABLE');
 return <LocalizedServer><main className="wrap gx-page gds-app"><header className="gx-heading"><p className="gx-eyebrow">GARCILOGA TALENT</p><h1>Garciloga Talent · Para empresas</h1>
 <p>Elige una posición del catálogo oficial y solicita nuestros servicios. Tú contratas a Garciloga; nuestro propietario realiza personalmente la búsqueda, entrevistas, filtros, evaluaciones y presentación. Sin bolsa de empleo ni directorio de candidatos.</p></header>
 <section className="card"><h2>Selecciona tu empresa</h2>
 {companies.data?.length?<ul>{companies.data.map(c=><li key={c.id}><Link prefetch={false} href={'/talent/empresa/'+c.id}><span translate="no">{c.name}</span> · Solicitar headhunting</Link></li>)}</ul>:<p>Esta cuenta no administra ninguna empresa activa. Solicita acceso al administrador de tu organización.</p>}
 </section></main></LocalizedServer>;
}
