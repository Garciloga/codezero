import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import {requireTalent} from '../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../lib/talent/operations/workspace';
export const dynamic='force-dynamic';
export const metadata={title:'Talent para empresas · Garciloga',robots:{index:false,follow:false}};
/** An authenticated company chooses only organizations it can already read via Talent RLS. */
export default async function EnterpriseOrganizations(){
 if(!operationsEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)return <main className="wrap"><h1>Talent para empresas</h1><p>Accede con tu empresa para solicitar un servicio de headhunting gestionado por Garciloga.</p><Link href="/login?next=%2Ftalent%2Fempresa">Iniciar sesión</Link></main>;
 const db=await createServerSupabase();
 const memberships=await db.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).limit(100);
 if(memberships.error)throw Error('TALENT_UNAVAILABLE');
 const allowed=(await Promise.all((memberships.data??[]).map(async row=>{
  try{await requireTalent(row.organization_id,'vacancies.read','talent.pipeline');return row.organization_id as string;}
  catch{return null;}
 }))).filter((id):id is string=>!!id);
 const companies=allowed.length?await db.from('organizations').select('id,name').in('id',allowed):{data:[],error:null};
 if(companies.error)throw Error('TALENT_UNAVAILABLE');
 return <main className="wrap"><h1>Garciloga Talent · Empresas</h1><p>Selecciona un puesto del catálogo y solicita una cotización. Garciloga realiza personalmente el headhunting, filtros, entrevistas, evaluación y presentación. No hay bolsa de trabajo ni directorio de candidatos para clientes.</p>
 <section className="card"><h2>Selecciona tu empresa</h2>
 {companies.data?.length?<ul>{companies.data.map(c=><li key={c.id}><Link prefetch={false} href={'/talent/empresa/'+c.id}>{c.name} · Solicitar headhunting</Link></li>)}</ul>:<p>Tu cuenta no tiene un espacio empresarial Talent habilitado. Contacta a la administración de Garciloga.</p>}
 </section></main>;
}
