import LocalizedServer from "../../../components/localization/server";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import CandidateConsent from './consent-client';
export const dynamic='force-dynamic';
export const metadata={title:'Consentimiento privado · Garciloga Talent',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const {token}=await searchParams;
 if(!token||!(/^[A-Za-z0-9_-]{32}$/).test(token))
  return <LocalizedServer><main className="wrap"><section className="card"><header className="gx-heading"><h1>Invitación no disponible</h1></header><p>Solicita una nueva invitación a Garciloga Talent.</p><div className="public-actions"><Link className="btn secondary" href="/garciloga-talent">Conocer Garciloga Talent</Link></div></section></main></LocalizedServer>;
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at){
  const destination='/talent/on-demand/consentimiento?token='+token;
  return <LocalizedServer><main className="wrap" style={{maxWidth:760}}>
   <p>Garciloga Talent · Invitación confidencial</p>
   <header className="gx-heading"><h1>Verifica tu identidad para revisar la invitación</h1></header>
   <p>Para proteger tu información, debes acceder con el correo al que Garciloga dirigió esta invitación. No es una bolsa de trabajo ni una postulación abierta.</p>
   <Link className="btn accent" href={'/login?next='+encodeURIComponent(destination)}>Iniciar sesión</Link>
  </main></LocalizedServer>;
 }
 return <LocalizedServer><CandidateConsent token={token}/></LocalizedServer>;
}