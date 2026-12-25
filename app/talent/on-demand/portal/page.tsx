import LocalizedServer from "../../../components/localization/server";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import Portal from './portal';
export const dynamic='force-dynamic';
export const metadata={title:'Mi cuenta On Demand · Garciloga Talent',robots:{index:false,follow:false}};
export default async function TalentOnDemandPortal(){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)return <LocalizedServer><main className="wrap"><header className="gx-heading"><h1>Tu portal Garciloga Talent</h1></header><p>Una cuenta gratuita y correo verificado te permiten solicitar servicios de Talent sin contratar la suite.</p>
  <p><Link className="btn accent" href="/login?modo=registro&next=%2Ftalent%2Fon-demand%2Fportal">Crear cuenta</Link> <Link className="btn secondary" href="/login?next=%2Ftalent%2Fon-demand%2Fportal">Ya tengo cuenta</Link></p></main></LocalizedServer>;
 return <LocalizedServer><Portal/></LocalizedServer>;
}