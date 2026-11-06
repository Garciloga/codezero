import Link from 'next/link';

export const dynamic='force-dynamic';
export const metadata={title:'Confirma tu correo · Garciloga',robots:{index:false,follow:false}};

export default async function ConfirmEmail({searchParams}:{
 searchParams:Promise<{intake?:string;token?:string;estado?:string}>
}){
 const {intake,token,estado}=await searchParams;
 const plausible=typeof intake==='string'&&/^[0-9a-f-]{36}$/i.test(intake)&&
  typeof token==='string'&&/^[0-9a-f]{64}$/i.test(token);
 return <main className="wrap" style={{maxWidth:740}}>
  <section className="card" style={{marginTop:24}}>
   <span className="pill">GARCILOGA · PRIVACIDAD</span>
   <h1>Confirma tu dirección de correo</h1>
   {estado==='confirmado'
     ?<p role="status">Tu solicitud de confirmación fue procesada. Las novedades comerciales siguen sujetas a tus preferencias y a la disponibilidad del servicio.</p>
     :plausible
       ?<><p>Confirma solamente si tú solicitaste recibir novedades comerciales de Garciloga. Este paso no contrata un plan, no reserva una demostración ni autoriza pagos.</p>
        <form method="post" action="/api/marketing/verify-email">
         <input type="hidden" name="intake" value={intake}/>
         <input type="hidden" name="token" value={token}/>
         <button className="btn" type="submit">Sí, confirmo mi correo</button>
        </form>
        <p className="muted">El enlace expira 48 horas después de la solicitud. Si no fuiste tú, no necesitas realizar ninguna acción.</p></>
       :<p role="status">No hay un enlace de confirmación válido en esta página.</p>}
   <p><Link href="/contact">Contacto</Link> · <Link href="/privacy">Aviso de privacidad</Link></p>
  </section>
 </main>;
}
