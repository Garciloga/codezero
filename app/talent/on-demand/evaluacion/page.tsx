import LocalizedServer from "../../../components/localization/server";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import CandidateEvaluation from './evaluation-client';
export const dynamic='force-dynamic';
export const metadata={title:'Evaluación privada · Garciloga Talent',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function PrivateCandidateEvaluation({searchParams}:{searchParams:Promise<{token?:string}>}){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const {token}=await searchParams;
 if(!token||!/^[A-Za-z0-9_-]{32}$/.test(token))
  return <LocalizedServer><main className="wrap"><section className="card"><header className="gx-heading"><h1>Invitación no disponible</h1></header><p>Solicita una nueva invitación a la empresa.</p><div className="public-actions"><Link className="btn secondary" href="/garciloga-talent">Conocer Garciloga Talent</Link></div></section></main></LocalizedServer>;
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at){
  const next='/talent/on-demand/evaluacion?token='+token;
  return <LocalizedServer><main className="wrap" style={{maxWidth:760,paddingBlock:32}}>
   <header className="gx-heading"><h1>Accede con el correo de tu invitación</h1></header>
   <p>La evaluación es privada y requiere una cuenta con correo verificado. No existe registro abierto de candidatos ni búsqueda pública de empleos.</p>
   <Link className="btn accent" href={'/login?next='+encodeURIComponent(next)}>Iniciar sesión</Link>
  </main></LocalizedServer>;
 }
 return <LocalizedServer><CandidateEvaluation token={token}/></LocalizedServer>;
}