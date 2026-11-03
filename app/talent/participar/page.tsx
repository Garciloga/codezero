import Link from 'next/link';
import {getServerUser} from '../../../lib/supabase-server';
import Participant from './participant';
export const dynamic='force-dynamic';
export const metadata={title:'Participar en Talent · Garciloga',robots:{index:false,follow:false}};
export default async function Participation(){
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)return <main className="wrap"><h1>Talento Garciloga</h1><p>Para administrar tus permisos necesitas iniciar sesión y confirmar tu correo.</p><Link href="/login?next=%2Ftalent%2Fparticipar">Iniciar sesión</Link></main>;
 return <Participant/>;
}
