import LocalizedContent from '../../components/localization/server';
import {notFound,redirect} from 'next/navigation';
import {workspaceSandboxEnabled} from '../../../lib/workspace-sandbox';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import DiscountEditor from './discount-editor';
export const dynamic='force-dynamic';
export default async function P0DiscountsPage(){
 if(!workspaceSandboxEnabled()||process.env.GARCILOGA_P0_DISCOUNT_OWNER!=='1')notFound();
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 return <LocalizedContent><main className="wrap">
  <span className="pill">SANDBOX · SOLO PROPIETARIO · P0</span>
  <h1>Descuentos individuales y por equipo</h1>
  <p>Prepara descuentos del 5 al 80% para la primera factura. Los cupones se validan exclusivamente con Stripe Test. Ninguna operación de esta pantalla habilita descuentos en cobros reales.</p>
  <DiscountEditor />
 </main></LocalizedContent>;
}
