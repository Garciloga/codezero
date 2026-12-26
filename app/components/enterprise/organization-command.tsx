import dynamic from 'next/dynamic';
import type {organizationView} from '../../../lib/organization-server';
import {loadOrganizationCommand} from '../../../lib/organization-command-server';
import type {OrganizationCommand as Data} from '../../../lib/organization-command';
import LocalizedContent from '../localization/server';
const Explorer=dynamic(()=>import('./organization-command-explorer'));
export default async function OrganizationCommand({organization,period}:{organization:NonNullable<Awaited<ReturnType<typeof organizationView>>>;period:Data['period']}){
 const data=await loadOrganizationCommand(organization,period).catch(()=>null);
 return data?<Explorer data={data}/>:<LocalizedContent><section className="card" role="status"><h2>Command de la organización</h2><p>No pudimos consultar el alcance del organigrama. Recarga para reintentar.</p></section></LocalizedContent>;
}
