import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../../../lib/workspace-sandbox';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import DiscountEditor from './discount-editor';

export const dynamic='force-dynamic';

export default async function P0DiscountsPage(){
 const testMode=workspaceSandboxEnabled();
 const production=workspaceProductionEnabled();
 if(!testMode&&!production)notFound();
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const authoringEnabled=process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1';
 const mode=testMode?'test':'live';
 // Production checkout remains explicitly disabled until separately certified.
 const liveCheckoutEnabled=production&&process.env.GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT==='1';
 const prorationEnabled=production&&process.env.GARCILOGA_P0_DISCOUNT_PRORATION==='1';
 return <LocalizedContent><main className="wrap" style={{paddingBottom:64}}>
  <div className="nav"><div className="gx-heading">
   <p className="gx-eyebrow">ADMINISTRACIÓN · SOLO PROPIETARIO</p><h1>Descuentos comerciales</h1>
   <p className="muted">Autoriza y revoca descuentos individuales y por empresa del 5% al 80%. Ningún cliente puede concedérselos.</p>
  </div><Link className="btn secondary" href="/admin">Volver a Administración</Link></div>
  {production?<section className="card" role="status">
   <h2>Control de descuentos · Producción</h2>
   <p>Las autorizaciones se guardan de forma privada y auditada. Los precios públicos permanecen sin cambios.</p>
   {liveCheckoutEnabled?
    <p><strong>Checkout Live habilitado.</strong> Solo se aplican descuentos de primera factura que hayan superado la verificación del servidor.</p>:
    <p><strong>Aplicación en cobros Live deshabilitada.</strong> Puedes preparar y revocar autorizaciones; ningún cupón de este módulo se aplicará automáticamente hasta cerrar la validación de pagos.</p>}
   <p className="muted">{prorationEnabled?
    'La ampliación de empleados y la mejora Starter → Pro pueden recibir créditos proporcionales únicamente con autorización del propietario, aceptación del cliente y verificación de la factura.':
    'Las autorizaciones para ampliar empleados o subir de plan se pueden preparar, pero sus descuentos proporcionales están desactivados hasta completar la certificación de Stripe.'}</p>
  </section>:<section className="card" role="status">
   <h2>Modo de pruebas · Stripe Test</h2>
   <p>Prepara autorizaciones para la primera factura y pruébalas sin generar cobros reales.</p>
  </section>}
  <DiscountEditor mode={mode} canCreate={authoringEnabled} liveCheckoutEnabled={liveCheckoutEnabled}/>
 </main></LocalizedContent>;
}
