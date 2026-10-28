import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {workspaceSandboxEnabled} from '../../../lib/workspace-sandbox';
import UpgradeQuoteClient from './upgrade-quote-client';
export const dynamic='force-dynamic';
/** Customer-facing sandbox review; no Stripe Live and no conversion action. */
export default async function UpgradeSandboxPage(){
 if(!workspaceSandboxEnabled()||process.env.GARCILOGA_P0_UPGRADE_PREVIEW!=='1')notFound();
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 return <LocalizedContent><main className="wrap">
  <div className="nav"><div><span className="pill">QA · SIMULADOR DE PRORRATEO</span>
  <h1>Mejora tu plan · Starter a Pro</h1>
  <p className="muted">Consulta cómo Stripe Test acredita el tiempo que aún no utilizaste de tu plan actual.</p></div>
  <Link href="/profile" className="btn secondary">Volver a mi perfil</Link></div>
  <UpgradeQuoteClient/>
  <p className="muted">Esta página es solo una vista de prueba de facturación y no modifica tu suscripción.</p>
 </main></LocalizedContent>;
}
