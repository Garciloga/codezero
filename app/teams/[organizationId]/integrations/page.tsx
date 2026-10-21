import {notFound} from 'next/navigation';
import Link from 'next/link';
import {integrationMember,integrationRuntime,integrationsEnabled} from '../../../../lib/integration-server';
import IntegrationConsole from '../../../components/enterprise/integration-console';
import LocalizedContent from '../../../components/localization/server';

export default async function CompanyIntegrationsPage({params}:{params:Promise<{organizationId:string}>}){
 if(!integrationsEnabled())notFound();
 const {organizationId:org}=await params,member=await integrationMember(org);
 if(!member)notFound();
 const enabled=await integrationRuntime().tenantEnabled(org);
 return <LocalizedContent><main className="wrap"><h1>Integraciones</h1><p translate="no">{member.session.company.name}</p>
  <Link href={`/teams/${org}/settings`}>Volver a compañía y equipos</Link>
  <p>Los datos, secretos y entregas de esta compañía están aislados del resto de compañías. Los secretos se guardan cifrados en Vault y solo se muestran al crearlos.</p>
  {enabled?<IntegrationConsole org={org} canManage={member.actor.permissions.includes('integrations:manage')}/>
   :<section className="card"><p>Las integraciones requieren un contrato de compañía vigente. Contacta a Garciloga para activarlo.</p></section>}
 </main></LocalizedContent>;
}
