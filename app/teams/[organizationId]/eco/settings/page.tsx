import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {ecosystemEnabled} from '../../../../../lib/eco/ecosystem';
import {ecoContext} from '../../../../../lib/eco/server';
import {Act,Flash} from '../ui';
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
export const dynamic='force-dynamic';
const PLAN:Record<string,string>={starter:'Starter',pro:'Pro',enterprise:'Enterprise'};

/** Flags por organización y módulo. SQL valida rol owner/admin y plan del contrato vigente. */
export default async function EcoSettings({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 const {organizationId:org}=await params;if(!ecosystemEnabled())notFound();
 const c=await ecoContext(org);if(!c)redirect('/dashboard');if(!c.admin_role)redirect(`/teams/${org}/eco`);
 const q=await searchParams;
 return <LocalizedContent><main className="wrap gx-page gds-app eco"><header className="gx-heading"><p className="gx-eyebrow">{c.organization.name}</p><h1>Módulos de la Academia 360°</h1></header>
  <p>Plan del contrato: <strong>{c.plan?PLAN[c.plan]:'sin contrato vigente'}</strong>. Activar un módulo no genera cobros; los planes se gestionan en el contrato.</p>
  <Flash q={q}/>
  <ul className="eco-settings">{c.modules.map(m=><li className="card" key={m.key}>
   <div><strong>{m.number}. {m.name.es}</strong><p className="muted">{m.tagline} · Plan mínimo: {PLAN[m.plan]}</p></div>
   {!m.planOk?<span className="pill">Requiere plan {PLAN[m.plan]}</span>
    :<Act org={org} action="set_module" module={m.key} extra={{enabled:m.enabled?'0':'1'}} label={m.enabled?'Desactivar':'Activar'} secondary={m.enabled}/>}
  </li>)}</ul>
  <p><Link className="btn secondary" href={`/ajustes?empresa=${encodeURIComponent(org)}#academia`}>← Volver a Ajustes</Link></p>
 </main></LocalizedContent>;
}
