import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {demoResponseEnabled} from '../../../../lib/organic-demo-response';
import {readDemoOffer} from '../../../../lib/organic-demo-response-server';

export const dynamic='force-dynamic';
export const metadata={
 title:'Respuesta a propuesta de demostración · Garciloga',
 robots:{index:false,follow:false},
};
/** Reading a proposal never changes a CRM state. Only explicit POST buttons do. */
export default async function DemoProposalResponse({
 searchParams,
}:{searchParams:Promise<{intake?:string;token?:string;estado?:string}>}){
 const params=await searchParams;
 const validParams=typeof params.intake==='string'&&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.intake)&&
  typeof params.token==='string'&&/^[a-f0-9]{64}$/i.test(params.token);
 let when:string|null=null;
 if(params.estado!=='registrado'&&validParams&&demoResponseEnabled(process.env)){
  try{
   const result=await readDemoOffer(createAdminSupabase(),params.intake!,params.token!);
   when=result.status==='ready'?result.when:null;
  }catch{when=null;}
 }
 return <main className="wrap" style={{maxWidth:780}}>
  <section className="card" style={{marginTop:24}}>
   <span className="pill">GARCILOGA · DEMOSTRACIONES</span>
   <h1>Propuesta de horario</h1>
   {params.estado==='registrado'
    ? <><p role="status">Tu respuesta fue registrada. Garciloga revisará el siguiente paso.</p>
      <p className="muted">Esto no confirma una reserva: falta verificar la agenda y enviarte los datos definitivos de la reunión.</p></>
    :when
     ? <><p>Te propusimos el siguiente horario para conversar sobre Garciloga:</p>
       <p><strong>{when} (hora de Ciudad de México)</strong></p>
       <p>Indica si te funciona. Responder no crea una cita, no cobra dinero y no confirma disponibilidad definitiva. Una persona del equipo deberá validar los detalles.</p>
       <form action="/api/marketing/demo-response" method="post">
        <input type="hidden" name="intake" value={params.intake}/>
        <input type="hidden" name="token" value={params.token}/>
        <button className="btn" type="submit" name="choice" value="accept">Este horario me funciona</button>
        <button className="btn secondary" type="submit" name="choice" value="decline">Necesito otro horario</button>
       </form>
       <p className="muted">El enlace caduca 48 horas después de comunicarse la propuesta y deja de funcionar cuando se utiliza o cambia el horario. No publiques ni reenvíes este enlace.</p>
      </>
     :<p role="status">La propuesta no está disponible. Es posible que el enlace haya vencido, que el horario haya cambiado o que la función todavía no esté habilitada.</p>}
   <p style={{marginTop:24}}><Link href="/contact">Contacto de Garciloga</Link></p>
  </section>
 </main>;
}
