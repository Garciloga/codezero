import LocalizedServer from "../../components/localization/server";
import {serverTranslator} from "../../../lib/localization/server";
import {notFound} from 'next/navigation';
import {workspaceEnabled} from '../../../lib/workspace-sandbox';
import catalog from '../../../lib/commercial/pricing-360-v2.json';
import {customOfferCheckoutReleased} from '../../../lib/commercial/custom-offer-checkout-server';
import OfferRecipient from './offer-recipient';
export const dynamic='force-dynamic';
export const metadata={title:'Propuesta privada · Garciloga',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Page(){
  const t=await serverTranslator();
 if(!workspaceEnabled()||process.env.GARCILOGA_CUSTOM_OFFER_DRAFTS!=='1')notFound();
 return <LocalizedServer><main className="wrap"><div className="nav"><div><span className="pill">GARCILOGA · PROPUESTA PRIVADA</span>
 <h1>Tu propuesta empresarial</h1><p className="muted">Revisa las condiciones acordadas antes de contratar.</p></div></div>
 <OfferRecipient modules={catalog.modules.map(m=>({key:m.key,label:t(m.label)}))} paymentsReleased={customOfferCheckoutReleased()}/>
 </main></LocalizedServer>;
}
