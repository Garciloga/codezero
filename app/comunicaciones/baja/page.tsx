import LocalizedServer from "../../components/localization/server";
import {verifyHarkatUnsubscribe} from '../../../lib/harkat/communications-unsubscribe.mjs';
import { Button } from "../../ui";
export const metadata={title:'Preferencias de correo · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
type Search={rid?:string;token?:string;done?:string};
export default async function EmailOptOut({searchParams}:{searchParams:Promise<Search>}){
 const q=await searchParams;
 let valid=false;
 if(q.rid&&q.token)try{valid=verifyHarkatUnsubscribe(q.rid,q.token);}catch{}
 return <LocalizedServer><main className="wrap" style={{maxWidth:620,marginInline:'auto',paddingBlock:'clamp(32px,5vw,72px)'}}>
  <section className="card">
   <p className="muted">GARCILOGA · Preferencias de contacto</p>
   <h1>Comunicaciones por correo</h1>
   {q.done==='1'?<>
    <p role="status">Tu solicitud de baja fue registrada. No recibirás más campañas de novedades ni mensajes promocionales de Garciloga en esa dirección.</p>
    <p className="muted">Las notificaciones estrictamente relacionadas con un servicio activo se gestionan por separado.</p>
   </>:valid?<form action="/api/comunicaciones/baja" method="post">
    <p>¿Quieres dejar de recibir correos comerciales y novedades de Garciloga? Esta acción no cancela tu cuenta ni los avisos operativos necesarios.</p>
    <input type="hidden" name="rid" value={q.rid}/>
    <input type="hidden" name="token" value={q.token}/>
    <Button type="submit">Cancelar suscripción</Button>
   </form>:<p role="alert">Este enlace no es válido o ya no está disponible. Puedes comunicarte directamente con nuestro equipo para solicitar la baja.</p>}
  </section>
 </main></LocalizedServer>;
}
