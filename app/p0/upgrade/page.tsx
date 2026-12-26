import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../../../lib/workspace-sandbox';
import UpgradeQuoteClient from './upgrade-quote-client';
export const dynamic='force-dynamic';
/** Customer-facing sandbox review; no Stripe Live and no conversion action. */
export default async function UpgradeSandboxPage(){
 const sandbox=workspaceSandboxEnabled()&&process.env.GARCILOGA_P0_UPGRADE_PREVIEW==='1';
 const live=workspaceProductionEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_PRORATION==='1';
 if(!sandbox&&!live)notFound();
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 return <LocalizedContent><main className="wrap">
  <div className="nav"><div><span className="pill">{live?'CAMBIO DE PLAN · FACTURACIÓN':'QA · SIMULADOR DE PRORRATEO'}</span>
  <h1>Mejora tu plan · Starter a Pro</h1>
  <p className="muted">Consulta el crédito correspondiente al tiempo no utilizado. Stripe mostrará el cargo real antes de confirmar la operación.</p></div>
  <Link href="/profile" className="btn secondary">Volver a mi perfil</Link></div>
  <UpgradeQuoteClient/>
  <p className="muted">{live?'El cambio requiere tu confirmación; si falla el pago, el plan permanece pendiente.':'Esta vista de prueba no modifica tu suscripción.'}</p>
 </main></LocalizedContent>;
}
