import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import OnDemandWorkspace from './workspace';

export const dynamic='force-dynamic';
export const metadata={title:'Talent On Demand · Garciloga',robots:{index:false,follow:false}};
export default async function OnDemandPage(){
 if(process.env.TALENT_ENABLED!=='1'||process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)return <main className="wrap">
  <p>Garciloga Talent · On Demand</p><h1>Abre tu cuenta empresarial gratuita</h1>
  <p>Solicita HeadHunting por éxito o herramientas Talent por uso, sin contratar toda la suite. Nunca es una bolsa pública de empleo.</p>
  <p><Link className="btn accent" href="/login?modo=registro&next=%2Ftalent%2Fon-demand">Crear cuenta</Link>{' '}
     <Link className="btn secondary" href="/login?next=%2Ftalent%2Fon-demand">Iniciar sesión</Link></p>
 </main>;
 return <OnDemandWorkspace/>;
}
