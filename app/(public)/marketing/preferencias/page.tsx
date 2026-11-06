import Link from 'next/link';
import {validOptoutToken} from '../../../../lib/organic-followup';

export const dynamic='force-dynamic';
export const metadata={
 title:'Preferencias de contacto comercial · Garciloga',
 robots:{index:false,follow:false},
};

export default async function MarketingPreferences({
 searchParams,
}:{searchParams:Promise<{intake?:string;token?:string;estado?:string}>}){
 const params=await searchParams;
 const secret=process.env.GARCILOGA_LEAD_FOLLOWUP_SECRET??'';
 const valid=!!params.intake&&!!params.token&&validOptoutToken(params.intake,params.token,secret);
 return <main className="wrap" style={{maxWidth:760}}>
  <section className="card" style={{marginTop:24}}>
   <span className="pill">GARCILOGA · PRIVACIDAD</span>
   <h1>Preferencias de comunicaciones comerciales</h1>
   {params.estado==='actualizado'
    ? <><p role="status">Tu preferencia fue actualizada. No programaremos nuevos seguimientos comerciales para las solicitudes de este correo.</p>
      <p className="muted">Si había un mensaje en proceso de envío, podría llegar igualmente. Esta preferencia no cancela mensajes transaccionales necesarios de otros servicios.</p></>
    :valid
     ?<><p>¿Quieres dejar de recibir el seguimiento comercial de las solicitudes de información de Garciloga? Puedes cancelar esos mensajes sin iniciar sesión.</p>
       <form method="post" action="/api/marketing/unsubscribe">
        <input type="hidden" name="intake" value={params.intake}/>
        <input type="hidden" name="token" value={params.token}/>
        <button type="submit" className="btn">Dejar de recibir seguimientos</button>
       </form></>
     :<p role="status">Este enlace no es válido. Si necesitas ayuda con tus preferencias, utiliza nuestros canales de contacto.</p>}
   <p style={{marginTop:24}}><Link href="/contact">Contacto</Link> · <Link href="/privacy">Aviso de privacidad</Link></p>
  </section>
 </main>;
}
