import {notFound} from 'next/navigation';
import Link from 'next/link';
import {workspaceUser} from '../../../../lib/workspace-server';
import {workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {platformInternalOrganizationForOwner} from '../../../../lib/platform-internal-server';
import {supportSession} from '../../../../lib/support-session';
import catalog from '../../../../lib/commercial/pricing-360-v2.json';
import OfferBuilder from './offer-builder';
export const dynamic='force-dynamic';
export const metadata={title:'Propuestas personalizadas · Harkat',robots:{index:false,follow:false}};
export default async function Page(){
 if(!workspaceEnabled()||process.env.GARCILOGA_CUSTOM_OFFER_DRAFTS!=='1'||await supportSession())notFound();
 const session=await workspaceUser();
 if(!session||session.profile.role!=='owner'||!await platformInternalOrganizationForOwner(session.user.id))notFound();
 return <main className="wrap"><div className="nav"><div><span className="pill">HARKAT · PRIVADO</span>
 <h1>Propuestas personalizadas</h1><p className="muted">Configura una oferta negociada sin modificar los precios públicos.</p></div>
 <Link className="btn secondary" href="/admin/crm">Volver a Harkat</Link></div>
 <OfferBuilder modules={catalog.modules.map(m=>({key:m.key,label:m.label}))}/>
 </main>;
}
